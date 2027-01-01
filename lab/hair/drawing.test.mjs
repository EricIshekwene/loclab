// The drawing of a grown loc: what it tells the view about its size, and the closed body that fills its inside.
import assert from 'node:assert/strict'
import test, {before} from 'node:test'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {footprint} from '../follicles.js'
import {insideAll} from './inside.js'
import {drawGrown, endsAt} from './drawing.js'
import {endsOfHairs, faceAt} from '../scalp/cut-face.js'
import {endsOn} from '../../src/viewer/ends.ts'

let block, engine
before(async () => { block = await insideAll(); engine = await loadEngine() })
const noCare = {'hair.retwistEvery': 0, 'hair.separateBy': 0}
function loc(settings, level) {
  const sim = new Simulation(engine, 'pair')
  sim.open({'hair.on': true, ...settings})
  const h = sim.strands.find(x => x.id === 'L01.06'), drawing = drawGrown(h, sim.settings, level, {block, count: footprint(h, sim.settings).hairs, shade: () => null})
  return {h, drawing}
}
// Radius of the closed body at every ring, with its height over the skin.
function rings({core: {place}, body: {wide}}, h) {
  const list = []
  for (let k = 0; k < place.length; k += 4) { const z = place[k + 3] / (wide.length - 1) * h.L; if (!list.length || Math.abs(list.at(-1).z - z) > 1e-4) list.push({z, points: []}); list.at(-1).points.push([place[k], place[k + 1], place[k + 2]]) }
  return list.map(({z, points}) => { const m = [0, 1, 2].map(c => points.reduce((a, p) => a + p[c], 0) / points.length); return {z, r: Math.max(...points.map(p => Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2])))} })
}
// Every drawn point, in mm of the head, with the joint that it belongs to.
function* pointsOf({strands: {place, points}}) { for (let i = 0; i < points; i++) yield [place[4 * i], place[4 * i + 1], place[4 * i + 2], place[4 * i + 3]] }

for (const [name, settings] of [['with the usual care', {ageDays: 200}], ['in a mat', {ageDays: 365, ...noCare}]])
  test(`the view knows how far the hair of a loc reaches, ${name}`, () => {
    const {h, drawing} = loc(settings, 'full'), {spread} = drawing.body, joints = h.radii.length - 1, {line} = h
    assert.equal(spread.length, 6 * (joints + 1))
    let inside = 0, all = 0
    for (const [x, y, z, at] of pointsOf(drawing)) {
      const j = Math.min(joints, Math.round(at)), q = 6 * j, off = [x - line[j][0], y - line[j][1], z - line[j][2]]
      all++; if (off.every((v, c) => Math.abs(v - spread[q + c]) <= spread[q + 3 + c] + .05)) inside++
    }
    assert.ok(all > 50_000); assert.ok(inside / all > .9, `${(100 * inside / all).toFixed(1)}% of the points lie inside`)
  })

test('a mat is much wider than its loc, and the view hears of it', () => {
  // Half width of what is drawn, compared with the radius that the loc has for the physics: everywhere in the lower half of the mat.
  const {h, drawing: {body}} = loc({ageDays: 365, ...noCare}, 'far'), step = h.L / (h.radii.length - 1)
  for (let j = 1; j * step < body.mat / 2; j++) { const across = Math.max(body.spread[6 * j + 3], body.spread[6 * j + 4]); assert.ok(across > 1.7 * h.radii[j], `${across} mm beside a loc of ${h.radii[j]} mm, ${j * step} mm over the skin`) }
})

