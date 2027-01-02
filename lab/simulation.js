// The whole simulator without a screen. One Simulation holds one case: its
// settings, the guides that support the locs, what has been pulled, released
// or set in motion, the trial plan and the undo history. Every action of the
// interface is a method here, so the same code runs in the app's background
// worker and in Node tests.
//
// The scalp gives way: `living` holds the skin, the roots and the hairs that
// were lost (lab/scalp/host.js). Without it the head is a hard shell and every
// number is what it was before the scalp existed.
//
// Nothing in this file touches the page or a renderer, and everything it
// hands out is plain data. Lengths are in mm, growth in days, motion in
// seconds and gravity in m/s². Positions are in the frame of the head.
import {Quaternion, Ray, Vector3} from 'three'
import {capacity, resolution} from './capacity.js'
import {clearance} from './clearance.js'
import {checkedAttachments, checkedPose, checkedSettings, checkedStudy, handsOf, sameValue, withoutPose} from './case-file.js'
import {followCrossing, layCrossing, pullCrossing} from './crossing.js'
import {eventsFor, makingInventory, plan, sectionsOf, shuffleSeed, ungrown, unusedRound, varied} from './design.js'
import {drawPlan, firstUnused, trialKey} from './draw-study.js'
import {filamentFlexure, poseFilament, resetFilament} from './filament.js'
import {advanceReleased, movedGuides, movedHead} from './filament-motion.js'
import {footprint, hairId, production, sectionLedger} from './follicles.js'
import {adjacent, evenly, gridKey, partition, sameLocs, shifts, withShares} from './grid.js'
import {closestHair, free, geometryFor, gripAt, materialLength, sample, trace} from './individual.js'
import {advance as moveProbes, anchor, makeProbes, poseTip} from './probes.js'
import {Parting} from './parting/session.js'
import {releasePose} from './release-pose.js'
import {fit, hairNow, hairUnder, movement, nearest, skinOnRay} from './scalp/drawn.js'
import {choices as handed, Host, moveHand, readHost, slideHand} from './scalp/host.js'
import {choices as fallen} from './scalp/pieces.js'
import {until} from './hair/care.js'
import {checkEvents} from './hair/events.js'
import {countedBy, grownTo, holesAt, livesOf, on as grown} from './hair/grown.js'
import {changes, checkNames, gridAt, missesLocs, told} from './hair/parting.js'
import {headOf, recordOf} from './hair/record.js'
import {tanglesOf} from './hair/tangles.js'
import {canHold, carrying, fixedBelow} from './hair/root-hairs.js'
import {keptAt} from './hair/areas.js'
import {hairBase, valuesOf} from './hair/settings.js'
import {summaryOf} from './hair/summary.js'
import {surfaceOfGrown} from './hair/surface.js'
import {neighboursOf} from './hair/ties.js'
import {choices as shears, inherit, scissorsAt, sectionOf, wholeOf} from './scalp/cut.js'
import {layBed} from './scalp/bed.js'
import {beyond, endOf, firstCut, giveBack, hairBelow, layDown, leftOf, lend, liesAt, motionOf, outlined, shares, stumpOf, tiesOf, trail} from './scalp/cuts.js'
import {rootHold} from './scalp/carry.js'
import {hanging, resting, restKeys} from './scalp/hang.js'
import {choices as scalpChoices} from './scalp/index.js'
import {blocksOf} from './scalp/regions.js'
import {choices as rodChoices, firmness, Rod, Rods, stiffPart} from './scalp/rods.js'
import {hasScalp, scalpBase, scalpKeys, scalpOf, withoutScalp} from './scalp/settings.js'
import {PulledHairs, readPulled} from './scalp/surface-pull.js'
import {coreOnRay, jointsOnRay, stretchOf, surfaceId, surfaceOf, surfaceUnder} from './scalp/surface.js'
import {appearanceOf, generatorVersion, sectionKey} from './section-key.js'
import {matchedRows, matchedTable} from './series.js'
import {base, bounds, crownPair, liveKeys, lockable, specs, stageCurls, stageDiameters, stageLengths, startingLocks, stock, withTwins} from './settings.js'
import {growthReport, looseTrend} from './timeline.js'
import {encode, frame, install, meeting} from './transport.js'

const {abs, ceil, floor, hypot, max, min, round} = Math
const centre = new Vector3(0, 8, 53), upright = new Quaternion()
const vec = a => new Vector3(...a)
const partActions = new Set(['scan', 'report', 'clear', 'placeAt', 'nextPlace', 'pairAt', 'indexOf', 'pull', 'bundle', 'dropGrips', 'gripsOf', 'group', 'record'])
const step = 1 / 90, recordLimit = 2700, runDown = [.5, 40], undoLimit = 40, keptInventories = 8, freeHairLimit = 32, keptShapes = 6, keptSurfaces = 4, keptMeetings = 12
// How far a loc in a file may stand beside its root [mm]. Files from the first days of 2027 can hold a loc whose last small step before it fell asleep was
// not written: at most 0.5 mm/s for 1/90 s, and the 0.02 mm that a root may move under a sleeping loc.
const besideRoot = .05
const holds = ['loc', 'twist', 'hair', 'press', 'piece']
// Kinds of hair, by their numbers in lab/strands.js.
const kindNames = ['root', 'wound', 'loose']

// The older locs are made one by one, so after day 0 the hairs of two neighbours run through each other until they have met.
const meets = s => !grown(s) && !!(s.cycling && s.arealRoots && s.coherentRoots) && s.ageDays > 0
// What comes later than today changes nothing yet.
const doneBy = (settings, events) => grown(settings) ? until(events, settings.ageDays) : []
// Goes through something that pauses without a pause.
function inOneGo(steps) { for (;;) { const {done, value} = steps.next(); if (done) return value } }

/** Everything that this file cuts, freezes or assumes about hands and the living scalp.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers the parts of this file that deal with the living scalp
 */
export const limits = [
  {id: 'case-one-hand', where: 'Simulation.hold', what: 'There is one hand at a time.', why: 'A pointer is one hand, and the scalp solves one place hair by hair.', effect: 'Holding a loc at its root with one hand while the other pulls cannot be tried yet.', evidence: 'derived'},
  {id: 'case-low-hold', where: 'Simulation.lowestHold, Simulation.hold', what: 'A hand that reaches for a loc closer to the skin than its root hairs have joined takes the loc right above that place: about 15 mm from the skin, in a loc made of its own hairs where 60 % of them have joined.', why: 'Below it there is no loc yet, only a tuft of root hairs. Fingers would hold those hairs one by one there, which cannot be simulated yet. A loc that was held there as one stiff piece stood on its own roots like a strut, and fell over when the hand came closer.', effect: 'A grab right at the skin holds the loc up to 15 mm further out. The loc does not jump, and the hand keeps its distance from it.', evidence: 'assumption'},
  {id: 'case-hair-alone', where: 'Simulation.pullHair', what: 'A hair from the scalp is on its own in the hand. It touches the skin and the other locs, but not the hairs of its own loc, and the loc does not hold it back.', why: 'How strongly a loc holds one of its hairs was never measured.', effect: 'In a real loc the pull at the root is smaller than the pull of the hand.', evidence: 'assumption'},
  {id: 'case-run-down', where: 'Simulation.runOut', what: 'When a hand has started the clock of a case that stood still, it runs on for half a second to forty seconds after the hand has opened, until skin and locs are at rest and loose hair has fallen.', why: 'Skin and hair need time to come back. After a hard pull the skin takes about half a minute.', effect: 'What still creeps then stops where it is and goes on when time runs again: 0.03 to 0.08 mm after a pull of one to thirteen seconds on a hair, see scalp-asleep in lab/scalp/index.js.', evidence: 'derived'},
  {id: 'case-still', where: 'Simulation.stir', what: 'In a case that stands still, time runs only for what a hand touches: the skin, the held loc or hair, and every loc that is pushed or taken along. All other locs keep the shape that they are drawn with, and the locs of a turned head hang as if it stood upright.', why: 'The case shows the locs as they were grown. Whoever wants them to hang and swing lets the case run.', effect: 'After a change of weight, stiffness or gravity a loc moves to its new balance only when it is touched or when the case runs.', evidence: 'derived'},
  {id: 'case-place', where: 'Simulation.comeHome, Simulation.poseOf', what: 'When something else interrupts a case that stands still while a loc is held or swings, skin and locs go to their places in one step. Undo steps and files have the locs there as well, and time runs on after they are opened until the skin is at rest.', why: 'Without time no loc can hang in the air.', effect: 'A loc jumps home when a setting is changed in the few seconds after a pull.', evidence: 'derived'},
  {id: 'case-spread', where: 'Simulation.spread, Simulation.settleContact', what: 'When both locs are drawn apart at once, the skin under them stays at rest. Locs that were drawn or pushed apart stay where they are as if clips held them, until a hand touches them or the case runs.', why: 'The scalp knows one hand at a time.', effect: 'The part looks a little wider than it would be on skin that gives way. The pull is a few hundredths of a newton.', evidence: 'assumption'},
  {id: 'case-turn-speed', where: 'Simulation.hands', what: 'A hand turns a loc by at most 6 radians per second.', why: 'A pointer can jump. A wrist cannot.', effect: 'After a jump the turn arrives a little later.', evidence: 'assumption'},
]

/** A force in words.
 * @param {number} n - force [N]
 * @returns {string} for example 41 g (0.40 N), in the order of every other place on the page
 * @equation 1 N = 101.97 gram-force
 * @source definition of the gram-force, 9.80665 m/s2
 * @limits none
 */
const force = n => {
  // A hair that was hardly held comes off almost by itself, not at 0.00 N.
  if (n < .005) return 'less than 0.01 N (1 g)'
  const grams = 101.97 * n
  return (grams < 1000 ? round(grams) + ' g' : (grams / 1000).toFixed(2) + ' kg') + ' (' + n.toFixed(2) + ' N)'
}

/** A hair as the interface calls it.
 * @param {string} id - name of a hair, as in R01.06/H0213 [none]
 * @returns {string} for example Hair 213 of R01.06, or Hair 124 on the surface of R01.06; any other name stays as it is
 * @equation none, wording
 * @source `hairId` in lab/follicles.js, `surfaceId` in lab/scalp/surface.js
 * @limits none
 */
const called = id => id.replace(/^(.+)\/H0*(\d+)$/, 'Hair $2 of $1').replace(/^(.+)\/S0*(\d+)$/, 'Hair $2 on the surface of $1')

export class Simulation {
  /** A case of its own.
   * @param {any} engine - the loc engine, `LabEngine` of sim-engine.js [none]
   * @param {string} workspace - 'head' for the whole head, 'pair' for two locs with all their hairs [none]
   * @param {{onStrands?: Function, scalp?: boolean}} options - onStrands(simulation) is told when there are new guides to draw; scalp: false gives the hard head of older versions, for comparisons [none]
   * @returns {undefined} call `open` next
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  constructor(engine, workspace = 'head', {onStrands, scalp = true} = {}) {
    this.engine = engine
    this.workspace = workspace
    this.independent = workspace === 'pair'
    this.onStrands = onStrands
    this.notices = []
    this.revision = {state: 0, strands: 0, pose: 0}

    // Skin, roots and lost hairs. `scalp: false` gives the hard head of older versions.
    this.living = scalp ? new Host({engine, hairs: h => this.hairsAtRest(h), life: (owner, serial) => this.lifeOf(owner, serial)}) : null
    this.census = ''
    this.drawnFrom = []
    this.stopping = null
    this.taken = null
    // Hairs that were pulled out of the surface of a loc, and the lists of all such hairs.
    this.pulled = new PulledHairs()
    this.surfaces = new Map()

    this.settings = this.dressed({...base, patch: this.independent})
    this.locks = this.usualLocks()
    this.edits = {}
    // What is done to the head on certain days, see lab/hair/events.js. Who takes notice of it: `heedsCare`.
    this.events = []
    this.touched = new WeakMap() // grown locs whose hairs a hand has taken today, see `handled`
    this.rooted = new WeakMap() // whether a hand can take hold of a grown loc, see `holdable`
    this.pair = crownPair.slice()
    this.selected = ''
    this.inventory = []
    this.strands = []
    // Locs that scissors went through. `cuts` has one entry {id, day, fromTipMm, part} for every cut of a loc on the head, the oldest first. `bodies` is what is left
    // of each loc of `strands`: the same guide where nothing was cut off. `loose` are the parts that came off and have not fallen out of the picture.
    this.cuts = []
    this.bodies = []
    this.loose = []
    this.generated = new Map()
    this.hairs = new Map()
    this.sections = []

    this.position = new Vector3(); this.rotation = new Quaternion()
    this.targetPosition = new Vector3(); this.targetRotation = new Quaternion()
    this.staticPose = true
    this.playing = false
    this.resting = false
    this.changed = false
    this.generatedAt = 9.81
    // Stiffness and weight with which the drawn locs are in balance.
    this.formedWith = {stiffness: base.stiffness, density: base.density}
    // Resting lines that came with a file and differ from the ones found here (Map of id → points), or null.
    this.rests = null
    // The guides that a preview showed last, until the case itself is laid anew, and the name of their case.
    this.glanced = null
    this.glancedKey = ''
    this.ticks = 0
    this.solver = null
    this.grip = null
    this.recording = null

    this.shift = [0, 0, 0]
    this.link = null
    this.probes = []
    this.archive = new Map()
    this.released = []
    this.hair = ''
    this.gripPercent = 100
    this.material = 'illustrative'
    this.lastCrossing = ''

    this.peaks = {}
    this.info = null
    this.carried = null
    this.awaiting = null
    this.meetings = new Map()
    this.beginning = null

    this.study = null
    this.scope = 'unlocked'
    this.parting = new Parting(() => ({s: this.settings, pair: this.owners(), edits: this.edits, released: this.released, changed: this.changed, playing: this.playing,
      geometry: () => this.owners().map(h => this.hairOf(h))}))
    this.baseline = null
    this.openedDraws = new Set()
    this.openedSeeds = new Set()

    this.past = []
    this.future = []
    // How many steps were made or taken back, so that an offer to undo ends with the next one.
    this.steps = 0
    // True for a file whose sharp bends are no longer generated that way.
    this.older = false
    // While somebody else grows the locs, `generate` only notes in `due` what it has to do, see `finish`.
    this.waits = false
    this.due = null
  }

  /** Build the first case.
   * @param {object} [change] - settings to start with, such as a day or a crop [as in lab/settings.js]
   * @param {Simulation|null} [other] - the case of another view, to open the same head here [none]
   * @returns {Simulation} this case
   * @equation none, bookkeeping
   * @source none
   * @limits none
   */
  open(change = {}, other = null) {
    if (other) this.take(other)
    this.settings = this.dressed(this.checked({...this.settings, ...withTwins(change), ...(this.independent ? {patch: true} : {})}))
    this.generate()
    return this
  }
  // The head of another view: its settings, locks, own values, chosen locs and what was done to it.
  take({settings, locks, edits, pair, care, cuts = []}) {
    this.settings = this.dressed({...settings, patch: this.settings.patch})
    this.locks = new Set(locks)
    this.edits = structuredClone(edits)
    // Locs of real hairs have their cuts in the list of care.
    this.cuts = grown(settings) ? [] : cuts.slice()
    this.events = care
    this.pair = pair.slice()
  }
  /** Show the head that was on screen in another view here as well. That is one step to undo. What is the same head already keeps its pose.
   * @param {Simulation} other - the case of the other view [none]
   * @returns {boolean} whether other guides had to be generated [none]
   * @equation none, bookkeeping
   * @source none
   * @limits none
   */
  adopt(other) {
    const next = this.dressed({...other.settings, patch: this.settings.patch})
    const {pair} = other, two = pair.every(id => this.pair.includes(id))
    if (sameValue(next, this.settings) && sameValue(other.edits, this.edits) && sameValue(other.care, this.care) && (grown(next) || sameValue(other.cuts ?? [], this.cuts)) && (two || !this.independent)) {
      this.locks = new Set(other.locks)
      if (!two) this.changePair(pair)
      this.touch('state')
      return false
    }
    this.halt(); this.mark()
    this.take(other)
    this.selected = ''
    this.regroupAll()
    this.generate()
    return true
  }

  // ---- What is where --------------------------------------------------------

  // The two locs at the crown that a new parting begins with.
  get homePair() { return crownPair }
  get active() { return this.pair.includes(this.selected) ? this.selected : this.pair[0] }
  get other() { return this.pair.find(id => id !== this.active) }
  find(id) { return this.inventory.find(h => h.id === id) }
  owners(pair = this.pair) { return pair.map(id => this.find(id)) }
  head() { return {position: this.position.toArray(), quaternion: this.rotation.toArray()} }
  // Every section of the head. The view with two locs makes only the hair of
  // those two, but any two neighbours can be chosen there.
  get cells() { return this.independent ? this.gridOf() : this.inventory }
  /** On how many sections of this head clippers keep the hair short, so that no loc stands there.
   * @returns {number} sections [none]
   * @equation none, `keptAt` in lab/hair/areas.js
   * @source this file
   * @limits 0 for locs of the older kind, which stand on the whole head
   */
  get short() { return this.cells.filter(h => this.clipped(h)).length }
  /** Do clippers keep the hair of this section short, so that no loc stands there?
   * @param {object} h - a section, with its `box` [rad]
   * @param {object} [s=this.settings] - full settings of the case it belongs to [none]
   * @returns {boolean} [none]
   * @equation none, `keptAt` in lab/hair/areas.js
   * @source this file
   * @limits never for locs of the older kind, which stand on the whole head
   */
  clipped(h, s = this.settings) { return grown(s) && !!s['hair.area'] && keptAt(valuesOf(s), h.box) > 0 }
  /** The sections of a head on the day of the case. They are those of the settings until something that was done parts it anew: a loc that was split, or new parts.
   * @param {object} [of] - settings, events and own values of single locs of a case; this case without it [none]
   * @returns {object[]} as `partition` in lab/grid.js gives them [rad, mm]
   * @equation none, `gridAt` in lab/hair/parting.js
   * @source this file
   * @limits locs of the older kind keep the parting of the settings
   */
  gridOf({settings, events, edits} = this) { const s = withShares(settings, edits); return grown(s) ? gridAt(s, events, s.ageDays) : partition(s) }
  /** The chosen locs after this head has gone to another day, or after the list of what is done to it has changed. After new parts the same name can mean another place.
   * @param {object} settings - settings then [as in lab/settings.js]
   * @param {object[]} events - list then [none]
   * @param {object} [edits] - own values of single locs then [none]
   * @returns {object} {pair, selected}: as they are when both locs of the pair still stand where they stood and share a border; otherwise the two locs at the crown, and none selected [none]
   * @equation a loc stands where it stood when the middle of its section lies within the old one of that name
   * @source this file
   * @limits when a loc is split, the half that keeps the name stays chosen
   */
  chosenThen(settings, events, edits = this.edits) {
    const {pair, selected} = this, old = this.gridOf(), now = this.gridOf({settings, events, edits}), at = (grid, id) => grid.find(c => c.id === id)
    const stays = id => {
      const a = at(old, id)?.box, b = at(now, id)?.box
      return !!b && (!a || abs(b[0] - a[0]) <= abs(a[2]) / 2 + 1e-9 && abs(b[1] - a[1]) <= a[3] / 2 + 1e-9)
    }
    return pair.every(stays) && adjacent(...pair.map(id => at(now, id))) ? {pair, selected: selected && stays(selected) ? selected : ''} : {pair: crownPair.slice(), selected: ''}
  }
  neighbours(id = this.active) {
    const {cells} = this, h = cells.find(o => o.id === id)
    return h ? cells.filter(o => adjacent(h, o)).map(o => o.id) : []
  }
  visibleHairs() { return this.released.filter(r => this.strands.some(h => h.id === r.owner)) }
  currentHair() { return this.visibleHairs().find(r => r.id === this.hair) }
  /** The single hair that is chosen, whether it comes from the scalp or from the surface of a loc.
   * @returns {string} its name, or an empty text [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get chosenHair() { return this.currentHair()?.id ?? (this.pulled.find(this.hair) ? this.hair : '') }
  /** All hairs that are out of their loc.
   * @returns {object[]} entries {id, kind, owner, serial, material, gone}: kind root, wound or loose; bending model, see `setHairMaterial`; out, snapped or cut when it is no longer whole [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get freed() {
    return [...this.released.map(r => ({id: r.id, kind: 'root', owner: r.owner, serial: r.serial, material: r.material, gone: this.living?.fate(r.id)?.state})),
      ...this.pulled.records.map(r => ({id: r.id, kind: kindNames[r.kind], owner: r.owner, serial: r.serial, material: 'illustrative', gone: r.snaps ? 'snapped' : r.parts.length ? undefined : 'out'}))]
  }
  /** The numbers for the screen.
   * @returns {(object|null)} as `readings` in lab/scalp/host.js, and `weightN`, what the whole loc weighs; for a part that was cut off also free: {loc, tied}, the names of its loc and of the locs that carry it because it has grown into them, and no pull at a root; for a hair from the surface of a loc: kind hair, its name, pull of the hand on it and what the pull does to it, and what the root of its loc does; null for a head that does not give way
   * @equation none, bookkeeping
   * @source lab/scalp/host.js, lab/scalp/surface-pull.js
   * @limits none; none of these numbers says what is good or bad for a person
   */
  get readings() {
    const {living, grip, pulled} = this
    if (!living) return null
    const now = {...living.readings, weightN: this.solver?.byId?.get(living.readings.loc)?.weighs?.[0] ?? 0}, part = this.partOf(grip)
    if (part) {
      // It hangs on nothing but the hand and the locs that it has grown into. No root of its own is pulled.
      const {solver} = this, pull = solver?.handOn(part.id)
      return {...now, kind: 'loc', loc: part.id, free: {loc: wholeOf(part).id, tied: solver?.holders(part.id, .0005) ?? []}, pullN: 0, handN: pull ? hypot(...pull.force) : 0, liftMm: 0, slideMm: 0, turnDeg: 0}
    }
    if (!grip?.surface) return now
    const own = pulled.readings(grip.id, grip.at, {h: this.find(pulled.find(grip.id)?.owner), settings: scalpOf(this.settings), pullN: pulled.pullN})
    return {...now, kind: 'hair', hair: grip.id, loc: own ? pulled.find(grip.id).owner : now.loc, pullN: pulled.pullN, peakN: pulled.peakN, ...(own ? {coilMm: own.coilMm, stretchMm: own.stretchMm, slipMm: own.slipMm} : {})}
  }
  get crossing() { return this.link?.record ?? null }

