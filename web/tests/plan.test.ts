import { describe, it, expect } from 'vitest'
import {
  defaults,
  exactGrid,
  evaluate,
  simulate,
  cashFlow,
  presets,
  type Source,
  type Mode,
} from '../src/engine'
import {
  bandNo,
  decodeHash,
  encodePlan,
  forecastPct,
  matched,
  numeric,
  study,
  type Lookup,
} from '../src/model'
import data from '../public/data/returns.json'
import bands from '../public/data/bands.json'
const source = data as unknown as Source
const lookup = bands as unknown as Lookup
describe('Private by default', () => {
  for (const mode of ['spend', 'save'] as Mode[]) {
    const p = {
      ...defaults[mode],
      amount: 123456.78,
      target: 4321.16,
      currency: '₩',
      fee: 0.7,
      stocks: 37,
      term: 25,
    }
    it(mode + ' shares only ratios unless the user opts in', () => {
      const ratio = encodePlan(p, false),
        copy = encodePlan(p, true)
      expect(ratio).not.toContain('amount=')
      expect(ratio).not.toContain('target=')
      expect(ratio).not.toContain(String(p.amount))
      const next = decodeHash('#/limits?' + ratio)
      expect(next.scaled).toBe(true)
      expect(next.route).toBe('/limits')
      expect(next.plan.amount).not.toBe(p.amount)
      expect(next.plan.target / next.plan.amount).toBeCloseTo(p.target / p.amount, 12)
      expect(next.plan.currency).toBe('₩')
      expect(decodeHash('#/?' + copy).plan).toEqual(p)
      expect(simulate(next.plan, source, 'WB')).toEqual(simulate(p, source, 'WB'))
    })
  }
  it('preserves the ratio when demonstration amounts are re-shared at either input limit', () => {
    const pairs = [
      [19462493861.62, 0.01],
      [0.09, 218951723017.51],
      [1e13, 0.01],
      [0.01, 1e13],
      [156.02, 12567.39],
    ]
    for (const base of [defaults.spend, defaults.save]) {
      for (const [amount, target] of pairs) {
        const original = { ...base, amount, target }
        const scaled = decodeHash('#/?' + encodePlan(original, false)).plan
        for (const value of [scaled.amount, scaled.target]) {
          expect(value).toBeGreaterThanOrEqual(0.01)
          expect(value).toBeLessThanOrEqual(1e13)
        }
        const again = decodeHash('#/?' + encodePlan(scaled, true)).plan
        expect(again).toEqual(scaled)
        expect(again.target / again.amount / (target / amount)).toBeCloseTo(1, 13)
      }
    }
  })
  it('ignores invalid amounts, scenarios, unknown routes and non-finite years', () => {
    expect(
      decodeHash('#/other?m=x&amount=Infinity&target=NaN&y=-1&s=-1&f=12&c=%3Cscript%3E&scenario=4')
        .plan,
    ).toEqual(defaults.spend)
    expect(decodeHash('#/?m=save&y=5').plan.term).toBe(5)
    expect(decodeHash('#/?m=spend&y=5').plan.term).toBe(defaults.spend.term)
  })
  it('accepts a decimal point and complete thousands groups only', () => {
    expect(numeric('1,000.50')).toBe(1000.5)
    expect(numeric('.2')).toBe(0.2)
    for (const bad of ['4,0', '12%', '0x10', '1e4', '2.5.3', '-4', '', 'x', ','])
      expect(numeric(bad)).toBeNaN()
  })
})
describe('Lookups remain specific to the question', () => {
  it('uses the lower edge inclusively', () => {
    expect([0, 0.09999, 0.1, 0.899, 0.9, 0.9999, 1].map(bandNo)).toEqual([0, 0, 1, 8, 9, 9, 9])
  })
  it('does not display a rounded forecast as absolute certainty', () => {
    expect(forecastPct(0.5 / 10001)).toBe('<0.1%')
    expect(forecastPct(10000.5 / 10001)).toBe('>99.9%')
    expect(forecastPct(0.50351)).toBe('50.4%')
  })
  it('distinguishes an exact plan from a related historical band', () => {
    expect(exactGrid(defaults.spend)).toBe(true)
    expect(exactGrid(defaults.save)).toBe(false)
    expect(exactGrid({ ...defaults.spend, fee: 0.21 })).toBe(false)
    expect(
      matched(lookup.receipts, { ...defaults.spend, term: 10 }, 'HINDCAST', 0.75),
    ).toBeUndefined()
    expect(matched(lookup.receipts, { ...defaults.save, term: 25 }, 'USMC', 0.75)).toBeUndefined()
    for (const row of lookup.receipts) {
      if (!row.supported) {
        expect(row.observed).toBeUndefined()
        continue
      }
      expect(row.q).toBeGreaterThanOrEqual(2)
      expect(row.n).toBeGreaterThanOrEqual(100)
      expect(row.periods.reduce((s, r) => s + r.n, 0)).toBe(row.n)
      if (row.band === 9) expect(row.periods.every((r) => r.n >= 30)).toBe(true)
      expect(row.kind).toMatch(/^(save|spend)$/)
    }
  })
  it('keeps the frozen band files synchronized', () => {
    expect([data.hash, bands.hash]).toEqual([study.hash, study.hash])
  })
})
describe('Simulation invariants', () => {
  it('keeps missing markets empty and reconciles actual windows by row', () => {
    const r = evaluate(defaults.spend, source, study.gate.spend)
    expect(r.wall.length).toBe(study.size)
    expect(r.wall.filter((row) => row.total > 0).length).toBe(study.covered)
    expect(r.wall.reduce((n, v) => n + v.total, 0)).toBe(r.total)
    expect(r.wall.reduce((n, v) => n + v.worked, 0)).toBe(r.worked)
    for (const [i, row] of r.wall.entries()) {
      expect(
        row.cells.every(
          (cell, j) =>
            (cell === null) ===
            source.markets[i].rows.slice(j, j + defaults.spend.term).some((v) => !v),
        ),
      ).toBe(true)
    }
  })
  it('honors the gate even with a nonzero fitted slope and uses no tilt at typical values', () => {
    const gamma = [0.5, 0, 0, 0]
    const a = evaluate({ ...defaults.save, preset: 1 }, source, { gamma, gate: false })
    const b = evaluate(defaults.save, source, { gamma, gate: true })
    const c = evaluate({ ...defaults.save, preset: 1 }, source, { gamma, gate: true })
    expect(a.p).toBe(a.base)
    expect(b.p).toBe(a.base)
    expect(c.p).toBeLessThan(a.base)
    expect(Math.log(c.p / (1 - c.p)) - Math.log(b.p / (1 - b.p))).toBeCloseTo(
      0.5 * presets[1][0],
      12,
    )
  })
  it('counts a final fully paid withdrawal and a balance of zero as success', () => {
    expect(
      cashFlow(
        [
          [0, 0],
          [0, 0],
        ],
        0.6,
        0,
        'spend',
        0.5,
      ),
    ).toEqual({ values: [1, 0.5, 0], years: 2, ok: true })
    expect(
      cashFlow(
        [
          [-1, -1],
          [0, 0],
        ],
        0.6,
        0,
        'spend',
        1e-15,
      ).years,
    ).toBe(1)
  })
})
