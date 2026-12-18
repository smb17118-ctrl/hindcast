import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { launch, local, routes, settle } from './browser.mjs'
const study = JSON.parse(readFileSync('src/generated/study.json', 'utf8'))
const browser = await launch()
const failures = [],
  requests = [],
  checks = []
const pass = (name) => {
  console.log('PASS', name)
  checks.push(name)
}
const clean = async (page) => {
  assert.equal(
    await page.evaluate(
      async () =>
        localStorage.length +
        sessionStorage.length +
        (await caches.keys()).length +
        (await indexedDB.databases()).length,
    ),
    0,
  )
  assert.deepEqual(await page.context().cookies(), [])
  assert.equal(await page.locator('meta[http-equiv="Content-Security-Policy"]').count(), 1)
}
async function visit(width, height, theme = 'light', scale = 1, touch = false) {
  const ctx = await browser.newContext({
    hasTouch: touch,
    colorScheme: theme,
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  })
  ctx.on('request', (req) => {
    const url = new URL(req.url())
    if (url.origin !== new URL(local).origin || url.search || req.method() !== 'GET')
      failures.push(req.url())
    requests.push(url.pathname)
  })
  ctx.on('response', (res) => {
    if (res.status() >= 400) failures.push([res.url(), res.status()])
  })
  const page = await ctx.newPage()
  page.on('pageerror', (err) => failures.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') failures.push(m.text())
  })
  // Keep the test off the developer's system clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    })
  })
  await page.goto(local + '#/', { waitUntil: 'networkidle' })
  await settle(page, '/')
  return page
}
const role = (page, kind, name) => page.getByRole(kind, { name, exact: true })
const btn = (page, name) => role(page, 'button', name)
const done = async (page) => {
  await page.locator('.answer[aria-busy=false]').waitFor()
  await page.locator('.receipt').waitFor()
}
async function forecastAnnouncement(page, caption) {
  const live = page.locator('.freq [aria-live=polite][aria-atomic=true]')
  const number = await live.locator('.frequency .big').innerText()
  assert.match(number, /^\d+$/)
  assert.equal(await role(live, 'heading', 'Approximately ' + number + ' of 100').count(), 1)
  assert((await live.ariaSnapshot()).includes('similar simulated histories ' + caption))
}
const noOverflow = async (page, id) => {
  const sizes = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])
  assert.equal(sizes[0], sizes[1], id + ' root overflow ' + sizes)
}
const accessible = async (page, name) => {
  const lens = await page
    .locator('button, input:not([type=checkbox]), select, summary, .mast a, .check, .footerlinks a')
    .evaluateAll((els) =>
      els
        .map((el) => {
          const box = el.getBoundingClientRect()
          return [
            el.getAttribute('aria-label') || el.innerText.trim().slice(0, 40) || el.id,
            box.width,
            box.height,
          ]
        })
        .filter(([, w, h]) => w > 0 && h > 0 && (w < 43.9 || h < 43.9)),
    )
  assert.deepEqual(lens, [], name + ' undersized targets ' + JSON.stringify(lens))
}
async function keyboard(page) {
  const press = (key) => page.keyboard.press(key)
  await press('Tab')
  assert(await page.locator('.skip').evaluate((el) => el === document.activeElement))
  await press('Enter')
  assert(await page.locator('main').evaluate((el) => el === document.activeElement))
  let path = []
  for (let i = 0; i < 16; i++) {
    await press('Tab')
    const focus = await page.evaluate(() => {
      const node = document.activeElement
      const s = getComputedStyle(node)
      return [
        node.id || node.textContent.slice(0, 40),
        node.matches(':focus-visible') &&
          s.outlineStyle !== 'none' &&
          parseFloat(s.outlineWidth) >= 2,
      ]
    })
    assert(focus[1], 'Focus indicator missing on ' + focus[0])
    path.push(focus[0])
    if (focus[0] === 'Saving toward a goal') {
      await press('Space')
      await page.locator('.saving').waitFor()
    }
    if (focus[0] === 'plan-amount') {
      await press('ControlOrMeta+a')
      await page.keyboard.type('6421')
      break
    }
  }
  assert(path.includes('Saving toward a goal') && path.includes('plan-amount'), path.join(','))
  await press('Tab')
  await press('ControlOrMeta+a')
  await page.keyboard.type('271089')
  await press('Tab')
  await done(page)
  assert.equal(await page.locator('#plan-target').inputValue(), '271,089')
  assert((await page.locator('.receipt').innerText()).includes('271,089'))
  assert((await page.locator('.receipt').innerText()).includes('6,421'))
  for (let i = 0; i < 10; i++) {
    await press('Tab')
    if (await btn(page, 'View receipt').evaluate((b) => document.activeElement === b)) break
  }
  assert(await btn(page, 'View receipt').evaluate((b) => document.activeElement === b))
  await press('Enter')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'receipt')
  pass('Keyboard-only skip link, visible focus, plan switch and input edits')
}