  // What the loc engine asks of the scalp. Undefined for a head that does not give way.
  get facade() { return this.living?.facade }

  /** Settings with everything that this kind of head needs.
   * @param {object} settings - settings of a case, with or without those of the scalp [as in lab/settings.js]
   * @returns {Object<string, (number|boolean)>} copy: with all scalp settings, missing ones at their usual value, or with none of them for a hard head
   * @equation none, bookkeeping
   * @source lab/scalp/settings.js
   * @limits none
   */
  dressed(settings) {
    const bare = withoutScalp(settings)
    if (!this.living) return bare
    for (const key of scalpKeys) bare[key] = settings[key] ?? scalpBase[key]
    // A case from before the growth engine keeps its hair: there the engine is off.
    for (const key in hairBase) bare[key] = settings[key] ?? hairBase[key]
    return bare
  }
  /** Settings that this view can work with. A view with settings of its own checks those here, too.
   * @param {object} settings - all settings of a case [as in lab/settings.js]
   * @returns {Object<string, (number|boolean)>} copy; throws a sentence for the screen when one of them is wrong
   * @equation none, checking
   * @source `checkedSettings` in lab/case-file.js
   * @limits none
   */
  checked(settings) { return checkedSettings(settings) }
  /** Locks of a new case.
   * @returns {Set} names of locked settings [none]
   * @equation none, bookkeeping
   * @source `startingLocks` in lab/settings.js
   * @limits settings-start-locks
   */
  usualLocks() { return new Set(this.living ? startingLocks : startingLocks.filter(key => !scalpKeys.includes(key))) }

  notice(text, kind = 'info') { this.notices.push({text, kind}) }
  takeNotices() { return this.notices.splice(0) }
  touch(...kinds) { for (const kind of kinds) this.revision[kind]++ }

  // ---- Generating the guides ------------------------------------------------

  // Guides are a pure function of the case, so the last few sets are kept.
  // Going back to one, by undo or by hand, returns it at once.
  // A glance is quicker: locs that hang start from the shape that was seen last. Only the last one is kept.
  drawn(...of) { return inOneGo(this.drawing(...of)) }
  /** The name of a case by everything that decides its guides.
   * @param {object} settings - settings of the case [as in lab/settings.js]
   * @param {object} edits - own values of single locs [as in `fields` of lab/design.js]
   * @param {(string[]|null)} pair - names of the two locs, for a view that shows only these [none]
   * @param {boolean} older - true for a file whose sharp bends are no longer generated that way [none]
   * @param {object[]} events - what is done to the head on certain days [as in lab/hair/events.js]
   * @returns {string} the same text for the same guides; the order of the settings does not count [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  caseKey(settings, edits, pair, older = false, events = []) {
    // The scalp moves the guides of a case. It does not change how they are made.
    const used = withoutScalp(settings)
    for (const key of ['patch', 'cross', 'slack', 'damping']) delete used[key]
    // Only locs that hang are laid with their own weight and stiffness, and the pair of older cases.
    if (settings.hangs || !this.independent) for (const key of ['stiffness', 'density']) delete used[key]
    if (settings.hangs) for (const key of restKeys(grown(settings))) if (key in settings) used[key] = settings[key]
    // Two locs can hang against the side of their piece, which is as deep as the scalp is thick.
    if (settings.hangs && this.independent && 'scalp.scalpThickness' in settings) used['scalp.scalpThickness'] = settings['scalp.scalpThickness']
    const done = doneBy(settings, events)
    return JSON.stringify([Object.entries(used).sort(), edits, this.independent ? pair : null, older, ...(done.length ? [done] : [])])
  }
  /** Makes the guides of a case. It pauses after every round in which its locs look for their place, so that somebody else can have the processor, or has enough of it: nothing has changed then.
   * @param {object} settings - as in `caseKey` [as named there]
   * @param {object} edits - as in `caseKey` [as named there]
   * @param {(string[]|null)} pair - as in `caseKey` [none]
   * @param {boolean} older - as in `caseKey` [none]
   * @param {object[]} events - as in `caseKey` [as named there]
   * @param {boolean} glance - true for a preview, which has to come quickly [none]
   * @returns {Generator<{share: number, locs: number}>} how far the locs are, see `settling`; at the end the guides [share, none, mm]
   * @equation see `hanging` in lab/scalp/hang.js
   * @source this file
   * @limits hang-own, hang-brief
   */
  *drawing(settings, edits, pair, older = false, events = [], glance = false) {
    const key = this.caseKey(settings, edits, pair, older, events), brief = glance && settings.hangs, byName = list => new Map(list.map(h => [h.id, h]))
    let inventory = this.generated.get(key)
    if (inventory) this.generated.delete(key)
    else {
      if (brief && this.glanced && this.glancedKey === key) return this.glanced
      const steps = makingInventory(this.engine, settings, edits, this.independent ? pair : null, older, doneBy(settings, events)), own = Object.keys(edits).length > 0
      let step, first = true
      while (!(step = steps.next()).done) {
        const [locs, options] = step.value
        // Where single locs have their own values, the others lie as they do without them. So only what has changed moves, and only that has to be drawn again.
        if (!brief) yield* this.settling(locs, options, own ? {among: byName(yield* this.drawing(options, {}, pair, older, events))} : {})
        // The locs of the first day, which come after those of the case, keep their drawn lines in a preview: it shows no hairs that are measured by them.
        else if (first) yield* this.settling(locs, options, {seen: byName(this.glanced ?? this.inventory)})
        first = false
      }
      inventory = step.value
      if (brief) { this.glancedKey = key; return this.glanced = inventory }
      while (this.generated.size >= keptInventories) this.generated.delete(this.generated.keys().next().value)
    }
    this.generated.set(key, inventory)
    return inventory
  }
  /** Lets fresh guides hang down to rest, round by round.
   * @param {object[]} locs - all guides of a case, as drawn; at the end they get new lines [mm]
   * @param {object} settings - settings of that case [as in lab/settings.js]
   * @param {object} [from] - where to begin: {seen} or {among}, guides by name, see `hanging` [mm]
   * @returns {Generator<{share: number, locs: number}>} part of the rounds that is done, and how many locs there are [share, none]
   * @equation see `hanging` in lab/scalp/hang.js
   * @source this file
   * @limits none
   */
  *settling(locs, settings, from = {}) {
    for (const share of hanging(locs, {engine: this.engine, settings, scalp: {...scalpOf(scalpBase), ...scalpOf(settings)}, stemOf: h => this.stemMm(h, settings), holdOf: h => this.holdOf(h, settings), ...from})) yield {share, locs: locs.length}
  }
  // The same in one go.
  lay = (...of) => inOneGo(this.settling(...of))
  /** Would an action have to lay locs at rest before it could show this case? That can take long, so whoever can wait does it before, see `laying`.
   * @param {object} of - settings, edits, pair, events and older of the case [see `caseKey`]
   * @returns {boolean} false when the guides are still there, and where nothing hangs: in files from before, and on a square of scalp [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  unlaid({settings, edits, pair, events, older = false}) { return !!settings.hangs && !older && this.owners().length > 0 && !this.generated.has(this.caseKey(settings, edits, pair, older, events)) }
  /** Makes the guides of such a case with pauses. The action that needs them finds them ready.
   * @param {object} of - as in `unlaid` [see `caseKey`]
   * @param {boolean} glance - as in `drawing` [none]
   * @returns {Generator<{share: number, locs: number}>} see `drawing` [share, none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  laying({settings, edits, pair, events, older = false}, glance = false) { return this.drawing(settings, edits, pair, older, events, glance) }
  /** Does a setting decide how the locs hang at rest, so that they have to be laid anew after a change of it?
   * @param {string} key - full name of the setting [none]
   * @returns {boolean} true for gravity and for what makes a loc stiffer or heavier; not while physics runs, when all of these act on the swinging locs [none]
   * @equation none, bookkeeping
   * @source `restKeys` in lab/scalp/hang.js
   * @limits hang-live
   */
  shapes(key) { return this.settings.hangs && this.inventory.length > 0 && restKeys(grown(this.settings)).includes(key) && !(liveKeys.includes(key) && this.playing && !this.resting) }
  // The same guides, back in the pose that they were generated in.
  guides(settings, edits, pair, older, events) {
    const inventory = this.drawn(settings, edits, pair, older, events)
    for (const h of inventory) {
      h.line = h.rest.map(p => p.slice())
      delete h.velocity; delete h.roll; delete h.feed
    }
    return inventory
  }

