import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Wide } from './Wide'
import { scaleLinear } from 'd3-scale'
import { area, line } from 'd3-shape'
import { money, pct, study, count } from './model'
import type { Outcome, Plan, WallRow } from './engine'

function Matrix({
  rows,
  country,
  start,
  choose,
}: {
  rows: WallRow[]
  country: number
  start: number
  choose: (c: number, i: number) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const n = rows[0].cells.length
  useEffect(() => {
    const el = canvas.current!
    const draw = () => {
      if (!visible) return
      const style = getComputedStyle(el)
      const color = (name: string) => style.getPropertyValue('--' + name).trim()
      const w = el.clientWidth,
        h = el.clientHeight,
        d = Math.max(2, devicePixelRatio)
      if (!w || !h) return
      el.width = w * d
      el.height = h * d
      const g = el.getContext('2d')!
      g.scale(d, d)
      const cw = w / n,
        ch = h / rows.length
      rows.forEach((r, c) =>
        r.cells.forEach((cell, i) => {
          const x = i * cw,
            y = c * ch + 1,
            bw = cw - 0.8,
            bh = ch - 2.5
          g.fillStyle = cell === null ? color('empty') : cell.ok ? color('blue') : '#fb923c'
          g.fillRect(x, y, bw, bh)
          if (!cell || !cell.ok) {
            g.save()
            g.beginPath()
            g.rect(x, y, bw, bh)
            g.clip()
            if (cell === null) {
              g.fillStyle = color('muted')
              for (let t = 3; t < bh; t += 5) g.fillRect(x + bw / 2 - 0.7, y + t, 1.4, 1.4)
            } else {
              g.beginPath()
              g.strokeStyle = '#0e1b2a'
              g.lineWidth = 1
              for (let t = 0; t < bh + bw; t += 5) {
                g.moveTo(x, y + t)
                g.lineTo(x + bw, y + t - bw)
              }
              g.stroke()
            }
            g.restore()
          }
        }),
      )
      g.strokeStyle = color('ink')
      g.lineWidth = 2.5
      g.strokeRect(start * cw - 1, country * ch + 1, cw + 1, ch - 2)
      g.strokeStyle = color('card')
      g.lineWidth = 1.5
      g.strokeRect(start * cw + 0.6, country * ch + 2, cw - 1.9, ch - 4.4)
    }
    let visible = false
    const resize = new ResizeObserver(draw)
    resize.observe(el)
    const viewing = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        if (visible) draw()
      },
      { rootMargin: '600px' },
    )
    viewing.observe(el)
    const theme = new MutationObserver(draw)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      resize.disconnect()
      theme.disconnect()
      viewing.disconnect()
    }
  }, [country, start, rows, n])
  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="wall-canvas"
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        choose(
          Math.min(rows.length - 1, Math.floor(((e.clientY - box.y) * rows.length) / box.height)),
          Math.min(n - 1, Math.floor(((e.clientX - box.x) * n) / box.width)),
        )
      }}
    />
  )
}

