// The opening head with locs of their own hairs comes with its guides. They have to be exactly the ones that grow in the browser.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import './../sim-engine.js'
import {guidesAsText, shortName} from './guides.js'
import {forgetTold, isTold, nameOf, tell} from './hair/grown.js'
import {switchKey} from './hair/settings.js'
import {Simulation} from './simulation.js'

const open = () => new Simulation(globalThis.LabEngine, 'head', {}).open({[switchKey]: true})
const poseOf = sim => sim.strands.map(h => [h.id, h.L, h.r, h.radii, h.line, h.inside])

test('a head that stands on shipped guides is the one that grows here, to the last bit', () => {
  const grown = open(), {settings} = grown
  forgetTold()
  const items = grown.ungrown({settings, edits: {}, pair: null, events: []})
  assert.equal(items.length, grown.strands.length)
  const file = JSON.parse(guidesAsText(settings))
  forgetTold()
  assert.equal(new Set(Object.keys(file)).size, items.length, 'every loc has a name of its own')
  for (const {h} of items) { const name = nameOf(h, settings); assert(!isTold(name)); tell(name, file[shortName(name)]) }
  const told = open()
  assert.deepEqual(poseOf(told), poseOf(grown))
})

test('a guide is only found for exactly the loc it belongs to', () => {
  const sim = open(), [{h}] = sim.ungrown({settings: {...sim.settings, ageDays: 1}, edits: {}, pair: null, events: []}), name = s => shortName(nameOf(h, {...sim.settings, ...s}))
  assert.equal(name({}), name({}))
  for (const other of [{ageDays: 1}, {seed: sim.settings.seed + 1}, {'hair.startMm': 81}, {width: sim.settings.width * 1.01}]) assert.notEqual(name(other), name({}), JSON.stringify(other))
})
