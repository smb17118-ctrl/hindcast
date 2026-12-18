import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Grid, Icon, Loading, Notice, useResource } from './common'
import {
  count,
  encodePlan,
  entered,
  forecastPct,
  jump,
  label,
  matched,
  money,
  numeric,
  pct,
  sign,
  study,
  symbols,
  type Band,
  type Lookup,
} from './model'
import { defaults, exactGrid, type Outcome, type Plan, type Source } from './engine'
const Wall = lazy(() => import('./Wall'))

type Update = (p: Plan, keepScale?: boolean) => void
declare const __OPENINGS__: Record<Plan['mode'], { r: Outcome; lookup: Lookup }>
type Field = 'amount' | 'target' | 'term' | 'stocks' | 'fee'
function Inputs({ p, change, scaled }: { p: Plan; change: Update; scaled: boolean }) {
  const spend = p.mode === 'spend'
  const [bad, errors] = useState<Record<string, string>>({})
  const [draft, setDraft] = useState<Record<string, string>>({})
  const reset = (plan: Plan) => {
    errors({})
    setDraft({})
    change(plan)
  }
  const field = (
    key: Field,
    title: string,
    unit: string,
    help: string,
    min: number,
    max: number,
    inc: number,
    range = false,
  ) => {
    const formatted = key === 'amount' || key === 'target' ? count(p[key]) : String(p[key])
    const edit = (raw: string) => {
      const value = numeric(raw)
      const cents = key === 'amount' || key === 'target'
      const error =
        !Number.isFinite(value) ||
        value < min ||
        value > max ||
        (key === 'term' && !Number.isInteger(value))
          ? 'Enter ' +
            (key === 'term' ? 'whole years ' : '') +
            'from ' +
            count(min) +
            ' to ' +
            count(max) +
            '. Use a decimal point.'
          : cents && /\.\d{3,}/.test(raw)
            ? 'Use up to two decimal places.'
            : ''
      setDraft((d) => ({ ...d, [key]: raw }))
      errors((e) => ({ ...e, [key]: error }))
      if (!error) {
        // Preserve the original ratio for non-monetary edits. A monetary
        // edit starts a new plan using exactly the two displayed amounts.
        const input =
          scaled && cents
            ? { ...p, amount: numeric(count(p.amount)), target: numeric(count(p.target)) }
            : p
        change({ ...input, [key]: value }, !cents)
      }
    }
    const id = 'plan-' + key
    return (
      <div className={'field ' + (range ? 'with-slider' : '')}>
        <label htmlFor={id}>{title}</label>
        <div className={'number-field ' + (bad[key] ? 'invalid' : '')}>
          <input
            id={id}
            inputMode={key === 'term' ? 'numeric' : 'decimal'}
            autoComplete="off"
            spellCheck={false}
            value={draft[key] ?? formatted}
            aria-invalid={!!bad[key]}
            aria-describedby={id + '-hint'}
            onFocus={(e) => {
              // Commit the ungrouped text before selecting. An asynchronous value
              // change collapses the selection, appending the next entry to the old one.
              if (!bad[key]) {
                const plain = String(
                  key === 'amount' || key === 'target' ? numeric(count(p[key])) : p[key],
                )
                flushSync(() => setDraft((drafts) => ({ ...drafts, [key]: plain })))
              }
              e.currentTarget.select()
            }}
            onChange={(e) => edit(e.target.value)}
            onBlur={() => {
              if (!bad[key])
                setDraft((d) => {
                  const next = { ...d }
                  delete next[key]
                  return next
                })
            }}
          />
          <span>{unit}</span>
        </div>
        {range && (
          <input
            className="slider"
            aria-label={title + ' slider'}
            type="range"
            min={min}
            max={max}
            step={inc}
            value={p[key]}
            style={{ backgroundSize: ((p[key] - min) / (max - min)) * 100 + '% 4px, 100% 4px' }}
            onChange={(e) => {
              edit(e.target.value)
              setDraft((d) => {
                const next = { ...d }
                delete next[key]
                return next
              })
            }}
          />
        )}
        <span id={id + '-hint'} className={bad[key] ? 'error' : 'hint'}>
          {bad[key] || help}
        </span>
      </div>
    )
  }
  return (
    <section className="inputs surface" aria-label="Plan inputs" id="inputs" tabIndex={-1}>
      <div className="row-between">
        <h2>Your plan</h2>
        <button
          type="button"
          className="quiet reset"
          onClick={() => reset({ ...defaults[p.mode] })}
        >
          <Icon name="refresh" size={16} /> Reset
        </button>
      </div>
      <div className="modes" role="group" aria-label="Plan type">
        {(['spend', 'save'] as const).map((mode) => (
          <button
            type="button"
            aria-pressed={p.mode === mode}
            key={mode}
            onClick={() => {
              if (mode !== p.mode) reset({ ...defaults[mode], currency: p.currency })
            }}
          >
            {label(defaults[mode])}
          </button>
        ))}
      </div>
      {scaled && (
        <p className="fine scaled">
          Shared by ratio. The examples are rounded for display. Calculations use the original ratio
          until you edit an amount.
        </p>
      )}
      <div className="money-fields">
        {field(
          'amount',
          spend ? 'Savings today' : 'Yearly deposit',
          p.currency,
          spend ? 'Your opening balance.' : 'Paid at each year’s start.',
          0.01,
          1e13,
          1,
        )}
        {field(
          'target',
          spend ? 'Yearly spending' : 'Target balance',
          p.currency,
          spend ? pct(p.target / p.amount, 2) + ' of savings each year.' : 'Goal in today’s money.',
          0.01,
          1e13,
          1,
        )}
      </div>
      {field(
        'term',
        spend ? 'Years to cover' : 'Years of saving',
        'years',
        spend ? 'Withdraw at each year’s start.' : 'Contribute for this many years.',
        spend ? 10 : 5,
        40,
        1,
        true,
      )}
      {field(
        'stocks',
        'Share in stocks',
        '%',
        count(100 - p.stocks) + '% in domestic government bonds.',
        0,
        100,
        1,
        true,
      )}
      <div className="money-fields bottom-fields">
        {field('fee', 'Yearly fee', '%', 'Charged on assets.', 0, 10, 0.01)}
        <div className="field">
          <label htmlFor="currency">Currency</label>
          <select
            id="currency"
            value={p.currency}
            onChange={(e) => change({ ...p, currency: e.target.value }, true)}
          >
            {symbols.map((s, i) => (
              <option key={s} value={s}>
                {s} · {['Dollar', 'Euro', 'Pound', 'Yen', 'Won', 'Rupee'][i]}
              </option>
            ))}
          </select>
          <span className="hint">Symbol only. No FX.</span>
        </div>
      </div>
      {study.gate[p.mode].gate && (
        <div className="field">
          <label htmlFor="scenario">Starting conditions</label>
          <select
            id="scenario"
            value={p.preset}
            onChange={(e) => change({ ...p, preset: Number(e.target.value) }, true)}
          >
            {['Typical', 'Expensive stocks, low yields', 'Cheap stocks, high yields'].map(
              (s, i) => (
                <option key={i} value={i}>
                  {s}
                </option>
              ),
            )}
          </select>
          <span className="hint">
            Hypothetical, using data through {study.origin}. Typical leaves the estimate unchanged.
          </span>
        </div>
      )}
      {Object.values(bad).some(Boolean) && (
        <p className="error" role="alert">
          The result keeps the last valid value for each highlighted field.
        </p>
      )}
      <button type="button" className="return-answer secondary" onClick={() => jump('answer')}>
        See updated estimate ↑
      </button>
    </section>
  )
}

