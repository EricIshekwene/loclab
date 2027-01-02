// The simulator used to live inside the page. These steps were recorded in the
// last build from before the split. The module must give the same results.
// In that build the hairs of two locs also depended on the day that was on screen
// before. There every case after day 0 was reached straight from day 0. Here the
// steps follow each other on all kinds of ways, and the hairs are the same.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {compact, gap} from './fixtures/compact.mjs'
import {generatorVersion} from './section-key.js'
import {stageDiameters, stageLengths} from './settings.js'
import {Simulation} from './simulation.js'

createRequire(import.meta.url)('../sim-engine.js')
const engine = globalThis.LabEngine
const recorded = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/before-split.json.gz', import.meta.url))))
// Locs weighed 130 kg/m³ then, hair stood with 194 per cm² and grew .339 mm a day. A new case starts from other numbers, which changes how they hang and how long they get. The locs stayed in the lines that the generator drew.
const then = {density: 130, fibreDensity: 194, rate: .339, hangs: false}
const run = (sim, steps) => { for (let i = 0; i < steps; i++) sim.integrate() }

const scenarios = {
  pair: {
    open: sim => sim.open(then),
    diameter: sim => sim.set('diameter', 10),
    length: sim => sim.set('length', 120),
    stage: sim => sim.set('stage', 1),
    together: sim => sim.setTogether({diameter: 7.5, length: 180, growth: 11}),
    day7: sim => sim.grow({ageDays: 7}),
    day21: sim => sim.grow({ageDays: 21}),
    retwist: sim => sim.grow({serviceDay: 21}),
    separate: sim => sim.grow({separationDay: 21}),
    day90: sim => sim.grow({ageDays: 90}),
    lengths: sim => sim.redrawLengths(),
    adjust: sim => { sim.choose('L01.06'); sim.adjust('L01.06', {diameter: 9, rate: .4}) },
    pull: sim => { sim.hold({kind: 'loc', id: 'R01.06', index: 14}); sim.drag([24, -6, 90]); sim.drag([30, -14, 96]); sim.letGo() },
    settle: sim => sim.settleContact(),
    spread: sim => sim.spread(),
    cross: sim => sim.showCrossing(true),
    hair: sim => { sim.standStill(); sim.takeHair(10) },
    live: sim => {
      sim.play()
      sim.targetRotation.set(0, Math.sin(.2), 0, Math.cos(.2))
      run(sim, 60)
      sim.grip = {kind: 'hair', id: sim.released[0].id, index: 20, target: [20, -10, 170]}
      run(sim, 20)
      sim.pause()
    },
    // While a hair was out, that build left all others as they were made, also when it looked for crossings. Here they lie as they did when they met on this day.
    still: sim => { sim.meetings.clear(); sim.standStill(); sim.awaiting = null; sim.askToMeet = () => {} },
    random: sim => { delete sim.askToMeet; sim.randomize() },
    preset: sim => { sim.loadPreset(1); sim.open(then) },
    plan: sim => sim.buildPlan('unlocked'),
    trial3: sim => sim.openTrial(2),
    live2: sim => { sim.play(); run(sim, 40); sim.pause() },
  },
  head: {
    open: sim => sim.open(then),
    // The old page drew guides only from here on, so no hairs were carried over.
    guides: () => {},
    day90: sim => sim.grow({ageDays: 90}),
    count: sim => sim.set('count', 60),
    pattern: sim => sim.set('pattern', 2),
    day400: sim => sim.grow({ageDays: 400}),
    choose: sim => sim.choose(sim.inventory[20].id),
    pull: sim => {
      const id = sim.pair[0], p = sim.find(id).line[10]
      sim.hold({kind: 'loc', id, index: 10}); sim.drag([p[0] * 1.2, p[1] * 1.2, p[2] + 12]); sim.letGo()
    },
    live: sim => {
      sim.play()
      sim.targetRotation.set(0, Math.sin(.15), 0, Math.cos(.15))
      run(sim, 24)
      sim.pause()
    },
    random: sim => sim.randomize(),
    preset: sim => { sim.loadPreset(4); sim.open(then) },
    weightless: sim => sim.set('gravity', 0),
  },
}

