// The Scalp view: a square of skin with nothing on it but single hairs, and a hand that pulls them one by one.
//
// The square is a window on the whole head. The skin around it is worked out as well, it is only not drawn. Skin,
// roots and lost hairs are those of the living scalp (host.js), with the square as a "plot": a place with holes and no
// loc. How long each hair is comes from the clocks of the growth engine, how it lies from its patches of loose hair that
// were solved hair by hair (lab/hair/square.js).
//
// `Square` is a `Simulation` without locs. Settings, locks, undo, the clock and the hand are the same code. What a view
// of two locs knows about guides is answered here with "none".
//
//   await readyHair()                                   // loads the solved patches, once
//   const square = new Square(engine).open({ageDays: 30}, simulationOfTheHead)
//   square.pullHair({origin, direction}, .3, .02)       // the hair under a pointer, now in the hand
//   square.drag([x, y, z]); square.integrate()          // the hand moves there, 1/90 s passes
//   square.letGo()
//
// Lengths are in mm, places in head axes, angles in rad, time in days for growth and in seconds for motion.
import {check, checkedCase} from '../case-file.js'
import {eventsFor} from '../design.js'
import {filamentFlexure, makeFilament, resetFilament, validateFilament} from '../filament.js'
import {advanceReleased, movedHead} from '../filament-motion.js'
import {footprint, hairId} from '../follicles.js'
import {gripAt, materialLength} from '../individual.js'
import {regionAt} from '../hair/areas.js'
import {crowdFor} from '../hair/crowd.js'
import {crowdList} from '../hair/crowds/list.js'
import {countedBy, holesAt} from '../hair/grown.js'
import {holesOf, isWhite, Loose, speedsOf} from '../hair/loose.js'
import {hairKeys, switchKey, valuesOf} from '../hair/settings.js'
import {hairsOf} from '../hair/square.js'
import {across, cross, unit} from '../hair/vectors.js'
import {contentKey} from '../section-key.js'
import {Simulation} from '../simulation.js'
import {fit, nearest, skinOnRay, turned} from './drawn.js'
import {readHost} from './host.js'
import {frontEdgeAt, scalpNormal, scalpPoint} from './regions.js'
import {scalpKeys, scalpOf} from './settings.js'
import {regions, squareKeys, squareSettings} from './square-settings.js'
export {regions, squareKeys, squareSettings}

// The patch that most heads get. Its size and the length of its hairs stand in the notes below.
const [solved] = crowdList

/** Everything that this file cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file; the entries about solved patches: lab/hair/crowd.js
 * @limits covers this file only
 */
export const limits = [
  {id: 'square-single', where: 'Square.advance', what: 'The hairs of the square do not push, hook or hold each other. The hair in the hand passes through its neighbours.', why: 'A hold between tangled hairs would have to be worked out for hundreds of hairs in every step.', effect: 'A pull takes no neighbour along, except through the skin. On a real head with tight coils some come along, and the pull at the root is smaller than the pull of the hand.', evidence: 'assumption'},
  {id: 'square-solved', where: 'standOf', what: 'How the hairs lie among each other was solved for one coil, 4C with 6.34 mm of hair per turn, and for 217 hairs per square centimetre. Other coils are the same hair made wider or lower.', why: 'One patch takes minutes to hours to solve.', effect: 'Much looser coils lie too much like tight ones, and thin or dense hair leans on its neighbours as hair of the usual density does.', evidence: 'derived'},
  {id: 'square-repeat', where: 'standOf', what: `The solved patch is laid side by side, and hair of more than ${solved.lengthMm} mm goes on with its own upper part.`, why: 'The patch is smaller than the square, and its hairs are shorter than hair can get.', effect: `The same hairs come back every ${solved.wrap} mm. Long loose hair would sag and lean more than it does here.`, evidence: 'derived'},
  {id: 'square-lower', where: 'standOf', what: 'Short, cut and regrown hair lies like the lower part of long hair. In its first 4 mm each hair is led from its real hole to its solved place, half a millimetre on average.', why: 'The patch was solved for long hair on holes of its own.', effect: 'Cut hair stands a little more upright than it would on its own.', evidence: 'derived'},
  {id: 'square-flat', where: 'standOf', what: 'The patch was solved on flat skin. The head is round.', why: 'A patch is used at every place of the head.', effect: 'Here and there two hairs run through each other: a hair of 38 mm does so in 1.7 places on average.', evidence: 'derived'},
  {id: 'square-gap', where: 'Square.advance', what: 'The neighbours do not move when a hair has gone.', why: 'The patch is a picture at rest.', effect: 'A hair that comes out leaves its place open.', evidence: 'derived'},
  {id: 'square-ride', where: 'poreMove', what: 'A standing hair rides on its hole as a whole and turns with the skin there.', why: 'It is not worked out how it swings.', effect: 'The upper part of a long hair moves a little too far when the skin tilts.', evidence: 'derived'},
  {id: 'square-rest', where: 'Square.advance', what: 'Standing hairs neither hang nor swing when the clock runs or the head is turned.', why: 'Their shape is one at rest, upright on the head.', effect: 'Only the hair in the hand and loose hairs feel gravity.', evidence: 'derived'},
  {id: 'square-tent', where: 'Square.advance', what: 'How high the skin rises under one pulled hair follows from hairs pulled on forearms and from a suction test made on head and forearm.', why: 'Nobody has measured it on a scalp.', effect: 'At the crown 0.4 mm at 0.02 N and 1.4 mm at 0.1 N, within 18 % of the forearm carried over to the head, see site-one-hair in site.js. Nothing in this file depends on that height.', evidence: 'derived'},
  {id: 'square-sides', where: 'boxOf', what: 'The sides of the square follow the grid of the head map.', why: 'All places of the scalp are laid out on that grid.', effect: 'At the sides of the head the square is narrower on top than below.', evidence: 'derived'},
  {id: 'square-edge', where: 'boxOf', what: 'The square stops at the edge of the hair.', why: 'There are no roots beyond it.', effect: 'A place near the hairline is moved until the whole square fits.', evidence: 'derived'},
  {id: 'square-place', where: 'Square.diary', what: 'A hair that was pulled out is missing only in the square in which it was pulled.', why: 'A hair is known by its number in the square.', effect: 'A square that overlaps an earlier one shows all its hairs. The earlier one still has its empty holes when the square goes back there.', evidence: 'derived'},
  {id: 'square-cut', where: 'standOf', what: 'All hair was cut to one length on day 0. From then on every hole keeps its own time.', why: 'The length is something to set.', effect: 'The ends are even on day 0.', evidence: 'assumption'},
  {id: 'square-care', where: 'eventsHere', what: 'Of what is done to the head on certain days, three things reach the hair of the square: cutting loose hair, a sudden shedding and the birth of a child. Washing, sleep and rain do not. On a head whose locs are not made of their own hairs, the list changes only the square.', why: 'The solved patch is a picture at rest, and the locs of the older kind have no single hairs to cut or to shed.', effect: 'After a wash or a night the hair of the square lies as before. Locs of the older kind carry the list along unchanged, and it counts for them from the moment they are made of their own hairs.', evidence: 'derived'},
  {id: 'square-curve', where: 'Square.findHair', what: 'The pointer looks at straight pieces of half a millimetre. The picture draws a smooth curve through the same points.', why: 'Speed.', effect: 'Up to 0.03 mm, less than half a hair.', evidence: 'derived'},
  {id: 'square-cover', where: 'Square.findHair', what: 'As soon as the pointer covers a hair, only a hair in front of it can still win.', why: 'The hand takes what the eye sees under the pointer.', effect: 'A hair a little beside the pointer is taken only when none lies under it.', evidence: 'derived'},
  {id: 'square-stub', where: 'Square.standing', what: 'On the day on which a hair snaps or is cut, its stub is drawn to its last whole piece of about half a millimetre.', why: 'The drawing of the day stays, only pieces of it are hidden.', effect: 'The stub looks up to half a millimetre too short until the next day.', evidence: 'derived'},
  {id: 'square-over', where: 'Square.replant', what: 'A hair that is out goes back to its place among the others when days pass. One that has become too short to hold stays there.', why: 'Its new length has no shape in the hand.', effect: 'The shape that a hand gave it is gone.', evidence: 'derived'},
  {id: 'square-kept', where: 'Square.standFor', what: 'The last six squares are remembered. Without a list of its own a square has no lost hairs.', why: 'Undo and previews have to answer at once.', effect: 'An older one is made again, with the same numbers.', evidence: 'derived'},
  {id: 'square-usual', where: 'Square.dressed, Square.checked', what: 'A case without the four settings of the square gets their usual values.', why: 'Cases of the other views do not have them.', effect: 'A head from another view shows its crown first.', evidence: 'derived'},
  {id: 'square-file', where: 'Square.restore, checkOut', what: 'A file may leave out what was not used: loose hairs, lost hairs, the thickness of the hand. Names, sizes, lengths and numbers of every hair that was out are checked.', why: 'Small files stay readable.', effect: 'A file that says something impossible is turned down as a whole.', evidence: 'derived'},
  {id: 'square-most', where: 'Square.others, checkOut', what: 'One hair is out at a time. When the next one is taken, the hair before goes back among the others. A file may hold up to 32.', why: 'It stands in its own place by then, and a hair that lies among its neighbours needs no solver.', effect: 'A hair that still swings when the next one is taken is in its place at once. It swings for less than a second after a hand has let go. What happened to it, a cut or a snap, stays.', evidence: 'derived'},
]
/** The same for somebody who looks at the view: only what can be seen or felt there, in plain words. `limits` has the whole list, with the reasons.
 * @type {object[]} entries {id, of, what, effect}; of = the entries of `limits` that it sums up [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits see limits
 */
