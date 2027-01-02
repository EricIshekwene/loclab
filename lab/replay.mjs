// Plays a recording with the living scalp again and compares its end, number for number.
// node lab/replay.mjs recording.json   (lab/replay.cjs calls it for the format LocLab.Motion.5)
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import '../sim-engine.js'
import {Simulation} from './simulation.js'

/** Lets the frames of a recording run again from its start.
 * @param {object} film - recording of the simulator, format LocLab.Motion.5 [none]
 * @returns {object} {ticks, guidesMm, speedMmS, hairsMm, surfaceMm, probesMm, scalp}: steps; largest differences from the recorded end in places and lengths [mm] and speeds [mm/s], surfaceMm for the hairs that were pulled out of the surface of a loc; true when skin, roots and lost hairs are the same, number for number [none]
 * @equation none: every step depends only on the state before it and on its frame
 * @source lab/simulation.js
 * @limits the same version of the simulator must play it; recordings of the format 4 were made before the locs had stiffness and are refused
 */
export function replay(film) {
  assert.equal(film.format, 'LocLab.Motion.5')
  assert(film.frames.length > 0 && film.frames.length <= 2700 && film.dt === 1 / 90)
  const sim = new Simulation(globalThis.LabEngine, film.start.independentPair ? 'pair' : 'head')
  sim.restore({...film.start, camera: {center: [0, 0, 100], height: 300, pitch: 0, yaw: 0}})
  // The thirteenth entry of a frame says whether time ran only for what a hand touched.
  sim.start(film.frames[0][12] === true)
  for (const frame of film.frames) sim.advance(frame)
  const now = JSON.parse(JSON.stringify(sim.snapshot({}, true))), {end} = film
  let most = 0
  /** Largest difference between two sets of numbers of the same form.
   * @param {*} a - numbers in lists and objects [any]
   * @param {*} b - the others [same]
   * @returns {number} largest difference [same]
   * @equation max |a - b|
   * @source this file
   * @limits none
   */
  const apart = (a, b) => {
    most = 0
    /** Walks through both.
     * @param {*} x - part of a [any]
     * @param {*} y - the same part of b [any]
     * @returns {undefined} raises most
     * @equation none, bookkeeping
     * @source this file
     * @limits none
     */
    const walk = (x, y) => {
      if (typeof x === 'number') most = Math.max(most, Math.abs(x - y))
      else if (x && typeof x === 'object') { assert.equal(Object.keys(x).length, Object.keys(y).length); for (const k in x) walk(x[k], y[k]) }
      else assert.equal(x, y)
    }
    walk(a, b)
    return most
  }
  // Parts of locs that were cut off and are still in the picture count like the locs on the head.
  const pick = (r, key) => [...r.strands, ...r.loose ?? []].map(h => h[key] ?? null), hairs = r => (r.released ?? []).map(({id, owner, serial, shift, state}) => ({id, owner, serial, shift: shift ?? null, line: state.line, velocity: state.velocity}))
  return {ticks: film.frames.length, guidesMm: apart(pick(now, 'line'), pick(end, 'line')), speedMmS: apart(pick(now, 'velocity'), pick(end, 'velocity')), hairsMm: apart(hairs(now), hairs(end)),
    surfaceMm: apart(now.pulled ?? [], end.pulled ?? []), probesMm: apart(now.probes.map(p => p.line), end.probes.map(p => p.line)), scalp: JSON.stringify(now.scalp) === JSON.stringify(end.scalp)}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = replay(JSON.parse(readFileSync(process.argv[2], 'utf8')))
  console.log(JSON.stringify(result, null, 2))
  assert(result.guidesMm < .001 && result.speedMmS < .001 && result.hairsMm < .001 && result.surfaceMm < .001 && result.probesMm < .001 && result.scalp)
}