for (const [workspace, steps] of Object.entries(scenarios)) {
  test('the ' + workspace + ' workspace gives the same results as before the split', () => {
    // The old engine had a hard head, so this comparison runs without the living scalp.
    const sim = new Simulation(engine, workspace, {scalp: false})
    for (const [name, step] of Object.entries(steps)) {
      step(sim)
      if (workspace === 'head') sim.awaiting = null
      const before = recorded[workspace][name]
      const now = compact({
        snapshot: structuredClone(sim.snapshot({display: before.display, trace: before.trace, showProbes: before.showProbes})),
        study: sim.studyRecord(), crossings: before.crossings && sim.crossings(),
      }, workspace === 'head' ? 9 : 1)
      // That build stretched the test strand between two locs without limit when they moved. Now it keeps its length, see crossing.test.mjs, so there only its ends are compared.
      if (sim.link && gap(sim.link.ends[0].toArray(), sim.owners()[0].line[1]).size) for (const {crossing} of [before, now]) crossing.line = [crossing.line.slice(0, 3), crossing.line.slice(-3)].flat()
      // The only setting that did not exist then. Every old file gets it in this way.
      assert.equal(now.settings.hangs, false)
      delete now.settings.hangs
      // A case names the version of the growth laws that made it. At that time none did.
      assert.equal(now.grownBy, generatorVersion); assert.equal(before.grownBy, undefined)
      delete now.grownBy
      // Long locs hung through the foot of the bust then: it was drawn, but the distances of the head ended above it. Now they come to lie against it after a tenth of a second, see scalp/bust.test.mjs, and press on the next ones. With the distances of then all of them are the same. With those of now it is so for the three that are far from these, without what counts all locs together, to .001 mm/s.
      const moved = workspace === 'head' && name === 'live'
      if (moved) for (const one of [before, now]) {
        one.strands = one.strands.filter(h => ['L01.01', 'R02.06', 'R03.06'].includes(h.id)); assert.equal(one.strands.length, 3)
        delete one.metrics.meanDrop; delete one.metrics.clearance
      }
      const worst = gap(before, now)
      // Browsers and Node round the last digit of a sine differently. Both
      // sides are stored to 1e-6, carried hair paths to 1e-3.
      assert.ok(worst.size <= (moved || /feed.*sample/.test(worst.path) ? 1.1e-3 : 2.1e-6), name + ' differs by ' + worst.size + ' at ' + worst.path)
    }
  })
}

const picture = sim => compact({snapshot: structuredClone(sim.snapshot())})
const started = (workspace, change) => new Simulation(engine, workspace, {scalp: false}).open(change)

test('undo and redo return to the exact same state, step by step', () => {
  const sim = started('pair', {ageDays: 7}), states = [], names = []
  const steps = [
    () => sim.set('diameter', 10), () => sim.grow({ageDays: 30}), () => sim.set('damping', .8),
    () => sim.takeHair(3), () => { sim.hold({kind: 'loc', id: 'L01.06', index: 12}); sim.drag([-24, 20, 150]); sim.letGo() }, () => sim.settleContact(), () => sim.randomize(), () => sim.loadPreset(0), () => sim.showCrossing(true), () => sim.set('stiffness', .8),
  ]
  states.push(picture(sim)); names.push('')
  for (const step of steps) { step(); states.push(picture(sim)) }
  // Damping only counts while something moves. It makes no step of its own, so it is undone together with the next one.
  const kept = states.filter((_, i) => i !== 3)
  assert.equal(sim.past.length, kept.length - 1)
  for (let i = kept.length - 2; i >= 0; i--) {
    sim.undo()
    const expected = i === 2 ? states[3] : kept[i]
    assert.deepEqual(gap(expected, picture(sim)), {size: 0, path: ''}, 'undo ' + i)
  }
  assert.equal(sim.canUndo, false)
  sim.undo()
  for (let i = 1; i < kept.length; i++) {
    sim.redo()
    const expected = i === 2 ? states[3] : kept[i]
    assert.deepEqual(gap(expected, picture(sim)), {size: 0, path: ''}, 'redo ' + i)
  }
  assert.equal(sim.canRedo, false)
})