const told = [
  {id: 'hold', of: ['square-single'], what: 'The hairs don’t hook or hold each other.', effect: 'A pulled hair takes no neighbour along, except through the skin. On a real head with tight coils some would come along, and the root would feel less of the pull.'},
  {id: 'patch', of: ['square-solved', 'square-repeat', 'square-flat'], what: 'How the hairs lie was worked out for one kind of tight coil at a usual density, on a flat patch of 8 mm that repeats.', effect: 'Looser, thinner or denser hair is the same hair made wider or lower. Here and there two hairs run through each other.'},
  {id: 'short', of: ['square-lower'], what: 'Short and cut hair lies like the lower part of long hair.', effect: 'It stands a little more upright than it should.'},
  {id: 'still', of: ['square-rest', 'square-ride'], what: 'Only the hair in your hand and loose hairs hang and swing.', effect: 'Standing hairs move with the skin under them. They keep their shape when the head turns or the gravity changes.'},
  {id: 'gap', of: ['square-gap'], what: 'The neighbours stay where they are when a hair has gone.', effect: 'Its place stays open.'},
  {id: 'rise', of: ['square-tent'], what: 'Nobody has measured on a scalp how high the skin rises under one pulled hair.', effect: 'The height follows from hairs that were pulled on forearms, and from a suction test on the head. At the crown it is 0.4 mm for a pull of 2 g and 1.4 mm for 10 g.'},
  {id: 'even', of: ['square-cut'], what: 'All hair has the same length on day 0.', effect: 'From then on every hole keeps its own time, so the ends get uneven.'},
  {id: 'care', of: ['square-care'], what: 'Of the care on certain days, only cutting, a sudden shedding and the birth of a child change this hair.', effect: 'After a wash or a night it lies as before.'},
  {id: 'square', of: ['square-place'], what: 'A hair that was pulled out is missing only in the square where it was pulled.', effect: 'Another square over the same place shows it. Back in the first one, its hole is still empty.'},
  {id: 'one', of: ['square-most', 'square-over'], what: 'One hair is out at a time.', effect: 'When you take another one, the first goes back to its place. If it was cut or has snapped, it stays so.'}
]

const {PI, abs, floor, hypot, max, min, round, sqrt} = Math
const step = 1 / 90
// Names of the phases as lab/cycles.js has them, in the order of lab/hair/clock.js.
const phaseWords = ['anagen', 'catagen', 'telogen', 'telogen', 'empty']

/** Name of the square among the places of the scalp. Its hairs are called SQ/H0001 and so on.
 * @returns {string} the name [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
export const squareId = 'SQ'
/** Format of a saved square.
 * @returns {string} name of the format [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
export const caseFormat = 'LocLab.Square.1'
/** Format of a recorded pull in the square.
 * @returns {string} name of the format [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
export const motionFormat = 'LocLab.Square.Motion.1'

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {fine: distance of the points along a hair [mm]; most: hairs that a file can have out at once [none]; kept: squares that are remembered, for undo and previews [none]; edge: how far the hair reaches on the head, side: from the middle to the side, nape: to the back [rad]}
 * @equation none, choices
 * @source edge: the outermost sections of the loc grid
 * @limits square-edge
 */
export const choices = {fine: .5, most: 32, kept: 6, edge: {side: 1.28, nape: 2.15}}

// ---- The square on the head ---------------------------------------------------

/** A place on the skin of this head.
 * @param {number} u - from the middle to the side [rad]
 * @param {number} v - from the front over the top to the back [rad]
 * @param {object} size - settings of the case [see below]
 * @param {number} size.width - factor on the width of the head [ratio]
 * @param {number} size.depth - factor on its length [ratio]
 * @returns {number[]} x, y, z [mm]
 * @equation x width, 8 + (y - 8) depth, z of `scalpPoint`
 * @source regions.js; the factors as in lab/grid.js
 * @limits as `scalpPoint`
 */
function onHead(u, v, {width, depth}) {
  const [x, y, z] = scalpPoint(u, v)
  return [x * width, 8 + (y - 8) * depth, z]
}

/** Where the square lies on the head map.
 * @param {object} settings - `square.side`, `square.u`, `square.v`, `width`, `depth` [mm, rad, ratio]
 * @returns {number[]} middle and size: u, v, width, height [rad]
 * @equation size = side / (mm of skin per rad at the middle); the middle is moved until the square ends at the edge of the hair
 * @source geometry
 * @limits square-sides, square-edge
 */
export function boxOf(settings) {
  const {'square.side': side, 'square.u': wantedU, 'square.v': wantedV} = settings, e = 1e-3
  /** How many millimetres of skin lie between two places, for one radian of the head map.
   * @param {number[]} p - place [mm]
   * @param {number[]} q - place 2 e away from it on the map [mm]
   * @returns {number} distance [mm/rad]
   * @equation |p - q| / (2 e)
   * @source geometry
   * @limits none
   */
  const long = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / (2 * e)
  let u = wantedU, v = wantedV, w = 0, h = 0
  // Size and place depend on each other. The place moves by less than 0.001 mm after the third round.
  for (let pass = 0; pass < 4; pass++) {
    w = side / long(onHead(u + e, v, settings), onHead(u - e, v, settings))
    h = side / long(onHead(u, v + e, settings), onHead(u, v - e, settings))
    const most = choices.edge.side - w / 2
    u = max(-most, min(most, wantedU))
    v = max(frontEdgeAt(u) + h / 2, min(choices.edge.nape - h / 2, wantedV))
  }
  return [u, v, w, h]
}

/** Loads the patches of solved loose hair. Call it once before the first square is made.
 * @returns {Promise} done when all are there; at once when there are none
 * @equation none, bookkeeping
 * @source lab/hair/crowd.js
 * @limits none
 */
export const readyHair = () => Promise.all(crowdList.map(crowdFor))

/** Which square a hair belongs to. As long as this name stays the same, its number means the same hair.
 * @param {object} settings - all settings of the case [as in lab/settings.js]
 * @returns {string} name of the square
 * @equation none, everything that moves or counts the holes
 * @source `standOf`
 * @limits square-place
 */
const censusOf = settings => JSON.stringify([settings.seed, ...countedBy(settings), boxOf(settings)])

/** What is done on certain days to hair that belongs to no loc.
 * @param {object[]} events - list of the case, see lab/hair/events.js [none]
 * @param {object} settings - all settings of the case [as in lab/settings.js]
 * @returns {object[]} those that reach this square
 * @equation none, bookkeeping
 * @source `Loose` in lab/hair/loose.js
 * @limits square-care
 */
