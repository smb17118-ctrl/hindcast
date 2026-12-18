import lighthouse from 'lighthouse'
import { launch } from 'chrome-launcher'
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { executablePath, local, live } from './browser.mjs'
const production = process.argv.includes('--live')
const target = production ? live : local
const dir = 'test-results/' + (production ? 'live-' : '') + 'lighthouse'
mkdirSync(dir, { recursive: true })
// Prefer the distribution's sandbox-enabled installation on Linux runners.
const systemChrome = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'].find((path) =>
  existsSync(path),
)
const chrome = await launch({
  chromePath: executablePath || systemChrome || chromium.executablePath(),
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
