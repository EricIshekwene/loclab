// How fine each loc of real hairs is drawn when there is not room for all of them.
import assert from 'node:assert/strict'
import test from 'node:test'
import {finer, grownBytes, grownFrom, keep, shareOut} from './share.ts'

const metres = () => 40, room = (near, mid = 0, full = 0) => 40 * (near * grownBytes.near + mid * grownBytes.mid + full * grownBytes.full)
// A head close up: the nearest locs at 5 pixels per mm, the last ones still at 2.
const head = (count = 134) => Array.from({length: count}, (_, i) => ({id: i, density: 5 - 3 * i / count, inView: true, wish: 'far'}))
const levels = (locs, budget) => { const out = shareOut(locs, budget, metres); return locs.map(l => out.get(l) ?? 'far') }

test('where all of them fit, each has the drawing that its distance asks for', () => {
  const locs = head(), got = levels(locs, Infinity)
  locs.forEach((l, i) => assert.equal(got[i], finer.find(level => l.density >= grownFrom[level]) ?? 'far'))
})
// Once the sum was too large, every loc fell back to the lightest drawing, and a close-up of a dense head had no hairs.
test('where they do not fit, the nearest keep their hairs', () => {
  for (const many of [1, 20, 56, 133]) {
    const got = levels(head(), room(many)), fine = got.filter(l => l !== 'far').length
    assert.equal(fine, many); assert.deepEqual(got.map(l => l !== 'far'), got.map((_, i) => i < many), 'the nearest first')
  }
})
test('all get their hairs before the nearest get more than they need', () => {
  const got = levels(head(), room(134) + 40 * 10 * (grownBytes.mid - grownBytes.near))
  assert.equal(got.filter(l => l === 'far').length, 0); assert.deepEqual(got.map(l => l === 'mid'), got.map((_, i) => i < 10))
})
test('what they take stays within the room, whatever the picture', () => {
  for (let seed = 1; seed < 200; seed++) {
    let x = seed; const random = () => (x = x * 48271 % 2147483647) / 2147483647
    const locs = Array.from({length: 1 + Math.floor(300 * random())}, () => ({density: 20 * random() ** 2, inView: random() < .8, wish: ['far', ...finer][Math.floor(4 * random())]})), budget = 4e8 * random(), long = new Map(locs.map(l => [l, 5 + 200 * random()]))
    const out = shareOut(locs, budget, l => long.get(l)), taken = locs.reduce((sum, l) => sum + (l.inView && out.has(l) ? grownBytes[out.get(l)] * long.get(l) : 0), 0)
    assert.ok(taken <= budget * keep + 1, `${taken} of ${budget}`)
    for (const [l, level] of out) assert.ok(l.density >= grownFrom[level] / keep, 'never finer than it can be seen')
  }
})
test('a small movement changes nothing', () => {
  const locs = head(), first = shareOut(locs, room(60), metres)
  const later = locs.map((l, i) => ({...l, wish: first.get(l) ?? 'far', density: l.density * (1 + .03 * Math.sin(i))})), again = shareOut(later, room(60), metres)
  later.forEach((l, i) => { if (first.has(locs[i])) assert.ok(again.has(l), `loc ${i} keeps its hairs`) })
})
test('a loc that leaves the picture keeps what it has, and takes no room from the others', () => {
  const [a, ...others] = head(), out = shareOut([{...a, inView: false, wish: 'mid'}, {...a, inView: false}, ...others], room(5), metres)
  assert.deepEqual([...out].slice(0).filter(([l]) => !l.inView).map(([, level]) => level), ['mid']); assert.equal([...out].filter(([l]) => l.inView).length, 5)
})
