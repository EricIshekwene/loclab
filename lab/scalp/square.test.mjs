// The Scalp view: a square of skin with single hairs. Run: node --test lab/scalp/square.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {hairId} from '../follicles.js'
import {setting} from '../settings.js'
import {Simulation} from '../simulation.js'
import {boxOf, caseFormat, limits, motionFormat, readyHair, regions, Square, squareId, squareKeys, squareSettings, standOf} from './square.js'
import {rootKeys} from './strand.js'
import {squareUses} from './square-settings.js'

const engine = await loadEngine()
await readyHair()
const fresh = change => { const square = new Square(engine).open(change); while (square.prepareNext()); return square }
const plain = x => JSON.parse(JSON.stringify(x))
const {hypot, max, min, abs, sqrt} = Math
const far = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// A pointer straight above the square, aimed at a place of one hair.
function aim(square, serial, share = .7) {
  const line = square.lineOf(serial), at = line[Math.round((line.length - 1) * share)], up = square.stand.plot.n
  return {origin: at.map((x, c) => x + 200 * up[c]), direction: up.map(x => -x)}
}
// The first hair that lies free enough to be the one under a pointer aimed at it.
function free(square, share = .7, from = 0) {
  for (let k = from; k < square.stand.count; k++) {
    if (!(square.stand.lengths[k] > 12) || square.stand.phase[k]) continue
    if (square.hairAt(aim(square, k, share), .02, .02)?.serial === k) return k
  }
  throw Error('No hair lies free.')
}
// Pulls straight away from the head, `mm` per step.
function pull(square, serial, steps, mm = .1, watch = () => {}) {
  const got = square.pullHair(aim(square, serial), .02, .02), up = square.stand.plot.n
  assert.equal(got.serial, serial)
  for (let i = 1; i <= steps; i++) {
    square.drag(got.at.map((x, c) => x + mm * i * up[c]))
    if (watch(square.integrate(), i) === 'stop') break
  }
  return got
}
const everything = square => plain({head: square.head(), ticks: square.ticks, released: square.released, scalp: square.living.toJSON(), settings: square.settings, hair: square.hair})

test('the square has the asked size, stays on the scalp, and its hairs stand where hair grows', () => {
  for (const {at, label} of regions) for (const side of [10, 20, 40]) {
    const settings = {...fresh().settings, 'square.u': at[0], 'square.v': at[1], 'square.side': side}, {width, depth} = settings, [u, v, w, h] = boxOf(settings), {records, count, areaMm2} = standOf(settings)
    const place = (a, b) => { const x = Math.sin(a) * 92, r = Math.cos(a) * 92; return [x, r * Math.sin(b), r * Math.cos(b)] }
    assert(abs(u) + w / 2 <= 1.281 && v - h / 2 >= -1.06 && v + h / 2 <= 2.151, label)
    // The area is that of the head, not of a ball, so it is only near side x side.
    assert(areaMm2 > .8 * side * side && areaMm2 < 1.2 * side * side, `${label} ${side}: ${areaMm2}`)
    assert(far(place(u - w / 2, v), place(u + w / 2, v)) > .8 * side)
    for (let k = 0; k < count; k++) {
      // Back from the place on this head to the angles of the head map.
      const x = records.position[3 * k] / width, y = (records.position[3 * k + 1] - 8) / depth, z = records.position[3 * k + 2] - 53, a = Math.atan2(x, hypot(y, z)), b = Math.atan2(y, z)
      // A group of holes at the edge may reach a little over it.
      assert(abs(a - u) <= w / 2 + .3 / 92 && abs(b - v) * Math.cos(a) <= h / 2 + .3 / 92, `${label} ${side}, hole ${k}: ${a} ${b} is not in ${[u, v, w, h]}`)
    }
    // As many holes for an area as the locs of the same head have, more where the scalp has more.
    assert(count / areaMm2 > 1.2 && count / areaMm2 < 2.6, `${label}: ${count / areaMm2} per mm2`)
  }
})

