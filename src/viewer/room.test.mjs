// Where the label of a loc stands: beside the head, never on the face, and it does not jump.
import test from 'node:test'
import assert from 'node:assert/strict'
import {meets, nearestSeen, Room, standAt} from './room.ts'

const free = {left: 96, right: 1344, top: 72, bottom: 780}
// A head in the middle of 1440 x 900: hair on both sides and above, the face in it, the neck below.
function head() {
  const room = new Room(1440, 900)
  for (let x = 560; x <= 880; x += 20) for (let y = 160; y <= 520; y += 20) room.mark(x, y, 12, 1)
  for (let x = 640; x <= 800; x += 20) for (let y = 300; y <= 520; y += 20) room.mark(x, y, 12, 3)
  for (let x = 640; x <= 800; x += 20) for (let y = 530; y <= 700; y += 20) room.mark(x, y, 12, .35)
  return room
}
const label = {w: 330, h: 50, free}

test('a label stands beside the head, on the nearer side', () => {
  const room = head()
  for (const [spot, right] of [[{x: 860, y: 330}, true], [{x: 590, y: 400}, false]]) {
    const b = standAt(room, {...label, spot})
    assert.ok(room.under(b) < .05, JSON.stringify(b)); assert.equal(b.x > spot.x, right)
    assert.ok(Math.abs(b.y + 25 - spot.y) < 30, 'at the height of its spot')
  }
})
test('a label of a loc over the forehead does not lie on the face', () => {
  const room = head(), b = standAt(room, {...label, spot: {x: 720, y: 240}})
  assert.ok(room.under(b) < .2, String(room.under(b))); assert.ok(!meets(b, {x: 640, y: 300, w: 160, h: 220}))
})
test('it stays where it is until another place is clearly better', () => {
  const room = head(), now = standAt(room, {...label, spot: {x: 860, y: 330}})
  assert.deepEqual(standAt(room, {...label, spot: {x: 850, y: 380}, now}), now)
  // The loc hangs on the other side after the model was turned.
  const there = standAt(room, {...label, spot: {x: 575, y: 380}, now})
  assert.ok(there.x + there.w < 575, JSON.stringify(there))
})
test('another size keeps the edge that looks to the spot', () => {
  const room = head(), spot = {x: 590, y: 400}, now = standAt(room, {...label, spot}), small = standAt(room, {...label, w: 120, spot, now})
  assert.equal(small.x + small.w, now.x + now.w); assert.equal(small.y, now.y)
})
test('it does not come to lie under the pointer, but a pointer may come to it', () => {
  const room = head(), spot = {x: 860, y: 330}, usual = standAt(room, {...label, spot}), hand = {x: usual.x + 60, y: usual.y + 25}
  const other = standAt(room, {...label, spot, hand})
  assert.ok(!meets(other, {...hand, w: 0, h: 0}, 6)); assert.ok(room.under(other) < .05)
  assert.deepEqual(standAt(room, {...label, spot, hand, now: usual}), usual)
})
test('it never covers another control, and stays in the free part', () => {
  const room = head(), axis = {x: 1300, y: 0, w: 140, h: 140}, b = standAt(room, {...label, spot: {x: 1290, y: 90}, blocks: [axis]})
  assert.ok(!meets(b, axis)); assert.ok(b.x >= free.left && b.x + b.w <= free.right && b.y >= free.top && b.y + b.h <= free.bottom)
  // A part that is smaller than the label: it begins at its edge.
  const tight = standAt(room, {...label, spot: {x: 700, y: 300}, free: {left: 600, right: 800, top: 200, bottom: 230}})
  assert.deepEqual([tight.x, tight.y], [600, 200])
})
test('a label points to the nearest part of its loc that is in sight', () => {
  const line = Array.from({length: 11}, (_, i) => [10 * i, 0, 0]).flat()
  // All of it is seen: exactly the wanted place, also between two joints.
  assert.deepEqual(nearestSeen(line, 3.5, () => true), [35, 0, 0])
  // Close to the root only its first 22 mm stand in the picture, close to the tip the last ones.
  assert.deepEqual(nearestSeen(line, 7.2, p => p[0] <= 22), [20, 0, 0]); assert.deepEqual(nearestSeen(line, 7.2, p => p[0] >= 85), [90, 0, 0])
  // The wanted place may stand where a card covers it, the others have to lie free.
  const asked = []
  nearestSeen(line, 4, (p, wanted) => { asked.push(wanted); return p[0] === 60 }); assert.deepEqual(asked.filter(Boolean).length, 1); assert.equal(asked[0], true)
  // Nothing in sight: the wanted place, and who draws the label hides it.
  assert.deepEqual(nearestSeen(line, 4, () => false), [40, 0, 0])
})
