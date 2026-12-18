import { launch, settle, local } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
function luminance(hex) {
  if (/^#[a-f0-9]{3}$/i.test(hex)) hex = hex.replace(/[a-f0-9]/gi, (c) => c + c)
  const rgb = hex.match(/[a-f0-9]{2}/gi)
  assert.equal(rgb.length, 3)
  const [r, g, b] = rgb
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (values[0] + 0.05) / (values[1] + 0.05)
}
const browser = await launch()
const pairs = []
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ colorScheme: theme })
    await page.goto(local + '#/', { waitUntil: 'networkidle' })
    await settle(page, '/')
    const colors = await page.evaluate(() => {
      const computed = getComputedStyle(document.documentElement)
      const keys = [
        'ink',
        'paper',
        'card',
        'muted',
        'blue',
        'orange',
        'tint',
        'over',
        'edge',
        'white',
        'empty',
      ]
      return Object.fromEntries(keys.map((k) => [k, computed.getPropertyValue('--' + k).trim()]))
    })
    Object.assign(colors, { hatch: '#0e1b2a', shortfall: '#fb923c' })
    const check = (a, b, minimum) => {
      const ratio = contrast(colors[a], colors[b])
      pairs.push({ theme, a, b, ratio, minimum, pass: ratio >= minimum })
    }
    for (const bg of ['paper', 'card', 'tint', 'over']) {
      for (const fg of ['ink', 'muted', 'blue']) check(fg, bg, 4.5)
    }
    for (const bg of ['paper', 'card']) {
      check('orange', bg, 4.5)
      check('edge', bg, 3)
    }
    check('white', 'blue', 4.5)
    check('blue', 'empty', 3)
    check('muted', 'empty', 3)
    check('hatch', 'shortfall', 3)
    await page.close()
  }
} finally {
  await browser.close()
}
mkdirSync('test-results', { recursive: true })
writeFileSync('test-results/contrast.json', JSON.stringify(pairs, null, 2) + '\n')
const failed = pairs.filter((r) => !r.pass)
assert.deepEqual(failed, [])
console.log('PASS', pairs.length, 'contrast pairs, text ≥ 4.5, controls, marks and hatches ≥ 3')
