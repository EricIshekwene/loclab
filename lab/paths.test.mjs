// The way of every hair of the older kind of locs, as numbers. They were equal
// to the version before the new interface, to a ten-thousandth of a mm, in 39
// groups of cases. Since then two things were changed on purpose: the weight of
// locs (230 instead of 130 kg/m³) and how thin a loc starts at its root. A new
// case also starts from other numbers now (`then`), because both kinds of locs
// share one growth rate and one hair count; with the old ones nothing moved.
//
// A change of the viewer or of the interface must not move a single hair. After
// a change of the hair itself, say why in the commit and write the numbers anew:
//
//   node --no-warnings lab/paths.test.mjs --write
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import test from 'node:test'
import {makeInventory, makePairInventory} from './design.js'
import {loadEngine} from './engine.js'
import {makeHair} from './hair-geometry.js'
import {base, crownPair, stock} from './settings.js'

const file = new URL('../e2e/fixtures/hair-paths.json', import.meta.url), engine = await loadEngine()
const cases = [
  ['head', 'full head, day 0', {}],
  ['pair', 'two locs of the first stage, day 0', stock(0, true)],
  ['pair', 'two long locs of the last stage, day 30', {...stock(4, true), ageDays: 30}],
  ['pair', 'two locs without the newer rules', {arealRoots: false, coherentRoots: false, cycling: false, naturalLocking: false, fieldGrowth: false, organicShaft: false, ageDays: 0}],
]
const then = {rate: .339, fibreDensity: 194}
const digest = array => {
  // Coordinates to a ten-thousandth of a mm, so that the last digit of a sine in another engine does not matter.
  const whole = array instanceof Float32Array || array instanceof Float64Array ? Int32Array.from(array, x => Math.round(x * 1e4)) : array
  return createHash('sha256').update(new Uint8Array(whole.buffer, whole.byteOffset, whole.byteLength)).digest('hex').slice(0, 24)
}
function pathsOf(where, change) {
  const pair = where === 'pair', s = {...base, patch: pair, ...change, ...then}, all = pair ? makePairInventory(engine, s, {}, crownPair) : makeInventory(engine, s, {}), rows = pair ? all : [all[3], all[60], all[111]]
  if (pair) for (const h of all) { h.patch = true; h.patchBoxes = all.map(t => t.box) }
  return Object.fromEntries(rows.map(h => [h.id, makeHair(h, s, 'hair', true, 0).map(g => Object.fromEntries([...Object.entries(g.attributes), ...(g.index ? [['index', g.index]] : [])].map(([name, a]) => [name, a.count + ':' + digest(a.array)])))]))
}

if (process.argv.includes('--write')) writeFileSync(file, JSON.stringify(Object.fromEntries(cases.map(([where, name, change]) => [name, pathsOf(where, change)])), null, 1) + '\n')
else {
  const known = JSON.parse(readFileSync(file, 'utf8'))
  for (const [where, name, change] of cases) test(`every hair lies where it did: ${name}`, () => assert.deepEqual(pathsOf(where, change), known[name]))
}
