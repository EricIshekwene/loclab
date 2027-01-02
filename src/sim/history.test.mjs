// One row of steps for all three views, tried with the real cases behind them.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../../lab/engine.js'
import {insideAll} from '../../lab/hair/inside.js'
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

test('a view that was given up has again what it had before', () => {
  const v = new Views(), {history} = v
  v.show('pair'); v.do('set', 'length', 120); v.show('head'); v.do('set', 'length', 100)
  const {pair, head} = v.sims, lines = structuredClone(pair.strands.map(h => h.line)), {length} = history.past
  assert.equal(history.over(pair, headOf(head)), true); assert.equal(pair.settings.length, 100)
  assert.equal(history.takeBack(pair), true); assert.equal(pair.settings.length, 120); assert.deepEqual(pair.strands.map(h => h.line), lines)
  // Once only. And where nothing was brought into it there is nothing to take back, also when it has older cases of other heads.
  assert.equal(history.takeBack(pair), false)
  history.over(pair, headOf(head)); assert.equal(history.over(pair, headOf(head)), false); assert.equal(history.takeBack(pair), false); assert.equal(pair.settings.length, 100)
  assert.equal(history.past.length, length)
})

test('a case that nobody has seen is no step back', () => {
  const v = new Views(), {history} = v, length = () => v.now.settings.length
  v.show('pair'); v.do('set', 'length', 120); v.do('set', 'length', 90); history.forgetUnseen(v.now)
  assert.equal(length(), 90); v.undo(); assert.equal(length(), 151); v.redo(); assert.equal(length(), 90)
  // What was on screen in another view stays.
  v.show('head'); v.do('set', 'diameter', 9); const {length: all} = history.past
  history.forgetUnseen(v.sims.pair); assert.equal(history.past.length, all)
})

test('the kept case is the same one in every view, and a step back over a change brings it back too', () => {
  const v = new Views(), on = () => v.get('length'), kept = () => v.now.baseline?.settings.length ?? null
  v.show('head'); assert.equal(kept(), null); v.do('swapBaseline'); v.do('set', 'length', 120); v.do('holdBaseline')
  v.show('pair'); assert.equal(kept(), 120)
  // The same case twice: no step, and somebody says so.
  const {length: before} = v.history.past; v.do('swapBaseline'); assert.equal(v.history.past.length, before); assert.match(v.now.takeNotices().at(-1).text, /same as the one on screen/)
  v.do('set', 'length', 90); v.do('swapBaseline'); assert.deepEqual([on(), kept()], [120, 90]); assert.equal(v.history.past.length, before + 2)
  v.undo(); assert.deepEqual([on(), kept()], [90, 120]); v.redo(); assert.deepEqual([on(), kept()], [120, 90]); v.undo()
  // The step is taken back in another view as well.
  v.redo(); v.show('head'); v.undo(); assert.deepEqual([v.view, on(), kept()], ['head', 90, 120])
  v.show('scalp'); v.do('swapBaseline'); assert.deepEqual([on(), kept()], [120, 90]); v.undo(); assert.deepEqual([on(), kept()], [90, 120])
  // In its own view it comes back with what hands did to it. On another day, or with other locs, only its head does.
  v.show('pair'); v.do('takeHair', 5); v.do('holdBaseline'); v.do('set', 'length', 100); v.do('swapBaseline'); assert.equal(v.now.released.length, 1)
  v.do('swapBaseline', {day: 30}); assert.deepEqual([on(), v.get('ageDays'), v.now.released.length], [100, 30, 0]); assert.equal(v.now.baseline.released.length, 1)
  const beside = v.now.neighbours().find(id => !v.now.pair.includes(id)), pair = [v.now.active, beside]
  v.do('choose', ...pair); v.do('swapBaseline', {day: 30, pair}); assert.deepEqual([on(), v.get('ageDays')], [90, 30]); assert.deepEqual([...v.now.pair].sort(), [...pair].sort())
  // A change that could not be made takes back the kept case as well.
  const was = [on(), kept()]; v.do('swapBaseline'); v.history.cancel(v.now); assert.deepEqual([on(), kept()], was)
})

test('the same head grows once more with other care beside the one that is kept', async () => {
  await insideAll()
  const v = new Views(), id = 'L01.06'
  v.show('pair'); v.do('setTogether', {'hair.on': true, ageDays: 120}); v.do('addEvent', {day: 40, kind: 'brush'}); v.do('addEvent', {day: 50, kind: 'rain'}); v.do('choose', id)
  assert.equal(v.now.keptGrowth(id), null)
  const {length} = v.history.past, list = v.now.events.filter(e => e.kind === 'rain')
  v.do('growBeside', {'hair.retwistEvery': 0, 'hair.separateBy': 0}, list)
  assert.equal(v.history.past.length, length + 1); assert.equal(v.get('hair.retwistEvery'), 0); assert.deepEqual(v.now.events.map(e => e.kind), ['rain']); assert.equal(v.now.selected, id)
  // What the kept loc says is what it says on screen.
  const {settings, events, loc} = v.now.keptGrowth(), alone = v.now.growthOf(id)
  assert.equal(settings['hair.retwistEvery'], 5); assert.deepEqual(events.map(e => e.kind), ['brush', 'rain']); assert.equal(loc.retwists, 3); assert.equal(alone.retwists, 0); assert.ok(alone.width > loc.width)
  v.do('swapBaseline', {day: 120, pair: v.now.pair}); assert.deepEqual(v.now.growthOf(id), loc); assert.deepEqual(v.now.keptGrowth(id).loc, alone)
  // The day on screen counts for both.
  v.do('grow', {ageDays: 60}); assert.equal(v.now.keptGrowth(id).loc.day, 60); assert.equal(v.now.keptGrowth('L99.99').loc, null)
  v.undo(); v.undo(); v.undo(); assert.equal(v.get('hair.retwistEvery'), 5); assert.equal(v.now.keptGrowth(id).settings['hair.retwistEvery'], 5)
})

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
  history.join(sim); sim.waits = true; sim.ungrown = () => waiting; sim.open(); sim.finish()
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

test('a view that is left while its first locs still grow hands its head over', async () => {
  await insideAll()
  const views = new Views()
  views.show('pair'); views.do('setTogether', {'hair.on': true, ageDays: 30})
  // The whole head is opened, and somebody leaves it before its locs are there: no loc, no skin, nothing that a hand could have done.
  const head = views.sims.head = views.make('head'); head.waits = true; head.ungrown = () => [{}]
  head.open({}, headOf(views.now)); views.now = head; assert.ok(head.due); assert.equal(head.living.scalp, null)
  assert.ok(sameHead(headOf(head), headOf(views.sims.pair))); assert.deepEqual(head.care, [])
  const before = structuredClone(views.sims.pair.strands.map(h => h.line)); views.show('pair'); assert.equal(views.view, 'pair'); assert.deepEqual(views.lines(), before)
  // Another day, and back to the head: it still has nothing to show, and takes that day over.
  views.do('grow', {ageDays: 40}); views.history.over(head, headOf(views.now)); assert.ok(head.due); assert.equal(head.settings.ageDays, 40); assert.equal(views.history.past.length, 2)
})
