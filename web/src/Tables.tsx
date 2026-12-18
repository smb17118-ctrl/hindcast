import { useState } from 'react'
import { line } from 'd3-shape'
import { scaleLinear } from 'd3-scale'
import { study, count, pct, sign } from './model'
import { DataTable } from './Charts'
import { models, names, decimals, range, type Design, type Audit, type Decision } from './audit'

function Learning({ records }: { records: Decision[] }) {
  const [kind, pick] = useState('spend')
  const [show, expand] = useState(false)
  const entries = records.filter((row) => row.kind === kind)
  const fit = entries.filter((r) => r.fitted)
  const features = ['Dividend yield', 'Real yield', 'Inflation', 'Past stock returns']
  const first = entries[0].year
  const end = entries.at(-1)!.year
  const x = scaleLinear([first, end], [37, 286])
  const y = scaleLinear([-1, 1], [104, 12])
  return (
    <details className="values training" onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>Inspect annual adjustments and decisions</summary>
      {show && (
        <>
          <h3>The fitted effects changed with the history.</h3>
          <p>
            A positive weight raises the probability when that input is above its historical mean,
            holding the others fixed. The lines show fitted log-odds weights from {fit[0].year}{' '}
            onward. Gaps before fitting are blank. Only years marked open in the table used the
            adjustment.
          </p>
          <div className="choice-row" role="group" aria-label="Fit history by plan">
            <button
              className="secondary"
              aria-pressed={kind === 'spend'}
              onClick={() => pick('spend')}
            >
              Spending
            </button>
            <button
              className="secondary"
              aria-pressed={kind === 'save'}
              onClick={() => pick('save')}
            >
              Saving
            </button>
          </div>
          <div className="slope-plots">
            {features.map((name, i) => {
              const values = fit.map((r) => r.gamma[i])
              return (
                <figure key={name}>
                  <figcaption>{name}</figcaption>
                  <svg
                    viewBox="0 0 314 133"
                    role="img"
                    aria-label={
                      name +
                      ' · weights from ' +
                      sign(Math.min(...values), 3) +
                      ' to ' +
                      sign(Math.max(...values), 3)
                    }
                  >
                    {[-1, 0, 1].map((v) => (
                      <g key={v}>
                        <line
                          x1="37"
                          x2="286"
                          y1={y(v)}
                          y2={y(v)}
                          stroke={v === 0 ? 'var(--muted)' : 'var(--line)'}
                        />
                        <text x="27" y={y(v) + 5} textAnchor="end">
                          {v}
                        </text>
                      </g>
                    ))}
                    <path
                      d={line<Decision>()
                        .x((r) => x(r.year))
                        .y((r) => y(r.gamma[i]))(fit)!}
                      fill="none"
                      stroke="var(--blue)"
                      strokeWidth="2.4"
                    />
                    <text x="37" y="125" textAnchor="middle">
                      {first}
                    </text>
                    <text x="286" y="125" textAnchor="middle">
                      {end}
                    </text>
                  </svg>
                </figure>
              )
            })}
          </div>
          <p className="fine">
            Loss difference means fitted tilt minus world bootstrap on resolved earlier predictions.
            A negative value alone is insufficient until the gate has enough observations.
          </p>
          <DataTable
            open
            title={(kind === 'save' ? 'Saving' : 'Spending') + ' · estimates and decisions'}
            labels={['Year', 'Gate', 'Resolved', 'Loss difference', ...features]}
            rows={[...entries]
              .reverse()
              .map((r) => [
                r.year,
                r.gate ? 'Open' : r.fitted ? 'Closed' : 'No fit',
                count(r.eligible),
                r.delta === null ? '—' : sign(r.delta, 5),
                ...r.gamma.map((b) => (r.fitted ? sign(b, 4) : '—')),
              ])}
          />
        </>
      )}
    </details>
  )
}