test('looking at another day changes nothing in the case', () => {
  for (const workspace of ['pair', 'head']) {
    const sim = started(workspace, {ageDays: 30})
    sim.hold({kind: 'loc', id: 'L01.06', index: 12}); sim.drag([-20, 30, 160]); sim.letGo()
    const before = picture(sim)
    const past = sim.look({ageDays: 90}), now = sim.look({ageDays: 30})
    assert.equal(past.settings.ageDays, 90)
    assert.equal(past.strands.length, sim.strands.length)
    assert.ok(past.strands[0].L > sim.strands[0].L)
    assert.deepEqual(now.strands.map(h => h.line), sim.strands.map(h => h.rest))
    assert.ok(past.strands.every(h => h._start && h._mat && h.line.length))
    assert.deepEqual(gap(before, picture(sim)), {size: 0, path: ''})
    // The previewed locs are as long and as thick as the ones that growing to this day generates. They have had less time to find their place, see lab/scalp/hang.test.mjs.
    const other = started(workspace, {ageDays: 90})
    assert.deepEqual(past.strands.map(h => [h.id, h.L, h.radii, h.line.length, h.line[0]]), other.strands.map(h => [h.id, h.L, h.radii, h.line.length, h.line[0]]))
    // Without hanging, a preview is exactly what growing generates.
    const [drawn, grown] = [30, 90].map(ageDays => started(workspace, {ageDays, hangs: false}))
    assert.deepEqual(drawn.look({ageDays: 90}).strands.map(h => h.line), grown.strands.map(h => h.line))
  }
})

test('a saved case opens again with the same pose, hairs and settings', () => {
  const sim = started('pair', {ageDays: 14})
  sim.grow({ageDays: 21})
  sim.takeHair(5)
  sim.showCrossing(true)
  sim.hold({kind: 'loc', id: 'R01.06', index: 14}); sim.drag([30, -14, 96]); sim.letGo()
  const view = {camera: {center: [1, 2, 3], height: 90, yaw: .3, pitch: .2, grid: true, look: 'front'}, display: 'roots', trace: true}
  const file = JSON.parse(JSON.stringify(sim.snapshot(view)))
  const other = started('pair')
  const seen = other.restore(file)
  assert.equal(seen.display, 'roots'); assert.equal(seen.trace, true); assert.equal(seen.camera.height, 90)
  assert.deepEqual(gap(compact({snapshot: file}), compact({snapshot: JSON.parse(JSON.stringify(other.snapshot(view)))})), {size: 0, path: ''})
  // A file from the other workspace, or one that was tampered with, changes nothing.
  const kept = picture(other)
  assert.throws(() => started('head').restore(file))
  const broken = structuredClone(file); broken.strands[0].line[4][0] += 40
  assert.throws(() => other.restore(broken))
  const range = structuredClone(file); range.settings.diameter = 40
  assert.throws(() => other.restore(range))
  assert.deepEqual(gap(kept, picture(other)), {size: 0, path: ''})
})

test('locs of a file from before they hung by their own weight keep their arches, until someone lets the hair hang', () => {
  const told = [], sim = new Simulation(engine, 'pair'), {notice} = sim, lines = of => of.strands.map(h => h.line.map(p => p.slice()))
  sim.notice = function (text, ...rest) { told.push(text); return notice.call(this, text, ...rest) }
  const old = new Simulation(engine, 'pair').open({hangs: false}), file = JSON.parse(JSON.stringify(old.snapshot({camera: {center: [0, 0, 0], height: 300, pitch: 0, yaw: 0}}))), hanging = new Simulation(engine, 'pair').open({})
  delete file.settings.hangs
  sim.open({}).restore(file); assert.equal(sim.settings.hangs, false); assert.deepEqual(lines(sim), lines(old)); assert.match(told.at(-1), /before locs hung by their own weight/)
  sim.earth(); assert.ok(sim.playing && sim.settings.hangs); assert.deepEqual(lines(sim), lines(hanging)); assert.notDeepEqual(lines(sim), lines(old))
  // Time runs, and they stay where they hang now.
  for (let i = 0; i < 45; i++) sim.integrate()
  lines(sim).forEach((line, i) => line.forEach((p, j) => assert.ok(Math.hypot(...p.map((x, c) => x - hanging.strands[i].line[j][c])) < .1)))
  sim.undo(); assert.deepEqual(lines(sim), lines(old)); assert.equal(sim.settings.hangs, false)
})

