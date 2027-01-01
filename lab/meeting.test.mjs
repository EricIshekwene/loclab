// After day 0 the hairs of the two chosen locs have to get past each other. This can
// stop and go on, and a newer date can take its place. The numbers never depend on it,
// nor on the days and settings that were on screen before.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createRequire} from 'node:module'
import {readyHair, Square} from './scalp/square.js'
import {Simulation} from './simulation.js'

createRequire(import.meta.url)('../sim-engine.js')
// The numbers of the older version belong to locs of 130 kg/m³, 194 hairs per cm² and .339 mm of growth a day that lie as they were drawn. A new case starts from other ones, and its locs hang.
const older = {density: 130, fibreDensity: 194, rate: .339, hangs: false}
const fresh = () => { const sim = new Simulation(globalThis.LabEngine, 'pair', {scalp: false}); sim.open(older); return sim }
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
  hasty.grow({ageDays: 90}); hasty.settleGrowth()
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

// Once day 60 gave 45 touching pairs on the way from day 0, 43 by way of day 30 and 52 on the way back from day 75.
test('the same case has the same hairs on every way to it', () => {
  const scan = sim => { const {scan, places} = sim.part('scan'); return [scan.pairs, places] }
  const direct = fresh(); direct.grow({ageDays: 60}); direct.settleGrowth()
  const usual = hairs(direct), pairs = scan(direct), {length, width} = direct.settings
  const ways = {
    'by way of day 30': sim => { sim.grow({ageDays: 30}); sim.settleGrowth(); sim.grow({ageDays: 60}) },
    'back from day 75': sim => { sim.grow({ageDays: 75}); sim.settleGrowth(); sim.grow({ageDays: 60}) },
    'another length and back': sim => { sim.grow({ageDays: 60}); sim.set('length', 90); sim.settleGrowth(); sim.set('length', length) },
    'a wider head on day 60': sim => { sim.set('width', width + .04); sim.grow({ageDays: 60}); sim.settleGrowth(); sim.set('width', width) },
    'after a pull': sim => { sim.grow({ageDays: 60}); sim.settleGrowth(); sim.hold({kind: 'loc', id: 'R01.06', index: 14}); sim.drag([30, -14, 96]); sim.letGo(); sim.releasePulls() },
    'other locs in between': sim => { sim.grow({ageDays: 60}); sim.choose('L02.04'); sim.choose('L01.06', 'R01.06'); assert.deepEqual(sim.pair, ['L01.06', 'R01.06']) },
  }
  for (const [name, go] of Object.entries(ways)) { const sim = fresh(); go(sim); sim.settleGrowth(); assert.deepEqual(hairs(sim), usual, name); assert.deepEqual(scan(sim), pairs, name) }
  // Opened on that day, and the same case once more: nobody has to wait again.
  const there = new Simulation(globalThis.LabEngine, 'pair', {scalp: false}); there.open({...older, ageDays: 60}); assert(there.awaiting); there.settleGrowth(); assert.deepEqual(hairs(there), usual)
  there.grow({ageDays: 75}); there.grow({ageDays: 60}); assert.equal(there.awaiting, null); assert.deepEqual(hairs(there), usual)
  // Looked at twice, a place that touched before is no new one.
  const again = there.part('scan'); assert.deepEqual([again.scan.pairs, again.scan.added, again.places], [pairs[0], pairs[1], pairs[1]])
  there.grow({ageDays: 75}); there.settleGrowth(); there.grow({ageDays: 60}); const {scan: second, places} = there.part('scan'); assert.deepEqual([second.pairs, second.added, places], [pairs[0], 0, pairs[1]])
})

test('on the full head a pair meets when somebody counts what touches', () => {
  const head = new Simulation(globalThis.LabEngine, 'head', {scalp: false}); head.open({density: 130})
  head.grow({ageDays: 60}); head.settleGrowth(); const first = head.part('scan').scan.pairs
  // A click on another loc waits for nothing.
  head.choose('L02.04'); assert.equal(head.awaiting, null); assert(head.unmet)
  head.part('scan'); assert(!head.unmet); assert(head.owners().every(h => h.feed.day === 60))
  head.choose('L01.06', 'R01.06'); assert.equal(head.part('scan').scan.pairs, first)
})

// The square is a simulation too. It once waited for two locs that it doesn't have, and the page showed the loader for ever.
test('a square of scalp has no locs that could meet', async () => {
  await readyHair()
  const pair = fresh(); pair.grow({ageDays: 60}); assert(pair.awaiting)
  const square = new Square(globalThis.LabEngine).open()
  const still = () => { assert.equal(square.awaiting, null); assert(!square.unmet); assert.equal(square.met, 1); assert(!square.settleGrowth()) }
  still(); assert(square.adopt(pair)); assert.equal(square.settings.ageDays, 60); still()
  square.grow({ageDays: 90}); still(); square.undo(); assert.equal(square.settings.ageDays, 60); still()
  const later = new Square(globalThis.LabEngine).open({ageDays: 60}); assert.equal(later.awaiting, null)
})
