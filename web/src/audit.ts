import { study, type Band, type Ranges } from './model'
export type Model = keyof typeof study.names
export const models: Model[] = [
  'TMC',
  'USMC',
  'WB',
  'HINDCAST',
  'CLIM',
  'TILT',
  'POOL',
  'HMM',
  'RECAL',
  'GBM',
]
export const names: Record<Model, string> = {
  TMC: 'Domestic Monte Carlo',
  USMC: 'US-history Monte Carlo',
  WB: 'World bootstrap',
  HINDCAST: 'Hindcast',
  CLIM: 'Base rates',
  TILT: 'Ungated adjustment',
  POOL: 'Pooled Monte Carlo',
  HMM: 'Regime model',
  RECAL: 'Recalibration',
  GBM: 'Gradient boosting',
}
export type Result = {
  comparison: string
  first: Model
  second: Model
  n: number
  countries: number
  horizon: number
  q: number
  groups: number[]
  origins: [number, number][]
  interval: [number, number]
  naive: [number, number]
  level: number
  mean: number
  phases: number[]
  phase_ids: number[]
  verdict: string
  sentence: string
}
export type LocalScore = {
  brier: Record<Model, number>
  n: number
  first: number
  last: number
  h: number
  country: keyof typeof study.countries
  group: number
}
export type FitScore = {
  brier: number
  skill: number
  log_loss: number
  reliability: number
  resolution: number
  uncertainty: number
  binned: number
  residual: number
  n: number
}
type Coverage = {
  worlds: number
  t95: number
  t95_se: number
  naive95: number
  naive95_se: number
  target: number
  mean: number
  sd: number
  mcse: number
}
type Change = {
  change: number
  change_sd: number
  brier: number
  high_forecast: number
  high_observed: number
  high_n: number
}
type Test = {
  loo_inclusion: number
  excludes_zero: number
  supported: number
  positive: number
  sd: number
  effect: number
}
export type Design = {
  S1: Record<string, Record<string, Coverage>>
  S2_S3: Record<string, Record<string, Change>>
  diagnostics: Record<string, Record<string, Test>>
  k: number
  worlds_per_type: number
}
export type Variant = {
  n: number
  effects?: Record<string, number>
  brier: Partial<Record<Model, number>>
}
export type Decision = {
  gate: boolean
  year: number
  kind: string
  fitted: boolean
  eligible: number
  gamma: number[]
  delta: number | null
}
export type Audit = {
  detail: {
    bands: Band[]
    scores: Record<string, Record<Model, FitScore>>
    plans: Record<string, Record<Model, FitScore>>
    ranges: Record<string, Ranges>
    errors: LocalScore[]
    coefficients: Decision[]
  }
  grid: Record<string, Result>
  robust: Record<string, Variant>
  design: Design
  audit: {
    eligible: Record<
      string,
      { first: number; last: number; pairs: number; questions: number; countries: number }
    >
  }
}
export function range(values: number[]) {
  return [Math.min(...values), Math.max(...values)]
}
export const horizons = [10, 20, 30]
export const decimals = (n: number, d = 4) => n.toFixed(d).replace(/^-/, '−')
