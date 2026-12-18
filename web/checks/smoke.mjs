import { launch, local, live, routes, settle } from './browser.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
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
    page.context().on('request', (req) => {
      const url = new URL(req.url())
      if (url.origin !== new URL(root).origin || url.search || req.method() !== 'GET')
        external.push(req.url())
    })
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push([res.url(), res.status()])
    })
    const response = await page.goto(root + '#' + route, {
      waitUntil: 'networkidle',
      timeout: 60000,
    })
    assert.equal(response.status(), 200)
    if (route === '/' && root === live) {
      const expected = JSON.parse(readFileSync('../docs/checks/browser.json', 'utf8'))
      assert.equal(expected.hash, study.hash)
      assert.equal(
        createHash('sha256')
          .update(await response.body())
          .digest('hex'),
        expected.index,
      )
      console.log('PASS published entry point matches the tested build')
    }
    await settle(page, route)
    await page.getByText('Results ' + study.hash.slice(0, 12), { exact: true }).waitFor()
    assert.equal(await page.locator('main h1').count(), 1)
    const policy = page.locator('meta[http-equiv="Content-Security-Policy"]')
    assert.equal(await policy.count(), 1)
    const directives = (await policy.getAttribute('content')).split(';').map((r) => r.trim())
    for (const rule of [
      "default-src 'self'",
      "connect-src 'self'",
      "form-action 'none'",
      "object-src 'none'",
    ]) {
      assert(directives.includes(rule), 'Missing restriction ' + rule)
    }
    assert.equal(await page.locator('meta[name="referrer"]').getAttribute('content'), 'no-referrer')
    assert((await page.locator('footer').innerText()).includes('Educational tool.'))
    const credits = await page.locator('footer').innerText()
    assert(credits.includes('CC BY-NC-SA 4.0') && credits.includes('Non-commercial use only.'))
    assert(credits.includes('Results ' + study.hash.slice(0, 12)))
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
      for (const file of [
        'data/bands.json',
        'data/evidence.json',
        'data/origins.json',
        'data/returns.json',
        'lockup.svg',
        'hindcast-icon.svg',
        'third-party.txt',
      ]) {
        const asset = await page.request.get(root + file)
        assert.equal(asset.status(), 200, file)
        assert(
          (await asset.body()).equals(readFileSync('public/' + file)),
          file + ' differs from the release',
        )
      }
      console.log('PASS study inputs, artwork and attribution match the checkout')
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
      await page.locator('#plan-term').fill('25')
      await page
        .locator('.track-panel')
        .getByText(/no direct test/)
        .waitFor()
      assert((await page.locator('.saving').innerText()).includes('Unadjusted'))
      assert(new URL(page.url()).hash.includes('ratio='))
      assert(!/[?&](amount|target)=/.test(page.url()))
      const before = await page.locator('.frequency .big').innerText()
      const linked = await page.reload({ waitUntil: 'networkidle', timeout: 60000 })
      assert.equal(linked.status(), 200)
      await settle(page, '/')
      await page.locator('.scaled').waitFor()
      assert.equal(await page.locator('#plan-term').inputValue(), '25')
      assert.equal(await page.locator('.frequency .big').innerText(), before)
      assert((await page.locator('.saving').innerText()).includes('Unadjusted'))
      console.log('PASS shared link restores an off-grid plan without borrowing evidence')
    }
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0)
    assert.deepEqual(await page.context().cookies(), [])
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