function Track({ row, compact = false }: { row?: Band; compact?: boolean }) {
  if (!row) return <p>{study.language.no_horizon} The simulation is still available.</p>
  const lo = row.band * 10
  if (!row.supported)
    return (
      <p>
        {study.language.no_band} {count(row.n)} usable forecasts in {row.q} groups.{' '}
        {row.raw_n !== row.n && count(row.raw_n) + ' before filtering.'}
      </p>
    )
  return (
    <div className="track">
      <p>
        In the{' '}
        <b>
          {lo}–{lo + 10}%
        </b>{' '}
        band, the average forecast was <b>{pct(row.forecast)}</b>. Plans worked{' '}
        <b>{pct(row.observed)}</b> of the time ({sign(row.gap_pp)} points).
      </p>
      <p className={compact ? 'fine' : ''}>
        {pct(row.range[0])} to {pct(row.range[1])} across {row.q} groups of starting years ·{' '}
        {count(row.n)} questions.
        {(!compact || row.band === 9) && (
          <>
            {' '}
            Qualifying groups span {Math.min(...row.periods.map((v) => v.first))}–
            {Math.max(...row.periods.map((v) => v.last))}.
          </>
        )}
      </p>
    </div>
  )
}

function SavingRange({ p, result, lookup }: { p: Plan; result: Outcome; lookup: Lookup }) {
  const info = lookup.ranges[String(p.term)]
  if (p.mode !== 'save') return null
  const adj = info?.latest ?? 0
  const values = result.raw.map((x, i) =>
    money(p.amount * Math.exp(x + (i === 0 ? -adj : adj)), p.currency),
  )
  return (
    <div className="saving">
      <div className="kicker">
        {info ? 'Adjusted' : 'Simulated'} middle 80% range · final balance
      </div>
      <strong className="mono">{values.join(' – ')}</strong>
      <p className="fine">
        {info
          ? 'Covered ' +
            pct(info.adjusted.coverage) +
            ' of ' +
            count(info.adjusted.n) +
            ' tested paths at ' +
            p.term +
            ' years across stock mixes at a 0.2% fee. Across groups, ' +
            pct(info.adjusted.coverage_range[0]) +
            ' to ' +
            pct(info.adjusted.coverage_range[1]) +
            '.'
          : 'Unadjusted. We have no coverage test for this term.'}{' '}
        Coverage can change.
      </p>
    </div>
  )
}

