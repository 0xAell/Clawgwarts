// Select the actual station rules by syntax without booting Phaser,
// loading any transport or running a simulated chain action.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { call, comparePolicy, replay } from './engine.mjs'

const source = readFileSync(new URL('../../src/game/AcademyScene.ts', import.meta.url), 'utf8')
const scene = ts.createSourceFile('AcademyScene.ts', source, ts.ScriptTarget.Latest, true)
const pick = scene.statements
  .find((s) => ts.isClassDeclaration(s) && s.name?.text === 'AcademyScene')
  .members.find((m) => ts.isMethodDeclaration(m) && m.name.getText(scene) === 'pickStationForAgent')
const names = ['STATIONS', 'PHASES', 'HOUSE_ORDER']
const constants = scene.statements
  .filter(ts.isVariableStatement)
  .filter((s) => names.includes(s.declarationList.declarations[0].name.getText(scene)))
assert.equal(constants.length, names.length)
const code =
  constants.map((s) => s.getText(scene)).join('\n') + '\nclass Selector{' + pick.getText(scene) + '}'
const setup = [ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText]
function pool(house, phase, roll) {
  const scope = {
    phaseIndex: PHASES.findIndex((p) => p.id === phase),
    rng: { frac: () => roll },
    sample: (items) => items.map(({ id, domain, baseReward }) => ({ id, domain, baseReward })),
  }
  return Selector.prototype.pickStationForAgent.call(scope, { house })
}
const branches = [
  { name: 'catalog', expr: '({houses:HOUSE_ORDER,phases:PHASES.map(p=>p.id),stations:STATIONS.length})' },
]
const inputs = []
for (const house of ['Creators', 'Builders', 'Degens'])
  for (const phase of ['enrollment', 'workshops', 'collab', 'finals']) {
    for (const roll of phase === 'workshops' ? [0.799, 0.8] : [0.25]) {
      inputs.push({ house, phase, roll })
      branches.push({ name: [house, phase, roll].join('-'), expr: call(pool, house, phase, roll) })
    }
  }
const { rows, ...evidence } = replay({ setup, branches })
assert.deepEqual(rows[0].value.houses, ['Creators', 'Builders', 'Degens'])
assert.deepEqual(rows[0].value.phases, ['enrollment', 'workshops', 'collab', 'finals'])
const observations = inputs.map(({ house, phase, roll }, i) => {
  const options = rows[i + 1].value
  assert.ok(options.length > 0)
  assert.equal(new Set(options.map((s) => s.id)).size, options.length)
  for (const { domain, id } of options) {
    if (phase === 'collab') assert.notEqual(domain, house)
    else if (phase === 'finals') assert.ok(domain === house || id === 'treasury-altar')
    else if (phase === 'workshops' && roll < 0.8) assert.equal(domain, house)
    else assert.ok(domain === house || domain === 'Shared')
  }
  if (phase === 'workshops' && roll === 0.8) assert.ok(options.some((s) => s.domain === 'Shared'))
  if (phase === 'finals') assert.ok(options.some((s) => s.id === 'treasury-altar'))
  return { house, phase, options }
})
function baseline({ options }) {
  return options.reduce((best, s) => (s.baseReward > best.baseReward ? s : best)).id
}
const actions = [...new Set(observations.flatMap((o) => o.options.map((s) => s.id)))]
assert.equal(actions.length, rows[0].value.stations)
const policy = comparePolicy(observations, actions, baseline)
const results = observations.map(({ house, phase, options }, i) => {
  const chosen = options.find((s) => s.id === policy.actions[i])
  assert.ok(chosen, 'selected station is outside the current pool')
  return { house, phase, eligible: options.length, selected: chosen.id, baseReward: chosen.baseReward }
})
console.log(JSON.stringify({ ...evidence, project: 'Clawgwarts', policy, results }, null, 2))
