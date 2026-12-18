// Exercise the optional development server started by the documented quickstart.
import { launch, settle } from './browser.mjs'
import assert from 'node:assert/strict'

const address = process.argv[2]
assert.match(address, /^http:\/\/127\.0\.0\.1:\d+\/hindcast\/$/)
const browser = await launch()
const page = await browser.newPage()
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('response', (res) => {
  if (res.status() >= 400) errors.push(res.url())
})
try {
  const main = await page.goto(address, { waitUntil: 'networkidle', timeout: 90000 })
  assert.equal(main.status(), 200)
  await settle(page, '/')
  assert((await page.locator('.freq-caption').innerText()).includes('withdrawal'))
  await page.getByRole('button', { name: 'Saving toward a goal' }).click()
  await page.locator('.saving').waitFor()
  assert((await page.locator('.freq-caption').innerText()).includes('goal'))
  const pdf = await page.request.get(address + 'hindcast.pdf')
  assert.equal(pdf.status(), 200)
  assert((await pdf.body()).subarray(0, 5).equals(Buffer.from('%PDF-')))
  assert.deepEqual(errors, [])
  console.log('PASS development server, calculator, spending, saving and paper')
} finally {
  await browser.close()
}
