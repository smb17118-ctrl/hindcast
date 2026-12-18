import { Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Calculator from './Calculator'
import { base, decodeHash, encodePlan, nav, paths, study, type Route } from './model'
import type { Plan } from './engine'
import { Icon, Loading, Notice } from './common'
import './style.css'

const Evidence = lazy(() => import('./Evidence'))
const Method = lazy(() => import('./Method'))
const Pages = lazy(() => import('./Pages'))

function App() {
  const [locationState, setState] = useState(() => decodeHash(location.hash))
  const { plan, route, scaled } = locationState
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme:dark)').matches)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  useEffect(() => {
    function visit() {
      const next = decodeHash(location.hash)
      setState((prev) =>
        next.scaled && location.hash.split('?')[1] === encodePlan(prev.plan, false)
          ? { ...prev, route: next.route }
          : next,
      )
      window.scrollTo(0, 0)
      document.getElementById('main')?.focus({ preventScroll: true })
    }
    window.addEventListener('hashchange', visit)
    return () => window.removeEventListener('hashchange', visit)
  }, [])
  useEffect(() => {
    document.title =
      route === '/'
        ? 'Hindcast — money forecasts that show their track record'
        : nav[paths.indexOf(route)] + ' · Hindcast'
  }, [route])
  const link = (path: Route) => '#' + path + '?' + encodePlan(plan, false)
  function update(next: Plan, keepScale = false) {
    setState({ ...locationState, plan: next, scaled: keepScale && scaled, exact: false })
    history.replaceState(null, '', '#/?' + encodePlan(next, false))
  }
  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <header className="mast">
        <div className="wrap mast-inner">
          <a href={link('/')} className="brand" aria-label="Hindcast home">
            {dark ? (
              <>
                <img src={base + 'hindcast-icon.svg'} width="34" height="34" alt="" />
                Hindcast
              </>
            ) : (
              <img src={base + 'lockup.svg'} width="165" height="30" alt="Hindcast" />
            )}
          </a>
          <nav aria-label="Main">
            {paths.map((v, i) => (
              <a key={v} href={link(v)} aria-current={route === v ? 'page' : undefined}>
                {nav[i]}
              </a>
            ))}
          </nav>
          <button
            className="theme"
            aria-label={dark ? 'Use light theme' : 'Use dark theme'}
            onClick={() => setDark(!dark)}
          >
            <Icon name={dark ? 'sun' : 'moon'} size={22} />
          </button>
        </div>
      </header>
      <main id="main" className="wrap" tabIndex={-1}>
        <Suspense fallback={<Loading />}>
          {route === '/' ? (
            <Calculator p={plan} change={update} scaled={scaled} />
          ) : route === '/evidence' ? (
            <Evidence />
          ) : route === '/method' ? (
            <Method />
          ) : (
            <Pages limits={route === '/limits'} />
          )}
        </Suspense>
      </main>
      <footer className="footer">
        <div className="wrap">
          <div className="row-between">
            <div className="brand">
              <img src={base + 'hindcast-icon.svg'} alt="" width="34" height="34" />
              Hindcast
            </div>
            <div className="footerlinks">
              <a href={link('/limits')}>Limits</a>
              <a href={study.repo}>
                Source code <Icon name="out" size={15} />
              </a>
            </div>
          </div>
          <Notice />
          <p>
            Data from the{' '}
            <a href="https://www.macrohistory.net/database/">
              Jordà–Schularick–Taylor Macrohistory Database, R6
            </a>
            . Returns adjusted for inflation. Data and adaptations{' '}
            <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>.
            Non-commercial use only. <a href={link('/about')}>Full credits</a>.
          </p>
          <span className="mono">Results {study.hash.slice(0, 12)}</span>
        </div>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
