import assert from 'node:assert/strict'
import test from 'node:test'
import {Homes} from './homes.ts'

test('a loc on screen keeps its worker, however many heads came before', () => {
  const homes = new Homes(() => 3, 40), head = (n, change = {}) => Array.from({length: 10}, (_, i) => `L${i}|${change[i] ?? n}`)
  homes.learn(head(0)); for (const [i, key] of head(0).entries()) assert.equal(homes.find(key), i % 3)
  // One head is changed loc by loc, so nine of its ten names are old ones each time.
  for (let round = 1; round < 200; round++) { const keys = head(0, {[round % 10]: 'changed' + round}); homes.learn(keys); for (const [i, key] of keys.entries()) assert.equal(homes.find(key), i % 3, `round ${round}, ${key}`) }
  // What is long gone is forgotten.
  for (let n = 1; n < 30; n++) homes.learn(head(n))
  assert.equal(homes.find('L1|0'), undefined)
  // More locs than it usually remembers are all kept.
  const many = Array.from({length: 90}, (_, i) => 'M' + i); homes.learn(many); assert.ok(many.every((key, i) => homes.find(key) === i % 3))
})
