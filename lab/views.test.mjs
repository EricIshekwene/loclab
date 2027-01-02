// All views show one head, and what a hand does is told at every step.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import test from 'node:test'
import {adjacent, partition} from './grid.js'
import {insideAll} from './hair/inside.js'
import {Simulation} from './simulation.js'

createRequire(import.meta.url)('../sim-engine.js')
const engine = globalThis.LabEngine
const shapes = sim => Object.fromEntries(sim.strands.map(h => [h.id, h.line]))
const farthest = (a, b) => Math.max(...Object.keys(a).map(id => Math.max(...a[id].map((p, i) => Math.hypot(...p.map((v, k) => v - b[id][i][k]))))))

test('a view that opens shows the head of the view before it', () => {
  const head = new Simulation(engine, 'head').open()
  head.choose('L05.03'); head.set('length', 180); head.toggleLock('length', true); head.adjust('L05.03', {length: 140})
  const pair = new Simulation(engine, 'pair').open({}, head)
  assert.deepEqual(pair.pair, head.pair); assert.deepEqual(pair.edits, head.edits)
  assert.equal(pair.settings.length, 180); assert.ok(pair.locks.has('length'))
  assert.equal(pair.settings.patch, true); assert.equal(head.settings.patch, false)
  // The file of one view never changes with the other one.
  pair.adjust('L05.03', {length: 100}); assert.equal(head.edits['L05.03'].length, 140)

  // Back again: one step, which undo takes back. Then nothing is new any more.
  pair.grow({ageDays: 30})
  assert.equal(head.adopt(pair), true)
  assert.equal(head.settings.ageDays, 30); assert.equal(head.edits['L05.03'].length, 100); assert.equal(head.strands.length, 134)
  assert.equal(head.adopt(pair), false); assert.equal(pair.adopt(head), false)
  head.undo()
  assert.equal(head.settings.ageDays, 0); assert.equal(head.edits['L05.03'].length, 140)
})

test('two locs can be any two neighbours', () => {
  const sim = new Simulation(engine, 'pair').open(), cells = partition(sim.settings), at = id => cells.find(c => c.id === id), first = sim.pair.slice()
  for (const id of ['L05.03', 'R02.12', 'L03.01']) {
    const steps = sim.steps, near = sim.neighbours(id)
    assert.ok(near.length > 1); assert.ok(near.every(n => adjacent(at(id), at(n))))
    sim.choose(id, near.at(-1))
    assert.deepEqual(sim.pair, [id, near.at(-1)]); assert.deepEqual(sim.strands.map(h => h.id).sort(), sim.pair.slice().sort())
    assert.equal(sim.selected, id); assert.equal(sim.steps, steps + 1)
    // The loc that is already there only gets chosen.
    sim.choose(near.at(-1)); assert.equal(sim.steps, steps + 1); assert.equal(sim.selected, near.at(-1))
  }
  sim.undo(); sim.undo(); sim.undo()
  assert.deepEqual(sim.pair, first)
  // The head of a pair elsewhere shows that pair here as well.
  const head = new Simulation(engine, 'head').open()
  head.choose('R02.12')
  assert.equal(sim.adopt(head), true); assert.deepEqual(sim.pair, head.pair)
})

test('a loc follows the hand at every step, and goes back when all pulls are undone', () => {
  const sim = new Simulation(engine, 'pair').open(), rest = structuredClone(shapes(sim)), id = sim.pair[0], loc = sim.find(id), index = Math.round(loc.line.length * .6), from = loc.line[index].slice()
  sim.hold({kind: 'loc', id, index})
  let before = 0
  for (let i = 1; i <= 8; i++) {
    sim.drag([from[0] - 6 * i, from[1], from[2] + 2 * i]); sim.integrate()
    const now = farthest(shapes(sim), rest)
    assert.ok(now > before, `step ${i}: moved ${now.toFixed(2)} mm, before ${before.toFixed(2)}`)
    before = now
  }
  sim.letGo()
  assert.ok(sim.canUndo)
  sim.releasePulls()
  assert.ok(farthest(shapes(sim), rest) < 1e-6)
})

