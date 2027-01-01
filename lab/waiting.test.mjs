// node --test lab/waiting.test.mjs   A newer change takes the place of one whose locs are still growing. Nothing of the older one is lost.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadEngine} from './engine.js'
import {forgetTold} from './hair/grown.js'
import {insideAll} from './hair/inside.js'
import {Simulation} from './simulation.js'

const engine = await loadEngine(); await insideAll()
const start = {'hair.on': true, ageDays: 20}
const plain = () => new Simulation(engine, 'pair').open(start)
// Locs of this case are grown by somebody else: it only notes what is missing.
const waiting = () => Object.assign(plain(), {waits: true})
const look = c => ({settings: c.settings, pair: c.pair, edits: c.edits, events: c.events, lines: c.strands.map(h => h.line), steps: c.steps, past: c.past.length, future: c.future.length, canUndo: c.canUndo})

test('two changes in a row are both there, although the first one was never finished', () => {
  const a = plain(), b = waiting(), first = look(a)
  a.grow({ageDays: 75}); a.setTogether({'hair.washEvery': 5, 'hair.turnMm': 8}); const last = look(a)
  forgetTold(); b.grow({ageDays: 75}); assert.ok(b.due); b.setTogether({'hair.washEvery': 5, 'hair.turnMm': 8}); assert.ok(b.due)
  b.finish(); assert.equal(b.due, null); assert.deepEqual(look(b), {...last, past: last.past - 1})
  // Nobody has seen the first one alone, so one step back leads to what was on screen before.
  b.undo(); b.finish(); assert.deepEqual(b.settings, first.settings); assert.deepEqual(look(b).lines, first.lines); assert.equal(b.canUndo, first.canUndo)
  b.redo(); b.finish(); assert.deepEqual(b.settings, last.settings); assert.deepEqual(look(b).lines, last.lines)
})
test('a change can be taken back while its locs still grow', () => {
  const c = waiting(), before = look(c)
  forgetTold(); c.grow({ageDays: 900}); assert.ok(c.due)
  c.undo(); assert.equal(c.due, null); assert.equal(c.settings.ageDays, 20); assert.deepEqual(look(c).lines, before.lines)
  // The step forward says what it needs before it can be shown.
  assert.equal(c.ungrown(c.coming('redo')).length, 2); c.redo(); assert.ok(c.due); assert.equal(c.settings.ageDays, 900)
})
test('a new parting stays one, also when something else follows before it is finished', () => {
  const c = waiting()
  c.select?.('L01.06'); forgetTold(); c.set('count', 90); assert.ok(c.due?.resetSections)
  c.grow({ageDays: 33}); assert.ok(c.due.resetSections)
  c.finish(); const same = plain(); same.set('count', 90); same.grow({ageDays: 33})
  assert.deepEqual(look(c), {...look(same), past: same.past.length - 1}); assert.deepEqual(c.pair, c.homePair)
})
test('a file that is opened meanwhile comes as it was saved', () => {
  const view = {camera: {center: [0, 0, 0], height: 200, pitch: 0, yaw: 0}}, saved = plain(); saved.set('hair.turnMm', 7)
  const file = JSON.parse(JSON.stringify(saved.snapshot(view))), c = waiting(), before = look(c)
  forgetTold(); c.grow({ageDays: 60}); assert.ok(c.due)
  c.restore(structuredClone(file)); assert.equal(c.due, null); assert.deepEqual(JSON.parse(JSON.stringify(c.snapshot(view))).strands, file.strands)
  // One step back lies what was on screen before.
  c.undo(); assert.equal(c.due, null); assert.deepEqual(c.settings, before.settings); assert.deepEqual(look(c).lines, before.lines)
})
