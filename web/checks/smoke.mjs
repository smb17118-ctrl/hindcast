import { launch, local, live, routes, settle } from './browser.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const study = JSON.parse(readFileSync('src/generated/study.json', 'utf8'))
const root = process.argv.includes('--live') ? live : local
const browser = await launch()
const errors = [],
  external = []
try {
  for (const route of routes) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 930 } })
    page.on('pageerror', (err) => errors.push(String(err)))
    page.on('request', (req) => {
      if (new URL(req.url()).origin !== new URL(root).origin) external.push(req.url())
    })
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push([res.url(), res.status()])
    })
    const response = await page.goto(root + '#' + route, {
      waitUntil: 'networkidle',
      timeout: 60000,
    })
    assert.equal(response.status(), 200)
    await settle(page, route)
    await page.getByText('Results ' + study.hash.slice(0, 12), { exact: true }).waitFor()
    assert.equal(await page.locator('main h1').count(), 1)
    assert.equal(await page.locator('meta[http-equiv="Content-Security-Policy"]').count(), 1)
    assert((await page.locator('footer').innerText()).includes('Educational tool.'))
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0)
    assert.deepEqual(await page.context().cookies(), [])
    if (route === '/about') {
      const pdf = await page
        .getByRole('link', { name: 'Research paper (PDF)' })
        .getAttribute('href')
      const url = new URL(pdf, root)
      assert.equal(url.origin, new URL(root).origin)
      const article = await page.request.get(url.href)
      assert.equal(article.status(), 200)
      assert.deepEqual(await article.body(), readFileSync('../paper/hindcast.pdf'))
      console.log('PASS published PDF matches the paper')
    }
    if (route === '/') {
      const plan = await page.locator('.freq-caption').textContent()
      assert(plan.includes('withdrawal'))
      await page.getByRole('button', { name: 'Saving toward a goal' }).click()
      await page.locator('.saving').waitFor()
      assert((await page.locator('.freq-caption').textContent()).includes('goal'))
      await page.getByRole('button', { name: 'Explore history' }).click()
      await page.getByRole('button', { name: 'Table', exact: true }).click()
      await page.locator('.table-scroll table').waitFor()
      assert((await page.locator('.receipt').innerText()).includes(study.run.tag))
    }
    console.log('PASS', response.status(), root + '#' + route, await page.title())
    await page.close()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log(
    'PASS same-origin, no page errors, CSP, no storage, both modes, wall table, registry tag',
    study.hash,
  )
} finally {
  await browser.close()
}
