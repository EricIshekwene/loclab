// Follows the hairs that touch across one part, from one day to the next, and
// pulls them. Nothing here changes the case. It works next to the simulator,
// without a page, and hands back plain data: numbers to read, lines to draw.
import {Vector3} from 'three'
import {component, seedGrips, site as markOn, trackGrips} from './bridges.js'
import {addScan, keyOf} from './contacts.js'
import {materialPaths, scanMaterial} from './material.js'
import {solveBundle} from './network.js'
import {extractPair, pull} from './pull.js'

const {max} = Math
const dates = ['ageDays', 'serviceDay', 'separationDay', 'capture']

// Names everything that has to stay the same while a trial follows a part.
export function caseKey({s, pair, edits}) {
  const settings = Object.keys(s).sort().filter(k => !dates.includes(k)).map(k => [k, s[k]])
  const owners = pair.map(h => {
    const start = h._start ?? h
    return [h.id, h.seed, h.box, h.p, h.offset, h.r, start.history?.baseLoose ?? start.traits?.growth,
      start.history?.baseLength ?? start.L, start.history?.rate ?? s.rate]
  })
  return JSON.stringify([settings, owners, edits])
}

// Why nothing can be scanned right now.
export function unavailable({s, pair, released, changed, playing}) {
  if (playing || changed) return 'The locs were pulled or moved, so their hairs run differently now. Put the hair back to rest first.'
  if (!s.arealRoots) return 'This older case has no single hairs. Start a new head first.'
  if (released.some(r => pair.some(h => h.id === r.owner))) return 'One of these hairs is taken out. Put it back first.'
  return ''
}

// `read` gives the case as it is now: {s, pair, edits, released, changed,
// playing, geometry()}. Geometry is only worked out for a scan.
export class Parting {
  constructor(read) { this.read = read; this.clear() }

  clear() {
    this.key = null
    this.log = []
    this.runs = []
    this.material = null
    this.now = null
    this.place = null
    this.pulled = null
    this.dropGrips()
  }
  dropGrips() { this.grips = []; this.initial = []; this.steps = []; this.since = null; this.frame = null }

  // Look at the case again. Another case, another pair or an earlier day starts
  // over. Another date keeps the history, but needs a new scan.
  sync() {
    const state = this.read(), {now} = this, day = state.s.ageDays
    this.problem = unavailable(state)
    this.note = ''
    if (this.problem) { this.now = this.frame = null; return null }
    if (this.key !== null && (caseKey(state) !== this.key || day < this.log.at(-1)?.day)) { this.clear(); this.note = 'The case is different now, so this trial starts again.' }
    else if (now && (state.pair.some((h, i) => h !== now.guides[i]) || dates.some(k => state.s[k] !== now.settings[k]))) this.now = this.frame = null
    return state
  }
  needed() {
    const state = this.sync()
    if (!state) throw Error(this.problem)
    return state
  }
  // The scanned hairs, for the functions that read them.
  scanned() {
    const state = this.needed()
    if (!this.now) throw Error('Scan this day first.')
    return {...state, geometry: this.now.geometry}
  }

  scan() {
    const state = this.needed(), {s, pair, edits} = state, geometry = state.geometry()
    const {scan, material} = scanMaterial({s, pair, geometry}, this.material), row = addScan(this.log, s.ageDays, scan)
    this.key = caseKey(state)
    this.material = material
    this.now = {day: s.ageDays, settings: {...s}, edits: structuredClone(edits ?? {}), guides: pair.slice(), geometry, scan, row}
    this.frame = null
    this.pulled = null
    if (this.grips.length) this.bundle('scan', {limit: this.steps.at(-1)?.limit})
    return this.report()
  }

  report() {
    const state = this.sync(), {now, log, material} = this
    if (!state) return {problem: this.problem, note: '', scan: null, places: 0, bundle: null}
    return {
      problem: '', note: this.note, pair: state.pair.map(h => h.id), day: state.s.ageDays, scannedDays: log.map(r => r.day), places: material?.sites.length ?? 0,
      scan: now && {
        hairs: now.scan.hairs[0] + now.scan.hairs[1], empty: now.scan.emptyPores[0] + now.scan.emptyPores[1], pairs: now.scan.pairs.length,
        added: material.scans.at(-1).added, counts: material.counts, before: log.at(-2)?.day ?? null,
        repeated: now.row.repeated, fresh: now.scan.pairs.length - now.row.repeated, absent: now.row.absent,
        tested: new Set(this.runs.filter(r => r.day === now.day).map(r => keyOf(r.contact))).size,
      },
      bundle: this.bundleReport(),
    }
  }

