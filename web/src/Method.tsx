import { useState } from 'react'
import { Head, Loading, Notice, useResource } from './common'
import { count, pct, sign, study } from './model'
import './research.css'

type MethodKey = keyof typeof study.names
type Country = keyof typeof study.countries
type RecordRow = {
  country: Country
  kind: 'save' | 'spend'
  year: number
  resolves: number
  family: string
  p: Record<MethodKey, number>
  gate: boolean
  outcome: number
  features: number[]
}
const methods: MethodKey[] = [
  'HINDCAST',
  'WB',
  'TMC',
  'USMC',
  'CLIM',
  'POOL',
  'HMM',
  'TILT',
  'RECAL',
  'GBM',
]
const aliases: Record<MethodKey, string> = {
  HINDCAST: 'Hindcast · gated',
  WB: 'World bootstrap',
  TMC: 'Domestic Monte Carlo',
  USMC: 'US-history Monte Carlo',
  CLIM: 'Resolved base rate',
  POOL: 'Pooled Monte Carlo',
  HMM: 'Regime model',
  TILT: 'Ungated adjustment',
  RECAL: 'Recalibration',
  GBM: 'Gradient boosting',
}
const features = ['Dividend yield', 'Real yield proxy', 'Inflation', 'Past stock return']
const closest = (years: number[], year: number) =>
  years.reduce((a, b) => (Math.abs(b - year) < Math.abs(a - year) ? b : a))

function Outcomes({ row }: { row?: RecordRow }) {
  if (!row) return <p className="fine">No complete test for this choice.</p>
  return (
    <div className="resolved">
      <p className="kicker">
        {row.kind === 'spend' ? 'Withdrawals' : 'Savings goal'} · {row.year + 1}–{row.resolves}
      </p>
      <h4>
        <i aria-hidden="true" className={row.outcome ? 'worked' : 'failed'} />
        {row.outcome
          ? row.kind === 'spend'
            ? 'Every withdrawal was paid.'
            : 'The plan reached its goal.'
          : row.kind === 'spend'
            ? 'The plan fell short.'
            : 'The goal was missed.'}
      </h4>
      <p className="fine">
        At issue, the gate was {row.gate ? 'open' : 'closed'}. This outcome entered training at the
        end of {row.resolves}.
      </p>
    </div>
  )
}

