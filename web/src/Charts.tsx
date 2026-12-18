import { useState, type ReactNode } from 'react'
import { Wide } from './Wide'
import { scaleLinear } from 'd3-scale'
import { pct, sign, count, study, type Band } from './model'
import {
  models,
  names,
  decimals,
  range,
  horizons,
  type Audit,
  type Result,
  type Model,
  type LocalScore,
} from './audit'

export function DataTable({
  title,
  labels,
  rows,
  open = false,
}: {
  title: string
  labels: string[]
  rows: ReactNode[][]
  open?: boolean
}) {
  const table = (
    <div className="table-block">
      <p className="chart-note">{title}</p>
      <Wide title={title}>
        <table>
          <caption className="sr">{title}</caption>
          <thead>
            <tr>
              {labels.map((v, i) => (
                <th scope="col" key={i}>
                  {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((v, j) =>
                  j === 0 ? (
                    <th scope="row" key={j}>
                      {v}
                    </th>
                  ) : (
                    <td key={j}>{v}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
    </div>
  )
  return open ? (
    table
  ) : (
    <details className="values">
      <summary>{title}</summary>
      {table}
    </details>
  )
}

export function High({ other }: { other?: Band }) {
  const band = study.high
  const groups = [...band.periods].reverse()
  return (
    <section id="odds" className="surface panel high" tabIndex={-1}>
      <div className="eyebrow">{band.h} years · Domestic Monte Carlo · Both rules</div>
      <h2>The same high odds met different eras.</h2>
      <p>
        When the model quoted 90% or more, observed success ranged from{' '}
        <b>
          {pct(band.range[0])} to {pct(band.range[1])}
        </b>
        . A group is defined by forecast year. Each country and year pair receives equal weight
        within the group.
      </p>
      <figure>
        <div className="high-key">
          <span>
            <i className="worked" />
            Observed success
          </span>
          <span>
            <i className="diamond" />
            Mean forecast
          </span>
        </div>
        <div
          className="odds-plot"
          role="img"
          aria-label={groups
            .map(
              (r) =>
                r.first +
                ' to ' +
                r.last +
                ' observed ' +
                pct(r.observed) +
                ' versus forecast ' +
                pct(r.forecast),
            )
            .join('. ')}
        >
          {groups.map((r) => (
            <div className="odds-line" key={r.first}>
              <div>
                <strong>
                  {r.first}–{r.last}
                </strong>
                <small>{count(r.n)} questions</small>
              </div>
              <div className="rail">
                <div style={{ width: pct(r.observed, 4) }} />
                <i className="diamond" style={{ left: pct(r.forecast, 4) }} />
              </div>
              <span>
                {pct(r.observed)} <span>of plans worked</span>
              </span>
            </div>
          ))}
          <div className="odds-axis" aria-hidden="true">
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
        </div>
        <figcaption>
          Each bar runs from zero toward 100%. The observed rate and the mean quote use the same
          forecasts. Adjacent groups share outcome years. The differences describe this sample.
        </figcaption>
      </figure>
      <DataTable
        title="Read the high-odds data"
        labels={['Forecast years', 'Questions', 'Mean quote', 'Observed', 'Gap in points']}
        rows={groups.map((r) => [
          r.first + '–' + r.last,
          count(r.n),
          pct(r.forecast),
          pct(r.observed),
          sign(r.gap_pp),
        ])}
      />
      {other?.supported && (
        <aside className="counterexample">
          <h3>What about Hindcast’s own high forecasts?</h3>
          <p>
            In the same {other.h}-year band, Hindcast quoted an average of{' '}
            <b>{pct(other.forecast)}</b> across {count(other.n)} questions. Plans actually worked{' '}
            <b>{pct(other.observed)}</b> of the time ({sign(other.gap_pp)} points).
          </p>
          <p>
            Only {other.q} groups qualified, covering{' '}
            {Math.min(...other.periods.map((r) => r.first))}–
            {Math.max(...other.periods.map((r) => r.last))} starts. Their rates ranged from{' '}
            {pct(other.range[0])} to {pct(other.range[1])}. Each method puts different plans in this
            band. Comparing these rates directly would mix changes in the sample with changes in the
            method.
          </p>
          <DataTable
            title="Read Hindcast’s high-odds data"
            labels={['Forecast years', 'Questions', 'Mean quote', 'Observed', 'Gap in points']}
            rows={[...other.periods]
              .reverse()
              .map((r) => [
                r.first + '–' + r.last,
                count(r.n),
                pct(r.forecast),
                pct(r.observed),
                sign(r.gap_pp),
              ])}
          />
        </aside>
      )}
    </section>
  )
}

function Plot({ series, method }: { series: Band[]; method: Model }) {
  const x = scaleLinear([0, 1], [46, 304]),
    y = scaleLinear([0, 1], [238, 14])
  const valid = series.filter((r) => r.supported)
  const highest = valid.at(-1)
  return (
    <figure className="plot">
      <h3>{names[method]}</h3>
      <svg
        viewBox="0 0 320 280"
        className="chart"
        role="img"
        aria-label={
          names[method] +
          ' · Mean forecast versus observed frequency for ' +
          valid.length +
          ' supported bands. Values and group ranges follow in the table.'
        }
      >
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <path d={'M46 ' + y(t) + 'H304'} stroke="var(--line)" />
            <text x="39" y={y(t) + 5} textAnchor="end">
              {pct(t, 0)}
            </text>
            <text x={x(t)} y="263" textAnchor={t === 1 ? 'end' : 'middle'}>
              {pct(t, 0)}
            </text>
          </g>
        ))}
        <path d="M46 238L304 14" stroke="var(--muted)" strokeDasharray="5,5" strokeWidth="1.6" />
        {valid.map((r) => (
          <g key={r.band}>
            <path
              d={'M' + x(r.forecast) + ' ' + y(r.range[0]) + 'V' + y(r.range[1])}
              stroke="var(--blue)"
              strokeWidth="2"
            />
            <circle
              cx={x(r.forecast)}
              cy={y(r.observed)}
              r="5.5"
              fill="var(--blue)"
              stroke="var(--card)"
              strokeWidth="1.5"
            />
          </g>
        ))}
      </svg>
      <figcaption>
        {highest
          ? 'Highest supported band · ' +
            pct(highest.forecast) +
            ' quoted, ' +
            pct(highest.observed) +
            ' observed in ' +
            count(highest.n) +
            ' questions (' +
            highest.q +
            ' groups).'
          : study.language.no_band}
      </figcaption>
    </figure>
  )
}
function ChooseTerm({ term, pick }: { term: number; pick: (n: number) => void }) {
  return (
    <div className="toggle" role="group" aria-label="Horizon">
      {horizons.map((n) => (
        <button key={n} aria-pressed={term === n} onClick={() => pick(n)}>
          {n} yr
        </button>
      ))}
    </div>
  )
}

export function Reliability({ audit }: { audit: Audit }) {
  const [term, select] = useState(30)
  const [all, expand] = useState(false)
  const display = all ? models : models.slice(0, 4)
  const bands = audit.detail.bands.filter(
    (r) => r.h === term && display.some((m) => r.method === m),
  )
  const retained = bands.filter((r) => r.supported)
  const spread = range(retained.map((r) => r.gap_pp))
  return (
    <section id="reliability" className="surface panel reliability" tabIndex={-1}>
      <div className="eyebrow">Reliability · {term} years</div>
      <h2>Even similar probabilities have a wide range of outcomes.</h2>
      <p>
        Each dot compares a band’s mean forecast (horizontal) with its observed success (vertical).
        Dots below the diagonal indicate overprediction. Vertical lines span the groups of starting
        years. These are descriptive ranges.
      </p>
      <div className="choice-row">
        <ChooseTerm term={term} pick={select} />
        <button className="secondary" aria-expanded={all} onClick={() => expand(!all)}>
          {all ? 'Show four methods' : 'Show all methods'}
        </button>
      </div>
      <p role="status" className="fine">
        Observed minus quoted spans {sign(spread[0])} to {sign(spread[1])} points across{' '}
        {retained.length} displayed bands.{' '}
        {term === 10
          ? 'Only savings plans were tested at this horizon.'
          : 'Both types of plans are pooled here.'}
      </p>
      <div className="plots">
        {display.map((method) => (
          <Plot key={method} method={method} series={bands.filter((r) => r.method === method)} />
        ))}
      </div>
      <p className="fine">
        Ten-point bands include the lower edge. A rate needs 100 forecasts in at least two groups.
        In the top band a group needs 30 forecasts first. A dash means insufficient support. Counts
        include overlapping rules.
      </p>
      <DataTable
        title={'Reliability by band · ' + term + ' years'}
        labels={[
          'Method',
          'Band',
          'Raw',
          'Retained',
          'Groups',
          'Quote',
          'Observed',
          'Gap (pp)',
          'Group range',
        ]}
        rows={bands.map((r) => [
          names[r.method as Model],
          r.band * 10 + '–' + (r.band + 1) * 10 + '%',
          count(r.raw_n),
          count(r.n),
          r.q,
          ...(r.supported
            ? [
                pct(r.forecast),
                pct(r.observed),
                sign(r.gap_pp),
                r.range.map((t) => pct(t)).join(' – '),
              ]
            : ['—', '—', '—', '—']),
        ])}
      />
    </section>
  )
}

export function Intervals({ grid }: { grid: Audit['grid'] }) {
  const rows = Object.entries(grid)
  const ends = rows.flatMap(([, r]) => [...r.interval, ...r.naive])
  const limit = Math.ceil(100 * Math.max(...ends.map(Math.abs))) / 100
  const x = scaleLinear([-limit, limit], [0, 100])
  const interval = (r: Result, naive = false) => {
    const [lo, hi] = naive ? r.naive : r.interval
    return (
      <div className={'interval' + (naive ? ' naive' : '')} aria-hidden="true">
        <span style={{ left: x(lo) + '%', width: x(hi) - x(lo) + '%' }} />
        {!naive && <b style={{ left: x(r.mean) + '%' }} />}
      </div>
    )
  }
  const focal = grid['C1-20']
  const ci = (data: number[]) => data.map((v) => sign(v, 5)).join(' to ')
  return (
    <section id="uncertainty" className="surface panel uncertainty" tabIndex={-1}>
      <div className="eyebrow">Brier error · First minus second</div>
      <h2>The reference intervals often cross zero.</h2>
      <p>
        For the focal comparison, the difference was <strong>{sign(focal.mean, 5)}</strong>. Its{' '}
        {pct(focal.level, 0)} group interval ran from {ci(focal.interval)}. The alternative
        resamples countries and blocks of starting years. In shared-shock simulations this naive
        interval sometimes covered too little. It can also be wider on a particular sample.
      </p>
      <figure>
        <div
          className="forest"
          role="img"
          aria-label="Paired reference and naive intervals for every registered difference. Zero is marked at the center of each scale. Full values follow."
        >
          <div className="forest-line forest-title">
            <span>Test · years</span>
            <span>Origin groups</span>
            <span>Naive bootstrap</span>
          </div>
          {rows.map(([k, r]) => (
            <div key={k} className={'forest-line ' + (k === 'C1-20' ? 'focal' : '')}>
              <span>{k.replace('-', ' · ')}</span>
              {interval(r)}
              {interval(r, true)}
            </div>
          ))}
          <div className="forest-line forest-axis">
            <span />
            {[0, 1].map((j) => (
              <div key={j}>
                <span>−{limit}</span>
                <span>0</span>
                <span>+{limit}</span>
              </div>
            ))}
          </div>
        </div>
        <figcaption>
          Dots mark the equal-group estimates. Bars show the two reference intervals. The center
          line marks equal error. A positive value favors the second method. These intervals do not
          account for all sources of dependence.
        </figcaption>
      </figure>
      <DataTable
        title="Estimates, intervals and offset ranges"
        labels={[
          'Test',
          'Countries',
          'Questions',
          'Groups',
          'Difference',
          'Group interval',
          'Naive interval',
          'Spaced starts',
        ]}
        rows={rows.map(([k, r]) => [
          k,
          r.countries,
          count(r.n),
          r.q,
          sign(r.mean, 5),
          ci(r.interval),
          ci(r.naive),
          ci(range(r.phases)),
        ])}
      />
      <DataTable
        title="Inspect every group average"
        labels={['Test', 'Forecast years', 'Brier difference']}
        rows={rows.flatMap(([k, r]) =>
          r.groups.map((value, j) => [k, r.origins[j].join('–'), sign(value, 5)]),
        )}
      />
    </section>
  )
}

export function Countries({ rows, grid }: { rows: LocalScore[]; grid: Audit['grid'] }) {
  const [term, select] = useState(30)
  const [method, choose] = useState<Model>('TMC')
  const subset = rows.filter((row) => row.h === term)
  const groups = grid['C1-' + term].origins
    .map(([first, last], j) => ({ first, last, j }))
    .reverse()
  const countries = Object.keys(study.countries) as (keyof typeof study.countries)[]
  const worst = subset.reduce((r, k) => (r.brier[method] > k.brier[method] ? r : k))
  const shade = (v: number) => (v < 0.15 ? 0 : v < 0.25 ? 1 : v < 0.35 ? 2 : 3)
  return (
    <section id="countries" className="surface panel geography" tabIndex={-1}>
      <div className="eyebrow">Country by forecast era</div>
      <h2>The error changes across markets and years.</h2>
      <p>
        These are mean Brier losses. Lower is better. The number in each cell is the score. Longer
        underlines indicate greater error. Differences can reflect the mix of rules and missing
        history.
      </p>
      <div className="choice-row">
        <label>
          Method
          <select value={method} onChange={(e) => choose(e.target.value as Model)}>
            {models.map((k) => (
              <option key={k} value={k}>
                {names[k]}
              </option>
            ))}
          </select>
        </label>
        <ChooseTerm term={term} pick={select} />
      </div>
      <p role="status">
        The largest error in this view was <b>{decimals(worst.brier[method], 3)}</b> for{' '}
        {study.countries[worst.country]}, {worst.first}–{worst.last} ({count(worst.n)} questions).
        Small cells can be unstable.
      </p>
      <p className="chart-note table-block">
        {names[method]} · {term} years · A dash indicates no complete questions
      </p>
      <Wide title="Country error map">
        <table className="error-map">
          <caption className="sr">
            {names[method]} · {term} years · A dash indicates no complete questions
          </caption>
          <thead>
            <tr>
              <th scope="col">Country</th>
              {groups.map((r) => (
                <th scope="col" key={r.j}>
                  {r.first}–{r.last}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {countries.map((code) => (
              <tr key={code}>
                <th scope="row">{study.countries[code]}</th>
                {groups.map((g) => {
                  const cell = subset.find((r) => r.country === code && r.group === g.j)
                  if (!cell) return <td key={g.j}>—</td>
                  const score = cell.brier[method]
                  return (
                    <td key={g.j} className={'intensity-' + shade(score)}>
                      {decimals(score, 3)}
                      <small>n={cell.n}</small>
                      <i aria-hidden="true" style={{ width: pct(score, 4) }} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
    </section>
  )
}