test('a hair is as long as its clock says and leaves its hole in the direction of the hole', () => {
  const {stand} = fresh({'square.hairMm': 25, ageDays: 40}), {steps, points, lengths, records, count} = stand
  const ratios = []
  let full = 0, straight = 0
  for (let k = 0; k < count; k++) {
    const line = Array.from({length: steps + 1}, (_, i) => Array.from(points.subarray(3 * ((steps + 1) * k + i), 3 * ((steps + 1) * k + i) + 3)))
    let sum = 0, low = Infinity
    for (let i = 1; i <= steps; i++) sum += far(line[i], line[i - 1])
    if (!(lengths[k] > 0)) { assert.equal(sum, 0); continue }
    ratios.push(sum / lengths[k])
    for (const p of line) low = min(low, [0, 1, 2].reduce((h, c) => h + (p[c] - records.position[3 * k + c]) * records.normal[3 * k + c], 0))
    // Half a millimetre is the most that the curved head takes from the flat patch.
    assert(low > -.25, `hair ${k} goes ${-low} mm into the skin`)
    if (lengths[k] > 5) { const d = far(line[1], line[0]), way = [0, 1, 2].reduce((a, c) => a + (line[1][c] - line[0][c]) / d * records.exit[3 * k + c], 0); full++; if (way > .9) straight++ }
  }
  assert(full > .6 * count && straight > .95 * full, `${straight} of ${full}`)
  // Points on an arc are a little closer together than the arc is long.
  ratios.sort((a, b) => a - b)
  assert(ratios[Math.floor(.02 * ratios.length)] > .93 && ratios[Math.floor(.98 * ratios.length)] < 1.05, `${ratios[Math.floor(.02 * ratios.length)]} to ${ratios[Math.floor(.98 * ratios.length)]}`)
})

test('growing: length on day 0, then every hole by its own clock', () => {
  const square = fresh({'square.hairMm': 10}), at = k => square.stand.lengths[k], before = Array.from(square.stand.lengths)
  assert(max(...before) <= 10 + 1e-6)
  square.grow({ageDays: 100})
  const growing = before.map((x, k) => [x, at(k), k]).filter(([x, y, k]) => x === 10 && y > x && square.stand.generation[k] === 0)
  const mean = growing.reduce((a, [x, y]) => a + y - x, 0) / growing.length
  // 298 micrometres a day is the usual growth of the person.
  assert(growing.length > .5 * before.length && abs(mean / 100 / (square.settings['hair.growthSpeed'] / 1000) - 1) < .12, String(mean))
  for (const [x, y, k] of growing.slice(0, 40)) { const life = square.lifeOf(squareId, k), now = life.at(100); assert(abs(life.startMm + now.activeMm - y) < 1e-3 && now.generation === 0); assert.equal(life.startMm, Math.fround(x)) }
  square.undo()
  assert.deepEqual(Array.from(square.stand.lengths), before)
})

test('a pointer takes the hair under it, and the pull goes through that hair into the skin', () => {
  const square = fresh({'square.hairMm': 20}), k = free(square), id = hairId({id: squareId}, k), forces = []
  pull(square, k, 60, .1, () => {
    const {pullN, largestN, liftMm, hair} = square.readings
    assert.equal(hair, id)
    // One hair carries the whole pull of the hand.
    assert(abs(largestN - pullN) < 1e-9)
    forces.push([pullN, liftMm])
  })
  const last = forces.at(-1)
  assert(last[0] > 0 && last[1] > 0 && forces.every(([f], i) => !i || f >= forces[i - 1][0] - 1e-4), 'more way, more pull')
  assert(square.pores && square.released.length === 1)
  const move = new Float32Array(7)
  assert(square.poreMove(k, move) && move[2] > 0)
  square.letGo()
  for (let i = 0; i < 900 && square.playing; i++) square.integrate()
  assert.equal(square.living.lost().length, 0)
})

