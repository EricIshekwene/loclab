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
import {redraws} from './protocol.ts'

await readyHair()
// Another value of a setting, a tenth of its range away.
const other = (key, now) => {
  const {min, max, step} = setting[key], far = Math.max(1, Math.round(.1 * (max - min) / step)), at = Math.round((now - min) / step)
  return min + step * (min + step * (at + far) > max ? Math.max(0, at - far) : at + far)
}
const views = {scalp: () => new Square(globalThis.LabEngine).open(), pair: () => { const sim = new Simulation(globalThis.LabEngine, 'pair', {}); sim.open(); return sim }}
for (const [view, open] of Object.entries(views)) test(`redraws: settings of the skin in ${view === 'scalp' ? 'the Scalp' : 'Two locs'}`, () => {
  const sim = open(), drawn = () => sim.sections.map(s => s.key).join(), wrong = []
  for (const key of scalpGroups.flatMap(g => g.keys)) {
    const before = drawn()
    sim.set(key, other(key, sim.settings[key]))
    const anew = drawn() !== before
    if (anew !== redraws(key, view) && (anew || view === 'scalp' || !hangKeys.includes(key))) wrong.push(key)
    sim.undo()
  }
  assert.deepEqual(wrong, [])
})