const eventsHere = (events, settings) => {
  const own = events.filter(e => ['cutloose', 'shed', 'childbirth'].includes(e.kind) && !e.where?.locs)
  if (!own.length) return own
  const [u, v] = boxOf(settings), here = regionAt(u, v)
  return own.filter(e => !e.where || e.where.region === here)
}

/** Everything that stands on the square on one day.
 * @param {object} settings - all settings of the case, with those of `squareSettings` [as in lab/settings.js]
 * @param {object[]} gone - what hands did to its hairs: {serial, day, stubMm}: number of the hole [none], day, length that was left or null when the hair came out with its root [mm]
 * @param {object[]} events - what is done to this hair on certain days, see `eventsHere` [none]
 * @returns {object} {plot, key, count, areaMm2, records, who, white, steps, points, lengths, generation, phase, thick, balls, at}: the square as a place of the scalp, see `plotOf`; name of the drawing; number of holes, area [mm2]; roots, see `holesAt`; number of every hole on the head, 1 for a white hair; hairs, see `hairsOf` [mm]; a ball around every hair: middle and radius [mm]; at(day) -> {generation, phase, length, speed} of all holes [none, mm]
 * @equation holes = area x density of the person x density of the area against the mean head, plus the holes that are empty at the moment
 * @source `footprint` in lab/follicles.js, `holesAt` in lab/hair/grown.js, lab/hair/loose.js, lab/hair/square.js
 * @limits square-cut, square-solved, square-repeat, square-lower, square-flat
 */
export function standOf(settings, gone = [], events = []) {
  settings = {...settings} // its roots can be asked for later, when the case has other settings
  const {seed, width, depth, ageDays: day, 'square.side': sideMm, 'square.hairMm': longest} = settings, box = boxOf(settings), slot = {id: squareId, box}, values = valuesOf(settings)
  // The roots need the phase of their hair, and the clocks need the width of the roots. The widths do not depend on the phase.
  const {area: areaMm2} = footprint(slot, {...settings, arealRoots: true, [switchKey]: true}), bare = holesAt(box, settings, {day}), who = holesOf(bare), {count} = bare
  const care = [...events, ...gone.map(({serial, day: when, stubMm}) => ({kind: stubMm === null ? 'pluck' : 'snap', day: when, holes: [serial], ...(stubMm === null ? {} : {leftMm: [stubMm]})}))]
  const clock = new Loose({seed, values: {...values, startMm: 1e9}, count, who, ...speedsOf(bare, scalpOf(settings), values, seed), cuts: [{day: 0, mm: longest}], care})
  const days = new Map()
  /** All holes on another day.
   * @param {number} date - day [day]
   * @returns {object} {generation, phase, length, speed}, one number for each hole [none, none, mm, ratio]
   * @equation none, bookkeeping
   * @source lab/hair/loose.js
   * @limits none
   */
  const at = date => {
    let known = days.get(date)
    if (!known) {
      clock.to(date)
      known = {generation: new Int32Array(count), phase: new Uint8Array(count), length: new Float32Array(count), speed: Float32Array.from(clock.clock.speed)}
      for (let k = 0; k < count; k++) { known.generation[k] = clock.generation(k); known.phase[k] = clock.phase(k); known.length[k] = clock.length(k) }
      while (days.size >= 16) days.delete(days.keys().next().value) // not a limit: other days are worked out again
      days.set(date, known)
    }
    return known
  }
  const {phase} = at(day)
  /** Phase of the root in a hole. An empty hole has the short root of a resting one.
   * @param {number} k - number of the hole [none]
   * @returns {number} number of the phase as in follicle.js [none]
   * @equation none, bookkeeping
   * @source lab/hair/clock.js
   * @limits none
   */
  const phaseOf = k => phase[k] === 4 ? 2 : phase[k]
  const records = holesAt(box, settings, {day, phaseOf})
  const {steps, points, lengths, generation, thick} = hairsOf({box, sideMm, count, records, settings, seed, day, cutDay: 0, care, fine: choices.fine}), white = Uint8Array.from(who, hole => isWhite(seed, hole, values) ? 1 : 0)

  // How high the hair stands, and how far every single one reaches.
  const n = scalpNormal(box[0], box[1]).map((x, k) => x / [width, depth, 1][k]), size = hypot(...n), up = n.map(x => x / size), p = onHead(box[0], box[1], settings), tops = [], balls = new Float32Array(4 * count)
  for (let k = 0; k < count; k++) {
    const a = 3 * (steps + 1) * k, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    let top = 0
    for (let i = 0; i <= steps; i++) {
      let height = 0
      for (let c = 0; c < 3; c++) { const x = points[a + 3 * i + c]; low[c] = min(low[c], x); high[c] = max(high[c], x); height += (x - points[a + c]) * records.normal[3 * k + c] }
      top = max(top, height)
    }
    tops.push(top)
    for (let c = 0; c < 3; c++) balls[4 * k + c] = (low[c] + high[c]) / 2
    for (let i = 0; i <= steps; i++) balls[4 * k + 3] = max(balls[4 * k + 3], hypot(points[a + 3 * i] - balls[4 * k], points[a + 3 * i + 1] - balls[4 * k + 1], points[a + 3 * i + 2] - balls[4 * k + 2]))
  }
  const plot = plotOf({box, p, up, tall: tops.sort((a, b) => a - b)[floor(.95 * (count - 1))], sideMm})
  const key = contentKey(squareId + JSON.stringify([box, steps, count, width, depth]), points, lengths, generation, thick, records.wide, records.thin)
  /** The roots of the holes themselves, for the scalp.
   * @param {object} more - {day, phaseOf}: day [day], phase of the root in a hole [none]
   * @returns {object} root records, see `holeRecords` in follicle.js [mm, rad, um, none]
   * @equation none, bookkeeping
   * @source `holesAt` in lab/hair/grown.js
   * @limits none
   */
  const holes = more => holesAt(box, settings, more)
  const drawn = {points, stride: 3, steps, lengths, loose: new Uint8Array(count), generation, phaseOf, holes}
  return {plot, key, count, areaMm2, records, who, white, steps, points, lengths, generation, phase, thick, balls, at, drawn, values}
}

/** The square as a place of the scalp. For the camera and the drawing it also has what the guide of a loc has: a line, straight up from its middle to the ends of its hair.
 * @param {object} options - the square [see below]
 * @param {number[]} options.box - middle and size on the head map [rad]
 * @param {number[]} options.p - its middle on the skin [mm]
 * @param {number[]} options.up - direction away from the head there [none]
 * @param {number} options.tall - height of its hair [mm]
 * @param {number} options.sideMm - its side [mm]
 * @returns {object} {id, box, p, n, line, rest, L, r, radii}, see `makePairInventory` in lab/design.js [mm, rad]
 * @equation line = p + t tall up
 * @source geometry
 * @limits none
 */
function plotOf({box, p, up, tall, sideMm}) {
  const L = max(1, tall), line = [0, 1, 2, 3].map(i => p.map((x, k) => x + i / 3 * L * up[k])), r = sideMm / sqrt(2) // not a limit: a shaved square still needs a line with a length
  return {id: squareId, box, p, n: up, line, rest: line.map(x => x.slice()), L, r, radii: line.map(() => r)}
}

// ---- The case -------------------------------------------------------------------

