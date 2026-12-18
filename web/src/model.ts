import study from './generated/study.json'
import { defaults, type Mode, type Plan } from './engine'
export { study }
export const base = import.meta.env.BASE_URL
export const paths = ['/', '/evidence', '/method', '/limits', '/about'] as const
export type Route = (typeof paths)[number]
export const nav = ['Check a plan', 'Evidence', 'Method', 'Limits', 'About']
export type Period = {
  first: number
  last: number
  group: number
  n: number
  observed: number
  forecast: number
  gap_pp: number
}
export type Band = {
  method: string
  kind?: Mode
  h: number
  band: number
  q: number
  raw_n: number
  n: number
  supported: boolean
  observed: number
  forecast: number
  range: [number, number]
  gap_pp: number
  periods: Period[]
}
export type RangeStats = {
  coverage: number
  width: number
  n: number
  coverage_range: number[]
  width_range: number[]
  groups: { n: number; coverage: number; width: number; group: number }[]
}
export type Ranges = { latest: number; adjusted: RangeStats; raw: RangeStats; available: number }
export type Lookup = { receipts: Band[]; ranges: Record<string, Ranges> }
export const pct = (n: number, d = 1) => (100 * n).toFixed(d) + '%'
export const forecastPct = (p: number) => (p > 0.999 ? '>99.9%' : p < 0.001 ? '<0.1%' : pct(p))
export const sign = (n: number, d = 1) => (n > 0 ? '+' : '') + n.toFixed(d).replace(/^-/, '−')
const precise = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
export const count = (n: number) => precise.format(n)
export const money = (n: number, c: string) => c + (Math.abs(n) < 1000 ? precise : whole).format(n)
export const entered = (n: number, c: string) => c + count(n)
export function numeric(raw: string) {
  const form = raw.trim()
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(form)) return NaN
  return Number(form.replaceAll(',', ''))
}
export function jump(id: string) {
  const el = document.getElementById(id)
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: 'start' })
}
export const label = (p: Plan) =>
  p.mode === 'save' ? 'Saving toward a goal' : 'Living off savings'
export const bandNo = (p: number) => Math.min(9, Math.floor(p * 10))
export function matched(rows: Band[], p: Plan, method: string, value: number) {
  return rows.find(
    (r) => r.method === method && r.h === p.term && r.kind === p.mode && r.band === bandNo(value),
  )
}
export async function resource<T>(key: string): Promise<T> {
  const response = await fetch(base + 'data/' + key + '.json', { credentials: 'omit' })
  if (!response.ok) throw Error('Data unavailable')
  const data = await response.json()
  if (data.hash !== study.hash)
    throw Error('This page and its data come from different releases. Reload to update.')
  return data
}
export const symbols = ['$', '€', '£', '¥', '₩', '₹']
export function encodePlan(p: Plan, exact: boolean) {
  const query = new URLSearchParams({
    m: p.mode,
    y: String(p.term),
    s: String(p.stocks),
    f: String(p.fee),
    c: p.currency,
  })
  if (exact) {
    query.set('amount', String(p.amount))
    query.set('target', String(p.target))
  } else query.set('ratio', String(p.target / p.amount))
  if (p.preset) query.set('scenario', String(p.preset))
  return query.toString()
}
export function decodeHash(hash: string) {
  const [key, q] = hash.slice(1).split('?')
  const route = paths.find((p) => p === key) || '/'
  const params = new URLSearchParams(q)
  const mode = params.get('m') === 'save' ? 'save' : 'spend'
  const p = { ...defaults[mode] }
  const read = (key: string, lo: number, hi: number, value: number) => {
    const raw = params.get(key)
    const v = Number(raw)
    return raw !== null && raw.trim() !== '' && Number.isFinite(v) && v >= lo && v <= hi ? v : value
  }
  p.term = Math.round(read('y', mode === 'save' ? 5 : 10, 40, p.term))
  p.stocks = read('s', 0, 100, p.stocks)
  p.fee = read('f', 0, 10, p.fee)
  const currency = params.get('c')
  if (currency && symbols.includes(currency)) p.currency = currency
  if (study.gate[mode].gate) p.preset = Math.round(read('scenario', 0, 2, 0))
  const exact = params.has('amount') && params.has('target')
  if (exact) {
    p.amount = read('amount', 0.01, 1e13, p.amount)
    p.target = read('target', 0.01, 1e13, p.target)
  } else if (params.has('ratio')) {
    const ratio = read('ratio', 1e-15, 1e15, p.target / p.amount)
    p.amount = Math.max(0.01, Math.min(1e13, 1e13 / ratio, Math.max(p.amount, 0.01 / ratio)))
    // Multiplication after division can put a demonstration amount one
    // floating-point step outside the limits of an explicit-amount link.
    p.target = Math.min(1e13, Math.max(0.01, ratio * p.amount))
  }
  return { route, plan: p, exact, scaled: !exact && params.has('ratio') }
}