test('the short hair of the usual square can be pulled as well', () => {
  const square = fresh(), {lengths, phase, count, steps, plot} = square.stand
  assert(max(...lengths) <= square.settings['square.hairMm'] + 1e-6 && square.settings['square.hairMm'] < 12, 'the hair is short enough to see the skin')
  const k = lengths.findIndex((mm, i) => mm > 5 && !phase[i])
  assert(k >= 0 && k < count); square.takeHair(k)
  assert.equal(square.currentHair().state.line.length, steps + 1)
  square.stir()
  const at = square.hold({kind: 'hair'}), seen = []
  for (let i = 1; i <= 400 && !square.living.lost().length; i++) { square.drag(at.map((x, c) => x + .05 * i * plot.n[c])); square.integrate(); seen.push([square.readings.pullN, square.readings.liftMm]) }
  const [lost] = square.living.lost(), peak = square.readings.peakN
  // It comes out or snaps at the pull of any other hair: the length outside the skin changes only the way until it is tight.
  assert(lost && peak > .1 && peak < 1.2, `${peak} N`)
  assert(seen.some(([, mm]) => mm > .5), 'the skin rises under it')
})

test('the same hair in the same skin takes the same force as in the view of two locs', () => {
  // One hair of a loc is taken there. The square is laid under that loc and one of its holes gets the same root and the same hair.
  const pair = new Simulation(engine, 'pair').open(), [h] = pair.owners(), serial = 40
  pair.choose(h.id); pair.takeHair(serial)
  const f = structuredClone(pair.currentHair()), root = pair.living.scalp.learn(h.id).records
  const square = new Square(engine).open({'square.u': +h.box[0].toFixed(2), 'square.v': +h.box[1].toFixed(2)}, pair), k = 300, id = hairId({id: squareId}, k), own = square.living.scalp.learn(squareId).records
  for (const key of rootKeys) own[key][k] = root[key][serial]
  square.released = [{...structuredClone(f), id, owner: squareId, serial: k}]; square.hair = id
  const run = sim => {
    const up = square.stand.plot.n, out = []
    sim.stir()
    const at = sim.hold({kind: 'hair'})
    // Until it comes out or snaps. After that only the skin moves on.
    for (let i = 1; i <= 300 && !sim.living.lost().length; i++) { sim.drag(at.map((x, c) => x + .1 * i * up[c])); sim.integrate(); if (i % 5 === 0) out.push([sim.readings.pullN, sim.readings.liftMm, sim.living.lost().length]) }
    out.push([sim.readings.peakN, 0, sim.living.lost()[0]?.state])
    return out
  }
  const there = run(pair), here = run(square)
  assert(there.at(-1)[0] > .1 && there.at(-1)[2], 'the pull is too small to compare')
  assert.equal(here.length, there.length, 'it gives in the same step')
  for (const [i, [n, mm, lost]] of there.entries()) {
    assert(abs(here[i][0] - n) <= .01 * n + 1e-6, `${here[i][0]} N, with two locs ${n} N`)
    assert(abs(here[i][1] - mm) <= .02 * mm + 1e-4, `${here[i][1]} mm, with two locs ${mm} mm`)
    assert.equal(here[i][2], lost)
  }
})

test('pulling until it gives leaves an empty hole or a stub, and nothing else', () => {
  const square = fresh({'square.hairMm': 30}), k = free(square)
  let peak = 0
  pull(square, k, 900, .1, () => { peak = max(peak, square.readings.peakN); return square.living.lost().length && 'stop' })
  assert.equal(square.living.lost().length, 1, 'it holds for ever')
  const [lost] = square.living.lost()
  assert.equal(lost.serial, k)
  if (lost.state === 'out') { assert.equal(square.standing(k), 0); assert.throws(() => square.takeHair(k), /has come out/) }
  else assert(lost.stubMm > 0 && lost.stubMm < square.stand.lengths[k] && square.standing(k) < square.stand.steps)
  assert(peak > .05 && peak < 2, `${peak} N`)
  assert(square.takeNotices().some(n => /came out|snapped/.test(n.text) && !n.text.includes(squareId)))
  // It is not under the pointer any more, and it falls when the hand opens.
  assert.notEqual(square.hairAt(aim(square, k), .02, .02)?.serial, k)
  square.letGo()
  for (let i = 0; i < 1800 && square.playing; i++) square.integrate()
  assert(!square.playing && square.living.pieces.length <= 1)
})