/** One case of the Scalp view. */
export class Square extends Simulation {
  /** An empty case. `open` fills it.
   * @param {any} engine - the loc engine, `LabEngine` of sim-engine.js; it keeps loose hairs out of the head [none]
   * @param {object} options - as in `Simulation` [none]
   * @returns {undefined} call `open` next
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  constructor(engine, options = {}) {
    super(engine, 'scalp', options)
    this.independent = true
    this.settings = this.dressed({...this.settings, patch: true})
    this.stands = new Map()
    this.stand = null
    // What hands did to hairs on earlier days, by the name of the square, see `diary`.
    this.gone = {}
  }

  // ---- Settings ---------------------------------------------------------------

  /** Settings with everything that this view needs. Its own four stay as they are when those of another view come in.
   * @param {object} settings - settings of a case [as in lab/settings.js]
   * @returns {object} copy with all of them
   * @equation none, bookkeeping
   * @source `Simulation.dressed`
   * @limits square-usual
   */
  dressed(settings) {
    const all = super.dressed(settings), now = this.renewing ? null : this.settings
    for (const {key, value} of squareSettings) all[key] = settings[key] ?? now?.[key] ?? value
    return all
  }
  /** Settings that this view can work with, every one checked.
   * @param {object} settings - all settings of the case [as in lab/settings.js]
   * @returns {object} copy; throws a sentence for the screen when one is wrong
   * @equation none, checking
   * @source `Simulation.checked`
   * @limits square-usual
   */
  checked(settings) {
    const all = super.checked(settings)
    for (const {key, label, unit: of, value, min: low, max: high, step: pace} of squareSettings) {
      const x = settings[key] ?? value, n = (x - low) / pace, angle = of === 'rad', range = angle ? `${round(low * 180 / PI)}° to ${round(high * 180 / PI)}°` : `${low} to ${high} ${of}`
      // A place may lie anywhere between the ends, the slider only goes to it in whole degrees. The page sends six decimals, so its ends can lie that much outside.
      check(Number.isFinite(x) && x > low - 1e-6 && x < high + 1e-6 && (angle || abs(n - round(n)) < 1e-6), `${label} can be ${range}.`)
      all[key] = x
    }
    return all
  }
  /** Locs that would have to grow before the case can be shown: none, a square has no locs.
   * @returns {object[]} empty list [none]
   * @equation none, bookkeeping
   * @source `Simulation.ungrown`
   * @limits none
   */
  ungrown() { return [] }
  /** What the other views take over when one of them comes to the front: the head without the square on it.
   * @returns {object} {settings, locks, edits, pair, care, cuts}, see `Simulation.take` [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get shared() {
    const settings = {...this.settings}
    for (const key of squareKeys) delete settings[key]
    return {settings, locks: this.locks, edits: this.edits, pair: this.pair, care: this.care, cuts: this.cuts}
  }
  /** What is done to this head on certain days. The hairs that a hand pulled out of the square are not in it: no loc has them.
   * @returns {object[]} list as `checkEvents` in lab/hair/events.js gives it [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits square-care
   */
  get care() { return this.events }
  /** Which hairs of this square a hand has pulled out, snapped or cut, up to now.
   * @returns {object[]} entries {serial, day, stubMm}, see `standOf`
   * @equation none, bookkeeping
   * @source `lost` in host.js for today, `gone` for earlier days
   * @limits square-place
   */
  get diary() {
    const {living, settings: {ageDays: day}} = this, before = this.gone[this.census] ?? [], today = living.lost().filter(e => e.stubMm < Infinity)
    return today.length ? [...before, ...today.map(({serial, state, stubMm}) => ({serial, day, stubMm: state === 'out' ? null : stubMm}))] : before
  }
  /** What hands did today becomes part of the clocks: a hole stays empty until its next hair comes. The scalp begins a new list.
   * @returns {undefined} changes gone and living
   * @equation none, bookkeeping
   * @source this file; when the next hair comes: `Clock` in lab/hair/clock.js
   * @limits square-place
   */
  keepLost() {
    const {diary} = this
    if (diary.length) this.gone = {...this.gone, [this.census]: diary}
    this.living.forget()
  }
  /** Before the hair is made for other settings: keeps what hands did, and from the care on certain days what still makes sense on the next head.
   * @param {object} next - settings that come [as in lab/settings.js]
   * @returns {undefined} changes events, gone and living
   * @equation none, `eventsFor` in lab/design.js
   * @source `Simulation.keepCare`
   * @limits square-care
   */
  keepCare(next = this.settings) {
    this.keepLost()
    super.keepCare(next)
  }
  /** Whether the hair of this view takes notice of what is done on certain days.
   * @returns {boolean} always: the square shows single hairs, whatever the locs of the head are made of [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits square-care
   */
  get heedsCare() { return true }
  /** Shows the square on the head that was on screen in another view. That is one step to undo. The same head keeps its pose.
   * @param {object} other - the case of the other view [none]
   * @returns {boolean} whether the hair had to be made anew [none]
   * @equation none, bookkeeping
   * @source `Simulation.adopt`
   * @limits none
   */
  adopt(other) {
    const next = this.dressed({...other.settings, patch: true}), same = Object.keys(next).every(key => next[key] === this.settings[key])
    // The list of care comes from the other view. Only the hairs that are missing here belong to the square.
    if (!same) { this.halt(); this.mark(); this.keepLost() }
    this.take(other)
    if (same) this.touch('state'); else this.generate()
    return !same
  }
  /** What this view leaves out, for the screen.
   * @returns {object[]} `told`, in plain words [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  leftOut() { return told }
  /** Starts again with usual values, those of the square included.
   * @param {number} stage - stage of the locs of this head, see lab/settings.js [none]
   * @param {boolean} everything - as in `Simulation.loadPreset` [none]
   * @returns {undefined} one step to undo
   * @equation none, bookkeeping
   * @source `Simulation.loadPreset`
   * @limits none
   */
  loadPreset(stage, everything = false) {
    this.halt()
    const now = this.entry()
    this.renewing = true
    this.gone = {}; this.living.forget()
    try { super.loadPreset(stage, everything) } finally { this.renewing = false }
    // The step back leads to the case as it was, with its empty holes.
    this.past.splice(-1, 1, now)
  }
  /** Moves the square to another place of the head. One step to undo.
   * @param {(string|number[])} place - name of one of `regions`, or its middle from side to side and from front to back [rad]
   * @returns {undefined} changes the case
   * @equation rounded to 0.01 rad, which is about 1 mm
   * @source this file
   * @limits square-place
   */
  moveTo(place) {
    const at = typeof place === 'string' ? regions.find(r => r.id === place)?.at : place
    if (!Array.isArray(at)) throw Error('There is no place with the name ' + place + '.')
    this.setTogether({'square.u': +at[0].toFixed(2), 'square.v': +at[1].toFixed(2)})
  }

  // ---- What is where ------------------------------------------------------------

  /** What a hand works on when nothing else is named.
   * @returns {string} the square [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get active() { return squareId }
  /** The second loc of a pair.
   * @returns {undefined} there is none
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get other() { return undefined }
  /** Sections of the loc grid that are on show.
   * @returns {object[]} none
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get cells() { return [] }
  /** Sections beside a loc.
   * @returns {object[]} none
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  neighbours() { return [] }
  /** Locs on show.
   * @returns {object[]} none
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  owners() { return [] }
  /** Looks for a place of the scalp by its name.
   * @param {string} id - name [none]
   * @returns {(object|undefined)} the square, see `plotOf`, or undefined [mm]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  find(id) { return id === squareId ? this.stand?.plot : undefined }
  /** Hairs that are out of the drawing and on show.
   * @returns {object[]} all of them, see lab/individual.js [mm]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  visibleHairs() { return this.released }
  /** Guides of the locs of this case.
   * @returns {object[]} none
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  drawn() { return [] }
  /** Whether the hairs of two locs have to find out which of them touch when time moves on.
   * @returns {boolean} false
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  canCarry() { return false }
  /** Hairs of a loc.
   * @returns {null} there is no loc
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  shapeOf() { return null }

  /** The hair of a square, made once for the same settings. The last few are kept, so that undo has them at once.
   * @param {object} settings - all settings of a case [as in lab/settings.js]
   * @param {object[]} gone - its lost hairs, see `standOf`; those of earlier days if missing [none, day, mm]
   * @param {object[]} events - what is done to the head on certain days; the list of the case if missing [none]
   * @returns {object} result of `standOf`
   * @equation none, bookkeeping
   * @source this file
   * @limits square-kept
   */
  standFor(settings, gone = this.gone[censusOf(settings)] ?? [], events = this.events) {
    const own = eventsHere(events, settings), key = JSON.stringify([gone, own, ...['seed', 'width', 'depth', 'ageDays', ...squareKeys, ...hairKeys, ...scalpKeys].map(name => settings[name])])
    const stand = this.stands.get(key) ?? standOf(settings, gone, own)
    this.stands.delete(key)
    while (this.stands.size >= choices.kept) this.stands.delete(this.stands.keys().next().value) // not a limit: a forgotten square is made again, with the same numbers
    this.stands.set(key, stand)
    return stand
  }
  /** Puts the square of the present settings on the head.
   * @returns {undefined} fills stand
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  crop() {
    super.crop()
    this.stand = this.standFor(this.settings)
  }
  /** Tells whoever draws that there is something new.
   * @returns {undefined} fills sections
   * @equation none, bookkeeping
   * @source `Simulation.publish`
   * @limits none
   */
  publish() {
    this.drawnFrom = []
    this.sections = [{id: squareId, key: this.stand.key}]
    this.link = null
    this.touch('strands', 'pose')
    this.onStrands?.(this)
  }
  /** Tells whoever draws that single hairs have moved.
   * @returns {undefined} a new pose
   * @equation none, bookkeeping
   * @source `Simulation.relink`
   * @limits none
   */
  relink() { this.touch('pose') }
  /** What the square would look like at other settings, without changing the case.
   * @param {object} partial - the other settings [as in lab/settings.js]
   * @returns {object} {settings, strands, stand}: all settings; none; result of `standOf` [none]
   * @equation none, bookkeeping
   * @source `Simulation.look`
   * @limits none
   */
  look(partial) {
    const settings = this.checked({...this.settings, ...partial})
    return {settings, strands: [], stand: this.standFor(settings, censusOf(settings) === this.census ? this.diary : undefined, eventsFor(this.events, this.settings, settings))}
  }

