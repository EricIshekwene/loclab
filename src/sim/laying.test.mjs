// node --test src/sim/laying.test.mjs   Who may put an end to it while locs look for their place at rest, and what is there afterwards.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadEngine} from '../../lab/engine.js'
import {Simulation} from '../../lab/simulation.js'
import {Crew} from './growing.ts'

const engine = await loadEngine(), day = {ageDays: 1500}
const plain = () => new Simulation(engine, 'pair').open({}), waiting = () => Object.assign(plain(), {waits: true})
const lines = c => c.strands.map(h => h.line)
// The last twelve shapes that were found are kept for everybody. Other ones take their place, so that the next case really has to look.
let other = 0
function forget() { const c = plain(); for (let i = 0; i < 13; i++) c.set('seed', 80_000 + ++other) }
const same = plain(); same.grow(day); const early = plain(); early.grow({ageDays: 90}); forget()
// Everybody who waits has a turn between two rounds, on a quick computer too. `after` = how often it is told until somebody says so.
function crew() { let turns = 0; return {crew: new Crew([], () => new Promise(resolve => { turns++; setImmediate(resolve) }), 0), turns: () => turns} }
function watch({stopped = Infinity, skipped = Infinity} = {}) { const told = []; return {told, onRound() {}, onLaid: at => told.push(at), stopped: () => told.length >= stopped, skipped: () => told.length >= skipped} }

test('an action waits for it, and others have their turn meanwhile', async () => {
  const c = waiting(), on = watch(), {crew: hands, turns} = crew()
  c.grow(day); assert.ok(c.due); assert.equal(await hands.after(c, on), true)
  assert.equal(c.due, null); forget(); assert.deepEqual(lines(c), lines(same)); assert.equal(hands.busy, false)
  assert.ok(on.told.length > 12 && turns() === on.told.length, `told ${on.told.length} times`); assert.ok(on.told.every((at, i) => at.locs === 2 && at.share > (on.told[i - 1]?.share ?? 0)))
})
test('something newer takes its place after the next round', async () => {
  const c = waiting(), on = watch({skipped: 2}), {crew: hands} = crew()
  c.grow(day); assert.equal(await hands.after(c, on), false); assert.equal(on.told.length, 2); assert.ok(c.due)
  // Nobody has seen it, and one step back leads to what was on screen.
  c.undo(); assert.equal(c.due, null); assert.deepEqual(lines(c), lines(plain()))
})
test('locs have to lie somewhere, so a step is laid to its end. A view that is still closed is not', async () => {
  const c = waiting(), {crew: hands} = crew()
  c.grow(day); assert.equal(await hands.after(c, watch({stopped: 1})), true); assert.deepEqual(lines(c), lines(same)); forget()
  const other = waiting(), on = watch({stopped: 2}); other.grow(day)
  await assert.rejects(hands.after(other, on, true), /^Error: Stopped\. The view is as it was\.$/); assert.equal(on.told.length, 2); assert.equal(hands.busy, false)
})
test('before a step back, a preview or a file it can be given up, and nothing has changed then', async () => {
  const c = waiting(), {crew: hands} = crew(), before = lines(c)
  c.grow(day); await hands.after(c, watch()); c.undo(); forget()
  // What was on screen a moment ago is still there.
  const back = watch({stopped: 0}); assert.equal(await hands.before(c, c.coming('redo'), back), true); assert.equal(back.told.length, 0)
  const look = c.coming('look', [{ageDays: 1400}]); assert.equal(await hands.before(c, look, watch({stopped: 1}), true), false); assert.deepEqual(lines(c), before)
  assert.equal(await hands.before(c, look, watch(), true), true); assert.equal([...c.laying(look, true)].length, 0)
  const file = JSON.parse(JSON.stringify(early.snapshot({camera: {center: [0, 0, 0], height: 200, pitch: 0, yaw: 0}})))
  const empty = waiting(), next = empty.coming('restore', [file]), on = watch({stopped: 0}); forget(); assert.ok(empty.unlaid(next))
  await hands.before(empty, next, {...on, stopped: () => true}); assert.deepEqual(lines(empty), before); assert.equal(empty.canUndo, false); assert.equal(await hands.before(empty, next, watch()), true); assert.equal(empty.unlaid(next), false)
  empty.restore(file); assert.equal(empty.due, null); assert.deepEqual(lines(empty), lines(early)); assert.equal(empty.canUndo, true)
  assert.equal(await hands.before(c, null, watch()), true)
})
