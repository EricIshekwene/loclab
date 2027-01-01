// The foot that the bust stands on. Run: node --test lab/head/foot.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import data from '../data.js'
import {floorAt, footOf, joined, nearest} from './foot.js'

// The head as the page draws it, see lab/assets.mjs.
const bytes = i => { const b = Buffer.from(data.raw[i], 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }, floats = i => new Float32Array(bytes(i))
const upright = a => a.map((_, i) => i % 3 === 0 ? a[i] : i % 3 === 1 ? -a[i + 1] : a[i - 1])
const head = {place: upright(floats(0)).map(x => 155 * x), normal: upright(floats(1)), at: floats(2), index: Uint16Array.from(new Uint32Array(bytes(3)))}
const foot = footOf(head, floorAt), bust = joined(head, foot), points = bust.place.length / 3, old = head.place.length / 3
const P = i => [...bust.place.subarray(3 * i, 3 * i + 3)], N = i => [...bust.normal.subarray(3 * i, 3 * i + 3)], triangles = Array.from({length: bust.index.length / 3}, (_, t) => [...bust.index.subarray(3 * t, 3 * t + 3)])
const minus = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a.reduce((sum, x, k) => sum + x * b[k], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const facing = t => { const [a, b, c] = t.map(P); return cross(minus(b, a), minus(c, a)) }, added = triangles.slice(triangles.length - foot.index.length / 3)

test('the bust is closed, and nothing in it is turned around', () => {
  for (const list of [foot.place, foot.normal, foot.at]) assert.ok(list.every(Number.isFinite))
  assert.ok(points < 65536 && bust.index.every(i => i < points))
  // Every edge, by its place, is there once in each direction.
  const name = i => P(i).map(x => x.toFixed(2)).join(), edges = new Map()
  for (const t of triangles) for (let k = 0; k < 3; k++) {
    const a = name(t[k]), b = name(t[(k + 1) % 3])
    if (a !== b) { const e = a < b ? a + ' ' + b : b + ' ' + a; edges.set(e, (edges.get(e) ?? 0) + (a < b ? 1 : -1)) }
  }
  assert.equal([...edges.values()].filter(Boolean).length, 0)
  for (const t of added) { const way = facing(t); if (Math.hypot(...way) > 1e-3) assert.ok(dot(way, t.map(N).reduce((a, b) => a.map((x, k) => x + b[k]))) > 0) }
  for (let i = old; i < points; i++) assert.ok(Math.abs(Math.hypot(...N(i)) - 1) < 1e-5)
})

test('it stands flat on the floor, also at the back', () => {
  const used = [...new Set(bust.index)].map(P), low = used.filter(p => p[2] < floorAt + .01)
  assert.ok(used.every(p => p[2] > floorAt - .01))
  // Where it stands it is as wide as the neck and reaches as far back.
  const side = k => [Math.min(...low.map(p => p[k])), Math.max(...low.map(p => p[k]))]
  const [left, right] = side(0), [front, back] = side(1)
  assert.ok(left < -70 && right > 70 && Math.abs(left + right) < 10, `${left} to ${right}`)
  assert.ok(front < -5 && front > -25 && back > 100 && back < 125, `${front} to ${back}`)
  // From behind and from the sides one sees skin down to the floor: nothing that looks down above it. At the throat the neck itself leans forward.
  for (const t of added) {
    const way = facing(t), size = Math.hypot(...way), [high, front] = [Math.max(...t.map(i => P(i)[2])), Math.min(...t.map(i => P(i)[1]))]
    if (high > floorAt + 3 && size > .2) assert.ok(way[2] / size > (front < 0 ? -.75 : -.2), `${P(t[0]).map(x => x.toFixed(1))} looks down`)
  }
})

test('nobody sees where it begins', () => {
  // The skin goes on in the same direction: points of the head and of the foot at the same place have the same normal.
  const at = new Map(), name = p => p.map(x => x.toFixed(2)).join()
  for (const t of triangles.slice(0, triangles.length - added.length)) for (const i of t) at.set(name(P(i)), N(i))
  const edge = new Set(foot.edge.map(name))
  assert.ok(foot.edge.length > 150)
  for (const t of added) for (const i of t) { const n = at.get(name(P(i))); if (n && !edge.has(name(P(i)))) assert.ok(dot(n, N(i)) > .999) }
  // And it bends gently: from one row to the next less than 25 degrees, except where it meets the floor.
  let most = 0
  for (const t of added) if (Math.min(...t.map(i => P(i)[2])) > floorAt + 6) for (let k = 0; k < 3; k++) most = Math.max(most, Math.acos(Math.min(1, dot(N(t[k]), N(t[(k + 1) % 3])))) * 180 / Math.PI)
  assert.ok(most < 25, `${most} degrees`)
  // No triangle reaches over a seam of the texture.
  for (const t of added) for (let k = 0; k < 3; k++) { const a = 2 * t[k], b = 2 * t[(k + 1) % 3]; assert.ok(2048 * Math.hypot(bust.at[a] - bust.at[b], bust.at[a + 1] - bust.at[b + 1]) < 60) }
})

test('the head above it is the same as before', () => {
  const gone = new Set(foot.gone), kept = []
  for (let t = 0; t < head.index.length / 3; t++) if (!gone.has(t)) kept.push(...head.index.subarray(3 * t, 3 * t + 3))
  assert.deepEqual([...bust.index.subarray(0, kept.length)], kept)
  assert.deepEqual(bust.place.slice(0, head.place.length), head.place)
  // Only the last centimetres of the neck went, nothing near the face or the hair.
  for (const t of gone) for (let k = 0; k < 3; k++) assert.ok(head.place[3 * head.index[3 * t + k] + 2] < -60)
})

test('the nearest place on a triangle', () => {
  const [a, b, c] = [[0, 0, 0], [4, 0, 0], [0, 3, 0]], at = p => { const w = nearest(p, a, b, c); assert.ok(Math.abs(w[0] + w[1] + w[2] - 1) < 1e-12); return [0, 1, 2].map(k => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]) }
  for (const [p, want] of [[[1, 1, 5], [1, 1, 0]], [[-1, -1, 0], [0, 0, 0]], [[9, -1, 2], [4, 0, 0]], [[-2, 9, 0], [0, 3, 0]], [[2, -3, 1], [2, 0, 0]], [[-3, 1, 0], [0, 1, 0]]]) at(p).forEach((x, k) => assert.ok(Math.abs(x - want[k]) < 1e-12))
  const q = at([4, 3, 0]); assert.ok(Math.abs(q[0] / 4 + q[1] / 3 - 1) < 1e-12 && Math.abs(dot(minus([4, 3, 0], q), [-4, 3, 0])) < 1e-9)
})