  // ---- One place where two hairs touched, followed over time ----------------

  placeAt(id) {
    const state = this.scanned(), site = this.material.sites[id - 1]
    if (!site) throw Error('There is no place with this number.')
    this.place = id
    const {A, B, state: how, gapMm} = site.current, paths = materialPaths(state, site)
    return {id, since: site.day, day: this.material.day, a: site.a, b: site.b, state: how, gapMm, from: [site.A.arcMm, site.B.arcMm], now: [A, B].map(m => ({state: m.state, arcMm: m.arcMm})),
      lines: paths.map(p => ({side: p.side, points: p.points})), marks: paths.filter(p => p.at).map(p => ({side: p.side, at: p.at})), owner: paths[0]?.owner ?? null}
  }
  // The next place in the wanted state, after the given one.
  nextPlace(from, wanted, step = 1) {
    this.scanned()
    const {sites} = this.material, n = sites.length
    for (let i = 1; i <= n; i++) {
      const site = sites[((from - 1 + step * i) % n + n) % n]
      if (!wanted || site.current.state === wanted) return site.id
    }
    return 0
  }

  // ---- Two hairs that touch now ---------------------------------------------

  hit(index) {
    const hit = this.now?.scan.pairs[index]
    if (!hit) throw Error('There is no pair with this number.')
    return hit
  }
  pairAt(index) {
    const state = this.scanned(), hit = this.hit(index), row = this.now.row.pairs[index], input = extractPair(state.pair, state.geometry, hit)
    return {index, a: hit.a, b: hit.b, place: hit.siteId, overlapMm: hit.overlapMm, scans: row.successiveScans, firstDay: row.firstDay, ...drawn(input), owner: input[0].owner}
  }
  indexOf(name) { return this.now?.scan.pairs.findIndex(p => keyOf(p) === name) ?? -1 }

  // Pull one of the two. `side` 0 pulls the first hair, 1 the second.
  pull(index, {side, load, limit}) {
    const state = this.scanned(), hit = this.hit(index), input = extractPair(state.pair, state.geometry, hit), result = pull(input, {side, load, limit})
    const {state: outcome, isolated, held, end, resistanceMm} = result
    this.pulled = {hit, input, result}
    this.runs.push({day: this.now.day, contact: hit, side, load, limit, state: outcome, status: 'unresolved', resistanceMm,
      heldLoad: held.load, heldReaction: held.reactionMagnitude, heldNeighbourMm: held.neighbourMotionMm,
      isolatedMm: isolated.driverAlongPullMm, alongPullMm: end.driverAlongPullMm, neighbourMm: end.neighbourMotionMm})
    const pose = frame => ({lines: frame.hairs.map((h, i) => ({side: i, points: h.points})), marks: frame.hairs.map((h, i) => ({side: i, at: h.mark}))})
    return {outcome, side, load, heldLoad: held.load, gripLoad: held.reactionMagnitude, heldNeighbourMm: held.neighbourMotionMm, resistanceMm,
      free: {along: isolated.driverAlongPullMm, neighbour: isolated.neighbourMotionMm}, trial: {along: end.driverAlongPullMm, neighbour: end.neighbourMotionMm},
      poses: {start: drawn(input), isolated: pose(isolated), held: outcome === 'slipped' ? pose(held) : null, end: pose(end)}, owner: input[side].owner}
  }

  // ---- A whole bundle that is stuck -----------------------------------------

