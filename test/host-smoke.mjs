/**
 * Host smoke test: load index.js with a fake Cordis context and assert that the
 * four skills register with the expected fields.
 *
 * Run: node test/host-smoke.mjs
 */

import assert from 'node:assert/strict'

const registrations = []
const ctx = {
  logger: { info: () => {} },
  skills: {
    register: (skill) => {
      registrations.push(skill)
      return () => {}
    },
  },
}

const mod = await import('../index.js')
assert.equal(mod.name, 'fin-rel-retrieval')
assert.deepEqual(mod.inject, ['skills'])
mod.apply(ctx, {})

assert.equal(registrations.length, 4, `expected 4 skills, got ${registrations.length}`)

const names = registrations.map((s) => s.name).sort()
assert.deepEqual(names, ['build-network', 'diff-audit', 'ingest-period', 'query-walk'])

for (const skill of registrations) {
  assert.match(skill.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `bad skill name ${skill.name}`)
  assert.ok(skill.description.length > 20, `${skill.name}: description too short`)
  assert.ok(skill.content.length > 500, `${skill.name}: body too short`)
  assert.ok(!skill.content.startsWith('---'), `${skill.name}: body still carries frontmatter`)
  assert.equal(skill.source, 'custom')
  assert.deepEqual(skill.invocation, { modelInvocable: true, userInvocable: true })
  assert.equal(skill.resourceBase.kind, 'directory')
  assert.ok(skill.path.endsWith('SKILL.md'))
  assert.ok(skill.content.includes('#'), `${skill.name}: body has no markdown heading`)
}

// The four bodies must be the original documents, not stubs: spot-check a rule
// that only exists in the shipped pack.
const byName = Object.fromEntries(registrations.map((s) => [s.name, s.content]))
assert.ok(byName['query-walk'].includes('断边即停'))
assert.ok(byName['query-walk'].includes('五槽位'))
assert.ok(byName['build-network'].includes('八属性'))
assert.ok(byName['ingest-period'].includes('休眠转换'))
assert.ok(byName['diff-audit'].includes('预判核销'))

// 规则补充必须自然并入正文，且不能以"补丁"形式出现。
assert.ok(byName['build-network'].includes('库级缺口表'))
assert.ok(byName['build-network'].includes('恒等校验组'))
assert.ok(byName['build-network'].includes('无配额原则'))
assert.ok(byName['query-walk'].includes('库级缺口'))
assert.ok(byName['ingest-period'].includes('库级缺口核销'))
assert.ok(byName['diff-audit'].includes('库级缺口对账'))
for (const [skillName, content] of Object.entries(byName)) {
  assert.ok(!content.includes('补丁'), `${skillName}: 正文不应出现"补丁"字样`)
}

console.log(`host smoke ok: ${names.join(', ')}`)