test('a file of the same head opens while the locs on screen still come to rest', () => {
  const sim = new Simulation(engine, 'pair').open(), view = {camera: {center: [0, 0, 0], height: 90, yaw: .3, pitch: .2}}
  sim.play()
  const [x, y, z] = sim.hold({kind: 'loc', id: 'R01.06', index: 20})
  for (let i = 1; i <= 30; i++) { sim.drag([x + 2 * i, y, z + i]); sim.integrate() }
  sim.letGo(); run(sim, 30)
  const file = JSON.parse(JSON.stringify(sim.snapshot(view))), places = file.strands.map(h => h.line)
  sim.comeToRest(); run(sim, 20)
  assert.ok(sim.playing && sim.resting, 'the locs are still on their way home')
  sim.restore(file)
  assert.deepEqual(sim.strands.map(h => h.line), places)
})

test('the readings of a loc in the hand tell what it weighs', () => {
  const sim = new Simulation(engine, 'pair').open(), id = 'L01.06', loc = sim.find(id)
  sim.play(); assert.equal(sim.readings.weightN, 0)
  const [x, y, z] = sim.hold({kind: 'loc', id, index: 20})
  for (let i = 1; i <= 200; i++) { sim.drag([x, y, z + 15 * Math.min(1, i / 30)]); sim.integrate() }
  // A cylinder as thick as the loc, of its density, in newtons. The ends of a loc are thinner.
  const {weightN, handN} = sim.readings, round = Math.PI * loc.r ** 2 * loc.L * sim.settings.density * 1e-9 * sim.settings.gravity
  assert.ok(weightN > .6 * round && weightN < 1.05 * round, `${weightN} N beside ${round} N`)
  assert.ok(handN > .5 * weightN && handN < 3 * weightN, `the hand feels ${handN} N of ${weightN} N`)
})

// The pointer moves in a plane as deep as the place that it took. Where this plane lies in the head, the hand goes over the skin, so that the loc stays right under the pointer.
test('a loc that a pointer draws over the head stays in front of it', () => {
  const sim = new Simulation(engine, 'pair').open(), eye = [0, -700, 130], id = 'L01.06'
  const minus = (a, b) => a.map((x, k) => x - b[k]), long = a => Math.hypot(...a), inside = (place, index) => long(minus(sim.solver.outside(id, index, place), place))
  // How far a place lies beside the line from the eye to another one, and how far it is away from the eye.
  const beside = (place, aim) => { const way = minus(aim, eye), far = long(way), along = minus(place, eye).reduce((sum, x, k) => sum + x * way[k] / far, 0); return {off: long(minus(minus(place, eye), way.map(x => x / far * along))), along, far} }
  sim.play()
  const start = sim.hold({kind: 'loc', id, index: 14}).slice()
  // Nothing moves before the pointer does, and where there is no skin the hand stays as deep as it was.
  sim.drag({point: start, eye}); assert.ok(long(minus(sim.grip.target, start)) < 1e-9)
  const free = [start[0] - 30, start[1], start[2]]; sim.drag({point: free, eye}); assert.deepEqual(sim.grip.target, free)
  // A small move at the edge of the head brings it forward by no more than three times as much.
  const little = [start[0] + 1, start[1], start[2]]; sim.drag({point: little, eye}); assert.ok(long(minus(sim.grip.target, little)) <= 3 + 1e-9)
  // Over the piece of scalp from which both grow: in front of the skin, and under the pointer.
  const aim = [-15, start[1], 140]
  for (let i = 1; i <= 90; i++) { const f = Math.min(1, i / 45); sim.drag({point: start.map((x, k) => x + f * (aim[k] - x)), eye}); sim.integrate() }
  const {target, index} = sim.grip, there = beside(target, aim)
  assert.ok(there.off < 1e-6 && there.far - there.along > 30, `the hand is ${(there.far - there.along).toFixed(1)} mm in front of the plane`); assert.ok(inside(target, index) < .1)
  const line = sim.find(id).line, low = Math.floor(index), held = line[low].map((x, k) => x + (index - low) * (line[Math.min(line.length - 1, low + 1)][k] - x))
  assert.ok(beside(held, aim).off < 6, `the loc is ${beside(held, aim).off.toFixed(1)} mm beside the pointer`); assert.ok(inside(held, index) < 1)
  // Who gives only a place, such as a recorded case, gets exactly that place.
  sim.drag(aim); assert.deepEqual(sim.grip.target, aim)
})