test('while one hair from the scalp is pulled in a still case, the locs only answer the movement of their roots', () => {
  // Hair 412 lies open: no short hair of the loc's surface is in front of it, which would take the loc along.
  const sim = new Simulation(engine, 'pair').open(), rest = structuredClone(shapes(sim)), [h] = sim.owners(), {line} = sim.showHair(411)
  // Aim at the hair from outside, right at its middle.
  const at = line[Math.floor(line.length / 2)], out = [at[0] + 60 * h.n[0], at[1] + 60 * h.n[1], at[2] + 60 * h.n[2]], ray = {origin: out, direction: h.n.map(v => -v)}
  const held = sim.pullHair(ray, .4, .05)
  assert.equal(held?.kind, 'root', 'a hair from the scalp is in the hand')
  for (let i = 1; i <= 40; i++) { sim.drag(held.at.map((v, k) => v + h.n[k] * i * .25)); sim.integrate() }
  assert.ok(sim.resting); assert.ok(sim.living.readings.pullN > 0)
  // They don't start to hang or swing by themselves. A springy thing whose foot is moved goes no more than twice as far as its foot,
  // and the skin under a loc moves less than the skin right at the pulled hair.
  const moved = farthest(shapes(sim), rest), roots = Math.max(...sim.owners().map(o => Math.hypot(...o.line[0].map((v, k) => v - rest[o.id][0][k]))))
  assert.ok(moved < 2 * roots, `${moved} mm, the roots ${roots} mm`); assert.ok(roots < sim.living.readings.liftMm)
  sim.letGo()
  while (sim.playing) sim.integrate()
  // The skin creeps back for minutes. What is left of it turns a root by less than a thousandth.
  assert.ok(farthest(shapes(sim), rest) < .2)
  sim.releasePulls()
  assert.ok(farthest(shapes(sim), rest) < 1e-6)
})

// A pull up, held for a moment and let go. Once a loc jumped by 22 mm in the hand and by 107 mm when it was let go.
for (const [name, settings, index, reach, runs] of [
  ['an older loc', {}, 6, 14, false],
  ['an older loc while time runs', {}, 6, 14, true],
  ['a loc of its own hairs after a year', {'hair.on': true, ageDays: 365}, 4, 12, false],
]) test(`${name} swings home after a pull without a jump, and can be pulled again`, async () => {
  await insideAll()
  const sim = new Simulation(engine, 'pair').open(settings), [h, other] = sim.owners()
  const line = id => structuredClone(sim.find(id).line), apart = (a, b) => Math.max(...a.map((p, i) => Math.hypot(...p.map((v, k) => v - b[i][k]))))
  const start = line(h.id), beside = line(other.id)
  if (runs) sim.play()
  let last = start, largest = 0
  const step = () => { sim.integrate(); const now = line(h.id), far = apart(now, last); last = now; largest = Math.max(largest, far); return far }
  const pull = () => {
    const at = sim.hold({kind: 'loc', id: h.id, index})
    for (let i = 1; i <= 45; i++) { sim.drag(at.map((v, k) => v + h.n[k] * reach * i / 45)); step() }
    for (let i = 0; i < 20; i++) step()
    return apart(last, start)
  }
  const away = pull()
  assert.ok(away > reach, `the loc follows the hand, ${away.toFixed(1)} mm`)
  assert.ok(largest < 5, `largest step in the hand ${largest.toFixed(2)} mm`)
  // Nothing that swings or falls home is faster than a free fall from as high. A quarter more for the springs of the loc.
  sim.letGo(); largest = 0
  const lately = []
  for (let i = 0; i < (runs ? 540 : 3600) && sim.playing; i++) { lately.push(step()); if (lately.length > 45) lately.shift() }
  const fall = Math.sqrt(2 * 9810 * away) / 90
  assert.ok(largest < 1.25 * fall, `largest step on the way home ${largest.toFixed(2)} mm, a fall ${fall.toFixed(2)} mm`)
  // It comes to rest by itself and is not stopped on its way.
  assert.ok(Math.max(...lately) < .05, `in the last half second it still moves ${Math.max(...lately).toFixed(3)} mm a step`)
  assert.ok(apart(last, start) < .4, `it ends ${apart(last, start).toFixed(3)} mm off`)
  // The skin between both locs gives way in the pull, and friction holds the other loc where it came to lie.
  assert.ok(apart(line(other.id), beside) < .1)
  // In a still case time stops by itself. The next pull starts it again.
  assert.equal(sim.playing, runs)
  assert.ok(Math.abs(pull() - away) < .1 * away)
  sim.letGo()
})
