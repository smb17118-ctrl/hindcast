// Run against one built site. Retain individual evidence even if a later check fails.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const tests = ['lighthouse', 'smoke', 'e2e', 'contrast', 'axe']
const records = {}
mkdirSync('test-results', { recursive: true })
for (const test of tests) {
  console.log('Checking', test)
  process.exitCode = 0
  try {
    await import('./' + test + '.mjs')
    records[test] = process.exitCode === 0
  } catch (error) {
    console.error(error)
    records[test] = false
  }
}
const study = JSON.parse(readFileSync('src/generated/study.json', 'utf8'))
const index = createHash('sha256').update(readFileSync('dist/index.html')).digest('hex')
writeFileSync(
  'test-results/quality.json',
  JSON.stringify({ records, hash: study.hash, index }, null, 2) + '\n',
)
console.log(records)
process.exitCode = Object.values(records).every(Boolean) ? 0 : 1
