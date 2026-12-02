/**
 * 财务关系检索 —— 关系检索技能插件（Host 半）。
 *
 * 把「财务关系检索」技能包的四个 SKILL.md 注册成 DSH 的运行时技能
 * （`ctx.skills.register`），装配到当前 profile 后，模型会在会话技能目录里
 * 看到这四个技能，并按 description 按需加载：
 *
 *   build-network  建网（第一道工序）
 *   query-walk     网络游走查询（主入口）
 *   ingest-period  新期数据入库
 *   diff-audit     版本变更审计与预判核销
 *
 * 插件本身不生成内容、不访问网络、不申请任何外部工具授权：
 * 技能正文来自随包发布的 skills/<name>/SKILL.md，资源目录以其所在目录为基准。
 *
 * @module @local/fin-rel-retrieval
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG_DIR = dirname(fileURLToPath(import.meta.url))
/** 随包发布的技能根目录。 */
const SKILLS_DIR = join(PKG_DIR, 'skills')
/** 技能来源标签，用于在技能目录中区分插件注册项。 */
const SOURCE = 'custom'
const SKILL_FILE = 'SKILL.md'

/** Cordis 插件名。 */
export const name = 'fin-rel-retrieval'
/** 依赖技能注册表服务。 */
export const inject = ['skills']

/**
 * 解析 SKILL.md 的 YAML frontmatter（只取 name / description，其余字段忽略）。
 *
 * @param {string} text 文件全文
 * @param {string} where 出错时用于定位的文件路径
 * @returns {{ meta: Record<string, string>, body: string }}
 */
function parseFrontmatter(text, where) {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) {
    throw new Error(`${where}: 缺少 frontmatter（文件需以 "---" 开头）`)
  }
  const end = normalized.indexOf('\n---', 4)
  if (end < 0) throw new Error(`${where}: frontmatter 未闭合`)

  const meta = {}
  for (const line of normalized.slice(4, end).split('\n')) {
    const match = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line.trim())
    if (!match) continue
    let value = match[2].trim()
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length > 1) ||
      (value.startsWith("'") && value.endsWith("'") && value.length > 1)
    ) {
      value = value.slice(1, -1)
    }
    meta[match[1]] = value
  }

  const body = normalized.slice(end + 4).replace(/^\n+/, '')
  return { meta, body }
}

/**
 * 读取 skills/ 下的全部技能定义。
 *
 * @returns {Array<{ name: string, description: string, content: string, path: string, resourceBase: object }>}
 */
function readSkillDefinitions() {
  const entries = readdirSync(SKILLS_DIR).sort()
  const skills = []
  for (const entry of entries) {
    const dir = join(SKILLS_DIR, entry)
    if (!statSync(dir).isDirectory()) continue
    const file = join(dir, SKILL_FILE)
    const text = readFileSync(file, 'utf8')
    const { meta, body } = parseFrontmatter(text, file)
    const skillName = meta.name || entry
    const description = meta.description || ''
    if (!description) throw new Error(`${file}: frontmatter 缺少 description`)
    if (body.trim().length === 0) throw new Error(`${file}: 技能正文为空`)
    skills.push({
      name: skillName,
      description,
      content: body,
      path: file,
      resourceBase: { kind: 'directory', path: dir },
    })
  }
  if (skills.length === 0) throw new Error(`${SKILLS_DIR}: 未找到任何技能目录`)
  return skills
}

/**
 * 注册四个关系检索技能。
 *
 * @param {import('cordis').Context} ctx 插件上下文
 */
export function apply(ctx) {
  const skills = readSkillDefinitions()
  for (const skill of skills) {
    ctx.skills.register({
      name: skill.name,
      description: skill.description,
      content: skill.content,
      path: skill.path,
      resourceBase: skill.resourceBase,
      source: SOURCE,
      invocation: { modelInvocable: true, userInvocable: true },
    })
  }
  const log = ctx.logger ?? console
  log.info?.(`[fin-rel-retrieval] 已注册 ${skills.length} 个技能：${skills.map((s) => s.name).join(', ')}`)
}
