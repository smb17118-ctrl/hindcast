import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch, local, routes, settle } from './browser.mjs'
const browser = await launch()
const results = []
const budget = ['serious', 'critical']
try {
  for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 920 },
      colorScheme: theme,
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    for (const r of routes) {
      await page.goto(local + '#' + r, { waitUntil: 'networkidle' })
      await settle(page, r)
      if (r === '/') {
        await page.getByRole('button', { name: 'Explore history' }).click()
        await page.locator('.wall-canvas').waitFor()
      }
      const result = await new AxeBuilder({ page }).analyze()
      const violations = result.violations.map(({ id, impact, nodes, help }) => ({
        id,
        impact,
        help,
        count: nodes.length,
        examples: nodes.slice(0, 4).map((n) => [n.target, n.failureSummary]),
      }))
      console.log(theme, r, result.passes.length, 'rules passed', violations.length, 'violations')
      if (violations.length) console.log(JSON.stringify(violations))
      results.push({
        theme,
        route: r,
        engine: result.testEngine.version,
        rules: result.passes.length,
        manual: result.incomplete.map((x) => x.id),
        violations,
      })
    }
    await context.close()
  }
} finally {
  await browser.close()
}
mkdirSync('test-results', { recursive: true })
writeFileSync('test-results/axe.json', JSON.stringify(results, null, 2) + '\n')
if (
  results.length !== routes.length * 2 ||
  results.some((r) => r.violations.some((v) => budget.includes(v.impact)))
)
  process.exitCode = 1
else console.log('PASS zero serious or critical axe violations across ten route/theme combinations')