  /** Locs of a case that have to grow before its guides can be laid. Whoever grows them elsewhere tells their guides (`tell` in lab/hair/grown.js); otherwise they grow here, when the guides are laid.
   * @param {object} [of] - settings, edits, pair and events of the case; this case without it [none]
   * @returns {object[]} see `ungrown` in lab/design.js [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  ungrown({settings, edits, pair, events} = this) { return ungrown(settings, edits, this.independent ? pair : null, events) }
  /** The case that the next action brings, for actions that show another case at once: a look, a step back or forward, the baseline, a file. All others go through `generate`, which can wait.
   * @param {string} method - name of the action [none]
   * @param {Array} args - what it is called with [none]
   * @returns {object|null} settings, edits, pair and events of that case, and whether it is an older one; null when its guides are still there [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  coming(method, args = []) {
    if (method === 'look') return this.lookedAt(args[0])
    if (method === 'restore') {
      let found = null
      try { checkedPose(args[0], this.independent, (settings, edits, pair, older, events = []) => { found = {settings, edits, pair, events, older}; throw Error('enough') }) } catch { /* the action itself says what is wrong with a file */ }
      return found
    }
    const e = method === 'undo' ? this.past.at(-1) : method === 'redo' ? this.future.at(-1) : method === 'swapBaseline' ? this.baseline : null
    return e && !e.inventory ? {settings: {...e.settings, gravity: e.generatedAt, ...e.formedWith}, edits: e.edits, pair: e.due?.resetSections ? crownPair : e.pair, events: e.events ?? [], older: e.older} : null
  }
  /** The day on which growing was stopped becomes the day of the case that waits for its guides.
   * @param {number} day - that day [day]
   * @returns {undefined} changes the case; its guides are still missing
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  stayOn(day) {
    if (day === this.settings.ageDays) return
    const settings = {...this.settings, ageDays: day}
    Object.assign(this, this.chosenThen(settings, this.events), {settings})
  }
  /** Takes up the guides that `generate` was waiting for. While `waits` is on, a case whose locs still have to grow or to find their place at rest is only noted in `due`.
   * @param {number} [day] - day on which growing was stopped: the case stays on it [day]
   * @returns {undefined} changes the case
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  finish(day = this.settings.ageDays) {
    const {due, waits} = this
    if (!due) return
    this.stayOn(day)
    this.due = null; this.waits = false
    try { this.generate(due) } finally { this.waits = waits }
    if (due.play) this.play()
  }

  generate({resetSections = false} = {}) {
    // What an older change still had to do is done with this one.
    resetSections ||= !!this.due?.resetSections
    this.due = null
    // Where the chosen locs are no neighbours on this head, it has its first two again. On a head of another width a loc can be
    // split the other way, and a loc that was split or parted anew has no place among locs of the older kind.
    if (!resetSections) {
      const grid = this.gridOf(), [a, b] = this.pair.map(id => grid.find(c => c.id === id))
      resetSections = !a || !b || !adjacent(a, b)
    }
    // Hairs are known by the number of their hole in a loc. In a loc that was made of others the same number means another hole.
    const made = new Map(this.inventory.map(h => [h.id, h.was?.key]))
    const of = {settings: this.settings, edits: this.edits, pair: resetSections ? crownPair : this.pair, events: this.events}
    if (this.waits && (this.ungrown(of).length || this.unlaid(of))) { this.due = {resetSections}; return }
    this.carried = null
    // A square of scalp has no locs that could meet.
    this.awaiting = meets(this.settings) && this.owners().length ? {} : null
    if (this.settings.gravity !== 9.81) this.staticPose = false
    // On a living scalp the locs stand still in the place where they hang now.
    else if (this.living) this.staticPose = true
    this.halt()
    this.ticks = 0; this.shift = [0, 0, 0]; this.peaks = {}; this.changed = false
    this.generatedAt = this.settings.gravity
    this.formedWith = {stiffness: this.settings.stiffness, density: this.settings.density}
    if (this.independent) this.settings.patch = true
    this.older = false
    this.rests = this.glanced = null
    this.inventory = this.guides(this.settings, this.edits, of.pair, false, this.events)
    this.archive.clear()
    if (resetSections) { this.pair = crownPair.slice(); this.selected = '' }
    // Parts that came off locs belong to the moment, not to the head.
    this.bodies = this.loose = []
    this.crop()
    this.plant()
    this.replant(resetSections, id => made.has(id) && made.get(id) !== this.find(id)?.was?.key)
    this.probes = makeProbes(this.owners())
    anchor(this.probes, this.owners(), this.head())
    this.recall()
    this.publish()
    this.measure()
    this.touch('state')
  }

  // A crop shows the selected pair on its own piece of scalp. In the head
  // workspace the two guides keep the support they had on the full head.
  crop() {
    for (const h of this.inventory) { h.patch = false; delete h.patchBoxes }
    this.strands = this.settings.patch ? this.owners() : this.inventory
    if (this.settings.patch) for (const h of this.strands) { h.patch = true; h.patchBoxes = this.strands.map(t => t.box) }
    if (!this.strands.some(h => h.id === this.selected)) this.selected = ''
    if (!this.living) this.bodies = this.strands
  }

  // Hand the current pose to whoever draws it. Hair geometry is generated for
  // this pose. Motion that follows is shown relative to it.
  publish() {
    const appearance = appearanceOf(this.settings)
    this.drawnFrom = this.strands.map(h => this.basisOf(h))
    this.sections = this.drawnFrom.map(h => ({id: h.id, key: sectionKey(h, this.settings, appearance)}))
    this.link = this.settings.cross ? layCrossing(this.owners(), this.settings, this.shift) : null
    this.touch('strands', 'pose')
    this.onStrands?.(this)
  }

  // Only the drawing of X01 changes when it is bent or when its settings change.
  relink() {
    this.link = this.settings.cross ? layCrossing(this.owners(), this.settings, this.shift) : null
    this.touch('pose')
  }

  moved() {
    if (this.link) followCrossing(this.link, this.owners())
    this.touch('pose')
  }

  /** The guide that the hairs of a loc are made for: its present shape with its root at rest.
   * The skin moves the root of a loc. The drawing adds that movement afterwards.
   * @param {object} h - guide now [mm]
   * @returns {object} a copy that later steps do not change; the one that is on show when the shape is still the same [mm]
   * @equation see `basis` in lab/scalp/host.js; a loc that was cut is drawn from the shape in which the whole loc hung, and only led to where the rest of it is
   * @source this file
   * @limits differences below 0.000001 mm count as none, so that hairs are not made again after a pull that has left nothing behind
   */
  basisOf(h) {
    const now = this.bodyOf(h) !== h ? {...h, line: h.rest} : this.living?.basis(h) ?? h, shown = this.living && this.drawnFrom.find(b => b.id === h.id)
    if (shown && shown.rest === h.rest && shown.feed === h.feed && shown.patchBoxes === h.patchBoxes &&
      now.line.every((p, i) => p.every((x, k) => abs(x - shown.line[i][k]) < 1e-6))) return shown
    return {...now, line: now.line.map(p => p.slice()), _mat: h._mat, _start: h._start}
  }
  // The exact root hairs of one section in its current pose, seen from its root.
  hairOf(h) { return this.shapeOf(this.basisOf(h)) }
  keyOf(guide) { return sectionKey(guide, this.settings) + (this.settings.patch ? 'p' : 'h') }
  /** The root hairs for a guide in exactly this shape. The last few are kept.
   * @param {object} guide - guide with its root at rest [mm]
   * @returns {object} geometry of `rootedFibres` in lab/groom.js [mm]
   * @equation none, bookkeeping
   * @source lab/individual.js
   * @limits none
   */
  shapeOf(guide) {
    const key = this.keyOf(guide)
    let g = this.hairs.get(key)
    if (g) this.hairs.delete(key)
    else {
      g = geometryFor(guide, this.settings, this.settings.patch)
      while (this.hairs.size >= keptShapes) this.hairs.delete(this.hairs.keys().next().value)
    }
    this.hairs.set(key, g)
    return g
  }

  /** The hairs on the surface of a loc for a guide in exactly this shape. The last few lists are kept.
   * @param {object} guide - guide with its root at rest, one of `drawnFrom` [mm]
   * @returns {object} result of `surfaceOf` in lab/scalp/surface.js, for a loc of real hairs that of `surfaceOfGrown` in lab/hair/surface.js [mm]
   * @equation none, bookkeeping
   * @source lab/scalp/surface.js, lab/hair/surface.js
   * @limits none
   */
  surfaceFor(guide) {
    const key = this.keyOf(guide)
    let list = this.surfaces.get(key)
    if (list) this.surfaces.delete(key)
    else {
      list = (grown(this.settings) ? surfaceOfGrown : surfaceOf)(guide, this.settings)
      while (this.surfaces.size >= keptSurfaces) this.surfaces.delete(this.surfaces.keys().next().value)
    }
    this.surfaces.set(key, list)
    return list
  }

  // ---- Locs that were cut ---------------------------------------------------

  /** What cuts have left of a loc on the head.
   * @param {object} h - guide of a loc on show [mm]
   * @returns {object} guide of that part, or `h` itself when nothing was cut off [mm]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  bodyOf(h) { return this.bodies[this.strands.indexOf(h)] ?? h }
  /** Everything that has weight and that something else can touch.
   * @returns {object[]} what is left of the locs on show, then the parts that were cut off [mm]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get allBodies() { return this.loose.length ? [...this.bodies, ...this.loose] : this.bodies }
  // The same with their ends exactly at the cuts, for everything that only asks where hair is.
  get outlines() { return this.cuts.length || this.loose.length ? this.allBodies.map(outlined) : this.bodies }
  /** What a loc is made of and stands on, for everything that looks for the rest of a part of it.
   * @param {object} h - guide of the whole loc [mm]
   * @param {object} [scalp] - living scalp on which it stands; the one of this case without it [none]
   * @returns {object} options of `sectionOf` in lab/scalp/cut.js [as named there]
   * @equation none, bookkeeping
   * @source this file
   * @limits in the head view a loc finds its rest on the whole head, also while only the pair is on show
   */
  makeup(h, scalp = this.living.scalp) {
    return {base: {gravity: this.generatedAt, ...this.formedWith}, scalp: scalpOf(this.settings), stemMm: this.stemMm(h), stand: t => scalp.standOf(t), ground: this.bareGround(h), hold: this.holdOf(h), bed: this.bedOf(h), others: () => this.inventory.filter(t => t !== h).map(t => { const rod = new Rod(t, this.stemMm(t)); rod.plant(this.holdOf(t)); return rod })}
  }
  // The part without a root that this hand holds, if it holds one.
  partOf(grip) { return grip?.kind === 'loc' && this.loose.find(h => h.id === grip.id) || null }
  /** Cuts through a whole loc. What stays on the head springs up and hangs on. The other part falls, or stays in the hand that holds it there.
   * @param {object} at - where
   * @param {string} at.id - name of the loc, or of a part that came off one [none]
   * @param {number} at.arcMm - how far from the skin, along the whole loc as if nothing had ever been cut off it [mm]
   * @returns {(object|null)} {forceN, arcMm, part}: force at the scissors [N]; place of the cut [mm]; name of the part that came off [none]; null when it cannot be cut there, with a sentence for the person
   * @equation none, it puts the parts together
   * @source lab/scalp/cut.js, `cut` in lab/scalp/index.js
   * @limits cuts-first, cut-least, cut-hold
   */
  cutLoc({id, arcMm}) {
    if (!this.living) { this.notice('On a hard head locs cannot be cut. “Living scalp” in the Head card has to be on.'); return null }
    if (!Number.isFinite(arcMm)) throw Error('Cut at ' + arcMm + ' mm')
    const part = this.loose.find(h => h.id === id), whole = part ? wholeOf(part) : this.strands.find(h => h.id === id)
    if (!whole) return null
    const {cut: [from, to] = [0, whole.L]} = part ?? this.bodyOf(whole), low = part ? from + shears.least : firstCut(whole, this.stemMm(whole)), high = to - shears.least
    if (!(arcMm >= low && arcMm <= high)) {
      this.notice(high < low ? whole.id + ' is too short to be cut again.' : 'A whole loc can be cut from ' + low.toFixed(0) + ' to ' + high.toFixed(0) + ' mm from the skin. Closer to the skin its hairs are not one loc yet.')
      return null
    }
    // In the list of care a cut counts in whole millimetres from the end.
    const near = whole.L - round(whole.L - arcMm)
    if (near >= low && near <= high) arcMm = near
    this.settleGrowth(); this.mark()
    // A hand that holds only a hair that goes with the cut part is empty then.
    const starts = !this.playing || !!this.stopping || !!this.grip?.starts
    this.stir()
    const known = [...this.cuts.map(c => c.part), ...this.loose.map(h => h.id)].filter(name => name.startsWith(whole.id + '#')).map(name => +name.slice(whole.id.length + 1))
    this.cutting = {id, arcMm, part: whole.id + '#' + (1 + max(0, ...known))}
    const {forceN, lower} = this.sever(this.cutting), {grip} = this
    if (grip && (grip.kind === 'loc' || grip.kind === 'twist') && grip.id === id) {
      // The fingers stay where they are on the loc.
      const joint = grip.index + (part?.skip ?? 0), off = joint * whole.L / (whole.line.length - 1) > arcMm // not a limit: a loc on the head begins at its root
      if (off) Object.assign(grip, {kind: 'loc', id: lower.id, index: joint - lower.skip})
    }
    this.integrate()
    if (starts && !this.grip) this.runOut()
    this.touch('state')
    return {forceN, arcMm, part: lower.id}
  }
  /** What a cut does at that moment: nothing moves, but from now on there are two parts.
   * @param {object} cut - what is cut
   * @param {string} cut.id - name of the loc or of the part [none]
   * @param {number} cut.arcMm - as in `cutLoc` [mm]
   * @param {string} cut.part - name of the part that comes off [none]
   * @returns {object} {forceN, lower}: force at the scissors [N]; guide of the part that came off [mm]
   * @equation both parts keep place, speed and twist of every piece
   * @source `recut` in lab/scalp/index.js, `inherit` in lab/scalp/cut.js
   * @limits cut-hold, cut-skin
   */
  sever({id, arcMm, part: name}) {
    // From here on the solver knows no more than a case that is opened from this state, so a replay does the same.
    this.pin()
    const {living, pulled, solver: old, resting} = this, {scalp} = living, held = this.loose.find(h => h.id === id), whole = held ? wholeOf(held) : this.find(id), body = held ?? this.bodyOf(whole)
    const [from, to] = body.cut ?? [0, whole.L], options = this.makeup(whole), hand = (held ? held.hand : this.facade.handOf(id))?.slice()
    // The scalp only notes what comes off the head.
    const forceN = held ? scissorsAt(whole, arcMm, scalp.restDensity) : scalp.cut({kind: 'loc', loc: id, arcMm}).forceN
    let upper, left = arcMm
    if (held) upper = sectionOf(whole, [from, arcMm], options, id)
    else {
      if (shares(body)) giveBack(body)
      this.cuts = [...this.cuts, {id, day: this.settings.ageDays, fromTipMm: whole.L - arcMm, part: name}]
      left = leftOf(whole, this.cuts, this.settings.ageDays, this.stemMm(whole))
      upper = stumpOf(whole, left, options)
      // Pulled hairs of its surface go with the part that comes off, and lie on it where they were drawn.
      const end = endOf(upper), off = pulled.records.filter(r => r.owner === id && max(r.from, r.to) > end)
      if (off.length) {
        if (this.grip?.surface && off.some(r => r.id === this.grip.id)) this.grip = null
        for (const r of off) pulled.put(r.id)
        if (off.some(r => r.id === this.hair)) this.hair = ''
        this.notice(off.length + (off.length > 1 ? ' pulled hairs' : ' pulled hair') + ' on the surface of ' + id + ' went with the part that was cut off.')
      }
    }
    const lower = sectionOf(whole, [left, to], options, name), line = held ? held.line : whole.line, {velocity} = held ?? whole, before = held?.skip ?? 0 // not a limit: a loc on the head begins at its root
    const take = h => {
      const a = h.skip - before, b = a + h.rest.length
      h.line = line.slice(a, b).map(p => p.slice())
      if (velocity) h.velocity = velocity.slice(3 * a, 3 * b)
      if (hand) h.hand = hand.slice()
    }
    take(lower)
    if (held) take(upper)
    else {
      lend(upper)
      this.bodies = this.bodies.map(h => h === body ? upper : h)
      scalp.recut(id, upper)
    }
    delete upper.roll
    this.loose = [...this.loose.flatMap(h => h === held ? [upper] : [h]), lower]
    const solver = this.solver = this.rods(), was = old.byId.get(id)
    solver.still = resting; solver.upright = resting && this.staticPose
    solver.reset(this.position.toArray(), this.rotation.toArray(), !resting)
    for (const h of [upper, lower]) {
      const rod = solver.byId.get(h.id)
      if (!rod.awake) solver.wake(rod)
      inherit(rod, was, h.skip - before)
    }
    solver.checkpoint()
    this.trail()
    this.touch('strands', 'pose')
    this.onStrands?.(this)
    return {forceN, lower}
  }
  /** Parts that have fallen out of the picture are gone.
   * @returns {undefined} changes loose and the solver
   * @equation every joint lies lower than `choices.low` of lab/scalp/pieces.js, in the axes of the head, and no hand holds the part
   * @source this file
   * @limits piece-gone
   */
  dropLoose() {
    const gone = this.loose.filter(h => !this.solver.byId.get(h.id).hand && h.line.every(p => p[2] < fallen.low))
    if (!gone.length) return
    for (const h of gone) this.solver.dismiss(h.id)
    this.loose = this.loose.filter(h => !gone.includes(h))
    this.touch('strands', 'pose')
    this.onStrands?.(this)
  }
  /** A part without a root as a file or a step of undo keeps it.
   * @returns {object[]} entries {id, of, cut, line, velocity, roll, spin, hand}: names [none]; from where to where along the whole loc [mm]; joints and their speed [mm, mm/s]; twist of its pieces [rad]; turn about itself [rad/s]; place of the hand that holds it [mm]. In a case that stands still only parts that lie on something: one that falls has no place
   * @equation none, bookkeeping
   * @source this file
   * @limits case-place
   */
  keptParts(exact = false) {
    const lies = h => exact || !this.resting || !this.solver.byId.get(h.id).awake
    return this.loose.filter(lies).map(({id, cut, line, velocity, roll, spin, hand, ...h}) => structuredClone({id, of: h.of ?? id.slice(0, id.lastIndexOf('#')), cut, line, ...(velocity ? {velocity} : {}), ...(roll ? {roll} : {}), ...(spin ? {spin} : {}), ...(hand ? {hand} : {})}))
  }
  // The same parts again, from what was kept.
  bringParts(kept = []) {
    this.loose = kept.map(({id, of, cut, ...state}) => { const whole = this.find(of); return Object.assign(sectionOf(whole, cut, this.makeup(whole), id), structuredClone(state)) })
  }
  // Brings skin, roots and the locs on them back to rest at once. True when anything had moved.
  calm(bodies = this.bodies) {
    const moved = this.living.calm(bodies)
    if (moved) this.trail(bodies)
    return moved
  }
  // The joints beyond a cut belong to nothing any more. They go along, so that the hairs keep their direction up to the cut.
  trail(bodies = this.bodies) { if (this.cuts.length) for (const h of bodies) trail(h) }

  // ---- The living scalp -----------------------------------------------------

  /** The root hairs of a loc as the scalp wants to know them.
   * @param {object} h - guide of the loc [mm]
   * @returns {object} {points, stride, steps, lengths, loose, generation, phaseOf, holes, hold}, see `drawn` in lab/scalp/index.js; hold = how the loc holds every hair, only where the growth engine knows it [mm, none, N]
   * @equation lengths = sum of the distances between the points, where the generator does not tell them
   * @source lab/groom.js for the paths, lab/follicles.js for the phase of each hair
   * @limits without growth cycles every hair is the first of its pore, and the scalp draws which ones rest
   */
  hairsAtRest(h) {
    const s = this.settings, g = this.shapeOf({...h, line: h.rest, _mat: h._mat, _start: h._start})
    const {N, hairs, packed, freeMask, lengths} = g.userData, points = g.attributes.position.array, stride = packed ? 3 : 6
    const long = s.arealRoots ? lengths : Float64Array.from({length: hairs}, (_, k) => {
      let sum = 0
      for (let i = 1, j = (k * (N + 1) + 1) * stride; i <= N; i++, j += stride) sum += hypot(points[j] - points[j - stride], points[j + 1] - points[j + 1 - stride], points[j + 2] - points[j + 2 - stride])
      return sum
    })
    if (grown(s)) {
      // The clock of the growth engine knows what every hair does. A pore without a hair has no phase.
      const life = livesOf(h, s, hairs)
      return {...carrying(g), stride, steps: N, generation: Int32Array.from({length: hairs}, (_, k) => max(0, life(k).generation)),
        phaseOf: (k, day) => { const {stage} = life(k, day); return stage < 4 ? {phase: stage, settled: true} : null }, holes: more => holesAt(h.box, s, more)}
    }
    return {points, stride, steps: N, lengths: long, loose: freeMask,
      generation: s.cycling ? Int32Array.from({length: hairs}, (_, k) => production(s, h, k).generation ?? 0) : null,
      phaseOf: s.cycling ? (k, day) => production({...s, ageDays: day}, h, k).phase : null}
  }
  /** The life of one hair as if nobody had ever touched it.
   * @param {string} owner - name of the loc [none]
   * @param {number} serial - number of the hair in it, from 0 [none]
   * @returns {(object|null)} {at, startMm, rate}: at(day) -> {generation, phase, activeMm, rate}; length on day 0, null because the generator does not tell it; usual growth [mm, mm/day]; null when there is no such hair
   * @equation see `production` in lab/follicles.js
   * @source lab/follicles.js
   * @limits none
   */
  lifeOf(owner, serial) {
    const h = this.find(owner), s = this.settings
    if (!h || serial >= footprint(h, s).hairs) return null
    if (grown(s)) {
      // How long the hair is today is known: it may have been cut before. Other days follow from its growth.
      const life = livesOf(h, s, footprint(h, s).hairs), now = life(serial), long = grownTo(h, s, footprint(h, s).hairs).loc.lengthOf(serial)
      return {startMm: 0, rate: now.rate || null, at: day => {
        const p = life(serial, day), same = p.generation === now.generation
        return {generation: max(0, p.generation), phase: p.phase, activeMm: p.phase === 'empty' ? 0 : same ? max(0, long + p.activeMm - now.activeMm) : p.activeMm, rate: p.rate}
      }}
    }
    return {startMm: null, rate: s.rate, at: day => {
      const p = production({...s, ageDays: day}, h, serial)
      return {generation: p.generation ?? 0, phase: p.phase ?? 'anagen', activeMm: p.activeMm ?? p.produced, rate: p.rate}
    }}
  }
  /** Gives the locs on show a scalp at rest, or one from a stored state. Lost hairs stay lost as long as the hairs are counted the same way.
   * @param {(object|null)} saved - result of `snapshot` in lab/scalp/host.js, or null for rest [none]
   * @param {boolean} stays - true when every loc lies where it has to be, as after undo or from a file [none]
   * @returns {boolean} true when locs that were cut were laid to another rest; fills living and bodies
   * @equation a loc that hung at the rest of the part that it was hangs at the rest of the part that it is now
   * @source lab/scalp/host.js, lab/scalp/cuts.js
   * @limits a hair is known by its number in its loc; another seed, grid or density counts them anew and forgets the lost ones, and so does a day on which the head was parted anew
   */
  plant(saved = null, stays = !!saved) {
    const {living, settings: s, strands} = this
    if (!living) { this.bodies = strands; return false }
    const census = JSON.stringify([s.seed, gridKey(withShares(s, this.edits)), s.fibreDensity, s.arealRoots, ...(grown(s) ? [...countedBy(s), until(this.events, s.ageDays).filter(changes)] : [])])
    if (!saved && this.census && census !== this.census) living.forget()
    this.census = census
    const options = {strands, settings: s, gravity: this.generatedAt, density: this.formedWith.density, saved, stemOf: h => stiffPart(h.rest, this.stemMm(h)).arc, borne: h => this.bedOf(h)?.support ?? null}
    const old = this.bodies, was = h => old.find(body => wholeOf(body) === h) ?? h
    for (const h of old) if (shares(h)) giveBack(h)
    if (!this.cuts.length && old.every(h => wholeOf(h) === h)) { living.plant(options); this.bodies = strands; return false }
    const home = new Set(stays ? [] : strands.filter(h => liesAt(h.line, was(h).rest)))
    this.bodies = living.plant({...options, reach: (h, scalp) => { const left = leftOf(h, this.cuts, s.ageDays, this.stemMm(h)); return left < h.L ? stumpOf(h, left, this.makeup(h, scalp)) : h }})
    let laid = false
    strands.forEach((h, k) => {
      const now = this.bodies[k], before = was(h)
      if (now !== h) lend(now)
      if (now !== before && home.has(h)) { layDown(now); laid = true }
    })
    return laid
  }
  /** Length of the first part of a loc, which moves with its neck as one body.
   * @param {object} h - guide of the loc [mm]
   * @param {object} [s] - settings of the case that the guide belongs to; those of this case without it [as in lab/settings.js]
   * @returns {number} length along the loc [mm]
   * @equation outgrowth of the first day + `stem` of lab/scalp/rods.js; of a loc made of its own hairs the part in which 95 % of its root hairs end, but of one that was made one with others only the part before it comes to them: there the roots of all hold each other like the legs of a tripod, and from there on the body hangs by its own weight and stiffness
   * @source lab/scalp/rods.js, lab/hair/root-hairs.js
   * @limits rod-stem
   */
  stemMm(h, s = this.settings) { const whole = wholeOf(h); return grown(s) ? min(fixedBelow(whole, s, scalpChoices.reach), whole.part?.from ?? Infinity) : s.growth + rodChoices.stem }
  /** How firmly the root hairs of a loc hold its stem, and about which point of it they let it turn.
   * @param {object} h - guide of the loc [mm]
   * @param {object} [s] - settings of the case that the guide belongs to; those of this case without it [as in lab/settings.js]
   * @returns {(object|null)} {at, tip, spin}, or null for stubble, see `rootHold` in lab/scalp/carry.js [mm, N mm/rad]
   * @equation see `rootHold`, with the number of hairs that stand in its plot
   * @source lab/scalp/carry.js, `footprint` in lab/follicles.js
   * @limits rod-root
   */
  holdOf(h, s = this.settings) { return rootHold({hairs: footprint(wholeOf(h), s).hairs, stem: this.stemMm(h, s), own: grown(s)}, {...scalpOf(scalpBase), ...scalpOf(s)}) }
  /** What carries a loc while it lies at rest: the head, and the locs beside and below it.
   * @param {object} h - guide of the loc [mm]
   * @returns {(object|null)} {support, rests, skin}, see `layBed` in lab/scalp/bed.js; null for a loc that was cut, for one whose stem stands still, and for all locs of a case in which they do not hang [N, mm]
   * @equation see `layBed`, for all locs that were laid together, under the weight that they had then. Worked out once and kept with the guides, hidden
   * @source lab/scalp/bed.js
   * @limits bed-fit, bed-place
   */
  bedOf(h) {
    const {settings: now, inventory} = this
    if (now.hangs && !Object.hasOwn(h, '_bed') && inventory.includes(h)) {
      const base = {gravity: this.generatedAt, ...this.formedWith}, settings = {...now, ...base}
      const {beds} = layBed(new Rods({strands: inventory, settings, base, scalp: scalpOf(now), ground: this.bareGround(h, inventory.reduce((sum, t) => sum + 2 * t.line.length, 0)), stemOf: t => this.stemMm(t), holdOf: t => this.holdOf(t)}))
      for (const t of inventory) Object.defineProperty(t, '_bed', {value: beds.get(t) ?? null, configurable: true}) // not a limit: see above
    }
    return now.hangs ? h._bed ?? null : null // not a limit: see above
  }
  /** The head, or the two pieces of it that are on show, before anybody has moved its skin.
   * @param {object} h - guide of one of the locs [mm]
   * @param {number} [places] - how many places of locs are asked for, see `ground` in lab/sim-engine.js [none]
   * @returns {object} skin contact, result of `ground` in lab/sim-engine.js [none]
   * @equation none, bookkeeping
   * @source lab/sim-engine.js
   * @limits in the head view a loc finds its rest on the whole head, also while only the pair is on show
   */
  bareGround(h, places = 0) {
    const {engine, strands, independent} = this
    return independent ? engine.ground(strands, null, places, blocksOf(strands, scalpOf(this.settings))) : engine.ground([{width: h.width, depth: h.depth}], null, places)
  }
  /** The lowest joint of a loc at which a hand can hold the loc itself.
   * @param {object} h - guide of the loc [mm]
   * @returns {number} number of the joint [none]
   * @equation last joint of the part that moves with the neck; of a loc made of its own hairs the first joint above the height at which 60 % of its root hairs have joined, if that is lower
   * @source this file
   * @limits case-low-hold
   */
  lowestHold(h) {
    const {settings: s} = this, {stem} = stiffPart(h.rest, this.stemMm(h))
    return grown(s) ? min(stem, ceil(fixedBelow(wholeOf(h), s, .6) * (h.rest.length - 1) / h.L)) : stem
  }
  /** What the scalp has to bear now: the locs on show, the head, and what the locs weigh.
   * @returns {object} {strands, head, gravity, density, firm}, see `step` in lab/scalp/index.js [mm, none, m/s2, kg/m3, ratio]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get bearing() {
    const {gravity, density, stiffness} = this.settings
    return {strands: this.bodies, head: this.head(), gravity, density, firm: firmness(stiffness)}
  }
  /** Shows the pair on its pieces of scalp, or the whole head. The skin goes back to rest first when other locs come into view.
   * @returns {undefined} changes strands and living
   * @equation none, bookkeeping
   * @source this file
   * @limits host-whole-move
   */
  recrop() {
    const before = this.strands, {bodies} = this
    this.crop()
    if (!this.living || before.length === this.strands.length && before.every((h, i) => h === this.strands[i])) return
    this.calm(bodies)
    this.plant()
  }
  /** Gives the same locs another skin, at rest.
   * @returns {undefined} changes living, and the locs if the skin had moved
   * @equation none, bookkeeping
   * @source this file
   * @limits host-whole-move
   */
  reskin() {
    const moved = this.calm(), laid = this.plant()
    if (moved || laid) this.rehang(); else { this.measure(); this.touch('state') }
  }
  /** Lets everything that hangs on the roots follow after the skin went back to rest at once.
   * @returns {undefined} moves single hairs and test hairs, and tells the new pose
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  rehang() {
    this.living.carry(this.released); this.resetHairFrames()
    anchor(this.probes, this.owners(), this.head())
    this.publish(); this.measure(); this.touch('state')
  }
  /** Puts every hair back that came out, snapped or was cut, and those that were pulled out of the surface of a loc. Locs that were cut today are whole again.
   * @returns {undefined} empties the diary of lost hairs and the list of cuts
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  putAllBack() {
    if (!this.living) return
    this.halt(); this.mark()
    this.calm()
    this.living.forget()
    this.cuts = []; this.loose = []
    this.plant()
    this.released = this.released.filter(r => !r.cutMm)
    this.pulled.clear()
    if (!this.currentHair()) this.hair = ''
    this.rehang()
  }
  // Whether a hand can take hold of a loc. After clippers it cannot until the hair has grown back,
  // and until then there is nothing to pull at the scalp with.
  holdable(h) {
    if (!grown(this.settings)) return true
    let known = this.rooted.get(h)
    if (known === undefined) this.rooted.set(h, known = canHold(this.shapeOf({...h, line: h.rest, _mat: h._mat, _start: h._start}))) // for the whole guide, also after a cut
    return known
  }
  /** Works out one more part that the next pull will need, while nothing else is going on.
   * @param {(string|null)} id - loc that a hand is likely to take, or null for the pair [none]
   * @returns {boolean} true when it did something; call it again until it returns false
   * @equation none, bookkeeping
   * @source this file
   * @limits a part takes up to about half a second
   */
  prepareNext(id = null) {
    const {living, independent} = this
    if (!living || this.playing || this.awaiting) return false
    const {scalp} = living
    for (const h of id ? [this.find(id)] : this.owners()) {
      if (!h || !this.strands.includes(h)) continue
      const rest = {...h, line: h.rest, _mat: h._mat, _start: h._start}
      if (!scalp.records.has(h.id) && !this.hairs.has(this.keyOf(rest))) { this.shapeOf(rest); return true }
      const shown = independent && this.drawnFrom.find(b => b.id === h.id)
      if (shown && !this.hairs.has(this.keyOf(shown))) { this.shapeOf(shown); return true }
      if (shown && !this.surfaces.has(this.keyOf(shown))) { this.surfaceFor(shown); return true }
      if (this.holdable(h) && scalp.prepareLoc(h.id)) return true
      if (independent && scalp.prepare(null, h.id)) return true
    }
    return false
  }

  /** Gives the locs of a file their scalp, and checks that both belong together.
   * @param {(object|null)} saved - result of `readHost` in lab/scalp/host.js, or null for a scalp at rest with all its hair [none]
   * @param {boolean} [stays] - false for locs that were grown or laid anew, so that one that was cut still has to lie down [none]
   * @returns {undefined} fills living; throws when a loc does not stand where its root is
   * @equation first point of the guide = root + movement of the root, for a loc that was cut counted from the rest of what is left of it. A loc that stands at most `besideRoot` beside it is moved onto it as a whole
   * @source this file
   * @limits none
   */
  replantFile(saved, stays = true) {
    const {living} = this
    if (!living) return
    if (!saved) living.forget()
    this.plant(saved, stays)
    for (const h of this.bodies) {
      // A loc that was cut stands a little straighter than the whole one, so its first joint rests elsewhere.
      const foot = wholeOf(h) === h ? h.p : h.rest[0]
      const root = living.scalp.rootOf(h.id), {origin: o, shift: s, matrix: M} = root ?? {origin: foot, shift: [0, 0, 0], matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1]}, d = foot.map((x, k) => x - o[k])
      const beside = foot.map((_, k) => o[k] + s[k] + M[3 * k] * d[0] + M[3 * k + 1] * d[1] + M[3 * k + 2] * d[2] - h.line[0][k])
      if (beside.some(x => abs(x) > besideRoot)) throw Error('The locs in this file do not stand on its scalp.')
      if (beside.every(x => abs(x) <= 1e-6)) continue
      // The test hair that is tied to it comes along.
      for (const p of [...wholeOf(h).line, ...this.probes.filter(f => f.fromId === h.id).flatMap(f => f.line)]) for (let k = 0; k < 3; k++) p[k] += beside[k]
    }
  }

  /** How far the hairs of the selected pair are on their way past each other, for a line that says so.
   * @returns {number} share of the way, 1 when nothing waits [none]
   * @equation the logarithm of how deep they still lie in each other, between the first pass and 0.0001 mm
   * @source this file
   * @limits a guess of the time left, not a result of the simulation
   */
  get met() { return this.awaiting ? this.meet?.share ?? 0 : 1 }

  /** Whether the hairs of the selected pair still run through each other, because each loc was made for itself and nobody has led them past each other yet.
   * @returns {boolean} true in an older case after day 0 that stands still and waits for nothing [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits a case that was moved by hand keeps its hairs as they are
   */
  get unmet() { return !this.awaiting && meets(this.settings) && !this.older && !this.changed && !this.playing && this.owners().some(h => !h.feed) }
  /** For everything that counts hairs that touch: lets the selected pair meet where it has not done so yet.
   * @returns {undefined} sets `awaiting`; `settleGrowth` does the work
   * @equation none, bookkeeping
   * @source this file
   * @limits as `unmet`
   */
  askToMeet() { if (this.unmet) this.awaiting = {} }

  // The selected pair on day 0 of this case, each loc made for itself. The frames of its hairs are kept until another case asks.
  atStart() {
    const {settings, strands} = this.look({ageDays: 0}), pair = this.pair.map(id => strands.find(h => h.id === id)), name = pair.map(h => sectionKey(h, settings)).join()
    if (this.beginning?.name !== name) this.beginning = {name, settings, pair, frames: []}
    return this.beginning
  }
  // What the meeting of a pair depends on: both locs on day 0 and now.
  meetingName() { return [this.atStart().name, ...this.owners().map(h => this.keyOf({...this.basisOf(h), feed: undefined}))].join() }
  // A pair that has met on this day before lies there as it did then.
  recall() {
    const known = this.awaiting && this.meetings.size && this.meetings.get(this.meetingName())
    if (!known) return
    this.awaiting = this.meet = null
    this.owners().forEach((h, k) => { h.feed = known.feeds[k] })
    this.carried = known.stats
  }

  /** Follows the hairs of the selected pair from day 0 to this day, past each other, in one contact step.
   * @param {number} ms - time after which it stops [ms], to go on where it was when it is called again [Infinity]
   * @returns {boolean} true when it finished the step now
   * @equation none, `meeting` in lab/transport.js
   * @source this file
   * @limits the result depends neither on where it stopped nor on the days that were shown before; real hairs pass through every day between, here they take one step
   */
  settleGrowth(ms = Infinity) {
    if (!this.awaiting) return false
    const until = performance.now() + ms, pair = this.owners(), keys = pair.map(h => this.keyOf(this.basisOf(h))).join()
    if (this.meet?.of !== this.awaiting || this.meet.settings !== this.settings || this.meet.keys !== keys) this.meet = {of: this.awaiting, settings: this.settings, keys, name: this.meetingName(), start: this.atStart(), hairs: [], share: 0}
    const {meet} = this, {hairs, start} = meet, {frames} = start
    // First the hair of each of them on day 0 and today, then their hairs past each other.
    while (frames.length < pair.length || hairs.length < pair.length) {
      if (frames.length < pair.length) { const h = start.pair[frames.length]; frames.push(frame(h, start.settings, geometryFor(h, start.settings, start.settings.patch))) }
      else hairs.push(this.hairOf(pair[hairs.length]))
      meet.share += .05
      if (performance.now() >= until) return false
    }
    meet.steps ??= meeting(frames, pair.map((h, k) => frame(h, this.settings, hairs[k], true)))
    let step
    do {
      step = meet.steps.next()
      // The deepest place where hairs still lie in each other shrinks by about the same share with every pass, down to 0.0001 mm.
      const deep = step.done ? 0 : step.value?.peakMm
      if (deep) { meet.first ??= deep; meet.share = max(meet.share, .2 + .8 * min(1, Math.log(meet.first / deep) / max(1, Math.log(meet.first / 1e-4)))) }
    } while (!step.done && performance.now() < until)
    if (!step.done) return false
    const {positions, stats} = step.value, {name} = meet
    this.awaiting = this.meet = null
    stats.errorMm = 0
    this.hairs.clear()
    pair.forEach((h, k) => {
      stats.errorMm = max(stats.errorMm, install(hairs[k], h, this.settings, positions[k]))
      h.feed = {version: 1, from: stats.from, day: stats.day, xyz: encode(positions[k])}
    })
    this.carried = stats
    while (this.meetings.size >= keptMeetings) this.meetings.delete(this.meetings.keys().next().value)
    this.meetings.set(name, {stats, feeds: pair.map(h => h.feed)})
    this.publish()
    pair.forEach((h, k) => this.hairs.set(this.keyOf(this.basisOf(h)), hairs[k]))
    this.touch('state')
    return true
  }

  // ---- Changing the case ----------------------------------------------------

  // A stage brings its length and its coil along, and with `thick` its thickness as well.
  /** What changes, with what has to change along. The older locs can have fewer locs on a head and no more than 120 years. Who changes over to them gets the nearest number, and is told.
   * @param {object} change - settings that change [as in lab/settings.js]
   * @returns {object} the same, with the nearest number of locs and day [as in lab/settings.js]
   * @equation none, bookkeeping
   * @source `older` in lab/settings.js
   * @limits none
   */
  within(change) {
    const next = {...this.settings, ...change}
    if (!grown(this.settings) || grown(next)) return change
    for (const [key, unit] of [['count', 'on a head'], ['ageDays', 'days old'], ['pattern']]) {
      const [low, high] = bounds(key, false), nearest = min(high, max(low, next[key]))
      if (nearest === next[key]) continue
      change = {...change, [key]: nearest}
      this.notice(unit ? `The older locs are ${nearest > next[key] ? 'at least' : 'at most'} ${nearest.toLocaleString('en')} ${unit}.` : 'The older locs always stand in parts.')
    }
    return change
  }

  set(key, value, thick = false) {
    if (value === this.settings[key]) return
    const change = this.within(withTwins({[key]: value}))
    this.checked({...this.settings, ...change})
    if (liveKeys.includes(key) && !this.shapes(key) && (key !== 'gravity' || this.playing || this.changed)) {
      if (key === 'gravity') this.staticPose = false
      this.settings[key] = value
      this.measure(); this.touch('state')
      if (!this.playing && key === 'gravity') this.notice('Press play to apply the new gravity to this pose.')
      return
    }
    this.halt(); this.mark()
    if (scalpKeys.includes(key) && !this.shapes(key)) { this.settings[key] = value; this.reskin(); return }
    if (key === 'stage') {
      const held = [['length', stageLengths], ...(thick ? [['diameter', stageDiameters]] : [])].filter(([name, of]) => this.locks.has(name) || (this.settings[name] = of[value], false)).map(([name]) => name)
      if (held.length > 1) this.notice(`Length and thickness are locked, so they stay at ${this.settings.length} mm and ${this.settings.diameter} mm.`)
      else if (held.length) this.notice(`${held[0] === 'length' ? 'Length' : 'Thickness'} is locked, so it stays at ${this.settings[held[0]]} mm.`)
      if (!this.locks.has('curl')) this.settings.curl = stageCurls[value]
    }
    const next = {...this.settings, ...change}, regrid = !sameLocs(next, this.settings)
    if (key !== 'slack') this.keepCare(next)
    // Another head, or other locs on it, have not been cut.
    if (regrid || key === 'seed') this.cuts = []
    if (regrid) {
      this.edits = {}
      this.notice('The scalp was parted again. Undo brings the previous locs back.')
    } else if (this.parts(next)) Object.assign(this, this.chosenThen(next, this.events))
    if (key === 'seed') this.regroupAll()
    Object.assign(this.settings, change)
    if (key === 'slack') { this.relink(); this.measure(); this.touch('state'); return }
    this.generate({resetSections: regrid})
  }

  // Can the sections of the head be others with these settings, although it has the same number of locs? In an even or irregular
  // parting they depend on the hair. And only locs of real hairs can be split, combined or parted anew, so without them such locs are gone.
  parts(next) { return shifts(next) || shifts(this.settings) || grown(next) !== grown(this.settings) }

  // Several settings at once, generated once.
  setTogether(patch) {
    const next = this.checked({...this.settings, ...this.within(withTwins(patch))})
    if (sameValue(next, this.settings)) return
    const regrid = !sameLocs(next, this.settings)
    this.halt(); this.mark()
    const bare = sameValue(withoutScalp(next), withoutScalp(this.settings)) && !scalpKeys.some(key => next[key] !== this.settings[key] && this.shapes(key))
    if (!bare) this.keepCare(next)
    if (regrid || next.seed !== this.settings.seed) this.cuts = []
    if (next.seed !== this.settings.seed) this.regroupAll()
    if (!regrid && this.parts(next)) Object.assign(this, this.chosenThen(next, this.events))
    this.settings = next
    if (bare) { this.reskin(); return }
    if (regrid) this.edits = {}
    this.generate({resetSections: regrid})
  }

  // Time, growth and care.
  grow(partial) {
    const next = {...this.settings, ...withTwins(partial)}
    if (sameValue(this.settings, next)) return
    const checked = this.checked(next)
    this.halt(); this.mark()
    this.keepCare(checked)
    Object.assign(this, this.chosenThen(checked, this.events), {settings: checked})
    this.generate()
  }

  /** The case with other settings.
   * @param {object} partial - what differs [as in lab/settings.js]
   * @returns {object} settings, edits, pair and events [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  lookedAt(partial) {
    const settings = this.checked({...this.settings, ...withTwins(partial)})
    // Another grid has other sections, so nothing that names one carries over.
    const regrid = !sameLocs(settings, this.settings), edits = regrid ? {} : this.edits
    const events = eventsFor(this.care, withShares(this.settings, this.edits), withShares(settings, edits))
    return {settings, edits, pair: regrid ? crownPair : this.chosenThen(settings, events).pair, events}
  }
  // What the guides would look like at other settings, without changing the case. `cut`: of a loc that was cut through, the part that would be there [mm].
  look(partial) {
    const {settings, edits, pair, events} = this.lookedAt(partial), {patch} = settings, {seed, ageDays} = settings, cuts = edits === this.edits && seed === this.settings.seed && !grown(settings) ? this.cuts : [], inventory = this.drawn(settings, edits, pair, false, events, true)
    const shown = patch ? pair.map(id => inventory.find(h => h.id === id)) : inventory
    const boxes = patch ? {patchBoxes: shown.map(h => h.box)} : null
    // Copies in the generated pose. The guides on screen can be these same ones.
    return {settings, strands: shown.map(h => {
      const {velocity, roll, feed, patchBoxes, ...copy} = h, left = cuts.length ? leftOf(h, cuts, ageDays, this.stemMm(h, settings)) : h.L
      return {...copy, line: h.rest, patch, ...boxes, ...(left < h.L ? {cut: [0, left]} : {}), _mat: h._mat, _start: h._start, _beside: h._beside, _touched: h._touched}
    })}
  }

  toggleLock(key, on = !this.locks.has(key)) {
    if (!lockable.includes(key)) throw Error('Unknown setting ' + key)
    if (on) this.locks.add(key); else this.locks.delete(key)
    this.touch('state')
  }
  lockAll(on) { this.locks = new Set(on ? lockable : []); this.touch('state') }

  loadPreset(stage, everything = false) {
    this.halt(); this.mark()
    this.staticPose = true
    this.settings = this.dressed(stock(stage, everything ? this.independent : this.settings.patch))
    this.edits = {}
    this.cuts = []
    this.events = []
    this.locks = this.usualLocks()
    this.scope = 'unlocked'
    this.selected = ''
    this.regroupAll()
    this.placeHead()
    this.generate({resetSections: true})
  }

  // Values for one loc that override the generated ones.
  adjust(id, values) {
    if (!this.find(id)) return
    if (this.gridOf().find(c => c.id === id).cut) throw Error(id + ' came out of other locs on a later day. Own values belong to the locs that the head had on day 0.')
    this.halt(); this.mark()
    this.keepCare()
    const {[id]: _, ...rest} = this.edits, own = Object.keys(values).length > 0, edits = own ? {...this.edits, [id]: {...values}} : rest
    // More hair for one loc moves the borders of the others.
    if (this.settings.pattern === evenly) Object.assign(this, this.chosenThen(this.settings, this.events, edits))
    this.edits = edits
    if (own) {
      this.locks.add('count'); this.locks.add('pattern')
      this.notice(id + ' keeps its own values. The number of locs and the part pattern are now locked.')
    } else this.notice(id + ' uses the generated values again.')
    this.checked(this.settings)
    this.generate()
  }

  // ---- Care on certain days --------------------------------------------------

  /** Everything that is done to this head on certain days: the list of the case, and what hands did to single hairs since the head was last grown, as events of today.
   * @returns {object[]} list as `checkEvents` in lab/hair/events.js gives it [none]
   * @equation none, bookkeeping
   * @source `lost` in lab/scalp/host.js
   * @limits locs of the older kind carry the list along, what hands did to their hairs is only in the scalp's diary
   */
  get care() {
    const {events} = this, hands = this.handsToday()
    return hands.length ? checkEvents([...events, ...hands]) : events
  }
  // What hands did to grown locs and their single hairs since the head was last grown, as events of today without a number. In a view
  // whose first locs still grow there is no scalp yet, and no hand has been there.
  handsToday() {
    const {living, settings: s} = this, lost = grown(s) && living?.scalp ? living.lost().filter(e => e.stubMm < Infinity) : []
    const done = handsOf(lost, s.ageDays)
    // A loc that was cut: every cut counts from the end that the loc had at that moment. One through a part that was off already takes nothing from it.
    const off = new Map()
    for (const {id, fromTipMm} of grown(s) ? this.cuts : []) {
      const before = off.get(id) ?? 0
      if (fromTipMm <= before) continue
      done.push({day: s.ageDays, kind: 'cut', where: {locs: [id]}, fromTipMm: fromTipMm - before}); off.set(id, fromTipMm)
    }
    return done
  }
  /** Whether the hair of this view takes notice of what is done on certain days.
   * @returns {boolean} true for locs that are made of their own hairs; the square of scalp always does [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get heedsCare() { return grown(this.settings) }
  /** Before a head is grown again: what hands did to its hairs goes into the list, so that it stays done, and the scalp begins a new diary. What the next head cannot know is dropped.
   * @param {object} next - settings of the head that comes [as in lab/settings.js]
   * @returns {undefined} changes events, cuts and living
   * @equation none, `eventsFor` in lab/design.js
   * @source this file
   * @limits none
   */
  keepCare(next = this.settings) {
    const {care} = this
    // Locs of their own hairs do not come out of those with a solid body. They are other locs, and nobody has cut them.
    if (this.cuts.length && grown(next) && !grown(this.settings)) { this.cuts = []; this.notice('These are other locs, and nobody has cut them. Undo brings the cut ones back.') }
    this.listStays(care, eventsFor(care, withShares(this.settings, this.edits), withShares(next, sameLocs(next, this.settings) ? this.edits : {})))
  }
  // Takes over what stayed of a list, and says what is gone.
  listStays(list, kept) {
    const same = new Set(kept), gone = list.filter(e => !same.has(e)).length
    if (gone) this.notice(gone + (gone > 1 ? ' entries of the care list name' : ' entry of the care list names') + ' locs or hairs that this head does not have. What was to be done to those is gone. Undo brings the list back.')
    this.events = gone ? checkEvents(kept) : list
    if (grown(this.settings)) { this.living?.forget(); this.cuts = [] }
  }
  /** Sets the whole list of what is done to this head on certain days. One step to undo. Entries of later days wait for their day.
   * @param {object[]} list - events, see lab/hair/events.js [none]
   * @returns {undefined} changes the case; throws with a sentence for the person when something in the list is wrong or cannot be done yet
   * @equation none, the head grows again when anything up to today has changed
   * @source this file
   * @limits what hands did to single hairs today came before the entries that are new today
   */
  setEvents(list) {
    const {settings: s, events: old} = this, today = s.ageDays
    if (!this.heedsCare) throw Error('Care on a certain day needs locs that are made of their own hairs.')
    const events = checkEvents(list)
    if (sameValue(events, old)) return
    const again = !sameValue(until(events, today), until(old, today)), known = new Set(old.map(e => e.id)), number = max(0, ...old.map(e => e.id), ...events.map(e => e.id))
    const hands = again ? this.handsToday().map((e, k) => ({...e, id: number + 1 + k})) : [], first = e => e.day < today || e.day === today && known.has(e.id)
    const all = checkEvents([...events.filter(first), ...hands, ...events.filter(e => !first(e))])
    // An entry that was there before can name a loc that is no longer there, because another one is gone. One that is new has to be right.
    const kept = eventsFor(all, s, s, checkEvents([...old, ...hands])), places = this.chosenThen(s, kept)
    checkNames(s, kept)
    if (kept.some(e => !known.has(e.id) && missesLocs(s, kept, e))) throw Error('Clippers keep the hair short there. So there is no loc to do this to.')
    this.halt(); this.mark()
    if (!again && kept.length === all.length) { this.events = all; return }
    this.listStays(all, kept)
    Object.assign(this, places)
    this.generate()
  }
  /** Adds one entry to that list.
   * @param {object} event - kind, where, its options, and day; without a day it is done today [none]
   * @returns {number} its number in the list [none]
   * @equation none, bookkeeping
   * @source `setEvents`
   * @limits none
   */
  addEvent({day = this.settings.ageDays, ...event}) {
    const known = new Set(this.events.map(e => e.id)), list = checkEvents([...this.events, {...event, day}])
    this.setEvents(list)
    return list.find(e => !known.has(e.id)).id
  }
  /** Takes one entry off that list, as if it had never been done.
   * @param {number} id - its number [none]
   * @returns {undefined} changes the case
   * @equation none, bookkeeping
   * @source `setEvents`
   * @limits none
   */
  removeEvent(id) {
    if (!this.events.some(e => e.id === id)) throw Error('This is no longer on the list.')
    this.setEvents(this.events.filter(e => e.id !== id))
  }
  /** Every hair of a loc in rows: hole, number in its hole, state, birth, end of growth, fall, length, cut end, first hold.
   * @param {string} id - name of the loc [none]
   * @returns {object[]} see `recordOf` in lab/hair/record.js [mm, day]
   * @equation none, bookkeeping
   * @source lab/hair/record.js
   * @limits only locs that are made of their own hairs have it
   */
  hairsOf(id = this.active) {
    if (!grown(this.settings)) throw Error('Only locs that are made of their own hairs can list them.')
    return recordOf(this.handled([this.find(id)])[0], this.settings)
  }
  /** What one single hair is wound round or hooked into, where along it and since when.
   * @param {string} id - name of the loc [none]
   * @param {object} hair - a row of `hairsOf`, or {hole, generation}; without a generation the hair that stands in the hole today [none]
   * @returns {object|null} see `tanglesOf` in lab/hair/tangles.js, null when the loc has no such hair today [mm, day]
   * @equation none, bookkeeping
   * @source lab/hair/tangles.js
   * @limits only locs that are made of their own hairs have it
   */
  tanglesOf(id, hair) {
    if (!grown(this.settings)) throw Error('Only locs that are made of their own hairs know their tangles.')
    return tanglesOf(this.handled([this.find(id)])[0], this.settings, hair)
  }
  // Grown locs as hands have left them. The diary of the scalp becomes part of their shape only when days pass, the count of their hairs is right at once.
  handled(list) {
    const {care, settings: s} = this
    if (care === this.events) return list
    const all = told(s, until(care, s.ageDays), h => footprint(h, s).hairs)
    return list.map(h => {
      const own = all.get(h.id)?.care, text = own && JSON.stringify(own), known = this.touched.get(h)
      if (!own || text === JSON.stringify(h.care)) return h
      if (known?.text === text) return known.guide // the same hands on the same loc: it is grown once
      const guide = {...h, care: own}
      this.touched.set(h, {text, guide})
      return guide
    })
  }
  // Sections that share a border with a grown loc, also those that are not in the view, each with what was done to it.
  beside(h) {
    const {settings: s, edits} = this
    return sectionsOf(s, edits, this.care, this.gridOf().filter(g => g.id !== h.id && adjacent(h, g))).map(x => x.h)
  }
  // Trials that need the hairs of the older locs.
  olderOnly(what) { if (grown(this.settings)) throw Error(what + ' does not work with locs that are made of their own hairs yet.') }

  // ---- Chance ---------------------------------------------------------------

  // New starting lengths and loose roots on the same head.
  redrawLengths() {
    const resume = this.playing, s = this.settings
    if ((this.locks.has('length') || s.lengthSpread === 0) && this.locks.has('growth')) return
    this.halt(); this.mark()
    this.keepCare()
    if (!this.locks.has('growth')) s.growthKey = s.growthKey % 2147483646 + 1
    if (!this.locks.has('length') && s.lengthSpread > 0) s.lengthKey = s.lengthKey % 2147483646 + 1
    this.generate()
    if (resume) this.play()
  }

  // A new head from a new seed. Locked settings keep their values.
  // The next head follows from a number: from that of this head, or from any other that is given.
  // `fitting`: thickness goes with the stage, as length always does. A loc of 42 mm that is 11 mm thick is a ball.
  randomize(onlySeed = this.scope === 'seeds', from = this.settings.seed, fitting = false) {
    const s = this.settings, next = varied(s, this.locks, specs, shuffleSeed(from), onlySeed, fitting ? stageDiameters : null)
    const same = sameLocs(s, next), edits = same ? this.edits : {}, events = eventsFor(this.care, withShares(s, this.edits), withShares(next, edits))
    this.applyTrial({settings: next, edits, pair: !same ? crownPair : shifts(next) || shifts(s) ? this.chosenThen(next, events).pair : this.pair, locks: [...this.locks], events})
  }

  // ---- Trial plans ----------------------------------------------------------

  get history() { return this.study?.scope === 'growth' ? this.openedDraws : this.openedSeeds }
  seen(t) { return this.history.has(trialKey(this.study, t)) }
  matches(t) {
    return sameValue([...this.locks].sort(), [...t.locks].sort()) && sameValue(t.edits, this.edits) &&
      sameValue(t.pair, this.pair) && sameValue(t.settings, this.settings) && sameValue(t.events ?? [], this.events)
  }
  matchesPlan() {
    const {study} = this
    return !!study && study.scope === this.scope &&
      (this.matches({...study.source, settings: study.input}) || study.cases.some(t => this.matches(t)))
  }
  setScope(scope) {
    if (!['unlocked', 'growth', 'seeds'].includes(scope)) throw Error('Unknown plan')
    this.scope = scope; this.touch('state')
  }
  noteOpened() { this.openedDraws.add(this.settings.productionKey); this.openedSeeds.add(this.settings.seed) }

  // `from` is any number: other numbers give other trials. Without one they follow from the head itself, as in older plans.
  buildPlan(scope = this.scope, from = null) {
    this.scope = scope
    const s = this.settings
    if (scope === 'growth' && !s.arealRoots) throw Error('This older case has no individual hairs. Load a preset first.')
    this.noteOpened()
    this.study = scope === 'growth'
      ? drawPlan(s, this.locks, this.pair, this.edits, firstUnused(s.productionKey, this.openedDraws, from ?? s.productionKey), this.events)
      : plan(s, this.locks, specs, scope === 'seeds', this.pair, this.edits, unusedRound(s.seed, this.openedSeeds, from ?? 0), this.events)
    this.baseline ??= this.entry('Baseline')
    this.touch('state')
  }

  // Reasons to ask before a trial replaces the case. An empty list means go ahead.
  trialWarnings(index) {
    const t = this.study.cases[index], growth = this.study.scope === 'growth', out = []
    const aligned = growth ? this.matches({...t, settings: {...t.settings, productionKey: this.settings.productionKey}}) : this.matchesPlan()
    if (!aligned || this.scope !== this.study.scope) out.push('settings')
    if (this.study.legacySupport) out.push('support')
    if (t.split === 'evaluation' && !this.seen(t)) out.push('reserved')
    return out
  }
  openTrial(index) {
    const t = this.study.cases[index]
    this.scope = this.study.scope
    this.applyTrial(t)
  }

  // A trial restores inputs only. It starts upright, with nothing pulled.
  applyTrial(t) {
    this.halt(); this.mark()
    this.settings = this.dressed(t.settings)
    this.locks = new Set(t.locks)
    this.pair = t.pair.slice()
    this.edits = structuredClone(t.edits)
    this.cuts = []
    this.events = checkEvents(t.events ?? [])
    this.selected = ''
    this.regroupAll()
    this.staticPose = this.settings.gravity === 9.81
    this.placeHead()
    this.generate()
    this.noteOpened()
  }
  holdBaseline() { this.baseline = this.entry('Baseline'); this.touch('state') }
  swapBaseline() {
    if (!this.baseline) return
    this.halt()
    const now = this.entry('Baseline'), same = ['settings', 'edits', 'events', 'cuts', 'pair', 'released', 'pulled', 'shift', 'changed'].every(key => sameValue(now[key], this.baseline[key]))
    // What a hand did can't be compared, so only cases that nobody touched count as the same.
    if (same && !now.changed) { this.notice('The kept case is the same as the one on screen.'); return }
    this.mark()
    this.bringBack(this.baseline)
    this.baseline = now
  }

  // What the plan looks like now, ready to show.
  planState() {
    const {study} = this
    if (!study) return null
    return {
      scope: study.scope, input: study.input, block: study.block, round: study.round || 0, locked: study.source.locks.length,
      stale: !this.matchesPlan(), legacySupport: !!study.legacySupport, legacyHistory: !!study.legacyHistory,
      cases: study.cases.map(t => ({
        name: trialKey(study, t), split: t.split, stage: t.settings.stage, count: t.settings.count,
        current: this.matches(t), opened: this.seen(t),
      })),
    }
  }
  studyRecord() {
    const {study} = this
    return study && {...study, workspace: this.workspace, opened: study.cases.filter(t => this.seen(t)).map(t => trialKey(study, t))}
  }
  loadStudy(record) {
    const {workspace, study, opened} = checkedStudy(record, this.workspace)
    if (workspace !== this.workspace) return workspace
    this.baseline ??= this.entry('Baseline')
    this.study = this.dressedStudy(study)
    this.scope = study.scope
    for (const key of opened) this.history.add(key)
    this.touch('state')
    return workspace
  }

  /** Gives a plan from before the living scalp the usual scalp, locked in all its trials.
   * @param {object} study - plan of `checkedStudy` in lab/case-file.js [none]
   * @returns {object} the plan itself when it has scalp settings, or a copy with them
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  dressedStudy(study) {
    if (!this.living || Object.hasOwn(study.input, scalpKeys[0])) return study
    const held = locks => [...new Set([...locks, ...scalpKeys])]
    return {...study, input: this.dressed(study.input), source: {...study.source, locks: held(study.source.locks)},
      cases: study.cases.map(t => ({...t, settings: this.dressed(t.settings), locks: held(t.locks)}))}
  }

  // ---- Selecting ------------------------------------------------------------

  choose(id, neighbour) {
    const near = this.neighbours(id)
    if (!near.length) return
    const second = near.find(t => t === neighbour) || near.find(t => this.pair.includes(t)) || near[0]
    const same = this.pair.includes(id) && this.pair.includes(second)
    if (!same) { if (this.independent) this.showPair([id, second]); else this.changePair([id, second]) }
    this.selected = id
    this.measure(); this.touch('state')
  }
  deselect() { this.selected = ''; this.touch('state') }

  // Two other locs, in the view that has only two. One step to undo.
  showPair(pair) {
    this.halt(); this.mark()
    this.keepCare()
    this.pair = pair
    this.regroupAll()
    this.generate()
  }

  // Test hairs and the X01 position belong to a pair. Put away one, take out the other.
  changePair(pair) {
    if (pair.every(id => this.pair.includes(id))) return
    // A case whose clock runs for a hand goes on. Its recording starts anew, because it knows only one pair.
    const resume = this.playing && !this.resting, goesOn = this.resting && !this.settings.patch
    this.settleGrowth()
    if (!goesOn) this.halt()
    if (this.archive.has(pair.slice().reverse().join())) pair = pair.slice().reverse()
    if (this.probes.length) this.archive.set(this.pair.join(), {shift: this.shift, probes: this.probes})
    const saved = this.archive.get(pair.join())
    this.pair = pair.slice()
    this.archive.delete(this.pair.join())
    this.probes = saved?.probes || makeProbes(this.owners())
    this.shift = saved?.shift || [0, 0, 0]
    anchor(this.probes, this.owners(), this.head())
    if (this.settings.cross && !this.settings.patch) this.relink()
    if (this.settings.patch) { this.recrop(); this.publish() }
    if (goesOn) this.record()
    this.touch('state', 'pose')
    if (resume) { this.selected = this.pair[0]; this.play() }
  }

  // Show only the selected pair, or the whole head again. Edits carry over.
  isolate(on) {
    if (this.independent || this.settings.patch === on) return
    this.settleGrowth()
    this.halt()
    this.settings.patch = on
    this.peaks = {}
    this.recrop()
    this.living?.carry(this.released)
    this.resetHairFrames(false)
    this.publish(); this.measure(); this.touch('state')
  }
  crownPair() {
    this.halt()
    if (this.independent && !crownPair.every(id => this.pair.includes(id))) {
      this.mark()
      this.keepCare()
      this.generate({resetSections: true})
      return
    }
    this.changePair(crownPair)
    this.selected = this.pair[0]
    this.recrop(); this.publish(); this.measure(); this.touch('state')
  }

  // ---- Motion ---------------------------------------------------------------

  /** Lets the case run: locs hang, swing and move with the head.
   * @returns {undefined} starts the clock. One that runs for a hand goes on from where it is
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  play() {
    if (this.due) { this.due.play = true; return }
    if (this.playing && !this.resting) return
    this.staticPose = false
    if (this.playing) {
      this.switchTo(false)
      this.stopping = null
      if (this.grip) this.grip.starts = false
      this.touch('state')
      return
    }
    this.settleGrowth()
    this.record()
    this.start()
    this.measure(); this.touch('state')
  }
  /** Ends a run: the hand opens, every loc swings home, and the clock stops by itself when all is at rest.
   * @returns {undefined} makes a running case one that stands still; with the hard head of older versions the clock stops at once
   * @equation none, it puts the parts together
   * @source this file
   * @limits case-still, case-run-down, case-place
   */
  comeToRest() {
    if (this.due) this.due.play = false
    if (!this.living) { this.pause(); return }
    if (!this.playing) return
    if (this.grip) this.letGo()
    this.switchTo(true)
    this.runOut()
    this.touch('state')
  }
  /** Turns a running case into one that stands still, or the other way round, while its clock runs.
   * @param {boolean} resting - true when time runs only until everything is in its place [none]
   * @returns {undefined} sets resting and staticPose
   * @equation the locs of a case that stands still hang as they were drawn, as if the head stood upright, unless gravity has been changed
   * @source this file
   * @limits case-still
   */
  switchTo(resting) {
    this.resting = resting
    this.staticPose = resting && this.settings.gravity === 9.81
  }
  /** Lets time run in a case that stands still, for a hand and for what it touches.
   * @returns {undefined} starts the clock if it stands; locs that were stopped in the middle of a swing stay where they are and lose their speed
   * @equation none, bookkeeping
   * @source this file
   * @limits case-still
   */
  stir() {
    if (this.playing) return
    this.settleGrowth()
    for (const h of this.allBodies) { delete h.velocity; delete h.spin }
    this.record()
    this.start(true)
    this.measure(); this.touch('state')
  }
  /** Starts a new recording at the present state.
   * @returns {undefined} fills recording
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  record() {
    this.recording = {format: this.living ? 'LocLab.Motion.5' : 'LocLab.Motion.3', start: structuredClone(this.snapshot({}, true)), dt: step, frames: []}
  }
  /** Gives the case its solver. From here on every step needs only the state of the case and one frame of input.
   * @param {boolean} resting - true when time runs only for what a hand touches, see `stir` [none]
   * @returns {undefined} fills solver
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  start(resting = false) {
    this.resting = resting
    this.solver = this.living ? this.rods() : this.engine.dynamics(this.strands, this.settings)
    this.solver.upright = resting && this.staticPose
    this.solver.reset(this.position.toArray(), this.rotation.toArray(), !resting)
    this.playing = true
    this.pinned = false
    this.changed = true
  }
  /** Writes speed and twist of the locs into the case, once between two steps, before it is saved. From there on the solver knows no more than a case that is opened from this state. The next frame says that it happened, so that a replay does the same.
   * @returns {undefined} fills velocity and roll of the guides
   * @equation see `checkpoint` in lab/scalp/rods.js
   * @source this file
   * @limits none
   */
  pin() {
    if (!this.solver || this.pinned) return
    this.solver.checkpoint()
    this.pinned = true
  }
  /** Makes the locs on show springy rods, in balance in the shape with which they were generated, and the parts that were cut off as well.
   * @returns {Rods} see lab/scalp/rods.js
   * @equation see `stemMm`
   * @source lab/scalp/rods.js
   * @limits rod-stem
   */
  rods() {
    const {engine, strands, bodies, loose, allBodies: parts, settings: s, facade} = this, scalp = scalpOf(s), places = parts.reduce((sum, h) => sum + 2 * h.line.length, 0)
    return new Rods({strands: parts, settings: s, base: {gravity: this.generatedAt, ...this.formedWith}, scalp, facade, ground: engine.ground(strands, facade, places, blocksOf(strands, scalp)),
      links: tiesOf(engine.links(strands, s), strands, bodies, loose), stemOf: h => this.stemMm(h), holdOf: h => s.hangs ? this.holdOf(h) : null, bedOf: h => this.bedOf(h)})
  }
  /** Have gravity, stiffness or weight changed since the locs were laid, so that their shape at rest is no longer that of the settings?
   * @returns {boolean} true after such a change while physics ran
   * @equation none, bookkeeping
   * @source `restKeys` in lab/scalp/hang.js
   * @limits hang-live
   */
  get stale() {
    const {settings} = this, laid = {...this.formedWith, gravity: this.generatedAt}
    return settings.hangs && this.inventory.length > 0 && restKeys(grown(settings)).some(key => key in laid && laid[key] !== settings[key])
  }

  pause() {
    if (!this.playing) return
    const still = this.resting
    this.halt()
    // What was changed while time ran decides from here on how the locs hang.
    if (still && this.stale) { this.generate(); return }
    this.moved(); this.measure(); this.touch('state')
  }
  /** Stops the clock and opens the hand.
   * @returns {undefined} ends the recording; in a case that stands still everything goes to its place
   * @equation none, bookkeeping
   * @source this file
   * @limits case-place
   */
  halt() {
    const {solver, resting} = this
    if (this.playing) {
      this.pin()
      this.finishRecording()
      this.touch('state')
    }
    if (resting) this.comeHome()
    this.pulled.rest(id => this.find(id)?.line, resting)
    this.playing = this.resting = this.pinned = false
    this.grip = null
    this.solver = null
    this.stopping = null
    this.targetPosition.copy(this.position)
    this.targetRotation.copy(this.rotation)
  }
  /** Ends the time that ran for a hand: skin, locs, single hairs and test hairs go to their places at once, if they are not there yet. Loose hairs have fallen by then.
   * @returns {undefined} changes the case
   * @equation balance of the skin under locs in their places, see `still` and `homeward`; parts that were cut off and still fall are gone
   * @source lab/scalp/host.js, lab/scalp/rods.js
   * @limits case-place
   */
  comeHome() {
    const {living, solver, released} = this
    living.pieces = []
    solver.homeward(); this.trail()
    if (!living.scalp.quiet) {
      living.still(this.bearing, released)
      solver.homeward(); this.trail()
      living.carry(released); this.resetHairFrames()
    }
    // A part that still falls has no place. One that lies on something stays there.
    const stays = this.loose.filter(h => !solver.byId.get(h.id).awake)
    if (stays.length < this.loose.length) { this.loose = stays; this.touch('strands', 'pose'); this.onStrands?.(this) }
    anchor(this.probes, this.owners(), this.head())
  }
  /** Lets the time that runs for a hand come to its end by itself.
   * @returns {undefined} sets the first and the last step at which the clock may stop
   * @equation now + `runDown`
   * @source this file
   * @limits case-run-down
   */
  runOut() { const [first, last] = runDown; this.stopping = {first: this.ticks + round(first / step), last: this.ticks + round(last / step)} }
  finishRecording() {
    if (this.recording?.frames.length && !this.recording.end) this.recording.end = structuredClone(this.snapshot({}, true))
  }

  /** One fixed step of 1/90 s.
   * @returns {undefined} moves everything on, records the inputs of the step
   * @equation none, it puts the parts together
   * @source this file
   * @limits case-run-down
   */
  integrate() {
    const frame = this.inputs(step), lost = this.advance(frame)
    if (this.living) this.afterHand(lost)
    this.ticks++
    if (this.recording && !this.recording.end) {
      this.recording.frames.push(frame)
      if (this.recording.frames.length === recordLimit) this.finishRecording()
    }
    if (this.ticks % 15 === 0) { this.measure(); this.touch('state') }
    else if (!this.living) { // on a hard head nothing can be cut
      const now = clearance(this.strands)
      this.raisePeaks(now, this.engine.metrics(this.strands, this.facade).maxSkinIntrusion)
    }
    // The rods know how deep they are in each other and in the skin, and keep their length.
    else if (!this.solver.quiet) this.raisePeaks({overlap: this.solver.overlap, strain: 0}, this.solver.inSkin)
    this.moved()
    const {stopping: end, living} = this
    if (end && !this.grip && (this.ticks >= end.last || this.ticks >= end.first && living.scalp.quiet && !living.pieces.length && !this.pulled.busy && this.solver.quiet)) this.pause()
  }
  /** What goes into the next step: where the head goes, what a hand holds and the settings that act at once.
   * The head follows its target at a bounded speed, so a jump of the pointer never becomes an instant rotation.
   * @param {number} dt - length of the step [s]
   * @returns {Array} [position, quaternion, loc, gravity, stiffness, damping, density, probe, hair], and with a living scalp hand, piece, the hair that a hand has just taken out, true when only what the hand touches moves, snag, and true when the case was saved before this step: head at the end of the step [mm, none]; {id, index, target} of what is held, or null [none, none, mm], of a loc that hangs on one of its hairs with a rope, see `plan` of lab/scalp/surface-pull.js; settings; hand as in `step` of lab/scalp/index.js; snag, only while a hair from the surface of a loc is held, as in `plan` of lab/scalp/surface-pull.js
   * @equation the head moves by 13.5 % of the way that is left, at most 3.2 mm, and turns by 12 % of the angle, at most 0.022 rad
   * @source this file, unchanged since the first version
   * @limits none
   */
  inputs(dt) {
    const {targetPosition: tp, targetRotation: tq, settings: s} = this, p = this.position.clone(), q = this.rotation.clone()
    const turn = q.angleTo(tq), distance = p.distanceTo(tp)
    if (distance < .001) p.copy(tp); else p.lerp(tp, min(.135, 3.2 / distance))
    if (turn < 1e-5) q.copy(tq); else q.rotateTowards(tq, min(.022, turn * .12))
    const {loc, probe, hair, hand, piece, snag} = this.hands(dt), frame = [p.toArray(), q.toArray(), loc, s.gravity, s.stiffness, s.damping, s.density, probe, hair]
    if (this.living) { frame.push(hand, piece, this.taken ?? null); this.taken = null }
    const pinned = !!this.living && this.pinned
    if (this.resting || snag || pinned) frame.push(this.resting)
    if (snag || pinned) frame.push(snag ?? null)
    if (pinned) frame.push(true)
    // A cut has been done already. The frame tells a replay where, and it always comes with a saved state.
    if (this.cutting) { frame.push(this.cutting); this.cutting = null }
    return frame
  }
  /** Lets one step pass, from nothing but the state of the case and its inputs. The same frames from the same start give the same end.
   * @param {Array} frame - result of `inputs`, live or from a recording [see there]
   * @returns {object[]} what gave in this step, see `take` in lab/scalp/host.js and `give` in lab/scalp/surface-pull.js [none]
   * @equation order: skin and roots under the present locs, head, locs, test hairs, single hairs from the scalp and from the surface of the locs, loose pieces
   * @source this file
   * @limits scalp-every
   */
  advance([p, q, loc, gravity, stiffness, damping, density, probe, hair, hand = null, piece = null, taken = null, resting = false, snag = null, pinned = false, cut = null]) {
    const {living, strands, pulled} = this, before = this.head()
    if (pinned) this.pin()
    if (cut && !this.cuts.some(c => c.part === cut.part) && !this.loose.some(h => h.id === cut.part)) this.sever(cut)
    this.pinned = false
    Object.assign(this.settings, {gravity, stiffness, damping, density})
    if (taken?.parts) pulled.put(taken.id, structuredClone(taken))
    else if (taken && !this.released.some(r => r.id === taken.id)) this.released = [...this.others(), structuredClone(taken)]
    if (snag?.first) living.begin()
    // Only in a replay: a live case was switched before this frame was made.
    if (living && resting !== this.resting) this.switchTo(resting)
    const {solver} = this
    // A held loc leads its neck. What it does there is found together with the skin, so the scalp has to ask how the loc answers.
    const lost = living ? living.step({...this.bearing, hand: hand && {...hand, stem: solver.stemOf(hand.id), led: hand.kind === 'loc' && solver.byId.get(hand.id).free > 0, answer: dt => solver.answer(hand.id, dt)}, calm: solver.quiet}, this.released) : []
    this.position.fromArray(p); this.rotation.fromArray(q)
    const head = this.head()
    if (living) { solver.still = resting; solver.upright = resting && this.staticPose }
    solver.step(step, p, q, loc)
    this.trail()
    if (this.loose.length) this.dropLoose()
    const around = living ? this.outlines : strands
    moveProbes(this.probes, this.owners(), head, gravity, probe)
    living?.carry(this.released)
    advanceReleased(this.released, around, head, gravity, hair)
    if (living && (snag || pulled.records.length)) {
      if (snag) {
        lost.push(...pulled.give(snag, {h: strands.find(h => h.id === pulled.find(snag.id)?.owner), settings: scalpOf(this.settings), readings: living.scalp.readings, slipMm: living.slipMm, host: living}))
        living.slipMm = 0
      }
      pulled.step({strands, around, head, gravity, dt: step}, snag)
    }
    living?.fall({before, head, gravity, dt: step, hand: piece, touch: this.clearOf.bind(this)})
    return lost
  }
  /** Moves a round thing out of the head, as far as it is in it.
   * @param {number[]} x - its middle, changed in place [mm]
   * @param {number} r - its radius; 0 for a single hair in a hand [mm]
   * @returns {number} how deep it was in the skin, 0 when it did not touch it [mm]
   * @equation see `ground` in sim-engine.js: the skin where it is now, and in a view of two locs the sides and the underside of the piece
   * @source sim-engine.js
   * @limits none
   */
  clearOf(x, r = 0) {
    const {ground} = this.solver
    return ground.run(() => ground.touch(x, r, -1))
  }
  /** A loc as it belongs to the case. In a case that stands still that is its place, not where a hand has drawn it.
   * @param {object} h - guide of a loc; after a cut of the whole loc, with the joints beyond the cut that follow the rest [mm]
   * @returns {object} {line, velocity, roll}: points [mm]; speed and twist of its pieces, or undefined when it has none [mm/s, rad]
   * @equation none, bookkeeping
   * @source `placeOf` in lab/scalp/rods.js, `trail` in lab/scalp/cuts.js
   * @limits case-place
   */
  poseOf(h) {
    const rod = this.resting && this.solver.byId.get(h.id), body = this.bodyOf(h), {velocity, roll} = body === h ? h : motionOf(body, h.line.length)
    if (!rod) return {line: h.line, velocity, roll}
    let line = this.solver.placeOf(h.id)
    if (body !== h) trail(body, line = [...line, ...h.line.slice(line.length).map(p => p.slice())])
    return {line, velocity: undefined, roll: rod.awake ? undefined : roll}
  }
  /** The two test hairs as they belong to the case: on the locs in their place, see `poseOf`.
   * @returns {object[]} test hairs, see lab/probes.js; copies while the clock runs for a hand [mm]
   * @equation see `anchor` in lab/probes.js
   * @source this file
   * @limits none
   */
  probesAtHome() { return this.resting ? anchor(structuredClone(this.probes), this.owners().map(h => ({...h, line: this.poseOf(h).line})), this.head()) : this.probes }

  // The settled shape at rest, with today's roots and no motion.
  standStill() {
    if (this.staticPose && !this.changed) return
    this.halt(); this.mark()
    this.staticPose = true
    this.settings.gravity = 9.81
    this.generate()
  }
  // The locs of a file from before they hung by their own weight still stand in the arches that were drawn. Here they come down as well.
  earth() {
    if (this.living && this.inventory.length && !this.settings.hangs) {
      this.halt(); this.mark()
      Object.assign(this.settings, {hangs: true, gravity: 9.81})
      this.generate()
    }
    this.settings.gravity = 9.81
    this.settings.freeHang = true
    this.play()
    this.measure(); this.touch('state')
  }
  /** Undoes every pull: the hair hangs as before the first one. Single hairs go back, also those that pulls took out or snapped today. What was cut stays cut, `putAllBack` brings that back as well.
   * @returns {undefined} one step to undo
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  releasePulls() {
    this.halt(); this.mark()
    this.living?.unpull()
    this.released = []; this.pulled.clear(); this.hair = ''
    this.generate()
  }
  settleContact() {
    this.halt(); this.settleGrowth(); this.mark()
    this.engine.settle(this.bodies, this.settings, this.facade)
    this.keepPose()
  }
  /** A scripted trial that draws the two locs apart by 13 mm each, 28 mm from their roots. It certifies nothing.
   * @returns {undefined} changes the pose; one step to undo
   * @equation place of each hand = place of the held point + 13 mm along the line between both roots
   * @source this file
   * @limits case-spread
   */
  spread() {
    this.pause(); this.settleGrowth(); this.mark()
    const [a, b] = this.owners(), apart = vec(a.p).sub(vec(b.p)).normalize()
    const hands = [[a, 1], [b, -1]].map(([h, way]) => {
      const index = min(this.bodyOf(h).line.length - 1, ceil(28 * (h.line.length - 1) / h.L))
      return {id: h.id, index, target: vec(h.line[index]).addScaledVector(apart, 13 * way).toArray()}
    })
    if (this.living) {
      const rods = this.rods()
      rods.upright = this.staticPose
      for (const h of this.allBodies) { delete h.velocity; delete h.spin }
      rods.reset(this.position.toArray(), this.rotation.toArray())
      rods.clip(hands)
    } else {
      for (const {id, index, target} of hands) this.engine.pull(this.strands, id, index, target, this.settings)
      this.engine.settle(this.strands, this.settings)
    }
    this.keepPose()
  }
  // A paused edit has no momentum. The hairs are generated again on the new pose.
  keepPose() {
    for (const h of this.bodies) { delete h.velocity; delete h.roll }
    this.trail()
    this.changed = true
    anchor(this.probes, this.owners(), this.head())
    this.publish(); this.measure(); this.touch('state')
  }

  // ---- Holding and pulling --------------------------------------------------

  /** Takes hold of something.
   * @param {object} what - what the hand takes [see below]
   * @param {string} what.kind - loc, twist (a loc that is turned about itself), hair (the released hair that is chosen), press (a fingertip on the skin), piece (loose hair), probe, crossing, turn or move (the head) [none]
   * @param {string} what.id - name of the loc, test hair or piece [none]
   * @param {number} what.index - number of the point that is held [none]
   * @param {number[]} what.point - press: a place on the skin, as it lies now [mm]
   * @param {number} what.forceN - press: push of the finger; `press` in `choices` of lab/scalp/host.js if missing [N]
   * @param {number} what.width - press: width of the fingertip; the setting padWidth if missing [mm]
   * @returns {(number[]|object|null)} where the held point is now, so that the pointer can keep its offset [mm]; for the head {position, quaternion}; null when there is nothing to hold
   * @equation none, bookkeeping
   * @source this file
   * @limits case-one-hand, case-low-hold
   */
  hold({kind, id, index, point, forceN = handed.press, width}) {
    const {living} = this, lively = !!living && holds.includes(kind)
    // The clock of a case that stands still runs only for a hand on the scalp or on hair.
    if (this.resting && !lively) this.pause()
    // A part that was cut off has no root. It can be carried, but there is nothing that it could be turned against.
    const starts = !this.playing || !!this.stopping, find = () => this.allBodies.find(t => t.id === id), part = !!this.partOf({kind: 'loc', id})
    if (kind === 'loc' || kind === 'twist' && living && !part) {
      // A place on a part is named like the same place of the whole loc. The solver counts from its first joint.
      if (part) index -= find().skip
      if (!find()?.line[index]) return null
      if (living && !part && !this.holdable(this.find(id))) { this.notice('No hair of ' + id + ' is long enough to hold on to.'); return null }
      this.settleGrowth()
      if (!part) this.choose(id)
      this.mark()
      if (living) { this.stir(); if (!part) index = max(index, this.lowestHold(find())) }
      const start = find().line[index].slice()
      this.grip = {kind, id, index, start, ...(living ? {at: start.slice(), target: start.slice(), ...(kind === 'twist' ? {angle: 0, wanted: 0} : {})} : {})}
    } else if (kind === 'hair') {
      if (!this.currentHair()) return null
      this.mark()
      if (living) this.stir()
      const f = this.currentHair()
      this.gripHair(f, gripAt(f, this.gripPercent))
    } else if (kind === 'press' && living) {
      this.mark(); this.stir()
      this.grip = {kind, id: '', at: null, uv: living.placeUnder(point), start: point.slice(), forceN, width}
    } else if (kind === 'piece' && living) {
      const held = () => living.pieces.find(p => p.id === id)?.line[index]
      if (!held()) return null
      this.mark(); this.stir()
      const start = held().slice()
      this.grip = {kind, id, index, start, at: start.slice(), target: start.slice()}
    } else if (kind === 'probe') {
      const f = this.probes.find(p => p.id === id)
      if (!f) return null
      this.mark()
      this.grip = {kind, id, start: f.line.at(-1).slice()}
    } else if (kind === 'crossing') {
      if (!this.link) return null
      this.pause(); this.mark()
      const {line} = this.crossing
      this.grip = {kind, start: line[line.length >> 1].slice()}
    } else if (kind === 'turn' || kind === 'move') {
      this.mark()
      if (!this.staticPose && !this.playing) this.play()
      this.grip = {kind, start: this.head()}
    } else throw Error('Unknown grip ' + kind)
    if (lively) {
      this.stopping = null
      this.grip.starts = starts
      if (kind !== 'piece' && !part) { living.begin(); this.grip.first = true }
    }
    this.touch('state')
    return this.grip.start
  }
  /** Closes the hand on a point of a single hair.
   * @param {object} f - released hair [see lab/individual.js]
   * @param {number} index - number of the point [none]
   * @returns {undefined} fills grip
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  gripHair(f, index) {
    const start = (this.living?.lineOf(f) ?? f.state.line)[index].slice()
    this.grip = {kind: 'hair', id: f.id, index, start}
    if (this.living) Object.assign(this.grip, {at: start.slice(), target: start.slice(), hand: this.living.grab(f, index)})
  }

  /** What the hand does in the next step, for every solver that needs to know.
   * @param {number} dt - time that passes [s]
   * @returns {object} {loc, probe, hair, piece, hand, snag}: {id, index, target} for the locs, the test hairs, the single hairs and the loose pieces [none, none, mm]; hand for the scalp, see `step` in lab/scalp/index.js; snag for a hair from the surface of a loc, see `plan` in lab/scalp/surface-pull.js; null where the hand is not
   * @equation the hand goes straight to the pointer, at most `speed` (single hairs `hairSpeed`) of lab/scalp/host.js, but never into the head: there it slides over the skin, see `clearOf`, and `slideHand` for a hand that holds a loc; it turns by at most `turnSpeed` dt
   * @source this file
   * @limits host-hand-speed, host-hand-skin, case-turn-speed
   */
  hands(dt) {
    const {grip, living} = this, out = {loc: null, probe: null, hair: null, piece: null, hand: null, snag: null}
    if (!grip) return out
    const {kind, id, index, first} = grip
    if (!living || kind === 'probe') {
      if (grip.target && Object.hasOwn(out, kind)) out[kind] = kind === 'probe' ? {id, target: grip.target} : {id, index, target: grip.target}
      return out
    }
    if (kind === 'press') {
      out.hand = {kind, at: grip.uv.slice(), forceN: grip.forceN, ...(grip.width ? {width: grip.width} : {}), ...(first ? {first} : {})}
      grip.first = false
      return out
    }
    if (!grip.at) return out
    // A hand slides over the head: from its place on the skin it goes on with the next step, and never through the head.
    if (kind === 'loc' || kind === 'twist') grip.at = slideHand(grip.at, grip.target, dt, p => this.solver.outside(id, index, p))
    else this.clearOf(moveHand(grip.at, grip.target, dt, kind === 'hair' ? handed.hairSpeed : handed.speed))
    const target = grip.at.slice()
    if (grip.surface) {
      // The hand holds only a hair. Through it the hand pulls the loc along, and the loc pulls its root.
      const record = this.pulled.find(id), h = this.strands.find(t => t.id === record?.owner), world = this.bearing
      if (!h) return out
      Object.assign(out, this.pulled.plan(record, target, {h, settings: scalpOf(this.settings), lifts: at => living.scalp.lifts(world, h.id, at), readings: living.scalp.readings}))
      if (first) { out.snag.first = true; grip.first = false }
      return out
    }
    if (kind === 'hair') { out.hair = {id, index, target}; out.hand = {...grip.hand, target} }
    if (kind === 'piece') out.piece = {id, index, target}
    if (kind === 'loc' || kind === 'twist') {
      out.loc = {id, index, target}
      // The scalp feels nothing of a part that was cut off.
      if (this.partOf(grip)) return out
      out.hand = {kind, id, index, target: target.slice()}
      if (kind === 'twist') {
        const most = handed.turnSpeed * dt
        grip.angle = abs(grip.wanted - grip.angle) <= most ? grip.wanted : grip.angle + most * Math.sign(grip.wanted - grip.angle)
        out.hand.angle = grip.angle
      }
    }
    // The first moment of a hold travels with the hand, so that a replayed recording counts the peak and the losses anew at the same step.
    if (first && out.hand) { out.hand.first = true; grip.first = false }
    return out
  }
  /** Lets the hand answer to what gave: a loc slides through it, a hair that came out stays in it.
   * @param {object[]} lost - what gave, see `take` in lab/scalp/host.js [none]
   * @returns {undefined} changes grip, tells what happened
   * @equation new place along the loc = old place + slip
   * @source this file
   * @limits none
   */
  afterHand(lost) {
    const {living, grip} = this, part = this.partOf(grip), slipMm = part ? this.solver?.handOn(part.id)?.slipMm ?? 0 : living.slipMm // not a limit: a hand that has just taken a part has not let it slide
    if (slipMm > 0 && (grip?.kind === 'loc' || grip?.kind === 'twist')) {
      const h = part ?? this.bodyOf(this.find(grip.id)), last = h.line.length - 1
      grip.index += slipMm / (h.L / last)
      if (!part) living.slipMm = 0
      // It is out of the hand half a joint before its tip, or before the place where it was cut.
      if (grip.index > last - 1.5 + (h.ends?.[1] ?? 1)) { this.letGo(); this.notice((part ? 'The part that was cut off ' + wholeOf(h).id : h.id) + ' slid out of the hand.') } // not a limit: a loc that was never cut ends at its last joint
    }
    if (!lost.length) return
    for (const {type, hair, forceN, arcMm, stubMm, piece} of lost) if (grip?.kind === 'hair' && hair === grip.id) {
      if (grip.surface) {
        const what = type === 'snap' ? ' snapped ' + stubMm.toFixed(1) + ' mm from the loc at ' : ' slid out of the loc at '
        this.notice(called(hair) + what + force(forceN) + (piece ? '.' : '. Its other side still holds.'))
        // The other side of the hair is still in the hand.
        if (!piece) continue
      } else this.notice(type === 'release' ? called(hair) + ' came out by its root at ' + force(forceN) + '.' : called(hair) + ' snapped ' + arcMm.toFixed(1) + ' mm above the skin at ' + force(forceN) + '.')
      if (!piece) { this.grip = null; continue }
      // The part beyond a break stays in the hand, or the whole hair with its root.
      let index = 0, best = Infinity
      piece.line.forEach((p, i) => { const far = hypot(...p.map((x, k) => x - grip.at[k])); if (far < best) { best = far; index = i } })
      this.grip = {kind: 'piece', id: piece.id, index, start: grip.start, at: grip.at, target: grip.target, starts: grip.starts}
    }
    if (!this.chosenHair) this.hair = this.visibleHairs()[0]?.id || ''
    this.touch('state')
  }

  /** Moves what is held.
   * @param {any} target - a point in the head's own frame [mm]; for the head itself {position} or {quaternion} in the room [mm, none]; for a turned loc {angle} [rad]; for a fingertip a point on the skin, or {point, forceN} [mm, N]
   * @returns {undefined} the hand sets out for it; on a head that does not give way everything finds its new place at once when the case stands still
   * @equation none, it puts the parts together
   * @source this file
   * @limits none
   */
  drag(target) {
    const {grip} = this
    if (!grip) return
    if (!this.living && target.point) target = target.point
    if (grip.kind === 'turn' || grip.kind === 'move') {
      if (target.quaternion) this.targetRotation.fromArray(target.quaternion).normalize()
      if (target.position) this.targetPosition.fromArray(target.position).clampLength(0, 240)
      if (!this.playing) this.carryStill()
      return
    }
    if (grip.kind === 'crossing') {
      this.changed = true
      // The strand keeps its length, so its middle follows the hand only as far as it reaches.
      this.shift = pullCrossing(this.owners(), this.settings, target)
      this.relink()
      return
    }
    if (this.living && grip.kind !== 'probe') { this.dragLiving(target); return }
    if (this.playing) { grip.target = target; return }
    this.changed = true
    if (grip.kind === 'loc') {
      this.engine.pull(this.strands, grip.id, grip.index, target, this.settings)
      grip.pulled = true
      anchor(this.probes, this.owners(), this.head())
      this.measure()
    } else if (grip.kind === 'hair') {
      const f = this.currentHair()
      poseFilament(f.state, grip.index, target, this.strands.filter(h => h.id !== f.owner))
      resetFilament(f.state, this.head())
    } else poseTip(this.probes, this.owners(), this.head(), grip.id, target)
    this.moved(); this.touch('state')
  }
  /** Tells the hand on a head whose skin gives way where to go. The clock runs while it holds something.
   * @param {(number[]|object)} target - as in `drag`
   * @returns {undefined} changes grip
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  dragLiving(target) {
    const {grip, living} = this
    if (grip.kind === 'press') {
      const point = Array.isArray(target) ? target : target.point
      if (point) grip.uv = living.placeUnder(point)
      if (target.forceN >= 0) grip.forceN = target.forceN
    } else if (Array.isArray(target)) grip.target = target.slice()
    else if (target?.eye) grip.target = this.inSight(target)
    else if (Number.isFinite(target?.angle)) grip.wanted = target.angle
  }
  /** Where a hand with a loc goes that follows a pointer: as deep in the picture as the place where it took hold, but never behind skin. There it goes over the skin, still right under the pointer.
   * @param {object} aim - what the pointer asks for
   * @param {number[]} aim.point - its place at that depth [mm]
   * @param {number[]} aim.eye - where the picture is seen from [mm]
   * @returns {number[]} place for the point in the hand [mm]
   * @equation the last place on the way from the eye to `point` where the loc fits beside the head, looked for every 2 mm within 300 mm; it comes forward by at most 3 times the way of the pointer, so that nobody pulls hard with a small move at the edge of the head
   * @source geometry; who draws a loc over a face wants to see it in front of the face
   * @limits none
   */
  inSight({point, eye}) {
    const {grip, solver} = this
    if (grip.kind !== 'loc' && grip.kind !== 'twist') return point.slice()
    const way = point.map((x, k) => x - eye[k]), far = hypot(...way), at = t => eye.map((x, k) => x + t / far * way[k])
    // The skin answers only to what touches it, and not to what is deep in the head. So this comes from outside.
    const touches = t => { const place = at(t), free = solver.outside(grip.id, grip.index, place); return hypot(...free.map((x, k) => x - place[k])) > .1 }
    let near = max(0, far - 300)
    while (near < far && !touches(near + 2)) near += 2
    return near < far ? at(max(near, far - 3 * hypot(...point.map((x, k) => x - grip.start[k])))) : point.slice()
  }

  /** Opens the hand.
   * @returns {undefined} time runs on; in a case that stands still until everything has come to rest
   * @equation none, it puts the parts together
   * @source this file
   * @limits case-run-down
   */
  letGo() {
    const {grip, living} = this
    this.grip = null
    if (!grip) return
    if (living && holds.includes(grip.kind)) {
      const {release, break: snapped} = living.since
      const part = this.partOf(grip)
      if ((grip.kind === 'loc' || grip.kind === 'twist') && release + snapped) this.notice((part ? wholeOf(part).id : grip.id) + ' lost ' + [release && release + (release > 1 ? ' hairs' : ' hair') + ' by the root', snapped && snapped + (snapped > 1 ? ' hairs' : ' hair') + ' that snapped'].filter(Boolean).join(' and ') + '. Highest pull ' + force(living.peakN) + '.')
      if (grip.starts) this.runOut()
    } else if (grip.kind === 'loc' && !this.playing && grip.pulled) {
      this.engine.settle(this.strands, this.settings)
      this.keepPose()
    }
    this.touch('state')
  }

  // The held shape moves with the head, without swinging.
  carryStill() {
    this.position.copy(this.targetPosition)
    this.rotation.copy(this.targetRotation).normalize()
    this.resetHairFrames()
    anchor(this.probes, this.owners(), this.head())
    this.moved(); this.touch('state')
  }
  placeHead() {
    this.position.set(0, 0, 0); this.rotation.identity()
    this.targetPosition.copy(this.position); this.targetRotation.copy(this.rotation)
  }
  // Clear any tilt without launching the hair. The shape of the hair stays. `place` is where the head stands then [mm],
  // for a piece of scalp: that turns about its own middle, so its place changes with every turn.
  straighten(recentre = false, place = null) {
    if (!recentre && !this.playing && this.rotation.angleTo(upright) < 1e-10) return false
    this.halt(); this.settleGrowth(); this.mark()
    if (recentre) this.position.set(0, 0, 0)
    else if (place) this.position.fromArray(place).clampLength(0, 240)
    this.rotation.identity()
    this.targetRotation.identity(); this.targetPosition.copy(this.position)
    this.resetHairFrames()
    for (const h of [...this.inventory, ...this.allBodies]) delete h.velocity
    for (const h of this.loose) delete h.spin
    anchor(this.probes, this.owners(), this.head())
    this.moved(); this.measure(); this.touch('state')
    return true
  }

  // ---- Single hairs ---------------------------------------------------------

  // Every hair stands still as seen from its pore, wherever the skin has carried that.
  resetHairFrames(all = true) {
    const head = this.head()
    for (const r of this.released) {
      const now = movedHead(head, r.shift)
      if (all || !sameValue(now, r.state.frame)) resetFilament(r.state, now)
    }
  }
  // A number only names one follicle inside the grid it was drawn on.
  regroupAll() { this.released = []; this.hair = ''; this.pulled.clear(); this.living?.forget() }

  // Carry released hairs over to a new set of guides, where they still exist. `remade` tells which locs have got other holes.
  replant(reset, remade = () => false) {
    if (this.pulled.records.length) {
      if (this.pulled.altered) this.notice('Hairs that were pulled out of the surface of a loc went back into it. Undo brings them out again.')
      this.pulled.clear()
      if (!this.currentHair()) this.hair = ''
    }
    if (!this.released.length) return
    const cache = new Map(), next = []
    for (const r of this.released) {
      const h = this.find(r.owner)
      if (reset || !h || remade(r.owner) || r.serial >= footprint(h, this.settings).hairs) continue
      const key = h.id + '/' + r.patch
      if (!cache.has(key)) cache.set(key, geometryFor(h, this.settings, r.patch))
      const now = production(this.settings, h, r.serial), fate = this.living?.fate(r.id) ?? null
      if ((now.generation ?? 0) !== (r.generation ?? 0) || now.generation && !now.activeMm || fate?.state === 'out') continue
      try {
        const f = free(h, r.serial, cache.get(key), this.settings, this.head(), r.material, r.patch)
        if (!fate || this.living.shorten(f, fate.stubMm)) next.push(f)
      } catch { this.notice('A released hair could not be carried over. Undo restores it.', 'warning') }
    }
    if (next.length !== this.released.length) this.notice('Released hairs that no longer exist went back into their loc. Undo restores them.')
    this.released = next
    if (!this.currentHair()) this.hair = ''
  }

  /** Hairs that stay out of the drawing when another one is taken.
   * @returns {object[]} single hairs from the scalp [mm]
   * @equation all of them. On the square of scalp none, see `others` in lab/scalp/square.js
   * @source this file
   * @limits none
   */
  others() { return this.released }
  /** Takes one hair out of its loc, so that it can be looked at and pulled on its own.
   * @param {(number|string)} serial - number of a root hair of the chosen loc, or the name of a hair on the surface of any loc, see `surfaceId` in lab/scalp/surface.js [none]
   * @returns {object} {id, serial, line}: name, number, points [none, mm]
   * @equation none, it puts the parts together
   * @source this file
   * @limits as `loosen` here and in lab/scalp/surface-pull.js
   */
  takeHair(serial) {
    if (typeof serial === 'string') return this.takeSurface(serial)
    const h = this.find(this.active), id = hairId(h, serial)
    this.settleGrowth()
    this.halt()
    let f = this.released.find(r => r.id === id)
    if (!f) {
      if (this.changed) this.publish()
      const g = this.hairOf(h)
      if (!Number.isInteger(serial) || serial < 0 || serial >= g.userData.hairs) throw Error('Choose a hair number from 1 to ' + g.userData.hairs + '.')
      if (!g.userData.lengths?.[serial] && this.settings.arealRoots) throw Error(grown(this.settings) ? 'No hair stands in this pore today. The next one grows by its own clock.' : 'This hair has just shed. Move time forward for new growth.')
      if (this.living?.fate(id)?.state === 'out') throw Error('This hair has come out. Its pore is empty.')
      if (this.released.length >= freeHairLimit) throw Error('Put back one of the ' + freeHairLimit + ' released hairs first.')
      try { f = this.loosen(h, serial, g) }
      catch { throw Error('This hair cannot be released in its current shape.') }
      this.mark()
      this.released = [...this.others(), f]
    }
    this.selected = h.id
    this.hair = f.id
    this.touch('state', 'pose')
    return {id: f.id, serial, line: f.state.line}
  }
  /** Makes what is done to a hair a step of its own to undo, also when the hair was out of its loc before.
   * @param {number} steps - number of steps before the hair was taken [none]
   * @returns {undefined} keeps the case as it is now
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  stepSince(steps) { if (this.steps === steps) this.mark() }
  /** Takes a hair of the surface of a loc out of the drawing without pulling it.
   * @param {string} id - its name [none]
   * @returns {object} as `takeHair`
   * @equation none, it puts the parts together
   * @source lab/scalp/surface-pull.js
   * @limits as `loosen` in lab/scalp/surface-pull.js
   */
  takeSurface(id) {
    const {pulled} = this, {owner, stretch} = stretchOf(id) ?? {}, h = this.living && this.independent && this.owners().find(o => o.id === owner)
    if (!h) throw Error('There is no hair with the name ' + id + ' in this view.')
    this.settleGrowth()
    this.halt()
    if (!pulled.find(id)) {
      if (this.released.length + pulled.records.length >= freeHairLimit) throw Error('Put back one of the ' + freeHairLimit + ' released hairs first.')
      const record = this.loosenSurface(this.find(owner), stretch)
      this.mark()
      pulled.put(id, record)
    }
    this.selected = owner
    this.hair = id
    this.touch('state', 'pose')
    return {id, serial: stretch, line: pulled.lines(this.strands).find(l => l.id === id).line}
  }
  /** Makes a hair of the surface of a loc a hair of its own, in the place where it is drawn.
   * @param {object} h - guide of its loc now [mm]
   * @param {number} stretch - number of the free stretch [none]
   * @returns {object} record, see `loosen` in lab/scalp/surface-pull.js
   * @equation none, it puts the parts together
   * @source lab/scalp/surface-pull.js
   * @limits as there
   */
  loosenSurface(h, stretch) {
    const {settings: s, living, pulled} = this, shown = this.drawnFrom.find(b => b.id === h.id), surface = this.surfaceFor(shown)
    if (!(stretch < surface.from.length)) throw Error('Loc ' + h.id + ' has ' + surface.from.length + ' pieces of hair on its surface.')
    try { return pulled.loosen(surface, stretch, {guide: shown, end: endOf(this.bodyOf(h)), grown: {rate: s.rate, share: s.projection}, records: living.scalp.learn(h.id).records, settings: scalpOf(s)}) }
    catch { throw Error('This hair cannot be taken in its current shape.') }
  }
  /** Makes one hair of a loc a hair of its own, in the place where it is drawn now.
   * @param {object} h - guide of its loc [mm]
   * @param {number} serial - number of the hair [none]
   * @param {object} g - hairs of the loc as they are on show, result of `shapeOf` [mm]
   * @returns {object} released hair, see lab/individual.js; `shift` = movement of its pore with the skin, when there is any [mm]
   * @equation start = drawn line; then every piece gets its true length back, from the pore on, and the tip is led to where it was drawn
   * @source lab/release-pose.js for a head that does not give way; lab/scalp/drawn.js for what is drawn
   * @limits the hair can jump by the error of the drawing, up to a few tenths of a millimetre in a bent loc
   */
  loosen(h, serial, g) {
    const {settings: s, living, material} = this, others = this.strands.filter(t => t !== h), head = this.head()
    if (!living) return releasePose(h, serial, g, s, head, material, others)
    const shown = this.drawnFrom.find(b => b.id === h.id) ?? h, move = movement({from: shown.line, to: h.line, scalp: living.scalp})
    const plain = shown.line.every((p, i) => p.every((x, k) => abs(x - h.rest[i][k]) < 1e-10)), f = free(h, serial, plain ? g : this.shapeOf({...h, line: h.rest, _mat: h._mat, _start: h._start}), s, head, material)
    const left = this.leftOfHair(h, serial, g)
    if (left < Infinity && !living.shorten(f, left)) throw Error('Nothing of this hair stands on the skin.')
    living.carry([f])
    if (!plain || !move.still) {
      const {line, lengths} = f.state, drawn = hairNow(g, serial, move), back = f.shift ?? [0, 0, 0]
      for (let i = 1; i < line.length; i++) {
        const way = drawn[i].map((x, k) => x - drawn[i - 1][k]), far = hypot(...way) || 1
        line[i] = line[i - 1].map((x, k) => x + way[k] / far * lengths[i - 1])
      }
      poseFilament(f.state, line.length - 1, drawn[line.length - 1].map((x, k) => x - back[k]), movedGuides(others, f.shift))
    }
    resetFilament(f.state, movedHead(head, f.shift))
    return f
  }
  /** What is left on the head of a hair that stands in its loc.
   * @param {object} h - guide of its loc [mm]
   * @param {number} serial - number of the hair [none]
   * @param {object} g - result of `shapeOf` for what is drawn of this loc [mm]
   * @returns {number} length from its pore to where it snapped or was cut, alone or together with its loc; Infinity for a whole hair [mm]
   * @equation the shorter of both
   * @source `fate` in lab/scalp/host.js, `hairBelow` in lab/scalp/cuts.js
   * @limits cuts-crossing
   */
  leftOfHair(h, serial, g) {
    const end = endOf(this.bodyOf(h))
    return min(this.living.fate(hairId(h, serial))?.stubMm ?? Infinity, end < Infinity ? hairBelow(g, serial, end).mm : Infinity) // not a limit: nothing has happened to this hair
  }
  /** The hair that a pointer touches on the screen, whichever loc it belongs to and wherever it runs: from the scalp into a loc, wound round a loc or loose on its surface.
   * @param {object} pointer - {origin, direction}: pointer in head axes [mm, none]
   * @param {object} reach - {tolerance, pixel, skin}: how far beside the pointer a hair may be; size of a pixel of the screen there; how far away the pointer meets skin that is drawn, Infinity when it meets none, missing for the skin of the whole head [mm]
   * @returns {(object|null)} {h, kind, serial, index, f, pulled, at, surface, move}: guide of its loc; root, wound or loose; number of the hair, on the surface of the loc number of the free stretch; number of the point nearest to the pointer [none]; the released hair from the scalp when it is one already, or what `lines` in lab/scalp/surface-pull.js says of one that was pulled out of the surface; for a stretch in its drawn place: the place under the pointer [mm], the list of `surfaceFor` and how the loc has moved, see `movement` in lab/scalp/drawn.js; null when there is none
   * @equation the hair with the best `fit` in front of the skin and in front of the bodies of the locs
   * @source lab/scalp/drawn.js, lab/scalp/surface.js
   * @limits drawn-hidden, surface-core
   */
  findHair({origin, direction}, reach) {
    const {living} = this, size = hypot(...direction), ray = {origin, direction: direction.map(x => x / size)}, narrow = {tolerance: max(.04, reach.pixel), pixel: reach.pixel}
    const both = this.owners().map(h => {
      const shown = this.drawnFrom.find(b => b.id === h.id), surface = this.surfaceFor(shown), move = movement({from: shown.line, to: h.line, scalp: living.scalp}), end = endOf(this.bodyOf(h)), joints = jointsOnRay(surface, h.line, ray, reach.tolerance)
      // Beyond a cut there is nothing of the loc.
      if (joints && end < Infinity) joints.fill(0, floor(end) + 1)
      return {h, shown, surface, move, end, joints}
    })
    // The skin and the bodies of the locs hide what lies behind them.
    const sight = both.reduce((far, {surface, move, joints}) => joints ? min(far, coreOnRay(surface, move, ray, joints)) : far, (reach.skin ?? skinOnRay(living.scalp, ray)) + 1.5)
    let best = null, score = Infinity
    // When the pointer covers a hair, another one can only win in front of it.
    const covered = () => score < 1e7, near = () => covered() ? narrow : reach, view = () => covered() ? min(sight, score) : sight
    for (const {h, shown, move, end} of both) {
      const g = this.shapeOf(shown), {N} = g.userData, out = new Set(this.released.filter(r => r.owner === h.id).map(r => r.serial)), fates = new Map(living.lost().filter(e => e.owner === h.id).map(e => [e.serial, e]))
      const length = k => g.userData.lengths?.[k] || Infinity
      const pieces = k => out.has(k) || g.userData.lengths && !g.userData.lengths[k] && this.settings.arealRoots ? 0 : min(fates.has(k) ? floor(N * min(1, fates.get(k).stubMm / length(k))) : N, end < Infinity ? hairBelow(g, k, end).pieces : N)
      const hit = hairUnder(g, move, ray, near(), pieces, view())
      if (hit && hit.score < score) { score = hit.score; best = {h, kind: 'root', serial: hit.serial, index: hit.t > .5 ? hit.index : hit.index - 1, f: null, pulled: null} }
    }
    for (const {h, surface, move, end, joints} of both) {
      if (!joints) continue
      const out = new Set(this.pulled.records.filter(r => r.owner === h.id).map(r => r.serial)), off = beyond(surface, end), hit = surfaceUnder(surface, move, ray, near(), joints, {has: k => out.has(k) || off.has(k)}, view())
      if (hit && hit.score < score) { score = hit.score; best = {h, kind: kindNames[surface.kinds[surface.hair[hit.stretch]]], serial: hit.stretch, index: hit.index, f: null, pulled: null, at: hit.at, surface, move} }
    }
    const spot = {far: 0, along: 0, t: 0}
    /** Looks at a hair that is out of its loc. It becomes the best one when it fits the pointer better than all before.
     * @param {number[][]} line - its points [mm]
     * @param {object} found - what to return for it, without the number of the point [none]
     * @returns {undefined} changes best and score
     * @equation smallest `fit` over its pieces
     * @source `nearest` and `fit` in lab/scalp/drawn.js
     * @limits as `findHair`
     */
    const look = (line, found) => {
      for (let i = 1; i < line.length; i++) {
        nearest(ray.origin, ray.direction, line[i - 1], line[i], spot)
        const value = fit(spot, reach.pixel)
        if (spot.far <= reach.tolerance && spot.along > 0 && spot.along < sight && value < score) { score = value; best = {...found, index: spot.t > .5 ? i : i - 1} }
      }
    }
    for (const f of this.visibleHairs()) look(living.lineOf(f), {h: this.find(f.owner), kind: 'root', serial: f.serial, f, pulled: null})
    for (const pulled of this.pulled.lines(this.strands)) look(pulled.line, {h: this.find(pulled.owner), kind: kindNames[pulled.kind], serial: pulled.serial, f: null, pulled})
    return best
  }
  /** The hair that `pullHair` would take, without touching it. The screen lights it up before the hand closes.
   * @param {object} ray - {origin, direction}: pointer in head axes [mm, none]
   * @param {number} tolerance - how far beside the pointer a hair may be [mm]
   * @param {number} pixel - size of a pixel of the screen at that distance [mm]
   * @param {(number|undefined)} skin - how far away the pointer meets skin that is drawn. Two locs stand on two pieces of scalp: what hangs behind the rest of the head can be seen there [mm]
   * @returns {(object|null)} {id, kind, owner, serial, free, line, index}: the hair; root, wound or loose; whether it is out of its loc already; its points as they are drawn, on the surface of a loc those of the free stretch; the number of the one nearest to the pointer [none, mm]; null when the pointer touches no hair
   * @equation none, the search of `pullHair`
   * @source `findHair`
   * @limits as `findHair`
   */
  hairAt(ray, tolerance, pixel = 0, skin = undefined) {
    const {living} = this, found = living && this.independent && this.findHair(ray, {tolerance, pixel, skin})
    if (!found) return null
    const {h, kind, serial, index, f, pulled, surface, move} = found, owner = h.id
    if (pulled) return {id: pulled.record.id, kind, owner, serial, free: true, line: pulled.line, index}
    if (surface) {
      const line = []
      for (let i = surface.from[serial]; i <= surface.to[serial]; i++) line.push(move.near(surface.points[3 * i], surface.points[3 * i + 1], surface.points[3 * i + 2], surface.joint[i], [0, 0, 0], 1))
      return {id: surfaceId(owner, serial), kind, owner, serial, free: false, line, index}
    }
    const id = hairId(h, serial)
    if (f) return {id, kind, owner, serial, free: true, line: living.lineOf(f), index}
    const shown = this.drawnFrom.find(b => b.id === owner), g = this.shapeOf(shown), line = hairNow(g, serial, movement({from: shown.line, to: h.line, scalp: living.scalp})), fate = living.fate(id)
    // Of a hair that snapped or was cut, also together with its loc, only its lower part is there.
    const end = endOf(this.bodyOf(h)), last = min(fate ? floor((line.length - 1) * min(1, fate.stubMm / (g.userData.lengths?.[serial] || Infinity))) : line.length - 1, end < Infinity ? hairBelow(g, serial, end).pieces : Infinity)
    return {id, kind, owner, serial, free: false, line: line.slice(0, last + 1), index: min(last, index)}
  }
  /** Takes the hair under the pointer, at the point that the pointer touches. Nothing has to be chosen before.
   * @param {object} ray - {origin, direction}: pointer in head axes [mm, none]
   * @param {number} tolerance - how far beside the pointer a hair may be [mm]
   * @param {number} pixel - size of a pixel of the screen at that distance; a hair within it counts as covered by the pointer [mm]
   * @param {(number|undefined)} skin - how far away the pointer meets skin that is drawn, see `hairAt` [mm]
   * @returns {(object|null)} {id, kind, owner, serial, index, arcMm, at}: the hair; root, wound or loose; number of the held point, length from its pore, or from the place where it leaves the loc, to the hand, place of the hand [none, mm]; null when the pointer touches no hair
   * @equation none, it puts the parts together
   * @source this file
   * @limits case-hair-alone, case-one-hand; works on the two locs of the view with two locs
   */
  pullHair(ray, tolerance, pixel = 0, skin = undefined) {
    const {living} = this
    if (!living) throw Error('This head does not give way. Single hairs are pulled on the living scalp.')
    if (!this.independent) throw Error('Single hairs are pulled in the view with two locs or on the Scalp.')
    this.settleGrowth()
    this.letGo()
    const found = this.findHair(ray, {tolerance, pixel, skin})
    if (!found) return null
    let {h, kind, serial, index, f} = found
    if (!f && !found.pulled && this.others().length + this.pulled.records.length >= freeHairLimit) throw Error('Put back one of the ' + freeHairLimit + ' released hairs first.')
    if (kind !== 'root') return this.pullSurface(found)
    const entry = this.entry()
    if (!f) {
      try { f = this.loosen(h, serial, this.shapeOf(this.drawnFrom.find(b => b.id === h.id))) }
      catch { throw Error('This hair cannot be taken in its current shape.') }
    }
    this.remember(entry); this.future.length = 0
    this.selected = h.id
    this.hair = f.id
    const starts = !this.playing || !!this.stopping
    if (!found.f) {
      // A running case gets the hair with the next frame, so that a recording can be replayed.
      if (this.playing) { this.taken = structuredClone(f) }
      this.released = [...this.others(), f]
    }
    this.stir()
    f = this.currentHair()
    index = max(1, min(f.state.line.length - 1, index))
    this.gripHair(f, index)
    this.gripPercent = max(1, min(100, round(100 * this.grip.hand.contour / materialLength(f))))
    this.grip.starts = starts
    this.grip.first = true
    this.stopping = null
    living.begin()
    this.touch('state', 'pose')
    return {id: f.id, kind, owner: h.id, serial, index, arcMm: this.grip.hand.contour, at: this.grip.start.slice()}
  }
  /** Closes the hand on a hair of the surface of a loc.
   * @param {object} found - result of `findHair` [see there]
   * @returns {object} as `pullHair`
   * @equation none, it puts the parts together
   * @source lab/scalp/surface-pull.js
   * @limits as `pullHair`
   */
  pullSurface({h, kind, serial, index, pulled: free, at}) {
    const {living, pulled} = this, entry = this.entry(), starts = !this.playing || !!this.stopping, id = surfaceId(h.id, serial)
    if (!free) pulled.put(id, this.loosenSurface(h, serial))
    this.remember(entry); this.future.length = 0
    this.selected = h.id
    this.hair = id
    this.stir()
    const record = pulled.find(id)
    let [part, point] = free ? free.spots[index] : [0, 0]
    if (!free) {
      let best = Infinity
      pulled.lines(this.strands).find(l => l.record === record).line.forEach((x, i) => { const far = hypot(...x.map((v, k) => v - at[k])); if (far < best) { best = far; point = i } })
    }
    const {arcMm, place} = pulled.grab(record, part, point, h.line)
    // The step gets the hair as it is in the hand now, so that a recording can be replayed.
    this.taken = structuredClone(record)
    this.grip = {kind: 'hair', surface: true, id, index: point, start: place.slice(), at: place.slice(), target: place.slice(), starts, first: true}
    this.gripPercent = max(1, min(100, round(100 * arcMm / max(arcMm, record.parts.reduce((sum, p) => sum + p.state.lengths.reduce((a, b) => a + b, 0), 0)))))
    this.stopping = null
    living.begin(); pulled.begin()
    this.touch('state', 'pose')
    return {id, kind, owner: h.id, serial, index: point, arcMm, at: place.slice()}
  }
  /** Pulls one hair of the chosen loc straight along its own direction until something gives, without a pointer.
   * @param {number} serial - number of the hair [none]
   * @returns {object} {type, forceN, arcMm, curve}: 'release', 'break' or null; pull at that moment [N]; length of the stub [mm]; pairs of way and pull [mm, N]
   * @equation see `pluck` in lab/scalp/index.js
   * @source lab/scalp/index.js
   * @limits scalp-pluck
   */
  pluck(serial) {
    const {living} = this
    if (!living) throw Error('This head does not give way. Single hairs are pulled on the living scalp.')
    const {steps} = this
    this.takeHair(serial); this.stepSince(steps)
    const f = this.currentHair(), hand = living.grab(f, f.state.line.length - 1)
    living.begin()
    const {event, curve} = living.scalp.pluck(this.bearing, hand)
    this.afterHand(living.take(this.released))
    this.changed = true
    if (event) this.notice(event.type === 'release' ? called(event.hair) + ' came out by its root at ' + force(event.forceN) + '.' : called(event.hair) + ' snapped ' + event.arcMm.toFixed(1) + ' mm above the skin at ' + force(event.forceN) + '.')
    living.carry(this.released); this.resetHairFrames()
    this.measure()
    this.stir(); this.runOut()
    this.touch('state', 'pose')
    return {type: event?.type ?? null, forceN: event?.forceN ?? living.peakN, arcMm: event?.arcMm ?? 0, curve}
  }
  /** Cuts one hair of the chosen loc.
   * @param {object} at - where the scissors go [see below]
   * @param {number} at.serial - number of the hair [none]
   * @param {number} at.arcMm - length that stays on the head [mm]
   * @returns {object} {forceN, arcMm}: force at the blade, length that stays [N, mm]
   * @equation see `cut` in lab/scalp/index.js
   * @source lab/scalp/index.js
   * @limits scalp-cut-blade
   */
  cutHair({serial, arcMm}) {
    const {living} = this
    if (!living) throw Error('This head does not give way. Hairs are cut on the living scalp.')
    // A cut that is refused leaves the hair in its place and makes no step to undo. Where no hair stands, `takeHair` says why.
    const {steps} = this, h = this.find(this.active), fits = long => { if (!(arcMm > 0 && arcMm < long)) throw Error('This hair is ' + long.toFixed(1) + ' mm long.') }
    const free = typeof serial === 'string' || this.released.some(r => r.owner === h.id && r.serial === serial), g = free ? null : this.shapeOf(this.drawnFrom.find(b => b.id === h.id)), long = g?.userData.lengths?.[serial]
    if (long) fits(min(long, this.leftOfHair(h, serial, g)))
    this.takeHair(serial)
    fits(materialLength(this.currentHair()))
    this.stepSince(steps)
    const {forceN} = living.scalp.cut({kind: 'hair', loc: h.id, serial, arcMm})
    this.afterHand(living.take(this.released))
    this.changed = true
    if (!this.playing) { this.stir(); this.runOut() }
    this.touch('state', 'pose')
    return {forceN, arcMm}
  }
  /** Single hairs as they are drawn now.
   * @returns {object[]} entries {id, kind, owner, serial, line, diameterMm, held}: name; root, wound or loose; loc; number, on the surface of a loc that of the free stretch [none]; points and width [mm]; true for the one in the hand. A hair from the surface that has come apart gives one entry for each part, the others with #2, #3 behind the name
   * @equation see `lineOf` in lab/scalp/host.js and `lines` in lab/scalp/surface-pull.js
   * @source lab/scalp/host.js, lab/scalp/surface-pull.js
   * @limits host-stretch, pull-straight
   */
  hairLines() {
    const {grip, living} = this, held = grip?.kind === 'hair' && !grip.surface ? grip.id : null, hand = held && living ? {...grip.hand, target: grip.at} : null
    return [...this.visibleHairs().map(r => ({id: r.id, kind: 'root', owner: r.owner, serial: r.serial, line: living ? living.lineOf(r, hand) : r.state.line, diameterMm: r.diameterMm, held: r.id === held})),
      ...this.pulled.lines(this.strands, grip?.surface ? {id: grip.id, target: grip.at} : null).map(({id, kind, owner, serial, line, diameterMm, held: mine}) => ({id, kind: kindNames[kind], owner, serial, line, diameterMm, held: mine}))]
  }
  // The hair closest to a pointer ray, in the frame of the head.
  pickHair({origin, direction}, tolerance) {
    const h = this.find(this.active)
    this.settleGrowth()
    if (this.changed && !this.playing) this.publish()
    const taken = new Set(this.released.filter(r => r.owner === h.id).map(r => r.serial))
    for (const e of this.living?.lost() ?? []) if (e.owner === h.id && e.state === 'out') taken.add(e.serial)
    const ray = new Ray(vec(origin), vec(direction).normalize())
    const serial = closestHair(this.hairOf(h), ray, max(.14, tolerance), taken)
    return serial < 0 ? null : this.takeHair(serial)
  }
  // Where a hair runs, without freeing it.
  showHair(serial) {
    const h = this.find(this.active), id = hairId(h, serial), f = this.released.find(r => r.id === id)
    this.settleGrowth()
    if (f) { this.hair = f.id; this.touch('state', 'pose'); return {id, serial, line: f.state.line, diameterMm: f.diameterMm, free: true} }
    const {points, diameterMm} = sample(h, serial, this.hairOf(h))
    return {id, serial, line: points, diameterMm, free: false}
  }
  selectHair(id) {
    const f = this.released.find(r => r.id === id) ?? this.pulled.find(id)
    if (!f) return
    if (f.owner !== this.active) this.choose(f.owner)
    this.hair = f.id
    this.selected = f.owner
    this.touch('state', 'pose')
  }
  putHairBack(id = this.hair) {
    this.halt(); this.mark()
    this.released = this.released.filter(r => r.id !== id)
    this.pulled.put(id)
    this.hair = this.visibleHairs()[0]?.id || ''
    this.touch('state', 'pose')
  }
  setHairMaterial(name) {
    if (!Object.hasOwn(filamentFlexure, name)) throw Error('Unknown bending model')
    this.material = name
    const f = this.currentHair()
    if (f && f.material !== name) {
      this.halt(); this.mark()
      f.material = name
      f.state.effectiveFlexure = filamentFlexure[name]
      this.resetHairFrames()
    }
    this.touch('state', 'pose')
  }
  setGrip(percent) { this.gripPercent = percent; this.touch('state', 'pose') }

  /** What is known about a hair from the surface of a loc that is out of it.
   * @param {string} id - its name, see `surfaceId` in lab/scalp/surface.js [none]
   * @returns {(object|null)} {id, serial, kind, free, length, diameterMm}: name, number, wound or loose, always true, length of the piece that is out, width [none, mm]; null when it is not out
   * @equation length = sum of the distances of its points
   * @source `lines` in lab/scalp/surface-pull.js
   * @limits as there
   */
  surfaceReadings(id) {
    const l = this.pulled.lines(this.strands).find(l => l.id === id)
    return l ? {id, serial: l.serial, kind: kindNames[l.kind], free: true, length: l.line.reduce((sum, p, i) => i ? sum + hypot(...p.map((x, k) => x - l.line[i - 1][k])) : 0, 0), diameterMm: l.diameterMm} : null
  }
  // Everything known about one hair of the active loc.
  hairReadings(serial) {
    if (typeof serial === 'string') return this.surfaceReadings(serial)
    const h = this.find(this.active), total = footprint(h, this.settings).hairs
    const k = min(total - 1, max(0, serial)), p = production(this.settings, h, k), f = this.released.find(r => r.id === hairId(h, k))
    const out = {id: hairId(h, k), serial: k, total, paused: p.paused, rate: p.rate, produced: p.produced, active: p.activeMm ?? p.produced,
      phase: p.phase ?? null, generation: p.generation ?? 0, shed: p.shedMm ?? 0, free: !!f, ...(this.living ? {root: this.living.rootFacts(h.id, k), fate: this.living.fate(hairId(h, k))} : {})}
    if (f) {
      const at = gripAt(f, this.gripPercent)
      Object.assign(out, {length: materialLength(f), diameterMm: f.diameterMm, gripMm: f.state.lengths.slice(0, at).reduce((a, b) => a + b, 0), material: f.material})
    }
    return out
  }
  hairRecord() {
    const f = this.currentHair()
    return f && {version: 'LocLab.Fibre.1', units: 'mm', head: this.head(), day: this.settings.ageDays,
      production: production(this.settings, this.find(f.owner), f.serial), gripPercent: this.gripPercent, record: f}
  }

  // ---- Hairs that cross the part ---------------------------------------------

  crossings() {
    this.askToMeet(); this.settleGrowth()
    return this.owners().flatMap((h, i, both) => trace(h, this.hairOf(h), both[1 - i], this.released, this.settings))
  }
  crossingRecord() {
    const s = this.settings
    return {version: 'LocLab.Part.1', pair: this.pair.slice(), settings: {...s}, edits: this.edits,
      scope: s.coherentRoots ? 'generated root paths' : 'first 10 mm',
      notes: 'Angular projection of generated geometry. First sample distance in mm from the pore. Pulls do not certify separation. X01 is a separate optional crossing.',
      status: 'unresolved', entries: this.crossings()}
  }
  nextCrossing() {
    const list = this.crossings(), entry = list[(list.findIndex(e => e.id === this.lastCrossing) + 1) % list.length]
    if (!entry) return null
    this.lastCrossing = entry.id
    this.choose(entry.owner)
    return {...this.showHair(entry.serial), entry, count: list.length}
  }
  // The trial that follows touching hairs across the part of the pair.
  part(action, ...args) {
    this.olderOnly('The trial at the part')
    if (!partActions.has(action)) throw Error('Unknown action ' + action)
    if (action === 'scan') { this.askToMeet(); this.settleGrowth() }
    return this.parting[action](...args)
  }
  // Everything that a trial of root contact starts from. It runs in a worker of
  // its own and takes the exact hairs of every loc on screen.
  contactSetup({amplitudeMm, friction, steps, compare}, view = {}) {
    this.olderOnly('The trial of root contact')
    if (!(amplitudeMm >= 0 && amplitudeMm <= .24 && friction >= 0 && friction <= 1 && [4, 8, 16].includes(steps) && typeof compare === 'boolean'))
      throw Error('The press can be 0 to 240 µm and the friction 0 to 1.')
    const {settings: s} = this
    if (this.visibleHairs().length || this.pulled.altered) throw Error('Put the hairs that were taken out back first. Their shape has changed.')
    if (!s.arealRoots || !s.coherentRoots) throw Error('This test needs roots that loosen over time. Turn that on in the Growth card.')
    this.pause(); this.askToMeet(); this.settleGrowth()
    if (this.strands.some((h, i) => sectionKey(h, s) !== this.sections[i].key)) this.publish()
    if (capacity(this.strands, s).points > 42000000) throw Error('This head has more hair than the test can hold. Show only the two chosen locs and run it again.')
    const [a, b] = this.owners()
    return {
      config: {gravity: new Vector3(0, 0, -s.gravity).applyQuaternion(this.rotation.clone().invert()).toArray(), axis: vec(b.p).sub(vec(a.p)).normalize().toArray(), amplitudeMm, friction, steps, compare},
      sections: this.strands.map(h => { const {hairs} = footprint(h, s), N = resolution(h, s); return {id: h.id, hairs, N, n: hairs * (N + 1)} }),
      keys: this.sections.map(section => section.key), pair: this.pair.slice(), settings: {...s}, input: this.snapshot(view),
    }
  }
  showCrossing(on) {
    if (this.settings.cross === on) return
    this.halt(); this.settleGrowth(); this.mark()
    this.settings.cross = on
    this.relink(); this.measure(); this.touch('state')
  }

  // ---- Measuring ------------------------------------------------------------

  raisePeaks(now, skin) {
    const {peaks} = this
    peaks.overlap = max(peaks.overlap || 0, now.overlap)
    peaks.strain = max(peaks.strain || 0, now.strain)
    peaks.skin = max(peaks.skin || 0, skin)
  }
  measure() {
    const now = clearance(this.allBodies)
    this.info = {...this.engine.metrics(this.bodies, this.facade), clearance: now}
    this.raisePeaks(now, this.info.maxSkinIntrusion)
  }
  /** Growth of one loc, summed over its hairs.
   * @param {string} id - name of the loc [none]
   * @returns {any} for a loc that is made of its own hairs what `summaryOf` in lab/hair/summary.js gives and `neighbours` as in `neighboursOf` in lab/hair/ties.js, else lengths [mm], rate [mm/day] and history
   * @equation none, bookkeeping
   * @source lab/hair/summary.js, lab/hair/ties.js, lab/follicles.js
   * @limits the first time on a day the locs beside it have to grow for it, up to eight of them
   */
  growthOf(id = this.active) {
    if (grown(this.settings)) {
      const [h] = this.handled([this.find(id)])
      return {id, ...summaryOf(h, this.settings), neighbours: neighboursOf(h, this.beside(h), this.settings)}
    }
    const h = this.find(id), s = this.settings, {samples, ...sum} = sectionLedger(h, s)
    return {...sum, id, history: h.history ?? null, length: this.leftNow(h), startLength: h.history?.baseLength ?? h.L,
      startLoose: h.history?.baseLoose ?? h.traits.growth, loose: h.history?.loose ?? h.traits.growth, rate: h.history?.rate ?? s.rate}
  }

  /** How long a loc is today, with what scissors left of it.
   * @param {object} h - guide of the whole loc [mm]
   * @returns {number} length along it from the skin [mm]
   * @equation none, see `leftOf`
   * @source `leftOf` in lab/scalp/cuts.js
   * @limits as `leftOf`
   */
  leftNow(h) { return this.cuts.length ? leftOf(h, this.cuts, this.settings.ageDays, this.stemMm(h)) : h.L }
  /** What a loc of another case says about itself, without that case being on screen.
   * @param {object} of - that case: settings, own values of single locs (`edits`) and what is done to it (`care`) [as in lab/settings.js]
   * @param {string} [id] - name of the loc [none]
   * @returns {any} the same as `growthOf` gives for a loc that is made of its own hairs; null when that case has none of this name [mm, g, days]
   * @equation none, bookkeeping
   * @source lab/hair/summary.js, lab/hair/ties.js
   * @limits null for the older kind of locs. The loc and the ones beside it grow for it, up to nine of them
   */
  growthIn({settings, edits, care}, id = this.active) {
    if (!grown(settings)) return null
    const grid = this.gridOf({settings, edits, events: care}), own = grid.find(g => g.id === id)
    if (!own) return null
    const of = cells => sectionsOf(settings, edits, care, cells).map(x => x.h), [h] = of([own])
    return {id, ...summaryOf(h, settings), neighbours: neighboursOf(h, of(grid.filter(g => g.id !== id && adjacent(h, g))), settings)}
  }

  // What one loc is made with: drawn by chance or set by hand.
  traitsOf(id = this.active) {
    const h = this.find(id), {history} = h
    return {diameter: 2 * h.r, length: history?.baseLength ?? h.L, growth: history?.baseLoose ?? h.traits.growth, rate: history?.rate ?? this.settings.rate, u: h.offset[0], v: h.offset[1]}
  }
  // The whole head in numbers. With `everyHair` it is the file that people
  // save: every loc, every hair and the comparison with published rates.
  growthReport(everyHair = false) {
    if (grown(this.settings)) return {
      version: 'LocLab.Growth.2', units: {length: 'mm', weight: 'g', time: 'days'}, settings: {...this.settings}, events: this.care, selected: this.active,
      ...headOf(this.handled(this.inventory), this.settings), ...(everyHair ? {hairs: Object.fromEntries(this.inventory.map(h => [h.id, this.hairsOf(h.id)]))} : {}),
    }
    const report = growthReport(this.settings, this.inventory, this.active, everyHair)
    if (this.cuts.length) this.inventory.forEach((h, i) => { report.sections[i].currentLength = this.leftNow(h) })
    return report
  }
  // What the growth card shows: the head, the chosen loc and how the loose
  // hair at its root changed from day to day.
  growthSummary() {
    if (grown(this.settings)) return headOf(this.handled(this.inventory), this.settings)
    const {sections, hairTotals, comparison, locking, selected} = this.growthReport(), row = sections.find(r => r.id === selected)
    // Pairs that can hand on a pull, strongest first.
    const holding = sections.flatMap(r => (r.links ?? []).filter(l => l.loading?.stations && r.id < l.id)
      .map(l => ({pair: [r.id, l.id], weight: l.loading.effective, stations: l.loading.stations}))).sort((a, b) => b.weight - a.weight)
    return {locs: sections.length, hairTotals, comparison, locking: locking ?? null, row, trend: row ? looseTrend(this.settings, row) : [], holding}
  }
  // The same head with today's care, without care and with a retwist today.
  matched() { this.olderOnly('This comparison'); return matchedTable(this.settings, this.find(this.active)) }
  matchedFile() { this.olderOnly('This comparison'); return matchedRows(this.settings, this.inventory, this.edits) }
  // The last run as a file: where it started, every input and where it ended.
  motionRecord() {
    this.pause()
    return this.recording?.end ? this.recording : null
  }

  // ---- Undo -----------------------------------------------------------------

  // A light copy of the case. Guides are kept by reference, because they can
  // always be generated again from the settings. Only their pose is copied.
  entry(label = '') {
    // Locs that still have to grow have no shape that could be kept. Then the case is enough, and they are laid when somebody comes back to it.
    if (this.due) {
      const {due, settings, locks, edits, pair, selected, events, scope, gripPercent, material, cuts} = this
      return {label, due: {resetSections: due.resetSections}, settings: {...settings}, locks: [...locks], edits, cuts, pair: pair.slice(), selected, events, scope, gripPercent, material, generatedAt: settings.gravity, inventory: null}
    }
    this.pin()
    const pose = new Map()
    for (const h of this.inventory) {
      const flat = new Float64Array(3 * h.line.length), {line, velocity, roll} = this.poseOf(h)
      line.forEach((p, i) => { flat[3 * i] = p[0]; flat[3 * i + 1] = p[1]; flat[3 * i + 2] = p[2] })
      pose.set(h.id, {line: flat, velocity: velocity ? Float64Array.from(velocity) : null, roll: roll ? Float64Array.from(roll) : null, feed: h.feed})
    }
    return {
      label, settings: {...this.settings}, locks: [...this.locks], edits: this.edits, pair: this.pair.slice(), selected: this.selected,
      events: this.events, cuts: this.cuts, loose: this.keptParts(),
      staticPose: this.staticPose, settling: this.resting, generatedAt: this.generatedAt, formedWith: {...this.formedWith}, changed: this.changed, ticks: this.ticks, shift: this.shift.slice(),
      peaks: {...this.peaks}, head: this.head(), scope: this.scope, inventory: this.inventory, pose, carried: this.carried,
      probes: structuredClone(this.probesAtHome()), archive: structuredClone([...this.archive]), released: structuredClone(this.released),
      hair: this.hair, gripPercent: this.gripPercent, material: this.material, older: this.older, rests: this.rests,
      scalp: this.living?.scalp ? this.living.snapshot() : null, pulled: this.pulled.snapshot(), awaiting: this.awaiting,
    }
  }
  mark(label = '') {
    this.steps++
    // Locs that never finished growing were never seen. Their change becomes part of the one that takes its place.
    if (!this.due) this.remember(this.entry(label))
    this.future.length = 0
    this.touch('state')
  }
  // Older steps drop their guides and generate them again when needed.
  remember(entry) {
    this.past.push(entry)
    if (this.past.length > undoLimit) this.past.shift()
    const old = this.past.at(-1 - keptInventories)
    if (old) old.inventory = null
  }
  get canUndo() { return this.past.length > 0 }
  get canRedo() { return this.future.length > 0 }
  undo() {
    const last = this.past.pop()
    if (!last) return
    this.steps++
    this.halt()
    this.future.push(this.entry(last.label))
    this.bringBack(last)
  }
  redo() {
    const next = this.future.pop()
    if (!next) return
    this.steps++
    this.halt()
    this.remember(this.entry(next.label))
    this.bringBack(next)
  }
  bringBack(e) {
    this.halt()
    this.due = null
    if (e.due) {
      const {settings, locks, edits, pair, selected, events, scope, gripPercent, material, cuts} = e
      Object.assign(this, {settings: {...settings}, locks: new Set(locks), edits, cuts, pair: pair.slice(), selected, events, scope, gripPercent, material})
      this.regroupAll()
      this.generate(e.due)
      return
    }
    this.awaiting = e.awaiting
    this.events = e.events ?? []
    let {inventory} = e
    if (!inventory) {
      inventory = this.guides({...e.settings, gravity: e.generatedAt, ...e.formedWith}, e.edits, e.pair, e.older, this.events)
      if (e.rests) inventory = resting(inventory, e.rests)
    }
    for (const h of inventory) {
      const saved = e.pose.get(h.id)
      for (let i = 0; i < h.line.length; i++) h.line[i] = [saved.line[3 * i], saved.line[3 * i + 1], saved.line[3 * i + 2]]
      for (const key of ['velocity', 'roll']) if (saved[key]) h[key] = Array.from(saved[key]); else delete h[key]
      if (saved.feed) h.feed = saved.feed; else delete h.feed
    }
    Object.assign(this, {
      inventory, settings: {...e.settings}, locks: new Set(e.locks), edits: e.edits, cuts: e.cuts, loose: [], pair: e.pair.slice(), selected: e.selected,
      staticPose: e.staticPose, generatedAt: e.generatedAt, formedWith: {...e.formedWith}, changed: e.changed, ticks: e.ticks, shift: e.shift.slice(), peaks: {...e.peaks},
      scope: e.scope, carried: e.carried, probes: structuredClone(e.probes), archive: new Map(structuredClone(e.archive)),
      released: structuredClone(e.released), hair: e.hair, gripPercent: e.gripPercent, material: e.material, older: e.older, rests: e.rests, glanced: null,
    })
    this.position.fromArray(e.head.position); this.rotation.fromArray(e.head.quaternion)
    this.targetPosition.copy(this.position); this.targetRotation.copy(this.rotation)
    this.crop()
    this.pulled.restore(e.pulled ?? [])
    this.plant(e.scalp, true)
    this.bringParts(e.loose)
    this.recall()
    this.publish(); this.measure(); this.touch('state')
    // The skin was on its way back when this state was kept. It goes on from there.
    if (e.settling) { this.stir(); this.runOut() }
  }

  // ---- Saved cases ----------------------------------------------------------

  /** The complete case as a file.
   * @param {object} view - what only the screen knows: {camera, display, trace, showProbes}: the camera, the layer on show and the highlights [see `checkedPose` in lab/case-file.js]
   * @param {boolean} exact - true for a recording, which needs every loc where it is at this moment; false: in a case that stands still the locs are saved in their places [none]
   * @returns {object} the case; its lists belong to the case, copy them to keep them [see there]
   * @equation none, bookkeeping
   * @source this file
   * @limits case-place
   */
  snapshot(view = {}, exact = false) {
    this.settleGrowth()
    this.pin()
    const s = this.settings, {camera, display = 'hair', trace: traced = false, showProbes = false} = view, placed = this.resting && !exact
    const strands = placed || this.cuts.length ? this.strands.map(h => ({...h, ...(placed ? this.poseOf(h) : motionOf(this.bodyOf(h), h.line.length))})) : this.strands, loose = this.keptParts(exact), find = id => strands.find(h => h.id === id) ?? this.find(id)
    for (const [key, group] of this.archive) anchor(group.probes, key.split(',').map(find), this.head())
    // What was done to each loc follows from the list of events.
    const own = list => grown(s) ? list.map(({care, near, was, ...h}) => h) : list
    return {
      version: 'LocLab.3', ...(this.carried ? {feedStats: this.carried} : {}), ...(this.independent ? {independentPair: true} : {}),
      ...(this.events.length ? {events: this.events} : {}),
      // A hair that has gone back into the surface of its loc is no longer chosen.
      released: this.released, hairIdNow: this.released.some(r => r.id === this.hair) || this.pulled.find(this.hair) ? this.hair : '', gripPercent: this.gripPercent, showProbes, staticPose: this.staticPose,
      // Which laws have grown it. With a higher number than its own an older LocLab knows that it can't understand everything in here.
      grownBy: generatorVersion,
      settings: {...s}, scope: this.scope, generatedAt: this.generatedAt, ...(this.living ? {formedWith: {...this.formedWith}} : {}), changed: this.changed, locks: [...this.locks],
      edits: this.edits, ...(this.cuts.length ? {cuts: this.cuts} : {}), ...(loose.length ? {loose} : {}), pair: this.pair.slice(), shift: this.shift, selected: this.selected, strands: own(strands),
      background: own(s.patch ? this.inventory.filter(h => !this.pair.includes(h.id)) : []), head: this.head(), ticks: this.ticks, camera,
      crossing: this.crossing, probes: placed ? this.probesAtHome() : this.probes, archive: [...this.archive],
      metrics: {...this.engine.metrics(this.bodies, this.facade), clearance: clearance(this.allBodies)}, peaks: this.peaks, display, trace: traced,
      ...(this.living ? {scalp: this.living.toJSON(), pulled: this.pulled.records} : {}), ...(placed ? {settling: true} : this.living && this.playing && !exact ? {moving: true} : {}),
    }
  }

  // Replace the case with a saved one. Returns the saved view. Nothing changes
  // if any part of the file fails its check.
  restore(record) {
    const make = (settings, edits, pair, older, events) => this.guides(settings, edits, pair, older, events)
    // Reading a file can touch the guides on screen when both are the same set.
    const now = this.inventory.length ? this.entry('Open file') : null
    // The clock stops before the file is read. While it ends, locs go to their places, and that would overwrite the lines from the file.
    this.halt()
    const {changed} = record
    let c, archive, scalp = null, pulled = []
    try {
      c = checkedPose(record, this.independent, make)
      if (c.regrown) { record = withoutPose(record, !grown(c.settings)); archive = new Map() }
      else for (const h of c.inventory) {
        h.line = c.lines.get(h.id).map(p => p.slice())
        if (c.velocities.has(h.id)) h.velocity = c.velocities.get(h.id)
        if (c.rolls.has(h.id)) h.roll = c.rolls.get(h.id)
        if (c.feeds.has(h.id)) h.feed = c.feeds.get(h.id)
      }
      if (!c.regrown) ({archive} = checkedAttachments(record, c))
      if (this.living && record.scalp) { scalp = readHost(record.scalp); pulled = readPulled(record.pulled ?? [], c.inventory) }
    } catch (error) {
      if (now) this.bringBack(now)
      throw error
    }
    const {legacy, regrown} = c, settings = this.dressed(c.settings), plain = this.living && !hasScalp(record.settings)
    this.awaiting = this.due = null
    Object.assign(this, {
      older: c.older, rests: c.rests, glanced: null, inventory: c.inventory, cuts: c.cuts, loose: [], settings, locks: new Set(plain ? [...c.locks, ...scalpKeys] : c.locks), edits: c.edits, pair: c.pair.slice(), selected: !regrown || c.pair.includes(record.selected) ? record.selected || '' : '',
      events: c.events,
      staticPose: record.staticPose ?? (!record.changed && record.ticks === 0 && settings.gravity === 9.81),
      generatedAt: c.gravity, formedWith: c.formedWith, changed: legacy ? true : !!record.changed, ticks: record.ticks, shift: record.shift.slice(),
      peaks: legacy ? {} : {...record.peaks}, archive, scope: record.scope ?? 'unlocked', carried: record.feedStats || null,
      released: record.released || [], hair: record.hairIdNow || '', gripPercent: record.gripPercent ?? 100,
    })
    this.position.fromArray(record.head.position); this.rotation.fromArray(record.head.quaternion)
    this.targetPosition.copy(this.position); this.targetRotation.copy(this.rotation)
    this.crop()
    this.pulled.restore(pulled)
    this.probes = legacy || regrown ? makeProbes(this.owners()) : record.probes
    if (legacy || regrown) anchor(this.probes, this.owners(), this.head())
    try { this.replantFile(scalp, !regrown); this.bringParts(c.loose) } catch (error) {
      if (now) this.bringBack(now)
      throw error
    }
    if (now) { if (!now.due) this.remember(now); this.future.length = 0 }
    if (plain) this.notice('This file is from before the living scalp. It got the usual scalp, and all its settings are locked.')
    else if (regrown) this.notice('This case is from ' + (record.grownBy > generatorVersion ? 'a newer' : 'an older') + ' version. Its locs ' + (grown(settings) ? 'were grown anew and can look different.' : 'lie on the head by their own weight now.') + (changed ? ' What you had pulled is at rest again.' : ''))
    else if (this.living && !Object.hasOwn(record.settings, 'hangs')) this.notice('This file is from before locs hung by their own weight, so they stand in the arches of that time. “Let the hair hang” in the Tools card brings them down.')
    this.publish(); this.measure(); this.noteOpened(); this.touch('state')
    if (this.living && record.settling) { this.stir(); this.runOut() }
    return {camera: c.camera, display: ['hair', 'roots', 'guide'].includes(record.display) ? record.display : 'hair',
      trace: settings.cross && !!record.trace, showProbes: record.showProbes ?? false}
  }
}
