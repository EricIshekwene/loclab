// Jobs that share the processor with the workers that make the hair.
import assert from 'node:assert/strict'
import test from 'node:test'
import {setTimeout as wait} from 'node:timers/promises'
import {Turns} from './turns.ts'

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
