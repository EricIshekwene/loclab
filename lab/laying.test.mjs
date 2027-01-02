// node --test lab/laying.test.mjs   Locs look for their place at rest round by round. That gives the same as all of it in one go, and whoever has enough of it finds everything as it was.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadEngine} from './engine.js'
import {readyHair, Square} from './scalp/square.js'
import {Simulation} from './simulation.js'

const engine = await loadEngine()
const plain = () => new Simulation(engine, 'pair').open({})
// It only notes what is missing. Somebody else lays its locs.
const waiting = () => Object.assign(plain(), {waits: true})
const now = c => ({settings: c.settings, edits: c.edits, pair: c.pair, events: c.events})
const lines = c => c.strands.map(h => h.line), look = c => ({settings: c.settings, lines: lines(c), steps: c.steps, past: c.past.length, future: c.future.length, canUndo: c.canUndo})
const lay = (c, of = now(c), glance = false) => [...c.laying(of, glance)]
// The last twelve shapes that were found are kept for everybody. Other ones take their place, so that the next case really has to look.
let other = 0
function forget() { const c = plain(); for (let i = 0; i < 13; i++) c.set('seed', 90_000 + ++other) }

test('a case that waits for the rest of its locs is the same afterwards as one that lays them itself', () => {
  const a = plain(), b = waiting()
  for (const [method, ...args] of [['grow', {ageDays: 200}], ['set', 'stiffness', .3], ['setTogether', {length: 90, hairSpreadPct: 30}], ['set', 'seed', 4242], ['grow', {ageDays: 30}]]) {
    b[method](...args)
    assert.ok(b.due, `${method} waits`); assert.ok(b.unlaid(now(b)))
    const told = lay(b); assert.ok(told.length >= 20, `${method}: ${told.length} rounds`)
    // Each search goes from its beginning to its end. Another one can follow.
    assert.ok(told.every((at, i) => at.locs === 2 && at.share <= 1 && (at.share > (told[i - 1]?.share ?? 0) || told[i - 1].share === 1))); assert.equal(told.at(-1).share, 1)
    // What was found is taken from there. Nothing is looked for a second time.
    assert.equal(b.unlaid(now(b)), false); assert.equal(lay(b).length, 0)
    b.finish(); assert.equal(b.due, null)
    forget(); a[method](...args); assert.deepEqual(look(b), look(a), method)
  }
})
test('whoever has enough of it finds everything as it was', () => {
  const c = waiting(), before = look(c)
  c.grow({ageDays: 1500}); assert.ok(c.due)
  const rounds = c.laying(now(c)); for (let i = 0; i < 3; i++) assert.equal(rounds.next().done, false)
  c.undo(); assert.equal(c.due, null); assert.deepEqual(look(c), {...before, future: 1, steps: c.steps})
  // Forward again it begins anew.
  const next = c.coming('redo'); assert.ok(c.unlaid(next)); assert.ok(lay(c, next).length >= 20); c.redo(); c.finish()
  forget(); const same = plain(); same.grow({ageDays: 1500}); assert.deepEqual(lines(c), lines(same))
})
test('a preview and a step back say beforehand what they need', () => {
  const c = waiting(), change = {ageDays: 150}, next = c.coming('look', [change]), rounds = lay(c, next, true)
  // A preview is laid in fewer rounds, and it is taken from there as well.
  assert.ok(rounds.length >= 3 && rounds.length <= 8, `${rounds.length} rounds`); assert.equal(lay(c, next, true).length, 0)
  const shown = c.look(change).strands.map(h => h.line); forget()
  const same = plain(); assert.deepEqual(shown, same.look(change).strands.map(h => h.line))
  // So many steps lie behind it that the first ones are forgotten.
  const was = [look(c)]
  for (let day = 20; day <= 320; day += 20) { c.grow({ageDays: day}); lay(c); c.finish(); was.push(look(c)) }
  let anew = 0
  while (c.canUndo) { was.pop(); const back = c.coming('undo'); if (back && c.unlaid(back)) { anew += lay(c, back).length; assert.equal(c.unlaid(back), false) } c.undo(); assert.equal(c.due, null); assert.deepEqual(lines(c), was.at(-1).lines) }
  assert.equal(was.length, 1); assert.ok(anew > 0, 'an old step was laid anew')
})
test('the order in which settings were made says nothing', () => {
  const c = waiting(); c.grow({ageDays: 90}); lay(c)
  const turned = Object.fromEntries(Object.entries(c.settings).reverse()); assert.equal(c.unlaid({...now(c), settings: turned}), false)
})
test('locs with values of their own, and a case from before locs hung', () => {
  const a = plain(), b = waiting(), id = a.pair[0]
  b.adjust(id, {length: 222}); assert.ok(b.due); assert.ok(lay(b).length); b.finish()
  forget(); a.adjust(id, {length: 222}); assert.deepEqual(look(b), look(a)); assert.notDeepEqual(lines(a), lines(plain()))
  // Its locs stand in the old arch, so there is nothing to look for.
  const old = Object.assign(new Simulation(engine, 'pair').open({hangs: false}), {waits: true}); old.grow({ageDays: 300}); assert.equal(old.due, null); assert.equal(old.unlaid(now(old)), false)
})
test('a square of scalp has no locs to lay', async () => {
  await readyHair(); const square = Object.assign(new Square(engine), {waits: true}).open(); square.grow({ageDays: 40})
  assert.equal(square.unlaid(now(square)), false)
})
