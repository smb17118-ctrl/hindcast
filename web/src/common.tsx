import { useState, useEffect, type ReactNode } from 'react'
import { study, resource, sign } from './model'

const shapes: Record<string, ReactNode> = {
  moon: <path d="M20.4 14.4A9 9 0 0 1 9.6 3.6 9 9 0 1 0 20.4 14.4Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="13" height="13" rx="2" />
      <path d="M15 5V3H3v12h2" />
    </>
  ),
  receipt: <path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21V3Zm4 5h6m-6 4h6" />,
  down: <path d="m6 9 6 6 6-6" />,
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  refresh: <path d="M4 4v6h6M4 10a8.3 8.3 0 1 1 1.5 7" />,
  check: <path d="m4 12 5 5 11-11" />,
  out: <path d="M6 18 18 6M8 6h10v10" />,
  book: <path d="M12 6c-2-2-6-2-10-2v15c4 0 8 0 10 2 2-2 6-2 10-2V4c-4 0-8 0-10 2v15" />,
}
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shapes[name]}
    </svg>
  )
}
export function useResource<T>(path: string, enabled = true) {
  const [error, fail] = useState(''),
    [data, assign] = useState<T>()
  useEffect(() => {
    if (!enabled || data) return
    let active = true
    resource<T>(path)
      .then((x) => {
        if (active) assign(x)
      })
      .catch((err) => {
        if (active) fail(err.message)
      })
    return () => {
      active = false
    }
  }, [path, enabled, data])
  return { data, error }
}
export function Loading({ error }: { error?: string }) {
  return (
    <div role="status" className="loading">
      {error ? (
        <>
          <p>{error}</p>
          <button onClick={() => location.reload()}>Reload data</button>
        </>
      ) : (
        <>
          <span /> Loading the historical record…
        </>
      )}
    </div>
  )
}
export function Notice() {
  return (
    <p className="notice">
      Educational tool. Not advice, not a recommendation, not a promise. History can fail.
    </p>
  )
}
export function Grid({ mini = false }: { mini?: boolean }) {
  const labels = [
    'Local model vs world',
    'US abroad vs world',
    'World vs Hindcast',
    'Base rate vs Hindcast',
  ]
  return (
    <div className={'gridBox ' + (mini ? 'mini' : '')}>
      <table className="verdict">
        <caption className="sr">
          Predeclared comparisons by horizon. Supported favors the second method.
        </caption>
        <thead>
          <tr>
            <th scope="col">Comparison</th>
            {[10, 20, 30].map((n) => (
              <th key={n} scope="col">
                {n} yr
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, i) => (
            <tr key={i}>
              <th scope="row">
                <span className="mono">C{i + 1}</span> {label}
              </th>
              {[10, 20, 30].map((h) => {
                const item = study.grid[('C' + (i + 1) + '-' + h) as keyof typeof study.grid]
                return (
                  <td key={h}>
                    <span className={item.verdict === 'Supported' ? 'supported' : ''}>
                      {item.verdict}
                    </span>
                    {!mini && (
                      <>
                        <strong className="mono">{sign(item.mean, 4)}</strong>
                        <small>{item.sentence.replace(/^./, (s) => s.toUpperCase())}</small>
                      </>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">
        Supported favors the second method. Inconclusive means the historical direction check did
        not settle the comparison. Overlapping windows limit what we can infer.
      </p>
    </div>
  )
}
export function Head({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: ReactNode
  children: ReactNode
}) {
  return (
    <header className="page-head">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  )
}