function FrequencyGrid({ hits }: { hits: number }) {
  const full = Math.floor(hits / 10) * 15,
    remaining = (hits % 10) * 15
  return (
    <svg className="waffle" width="147" height="147" viewBox="0 0 147 147" aria-hidden="true">
      <defs>
        <pattern id="stripe" width="5" height="5" patternUnits="userSpaceOnUse">
          <rect width="5" height="5" fill="#fb923c" />
          <path d="M-1 1L1 -1M0 5L5 0M4 6L6 4" stroke="#0e1b2a" strokeWidth="1.4" />
        </pattern>
        <pattern id="funded" width="15" height="15" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" rx="2" fill="var(--blue)" />
        </pattern>
        <pattern id="short" width="15" height="15" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" rx="2" fill="url(#stripe)" />
        </pattern>
      </defs>
      <path fill="url(#funded)" d={'M0 0H150V' + full + 'H' + remaining + 'v15H0Z'} />
      <path
        fill="url(#short)"
        d={'M' + remaining + ' ' + full + 'H150V150H0V' + (full + 15) + 'H' + remaining + 'Z'}
      />
    </svg>
  )
}

function Answer({
  p,
  result: r,
  lookup,
  updating,
}: {
  p: Plan
  result: Outcome
  lookup: Lookup
  updating: boolean
}) {
  const n = Math.round(100 * r.p)
  const record = matched(lookup.receipts, p, 'HINDCAST', r.p)
  const gate = study.gate[p.mode]
  return (
    <section
      id="answer"
      tabIndex={-1}
      aria-label="Hindcast forecast"
      className="surface answer"
      aria-busy={updating}
    >
      <div className="row-between">
        <div className="kicker blue">Hindcast estimate</div>
        <span className="mono fine">
          {p.term} years · {count(p.stocks)}% stocks
        </span>
      </div>
      <div className="freq">
        <div aria-live="polite" aria-atomic="true">
          <h2 className="frequency">
            <span className="sr">In approximately </span>
            <span className="big">{n}</span> <span className="outof">of 100</span>
          </h2>
          <p className="freq-caption">
            similar simulated histories{' '}
            {p.mode === 'spend' ? 'funded every withdrawal.' : 'reached the goal.'}
          </p>
        </div>
        <FrequencyGrid hits={n} />
      </div>
      {p.mode === 'spend' && p.target >= p.amount ? (
        <p className="fine">
          The first withdrawal takes all the savings or exceeds them. Under this rule no money
          remains to fund later withdrawals.
        </p>
      ) : (
        (n === 100 || n === 0) && (
          <p className="fine">Rounded to a whole number. Neither outcome is certain.</p>
        )
      )}
      <div className="mobile-plan">
        <p>
          {label(p)} · {entered(p.amount, p.currency)}{' '}
          {p.mode === 'spend' ? 'to start' : 'per year'} · {entered(p.target, p.currency)}{' '}
          {p.mode === 'spend' ? 'per year' : 'goal'}
        </p>
        <button onClick={() => jump('inputs')}>
          Edit plan <Icon name="down" size={16} />
        </button>
      </div>
      <div className="track-panel">
        <h3>
          <Icon name="book" /> How did similar forecasts hold up?
        </h3>
        <Track row={record} compact />
        {record && (
          <p className="fine">
            Hindcast’s historical rule · {p.term}-year {p.mode === 'spend' ? 'spending' : 'saving'}{' '}
            plans.{' '}
            {exactGrid(p)
              ? 'Your rule is in the test grid.'
              : 'Your settings are outside the test grid.'}
            {record.supported && ' We subtract before rounding.'}
          </p>
        )}
      </div>
      <SavingRange p={p} result={r} lookup={lookup} />
      <div className="compare">
        <div>
          <span>
            Textbook calculator <small>US history, bell curve</small>
          </span>
          <b>
            {Math.round(100 * r.us)} <span>of 100</span>
          </b>
        </div>
        <div>
          <span>
            World history, replayed <small>Actual windows</small>
          </span>
          <b>
            {r.total ? Math.round((100 * r.worked) / r.total) : '—'} <span>of 100</span>
          </b>
        </div>
      </div>
      <div className="buttons">
        <button className="primary" disabled={updating} onClick={() => jump('receipt')}>
          <Icon name="receipt" /> View receipt
        </button>
        <button className="secondary" disabled={updating} onClick={() => jump('history')}>
          Explore history <Icon name="down" size={16} />
        </button>
      </div>
      <p className="fine gate-note">
        {gate.gate ? study.language.gate_open : study.language.gate_closed} Based on 10,000
        simulated paths.
      </p>
    </section>
  )
}

function Receipt({
  p,
  r,
  lookup,
  updating,
  belowFold,
}: {
  p: Plan
  r: Outcome
  lookup: Lookup
  updating: boolean
  belowFold: boolean
}) {
  const [exact, include] = useState(false),
    [copied, setCopy] = useState('')
  useEffect(() => {
    setCopy('')
    include(false)
  }, [p])
  const url = location.origin + location.pathname + '#/?' + encodePlan(p, exact)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopy('Link copied')
    } catch {
      setCopy('Select the link to copy it')
    }
  }
  return (
    <section
      id="receipt"
      tabIndex={-1}
      className={belowFold ? 'receipt-wrap deferred-layout' : 'receipt-wrap'}
    >
      <div className="receipt-notes">
        <div className="eyebrow">Your record</div>
        <h2>Take the evidence with you.</h2>
        <p>
          The history here covers a group of plans like yours. It cannot tell which history comes
          next.
        </p>
        <button className="primary" disabled={updating} onClick={copy}>
          <Icon name="copy" /> Copy link
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={exact}
            onChange={(e) => {
              include(e.target.checked)
              setCopy('')
            }}
          />{' '}
          Include exact amounts
        </label>
        <p className="fine">
          {exact
            ? 'Anyone with this link can read your amounts.'
            : 'The link shows a ratio, plan type, years, fee, stock share and currency. Someone who knows one amount can infer the other.'}
        </p>
        <div aria-live="polite" className="blue">
          {copied}
        </div>
        {copied.startsWith('Select') && (
          <input aria-label="Plan link" value={url} readOnly onFocus={(e) => e.target.select()} />
        )}
        <h3>Check these yourself</h3>
        <ul>
          <li>Your actual fees and taxes</li>
          <li>Other income and spending flexibility</li>
          <li>Your holdings, including assets outside domestic stocks and bonds</li>
          <li>The time you need to cover</li>
        </ul>
      </div>
      <article className="receipt" aria-label="Hindcast receipt">
        <div className="ticket-header">
          <h3>HINDCAST RECEIPT</h3>
          <span>{study.origin} / R6</span>
        </div>
        <p>
          {label(p)} · {p.term} years · {p.stocks}% stocks · {p.fee}% annual fee
        </p>
        <p>
          {entered(p.amount, p.currency)} {p.mode === 'spend' ? 'to start' : 'each year'} ·{' '}
          {entered(p.target, p.currency)} {p.mode === 'spend' ? 'spent yearly' : 'goal'}
        </p>
        {(['HINDCAST', 'USMC'] as const).map((key, i) => {
          const value = i ? r.us : r.p
          return (
            <div className="receipt-part" key={key}>
              <h4>
                {i ? 'Textbook · US history' : 'Hindcast'} <b>{forecastPct(value)}</b>
              </h4>
              <Track row={matched(lookup.receipts, p, key, value)} />
            </div>
          )
        })}
        <p>
          Records pool overlapping {p.mode === 'spend' ? 'spending' : 'saving'} forecasts at{' '}
          {p.term} years where tested.{' '}
          {exactGrid(p) ? 'Your rule is on the grid.' : 'Your rule is off the exact grid.'} Bands
          include their lower edge. We subtract before rounding. Hindcast includes open and closed
          gates where applicable.
        </p>
        <div className="receipt-part">
          <h4>Historical comparisons</h4>
          <Grid mini />
        </div>
        <div className="receipt-part">
          <h4>Three ways this can be wrong</h4>
          <ul>
            <li>Prices and returns can change together.</li>
            <li>The record omits some market closures.</li>
            <li>Taxes or changing needs can alter the plan.</li>
          </ul>
        </div>
        <div className="receipt-part hashes">
          <a href={study.repo + '/tree/' + study.run.tag}>
            {study.run.tag} · {study.run.freeze_commit.slice(0, 12)}
          </a>
          <details>
            <summary>Full checksums</summary>Commit {study.run.freeze_commit}
            <br />
            Data {study.run.data_sha256}
            <br />
            Results {study.hash}
          </details>
          <Notice />
        </div>
      </article>
    </section>
  )
}