async function replaceAmount() {
  for (const touch of [false, true]) {
    const page = await visit(touch ? 390 : 1280, 844, 'light', 1, touch)
    const field = page.locator('#plan-target')
    for (const how of touch ? ['tap'] : ['click', 'tab', 'fill', 'paste']) {
      await btn(page, 'Reset').click()
      await done(page)
      assert.equal(await field.inputValue(), '40,000')
      if (how === 'fill') await field.fill('30000')
      else {
        if (how === 'tab') {
          await page.locator('#plan-amount').focus()
          await page.keyboard.press('Tab')
        } else if (how === 'tap') await field.tap()
        else await field.click()
        assert(
          await field.evaluate(
            (el) =>
              el === document.activeElement &&
              el.selectionStart === 0 &&
              el.selectionEnd === el.value.length,
          ),
          how,
        )
        if (how === 'paste') await page.keyboard.insertText('30,000')
        else await page.keyboard.type('30000')
      }
      await field.blur()
      assert.equal(await field.inputValue(), '30,000', how)
      await done(page)
      const text = await page.locator('.receipt').innerText()
      assert(text.includes('$30,000 spent yearly'), how)
    }
    await clean(page)
    await page.context().close()
  }
  pass('Replacing a formatted amount by click, Tab, fill, paste or touch updates the receipt')
}
try {
  await replaceAmount()
  const page = await visit(1440, 990)
  await forecastAnnouncement(page, 'funded every withdrawal.')
  await keyboard(page)
  await forecastAnnouncement(page, 'reached the goal.')
  pass('Accessible frequency and matching outcome for spending and saving')
  assert((await page.locator('.saving').innerText()).includes('Covered'))
  assert((await page.locator('.track-panel').innerText()).includes('outside the test grid'))
  assert(!page.url().includes('6421') && !page.url().includes('271089'))
  const read = async (sel) => page.locator(sel).first().innerText()
  const before = await read('.frequency .big')
  await btn(page, 'Copy link').click()
  const ratio = await page.evaluate(() => window.copied)
  assert(ratio.includes('ratio=') && !ratio.includes('amount=') && !ratio.includes('target='))
  await page.getByLabel('Include exact amounts').check()
  await btn(page, 'Copy link').click()
  const exact = await page.evaluate(() => window.copied)
  assert(exact.includes('amount=6421') && exact.includes('target=271089'))
  await page.goto(ratio)
  await page.reload()
  await done(page)
  assert.equal(await read('.frequency .big'), before)
  assert((await read('.scaled')).includes('ratio'))
  const shown = Number((await page.locator('#plan-target').inputValue()).replaceAll(',', ''))
  await page.locator('#plan-term').fill('26')
  await page.locator('#currency').selectOption('£')
  await done(page)
  assert(await page.locator('.scaled').isVisible())
  assert.equal(new URLSearchParams(page.url().split('?')[1]).get('ratio'), String(271089 / 6421))
  await page.locator('#plan-amount').fill('7000')
  await done(page)
  assert.equal(await page.locator('.scaled').count(), 0)
  assert.equal(Number(new URLSearchParams(page.url().split('?')[1]).get('ratio')), shown / 7000)
  pass('Ratio scaling is disclosed until a monetary edit commits the visible amounts')
  await page.goto(exact)
  await page.reload()
  await done(page)
  assert.equal(await read('.frequency .big'), before)
  assert.equal(await page.locator('#plan-amount').inputValue(), '6,421')
  assert.equal(await page.locator('#plan-target').inputValue(), '271,089')
  await role(page, 'link', 'Evidence').click()
  await settle(page, '/evidence')
  await role(page, 'link', 'Check a plan').click()
  await done(page)
  assert.equal(await page.locator('#plan-amount').inputValue(), '6,421')
  assert(!page.url().includes('amount='))
  pass('Ratio-only and explicit links restore forecasts, navigation retains local amounts')
  await page.locator('#plan-term').fill('25')
  await page
    .locator('.track-panel')
    .getByText(/no direct test/)
    .waitFor()
  assert((await read('.saving')).includes('Unadjusted'))
  await page.locator('#plan-term').fill('999')
  assert.equal(await page.locator('#plan-term').getAttribute('aria-invalid'), 'true')
  assert((await read('[role=alert]')).includes('last valid'))
  await page.locator('#plan-term').fill('30')
  await page.locator('#currency').selectOption('€')
  await page
    .locator('.receipt')
    .getByText(/€6,421/)
    .first()
    .waitFor()
  await page.locator('#plan-amount').fill('3,0')
  assert.equal(await page.locator('#plan-amount').getAttribute('aria-invalid'), 'true')
  await btn(page, 'Reset').click()
  await done(page)
  await btn(page, 'Living off savings').click()
  await page.locator('.saving').waitFor({ state: 'detached' })
  await page.locator('#plan-target').fill('1000000')
  await done(page)
  assert((await read('.answer')).includes('no money remains'))
  assert.equal(await read('.frequency .big'), '0')
  assert((await read('.receipt')).includes('<0.1%'))
  await btn(page, 'Reset').click()
  await done(page)
  await done(page)
  pass('Horizon mismatch, validation, currency and both modes')
  const receipt = await read('.receipt')
  for (const value of [
    study.run.tag,
    'Historical comparisons',
    'Three ways',
    'questions',
    'Hindcast',
    'Textbook',
    'Educational tool.',
  ])
    assert(receipt.includes(value), value)
  await page.locator('.hashes summary').click()
  for (const v of [study.run.freeze_commit, study.run.data_sha256, study.hash])
    assert((await read('.receipt')).includes(v))
  assert.equal(await page.locator('.verdict td').count(), Object.keys(study.grid).length)
  await btn(page, 'Explore history').click()
  await btn(page, 'Table').click()
  const select = page.locator('.pickers select')
  const missing = await select.first().getByRole('option', { name: 'Canada' }).getAttribute('value')
  await select.first().selectOption(missing)
  assert((await read('.window')).includes('Not enough data'))
  await select.first().selectOption({ label: 'USA' })
  await select.last().selectOption({ label: '1929' })
  assert((await read('.window')).includes('1929'))
  await page.locator('.table-scroll button').filter({ hasText: '1930' }).click()
  assert((await read('.window')).includes('1930'))
  await page.locator('.path-chart summary').click()
  assert.equal(
    await page.locator('.path-chart tbody tr').count(),
    1 + Number(await page.locator('#plan-term').inputValue()),
  )
  await btn(page, 'Wall').click()
  const previous = await read('.window h3')
  await page.locator('.wall-canvas').click({ position: { x: 140, y: 15 } })
  assert.notEqual(await read('.window h3'), previous)
  pass('Wall, missing cells, table equivalence, annual path and complete receipt')
  await btn(page, 'Use dark theme').click()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await role(page, 'link', 'Method').click()
  await settle(page, '/method')
  const windows = await page
    .locator('.overlap tbody tr')
    .evaluateAll((rows) =>
      rows.map((row) => Array.from(row.cells, (cell) => Number(cell.textContent))),
    )
  const [[a, startA, endA], [b, startB, endB]] = windows
  assert.equal(b, a + 1)
  assert.deepEqual([startA, endA, startB, endB], [a + 1, a + study.high.h, b + 1, b + study.high.h])
  assert(study.high.periods.some((group) => group.first === b))
  assert(study.high.periods.some((group) => group.last === a))
  assert((await read('.overlap h3')).includes(endA - startB + 1 + ' years in common'))
  const year = await page.locator('.choose select').last().inputValue()
  await btn(page, 'Later tested year').click()
  assert(+(await page.locator('.choose select').last().inputValue()) > +year)
  await page.locator('.reveal-results summary').click()
  assert.equal(await page.locator('.resolved').count(), 2)
  await page.locator('.choose select').first().selectOption('JPN')
  assert(!(await page.locator('.reveal-results').evaluate((el) => el.open)))
  assert.equal(await page.locator('.then tbody tr').count(), Object.keys(study.names).length)
  await role(page, 'link', 'Evidence').click()
  await settle(page, '/evidence')
  await btn(page, 'Show all methods').click()
  assert.equal(await page.locator('.plot').count(), Object.keys(study.names).length)
  await page.locator('#reliability').getByRole('button', { name: '10 yr' }).click()
  assert((await read('#reliability')).includes('Only savings'))
  await page.locator('#countries select').selectOption('WB')
  await page.locator('#scores select').selectOption('save-20')
  assert((await read('#scores')).includes('Saving · 20 years'))
  assert((await read('.counterexample')).includes('Hindcast'))
  await page.locator('.training summary').click()
  await page.locator('.training').getByRole('button', { name: 'Saving', exact: true }).click()
  assert.equal(await page.locator('.slope-plots svg').count(), 4)
  assert.equal(await page.locator('.training tbody th').first().innerText(), String(study.origin))
  await page.locator('.training summary').click()
  await page.locator('#design summary').first().click()
  assert((await read('#design')).includes('Shared shocks'))
  await clean(page)
  pass('Theme switch, time machine, outcome reveal, evidence filters and accessible tables')
  await page.context().close()
  for (const [width, height, scale] of [
    [360, 800, 1],
    [768, 1000, 1],
    [1440, 960, 1],
    [640, 480, 2],
    [360, 500, 2],
    [320, 550, 2],
  ]) {
    const p = await visit(width, height, 'dark', scale)
    for (const route of routes) {
      if (route !== '/') await p.goto(local + '#' + route, { waitUntil: 'networkidle' })
      await settle(p, route)
      const tag = route + ' ' + width + 'px @' + scale
      const agreement = await p.locator('footer').innerText()
      assert(
        agreement.includes('Educational tool.') && agreement.includes('Non-commercial use only.'),
      )
      await noOverflow(p, tag)
      await accessible(p, tag)
      if (route === '/') {
        await btn(p, 'View receipt').click()
        assert.equal(await p.evaluate(() => document.activeElement.id), 'receipt')
        await p.locator('.receipt .verdict td').first().waitFor()
        assert((await p.locator('.receipt').innerText()).includes(study.run.tag))
        for (const region of ['.receipt', '.track-panel']) {
          assert((await p.locator(region).innerText()).includes('subtract before rounding'))
        }
        await noOverflow(p, tag + ' receipt')
        await accessible(p, tag + ' receipt')
        if (width <= 800) {
          await p.locator('.wall-canvas').waitFor()
          const chooseYear = p.locator('.pickers select').last()
          const chart = p.locator('.path-chart svg')
          await chart.waitFor()
          await p.waitForFunction(() => {
            const s = document.querySelector('.path-chart svg')
            return s && Math.abs(s.viewBox.baseVal.width - s.getBoundingClientRect().width) < 2
          })
          const tick = await chart.locator('text').first().boundingBox()
          assert(tick && tick.height >= 12, tag + ' unreadable path axis')
          const verifyCell = async () => {
            const ticks = await p.locator('.wall .axis div span').evaluateAll((nodes) => {
              const visible = nodes.filter((n) => getComputedStyle(n).visibility === 'visible')
              const from = document.querySelector('.country-list').getBoundingClientRect().right
              const to = document.querySelector('.wall .scroll').getBoundingClientRect().right
              return (
                visible.length > 0 &&
                visible.every((n) => {
                  const t = n.getBoundingClientRect()
                  return t.left >= from - 1 && t.right <= to + 1
                })
              )
            })
            assert(ticks, tag + ' incomplete wall tick')
            assert(
              await chooseYear.evaluate((el) => {
                const canvas = document.querySelector('.wall-canvas').getBoundingClientRect()
                const box = document.querySelector('.wall .scroll').getBoundingClientRect()
                const labels = document.querySelector('.country-list').getBoundingClientRect()
                const x =
                  canvas.left + ((Number(el.value) + 0.5) * canvas.width) / el.options.length
                return x >= labels.right && x <= box.right
              }),
              tag + ' selected cell hidden',
            )
          }
          await verifyCell()
          await chooseYear.selectOption({ label: '1991' })
          await verifyCell()
          await chooseYear.selectOption({ label: '1870' })
          await verifyCell()
          await btn(p, 'Show later years').focus()
          await p.keyboard.press('Enter')
          assert(await p.locator('.wall .scroll').evaluate((el) => el.scrollLeft > 0))
          await chooseYear.selectOption({ label: '1929' })
          await verifyCell()
          await btn(p, 'Edit plan').click()
          assert.equal(await p.evaluate(() => document.activeElement.id), 'inputs')
          await btn(p, 'Saving toward a goal').click()
          await p.locator('.saving').waitFor()
          await btn(p, 'See updated estimate ↑').click()
          assert.equal(await p.evaluate(() => document.activeElement.id), 'answer')
          await noOverflow(p, tag + ' saving')
        }
      }
      if (route === '/evidence' || route === '/method') {
        await p.locator('details').evaluateAll((els) => els.forEach((el) => (el.open = true)))
        await noOverflow(p, tag + ' expanded')
        if (route === '/evidence' && width <= 360) {
          const map = p.locator('.wide').filter({ has: p.locator('.error-map') })
          const right = btn(map, 'Show columns to the right')
          const left = btn(map, 'Show columns to the left')
          await right.waitFor()
          assert(
            await map.locator('.scroll').evaluate((el) => {
              const second = el.querySelectorAll('thead th')[2].getBoundingClientRect()
              return second.right <= el.getBoundingClientRect().right + 1
            }),
            tag + ' second era is clipped',
          )
          for (let i = 0; i < 10 && (await right.isEnabled()); i++) {
            const previousX = await map.locator('.scroll').evaluate((el) => el.scrollLeft)
            await right.click()
            assert((await map.locator('.scroll').evaluate((el) => el.scrollLeft)) > previousX)
          }
          assert(await right.isDisabled())
          assert(
            await map
              .locator('.scroll')
              .evaluate(
                (el) =>
                  el.scrollWidth > el.clientWidth &&
                  el.scrollWidth - el.clientWidth - el.scrollLeft <= 1,
              ),
          )
          assert(
            await map
              .locator('.scroll')
              .evaluate(
                (el) =>
                  Math.abs(
                    el.querySelector('th').getBoundingClientRect().left -
                      el.getBoundingClientRect().left,
                  ) < 2,
              ),
          )
          assert(await left.isEnabled())
          await left.click()
          await accessible(p, tag + ' navigation')
        }
      }
      const credits = p.locator('.footerlinks a').first()
      await credits.focus()
      await p.waitForFunction(() => {
        const focused = document.activeElement
        if (!focused?.matches('.footerlinks a')) return false
        const rect = focused.getBoundingClientRect()
        return rect.top >= 0 && rect.bottom <= innerHeight && rect.width >= 44 && rect.height >= 44
      })
      await accessible(p, tag + ' footer')
      await noOverflow(p, tag + ' footer')
      await clean(p)
    }
    pass(
      width + ' CSS px @' + scale + 'x · five routes, expanded data, no clipping or small controls',
    )
    await p.context().close()
  }
  assert.deepEqual(failures, [])
  pass(
    'Network requests are same-origin GETs without input parameters, no client storage or page errors',
  )
  mkdirSync('test-results', { recursive: true })
  writeFileSync(
    'test-results/e2e.json',
    JSON.stringify({ checks, requests: [...new Set(requests)].sort(), hash: study.hash }, null, 2) +
      '\n',
  )
} finally {
  await browser.close()
}
