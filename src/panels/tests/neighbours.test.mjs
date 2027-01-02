import assert from 'node:assert/strict'
import test from 'node:test'
import {inGroups} from './neighbours.ts'

test('the two pressed locs stand first, then their neighbours, then all others', () => {
  const regions = ['L01.05 + L01.06', 'L01.06 + R01.06', 'L02.01 + L02.02', 'L01.07 + R01.06', 'L03.04 + L03.05'].map((id, n) => ({id, n})), groups = inGroups(regions, ['R01.06', 'L01.06'])
  assert.deepEqual(groups.map(g => [g.title, g.of.map(r => r.id)]), [
    ['The two pressed locs', ['L01.06 + R01.06']], ['One of them with a neighbour', ['L01.05 + L01.06', 'L01.07 + R01.06']], ['Other neighbours', ['L02.01 + L02.02', 'L03.04 + L03.05']]])
  assert.equal(groups.flatMap(g => g.of).length, regions.length)
  assert.deepEqual(inGroups(regions.slice(1, 2), ['L01.06', 'R01.06']).map(g => g.title), ['The two pressed locs'])
})
