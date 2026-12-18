import { mkdirSync, writeFileSync } from 'node:fs'
import { launch, local, routes, settle } from './browser.mjs'
const path = '../.cache/screens'
mkdirSync(path, { recursive: true })
const browser = await launch()
const quick = process.argv.includes('--quick')
// Very long single captures can repeat rows after a browser texture limit.
// Record the actual viewport down to the footer at native CSS resolution.
async function capture(page, file) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  if (quick || height < 15000) return page.screenshot({ path: file, fullPage: !quick })
  const { width, height: step } = page.viewportSize()
  const tiles = []
  for (let top = 0; top < height; top += step) {
    const offset = await page.evaluate(async (y) => {
      window.scrollTo({ top: y, behavior: 'instant' })
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return scrollY
    }, top)
    const png = await page.screenshot({ animations: 'disabled' })
    tiles.push({ offset, data: png.toString('base64') })
  }
  if (tiles.at(-1).offset + step !== height) throw Error('Long capture missed the footer')
  const assembly = await browser.newPage()
  try {
    const png = await assembly.evaluate(
      async ({ width, height, tiles }) => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d', { willReadFrequently: true })
        let end = 0
        for (const { offset, data } of tiles) {
          const img = new Image()
          img.src = 'data:image/png;base64,' + data
          await img.decode()
          if (offset > end || img.width !== width) throw Error('Non-contiguous screenshots')
          context.drawImage(img, 0, offset)
          end = offset + img.height
        }
        if (end !== height) throw Error('Unexpected screenshot height')
        return canvas.toDataURL().split(',')[1]
      },
      { width, height, tiles },
    )
    writeFileSync(file, Buffer.from(png, 'base64'))
  } finally {
    await assembly.close()
  }
}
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
        if (!quick) {
          await page.locator('.footer').scrollIntoViewIfNeeded()
          await page.evaluate(async () => {
            await document.fonts.ready
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            )
          })
        }
        await capture(page, path + '/' + name + '.png')
        console.log(name, await page.title())
      }
      await page.close()
    }
  }
} finally {
  await browser.close()
}
if (failures) process.exitCode = 1
