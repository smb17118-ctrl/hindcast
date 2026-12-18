import lighthouse from 'lighthouse'
import { launch } from 'chrome-launcher'
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { executablePath, local, live } from './browser.mjs'
const production = process.argv.includes('--live')
const target = production ? live : local
const dir = 'test-results/' + (production ? 'live-' : '') + 'lighthouse'
mkdirSync(dir, { recursive: true })
// Use the same installed browser as the interaction tests. Playwright's
// headless shell avoids starting unrelated desktop services inside Linux CI.
async function headlessShell() {
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  const browser = await chromium.launch({
    headless: true,
    args: ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + port],
  })
  return { port, kill: () => browser.close() }
}
const chrome = !executablePath
  ? await headlessShell()
  : await launch({
      chromePath: executablePath,
      chromeFlags: [
        '--headless=new',
        '--no-first-run',
        '--disable-dev-shm-usage',
        '--disable-background-networking',
        '--disable-extensions',
        '--disable-sync',
        '--disable-default-apps',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
      ],
    })
const required = { performance: 90, accessibility: 95, 'best-practices': 95 }
try {
  // Measure a cold navigation after the browser itself has started, without
  // touching any URL, fonts or assets from the target first.
  await new Promise((ready) => setTimeout(ready, 3000))
  const result = await lighthouse(target, {
    port: chrome.port,
    logLevel: 'error',
    output: ['json', 'html'],
    onlyCategories: Object.keys(required),
    formFactor: 'mobile',
  })
  if (!result || result.lhr.runtimeError)
    throw new Error(JSON.stringify(result?.lhr?.runtimeError || 'missing result'))
  const { lhr, report } = result
  if (process.env.HINDCAST_TRACE === '1' && !production)
    writeFileSync(dir + '/trace.json', JSON.stringify(result.artifacts.Trace))
  const scores = Object.fromEntries(
    Object.entries(lhr.categories).map(([key, c]) => [key, Math.round(c.score * 100)]),
  )
  const title = lhr.audits['document-title']
  const summary = {
    url: lhr.finalDisplayedUrl,
    version: lhr.lighthouseVersion,
    browser: lhr.environment.hostUserAgent,
    benchmark: lhr.environment.benchmarkIndex,
    fetchTime: lhr.fetchTime,
    formFactor: lhr.configSettings.formFactor,
    throttlingMethod: lhr.configSettings.throttlingMethod,
    scores,
    required,
    metrics: Object.fromEntries(
      [
        'first-contentful-paint',
        'largest-contentful-paint',
        'cumulative-layout-shift',
        'total-blocking-time',
        'speed-index',
        'interactive',
      ]
        .filter((k) => lhr.audits[k])
        .map((k) => [k, lhr.audits[k].displayValue]),
    ),
    notes: lhr.runWarnings,
  }
  writeFileSync(dir + '/summary.json', JSON.stringify(summary, null, 2) + '\n')
  writeFileSync(dir + '/report.json', report[0])
  writeFileSync(dir + '/report.html', report[1])
  console.log(JSON.stringify(summary, null, 2))
  const failed = Object.entries(required).filter(([id, score]) => !(scores[id] >= score))
  if (failed.length || !title?.score) {
    for (const [id, a] of Object.entries(lhr.audits))
      if (a.score !== null && a.score < 0.9)
        console.log(id, a.score, a.displayValue || a.explanation || '')
    process.exitCode = 1
  } else console.log('PASS Lighthouse mobile')
} finally {
  await chrome.kill()
}
