// From hairs as the simulator has them to what the graphics card gets: nothing
// may move by more than its level of detail allows, and no hair may be lost.
import assert from 'node:assert/strict'
import test from 'node:test'
import {flat, furthest, Hairs, loose, packHairs, root, tip} from './strands.js'

const {PI, cos, sin, hypot, abs, sqrt, max} = Math, joints = 50
// Curls with turns of 2 to 9 mm, each in another place and direction.
function curls(count, points = 200) {
  const hairs = new Hairs(), middles = []
  for (let h = 0; h < count; h++) {
    const radius = .3 + 1.1 * (h * .618 % 1), rise = .3 + .5 * (h * .414 % 1), [x0, y0, z0] = [7 * cos(h), 7 * sin(1.7 * h), .4 * h], step = .05
    hairs.begin(h % 3 ? root : loose, h % 4 && h % 3 ? 0 : h % 3 ? 1 : 0, h)
    for (let i = 0; i < points; i++) {
      const s = i * step * sqrt(1 - rise * rise) / radius + h
      hairs.add(x0 + radius * cos(s), y0 + radius * sin(s), z0 + i * step * rise, joints * i / (points - 1), .08, 30, 24, 20); middles.push([x0, y0, z0 + i * step * rise])
    }
    hairs.end()
  }
  return {hairs, middles}
}
const {hairs, middles} = curls(40)
// The points of every hair in a packed drawing, by what its bits say.
function* drawn({pack, place, low, size, index, exact, points}) {
  const shorts = new Int16Array(pack.buffer, pack.byteOffset), bytes = new Int8Array(pack.buffer, pack.byteOffset), colour = new Uint8Array(pack.buffer, pack.byteOffset), stop = points + 1 > 65535 || index.BYTES_PER_ELEMENT === 4 ? 0xffffffff : 0xffff
  let hair = []
  for (const v of index) {
    if (v === stop) { yield hair; hair = []; continue }
    const at = exact ? [0, 1, 2].map(c => place[4 * v + c]) : [0, 1, 2].map(c => low[c] + size[c] * (shorts[8 * v + c] + 32767) / 65534), t = exact ? 8 * v : 16 * v + 8
    hair.push({at, joint: exact ? place[4 * v + 3] : joints * (shorts[8 * v + 3] + 32767) / 65534, way: [bytes[t], bytes[t + 1]], turn: bytes[t + 2], bits: colour[t + 7]})
  }
}
// What a point of the drawing was before, found by its place on the hair.
const near = (p, list) => list.reduce((best, q) => { const d = hypot(...p.map((v, c) => v - q[c])); return d < best.d ? {d, q} : best }, {d: Infinity})

test('lighter levels leave out points, and the line stays as close to the hair as they promise', () => {
  const all = furthest(hairs, 0)
  let before = all.points
  for (const slack of [.02, .08, .1]) {
    const {worst, points} = furthest(hairs, slack)
    assert.ok(worst <= slack + 1e-6, `${worst} mm with an allowance of ${slack}`)
    assert.ok(points < before, `${points} points with an allowance of ${slack} mm`)
    before = points
  }
})

test('full detail holds every point of every hair as it was', () => {
  const packed = packHairs(hairs, joints, {exact: true, batches: 2}), list = [...drawn(packed)]
  assert.equal(packed.points, hairs.points); assert.equal(list.length, hairs.count)
  const from = Array.from({length: hairs.count}, (_, h) => hairs.from[h]), starts = new Map(from.map(i => [Array.from(hairs.point.subarray(4 * i, 4 * i + 3)).join(), i]))
  for (const hair of list) {
    const first = starts.get(hair[0].at.join())
    assert.notEqual(first, undefined, 'a hair that was not there')
    hair.forEach(({at}, i) => assert.deepEqual(at, Array.from(hairs.point.subarray(4 * (first + i), 4 * (first + i) + 3))))
    starts.delete(hair[0].at.join())
  }
  assert.equal(starts.size, 0)
})

test('packed into 16 bits a point moves by less than a thousandth of a mm, and every hair keeps its name', () => {
  const packed = packHairs(hairs, joints, {slack: .02, batches: 2}), list = [...drawn(packed)], {slots, parts} = packed
  assert.equal(list.length, hairs.count)
  const points = Array.from({length: hairs.points}, (_, i) => Array.from(hairs.point.subarray(4 * i, 4 * i + 3)))
  for (const {at} of list.slice(0, 12).flat()) assert.ok(near(at, points).d < 1e-3)
  // Two numbers for every root hair, three for every other piece. Together they are all hairs.
  const named = []
  for (let k = 0; k < slots.length; k += 2) if (slots[k + 1]) named.push([k / 2, slots[k], slots[k + 1]])
  for (let k = 0; k < parts.length; k += 3) named.push([parts[k] >> 2, parts[k + 1], parts[k + 2]])
  assert.deepEqual(named.map(n => n[0]).sort((a, b) => a - b), Array.from({length: hairs.count}, (_, h) => h))
  assert.equal(named.reduce((sum, n) => sum + n[2], 0), packed.points)
})

// The same two directions across a hair that the shader finds (Duff and others, 2017).
const across = ([x, y, z]) => { const s = z >= 0 ? 1 : -1, a = -1 / (s + z), b = x * y * a; return [[1 + s * x * x * a, s * b, -s * x], [b, s + y * y * a, -y]] }
const unfold = ([u, v]) => { u /= 127; v /= 127; let z = 1 - abs(u) - abs(v); if (z < 0) { const k = -z; u += u >= 0 ? -k : k; v += v >= 0 ? -k : k } const l = hypot(u, v, z); return [u / l, v / l, z / l] }

test('the flat side of a hair looks to the middle of its curl', () => {
  const list = [...drawn(packHairs(hairs, joints, {flattened: true}))], points = Array.from({length: hairs.points}, (_, i) => Array.from(hairs.point.subarray(4 * i, 4 * i + 3)))
  let most = 0, count = 0
  for (const hair of list.slice(0, 6)) for (const {at, way, turn, bits} of hair.slice(3, -3)) {
    assert.ok(bits & flat && !(bits & tip))
    const t = unfold(way), [a, b] = across(t), angle = (turn + 128) / 255 * PI, facing = a.map((v, c) => v * cos(angle) + b[c] * sin(angle)), {q} = near(at, points), m = middles[points.indexOf(q)]
    // The direction to the middle, without the part that runs along the hair.
    const to = m.map((v, c) => v - at[c]), along = to.reduce((s, v, c) => s + v * t[c], 0), side = to.map((v, c) => v - along * t[c]), l = hypot(...side)
    most = max(most, 1 - abs(side.reduce((s, v, c) => s + v * facing[c], 0) / l)); count++
  }
  assert.ok(count > 300)
  assert.ok(most < .01, `off by ${(Math.acos(1 - most) * 180 / PI).toFixed(1)} degrees at most`)
})