test('a loc that stands a little beside its root is put onto it, one that stands elsewhere is refused', () => {
  const sim = new Simulation(engine, 'pair').open(), view = {camera: {center: [0, 0, 0], height: 90, yaw: .3, pitch: .2}}
  const fileWith = way => {
    const file = JSON.parse(JSON.stringify(sim.snapshot(view)))
    for (const p of [...file.strands[1].line, ...file.probes[1].line]) p[0] += way
    return file
  }
  const right = sim.strands[1].line.map(p => p.slice()), other = new Simulation(engine, 'pair').open()
  // So far stood the loc in a file that LocLab had written itself and then refused.
  other.restore(fileWith(.0004))
  assert.ok(other.strands[1].line.every((p, i) => p.every((x, k) => Math.abs(x - right[i][k]) < 1e-9)))
  // And what is saved from there opens as well.
  const again = JSON.parse(JSON.stringify(other.snapshot(view)))
  new Simulation(engine, 'pair').open().restore(again)
  assert.deepEqual(again.strands[1].line[0], JSON.parse(JSON.stringify(sim.snapshot(view))).strands[1].line[0])
  assert.throws(() => other.restore(fileWith(.08)), /do not stand on its scalp/)
})

test('after day 0 the hairs of two older locs are led past each other, from day 0 on', () => {
  const sim = started('pair')
  assert.equal(sim.settleGrowth(), false); assert.equal(sim.carried, null)
  sim.grow({ageDays: 21})
  assert.equal(sim.settleGrowth(), true)
  assert.equal(sim.settleGrowth(), false)
  assert.equal(sim.carried.day, 21)
  assert.ok(sim.strands.every(h => h.feed.from === 0 && h.feed.day === 21))
  // Also after another change, and when the locs were moved meanwhile.
  sim.play(); sim.integrate(); sim.pause()
  sim.set('rate', .4); assert.equal(sim.settleGrowth(), true); assert.ok(sim.strands.every(h => h.feed.from === 0 && h.feed.day === 21))
  sim.grow({ageDays: 0}); assert.equal(sim.settleGrowth(), false); assert.ok(sim.strands.every(h => !h.feed))
})

test('sections keep their name until something changes them', () => {
  const sim = started('head'), first = structuredClone(sim.sections)
  sim.set('damping', .9)
  sim.set('slack', 9)
  assert.deepEqual(sim.sections, first)
  sim.adjust('L01.06', {diameter: 9})
  const changed = sim.sections.filter((s, i) => s.key !== first[i].key).map(s => s.id)
  // Neighbours that touch the thicker loc move with it. Most of the head stays as it was.
  assert.ok(changed.includes('L01.06') && changed.length < sim.sections.length / 2, changed.length + ' sections changed')
  sim.undo()
  assert.deepEqual(sim.sections, first)
})