test('a hair that was pulled out is missing until the clock of its hole brings the next one', () => {
  const square = fresh({ageDays: 30}), {records, count} = square.stand, k = free(square), before = Array.from(square.stand.lengths), {generation} = square.stand
  pull(square, k, 900, .1, () => square.living.lost().length && 'stop')
  assert.equal(square.living.lost()[0].state, 'out', 'this one snapped, take another')
  square.letGo()
  // The clock stops at the latest 40 seconds after a hand has let go.
  for (let i = 0; i < 3700 && square.playing; i++) square.integrate()
  assert(!square.playing)
  // On the same day the drawing stays the same, the hair is only hidden.
  assert.equal(square.stand.lengths[k], before[k]); assert.equal(square.standing(k), 0)
  const empty = plain(square.snapshot())
  square.grow({ageDays: 40})
  assert.equal(square.stand.lengths[k], 0); assert.equal(square.standing(k), 0); assert.equal(square.living.lost().length, 0)
  assert.equal(square.diary.length, 1); assert.deepEqual(square.diary[0], {serial: k, day: 30, stubMm: null})
  // Everybody else grows as if nothing had happened.
  const whole = fresh({ageDays: 40}).stand.lengths
  for (let j = 0; j < count; j++) if (j !== k) assert.equal(square.stand.lengths[j], whole[j])
  // The next hair comes after about three months and stands in the same hole.
  let day = 40
  while (!(square.stand.lengths[k] > 0) && day < 400) square.grow({ageDays: day += 10})
  assert(day > 70 && day <= 220, 'day ' + day)
  assert.equal(square.stand.generation[k], generation[k] + 1)
  assert(far(square.lineOf(k)[0], [0, 1, 2].map(c => records.position[3 * k + c])) < 1e-3)
  // Back before the pull it is there, on another place too. The square knows its empty hole when it returns.
  square.grow({ageDays: 20}); assert(square.stand.lengths[k] > 0)
  square.grow({ageDays: 40}); assert.equal(square.stand.lengths[k], 0)
  square.moveTo('nape'); assert.equal(square.diary.length, 0)
  square.moveTo('crown'); assert.equal(square.stand.lengths[k], 0)
  // A preview knows it as well, and undo goes through all of it.
  assert.equal(square.look({ageDays: 41}).stand.lengths[k], 0)
  const file = plain(square.snapshot()), other = new Square(engine).open()
  other.restore(file)
  assert.equal(other.stand.lengths[k], 0); assert.deepEqual(plain(other.diary), plain(square.diary))
  while (square.canUndo) square.undo()
  assert.deepEqual(Array.from(square.stand.lengths), before); assert.equal(square.diary.length, 0)
  // All hairs can be put back at once.
  other.restore(empty)
  assert.equal(other.standing(k), 0)
  other.releasePulls(); assert.equal(other.standing(k), other.stand.steps); other.undo(); assert.equal(other.standing(k), 0)
  other.putAllBack(); assert.equal(other.standing(k), other.stand.steps); other.undo(); assert.equal(other.standing(k), 0)
  other.restore(file)
  other.putAllBack(); assert(other.stand.lengths[k] > 0); other.undo(); assert.equal(other.stand.lengths[k], 0)
  other.loadPreset(other.settings.stage, true); assert.equal(other.diary.length, 0); other.undo(); assert.equal(other.stand.lengths[k], 0)
})

