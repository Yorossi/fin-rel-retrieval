#!/usr/bin/env node
/**
 * fin-rel-retrieval 跨平台安装器。
 *
 * 把随包发布的四个 SKILL.md 复制到目标平台的技能目录；
 * DSH（DeepSeek Harness）用插件方式安装，这里只打印指引，不写任何 profile 文件。
 *
 * 用法：
 *   npx fin-rel-retrieval                 # 自动探测：claude / codex / cursor 都存在就都装
 *   npx fin-rel-retrieval --target claude # 只装 Claude Code
 *   npx fin-rel-retrieval --target codex --dir D:\my\skills   # 指定目录
 *   npx fin-rel-retrieval --target all --force                # 覆盖已存在的同名技能
 *   npx fin-rel-retrieval --list          # 只列出会装到哪、不写文件
 */

import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SKILLS_DIR = join(PKG_DIR, 'skills')

const argv = process.argv.slice(2)
const flag = (name) => argv.includes(`--${name}`)
const value = (name) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 ? argv[i + 1] : undefined
}

if (flag('help') || flag('h')) {
  console.log(`用法: npx fin-rel-retrieval [--target claude|codex|cursor|all] [--dir <目录>] [--force] [--list]

  --target   claude（默认探测 ~/.claude/skills）、codex（~/.codex/skills）、
             cursor（当前目录的 .cursor/skills），all = 三个都装
  --dir      指定目标技能目录，覆盖上面的默认路径
  --force    同名技能已存在时覆盖；不加则跳过并提示
  --list     只打印计划，不写文件

DSH（DeepSeek Harness）不用这个脚本：在 DSH 里 插件 → 添加插件 → 填 fin-rel-retrieval。`)
  process.exit(0)
}

const skills = readdirSync(SKILLS_DIR).filter((name) => {
  const dir = join(SKILLS_DIR, name)
  return statSync(dir).isDirectory() && existsSync(join(dir, 'SKILL.md'))
})

const targets = []
const requested = value('target') ?? 'auto'
const overrideDir = value('dir') ? resolve(value('dir')) : undefined

const candidates = {
  claude: join(homedir(), '.claude', 'skills'),
  codex: join(homedir(), '.codex', 'skills'),
  cursor: join(process.cwd(), '.cursor', 'skills'),
}

if (requested === 'all') {
  for (const [name, dir] of Object.entries(candidates)) targets.push({ name, dir: overrideDir ?? dir })
} else if (requested !== 'auto') {
  if (!candidates[requested]) {
    console.error(`未知目标 "${requested}"；可用：claude / codex / cursor / all`)
    process.exit(1)
  }
  targets.push({ name: requested, dir: overrideDir ?? candidates[requested] })
} else {
  // auto：只装本机已经存在的平台目录，一个都没探测到就装 Claude Code（最常见）
  const detected = Object.entries(candidates).filter(([, dir]) => existsSync(dirname(dir)))
  if (detected.length === 0) {
    targets.push({ name: 'claude', dir: overrideDir ?? candidates.claude })
  } else {
    for (const [name, dir] of detected) targets.push({ name, dir: overrideDir ?? dir })
  }
}

const dryRun = flag('list')
let installed = 0
let skipped = 0

for (const target of targets) {
  console.log(`\n→ ${target.name}: ${target.dir}`)
  for (const skill of skills) {
    const dest = join(target.dir, skill)
    if (existsSync(dest) && !flag('force')) {
      console.log(`  = ${skill}（已存在，跳过；加 --force 覆盖）`)
      skipped++
      continue
    }
    if (!dryRun) {
      mkdirSync(target.dir, { recursive: true })
      cpSync(join(SKILLS_DIR, skill), dest, { recursive: true, force: true })
    }
    console.log(`  ${dryRun ? '将复制' : '✓ 已装'} ${skill}`)
    installed++
  }
}

console.log(`\n${dryRun ? '计划' : '完成'}：${installed} 个技能目录，跳过 ${skipped} 个。`)
console.log('验证：新开一个会话，问"列出你会的关系检索技能"，或直接丢一份年报说"分析这家公司"。')
if (!dryRun && installed > 0) {
  console.log('\nDSH 用户：本脚本不装插件。请在 DSH 里 插件 → 添加插件 → 填 fin-rel-retrieval。')
}
