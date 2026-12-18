// Render two explanatory plates and an unmodified view of the real calculator.
// Run from web, after the production build, via node checks/preview.mjs graphics.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { launch, local, settle } from './browser.mjs'

const read = (path) => readFileSync('../' + path)
const sha = (data) => createHash('sha256').update(data).digest('hex')
const ledger = JSON.parse(read('results/claims.json'))
const band = ledger.high
const other = ledger.detail.bands.find(
  (row) => row.method === 'HINDCAST' && row.h === band.h && row.band === 9,
)
const count = (n) => n.toLocaleString('en-US')
const pct = (n) => (100 * n).toFixed(1) + '%'
const signed = (n) => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(4)
const graphic = (path, kind) => 'data:' + kind + ';base64,' + read(path).toString('base64')
const logo = (name) => graphic('brand/' + name + '.svg', 'image/svg+xml')
const fonts = Object.entries({
  Inter: 'inter',
  Fraunces: 'fraunces',
  'JetBrains Mono': 'jetbrains-mono',
})
  .map(
    ([display, key]) =>
      "@font-face{font-family:'" +
      display +
      "';font-weight:100 900;src:url(" +
      graphic(
        'web/node_modules/@fontsource-variable/' +
          key +
          '/files/' +
          key +
          '-latin-wght-normal.woff2',
        'font/woff2',
      ) +
      ')}',
  )
  .join('\n')
const sources = [
  'brand/hindcast-mark.svg',
  'brand/hindcast-mark-small.svg',
  'brand/hindcast-icon.svg',
  'brand/lockup.svg',
  'web/checks/graphics.mjs',
  'web/vite.config.ts',
  'web/index.html',
  'web/package-lock.json',
  'web/src/generated/study.json',
  'web/public/data/returns.json',
  'web/public/data/bands.json',
  ...readdirSync('src')
    .filter((x) => /\.(css|tsx?)$/.test(x))
    .map((x) => 'web/src/' + x),
  'results/claims.json',
].sort()
const summary = {
  results: ledger.hash,
  inputs: Object.fromEntries(sources.map((p) => [p, sha(read(p))])),
  outputs: {},
}
const browser = await launch()
const intro = await browser.newPage({
  viewport: { width: 1440, height: 1020 },
  deviceScaleFactor: 1,
  colorScheme: 'light',
  reducedMotion: 'reduce',
})
const frame = await browser.newPage({
  viewport: { width: 1800, height: 1200 },
  deviceScaleFactor: 1,
})
function exportImage(path, bytes, width, height) {
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [width, height])
  assert(bytes.length < 5_000_000)
  writeFileSync('../' + path, bytes)
  summary.outputs[path] = { width, height, bytes: bytes.length, sha256: sha(bytes) }
  console.log(path, width, height, bytes.length)
}
const css = `
*{box-sizing:border-box}html,body{padding:0;margin:0}
body{color:#0e1b2a;background:#f7f5f0;font:28px/1.46 Inter;letter-spacing:-.012em}
:root{--ink:#0e1b2a;--muted:#4a5868;--blue:#1d4ed8;--rule:#d9d4c7;--paper:#f7f5f0;--mono:'JetBrains Mono'}
h1,h2,h3,p{margin:0}h1,h2{font:600 64px/1.07 Fraunces;letter-spacing:-.025em}
h3,.meta{color:var(--blue);font:570 22px/1.35 var(--mono);letter-spacing:.05em;text-transform:uppercase}
main{padding:54px 80px 0}header,footer,.row{display:flex;align-items:center;justify-content:space-between}
header{border-bottom:2px solid var(--rule);padding-bottom:24px}
footer{position:absolute;left:80px;bottom:36px;right:80px;border-top:2px solid var(--rule);padding-top:18px;color:var(--muted);font-size:21px}
footer span{font:500 20px var(--mono)}
.mono{font-family:var(--mono);font-variant-numeric:tabular-nums}.ink{color:var(--ink)}.blue{color:var(--blue)}
`
const footer = `<footer><span>JST R6 · CC BY-NC-SA 4.0 · results ${ledger.hash.slice(0, 12)}</span>Educational tool. Not advice, not a recommendation, not a promise.</footer>`
async function plate(file, body, styles) {
  await frame.setContent(
    '<!doctype html><meta charset="utf-8"><style>' +
      fonts +
      css +
      styles +
      '</style><main>' +
      body +
      '</main>' +
      footer,
  )
  await frame.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((i) => i.decode()))
  })
  const gap = await frame.evaluate(() => ({
    x: document.documentElement.scrollWidth - innerWidth,
    y:
      document.querySelector('footer').getBoundingClientRect().y -
      document.querySelector('main').getBoundingClientRect().bottom,
    heights: [...document.querySelectorAll('header,h1,.chart,.brief p,.brief h2,.base,.dek')].map(
      (el) => [el.tagName, Math.round(el.getBoundingClientRect().height)],
    ),
    outside: [...document.querySelectorAll('p,h1,h2,h3,span,section')].filter(
      (el) => el.getBoundingClientRect().right > innerWidth,
    ).length,
  }))
  console.log(file, gap)
  assert(gap.x === 0 && gap.y >= 12 && gap.outside === 0)
  exportImage(file, await frame.screenshot({ animations: 'disabled' }), 1800, 1200)
}