  // ---- Skin and roots -------------------------------------------------------------

  /** The standing hairs as the scalp wants to know them.
   * @returns {object} {points, stride, steps, lengths, loose, generation, phaseOf}, see `drawn` in index.js [mm, none]
   * @equation none, bookkeeping
   * @source `standOf`
   * @limits none
   */
  hairsAtRest() { return this.stand.drawn }
  /** The life of one hair as if nobody had ever touched it.
   * @param {string} owner - name of the square [none]
   * @param {number} serial - number of the hole, from 0 [none]
   * @returns {(object|null)} {at, startMm, rate}: at(day) -> {generation, phase, activeMm, rate}; length on day 0; usual growth [mm, mm/day]; null when there is no such hole
   * @equation activeMm = length less the length on day 0 for the hair that stood there then, else its length
   * @source lab/hair/loose.js
   * @limits none
   */
  lifeOf(owner, serial) {
    const {stand} = this
    if (owner !== squareId || !(serial < stand?.count)) return null
    const start = stand.at(0)
    /** How fast the hair of this hole grows.
     * @param {number} day - day [day]
     * @returns {number} growth [mm/day]
     * @equation speed of the hole against the mean x growth of the person / 1000
     * @source `speedsOf` in lab/hair/loose.js
     * @limits none
     */
    const rate = day => stand.at(day).speed[serial] * stand.values.growthSpeed / 1000
    /** The hair of this hole on a day.
     * @param {number} day - day [day]
     * @returns {object} {generation, phase, activeMm, rate}: number of the hair in its hole [none], word for its phase [none], hair made since day 0 or since it came out [mm], growth [mm/day]
     * @equation activeMm = length less the length on day 0 for the hair that stood there then
     * @source lab/hair/loose.js
     * @limits none
     */
    const at = day => {
      const now = stand.at(day), generation = now.generation[serial]
      return {generation, phase: phaseWords[now.phase[serial]], activeMm: now.length[serial] - (generation ? 0 : start.length[serial]), rate: rate(day)}
    }
    return {startMm: start.length[serial], rate: rate(this.settings.ageDays), at}
  }
  /** Gives the square a scalp at rest, or one from a stored state. Lost hairs stay lost as long as the holes are counted the same way.
   * @param {(object|null)} saved - result of `snapshot` in host.js, or null for rest [none]
   * @returns {undefined} fills living
   * @equation none, bookkeeping
   * @source host.js
   * @limits square-place
   */
  plant(saved = null) {
    const {living, stand, settings: s} = this, census = censusOf(s)
    if (!saved && this.census && census !== this.census) living.forget()
    this.census = census
    living.plant({strands: [], plots: [stand.plot], settings: s, gravity: this.generatedAt, saved})
  }
  /** Gives the square another skin, at rest. Some of its settings also move the holes.
   * @returns {undefined} changes stand and living
   * @equation none, bookkeeping
   * @source this file
   * @limits host-whole-move
   */
  reskin() {
    this.living.calm([])
    if (censusOf(this.settings) !== this.census) this.keepLost()
    this.crop(); this.plant(); this.replant(); this.rehang()
  }
  /** Puts every hair of this square back that came out, snapped or was cut.
   * @returns {undefined} one step to undo
   * @equation none, bookkeeping
   * @source `Simulation.putAllBack`
   * @limits none
   */
  putAllBack() {
    this.halt(); this.mark()
    this.living.calm([]); this.living.forget()
    this.released = this.released.filter(r => !r.cutMm)
    const {[this.census]: before, ...rest} = this.gone
    this.gone = rest
    if (before) this.crop()
    this.plant()
    if (before) this.replant()
    if (!this.currentHair()) this.hair = ''
    this.rehang()
  }
  /** Works out the skin round the middle of the square before a hand comes.
   * @returns {boolean} true when it did something; call it again until it returns false
   * @equation none, bookkeeping
   * @source `prepare` in index.js
   * @limits one window of fine skin serves the hairs within 14 mm; the corners of a larger square get theirs with the first pull
   */
  prepareNext() {
    const {living, stand} = this
    return !!living && !this.playing && !!stand && living.scalp.prepare(stand.plot.box.slice(0, 2), squareId)
  }

  /** How the skin has moved one hole.
   * @param {number} k - number of the hole [none]
   * @param {Float32Array} out - receives 7 numbers: movement of the hole [mm], turn of the skin there as a quaternion x, y, z, w [none]
   * @param {number} at - where in `out` [none]
   * @returns {boolean} false when nothing has moved there
   * @equation D = movement of the skin at the hole; turn = shortest one from the resting normal to that of the plane through the hole and two places 1 mm beside it, all three moved
   * @source `skinAt` in index.js
   * @limits square-ride
   */
  poreMove(k, out, at = 0) {
    const {scalp} = this.living, {position: P, normal: N, bend: B} = this.stand.records, j = 3 * k
    const p = [P[j], P[j + 1], P[j + 2]], n = [N[j], N[j + 1], N[j + 2]], a = across([B[j], B[j + 1], B[j + 2]], n), b = cross(n, a), d = [0, 0, 0], da = [0, 0, 0], db = [0, 0, 0]
    out[at] = out[at + 1] = out[at + 2] = out[at + 3] = out[at + 4] = out[at + 5] = 0; out[at + 6] = 1
    if (!scalp.moved || !scalp.skinAt(p, d)) return false
    scalp.skinAt([p[0] + a[0], p[1] + a[1], p[2] + a[2]], da); scalp.skinAt([p[0] + b[0], p[1] + b[1], p[2] + b[2]], db)
    const now = unit(cross([a[0] + da[0] - d[0], a[1] + da[1] - d[1], a[2] + da[2] - d[2]], [b[0] + db[0] - d[0], b[1] + db[1] - d[1], b[2] + db[2] - d[2]]))
    // Half way between both directions lies the axis of the turn, so this is a turn for any two that are not opposite.
    const w = 1 + n[0] * now[0] + n[1] * now[1] + n[2] * now[2], q = [...cross(n, now), w], size = hypot(...q)
    for (let c = 0; c < 3; c++) out[at + c] = d[c]
    for (let c = 0; c < 4; c++) out[at + 3 + c] = q[c] / size
    return true
  }
  /** The same for all holes, for the drawing.
   * @returns {(Float32Array|null)} 7 numbers per hole, or null while the skin is at rest [mm, none]
   * @equation see `poreMove`
   * @source this file
   * @limits square-ride
   */
  get pores() {
    const {stand, living} = this
    if (!living.scalp.moved) return null
    const out = new Float32Array(7 * stand.count)
    for (let k = 0; k < stand.count; k++) this.poreMove(k, out, 7 * k)
    return out
  }