test('a stub grows on, and what is done to loose hair on certain days reaches the square', () => {
  const square = fresh({ageDays: 30}), k = free(square), full = square.stand.lengths[k], width = share => square.stand.thick[(square.stand.steps + 1) * k + Math.round(share * square.stand.steps)], there = width(.4)
  square.living.scalp.ledger.record({type: 'cut', hair: hairId({id: squareId}, k), arcMm: .4 * full, forceN: .05}, 30)
  const [lost] = square.living.lost()
  assert(lost.state === 'cut' && lost.stubMm > .3 * full && lost.stubMm < .5 * full, JSON.stringify(lost))
  square.grow({ageDays: 60})
  const grown = square.stand.lengths[k], whole = fresh({ageDays: 60}).stand
  assert(abs(grown - lost.stubMm - (whole.lengths[k] - full)) < 1e-3 && grown > lost.stubMm + 5, `${grown} mm`)
  // The end of a cut hair is as thick as the hair was at that place.
  assert(abs(width(1) - there) < .02, `${width(1)} instead of ${there}`)
  const head = new Simulation(engine, 'pair').open({'hair.on': true, ageDays: 60}), standing = s => s.stand.lengths.reduce((n, l) => n + (l > 0), 0)
  head.setEvents([{day: 50, kind: 'cutloose', mm: 5, where: {region: 'crown'}}])
  const cut = new Square(engine).open(undefined, head), longest = () => max(...cut.stand.lengths)
  assert(longest() < 5 + 10 * .6, `${longest()} mm`)
  cut.moveTo('nape'); assert(longest() > 25)
  // Two to three months after a sudden shedding many holes are empty.
  head.setEvents([{day: 0, kind: 'shed', share: 40}]); head.grow({ageDays: 100}); cut.adopt(head)
  assert(standing(cut) < .9 * standing(fresh({ageDays: 100, 'square.v': 1.95})), `${standing(cut)} hairs`)
})

test('a head from another view brings its own list of care, and nothing is said about the old one', () => {
  const square = fresh({'hair.on': true, ageDays: 60}), head = new Simulation(engine, 'pair').open({ageDays: 60, count: 40})
  square.setEvents([{day: 20, kind: 'cut', fromTipMm: 5, where: {locs: ['L01.06']}}]); square.takeNotices()
  assert(square.adopt(head)); assert.deepEqual(square.takeNotices(), []); assert.deepEqual(square.events, [])
  square.undo(); assert.equal(square.events.length, 1)
})

test('care on a certain day works in the square on every head, and the head carries its list along', () => {
  const square = fresh({ageDays: 200}), longest = s => max(...s.stand.lengths), whole = longest(square), {steps} = square
  assert(!square.settings['hair.on'] && whole > 50, `${whole} mm`)
  const id = square.addEvent({day: 100, kind: 'cutloose', mm: 5}), cut = longest(square)
  // A hundred days grow about 34 mm, and no hair of this head grows twice as fast as the mean.
  assert(cut < 5 + 100 * .6 && cut < .75 * whole, `${cut} instead of ${whole} mm`); assert.equal(square.steps, steps + 1)
  square.undo(); assert.equal(longest(square), whole); square.redo(); assert.equal(longest(square), cut)
  // A later day, another place, a preview and a file know it too.
  square.addEvent({day: 300, kind: 'shed', share: 40}); assert.equal(longest(square), cut)
  const file = plain(square.snapshot()), other = new Square(engine).open()
  other.restore(file); assert.equal(longest(other), cut); assert.deepEqual(other.events, square.events)
  const later = square.look({ageDays: 400}).stand.lengths; square.grow({ageDays: 400}); assert.deepEqual(square.stand.lengths, later)
  assert.equal(square.events.length, 2); square.undo()
  // Locs of the older kind are the same with and without the list, and still can't be given one.
  const pair = new Simulation(engine, 'pair').open({ageDays: 200}), shape = sim => JSON.stringify(sim.inventory.map(h => [h.line, h.L, h.r])), was = shape(pair)
  pair.adopt(square); assert.equal(shape(pair), was); assert.deepEqual(pair.events, square.events)
  assert.throws(() => pair.addEvent({kind: 'wash'}), /made of their own hairs/)
  const saved = plain(pair.snapshot({camera: {center: [0, 8, 53], height: 300, yaw: 0, pitch: 0}})), again = new Simulation(engine, 'pair'); again.restore(saved)
  assert.deepEqual(again.events, square.events); assert.equal(shape(again), was)
  assert.equal(square.adopt(again), false); assert.equal(longest(square), cut)
  // The list counts for the locs from the moment they are made of their own hairs, and stays when they are not any more.
  again.set('hair.on', true); assert.deepEqual(again.events, square.events)
  again.setEvents([...again.events, {day: 150, kind: 'cut', fromTipMm: 20, where: {locs: ['L01.06']}}, {day: 160, kind: 'pluck', holes: [3, 4], where: {locs: ['L01.06']}}])
  again.set('hair.on', false); assert.deepEqual(again.events.map(e => e.kind), ['cutloose', 'cut', 'shed'])
  again.undo(); assert.equal(again.events.length, 4)
  // What names a loc is gone with the parting, and what was done to the whole head stays.
  square.setEvents([...square.events, {day: 150, kind: 'cut', fromTipMm: 20, where: {locs: ['L01.06']}}]); square.set('count', 100); assert.deepEqual(square.events.map(e => e.kind), ['cutloose', 'shed'])
  square.undo(); square.removeEvent(id); assert.equal(longest(square), whole)
})