test('gravity, stiffness and weight lay still hair anew, and act on swinging locs at once', () => {
  const sim = new Simulation(engine, 'pair').open({}), lines = () => sim.strands.map(h => h.line.map(p => p.slice())), first = structuredClone(sim.sections), old = lines()
  const far = (a, b) => Math.max(...a.flatMap((line, i) => line.map((p, j) => Math.hypot(...p.map((x, k) => x - b[i][j][k])))))
  for (const [key, value] of [['stiffness', .9], ['density', 120], ['gravity', 2]]) {
    const usual = sim.settings[key]; sim.set(key, value)
    const laid = lines(), names = sim.sections.map(s => s.key)
    assert.ok(names.every((name, i) => name !== first[i].key), key + ': both locs are made anew'); assert.ok(!sim.stale)
    if (key !== 'density') assert.ok(far(laid, old) > 5, key + ': the locs hang in wider arches')
    sim.undo(); assert.equal(far(lines(), old), 0, key + ': undo brings the old shape back'); assert.deepEqual(sim.sections, first)
    // While physics runs, nothing is made anew. The locs bend at once, with the natural bends that they have.
    sim.play(); sim.set(key, value); assert.deepEqual(sim.sections, first); assert.ok(sim.stale)
    for (let i = 0; i < 180; i++) sim.integrate()
    if (key !== 'density') assert.ok(far(lines(), old) > 5 && far(lines(), laid) > 1, key + ': they rise, to another place than the one at rest')
    // Then physics goes off, as the page does it: from there on they hang as on still hair.
    sim.resting = true; sim.runOut()
    for (let i = 0; i < 4000 && sim.playing; i++) sim.integrate()
    assert.ok(!sim.playing && !sim.stale); assert.deepEqual(sim.sections.map(s => s.key), names); assert.equal(far(lines(), laid), 0)
    sim.set(key, usual); assert.deepEqual(sim.sections, first); assert.equal(far(lines(), old), 0); assert.ok(sim.staticPose)
  }
  // What only counts while something moves leaves still hair as it is.
  assert.ok(!sim.shapes('damping') && sim.shapes('gravity') && sim.shapes('scalp.wetness'))
})

test('a kept case changes places with the one on screen, and nothing happens between equal ones', () => {
  const told = [], sim = new Simulation(engine, 'pair', {scalp: false, onStrands() {}}).open({length: 120}), tell = sim.notice
  sim.notice = function (text, kind) { told.push(text); return tell.call(this, text, kind) }
  sim.holdBaseline(); let steps = sim.past.length
  sim.swapBaseline(); assert.equal(sim.past.length, steps); assert.match(told.pop(), /same as the one on screen/)
  sim.set('length', 90); steps = sim.past.length
  sim.swapBaseline(); assert.equal(sim.settings.length, 120); assert.equal(sim.past.length, steps + 1)
  sim.swapBaseline(); assert.equal(sim.settings.length, 90); sim.undo(); assert.equal(sim.settings.length, 120)
  // A pull is something that changing over brings back, also between cases of the same settings.
  sim.holdBaseline(); sim.hold({kind: 'loc', id: 'L01.06', index: 12}); sim.drag([-24, 20, 150]); sim.letGo(); steps = sim.past.length
  const pulled = sim.find('L01.06').line[12].slice(); sim.swapBaseline()
  assert.equal(sim.past.length, steps + 1); assert.notDeepEqual(sim.find('L01.06').line[12], pulled)
  sim.swapBaseline(); assert.deepEqual(sim.find('L01.06').line[12].map(x => +x.toFixed(9)), pulled.map(x => +x.toFixed(9)))
})

test('another head has locs as thick as its stage, and trials over many heads have any', () => {
  const sim = new Simulation(engine, 'pair').open(), seen = new Set()
  for (let from = 1; from < 40; from++) {
    sim.randomize(false, 7919 * from, true)
    const {stage, diameter, length} = sim.settings
    assert.ok(Math.abs(diameter / stageDiameters[stage] - 1) < .17 && Math.abs(length / stageLengths[stage] - 1) < .17, JSON.stringify({stage, diameter, length}))
    seen.add(stage)
  }
  assert.equal(seen.size, 5)
})

test('a cut that is longer than its hair leaves everything as it was', () => {
  const sim = new Simulation(engine, 'pair', {}).open({}), long = sim.hairOf(sim.find('L01.06')).userData.lengths[120]
  sim.choose('L01.06'); const steps = sim.past.length
  for (const arcMm of [long + 1, 0, -2, NaN]) assert.throws(() => sim.cutHair({serial: 120, arcMm}), {message: `This hair is ${long.toFixed(1)} mm long.`})
  assert.equal(sim.past.length, steps); assert.equal(sim.released.length, 0); assert.equal(sim.changed, false)
  // One that fits is one step, and undo gives the whole hair back.
  assert.equal(sim.cutHair({serial: 120, arcMm: 5}).arcMm, 5); assert.equal(sim.past.length, steps + 1)
  sim.undo(); assert.equal(sim.released.length, 0); assert.equal(sim.past.length, steps)
})
