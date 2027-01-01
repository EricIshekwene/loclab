// One row of steps for all three views, tried with the real cases behind them.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../../lab/engine.js'
import {readyHair, Square} from '../../lab/scalp/square.js'
import {Simulation} from '../../lab/simulation.js'
import {headOf, History, sameHead} from './history.ts'

const engine = await loadEngine()
await readyHair()

// What the worker does: one view on screen, the others keep their cases.
class Views {
  history = new History()
  sims = {}
  make(view) {
    const sim = view === 'scalp' ? new Square(engine) : new Simulation(engine, view)
    this.history.join(sim)
    return sim
  }
  show(view) {
    const last = this.now
    if (!this.sims[view]) this.sims[view] = this.make(view).open({}, last && headOf(last))
    else if (last) this.history.over(this.sims[view], headOf(last))
    return this.now = this.sims[view]
  }
  do(method, ...args) { return this.history.act(this.now, () => this.now[method](...args)) }
  step(back) {
    const next = this.history.next(this.now, back)
    if (!next) return
    const to = next.here ? this.now : this.sims[next.view] ??= this.make(next.view)
    this.history.go(this.now, to, back)
    this.now = to
  }
  undo() { this.step(true) }
  redo() { this.step(false) }
  file(view, record) {
    const sim = this.sims[view] ?? this.make(view)
    this.history.open(this.now, sim, () => sim.restore(record))
    this.now = this.sims[view] = sim
  }
  get view() { return this.now.workspace }
  get(key) { return this.now.settings[key] }
  lines() { return structuredClone(this.now.strands.map(h => h.line)) }
}
const camera = {yaw: 0, pitch: 0, height: 300, center: [0, 0, 0]}

test('undo takes back one step at a time, whatever view it was made in', () => {
  const v = new Views()
  v.show('pair'); v.do('set', 'length', 120); v.do('set', 'diameter', 9)
  v.show('head'); v.do('set', 'length', 100)
  v.show('scalp'); v.do('set', 'scalp.padWidth', 5); v.do('set', 'diameter', 10)
  v.show('pair')
  const seen = () => [v.view, v.get('length'), v.get('diameter'), v.get('scalp.padWidth')], usual = new Simulation(engine, 'pair').settings['scalp.padWidth']
  assert.equal(v.history.past.length, 5); assert.equal(v.history.steps, 5)
  assert.deepEqual(seen(), ['pair', 100, 10, 5])
  const back = [[100, 9, 5], [100, 9, usual], [120, 9, usual], [120, 8, usual], [151, 8, usual]]
  for (const at of back) { v.undo(); assert.deepEqual(seen(), ['pair', ...at]) }
  assert.equal(v.now.canUndo, false); v.undo(); assert.deepEqual(seen(), ['pair', ...back.at(-1)])
  for (const at of [...back.slice(0, -1).reverse(), [100, 10, 5]]) { v.redo(); assert.deepEqual(seen(), ['pair', ...at]) }
  assert.equal(v.now.canRedo, false)
  // A new step ends the way forward for all views.
  v.undo(); v.show('head'); v.do('set', 'length', 90)
  assert.equal(v.now.canRedo, false); v.show('scalp'); assert.equal(v.now.canRedo, false)
})

test('a change of view is no step, and a view that comes back has the pose that it had', () => {
  const v = new Views()
  v.show('pair'); v.do('takeHair', 5)
  const [hair] = v.now.released
  v.show('scalp'); v.show('head'); v.show('pair')
  assert.equal(v.history.past.length, 1); assert.equal(v.now.released[0].id, hair.id)
  // Another head has no such hair. When its change is taken back, the hair is out again.
  v.show('head'); v.do('set', 'length', 100); v.show('pair')
  assert.equal(v.now.released.length, 0); assert.equal(v.history.past.length, 2)
  v.undo(); assert.equal(v.view, 'pair'); assert.equal(v.get('length'), 151); assert.equal(v.now.released[0].id, hair.id)
  v.undo(); assert.equal(v.now.released.length, 0); assert.equal(v.now.canUndo, false)
  v.redo(); assert.equal(v.now.released[0].id, hair.id)
  v.redo(); assert.equal(v.get('length'), 100); assert.equal(v.now.released.length, 0)
})

