import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Concatenates src/client/*.js (in file-name order) into the single client.js module
// that DeepSeek Harness loads. Pass --check to fail when client.js is stale.
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dir = path.join(root, 'src', 'client')
const target = path.join(root, 'client.js')
const check = process.argv.includes('--check')

const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()
const output = `${files.map(f => `// ---- ${f} ----\n${fs.readFileSync(path.join(dir, f), 'utf8').trimEnd()}`).join('\n\n')}\n`

if (check) {
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : ''
  if (current !== output) {
    console.error('client.js is out of date; run `node scripts/build-client.mjs`')
    process.exit(1)
  }
  console.log('client.js is up to date')
} else {
  fs.writeFileSync(target, output, 'utf8')
  console.log(`client.js built from ${files.length} fragments (${output.split('\n').length} lines)`)
}