  // ---- Single hairs ------------------------------------------------------------------

  /** Points of a standing hair as it is drawn now.
   * @param {number} k - number of the hair [none]
   * @param {number} last - number of the last point that is wanted [none]
   * @param {boolean} now - false for its place on skin at rest [none]
   * @returns {number[][]} points from the hole on [mm]
   * @equation hole + D + turn (p - hole), see `poreMove`
   * @source this file
   * @limits square-ride
   */
  lineOf(k, last = this.stand.steps, now = true) {
    const {points, steps} = this.stand, a = 3 * (steps + 1) * k, move = new Float32Array(7), moved = now && this.poreMove(k, move), q = move.subarray(3), out = [0, 0, 0]
    const line = []
    for (let j = a; j <= a + 3 * last; j += 3) {
      if (moved) turned(q, points[j] - points[a], points[j + 1] - points[a + 1], points[j + 2] - points[a + 2], out)
      line.push(moved ? [points[a] + move[0] + out[0], points[a + 1] + move[1] + out[1], points[a + 2] + move[2] + out[2]] : [points[j], points[j + 1], points[j + 2]])
    }
    return line
  }
  /** How many straight pieces of a hair stand on the skin.
   * @param {number} k - number of the hair [none]
   * @returns {number} all of them, less when it snapped or was cut, 0 for an empty hole [none]
   * @equation floor(pieces x length of the stub / length of the hair)
   * @source `fate` in host.js
   * @limits square-stub
   */
  standing(k) {
    const {stand, living} = this, fate = living.fate(hairId(stand.plot, k)), long = stand.lengths[k]
    if (!(long > 0)) return 0
    return fate ? floor(stand.steps * min(1, fate.stubMm / long)) : stand.steps // not a limit: a stub that has grown past the tip is the whole hair
  }
  /** Makes one hair of the square a hair of its own, in the place where it is drawn now.
   * @param {object} h - the square [none]
   * @param {number} serial - number of the hair [none]
   * @returns {object} released hair, see lab/individual.js; `shift` = movement of its hole with the skin, when there is any [mm]
   * @equation the drawn line, turned about the hole like the skin
   * @source lab/filament.js, this file
   * @limits none
   */
  loosen(h, serial) {
    const {stand, living, material, settings: s} = this, {records, generation} = stand, id = hairId(h, serial), head = this.head(), fate = living.fate(id), move = new Float32Array(7), out = [0, 0, 0]
    const normal = Array.from(records.normal.subarray(3 * serial, 3 * serial + 3)), diameterMm = sqrt(records.wide[serial] * records.thin[serial]) / 1000
    const state = makeFilament(this.lineOf(serial, stand.steps, false), normal, 0, filamentFlexure[material], diameterMm)
    const f = {id, owner: h.id, serial, diameterMm, paused: false, rate: this.lifeOf(h.id, serial).rate, generation: generation[serial], day: s.ageDays, material, state, patch: true}
    resetFilament(state, head)
    if (fate && !living.shorten(f, fate.stubMm)) throw Error('Nothing of this hair stands on the skin.')
    living.carry([f])
    if (this.poreMove(serial, move)) {
      const [p] = state.line
      for (const x of state.line.slice(1)) { turned(move.subarray(3), x[0] - p[0], x[1] - p[1], x[2] - p[2], out); for (let c = 0; c < 3; c++) x[c] = p[c] + out[c] }
    }
    resetFilament(state, movedHead(head, f.shift))
    return f
  }
  /** Carries released hairs over to another day or other settings, where they still exist.
   * @returns {undefined} changes released
   * @equation none, bookkeeping
   * @source this file
   * @limits square-over
   */
  replant() {
    if (!this.released.length) return
    const {stand, living} = this, next = []
    for (const {serial, generation, id} of this.released) {
      if (!(serial < stand.count) || !(stand.lengths[serial] > 0) || stand.generation[serial] !== generation || living.fate(id)?.state === 'out') continue
      try { next.push(this.loosen(stand.plot, serial)) } catch { /* It has become too short to hold. It stands with the others. */ }
    }
    if (next.length !== this.released.length) this.notice('A hair that was taken out no longer exists. Undo brings it back.')
    this.released = next
    if (!this.currentHair()) this.hair = ''
  }

