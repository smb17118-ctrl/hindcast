import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defaults, evaluate, type Source } from './src/engine'
import type { Lookup } from './src/model'

// Generate the opening screen with the worker's exact engine at build time.
// Never substitute a default for a custom plan or a failed data request.
function openings() {
  const file = (path: string) => JSON.parse(readFileSync(path, 'utf-8'))
  const panel: Source = file('public/data/returns.json')
  const lookup: Lookup & { hash: string } = file('public/data/bands.json')
  const study = file('src/generated/study.json')
  if (panel.hash !== study.hash || lookup.hash !== study.hash) throw Error('Mismatched inputs')
  return Object.fromEntries(
    (['spend', 'save'] as const).map((mode) => {
      const plan = defaults[mode]
      const r = evaluate(plan, panel, study.gate[mode])
      const receipts = lookup.receipts.filter(
        (row) =>
          row.kind === mode &&
          row.h === plan.term &&
          Math.min(9, Math.floor(10 * (row.method === 'USMC' ? r.us : r.p))) === row.band,
      )
      const range = lookup.ranges[String(plan.term)]
      return [
        mode,
        {
          r: { ...r, wall: [] },
          lookup: { receipts, ranges: mode === 'save' ? { [plan.term]: range } : {} },
        },
      ]
    }),
  )
}
const base = '/hindcast/'
const article: Plugin = {
  name: 'local-article',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'hindcast.pdf',
      source: readFileSync('../paper/hindcast.pdf'),
    })
  },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url?.split('?')[0] !== base + 'hindcast.pdf') return next()
      res.setHeader('Content-Type', 'application/pdf')
      res.end(readFileSync('../paper/hindcast.pdf'))
    })
  },
}
const earlyType: Plugin = {
  name: 'preload-local-type',
  apply: 'build',
  transformIndexHtml(_html, ctx) {
    return Object.keys(ctx.bundle ?? {})
      .filter((path) => path.endsWith('.woff2'))
      .sort()
      .map((file) => ({
        tag: 'link',
        injectTo: 'head-prepend' as const,
        attrs: {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          crossorigin: 'anonymous',
          href: base + file,
        },
      }))
  },
}
export default defineConfig(({ command }) => ({
  base,
  define: { __OPENINGS__: JSON.stringify(openings()) },
  plugins: [
    react(),
    article,
    earlyType,
    ...(command === 'serve'
      ? [
          {
            name: 'local-refresh',
            transformIndexHtml: (s: string) =>
              s.replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/, ''),
          },
        ]
      : []),
  ],
  build: { target: 'es2022', cssCodeSplit: true },
  test: { include: ['tests/*.test.ts'] },
}))
