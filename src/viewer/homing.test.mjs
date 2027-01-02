// Hair on its way home when physics goes off.
import test from 'node:test'
import assert from 'node:assert/strict'
import {between} from './homing.ts'

const middle = [0, 8, 53], line = (...p) => new Float32Array(p.flat()), far = (p, i = 0) => Math.hypot(...middle.map((m, k) => p[3 * i + k] - m))
test('the way home begins and ends where the hair is and has to be', () => {
  const from = line([60, 20, 100], [95, 10, 80]), to = line([60, 20, 100], [70, 30, 20])
  for (const [share, p] of [[0, from], [1, to]]) between(from, to, share, middle).forEach((v, i) => assert.ok(Math.abs(v - p[i]) < 1e-4))
})
test('hair from the other side comes around the head', () => {
  // Nearly opposite, exactly opposite, and both in front.
  for (const [a, b] of [[[100, 20, 60], [-100, 10, 70]], [[0, 108, 53], [0, -92, 53]], [[30, -95, 60], [-30, -95, 60]]])
    for (let k = 1; k < 20; k++) {
      const at = between(line(a), line(b), k / 20, middle)
      assert.ok(far(at) > .99 * Math.min(far(a), far(b)), `${far(at).toFixed(1)} mm from the middle after ${5 * k} %`)
    }
})
test('what lies still stays', () => {
  const at = line([10, 90, 60], [12, 96, 30]); between(at, at, .37, middle).forEach((v, i) => assert.ok(Math.abs(v - at[i]) < 1e-4))
})
