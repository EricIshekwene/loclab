// Which settings of the skin and the hair roots give other hair on screen. Only for these the page lays its loader over the
// picture, so the list in protocol.ts has to agree with what the simulator really draws anew. Settings for which locs are
// laid down anew (`hangKeys`) keep the loader for the wait, also where nothing changes in the end.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import '../../sim-engine.js'
import {Simulation} from '../../lab/simulation.js'
import {hangKeys} from '../../lab/scalp/hang.js'
import {Square, readyHair} from '../../lab/scalp/square.js'
import {scalpGroups, setting} from '../../lab/settings.js'
import {hairBase} from '../../lab/hair/settings.js'
import {insideAll} from '../../lab/hair/inside.js'
import {redraws} from './protocol.ts'

await readyHair(); await insideAll()
// Another value of a setting, a tenth of its range away.
const other = (key, now) => {
  const {min, max, step} = setting[key], far = Math.max(1, Math.round(.1 * (max - min) / step)), at = Math.round((now - min) / step)
  return min + step * (min + step * (at + far) > max ? Math.max(0, at - far) : at + far)
}
const pair = more => { const sim = new Simulation(globalThis.LabEngine, 'pair', {}); sim.open(more); return sim }
const views = {'the Scalp': () => new Square(globalThis.LabEngine).open(), 'Two locs': () => pair(), 'Two locs of real hairs': () => pair({...hairBase, 'hair.on': true, ageDays: 20})}
for (const [name, open] of Object.entries(views)) test(`redraws: settings of the skin in ${name}`, () => {
  const view = name === 'the Scalp' ? 'scalp' : 'pair', own = name.endsWith('real hairs')
  const sim = open(), drawn = () => sim.sections.map(s => s.key).join(), wrong = []
  for (const key of scalpGroups.flatMap(g => g.keys)) {
    const before = drawn()
    sim.set(key, other(key, sim.settings[key]))
    const anew = drawn() !== before
    if (anew !== redraws(key, view, own) && (anew || view === 'scalp' || !hangKeys.includes(key))) wrong.push(key)
    sim.undo()
  }
  assert.deepEqual(wrong, [])
})