function TimeMachine({ rows }: { rows: RecordRow[] }) {
  const [country, setCountry] = useState<Country>('USA')
  const [wanted, setYear] = useState(1928)
  const available = Array.from(new Set(rows.map((row) => row.country))).sort((a, b) =>
    study.countries[a].localeCompare(study.countries[b]),
  )
  const here = rows.filter((r) => r.country === country)
  const years = Array.from(new Set(here.map((r) => r.year))).sort((a, b) => a - b)
  const year = closest(years, wanted)
  const spend = here.find((r) => r.year === year && r.kind === 'spend')
  const save = here.find((r) => r.year === year && r.kind === 'save')
  const settings = (spend ?? save)!
  const cases = [spend, save]
  const index = years.indexOf(year)
  return (
    <section aria-labelledby="machine" className="surface panel machine">
      <div className="eyebrow">Time machine</div>
      <h2 id="machine">What could the models see then?</h2>
      <p>
        Choose a year-end. Read each reconstructed forecast before looking at the eventual outcome.
        The menu lists years with at least one complete test.
      </p>
      <div className="choose">
        <label>
          Country
          <select value={country} onChange={(e) => setCountry(e.target.value as Country)}>
            {available.map((code) => (
              <option value={code} key={code}>
                {study.countries[code]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Forecast year
          <select value={year} onChange={(e) => setYear(+e.target.value)}>
            {years.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <div className="stepper">
          <button
            className="secondary"
            onClick={() => setYear(years[index - 1])}
            disabled={!index}
            aria-label="Earlier tested year"
          >
            ← Earlier
          </button>
          <button
            className="secondary"
            onClick={() => setYear(years[index + 1])}
            disabled={index === years.length - 1}
            aria-label="Later tested year"
          >
            Later →
          </button>
        </div>
      </div>
      <div role="status" className="machine-status">
        {study.countries[country]} · Forecast at the end of {year}. Plans begin in {year + 1}.
        {year !== wanted && ' The nearest tested year is shown.'}
      </div>
      <div className="duo">
        <div className="rule">
          <h3>Living off savings</h3>
          <p>
            Withdraw 4% of the original balance each year in constant purchasing power for 30 years.
          </p>
        </div>
        <div className="rule">
          <h3>Saving toward a goal</h3>
          <p>
            Contribute for 20 years. The target equals the balance if deposits grew at 2% a year
            after inflation. This defines a goal.
          </p>
        </div>
      </div>
      <p className="fine">
        Both rules use 60% domestic stocks, 40% government bonds, a 0.2% yearly fee and cash flows
        at the start of each year.
      </p>
      <div className="scroll" tabIndex={0} role="region" aria-label="Forecasts by method">
        <table className="then">
          <caption>
            Estimated probabilities at year-end {year} · {study.countries[country]}
          </caption>
          <thead>
            <tr>
              <th scope="col">Method</th>
              <th scope="col">
                Spend <span className="duration">30 years</span>
              </th>
              <th scope="col">
                Save <span className="duration">20 years</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {methods.map((key) => (
              <tr key={key}>
                <th scope="row">{aliases[key]}</th>
                {cases.map((row, i) => (
                  <td key={i}>
                    {row ? (
                      <span className="bar-value">
                        <span aria-hidden="true" className="mini-bar">
                          <i style={{ width: pct(row.p[key], 4) }} />
                        </span>
                        {pct(row.p[key])}
                      </span>
                    ) : (
                      'No complete test'
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fine">
        These forecasts include model and sampling error. A single outcome cannot establish
        calibration. During warm-up a learning model can return the unadjusted forecast.
      </p>
      <details className="reveal-results" key={country + year}>
        <summary>Reveal what happened in {study.countries[country]}</summary>
        <div className="duo">
          <Outcomes row={spend} />
          <Outcomes row={save} />
        </div>
      </details>
      <details>
        <summary>Starting conditions available at year-end {year}</summary>
        <p>
          Units are past standard deviations, limited to three in either direction. Zero may mean
          typical, unavailable or constant.
        </p>
        <dl className="metrics">
          {settings.features.map((v, j) => (
            <div key={j}>
              <dt>{features[j]}</dt>
              <dd>{sign(v, 2)}</dd>
            </div>
          ))}
        </dl>
      </details>
      <Notice />
    </section>
  )
}

function Overlap() {
  const h = study.high.h
  const first = study.high.periods[0].first - 1
  return (
    <figure className="overlap">
      <h3>Different start groups share most of the same years.</h3>
      <div className="strips" aria-hidden="true">
        {[0, 1].map((offset) => (
          <div key={offset}>
            <span>
              {first + offset + 1}–{first + offset + h}
            </span>
            <div className="strip" style={{ gridTemplateColumns: 'repeat(' + (h + 1) + ',1fr)' }}>
              {Array.from({ length: h }, (_, i) => (
                <i
                  style={{ gridColumn: i + 1 + offset }}
                  key={i}
                  className={(offset === 0 ? i === 0 : i === h - 1) ? 'unique' : ''}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <figcaption>
        Move the forecast date from {first} to {first + 1}. The next {h} years still share {h - 1}{' '}
        annual returns. The period boundary does not separate the evidence.
      </figcaption>
      <details>
        <summary>See the years in the diagram</summary>
        <table>
          <thead>
            <tr>
              <th>Issue</th>
              <th>First outcome year</th>
              <th>Last year</th>
            </tr>
          </thead>
          <tbody>
            {[first, first + 1].map((n) => (
              <tr key={n}>
                <th>{n}</th>
                <td>{n + 1}</td>
                <td>{n + h}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

export default function Method() {
  const lookup = useResource<{ rows: RecordRow[] }>('origins')
  const latest = Object.values(study.gate)
  return (
    <article className="method">
      <Head eyebrow="Method" title="Move forward a year at a time.">
        We replayed {count(study.n)} questions about fixed plans across {study.covered} countries.
        Each forecast uses only the rows through its own year from a later revision of the data.
      </Head>
      <section className="walk" aria-label="A walk-forward forecast in three steps">
        <div>
          <span>01 · Through year t</span>
          <h2>Fit on the past</h2>
          <p>
            Use returns and conditions observed through the forecast date. Train only on earlier
            questions whose full terms have ended.
          </p>
        </div>
        <div>
          <span>02 · From t + 1</span>
          <h2>Keep answers hidden</h2>
          <p>
            Simulate the plan. Lock its probability. Even an early shortfall stays hidden from
            training until the scheduled end.
          </p>
        </div>
        <div>
          <span>03 · At t + horizon</span>
          <h2>Unlock the outcome</h2>
          <p>
            Compare the quote with what happened. Earlier forecasts remain unchanged. The newly
            resolved example can inform the next fit.
          </p>
        </div>
      </section>
      {lookup.data ? <TimeMachine rows={lookup.data.rows} /> : <Loading error={lookup.error} />}
      <div className="method-body">
        <section>
          <h2>How the balances move</h2>
          <p>
            Stock and bond returns are adjusted for local inflation. Each year starts with a
            withdrawal or a deposit, followed by the portfolio return and a fee on assets. We
            rebalance annually. A last withdrawal that uses up the balance counts as paid.
          </p>
          <p>
            We evaluate plans with complete outcomes and enough earlier data for fitting. There are
            no taxes or trading costs. The sample excludes years without joint inputs, including
            gaps near market disruptions. The replay wall can start earlier because it requires no
            fitting history.
          </p>
        </section>
        <section>
          <h2>What the models assume</h2>
          <div className="duo methods">
            <div>
              <h3>Resolved base rate</h3>
              <p>
                Count earlier successes across countries for this rule. Add one example of each
                outcome to avoid absolute certainty.
              </p>
            </div>
            <div>
              <h3>Monte Carlo</h3>
              <p>
                Fit a joint bell curve to log stock and bond returns. Compare local data, US data
                used everywhere and a pooled sample. Each draw is independent across years.
              </p>
            </div>
            <div>
              <h3>World bootstrap</h3>
              <p>
                Draw short sequences of paired real returns across countries, restarting on average
                every five years or earlier at a gap or country boundary.
              </p>
            </div>
            <div>
              <h3>Regimes and trees</h3>
              <p>
                A hidden Markov model learns changing market states. A separate gradient-boosted
                tree model estimates success from the rule, world odds and starting conditions.
              </p>
            </div>
          </div>
          <p>
            The audit uses {count(study.settings.paths)} paths per simulator. The browser uses
            10,000 with a fixed generator. Each method’s simulation count is separate from the
            number of historical tests.
          </p>
        </section>
        <section>
          <h2>When does a correction get through?</h2>
          <p>
            The tilt adds a regularized adjustment to world log odds. Inputs are the log dividend
            yield, a real yield proxy, five-year inflation and ten-year real stock performance. Each
            is standardized using earlier and current rows. A typical starting point leaves the
            estimate unchanged. Recalibration separately tests changing the intercept and slope.
          </p>
          <div className="gate-flow">
            <b>World estimate</b>
            <span aria-hidden="true">→</span>
            <b>Check resolved errors</b>
            <span aria-hidden="true">→</span>
            <b>Apply tilt only if earned</b>
          </div>
          <p>
            For each plan type we require at least 300 resolved forecasts originally made with a
            fitted tilt. The gate opens only when its weighted Brier error is lower than the world
            model’s. A tie keeps it closed. Here are the decisions through {study.origin}.
          </p>
          <div className="duo gate-pair">
            {latest.map((row) => (
              <div key={row.kind}>
                <h3>
                  {row.kind === 'spend' ? 'Spending' : 'Saving'} · {row.gate ? 'open' : 'closed'}
                </h3>
                <p>
                  <b className="mono">{sign(row.delta, 5)}</b> in squared probability error, tilt
                  minus world. Based on {count(row.eligible)} overlapping questions.
                </p>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2>Count the years behind the questions</h2>
          <p>
            The longest full comparison has {study.grid['C1-30'].q} origin groups. Country-year
            pairs carry equal total weight within a comparison. The main contrasts then weight group
            averages equally. The reference intervals describe variation, with no assurance of
            independent groups.
          </p>
          <Overlap />
          <p>
            We also space forecasts a full horizon apart and try every starting offset. Support
            needs a positive reference interval and a positive mean at every offset. The reverse
            requires both to be negative. Shared shocks, reused training data and repeated
            comparisons still limit inference.
          </p>
        </section>
        <section>
          <h2>What did the blind procedure protect?</h2>
          <ol className="timeline">
            <li>
              <strong>Design in synthetic worlds.</strong> Estimate how often intervals cover a
              known target and choose the penalty by a prewritten rule.
            </li>
            <li>
              <strong>Rehearse on real inputs.</strong> Test the pipeline with independent dummy
              outcomes so aggregate frequencies remain hidden.
            </li>
            <li>
              <strong>Register publicly.</strong> Freeze the methods, data, versions, seeds and
              decision language under{' '}
              <a href={study.repo + '/tree/' + study.run.tag}>{study.run.tag}</a>.
            </li>
            <li>
              <strong>Reveal and preserve.</strong> Record the first historical scoring run on{' '}
              {study.run.started.slice(0, 10)} UTC. Reproduction checks the published output in
              temporary files.
            </li>
          </ol>
          <p>
            This is procedural blindness. AI systems have general knowledge of financial history.
            Revised data cannot recreate the exact information releases available at the time.
          </p>
          <a
            className="read-link"
            href={study.repo + '/blob/' + study.run.tag + '/PREREGISTRATION.md'}
          >
            Read the frozen protocol
          </a>
        </section>
        <Notice />
      </div>
    </article>
  )
}