test('undo, a saved file and a replay give the same numbers to the last digit', () => {
  const square = fresh({'square.hairMm': 20}), k = free(square)
  assert.equal(square.snapshot().version, caseFormat)
  pull(square, k, 80)
  const middle = everything(square), file = plain(square.snapshot({camera: null}))
  const other = new Square(engine).open({ageDays: 7})
  other.restore(file)
  assert.deepEqual(everything(other), middle)
  square.letGo()
  const last = plain(square.released)
  square.pause()
  const film = plain(square.motionRecord())
  assert.equal(film.format, motionFormat); assert(film.frames.length >= 80)
  const again = new Square(engine)
  again.restore(film.start); again.start(film.frames[0][12])
  for (const frame of film.frames) again.advance(frame)
  assert.deepEqual(plain(again.living.toJSON()), film.end.scalp)
  assert.deepEqual(plain(again.released), film.end.released)
  assert.deepEqual(last, film.end.released)
  // A stop takes the skin and what hangs on it home.
  assert(square.living.scalp.quiet)
  square.undo()
  assert.equal(square.released.length, 0)
  assert.equal(square.pores, null)
  square.redo()
  assert.equal(square.released.length, 1)
})

test('the next hair that is taken sends the one before back, and a cut stays a cut', () => {
  const square = fresh({'square.hairMm': 20}), a = free(square), b = free(square, .7, a + 1), c = free(square, .7, b + 1), whole = square.standing(a), out = () => square.released.map(r => r.serial)
  pull(square, a, 20); square.letGo()
  assert.deepEqual(out(), [a])
  // The next click takes one step to undo, and that brings the first hair back into the hand.
  square.takeHair(b)
  assert.deepEqual(out(), [b]); assert.equal(square.hair, hairId({id: squareId}, b)); assert.equal(square.standing(a), whole)
  square.undo(); assert.deepEqual(out(), [a])
  square.redo(); assert.deepEqual(out(), [b])
  // A cut hair leaves its stub, also when the next one is taken.
  square.living.scalp.ledger.record({type: 'cut', hair: hairId({id: squareId}, b), arcMm: 8, forceN: .05}, square.settings.ageDays)
  square.takeHair(c)
  assert.deepEqual(out(), [c]); assert(square.standing(b) > 0 && square.standing(b) < whole); assert.equal(square.living.lost().length, 1)
  // The same hair once more changes nothing.
  square.takeHair(c); assert.deepEqual(out(), [c])
  // A hand that closes on the next hair does the same, and one step back brings the hair before.
  square.undo(); square.undo(); assert.deepEqual(out(), [a])
  pull(square, c, 3); assert.deepEqual(out(), [c]); square.letGo(); assert.deepEqual(out(), [c])
  pull(square, a, 3); assert.deepEqual(out(), [a]); square.letGo()
  square.undo(); assert.deepEqual(out(), [c])
})