test('where a loc comes out of a mat, its closed body begins only where no light gets in', () => {
  const {h, drawing} = loc({ageDays: 365, ...noCare}, 'mid'), {mat, closed, dark, ahead, wide} = drawing.body, step = h.L / (wide.length - 1)
  assert.ok(mat > 20 && mat < h.L - 15, `the mat ends ${mat} mm over the skin`)
  // From the end of the mat to there, the light falls to about a twentieth.
  let lost = 0
  for (let z = mat; z < closed; z += .1) { const q = z / step, a = Math.floor(q); lost += .1 * (dark[a] + (q - a) * (dark[a + 1] - dark[a])) }
  assert.ok(lost > 1.8 && lost < 8, `e^-${lost.toFixed(1)}`)
  const list = rings(drawing, h)
  for (const {z, r} of list) if (z < closed) assert.ok(r < .3, `${r} mm at ${z} mm`)
  for (let i = 1; i < list.length; i++) assert.ok(list[i].r - list[i - 1].r < .5 * (list[i].z - list[i - 1].z) + .05, `a step at ${list[i].z} mm`)
  assert.ok(Math.max(...list.map(x => x.r)) > 1.5, 'further out the loc is filled')
  // For the light it counts how far the end of the mat is, and behind it how far the tip.
  ahead.forEach((mm, j) => assert.ok(Math.abs(mm - ((j * step < mat ? mat : h.L) - j * step)) < .01))
})

test('without a mat the loc is filled from its root on', () => {
  const {h, drawing} = loc({ageDays: 365}, 'mid'), list = rings(drawing, h)
  assert.equal(drawing.body.mat, 0); assert.equal(drawing.body.closed, 0)
  // Half to two thirds of the loc itself, its ridges on top of that. A root that was just twisted is narrower than the locked part.
  const {wide} = drawing.body, step = h.L / (wide.length - 1)
  for (const {z, r} of list) if (z > 8 && z < h.L - 15) { const half = wide[Math.round(z / step)]; assert.ok(r > .4 * half && r < .9 * half, `${r.toFixed(2)} mm inside of ${half.toFixed(2)} mm, ${z.toFixed(1)} mm over the skin`) }
  assert.ok(Math.max(...list.map(x => x.r)) > 1.5)
})

test('a cut shows every hair that runs through it, also those that are too deep to be drawn', () => {
  const settings = {'hair.on': true, ageDays: 200}, sim = new Simulation(engine, 'pair')
  sim.open(settings)
  const h = sim.strands.find(x => x.id === 'L01.06'), count = footprint(h, sim.settings).hairs, joints = h.radii.length - 1, heights = [14, 40]
  const full = drawGrown(h, sim.settings, 'full', {block, count, shade: () => null}), near = drawGrown(h, sim.settings, 'near', {block, count, shade: () => null}), lists = endsAt(h, sim.settings, heights, {block, count})
  heights.forEach((z, i) => {
    const face = faceAt(near.core.place, z / h.L * joints), ends = endsOn(lists[i], face)
    // Full detail draws all hairs, so its hairs have to end in the same places.
    const drawn = endsOfHairs(full.strands, z / h.L * joints, face)
    assert.equal(ends.length, drawn.length)
    for (const d of drawn) assert.ok(Math.min(...ends.map(e => Math.hypot(e.x - d.x, e.y - d.y))) < .01, 'a hair of the full drawing ends beside all of them')
    assert.ok(endsOfHairs(near.strands, z / h.L * joints, face).length < .8 * ends.length, 'from further away the inside is not drawn')
    // An end is never smaller than the hair is across, and up to four times as long where the hair leans.
    ends.forEach(({a, b, tone}, k) => {
      const A = lists[i][12 * k + 6] / 2, B = lists[i][12 * k + 7] / 2
      assert.ok(b > B - 1e-6 && b <= a && a < 4 * A + 1e-6 && a * b < 4 * A * B + 1e-9, `${a} x ${b} for a hair of ${A} x ${B}`); assert.ok(tone.every(t => t > 0 && t <= 255))
    })
    // As much of the cut is hair as of the loc around it (Delesse 1848). Long slanting cuts through single hairs are shortened, so it is a little less.
    const j = z / h.L * joints, a = Math.floor(j), at = list => list[a] + (j - a) * (list[a + 1] - list[a]), share = ends.reduce((sum, {a, b}) => sum + Math.PI * a * b, 0) / (Math.PI * at(near.body.wide) ** 2)
    assert.ok(share > .6 * at(h.inside.packing) && share < 1.05 * at(h.inside.packing), `hair covers ${share.toFixed(3)} of the cut, and the loc is ${at(h.inside.packing).toFixed(3)} hair`)
  })
})