  /** The hair that a pointer touches on the screen.
   * @param {object} pointer - pointer in head axes [see below]
   * @param {number[]} pointer.origin - where it starts [mm]
   * @param {number[]} pointer.direction - where it goes [none]
   * @param {object} reach - how exactly it points [see below]
   * @param {number} reach.tolerance - how far beside the pointer a hair may be [mm]
   * @param {number} reach.pixel - size of a pixel of the screen there [mm]
   * @returns {(object|null)} {h, kind, serial, index, f, pulled}: the square; 'root'; number of the hair, of its point nearest to the pointer [none]; the released hair when it is one already; null; null in all when there is no hair
   * @equation the hair with the best `fit` in front of the skin
   * @source drawn.js
   * @limits drawn-hidden, square-curve, square-cover
   */
  findHair({origin, direction}, {tolerance, pixel}) {
    const {stand, living} = this, {count, steps, points, balls, plot} = stand, size = hypot(...direction), way = direction.map(x => x / size)
    const sight = skinOnRay(living.scalp, {origin, direction: way}) + 1.5, out = new Set(this.released.map(r => r.serial)), move = new Float32Array(7), q = move.subarray(3), hit = {far: 0, along: 0, t: 0}, narrow = max(.04, pixel)
    let best = null, score = Infinity, beside = tolerance, a = [0, 0, 0], b = [0, 0, 0]
    /** Compares the piece between the places a and b with the best one so far.
     * @param {number} index - number of its end [none]
     * @param {object} found - {serial, f}: number of the hair, and the hair itself when it is out [none]
     * @returns {undefined} changes best, score and beside
     * @equation see `fit`
     * @source drawn.js
     * @limits square-cover
     */
    const look = (index, found) => {
      nearest(origin, way, a, b, hit)
      const value = fit(hit, pixel)
      if (hit.far > beside || !(hit.along > 0 && hit.along < sight) || !(value < score)) return
      score = value; best = {h: plot, kind: 'root', pulled: null, ...found, index: hit.t > .5 ? index : index - 1}
      // When the pointer covers a hair, another one can only win in front of it.
      if (hit.far <= narrow) beside = min(beside, narrow)
    }
    for (let k = 0; k < count; k++) {
      if (out.has(k)) continue
      const j = 3 * (steps + 1) * k, moved = this.poreMove(k, move)
      /** Where a place of this hair lies now.
       * @param {number} x - its place at rest [mm]
       * @param {number} y - the same [mm]
       * @param {number} z - the same [mm]
       * @param {number[]} to - receives the place [mm]
       * @returns {number[]} `to` [mm]
       * @equation see `poreMove`
       * @source this file
       * @limits square-ride
       */
      const place = (x, y, z, to) => {
        if (moved) { turned(q, x - points[j], y - points[j + 1], z - points[j + 2], to); to[0] += points[j] + move[0]; to[1] += points[j + 1] + move[1]; to[2] += points[j + 2] + move[2] } else { to[0] = x; to[1] = y; to[2] = z }
        return to
      }
      const [x, y, z] = place(balls[4 * k], balls[4 * k + 1], balls[4 * k + 2], a).map((v, c) => v - origin[c]), s = x * way[0] + y * way[1] + z * way[2]
      if (x * x + y * y + z * z - s * s > (balls[4 * k + 3] + beside) ** 2) continue
      const last = this.standing(k)
      if (!last) continue
      place(points[j], points[j + 1], points[j + 2], a)
      for (let i = 1; i <= last; i++) {
        place(points[j + 3 * i], points[j + 3 * i + 1], points[j + 3 * i + 2], b)
        look(i, {serial: k, f: null})
        const swap = a; a = b; b = swap
      }
    }
    for (const f of this.released) {
      const line = living.lineOf(f)
      for (let i = 1; i < line.length; i++) { a = line[i - 1]; b = line[i]; look(i, {serial: f.serial, f}) }
    }
    return best
  }
  /** The hair that `pullHair` would take, without touching it.
   * @param {object} ray - {origin, direction}: pointer in head axes [mm, none]
   * @param {number} tolerance - how far beside the pointer a hair may be [mm]
   * @param {number} pixel - size of a pixel of the screen at that distance [mm]
   * @returns {(object|null)} as `Simulation.hairAt`
   * @equation none, the search of `pullHair`
   * @source `findHair`
   * @limits as `findHair`
   */
  hairAt(ray, tolerance, pixel = 0) {
    const found = this.findHair(ray, {tolerance, pixel})
    if (!found) return null
    const {h, kind, serial, index, f} = found
    return {id: hairId(h, serial), kind, owner: h.id, serial, free: !!f, line: f ? this.living.lineOf(f) : this.lineOf(serial, this.standing(serial)), index}
  }
  /** Takes one hair out of the drawing, so that it can be looked at and pulled on its own. The one that was out before goes back among the others.
   * @param {number} serial - number of the hair, from 0 [none]
   * @returns {object} {id, serial, line}: name, number, points [none, mm]
   * @equation none, it puts the parts together
   * @source this file
   * @limits square-most
   */
  takeHair(serial) {
    const {stand} = this
    if (!Number.isInteger(serial) || serial < 0 || serial >= stand.count) throw Error('Choose a hair number from 1 to ' + stand.count + '.')
    this.halt()
    const id = hairId(stand.plot, serial)
    let f = this.released.find(r => r.id === id)
    if (!f) {
      if (!(stand.lengths[serial] > 0)) throw Error('This hole is empty at the moment. Move time forward for new growth.')
      if (this.living.fate(id)?.state === 'out') throw Error('This hair has come out. Its hole is empty.')
      f = this.loosen(stand.plot, serial)
      this.mark()
      this.released = [...this.others(), f]
    }
    this.hair = f.id
    this.touch('state', 'pose')
    return {id: f.id, serial, line: f.state.line}
  }
  /** Hairs that stay out of the drawing when another one is taken: none. The one before goes back among the others.
   * @returns {object[]} always an empty list [none]
   * @equation none
   * @source it stands in its own place by then, see `letGo` in lab/simulation.js
   * @limits square-most
   */
  others() { return [] }
  /** Takes the hair nearest to a pointer out of the drawing.
   * @param {object} ray - {origin, direction}: pointer in head axes [mm, none]
   * @param {number} tolerance - how far beside the pointer it may be [mm]
   * @returns {(object|null)} as `takeHair`, null when there is none
   * @equation none, the search of `pullHair`
   * @source `findHair`
   * @limits as `findHair`
   */
  pickHair(ray, tolerance) {
    const found = this.findHair(ray, {tolerance: max(.14, tolerance), pixel: 0})
    return found && this.takeHair(found.serial)
  }
  /** Where a hair runs, without freeing it.
   * @param {number} serial - number of the hair [none]
   * @returns {object} {id, serial, line, diameterMm, free}: name, number, points, width, whether it is out of the drawing [none, mm]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  showHair(serial) {
    const {stand, living} = this, id = hairId(stand.plot, serial), f = this.released.find(r => r.id === id), {wide, thin} = stand.records
    if (f) { this.hair = f.id; this.touch('state', 'pose') }
    return {id, serial, line: f ? living.lineOf(f) : this.lineOf(serial, this.standing(serial)), diameterMm: sqrt(wide[serial] * thin[serial]) / 1000, free: !!f}
  }
  /** Everything known about one hair of the square.
   * @param {number} serial - number of the hair; the nearest one that exists is used [none]
   * @returns {object} as `Simulation.hairReadings`: id, serial, total, phase, generation, rate, active, produced, shed, free, root, fate, and length, diameterMm, gripMm, material of a hair that is out [none, mm, mm/day]
   * @equation none, bookkeeping
   * @source `standOf`, `rootFacts` in host.js
   * @limits none of these numbers was measured on this hair, they are drawn from the measured spread between hairs
   */
  hairReadings(serial) {
    const {stand, living} = this, k = min(stand.count - 1, max(0, serial)), id = hairId(stand.plot, k), {at, startMm, rate} = this.lifeOf(squareId, k), now = at(this.settings.ageDays), f = this.released.find(r => r.id === id) // not a limit: a number beyond the last hair shows the last one
    const long = now.activeMm + (now.generation ? 0 : startMm)
    const out = {id, serial: k, total: stand.count, paused: false, rate, produced: now.activeMm, active: now.activeMm, length: long, phase: now.phase, generation: now.generation, shed: 0, free: !!f, root: living.rootFacts(squareId, k), fate: living.fate(id)}
    if (f) Object.assign(out, {length: materialLength(f), diameterMm: f.diameterMm, gripMm: f.state.lengths.slice(0, gripAt(f, this.gripPercent)).reduce((a, b) => a + b, 0), material: f.material})
    return out
  }
  /** The chosen hair as a file.
   * @returns {(object|undefined)} as `Simulation.hairRecord`; undefined when no hair is out
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  hairRecord() {
    const f = this.currentHair()
    return f && {version: 'LocLab.Fibre.1', units: 'mm', head: this.head(), day: this.settings.ageDays, production: this.lifeOf(squareId, f.serial).at(this.settings.ageDays), gripPercent: this.gripPercent, record: f}
  }
  /** Tells the screen something. The square is the only place, so its name is left out.
   * @param {string} text - sentence [none]
   * @param {string} kind - 'info' or 'warning' [none]
   * @returns {undefined} adds to notices
   * @equation none, wording
   * @source this file
   * @limits none
   */
  notice(text, kind = 'info') { super.notice(text.replaceAll(' of ' + squareId, ''), kind) }

  // ---- Time --------------------------------------------------------------------------

  /** Starts to write down what the hand does.
   * @returns {undefined} fills recording
   * @equation none, bookkeeping
   * @source `Simulation.record`
   * @limits none
   */
  record() {
    super.record()
    this.recording.format = motionFormat
  }
  /** Lets one step of 1/90 s pass, from nothing but the state of the case and its inputs. The same frames from the same start give the same end.
   * @param {Array} frame - result of `Simulation.inputs`, live or from a recording [mm, m/s2, none]
   * @returns {object[]} what gave in this step, see `take` in host.js [none]
   * @equation order: skin and roots under the present head, head, the hair in the hand and the others that are out, loose pieces
   * @source `Simulation.advance`, without locs
   * @limits square-single, square-rest, square-tent, square-gap
   */
  advance([p, q, , gravity, stiffness, damping, density, , hair, hand = null, piece = null, taken = null]) {
    const {living, released} = this, before = this.head()
    this.pinned = false
    Object.assign(this.settings, {gravity, stiffness, damping, density})
    if (taken && !released.some(r => r.id === taken.id)) released.push(structuredClone(taken))
    const lost = living.step({strands: [], head: before, gravity, hand, firm: 1, calm: true}, released)
    this.position.fromArray(p); this.rotation.fromArray(q)
    const head = this.head()
    living.carry(released)
    advanceReleased(released, [{id: squareId}], head, gravity, hair)
    living.fall({before, head, gravity, dt: step, hand: piece, touch: this.clearOf.bind(this)})
    return lost
  }
  /** Moves a round thing out of the head, as far as it is in it.
   * @param {number[]} x - its middle, changed in place [mm]
   * @param {number} r - its radius; 0 for a single hair in a hand [mm]
   * @returns {number} how deep it was in the skin, 0 when it did not touch it [mm]
   * @equation as `Simulation.clearOf`, on the whole head around the square
   * @source sim-engine.js
   * @limits none
   */
  clearOf(x, r = 0) {
    // Only the size of the head: the whole settings would be taken for a loc on a cut-out piece.
    const {width, depth} = this.settings
    return this.engine.touch([{width, depth}], x, r, this.facade)
  }