test('a file with a wrong hair is turned down, and the case stays as it was', () => {
  const square = fresh({'square.hairMm': 20}), k = free(square)
  pull(square, k, 10)
  const good = plain(square.snapshot()), now = everything(square)
  for (const spoil of [
    f => { f.released[0].state.rest[3][0] += .01 }, f => { f.released[0].serial++ }, f => { f.released[0].diameterMm *= 2 }, f => { f.hairs++ },
    f => { f.gone = {x: [{serial: -1, day: 0, stubMm: null}]} }, f => { f.gone = [] }, f => { f.settings['square.side'] = 500 }, f => { f.settings['square.u'] = 'x' }, f => { f.version = 'LocLab.3' }, f => { f.head.quaternion = [0, 0, 0, 2] },
  ]) { const bad = plain(good); spoil(bad); assert.throws(() => square.restore(bad)); assert.deepEqual(everything(square), now) }
  square.restore(good)
  assert.deepEqual(everything(square), now)
})

test('the square can lie at any angle, and its sliders go in whole degrees', () => {
  const degree = Math.PI / 180, angles = squareSettings.filter(s => s.unit === 'rad'); assert.equal(angles.length, 2)
  for (const {key, min: low, max: high, step} of angles) {
    for (const end of [low / step, high / step]) assert(abs(end - Math.round(end)) < 1e-9 && abs(step - degree) < 1e-12)
    const square = fresh({[key]: .1234})
    // What a slider on the page sends: a whole degree, with six decimals.
    for (const n of [0, 1, 40, Math.round((high - low) / step)]) { square.set(key, Number((low + n * step).toFixed(6))); assert(abs(square.settings[key] / degree - Math.round(square.settings[key] / degree)) < 1e-4) }
    for (const wrong of [low - .02, high + .02, NaN]) assert.throws(() => new Square(engine).open({[key]: wrong}), key === 'square.u' ? /From side to side can be -69° to 69°/ : /From front to back can be -58° to 121°/)
  }
  // The ends of before, in files: 1.2 rad to both sides, 1 to the front and 2.1 to the back.
  for (const at of [[1.2, .35], [-1.2, .35], [0, -1], [0, 2.1]]) new Square(engine).open({'square.u': at[0], 'square.v': at[1]})
})

test('a hand, and a hair that falls, stop at the skin of the very head that the square is cut from', () => {
  for (const size of [{}, {width: 1.08, depth: .92}]) {
    const square = fresh({'square.hairMm': 20, ...size}), {plot} = square.stand, middle = square.lineOf(0)[0], up = plot.n
    for (const deep of [.5, 2, 6]) {
      const x = middle.map((v, c) => v - deep * up[c]), told = square.clearOf(x)
      assert(abs(told - deep) < .15 * deep + .1, `${deep} mm under the skin it says ${told} mm`); assert(abs(far(x, middle)) < .15 * deep + .1, `it comes out ${far(x, middle)} mm beside the pore`)
    }
    assert.equal(square.clearOf(middle.map((v, c) => v + .5 * up[c])), 0, 'over the skin nothing is in the way')
    // A hand with a hair that is led into the head slides over the skin.
    const serial = free(square), got = square.pullHair(aim(square, serial), .02, .02); let most = 0
    for (let i = 1; i <= 40; i++) { square.drag(got.at.map((x, c) => x - i * up[c])); square.integrate(); if (square.grip) most = max(most, square.clearOf(square.grip.at.slice())) }
    assert(square.grip && far(square.grip.target, square.grip.at) > 20, 'the pointer goes on into the head'); assert(most < .2, `the hand is ${most} mm in the skin`)
  }
})

test('the roots belong to the hair they were asked for, also when the case has gone on to another head', () => {
  const square = fresh(), known = () => square.living.scalp.learn(squareId).records.count, first = known()
  // The hair of a head is kept for undo, and its roots are only worked out when something needs them.
  square.set('seed', 4242); square.set('seed', 99); square.undo()
  assert.equal(known(), square.stand.count)
  while (square.prepareNext());
  square.undo(); assert.equal(known(), square.stand.count); assert.equal(square.stand.count, first)
})

