// One loc at all its levels of detail. What the skin under it is told must not
// depend on how finely the loc above is drawn, or on which drawing came first.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import test from 'node:test'
import {insideAll} from './hair/inside.js'
import {buildSection} from './section.js'
import {Simulation} from './simulation.js'

createRequire(import.meta.url)('../sim-engine.js')
const engine = globalThis.LabEngine, sum = list => list.reduce((a, b) => a + b, 0)

// How far the holes lean apart in two drawings [degrees]. By the way between the tips of both directions: that is exactly 0 for equal ones, the arc of a cosine is not.
function lean(a, b, count) {
  const all = Array.from({length: count}, (_, k) => 2 * Math.asin(Math.min(1, Math.hypot(...[0, 1, 2].map(q => a[3 * k + q] - b[3 * k + q])) / 2)) * 180 / Math.PI).sort((x, y) => x - y)
  return all[count >> 1]
}

// A loc of its own hairs is worked out in longer steps for lighter levels, so its holes lean a little differently from afar.
for (const [name, settings, most] of [['an older loc', {ageDays: 40}, 0], ['a loc of its own hairs', {'hair.on': true, ageDays: 40}, 12]])
  test(`${name}: the same holes on the skin at every level, and a first draft says nothing about them`, async () => {
    await insideAll()
    const sim = new Simulation(engine, 'pair').open(settings), [h] = sim.owners(), at = level => buildSection(h, sim.settings, level)
    // The first drawing of all is a draft without single hairs. That is not the same as a skin without hair.
    assert.equal(at('draft').openings, null)
    const {openings: {exit, ...openings}, shade, stats} = at('full')
    assert.ok(openings.count > 300)
    for (const level of ['far', 'near', 'mid', 'far']) {
      const {openings: {exit: other, ...rest}, shade: dark, stats: {hairs, drawn}} = at(level)
      assert.deepEqual(rest, openings, `holes at level ${level}`)
      assert.ok(lean(exit, other, openings.count) <= most, `holes at level ${level} lean ${lean(exit, other, openings.count).toFixed(1)} degrees apart`)
      assert.ok(Math.abs(sum(dark.data) / sum(shade.data) - 1) < (most ? .02 : 1e-6), `shade at level ${level}`)
      assert.equal(hairs, stats.hairs)
      assert.ok(drawn < stats.drawn, `${level} is lighter than full detail`)
    }
  })

// Its loops are up to 14 mm long. On a shorter loc they began below the root, where there is nothing.
test('the loose hairs of a very short loc stay on it', async () => {
  await insideAll()
  const sim = new Simulation(engine, 'pair').open({'hair.on': true, 'hair.coilRise': .05, ageDays: 200})
  for (const h of sim.owners()) {
    assert.ok(h.L < 14, `${h.id} is ${h.L} mm long`)
    const {points, joint, starts} = sim.surfaceFor(h), last = h.line.length - 1
    assert.ok(starts.length > 20); assert.ok(points.every(Number.isFinite)); assert.ok(joint.every(j => j >= 0 && j <= last))
  }
})
