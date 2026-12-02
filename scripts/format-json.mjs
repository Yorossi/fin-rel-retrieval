// Re-emit a JSON file with 2-space indentation (used by publish-npm.ps1).
import { readFileSync, writeFileSync } from 'node:fs'

const target = process.argv[2]
if (!target) {
  console.error('usage: node format-json.mjs <file.json>')
  process.exit(1)
}
writeFileSync(target, JSON.stringify(JSON.parse(readFileSync(target, 'utf8')), null, 2) + '\n')
