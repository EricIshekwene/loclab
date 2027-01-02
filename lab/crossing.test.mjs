// The test strand X01 between two locs: it keeps its length, whatever a hand or the locs do.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createRequire} from 'node:module'
import {followCrossing, layCrossing, pullCrossing} from './crossing.js'
import {Simulation} from './simulation.js'

createRequire(import.meta.url)('../sim-engine.js')
const fresh = settings => { const sim = new Simulation(globalThis.LabEngine, 'pair', {}); sim.open({cross: true, ...settings}); return sim }
const far = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]))
const long = line => line.reduce((sum, p, i) => i ? sum + far(p, line[i - 1]) : 0, 0)
const middle = line => line[line.length >> 1]
const ways = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [.6, .6, .5], [-.6, .3, .7], [.2, -.8, .5]]

test('a hand moves its middle as far as the strand reaches, and it never gets longer', () => {
  for (const slack of [0, 6, 18]) {
    const sim = fresh({slack}), pair = sim.owners(), lies = sim.crossing.line, whole = long(lies), from = middle(lies)
    for (const way of ways) for (const mm of [1, 4, 12, 60, 400]) {
      const target = from.map((x, k) => x + mm * way[k]), shift = pullCrossing(pair, sim.settings, target), {line} = layCrossing(pair, sim.settings, shift).record
      const name = `slack ${slack}, ${mm} mm along ${way}`
      assert(line.flat().every(Number.isFinite), name); assert.equal(line.length, lies.length)
      assert(far(line[0], lies[0]) < 1e-9 && far(line.at(-1), lies.at(-1)) < 1e-9, name + ': its ends stay in the locs')
      assert(long(line) < whole * 1.0201 && long(line) > whole * .999, name + ': ' + long(line) / whole)
      // Taut, the middle stands on the way to the hand. Nobody pulls it into the skin.
      const up = pair[0].n.map((x, k) => (x + pair[1].n[k]) / 2), skin = pair[0].line[0].map((x, k) => (x + pair[1].line[0][k]) / 2)
      assert(middle(line).reduce((sum, x, k) => sum + (x - skin[k]) * up[k], 0) > .25, name + ': over the skin')
      if (slack && mm === 1 && way[2] >= 0) assert(far(middle(line), target) < .02, name + ': in the hand')
    }
  }
})

test('it follows a hand without a jump', () => {
  const sim = fresh(), pair = sim.owners(), from = middle(sim.crossing.line)
  // Once around at a distance that it can only reach in part.
  let before = null
  for (let i = 0; i <= 720; i++) {
    const turn = i * Math.PI / 360, target = [from[0] + 14 * Math.cos(turn), from[1] + 14 * Math.sin(turn) * Math.cos(1), from[2] + 14 * Math.sin(turn) * Math.sin(1)]
    const {line} = layCrossing(pair, sim.settings, pullCrossing(pair, sim.settings, target)).record
    if (before) assert(Math.max(...line.map((p, k) => far(p, before[k]))) < 1.2, 'step ' + i)
    before = line
  }
})

test('a loc that is pulled away leaves it taut, and let go it lies as before', () => {
  const sim = fresh(), lies = structuredClone(sim.crossing.line), whole = long(lies), [loc] = sim.owners()
  const at = sim.hold({kind: 'loc', id: loc.id, index: 12}); sim.drag([at[0] - 60, at[1], at[2] + 20])
  for (let i = 0; i < 90; i++) {
    sim.integrate()
    const {line} = sim.crossing, apart = far(line[0], line.at(-1))
    // Where the skin is in the way of the straight line between both locs it goes round it, and is a little longer than that line.
    assert(long(line) < Math.max(whole * 1.0201, apart * 1.01), `${i}: ${long(line) / whole}, ${long(line) / apart}`)
  }
  sim.letGo(); sim.releasePulls()
  assert(Math.max(...sim.crossing.line.map((p, k) => far(p, lies[k]))) < .05)
})

test('a hand holds it where it is drawn, and a file keeps the place', () => {
  const sim = fresh(), from = middle(sim.crossing.line), start = sim.hold({kind: 'crossing'})
  assert.deepEqual(start, from)
  const target = from.map((x, k) => x + [.5, 1, 2][k]); sim.drag(target); sim.letGo()
  assert(far(middle(sim.crossing.line), target) < .02); assert(far(sim.hold({kind: 'crossing'}), target) < .02); sim.letGo()
  const again = fresh(); again.restore(JSON.parse(JSON.stringify(sim.snapshot({camera: {center: [0, 0, 0], height: 90, yaw: .3, pitch: .2}}))))
  assert(Math.max(...again.crossing.line.map((p, k) => far(p, sim.crossing.line[k]))) < 1e-6)
  sim.undo(); sim.undo(); assert(far(middle(sim.crossing.line), from) < 1e-9)
})