const scopes: Record<string, string> = {
  all: 'All questions',
  '10': '10 years',
  '20': '20 years',
  '30': '30 years',
  US: 'US only',
  abroad: 'Outside US',
  post: 'After warm-up',
  'save-10': 'Saving · 10 years',
  'save-20': 'Saving · 20 years',
  'save-30': 'Saving · 30 years',
  'spend-20': 'Spending · 20 years',
  'spend-30': 'Spending · 30 years',
}
export function Scores({ data }: { data: Audit }) {
  const [scope, pick] = useState('all')
  const { scores, plans, ranges, coefficients } = data.detail
  const values = scores[scope] ?? plans[scope]
  const long = ranges['30']
  const pctRange = (ns: number[]) => ns.map((v) => pct(v)).join(' – ')
  return (
    <section id="scores" className="surface panel" tabIndex={-1}>
      <div className="eyebrow">Descriptive results</div>
      <h2>Look at the full set of methods.</h2>
      <p>
        These scores give each country–year pair equal weight. The verdict grid gives each group of
        forecast years equal weight, so the results can differ. Lower Brier and log loss are better.
        Skill measures the proportional reduction in Brier loss relative to resolved base rates.
      </p>
      <div className="choice-row">
        <label>
          Question set
          <select value={scope} onChange={(e) => pick(e.target.value)}>
            {Object.entries(scopes).map(([key, name]) => (
              <option value={key} key={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <DataTable
        open
        title={scopes[scope] + ' · ' + count(values.TMC.n) + ' questions'}
        labels={['Method', 'Brier', 'Log loss', 'Skill']}
        rows={models.map((m) => [
          names[m],
          decimals(values[m].brier),
          decimals(values[m].log_loss),
          sign(values[m].skill * 100) + '%',
        ])}
      />
      <p className="fine">
        Log loss limits probabilities to 0.5% through 99.5% for scoring. The partition below groups
        probabilities in ten bins. Reliability minus resolution plus uncertainty equals the binned
        score. The residual bridges that score to continuous Brier.
      </p>
      <DataTable
        title={'Score partition · ' + scopes[scope]}
        labels={['Method', 'Reliability', 'Resolution', 'Uncertainty', 'Binned', 'Residual']}
        rows={models.map((m) => {
          const r = values[m]
          return [
            names[m],
            decimals(r.reliability),
            decimals(r.resolution),
            decimals(r.uncertainty),
            decimals(r.binned),
            sign(r.residual, 5),
          ]
        })}
      />
      <h3>How often did the gate open?</h3>
      <p>
        Earlier choices are part of the historical record. A closed gate selects the unadjusted
        world estimate. These counts cover calendar decisions even when outcomes for a new long plan
        have yet to arrive.
      </p>
      <DataTable
        open
        title={'Year-end decisions through ' + study.origin}
        labels={['Plan', 'Years', 'Fitted', 'Gate open', 'Latest tilt minus world', 'Final gate']}
        rows={Object.values(study.gate).map((v) => {
          const list = coefficients.filter((r) => r.kind === v.kind)
          return [
            v.kind === 'spend' ? 'Spending' : 'Saving',
            list.length,
            list.filter((row) => row.fitted).length,
            list.filter((row) => row.gate).length,
            sign(v.delta, 5),
            v.gate ? 'Open' : 'Closed',
          ]
        })}
      />
      <Learning records={coefficients} />
      <h3>How often did savings land inside the range?</h3>
      <p>
        For the middle 80% range, the {study.high.h}-year adjusted coverage was{' '}
        {pct(long.adjusted.coverage)} on {count(long.adjusted.n)} resolved paths. Across starting
        groups it ranged from {pct(long.adjusted.coverage_range[0])} to{' '}
        {pct(long.adjusted.coverage_range[1])}. A wide interval can cover more outcomes while saying
        less.
      </p>
      <p>
        Each country, year, horizon and stock mix counts once. The correction widens log endpoints
        using the errors from at least 100 earlier resolved examples at the same horizon. The table
        compares like-for-like rows. Future coverage is unknown.
      </p>
      <DataTable
        open
        title="Raw and adjusted ranges on common starts"
        labels={[
          'Horizon',
          'Paths',
          'Raw',
          'Adjusted',
          'Adjusted group range',
          'Mean log width, raw → adjusted',
        ]}
        rows={Object.entries(ranges).map(([h, r]) => [
          h + ' yr',
          count(r.adjusted.n),
          pct(r.raw.coverage),
          pct(r.adjusted.coverage),
          pctRange(r.adjusted.coverage_range),
          decimals(r.raw.width, 3) + ' → ' + decimals(r.adjusted.width, 3),
        ])}
      />
      <p className="fine">
        Width is measured on the log scale. We use the nonnegative part of the ordered miss at rank
        ⌈0.8(n + 1)⌉. Long plans share years and are not interchangeable random observations.
      </p>
    </section>
  )
}

const environment: Record<string, string> = {
  GLOBAL: 'Shared shocks',
  IID: 'Independent draws',
  PRED: 'Real predictor',
  REGIME: 'Regime changes',
}
const tests: Record<string, string> = {
  HINDCAST: 'Gated',
  TMC: 'Domestic',
  WB: 'World',
  RECAL: 'Recalibrated',
  TILT05: 'Tilt · 0.05',
  TILT: 'Tilt · 0.2',
  TILT100: 'Tilt · 1',
}
export function Experiments({ design: d }: { design: Design }) {
  const main = d.S1.GLOBAL['gap-30']
  const s = d.S2_S3
  const pred = s.PRED.HINDCAST
  const iid = s.IID.TMC,
    regime = s.REGIME.TMC
  return (
    <section id="design" className="surface panel experiments" tabIndex={-1}>
      <div className="eyebrow">Before the reveal · simulated histories</div>
      <h2>What could the study detect?</h2>
      <p>
        Start with worlds whose rules we control. In the first experiment a model knows the return
        law. Its probability is estimated with many draws. In the other experiments the models must
        learn from a single history, just as in the audit.
      </p>
      <ol className="timeline">
        <li>
          <b>Intervals can miss.</b> With shared shocks, a nominal 95% group interval covered the
          30-year oracle calibration target in {pct(main.t95)} of {main.worlds} worlds. The naive
          bootstrap covered {pct(main.naive95)}. That exercise cannot validate the learned
          comparisons.
        </li>
        <li>
          <b>Estimation has a cost.</b> Domestic Monte Carlo’s mean Brier loss minus the world
          model’s was {sign(iid.change, 5)} with independent draws and {sign(regime.change, 5)} with
          regime changes. Each comparison uses {d.worlds_per_type} replicated histories.
        </li>
        <li>
          <b>Signal and noise differ.</b> In simulations with a predictive signal, the gated model’s
          mean Brier loss minus the world model’s was {sign(pred.change, 5)}, with a between-world
          standard deviation of {decimals(pred.change_sd, 5)}. The noise-world rule selected a
          penalty of {d.k} times the sample count before historical scoring.
        </li>
      </ol>
      <p>
        In the calibration test we check observed minus estimated probability. The second target
        compares squared error after shifting oracle log odds by +0.5 and −0.5. The true difference
        need not be zero. Both targets use an independent numerical reference. Coverage entries show
        estimates with simulation standard errors.
      </p>
      <DataTable
        title="S1 · Coverage at the 95% reference level"
        labels={[
          'World',
          'Target',
          'Years',
          'Histories',
          'Group interval ± SE',
          'Naive ± SE',
          'Target value',
          'Between-world SD',
        ]}
        rows={Object.entries(d.S1).flatMap(([key, table]) =>
          Object.entries(table).map(([test, v]) => [
            environment[key],
            test.startsWith('gap') ? 'Gap' : 'Shift',
            test.split('-')[1],
            v.worlds,
            pct(v.t95) + ' ± ' + pct(v.t95_se),
            pct(v.naive95) + ' ± ' + pct(v.naive95_se),
            sign(v.target, 6),
            decimals(v.sd, 5),
          ]),
        )}
      />
      <DataTable
        title="S2 and S3 · Mean Brier loss and differences from the world bootstrap"
        labels={['World', 'Method', 'Histories', 'Mean Brier', 'Difference', 'Difference SD']}
        rows={Object.entries(s).flatMap(([key, table]) =>
          Object.entries(tests).map(([method, label]) => [
            environment[key],
            label,
            d.worlds_per_type,
            decimals(table[method].brier, 5),
            sign(table[method].change, 6),
            decimals(table[method].change_sd, 6),
          ]),
        )}
      />
      <p className="fine">
        We also repeated the complete comparisons. The last column below checks whether each group
        interval included the other simulated histories’ average difference. That average is itself
        noisy. This diagnostic does not measure true coverage.
      </p>
      <DataTable
        title="Learned comparisons across simulated histories"
        labels={[
          'World',
          'Test',
          'Histories',
          'Difference',
          'SD',
          'Positive',
          'Excludes zero',
          'Supported',
          'Includes other mean',
        ]}
        rows={Object.entries(d.diagnostics).flatMap(([k, r]) =>
          Object.entries(r).map(([key, v]) => [
            environment[k],
            key,
            d.worlds_per_type,
            sign(v.effect, 5),
            decimals(v.sd, 5),
            pct(v.positive),
            pct(v.excludes_zero),
            pct(v.supported),
            pct(v.loo_inclusion),
          ]),
        )}
      />
    </section>
  )
}

const variants: Record<string, string> = {
  block3: 'Shorter blocks · 3',
  block10: 'Longer blocks · 10',
  fee0: 'No fee',
  fee1: '1% yearly fee',
  fill_tail: 'Past fifth percentile in gaps',
  fill_zero: 'Zero real return in gaps',
  unflagged: 'Omit flagged values',
  paths2000: '2,000 simulated paths',
  paths8000: '8,000 simulated paths',
}
export function Sensitivity({ data }: { data: Audit }) {
  const { robust, grid } = data
  const cases = Object.entries(robust).filter(([, r]) => r.effects)
  const limits = range(cases.map(([, r]) => r.effects!['C1-20']))
  const three = robust.states3
  return (
    <section className="surface panel" id="robustness" tabIndex={-1}>
      <div className="eyebrow">Robustness</div>
      <h2>What changes when the assumptions change?</h2>
      <p>
        The focal Brier difference spanned {sign(limits[0], 5)} to {sign(limits[1], 5)} in{' '}
        {cases.length} alternative runs, compared with {sign(grid['C1-20'].mean, 5)} in the primary
        test. These are point estimates. None of these runs selects the headline model.
      </p>
      <DataTable
        open
        title="Alternative runs · full question counts and C1 differences"
        labels={['Change', 'All questions', '10 yr', '20 yr', '30 yr']}
        rows={cases.map(([name, r]) => [
          variants[name],
          count(r.n),
          ...[10, 20, 30].map((h) => sign(r.effects!['C1-' + h], 5)),
        ])}
      />
      <p>
        Filling interior gaps changes the evaluated histories. Entirely absent series stay absent.
        The lower-tail fill uses only observations before a missing year. A separate check omits
        stock returns and dividend yields flagged as interpolated by the data provider.
      </p>
      <p>
        A separate three-state regime model had pooled Brier loss {decimals(three.brier.HMM!, 5)}{' '}
        compared with {decimals(three.brier.TMC!, 5)} for domestic Monte Carlo across{' '}
        {count(three.n)} questions.
      </p>
      <DataTable
        title="All contrasts under each alternative"
        labels={['Test', ...cases.map(([key]) => variants[key])]}
        rows={Object.keys(grid).map((k) => [k, ...cases.map(([, r]) => sign(r.effects![k], 5))])}
      />
    </section>
  )
}