test('what can only be seen in another view is taken back there', () => {
  const v = new Views()
  v.show('pair'); const rest = v.lines()
  v.do('hold', {kind: 'loc', id: v.now.pair[0], index: 12}); v.now.drag([60, 20, 150]); v.now.integrate(); v.do('letGo'); v.now.pause()
  v.do('takeHair', 7)
  v.show('scalp')
  const at = [v.get('square.u'), v.get('square.v')]
  v.do('moveTo', 'nape'); v.show('head')
  v.undo(); assert.equal(v.view, 'scalp'); assert.deepEqual([v.get('square.u'), v.get('square.v')], at)
  v.undo(); assert.equal(v.view, 'pair'); assert.equal(v.now.released.length, 0)
  while (v.now.canUndo) v.undo()
  assert.deepEqual(v.lines(), rest)
  v.show('head')
  while (v.now.canRedo) v.redo()
  assert.equal(v.view, 'scalp'); assert.notDeepEqual([v.get('square.u'), v.get('square.v')], at)
  v.show('pair'); assert.equal(v.now.released.length, 1)
})

test('a file of another view is one step, and a file that is refused changes nothing', () => {
  const other = new Simulation(engine, 'pair').open({length: 90}); other.takeHair(9)
  const file = JSON.parse(JSON.stringify(other.snapshot({camera}))), v = new Views()
  v.show('head'); v.do('set', 'length', 130); v.do('hold', {kind: 'loc', id: v.now.pair[0], index: 10}); v.now.drag([40, 20, 150]); v.do('letGo'); v.now.pause()
  const before = v.lines(), {steps} = v.history, past = v.history.past.length
  // Nothing of a bad file gets through, whether the view is new, known or on screen.
  for (const view of ['pair', 'head']) for (const bad of [{...file, settings: {...file.settings, length: 1e9}}, {...file, strands: []}, {}]) {
    assert.throws(() => v.file(view, bad)); assert.equal(v.view, 'head'); assert.equal(v.history.past.length, past); assert.equal(v.history.steps, steps); assert.deepEqual(v.lines(), before)
  }
  v.file('pair', file)
  assert.equal(v.view, 'pair'); assert.equal(v.get('length'), 90); assert.equal(v.now.released.length, 1)
  v.undo(); assert.equal(v.view, 'head'); assert.equal(v.get('length'), 130); assert.deepEqual(v.lines(), before)
  v.redo(); assert.equal(v.view, 'pair'); assert.equal(v.get('length'), 90); assert.equal(v.now.released.length, 1)
  // Also from a third view that somebody went to meanwhile.
  v.show('scalp'); assert.equal(v.get('length'), 90)
  v.undo(); assert.equal(v.view, 'head'); assert.equal(v.get('length'), 130); assert.deepEqual(v.lines(), before)
})

test('the light part of a case brings back its head', () => {
  const v = new Views()
  v.show('scalp'); v.do('set', 'scalp.padWidth', 5); v.do('moveTo', 'back'); v.do('toggleLock', 'length', true)
  const {settings, edits} = v.now, head = {settings, edits, locks: [...v.now.locks], pair: v.now.pair, care: v.now.events}, w = new Views()
  const sim = w.make('scalp').open({}, head)
  assert.deepEqual(sim.settings, settings); assert.ok(sim.locks.has('length')); assert.ok(sameHead(headOf(sim), headOf(v.now)))
})

test('the first change while a new view still grows its locs can be taken back', () => {
  // The workers grow the locs elsewhere. Until they are done the case only says what is missing.
  const history = new History(), sim = new Simulation(engine, 'pair'), waiting = []
  history.join(sim); sim.waits = true; sim.ungrown = () => waiting; sim.open()
  waiting.push({}); history.act(sim, () => sim.set('length', 120)); waiting.length = 0; sim.finish()
  assert.equal(history.past.length, 1)
  // Another head comes in, and its locs are not there yet when somebody changes it.
  waiting.push({}); history.over(sim, {...headOf(sim), settings: {...sim.settings, diameter: 10}}); history.fresh = sim
  assert.ok(sim.due); assert.equal(history.past.length, 1)
  history.act(sim, () => sim.set('length', 100)); assert.equal(history.past.length, 2)
  // A second change belongs to the same unfinished step.
  history.act(sim, () => sim.set('length', 90)); assert.equal(history.past.length, 2)
  waiting.length = 0; sim.finish()
  history.go(sim, sim, true)
  assert.equal(sim.settings.length, 120); assert.equal(sim.settings.diameter, 10)
  history.go(sim, sim, true)
  assert.equal(sim.settings.length, 151)
})
