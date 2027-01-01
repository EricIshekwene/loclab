// Browsers keep finished hair, so that a head opens faster the second time. It
// lies there under the number `generatorVersion` (lab/section-key.js). When hair
// is made in another way and the number stays, people go on seeing the old hair.
// This test holds both together: it knows the finished hair of this number.
//
// After a change of the hair, raise `generatorVersion` and write it anew:
//
//   node --no-warnings lab/stored.test.mjs --write
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import test from 'node:test'
import {loadEngine} from './engine.js'
import {insideAll} from './hair/inside.js'
import {buildSection, levels} from './section.js'
import {generatorVersion} from './section-key.js'
import {Simulation} from './simulation.js'

const file = new URL('../e2e/fixtures/stored-hair.json', import.meta.url), again = 'node --no-warnings lab/stored.test.mjs --write'
// All numbers of a finished loc, in the order of their names. Coordinates count to a ten-thousandth of a mm.
// The times that its making took are no part of it.
function digest({stats: {time, ms, ...stats} = {}, ...section}) {
  const hash = createHash('sha256')
  const take = value => {
    if (ArrayBuffer.isView(value)) {
      const whole = value instanceof Float32Array || value instanceof Float64Array ? Int32Array.from(value, x => Math.round(x * 1e4)) : value
      hash.update(whole.length + ':').update(new Uint8Array(whole.buffer, whole.byteOffset, whole.byteLength))
    } else if (value && typeof value === 'object') for (const name of Object.keys(value).sort()) { hash.update(name); take(value[name]) }
    else hash.update(String(typeof value === 'number' ? Math.round(value * 1e4) : value))
  }
  take({...section, stats})
  return hash.digest('hex').slice(0, 24)
}
async function finished() {
  const [engine] = await Promise.all([loadEngine(), insideAll()]), made = {}
  const pair = settings => { const sim = new Simulation(engine, 'pair'); sim.open(settings); return {h: sim.strands.find(x => x.id === 'L01.06'), settings: sim.settings} }
  for (const [name, settings] of [['older loc', {ageDays: 90}], ['loc of real hairs', {'hair.on': true, ageDays: 90}]]) {
    const {h, settings: s} = pair(settings)
    for (const level of Object.keys(levels)) made[`${name}, ${level}`] = digest(buildSection(h, s, level))
  }
  return made
}

const known = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {generatorVersion: 0, hair: {}}
const changes = made => Object.keys(made).filter(name => made[name] !== known.hair[name])
if (process.argv.includes('--write')) {
  const hair = await finished(), changed = changes(hair)
  if (changed.length && known.generatorVersion === generatorVersion) {
    console.error(`Other hair than before (${changed.join('; ')}), but generatorVersion is still ${generatorVersion}. Raise it in lab/section-key.js first.`)
    process.exit(1)
  }
  writeFileSync(file, JSON.stringify({generatorVersion, hair}, null, 1) + '\n')
} else test('hair that browsers have stored is the hair of this version', async () => {
  const changed = changes(await finished())
  assert.ok(!changed.length || known.generatorVersion !== generatorVersion, `Other hair than before: ${changed.join('; ')}. Browsers that have stored the old hair would keep showing it. Raise generatorVersion in lab/section-key.js, then run ${again}`)
  assert.deepEqual({generatorVersion: known.generatorVersion, changed}, {generatorVersion, changed: []}, `The version is new. Run ${again}`)
})
