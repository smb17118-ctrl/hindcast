export type Asset = [number, number]
export type Mode = 'spend' | 'save'
export type Plan = {
  mode: Mode
  amount: number
  target: number
  term: number
  stocks: number
  fee: number
  currency: string
  preset: number
}
export type Market = { code: string; name: string; rows: (Asset | null)[] }
export type Source = { markets: Market[]; mu: Asset; chol: Asset[]; hash: string }
export type Path = { values: number[]; ok: boolean; years: number }
export type WallRow = {
  name: string
  code: string
  cells: (Path | null)[]
  total: number
  worked: number
}
export type Outcome = {
  p: number
  base: number
  us: number
  wall: WallRow[]
  total: number
  worked: number
  raw: [number, number]
  medianYears: number | null
}

export const defaults: Record<Mode, Plan> = {
  spend: {
    mode: 'spend',
    amount: 1000000,
    target: 40000,
    term: 30,
    stocks: 60,
    fee: 0.2,
    currency: '$',
    preset: 0,
  },
  save: {
    mode: 'save',
    amount: 3600,
    target: 200000,
    term: 30,
    stocks: 60,
    fee: 0.2,
    currency: '$',
    preset: 0,
  },
}
export const presets = [
  [0, 0, 0, 0],
  [-1, -1, 0, 1],
  [1, 1, 0, -1],
]

export function annuity(rate: number, n: number) {
  return rate === 0 ? 1 : ((1 + rate) * Math.expm1(n * Math.log1p(rate))) / (rate * n)
}
export function exactGrid(p: Plan) {
  const r = p.target / p.amount
  return (
    [30, 60, 90].includes(p.stocks) &&
    p.fee === 0.2 &&
    (p.mode === 'spend' ? [20, 30] : [10, 20, 30]).includes(p.term) &&
    (p.mode === 'spend'
      ? [0.03, 0.04, 0.05, 0.06]
      : [0, 0.02, 0.04].map((x) => annuity(x, p.term) * p.term)
    ).some((x) => Math.abs(r - x) < 1e-10)
  )
}

export function cashFlow(data: Asset[], w: number, fee: number, mode: Mode, ratio: number): Path {
  const spend = mode === 'spend'
  // Below the audit grid, never let tolerance fund a payment from zero.
  const tolerance = spend ? Math.min(1e-12, ratio * 1e-10) : 1e-12
  let balance = spend ? 1 : 0,
    years = 0
  const values = [balance]
  for (const [e, b] of data) {
    const before = balance + (spend ? -ratio : 1)
    if (!spend || before >= -tolerance) years++
    balance = (before > tolerance ? before : 0) * (1 + (w * e + (1 - w) * b)) * (1 - fee)
    values.push(balance)
  }
  return { values, years, ok: spend ? years === data.length : balance >= ratio }
}

// A short, fixed 32-bit stream for repeatable local scenarios.
function random(seed: number) {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296
  }
}
export function quantile(sorted: number[], p: number) {
  const x = p * (sorted.length - 1),
    i = Math.floor(x)
  return sorted[i] + (x - i) * (sorted[Math.min(i + 1, sorted.length - 1)] - sorted[i])
}

export function simulate(p: Plan, source: Source, method: 'WB' | 'USMC', n = 10000) {
  const spend = p.mode === 'spend',
    stock = p.stocks / 100,
    fee = 1 - p.fee / 100,
    ratio = p.target / p.amount
  const bootstrap = method === 'WB'
  const tolerance = spend ? Math.min(1e-12, ratio * 1e-10) : 1e-12
  const rnd = random(20261217 + (bootstrap ? 3 : 2))
  const pool: Asset[] = [],
    available: boolean[] = []
  if (bootstrap)
    for (const market of source.markets) {
      market.rows.forEach((v, i) => {
        if (v) {
          pool.push(v)
          available.push(!!market.rows[i + 1])
        }
      })
    }
  let hits = 0
  const terminal: number[] = []
  for (let i = 0; i < n; i++) {
    let idx = 0,
      wealth = spend ? 1 : 0,
      worked = true
    for (let j = 0; j < p.term; j++) {
      let e: number, b: number
      if (bootstrap) {
        idx = j === 0 || !available[idx] || rnd() < 0.2 ? Math.floor(rnd() * pool.length) : idx + 1
        e = pool[idx][0]
        b = pool[idx][1]
      } else {
        const radius = Math.sqrt(-2 * Math.log(rnd())),
          angle = 2 * Math.PI * rnd()
        const x = radius * Math.cos(angle),
          y = radius * Math.sin(angle)
        e = Math.expm1(source.mu[0] + source.chol[0][0] * x)
        b = Math.expm1(source.mu[1] + source.chol[1][0] * x + source.chol[1][1] * y)
      }
      const after = wealth + (spend ? -ratio : 1)
      if (after < -tolerance) worked = false
      wealth = (after > tolerance ? after : 0) * (1 + stock * e + (1 - stock) * b) * fee
    }
    if (spend ? worked : wealth >= ratio) hits++
    if (!spend) terminal.push(Math.log(wealth))
  }
  terminal.sort((a, b) => a - b)
  const raw: [number, number] = spend ? [0, 0] : [quantile(terminal, 0.1), quantile(terminal, 0.9)]
  return { p: (hits + 0.5) / (n + 1), raw }
}

export function evaluate(
  p: Plan,
  source: Source,
  gate: { gate: boolean; gamma: number[] },
): Outcome {
  const wb = simulate(p, source, 'WB')
  const us = simulate(p, source, 'USMC').p
  const delta = gate.gate ? gate.gamma.reduce((s, v, j) => s + v * presets[p.preset][j], 0) : 0
  const forecast = delta === 0 ? wb.p : 1 / (1 + Math.exp(-Math.log(wb.p / (1 - wb.p)) - delta))
  let total = 0,
    worked = 0
  const failed: number[] = []
  const wall = source.markets.map(({ code, name, rows }) => {
    let count = 0,
      sum = 0
    const cells = Array.from({ length: rows.length - p.term + 1 }, (_, i) => {
      const series = rows.slice(i, i + p.term)
      if (series.some((x) => x === null)) return null
      const path = cashFlow(
        series as Asset[],
        p.stocks / 100,
        p.fee / 100,
        p.mode,
        p.target / p.amount,
      )
      count++
      total++
      if (path.ok) {
        sum++
        worked++
      } else failed.push(path.years)
      return path
    })
    return { name, code, cells, total: count, worked: sum }
  })
  return {
    wall,
    p: forecast,
    us,
    base: wb.p,
    raw: wb.raw,
    total,
    worked,
    medianYears: failed.length
      ? quantile(
          failed.sort((a, b) => a - b),
          0.5,
        )
      : null,
  }
}