test('the other views get the head without the square, and the square keeps its own four settings', () => {
  const head = new Simulation(engine, 'pair').open({seed: 7, ageDays: 20}), square = new Square(engine).open({'square.side': 14}, head)
  assert.equal(square.settings.seed, 7); assert.equal(square.settings.ageDays, 20); assert.equal(square.settings['square.side'], 14)
  square.set('square.hairMm', 40)
  square.grow({ageDays: 60})
  assert(squareKeys.every(key => !(key in square.shared.settings)))
  assert.equal(head.adopt(square.shared), true)
  assert.equal(head.settings.ageDays, 60); assert(squareKeys.every(key => !(key in head.settings)))
  assert.equal(square.adopt(head), false)
  head.set('seed', 9)
  assert.equal(square.adopt(head), true)
  assert.equal(square.settings.seed, 9); assert.equal(square.settings['square.hairMm'], 40)
  square.undo()
  assert.equal(square.settings.seed, 7)
})

test('places by name, and settings that are checked', () => {
  const square = fresh()
  for (const {id, at} of regions) { square.moveTo(id); assert.equal(square.settings['square.u'], at[0]); assert.equal(square.settings['square.v'], at[1]) }
  assert.throws(() => square.moveTo('nose'), /no place/)
  for (const {key, max: high} of squareSettings) assert.throws(() => square.set(key, high + 1), /can be/)
  assert.throws(() => square.crossings(), /no locs/)
  square.loadPreset(square.settings.stage, true)
  for (const {key, value} of squareSettings) assert.equal(square.settings[key], value)
})

test('the list of settings that change these hairs is complete, and holds no other', () => {
  // On an old head and after five years every law of growth has a say.
  const {settings} = new Square(engine), now = {...settings, 'square.side': 10, 'hair.age': 80, ageDays: 1826}
  const look = change => { const {key, white} = standOf({...now, ...change}); return key + white.join('') }
  const usual = look({}), changes = []
  for (const {key, min: low, max: high, step = 1, options, group} of Object.values(setting)) {
    if (group === 'scalp' || group === 'square' || key === 'ageDays' || now[key] === undefined) continue
    const value = now[key], next = typeof value === 'boolean' ? !value : options ? Number(!value) : value + (high - value > value - low ? 1 : -1) * max(step, Math.round((high - low) / 4 / step) * step)
    if (look({[key]: next}) !== usual) changes.push(key)
  }
  assert.deepEqual(changes.sort(), [...squareUses].sort())
})
test('every limit is a full entry', () => {
  for (const entry of limits) for (const key of ['id', 'where', 'what', 'why', 'effect', 'evidence']) assert(entry[key], entry.id + ' ' + key)
  assert.equal(new Set(limits.map(l => l.id)).size, limits.length)
})

test('what the view leaves out is told in plain words, with full entries behind them', () => {
  const told = fresh().leftOut(), ids = limits.map(l => l.id), covered = told.flatMap(t => t.of)
  for (const {id, of, what, effect} of told) {
    assert(of.length && of.every(x => ids.includes(x)), id)
    assert(what.length < 180 && effect.length < 220 && !/\.js\b|this file|entry|solver|serial|undefined/.test(what + effect), id)
  }
  assert.equal(new Set(covered).size, covered.length); assert.equal(new Set(told.map(t => t.id)).size, told.length)
  // The rest can't be seen: less than half a hair or half a millimetre, or how squares are kept and files are read.
  assert.deepEqual(ids.filter(id => !covered.includes(id)), ['square-sides', 'square-edge', 'square-curve', 'square-cover', 'square-stub', 'square-kept', 'square-usual', 'square-file'])
})
test('opening the square a second time answers at once', () => {
  const head = new Simulation(engine, 'pair').open(), square = new Square(engine).open(undefined, head)
  // The quickest of five, because other programs may be running at the same time.
  let quickest = Infinity
  for (let i = 0; i < 5; i++) { const start = performance.now(); square.adopt(head); quickest = min(quickest, performance.now() - start) }
  assert(quickest < 50, `it took ${quickest} ms`)
})
