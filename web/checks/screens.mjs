import { mkdirSync } from 'node:fs'
import { launch, local, routes, settle } from './browser.mjs'
const path = '../.cache/screens'
mkdirSync(path, { recursive: true })
const browser = await launch()
const quick = process.argv.includes('--quick')
let failures = 0
try {
  for (const width of quick ? [1440, 360] : [360, 768, 1440]) {
    for (const theme of quick ? ['light'] : ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width, height: width < 600 ? 840 : 1000 },
        colorScheme: theme,
        reducedMotion: 'reduce',
      })
      page.on('pageerror', (err) => {
        console.error(err)
        failures++
      })
      page.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text())
      })
      for (const r of quick ? ['/'] : routes) {
        const name = (r.slice(1) || 'plan') + '-' + width + '-' + theme
        await page.goto(local + '#' + r, { waitUntil: 'networkidle' })
        await settle(page, r)
        await page.waitForLoadState('networkidle')
        const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        if (excess > 0) {
          failures++
          console.error(name, 'horizontal overflow', excess)
        }
        if (!quick && r === '/') {
          await page.locator('#history').scrollIntoViewIfNeeded()
          await page.locator('.wall-canvas').scrollIntoViewIfNeeded()
          await page.waitForFunction(() => document.querySelector('.wall-canvas')?.width > 300)
          await page.evaluate(() => window.scrollTo(0, 0))
        }
        await page.screenshot({ path: path + '/' + name + '.png', fullPage: !quick })
        console.log(name, await page.title())
      }
      await page.close()
    }
  }
} finally {
  await browser.close()
}
if (failures) process.exitCode = 1