  // `action`: impose a grip on every touching pair, pull one hair, relax the
  // load, release one grip, or carry the grips over to a new scan.
  bundle(action, {hair = null, grip = null, load = 0, limit = .05} = {}) {
    const state = this.scanned(), first = action === 'impose', started = performance.now()
    if (first && this.steps.length) throw Error('Clear the grips before you start again.')
    if (first && !this.now.scan.pairs.length) throw Error('No hairs touch in this scan.')
    const before = first ? seedGrips(state, this.now.scan) : this.grips, dropped = action === 'release' ? grip : null, kept = before.filter(g => g.id !== dropped)
    const {hairs, links, departed, shed} = trackGrips(state, kept), driver = action === 'pull' ? hair : null, [a, b] = state.pair
    const axis = new Vector3(...a.p).sub(new Vector3(...b.p)).normalize()
    if (driver?.startsWith(b.id + '/')) axis.negate()
    const options = {driver, axis: driver ? axis.toArray() : null, load: driver ? load : 0, limit}
    // Sticking the hairs together is no trial of strength, so no grip slips then, however little it holds.
    const result = links.length ? solveBundle(hairs, links, first ? {...options, limit: .2} : options) : {hairs: [], links: [], slipped: [], maxEdgeErrorMm: 0, maxPinDriftMm: 0, residual: 0, iterations: 0, status: 'unresolved'}
    if (first) { this.since = this.now.day; this.initial = before }
    const gone = new Set([...departed, ...result.slipped])
    this.grips = kept.filter(g => !gone.has(g.id))
    this.steps.push({day: this.now.day, action, dropped, departed, shed, ...options, slipped: result.slipped, remaining: this.grips.length,
      maxEdgeErrorMm: result.maxEdgeErrorMm, maxPinDriftMm: result.maxPinDriftMm, residual: result.residual, iterations: result.iterations, ms: performance.now() - started, status: 'unresolved'})
    this.frame = {day: this.now.day, links, result, options}
    return this.bundleReport()
  }
  bundleReport() {
    const {steps, grips, frame} = this, last = steps.at(-1)
    if (!last) return null
    const counts = new Map()
    for (const g of grips) for (const id of [g.a, g.b]) counts.set(id, (counts.get(id) || 0) + 1)
    let motion = null
    if (frame?.options.driver) {
      const {driver} = frame.options, group = component(frame.links, driver), others = frame.result.hairs.filter(h => h.id !== driver && group.has(h.id))
      motion = {hair: driver, tipMm: frame.result.hairs.find(h => h.id === driver)?.tipMotionMm ?? 0, othersMm: others.reduce((n, h) => max(n, h.tipMotionMm), 0), others: others.length}
    }
    return {since: this.since, day: last.day, initial: this.initial.length, remaining: grips.length, slipped: last.slipped.length, shed: last.shed.length, outside: last.departed.length - last.shed.length, action: last.action, motion, solved: !!frame,
      hairs: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id, n]) => ({id, grips: n}))}
  }
  gripsOf(hair) { return this.grips.filter(g => g.a === hair || g.b === hair).map(g => ({id: g.id, other: g.a === hair ? g.b : g.a})) }
  // Everything that hangs together with one hair, as the last step left it.
  group(hair, grip) {
    if (!this.frame) return null
    const {result, links} = this.frame, ids = component(links, hair), lines = new Map(result.hairs.map(h => [h.id, h.points])), link = links.find(l => l.id === grip)
    return {lines: [...ids].filter(id => lines.has(id)).map(id => ({side: id === hair ? 0 : 1, points: lines.get(id)})), owner: hair.split('/')[0],
      marks: link ? [markOn(lines.get(link.a), link.edgeA, link.alpha), markOn(lines.get(link.b), link.edgeB, link.beta)].map((at, side) => ({side, at})) : []}
  }

  // ---- For a file -----------------------------------------------------------

  record() {
    this.sync()
    const {now} = this
    if (!now) return null
    return structuredClone({version: 'LocLab.Parting.1', status: 'unresolved', settings: now.settings, edits: now.edits,
      units: {length: 'mm', time: 'days', load: 'dimensionless', limit: 'dimensionless'},
      bundle: this.steps.length ? {status: 'unresolved', sourceDay: this.since, initial: this.initial, active: this.grips.map(g => g.id), history: this.steps, frame: this.frame,
        method: 'Imposed compliant grip per initially touching pair. Material arc is advanced by individual production between scans. Free tips, pinned pores. New contacts do not bind. No collision detection in between scans. No part clearance inferred.'} : null,
      scan: now.scan, material: {...this.material, selected: this.place}, history: this.log, runs: this.runs, selected: this.pulled?.hit ?? null, input: this.pulled?.input ?? null, result: this.pulled?.result ?? null,
      notes: 'Scans of two generated root sections. Tapered segment contacts can be initial overlaps. Repeated IDs in the pair history identify pores. Material records follow individual sites and distinguish generations. The two marked sites in a pull share displacement until a synthetic limit is exceeded. Pinned roots, fixed edge lengths and free tips. No other contacts, scalp, shaft attachments, X01 or biological calibration. All parts remain unresolved.'})
  }
}

const drawn = input => ({
  lines: input.map((h, side) => ({side, points: h.points})),
  marks: input.map((h, side) => ({side, at: markOn(h.points, h.edge, h.fraction)})),
})
