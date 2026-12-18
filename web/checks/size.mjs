import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const html = readFileSync('dist/index.html', 'utf8')
const scripts = readdirSync('dist/assets').filter(
  (x) => x.endsWith('.js') && (html.includes(x) || x.includes('worker')),
)
const total = scripts.reduce(
  (sum, f) => sum + gzipSync(readFileSync('dist/assets/' + f)).byteLength,
  0,
)
console.log('Initial JavaScript with simulation worker (gzip bytes)', total)
if (!scripts.length || total > 200000) process.exit(1)