export default function Calculator({
  p,
  change,
  scaled,
}: {
  p: Plan
  change: Update
  scaled: boolean
}) {
  const opening = Object.entries(defaults[p.mode]).every(([name, v]) => p[name as keyof Plan] === v)
    ? __OPENINGS__[p.mode]
    : undefined
  const [needHistory, showHistory] = useState(false)
  const needData = needHistory || !opening
  const { data: source, error } = useResource<Source>('returns', needData)
  const lookup = useResource<Lookup>('bands', needData)
  const history = useRef<HTMLElement>(null)
  useEffect(() => {
    if (needHistory || !history.current) return
    const view = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) showHistory(true)
      },
      { rootMargin: '200px' },
    )
    view.observe(history.current)
    return () => view.disconnect()
  }, [needHistory, !!opening])
  const worker = useRef<Worker | null>(null),
    seq = useRef(0)
  const [last, setLast] = useState<{ p: Plan; r: Outcome }>(),
    [failed, fail] = useState('')
  useEffect(() => {
    if (!source) return
    worker.current = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })
    worker.current.onerror = () => fail('The simulation could not finish.')
    return () => worker.current?.terminate()
  }, [source])
  useEffect(() => {
    if (!source || !worker.current) return
    const id = ++seq.current
    worker.current.onmessage = ({ data }) => {
      if (id === data.id && id === seq.current) setLast({ p, r: data.outcome })
    }
    worker.current.postMessage({
      id,
      source: id === 1 ? source : undefined,
      plan: p,
      gate: study.gate[p.mode],
    })
  }, [p, source])
  const problem = error || lookup.error || failed
  const ready = last && lookup.data && !problem
  const snapshot = problem
    ? undefined
    : opening && (!ready || last.p !== p)
      ? { p, ...opening }
      : ready
        ? { p: last.p, r: last.r, lookup: lookup.data! }
        : undefined
  return (
    <>
      <header className="hero">
        <h1>
          Does 90% really{' '}
          <span>
            mean <em>90%?</em>
          </span>
        </h1>
        <p>
          Check a money plan against history in {study.covered} countries. See what the odds would
          have meant for people starting in different years.
        </p>
      </header>
      <div className="calculator">
        <Inputs p={p} change={change} scaled={scaled} />
        {snapshot ? (
          <Answer
            p={snapshot.p}
            result={snapshot.r}
            lookup={snapshot.lookup}
            updating={snapshot.p !== p}
          />
        ) : (
          <Loading error={problem} />
        )}
      </div>
      <div className="privacy">
        <span>
          <Icon name="lock" size={16} /> Runs entirely in your browser. Nothing you type is sent to
          a server.
        </span>
        <Notice />
      </div>
      {snapshot && (
        <>
          <section
            id="history"
            ref={history}
            className="history"
            tabIndex={-1}
            onFocus={() => showHistory(true)}
          >
            <div className="eyebrow">World history, replayed</div>
            <h2>Where did this plan work?</h2>
            <p className="lead">
              It worked in{' '}
              <strong>
                {count(snapshot.r.worked)} of {count(snapshot.r.total)}
              </strong>{' '}
              complete windows ({pct(snapshot.r.worked / snapshot.r.total)}). Neighboring windows
              share years. This replays your exact rule on past returns.
            </p>
            {snapshot.p.mode === 'spend' && snapshot.r.medianYears !== null && (
              <p>
                In windows that fell short, the median was {count(snapshot.r.medianYears)} full
                withdrawals.
              </p>
            )}
            <Suspense fallback={<Loading />}>
              {snapshot.r.wall.length > 0 ? (
                <Wall p={snapshot.p} result={snapshot.r} />
              ) : (
                <div className="pending-wall">
                  {needData ? (
                    <Loading />
                  ) : (
                    <button className="secondary" onClick={() => showHistory(true)}>
                      Load historical paths
                    </button>
                  )}
                </div>
              )}
            </Suspense>
          </section>
          <Receipt
            p={snapshot.p}
            r={snapshot.r}
            lookup={snapshot.lookup}
            updating={snapshot.p !== p}
            belowFold={!needData && !source}
          />
        </>
      )}
    </>
  )
}