  // ---- Undo and saved cases -------------------------------------------------------------

  /** The case for one step back.
   * @param {string} label - what the step is called [none]
   * @returns {object} as `Simulation.entry`, with the lost hairs of earlier days
   * @equation none, bookkeeping
   * @source `Simulation.entry`
   * @limits none
   */
  entry(label = '') { return {...super.entry(label), gone: this.gone} }
  /** Puts such a case back.
   * @param {object} e - result of `entry` [none]
   * @returns {undefined} changes everything
   * @equation none, bookkeeping
   * @source `Simulation.bringBack`
   * @limits none
   */
  bringBack(e) {
    this.gone = e.gone
    super.bringBack(e)
  }

  /** The case as a file. `view` adds what only the screen knows.
   * @param {object} view - what only the screen knows [see below]
   * @param {object} view.camera - where the camera stands [none]
   * @param {string} view.display - what is on show, hair or roots [none]
   * @param {boolean} exact - true for a recording, which starts right here; false: a case whose clock runs for a hand goes on with that when it is opened [none]
   * @returns {object} plain data in the format `caseFormat` [none]
   * @equation none, bookkeeping
   * @source this file, `toJSON` in host.js
   * @limits standing hairs are not in it, they follow from the settings
   */
  snapshot({camera, display = 'hair'} = {}, exact = false) {
    const {settings, locks, edits, events, cuts, pair, scope, staticPose, generatedAt, changed, ticks, released, gone, hair, gripPercent, material, living, stand} = this
    return {version: caseFormat, settings: {...settings}, locks: [...locks], edits, ...(events.length ? {events} : {}), ...(cuts.length ? {cuts} : {}), pair: pair.slice(), scope, staticPose, generatedAt, changed, ticks, head: this.head(), camera, display,
      hairs: stand.count, released, ...(Object.keys(gone).length ? {gone} : {}), hairIdNow: this.currentHair() ? hair : '', gripPercent, material, scalp: living.toJSON(), ...(this.resting && !exact ? {settling: true} : {})}
  }
  /** Replaces the case with a saved one. Nothing changes if any part of the file fails its check.
   * @param {object} record - result of `snapshot` [none]
   * @returns {object} {camera, display}: the saved view [none]
   * @equation none, checking
   * @source this file
   * @limits square-file
   */
  restore(record) {
    check(record?.version === caseFormat, 'This file does not hold a square of scalp.')
    const {edits, locks, pair, events = [], cuts = []} = checkedCase(record), settings = this.checked(record.settings), {head, ticks, generatedAt, gripPercent = 100, material = 'illustrative', camera, display, gone = {}} = record
    checkGone(gone)
    const stand = this.standFor(settings, gone[censusOf(settings)] ?? [], events)
    /** Tells whether something is a list of so many usual numbers.
     * @param {*} a - what the file says [none]
     * @param {number} n - how many [none]
     * @returns {boolean} true when it is
     * @equation none, checking
     * @source this file
     * @limits square-file
     */
    const vector = (a, n) => Array.isArray(a) && a.length === n && a.every(x => Number.isFinite(x) && abs(x) <= 3000)
    check(vector(head?.position, 3) && vector(head.quaternion, 4) && abs(hypot(...head.quaternion) - 1) < 1e-6 && Number.isSafeInteger(ticks) && ticks >= 0 && Number.isFinite(generatedAt) && gripPercent >= 1 && gripPercent <= 100 && Object.hasOwn(filamentFlexure, material) && record.hairs === stand.count)
    checkOut(record.released, stand)
    const scalp = readHost(record.scalp), now = this.stand ? this.entry('Open file') : null
    this.halt()
    Object.assign(this, {settings, locks: new Set(locks), edits, events, cuts, pair: pair.slice(), selected: '', scope: ['unlocked', 'growth', 'seeds'].includes(record.scope) ? record.scope : 'unlocked', staticPose: !!record.staticPose, generatedAt, changed: !!record.changed,
      ticks, peaks: {}, carried: null, awaiting: null, inventory: [], archive: new Map(), probes: [], shift: [0, 0, 0], gone: structuredClone(gone), released: structuredClone(record.released), hair: record.hairIdNow || '', gripPercent, material})
    this.position.fromArray(head.position); this.rotation.fromArray(head.quaternion)
    this.targetPosition.copy(this.position); this.targetRotation.copy(this.rotation)
    this.crop(); this.pulled.clear()
    try { this.plant(scalp) } catch (error) {
      if (now) this.bringBack(now)
      throw error
    }
    if (now) { this.remember(now); this.future.length = 0 }
    if (!this.currentHair()) this.hair = ''
    this.publish(); this.measure(); this.noteOpened(); this.touch('state')
    if (record.settling) { this.stir(); this.runOut() }
    return {camera, display: ['hair', 'roots'].includes(display) ? display : 'hair'}
  }
}

/** Checks the lost hairs of a file.
 * @param {*} gone - what the file says [none]
 * @returns {undefined} throws when it is not a list of lost hairs for each square
 * @equation none, checking
 * @source this file
 * @limits at most 200 squares; whether a hole exists is not asked, a wrong number changes nothing
 */
function checkGone(gone) {
  check(gone && typeof gone === 'object' && !Array.isArray(gone) && Object.keys(gone).length <= 200)
  for (const [census, list] of Object.entries(gone)) {
    check(census.length < 400 && Array.isArray(list) && list.length <= 20000)
    for (const {serial, day, stubMm} of list) check(Number.isSafeInteger(serial) && serial >= 0 && Number.isFinite(day) && day >= 0 && (stubMm === null || Number.isFinite(stubMm) && stubMm >= 0))
  }
}
/** Checks the hairs of a file that were out of the drawing.
 * @param {*} list - what the file says [none]
 * @param {object} stand - result of `standOf` for the settings of the file [none]
 * @returns {undefined} throws when one of them cannot be a hair of this square
 * @equation every point of the resting shape within 0.00001 mm of the standing hair; a hair that was cut is its first part
 * @source `checkRecords` in lab/individual.js
 * @limits square-file
 */
function checkOut(list, stand) {
  check(Array.isArray(list) && list.length <= choices.most && new Set(list.map(r => r?.id)).size === list.length)
  for (const r of list) {
    const {serial, state, cutMm = null, shift = null} = r, {records: g, steps, points, lengths, generation} = stand
    check(Number.isInteger(serial) && serial >= 0 && serial < stand.count && r.id === hairId(stand.plot, serial) && r.owner === squareId && lengths[serial] > 0 && r.generation === generation[serial])
    check(Object.hasOwn(filamentFlexure, r.material) && validateFilament(state) && state.effectiveFlexure === filamentFlexure[r.material])
    check(abs(r.diameterMm - sqrt(g.wide[serial] * g.thin[serial]) / 1000) < 1e-9 && r.diameterMm === state.diameterMm)
    check(cutMm === null ? state.line.length === steps + 1 : Number.isFinite(cutMm) && cutMm > 0 && state.line.length <= steps + 1 && abs(materialLength(r) - cutMm) < 1e-6)
    check(shift === null || Array.isArray(shift) && shift.length === 3 && shift.every(x => Number.isFinite(x) && abs(x) < 60))
    const whole = cutMm === null ? state.rest.length : state.rest.length - 1
    for (let i = 0; i < whole; i++) for (let c = 0; c < 3; c++) check(abs(state.rest[i][c] - points[3 * ((steps + 1) * serial + i) + c]) < 1e-5)
  }
}

/** Says that there is no loc, instead of failing somewhere inside.
 * @returns {undefined} never, it throws a sentence for the screen
 * @equation none, wording
 * @source this file
 * @limits none
 */
function noLocs() { throw Error('There are no locs in this view.') }
for (const name of ['adjust', 'choose', 'contactSetup', 'crossingRecord', 'crossings', 'crownPair', 'growthOf', 'growthReport', 'growthSummary', 'hairsOf', 'isolate', 'matched', 'matchedFile', 'nextCrossing', 'part', 'settleContact', 'showCrossing', 'showPair', 'spread', 'takeSurface', 'traitsOf'])
  Square.prototype[name] = noLocs