function PathChart({ values, year, p }: { values: number[]; year: number; p: Plan }) {
  const container = useRef<HTMLDivElement>(null)
  const [width, resize] = useState(580)
  useLayoutEffect(() => {
    const node = container.current!
    const size = () => resize(Math.max(196, node.clientWidth))
    const observer = new ResizeObserver(size)
    observer.observe(node)
    size()
    return () => observer.disconnect()
  }, [])
  const last = values.length - 1
  const right = width - 20
  const x = scaleLinear().domain([0, last]).range([62, right])
  const peak = Math.max(...values, p.mode === 'save' ? p.target : 0, 1)
  const y = scaleLinear().domain([0, peak]).nice().range([176, 16])
  const fmt = new Intl.NumberFormat('en', {
    notation: peak < 1e15 ? 'compact' : 'scientific',
    maximumFractionDigits: 1,
  })
  const path = line<number>()
    .x((_d, i) => x(i))
    .y((d) => y(d))
  const shade = area<number>()
    .x((_d, i) => x(i))
    .y0(176)
    .y1((d) => y(d))
  return (
    <div className="path-chart" ref={container}>
      <svg
        role="img"
        aria-label={
          'Annual balance from ' +
          money(values[0], p.currency) +
          ' to ' +
          money(values[last], p.currency)
        }
        viewBox={'0 0 ' + width + ' 214'}
      >
        {y.ticks(4).map((t) => (
          <g key={t}>
            <path d={'M62 ' + y(t) + 'H' + right} stroke="var(--line)" />
            <text textAnchor="end" x={54} y={y(t) + 4}>
              {fmt.format(t)}
            </text>
          </g>
        ))}
        <path fill="var(--blue)" opacity=".1" d={shade(values)!} />
        <path stroke="var(--blue)" strokeWidth="3" fill="none" d={path(values)!} />
        {p.mode === 'save' && (
          <path stroke="var(--ink)" strokeDasharray="5 5" d={'M62 ' + y(p.target) + 'H' + right} />
        )}
        {[0, Math.floor(last / 2), last].map((i) => (
          <text key={i} x={x(i)} y="202" textAnchor="middle">
            {year + i - 1}
          </text>
        ))}
      </svg>
      <details>
        <summary>Annual balances in today’s money ({p.currency})</summary>
        <table>
          <thead>
            <tr>
              <th>Year end</th>
              <th>Balance</th>
            </tr>
          </thead>
          <tbody>
            {values.map((v, i) => (
              <tr key={i}>
                <th>{year + i - 1}</th>
                <td>{money(v, p.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

export default function Wall({ p, result }: { p: Plan; result: Outcome }) {
  const rows = result.wall
  const [c, setC] = useState(rows.findIndex((row) => row.code === 'USA'))
  const [selected, setStart] = useState(1929 - study.start)
  const [table, tabulate] = useState(false)
  const row = rows[c],
    start = Math.min(selected, row.cells.length - 1)
  const cell = row.cells[start],
    year = start + study.start
  const span = row.cells.length - 1
  const years = [study.start]
  for (let i = 15; i <= span - 11; i += 15) years.push(study.start + i)
  years.push(study.start + span)
  const status = cell ? (cell.ok ? 'Worked' : 'Did not') : 'Not enough data'
  const choose = (i: number, j: number) => {
    setC(i)
    setStart(j)
  }
  return (
    <div className="surface wall">
      <div className="row-between legend-row">
        <div className="legend">
          <span>
            <i className="worked" />
            Worked
          </span>
          <span>
            <i className="failed" />
            Did not
          </span>
          <span>
            <i className="no-data" />
            Not enough data
          </span>
        </div>
        <div className="toggle">
          <button aria-pressed={!table} onClick={() => tabulate(false)}>
            Wall
          </button>
          <button aria-pressed={table} onClick={() => tabulate(true)}>
            Table
          </button>
        </div>
      </div>
      {!table && (
        <Wide
          calendar={{ first: study.start, selected: start, count: row.cells.length }}
          title="History wall. Choose a country and year with the controls below."
        >
          <div className="wall-layout">
            <div className="axis">
              <span>First year</span>
              <div>
                {years.map((yr) => (
                  <span key={yr} style={{ left: (100 * (yr - study.start)) / span + '%' }}>
                    {yr}
                  </span>
                ))}
              </div>
              <span>Worked</span>
            </div>
            <div className="country-list">
              {rows.map((r, i) => (
                <span className={i === c ? 'selected' : ''} key={r.code}>
                  {r.name}
                </span>
              ))}
            </div>
            <Matrix rows={rows} country={c} start={start} choose={choose} />
            <div className="row-rates">
              {rows.map((r) => (
                <span key={r.code}>{r.total ? pct(r.worked / r.total, 0) : '—'}</span>
              ))}
            </div>
          </div>
        </Wide>
      )}
      <div className="pickers">
        <label>
          Country
          <select value={c} onChange={(e) => setC(+e.target.value)}>
            {rows.map((v, i) => (
              <option key={v.code} value={i}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          First year
          <select value={start} onChange={(e) => setStart(+e.target.value)}>
            {row.cells.map((_, j) => (
              <option key={j} value={j}>
                {study.start + j}
              </option>
            ))}
          </select>
        </label>
        <p className="fine">
          {table
            ? 'Select a start to inspect its path.'
            : 'Choose a cell or use the selectors to inspect a path.'}{' '}
          {row.name} ·{' '}
          {row.total
            ? count(row.worked) + ' of ' + count(row.total) + ' worked.'
            : 'No complete windows.'}
        </p>
      </div>
      {table && (
        <Wide className="table-scroll" title="All starts for selected country">
          <table>
            <thead>
              <tr>
                <th>First year</th>
                <th>Outcome</th>
                <th>{p.mode === 'spend' ? 'Years funded' : 'Final balance'}</th>
              </tr>
            </thead>
            <tbody>
              {row.cells.map((v, i) => (
                <tr key={i} className={i === start ? 'selected' : ''}>
                  <th>
                    <button
                      onClick={() => {
                        setStart(i)
                        document.getElementById('path')?.focus()
                      }}
                    >
                      {study.start + i}
                    </button>
                  </th>
                  <td>{v ? (v.ok ? 'Worked' : 'Did not') : 'Not enough data'}</td>
                  <td>
                    {v
                      ? p.mode === 'spend'
                        ? v.years
                        : money(v.values.at(-1)! * p.amount, p.currency)
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Wide>
      )}
      <div className="window" id="path" tabIndex={-1}>
        <div aria-live="polite">
          <p className="kicker">One historical path</p>
          <h3>
            {row.name} · {year}–{year + p.term - 1}
          </h3>
          <b className={cell ? (cell.ok ? 'blue' : 'error') : ''}>{status}</b>
          {cell ? (
            <p>
              {p.mode === 'spend'
                ? cell.years + ' of ' + p.term + ' withdrawals paid in full. '
                : ''}
              Final balance {money(cell.values.at(-1)! * p.amount, p.currency)}.{' '}
              {p.mode === 'save' ? 'The dashed line marks your goal.' : ''}
            </p>
          ) : (
            <p>Some years lack both usable asset returns. We leave this path blank.</p>
          )}
        </div>
        {cell && <PathChart values={cell.values.map((x) => x * p.amount)} year={year} p={p} />}
      </div>
      <p className="fine">
        JST R6 · Domestic stocks and government bonds · {study.size} source countries,{' '}
        {study.covered} with joint history. The first usable year follows the first CPI observation.
        Missing periods can hide severe losses.
      </p>
    </div>
  )
}
