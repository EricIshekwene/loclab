// Run with: node --no-warnings --test src/viewer/areas.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {piecesFor} from './areas.ts'

const of = (...boxes) => piecesFor(boxes.map(box => ({box})))
const edges = ([u, v, w, h]) => [u - Math.abs(w) / 2, u + Math.abs(w) / 2, v - Math.abs(h) / 2, v + Math.abs(h) / 2]
// Does the piece reach as far as both areas together, and no further?
function fits({box, areas}) {
  const all = areas.map(a => edges(a.box)), [left, right, front, back] = edges(box)
  for (const [k, most] of [[0, Math.min], [1, Math.max], [2, Math.min], [3, Math.max]]) assert.ok(Math.abs([left, right, front, back][k] - most(...all.map(e => e[k]))) < 1e-12)
}

test('two locs side by side stand on one piece', () => {
  const pieces = of([-.1, .2, -.2, .3], [.1, .2, .2, .3])
  assert.equal(pieces.length, 1); fits(pieces[0])
  assert.deepEqual(pieces[0].areas.map(a => a.box), [[-.1, .2, -.2, .3], [.1, .2, .2, .3]])
})

test('half a row apart they still do, with straight sides', () => {
  const pieces = of([-.1, .2, -.2, .3], [.1, .35, .2, .3])
  assert.equal(pieces.length, 1); fits(pieces[0])
  assert.ok(Math.abs(pieces[0].box[3] - .45) < 1e-12)
})

test('areas of other sizes, one behind the other, or with only a corner in common', () => {
  for (const pair of [[[0, 0, .2, .3], [.05, .25, .1, .2]], [[0, 0, .2, .3], [.2, .3, .2, .3]]]) { const pieces = of(...pair); assert.equal(pieces.length, 1); fits(pieces[0]) }
})

test('locs that are no neighbours keep a piece each', () => {
  const pieces = of([-.4, 0, .2, .3], [.4, 0, .2, .3])
  assert.deepEqual(pieces.map(p => p.box), [[-.4, 0, .2, .3], [.4, 0, .2, .3]])
  assert.deepEqual(pieces.map(p => p.areas.length), [1, 1])
})

test('one loc, a square of scalp, or nothing', () => {
  assert.deepEqual(of([.1, .2, .3, .4]).map(p => p.box), [[.1, .2, .3, .4]])
  assert.deepEqual(of(), [])
})
