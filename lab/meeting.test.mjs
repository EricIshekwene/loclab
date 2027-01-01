// After a step in time the hairs of the two chosen locs meet. This can stop and
// go on, and a newer date can take its place. The numbers never depend on it.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createRequire} from 'node:module'
import {Simulation} from './simulation.js'

createRequire(import.meta.url)('../sim-engine.js')
// The numbers of the older version belong to locs of 130 kg/m³, 194 hairs per cm² and .339 mm of growth a day that lie as they were drawn. A new case starts from other ones, and its locs hang.
const fresh = () => { const sim = new Simulation(globalThis.LabEngine, 'pair', {scalp: false}); sim.open({density: 130, fibreDensity: 194, rate: .339, hangs: false}); return sim }
const hairs = sim => [sim.carried, sim.owners().map(h => h.feed?.xyz)]

test('in one go or in pieces: the same numbers, and those of the version before the redesign', () => {
  const whole = fresh(), pieces = fresh()
  whole.grow({ageDays: 90}); assert(whole.settleGrowth()); assert(!whole.settleGrowth())
  pieces.grow({ageDays: 90})
  let calls = 0
  while (pieces.awaiting) { assert(calls++ < 500); pieces.settleGrowth(0) }
  assert(calls > 20)
  assert.deepEqual(hairs(pieces), hairs(whole))
  // Written down from commit 596a5b4 with the same case.
  const {sweeps, stop, before, remaining, carried, renewed} = whole.carried
  assert.deepEqual({sweeps, stop, carried, renewed, before: before.edges, pairs: remaining.pairs, edges: remaining.edges}, {sweeps: 32, stop: 'tolerance', carried: 1252, renewed: 152, before: 301, pairs: 89, edges: 97})
})

test('a newer date takes the place of one that is not finished', () => {
  const direct = fresh(), hasty = fresh()
  direct.grow({ageDays: 90}); direct.settleGrowth()
  hasty.grow({ageDays: 60}); hasty.settleGrowth(0)
  assert(hasty.awaiting)
  hasty.grow({ageDays: 90}, true); hasty.settleGrowth()
  assert.equal(hasty.carried.from, 0)
  assert.deepEqual(hairs(hasty), hairs(direct))
  // Back at the unfinished date the hairs still have to meet, and then it is as if nobody had been hasty.
  hasty.undo()
  assert.equal(hasty.settings.ageDays, 60); assert(hasty.awaiting)
  hasty.settleGrowth()
  const slow = fresh(); slow.grow({ageDays: 60}); slow.settleGrowth()
  assert.deepEqual(hairs(hasty), hairs(slow))
  hasty.redo(); assert.equal(hasty.settings.ageDays, 90)
  if (hasty.awaiting) hasty.settleGrowth()
  assert.deepEqual(hairs(hasty), hairs(direct))
})

test('without haste every date gets its step', () => {
  const sim = fresh()
  sim.grow({ageDays: 30}); sim.grow({ageDays: 60}); sim.settleGrowth()
  assert.equal(sim.carried.from, 30)
})
