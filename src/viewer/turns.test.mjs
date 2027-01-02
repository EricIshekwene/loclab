// Jobs that share the processor with the workers that make the hair.
import assert from 'node:assert/strict'
import test from 'node:test'
import {setTimeout as wait} from 'node:timers/promises'
import {clearSide, inFront, sideBySide, Turns} from './turns.ts'

// A job that somebody else ends after some time.
function job(ms) {
  const begun = [], turns = new Turns(() => { begun.push(performance.now()); void wait(ms).then(() => turns.done(job.last)); return true })
  return {turns, begun}
}

test('many calls make one job, and it waits a moment for more', async () => {
  const {turns, begun} = job(20), from = performance.now()
  job.last = false
  for (let i = 0; i < 5; i++) { turns.ask(false); await wait(20) }
  assert.equal(begun.length, 0); assert.equal(turns.idle, false)
  await wait(400)
  assert.equal(begun.length, 1); assert.ok(begun[0] - from > 300)
  assert.equal(turns.idle, true)
})

test('there is never a second job beside the first, and a long one is followed by a long rest', async () => {
  const {turns, begun} = job(150)
  job.last = false
  turns.ask(true); await wait(80); assert.equal(begun.length, 1)
  for (let i = 0; i < 4; i++) turns.ask(true)
  await wait(20); assert.equal(begun.length, 1)
  // It ended after 150 ms and then rests for 600.
  await wait(500); assert.equal(begun.length, 1); assert.equal(turns.idle, false)
  await wait(500); assert.equal(begun.length, 2); assert.ok(begun[1] - begun[0] > 700)
})

test('the last one does not wait for the rest', async () => {
  const {turns, begun} = job(100)
  job.last = true
  turns.ask(true); await wait(60); turns.ask(false); await wait(200)
  assert.equal(begun.length, 2); assert.ok(begun[1] - begun[0] < 200)
})

test('a job with nothing to do ends at once', async () => {
  let asked = 0
  const turns = new Turns(() => { asked++; return false })
  turns.ask(true); await wait(60)
  assert.equal(asked, 1); assert.equal(turns.idle, true)
})

// Hair in front of a place at the origin: a row of round pieces of 4 mm that hangs down `away` in front of it, towards -y.
const curtain = (away, x = 0, wide = 4) => Array.from({length: 30}, (_, i) => [x, -away, 30 - 2 * i, wide]).flat()
const spot = [[0, 0, 0], [4, 0, 0], [-4, 0, 0], [0, 0, 4], [0, 0, -4]]

test('a root is looked at from where nothing hangs in front of it', () => {
  const usual = {yaw: 0, pitch: 0}, out = [0, -1, 0], room = [-.35, 1.35]
  assert.deepEqual(clearSide(spot, out, [], 80, usual, room), {...usual, seen: 1}, 'without other hair the usual side stays')
  const beside = clearSide(spot, out, curtain(20), 80, usual, room)
  assert.equal(beside.seen, 1, 'one loc in front is looked past')
  assert.ok(Math.hypot(beside.yaw, beside.pitch) > .2 && Math.hypot(beside.yaw, beside.pitch) < 1, `and the nearest side is enough: ${beside.yaw.toFixed(2)} ${beside.pitch.toFixed(2)}`)
  // What hangs behind the eye hides nothing.
  assert.deepEqual(clearSide(spot, out, curtain(90), 80, usual, room), {...usual, seen: 1})
  // Under a bell of hair with one gap it is the gap that counts, however far it is from the usual side.
  const towards = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), -Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)], gap = towards(-.8, .6), bell = []
  for (let pitch = -1.5; pitch < 1.5; pitch += .15) for (let yaw = -Math.PI; yaw < Math.PI; yaw += .15) { const d = towards(yaw, pitch); if (d.reduce((sum, x, k) => sum + x * gap[k], 0) < Math.cos(.5)) bell.push(...d.map(x => 30 * x), 4) }
  const through = clearSide(spot, out, bell, 80, usual, room), d = towards(through.yaw, through.pitch)
  assert.ok(through.seen > .7 && d.reduce((sum, x, k) => sum + x * gap[k], 0) > Math.cos(.35), `seen ${through.seen} from ${through.yaw.toFixed(2)} ${through.pitch.toFixed(2)}`)
})

test('what still hangs in front of it is known piece by piece', () => {
  const over = [...curtain(20), ...curtain(20, 30), ...curtain(90)], eye = [0, -80, 0], pieces = inFront(spot, over, eye)
  assert.ok(pieces.length > 2 && pieces.every(i => i < 30), 'only the loc between the place and the eye')
  // At 20 of 80 mm the sight is three quarters as wide as the place.
  const heights = pieces.map(i => over[4 * i + 2])
  assert.ok(Math.max(...heights) >= 6 && Math.max(...heights) <= 8 && Math.min(...heights) <= -6 && Math.min(...heights) >= -8, `from ${Math.max(...heights)} to ${Math.min(...heights)}`)
  assert.ok(inFront(spot, over, eye, 3).length > pieces.length, 'with some room around it there are more')
  assert.deepEqual(inFront(spot, [], eye), [])
})

// A loc that hangs straight down from `x`, `y`, 120 mm long, as points one after the other.
const hanging = (x, y, top = 100) => Float32Array.from({length: 75}, (_, i) => [x, y, top - 5 * Math.floor(i / 3)][i % 3])

test('two locs are looked at from where one sees both of them', () => {
  const wide = 8, near = (got, want) => assert.ok(Math.abs(got - want) < 1e-9, `${got} instead of ${want}`)
  // Beside each other as one looks at the face: the usual side stays, whichever it is.
  for (const usual of [0, .6, -.6]) near(sideBySide(hanging(-12, -60), hanging(12, -60), wide, usual, .34), usual)
  // One behind the other: the nearest side that shows them both.
  const turned = sideBySide(hanging(0, -75), hanging(0, -55), wide, 0, .34)
  near(Math.abs(turned), .8)
  // The one in front is never hidden, so the mean of both would call half a loc enough.
  const half = sideBySide(hanging(0, -75), hanging(4, -55), wide, 0, .34)
  assert.ok(Math.abs(half) >= .4, `a loc that is half hidden: ${half}`)
  // Seen from behind, the other one is the one in front.
  near(Math.abs(sideBySide(hanging(0, 75), hanging(0, 55), wide, Math.PI, .34) - Math.PI), .8)
})
