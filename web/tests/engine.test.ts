import { describe, it, expect } from 'vitest'
import {
  cashFlow,
  simulate,
  annuity,
  defaults,
  type Asset,
  type Source,
  type Mode,
} from '../src/engine'
import ref from './parity.json'
import data from '../public/data/returns.json'
describe('Python parity', () => {
  for (const r of ref.vectors)
    it('replays ' + r.data.length + ' annual return pairs', () => {
      const spend = cashFlow(r.data as Asset[], r.w, r.fee, 'spend', r.r)
      const save = cashFlow(r.data as Asset[], r.w, r.fee, 'save', 0)
      expect(spend.ok).toBe(r.ok)
      expect(spend.years).toBe(r.years)
      expect(Math.abs(spend.values.at(-1)! - r.remaining)).toBeLessThan(1e-9)
      expect(Math.abs(save.values.at(-1)! / r.data.length - r.multiple)).toBeLessThan(1e-9)
    })
  for (const r of ref.probs)
    it([r.sampler, r.kind, r.years].join(' '), () => {
      const plan = {
        ...defaults[r.kind as Mode],
        term: r.years,
        stocks: r.w * 100,
        amount: 1,
        target: r.ratio,
      }
      const source: Source = JSON.parse(JSON.stringify(data))
      expect(source.mu.length).toBe(2)
      expect(source.chol.every((row) => row.length === 2)).toBe(true)
      const result = simulate(plan, source, r.sampler as 'WB' | 'USMC', 20000)
      expect(Math.abs(result.p - r.p)).toBeLessThan(0.015)
    })
  it('checks constant legal withdrawals and opening deposits', () => {
    expect(annuity(0.04, 30)).toBeCloseTo(1.9443, 4)
    expect(cashFlow(Array(30).fill([0, 0]), 0.6, 0, 'spend', 1 / 30).ok).toBe(true)
    expect(cashFlow(Array(30).fill([0, 0]), 0.6, 0, 'spend', 0.034).years).toBe(29)
    expect(cashFlow(Array(30).fill([0, 0]), 0.6, 0, 'save', 30).ok).toBe(true)
  })
})