async function identity() {
  const quoted = await intro.locator('.frequency .big').innerText()
  const caption = await intro.locator('.freq-caption').innerText()
  const values = await intro.locator('#answer .track b').allInnerTexts()
  const term = +(await intro.locator('#plan-term').inputValue())
  const rec = ledger.detail.receipts.find(
    (r) =>
      r.method === 'HINDCAST' &&
      r.kind === 'spend' &&
      r.h === term &&
      r.band * 10 + '–' + (r.band + 1) * 10 + '%' === values[0],
  )
  assert(rec.supported && pct(rec.observed) === values[2])
  const colors = [
    ['Ink', '#0E1B2A'],
    ['Paper', '#F7F5F0'],
    ['Worked', '#1D4ED8'],
    ['Cone', '#A9C1F7'],
    ['Outcome', '#EA580C'],
    ['Shortfall', '#FB923C'],
  ]
  const marks = [16, 24, 32, 48, 64, 92]
    .map(
      (n) =>
        `<div><img width="${n}" height="${n}" src="${logo(n < 32 ? 'hindcast-mark-small' : 'hindcast-mark')}"><p>${n} px</p></div>`,
    )
    .join('')
  const palette = colors
    .map(
      ([name, hex]) =>
        `<div><i style="background-color:${hex}"></i>${name}<br><small>${hex}</small></div>`,
    )
    .join('')
  const body = `
  <header><img height="99" src="${logo('lockup')}"><div class="meta">Visual identity &nbsp; / &nbsp; a forecast checked against history</div></header>
  <div class="brand-grid">
  <div>
    <section class="anatomy">
      <h3>01 · Inside the H</h3>
      <img width="434" src="${logo('hindcast-mark')}">
      <svg width="520" height="410" aria-hidden="true">
        <g fill="none" stroke="#4a5868" stroke-width="2">
          <path d="M95 54V27H438V65H503"/>
          <path d="M284 138H462L485 198H503"/>
          <path d="M364 179H447V333H503"/>
        </g>
      </svg>
      <p class="a"><strong>Today and the horizon</strong>Two pillars frame a plan.</p>
      <p class="b"><strong>Possible paths</strong>Uncertainty grows with time.</p>
      <p class="d"><strong>What happened</strong>One path reaches the dot.</p>
    </section>
    <section class="sizes"><h3>02 · Scale</h3><div>${marks}<div class="icon"><img height="92" src="${logo('hindcast-icon')}"><p>App</p></div></div></section>
    <section class="colors"><h3>03 · Color and texture</h3><div>${palette}</div></section>
  </div>
  <div>
    <section class="type">
      <h3>04 · Type</h3><h2>Does 90% really<br>mean 90%?</h2>
      <p>Fraunces asks the question.<br>Inter explains the test.</p>
      <div class="mono">JetBrains Mono &nbsp; 0123456789</div>
    </section>
    <section class="slip">
      <div class="row"><span>HINDCAST RECEIPT</span><span>${term} YR</span></div>
      <div class="freq"><b>${quoted}</b> of 100</div>
      <p>${caption}</p>
      <hr><div class="row">Spending · ${values[0]} band <span>${count(rec.n)} tests</span></div>
      <div class="row">Observed <b class="blue">${pct(rec.observed)}</b></div>
      <div class="row">${rec.q} groups <span>${pct(rec.range[0])} – ${pct(rec.range[1])}</span></div>
    </section>
  </div></div>`
  const style = `
  .brand-grid{display:grid;grid-template-columns:1.57fr 1fr;gap:48px;margin-top:28px}
  .anatomy{position:relative;height:453px}
  .anatomy img{position:absolute;left:0;top:41px}
  .anatomy svg{position:absolute;top:45px;left:0}
  .anatomy p{position:absolute;left:523px;color:var(--muted);font-size:26px}
  .anatomy strong{display:block;font:600 33px/1.25 Fraunces;color:var(--ink);margin-bottom:5px}
  .a{top:71px}.b{top:202px}.d{top:337px}
  .sizes,.colors{border-top:2px solid var(--rule);padding:20px 0}
  .sizes>div,.colors>div{display:flex;align-items:end;justify-content:space-between}
  .sizes>div{margin-top:-22px;padding-right:18px}
  .sizes>div>div{text-align:center;min-width:64px;font:480 19px var(--mono)}
  .sizes img{display:block;margin:0 auto 8px}.colors{margin-top:5px}
  .colors>div{gap:12px;margin-top:17px}
  .colors>div>div{flex:1;font-size:21px;font-weight:550;line-height:1.38}
  .colors i{display:block;border:1px solid #0002;height:56px;margin:0 0 11px;border-radius:6px}
  .colors small{font:18px var(--mono);color:var(--muted)}
  .colors>div>div:last-child i{background-image:repeating-linear-gradient(135deg,transparent,transparent 8px,var(--ink) 8px,var(--ink) 11px)}
  .type{background:var(--ink);border-radius:12px;padding:37px 44px;color:white}
  .type h3{color:#a9c1f7}.type h2{font-size:61px;margin:22px 0 16px}
  .type p{color:#f7f5f0;font-size:27px;line-height:1.42}.type .mono{font-size:24px;color:#a9c1f7;margin-top:19px}
  .slip{position:relative;background:#fff;padding:40px 44px 42px;margin:26px 0 0;font:500 24px/1.64 var(--mono)}
  .slip:after,.slip:before{position:absolute;left:0;right:0;content:"";height:14px;background:radial-gradient(circle at 12px 0, var(--paper) 9px,transparent 10px) repeat-x;background-size:24px 14px;top:0}
  .slip:after{top:auto;bottom:0;transform:rotate(180deg)}
  .slip .freq{font-size:34px;line-height:1.2;margin:14px 0 9px}
  .slip .freq b{font-size:76px;letter-spacing:-.06em;color:var(--blue)}
  .slip p{font:25px/1.3 Inter;max-width:430px}.slip hr{border:0;border-top:2px dashed var(--rule);margin:20px 0 16px}`
  await plate('brand/brand-sheet.png', body, style)
}
async function abstract() {
  const a = ledger.pre.audit
  const grid = ledger.comparisons
  const f = ledger.focal
  const verdicts = Object.values(grid).map((r) => r.verdict)
  const bars = [...band.periods]
    .reverse()
    .map(
      (r) => `<div class="entry">
    <div class="date">${r.first}–${r.last}<small>${count(r.n)} questions</small></div>
    <div class="bar"><div style="width:${100 * r.observed}%"></div><i style="left:${100 * r.forecast}%"></i></div>
    <b class="blue">${pct(r.observed)}</b><span>${pct(r.forecast)}</span></div>`,
    )
    .join('')
  assert(band.supported && other.supported)
  const mistakes = Object.values(grid).filter((r) => r.comparison === 'C3')
  const negative = mistakes.every((r) => r.mean < 0)
  const supported = verdicts.filter((v) => v === 'Supported').length
  const body = `
  <header><img height="70" src="${logo('lockup')}"><div class="meta">Research in brief &nbsp; / &nbsp; ${a.first}–${a.last}</div></header>
  <h1>When a plan gets 90%, what happens next?</h1>
  <p class="dek">${count(a.questions)} overlapping questions. Usable stock and bond histories in ${a.eligible['30'].countries} of ${a.source_countries} economies.</p>
  <div class="deck">
    <section class="chart">
      <h3>Domestic Monte Carlo · ${band.h} years · 90% or higher</h3>
      <h2>High odds met different eras.</h2>
      <p>In ${count(band.n)} forecasts, plans worked <strong>${pct(band.observed)}</strong> of the time.<br>The weighted mean forecast was <strong>${pct(band.forecast)}</strong>.</p>
      <div class="entry labels"><div>Start dates</div><div class="ruler">0%<span>100%</span></div><div>Observed</div><div>Forecast</div></div>
      ${bars}
      <p class="note">Blue bars show observed success. Diamonds mark the mean quote. Both plan types enter. Each country and year pair gets equal weight.</p>
    </section>
    <section class="brief">
      <h3>Method</h3><h2>Ask before looking ahead.</h2>
      <p>Forecast from past returns. Only learn from plans that have finished.</p>
      <h3>Primary test · ${f.horizon} years</h3>
      <p>${f.sentence[0].toUpperCase() + f.sentence.slice(1).split('.')[0]}. Across ${f.q} groups, the Brier gap was <b>${signed(f.mean)}</b>.</p>
      <p class="bounds">Descriptive limits &nbsp; ${signed(f.interval[0])} to ${signed(f.interval[1])}</p>
      <h3>What went wrong</h3>
      <p>${negative ? 'The learned rule raised estimated error at all horizons. ' : ''}${mistakes.every((v) => v.verdict === 'Inconclusive') ? 'All three tests were inconclusive. ' : ''}${!ledger.latest.save.gate && !ledger.latest.spend.gate ? 'Neither adjustment passed the ' + a.last + ' cutoff.' : ''}</p>
    </section>
  </div>
  <section class="base"><strong>${supported} of ${verdicts.length} supported</strong><p>Windows share shocks and gaps can hide disasters. History alone cannot establish a household’s odds today.</p></section>`
  const style = `
  main{padding-top:38px}header{padding-bottom:18px}h1{font-size:68px;letter-spacing:-.031em;margin:28px 0 11px}
  .dek{font-size:28px;color:var(--muted)}
  .deck{display:grid;grid-template-columns:1.49fr 1fr;gap:48px;margin:28px 0 20px}
  h2{font-size:45px;margin:14px 0 18px}
  .chart{padding:28px 32px 24px;background:white;border-radius:10px;border:2px solid var(--rule)}
  .chart p,.brief p{font-size:26px;line-height:1.38}
  .entry{display:grid;grid-template-columns:192px 1fr 128px 124px;align-items:center;min-height:67px;font:520 27px var(--mono)}
  .entry small{display:block;color:var(--muted);font:420 21px Inter;margin-top:3px}
  .entry>span,.entry>b,.labels>div:nth-child(n+3){text-align:right}
  .entry.labels{font:580 21px Inter;min-height:52px;margin-top:14px;border-bottom:1px solid var(--rule);color:var(--muted)}
  .ruler{display:flex;justify-content:space-between}
  .bar{background:#ebeef3;height:24px;position:relative;border-radius:3px}
  .bar div{background:var(--blue);height:100%;border-radius:3px}
  .bar i{display:block;width:22px;height:22px;outline:3px solid white;background:var(--ink);position:absolute;top:1px;transform:translateX(-50%) rotate(45deg)}
  p.note{border-top:1px solid var(--rule);padding-top:16px;margin-top:13px;color:var(--muted);font-size:21px}
  .brief{padding:8px 0 0}.brief h3:not(:first-child){margin-top:20px;border-top:2px solid var(--rule);padding-top:16px;margin-bottom:10px}
  .brief p.bounds{font:500 22px var(--mono);color:var(--muted);margin-top:10px}
  .brief b{font-family:var(--mono);color:var(--blue)}.brief h2{font-size:40px}
  .base{display:grid;align-items:center;gap:40px;grid-template-columns:430px 1fr;background:var(--ink);color:#fff;padding:19px 34px;border-radius:10px}
  .base strong{font:600 38px Fraunces;letter-spacing:-.025em}.base p{font-size:24px;line-height:1.35}
  `
  await plate('paper/figures/visual-abstract.png', body, style)
}

try {
  await intro.goto(local + '#/', { waitUntil: 'networkidle' })
  await settle(intro, '/')
  await intro.getByText('Results ' + ledger.hash.slice(0, 12), { exact: true }).waitFor()
  exportImage('docs/calculator.png', await intro.screenshot({ animations: 'disabled' }), 1440, 1020)
  await identity()
  await abstract()
  writeFileSync('../docs/checks/graphics.json', JSON.stringify(summary, null, 2) + '\n')
} finally {
  await browser.close()
}
