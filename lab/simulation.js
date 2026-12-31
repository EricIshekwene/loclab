// The whole simulator without a screen. One Simulation holds one case: its
// settings, the guides that support the locs, what has been pulled, released
// or set in motion, the trial plan and the undo history. Every action of the
// interface is a method here, so the same code runs in the app's background
// worker and in Node tests.
//
// Nothing in this file touches the page or a renderer, and everything it
// hands out is plain data. Lengths are in mm, growth in days, motion in
// seconds and gravity in m/s². Positions are in the frame of the head.
import {Quaternion, Ray, Vector3} from 'three'
import {capacity, resolution} from './capacity.js'
import {clearance} from './clearance.js'
import {checkedAttachments, checkedPose, checkedSettings, checkedStudy, sameValue} from './case-file.js'
import {followCrossing, layCrossing} from './crossing.js'
import {makeInventory, makePairInventory, plan, shuffleSeed, unusedRound, varied} from './design.js'
import {drawPlan, firstUnused, trialKey} from './draw-study.js'
import {filamentFlexure, poseFilament, resetFilament} from './filament.js'
import {advanceReleased} from './filament-motion.js'
import {footprint, hairId, production, sectionLedger} from './follicles.js'
import {adjacent} from './grid.js'
import {closestHair, free, geometryFor, gripAt, materialLength, sample, trace} from './individual.js'
import {advance as moveProbes, anchor, makeProbes, poseTip} from './probes.js'
import {Parting} from './parting/session.js'
import {releasePose} from './release-pose.js'
import {appearanceOf, sectionKey} from './section-key.js'
import {matchedRows, matchedTable} from './series.js'
import {base, crownPair, liveKeys, lockable, specs, stageCurls, stageLengths, startingLocks, stock} from './settings.js'
import {growthReport, looseTrend} from './timeline.js'
import {advance as carryGrowth, encode, frame, install} from './transport.js'

const {ceil, max, min} = Math
const centre = new Vector3(0, 8, 53), upright = new Quaternion()
const vec = a => new Vector3(...a)
const partActions = new Set(['scan', 'report', 'clear', 'placeAt', 'nextPlace', 'pairAt', 'indexOf', 'pull', 'bundle', 'dropGrips', 'gripsOf', 'group', 'record'])
const step = 1 / 90, recordLimit = 2700, undoLimit = 40, keptInventories = 8, freeHairLimit = 32

export class Simulation {
  constructor(engine, workspace = 'head', {onStrands} = {}) {
    this.engine = engine
    this.workspace = workspace
    this.independent = workspace === 'pair'
    this.onStrands = onStrands
    this.notices = []
    this.revision = {state: 0, strands: 0, pose: 0}

    this.settings = {...base, patch: this.independent}
    this.locks = new Set(startingLocks)
    this.edits = {}
    this.pair = crownPair.slice()
    this.selected = ''
    this.inventory = []
    this.strands = []
    this.generated = new Map()
    this.hairs = new Map()
    this.sections = []

    this.position = new Vector3(); this.rotation = new Quaternion()
    this.targetPosition = new Vector3(); this.targetRotation = new Quaternion()
    this.staticPose = true
    this.playing = false
    this.changed = false
    this.generatedAt = 9.81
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

    this.study = null
    this.scope = 'unlocked'
    this.parting = new Parting(() => ({s: this.settings, pair: this.owners(), edits: this.edits, released: this.released, changed: this.changed, playing: this.playing,
      geometry: () => this.owners().map(h => this.hairOf(h))}))
    this.baseline = null
    this.openedDraws = new Set()
    this.openedSeeds = new Set()

    this.past = []
    this.future = []
    // True for a file whose sharp bends are no longer generated that way.
    this.older = false
  }

  // Build the first case. `change` can set a day or a crop before anything is generated.
  open(change = {}) {
    this.settings = checkedSettings({...this.settings, ...change, ...(this.independent ? {patch: true} : {})})
    this.generate()
    return this
  }

  // ---- What is where --------------------------------------------------------

  get active() { return this.pair.includes(this.selected) ? this.selected : this.pair[0] }
  get other() { return this.pair.find(id => id !== this.active) }
  find(id) { return this.inventory.find(h => h.id === id) }
  owners(pair = this.pair) { return pair.map(id => this.find(id)) }
  head() { return {position: this.position.toArray(), quaternion: this.rotation.toArray()} }
  neighbours(id = this.active) {
    const h = this.find(id)
    return h ? this.inventory.filter(o => adjacent(h, o)).map(o => o.id) : []
  }
  visibleHairs() { return this.released.filter(r => this.strands.some(h => h.id === r.owner)) }
  currentHair() { return this.visibleHairs().find(r => r.id === this.hair) }
  get crossing() { return this.link?.record ?? null }

  notice(text, kind = 'info') { this.notices.push({text, kind}) }
  takeNotices() { return this.notices.splice(0) }
  touch(...kinds) { for (const kind of kinds) this.revision[kind]++ }

  // ---- Generating the guides ------------------------------------------------

  // Guides are a pure function of the case, so the last few sets are kept.
  // Going back to one, by undo or by hand, returns it at once.
  drawn(settings, edits, pair, older = false) {
    const used = {...settings}
    for (const key of ['patch', 'cross', 'slack', 'damping']) delete used[key]
    // Only the free-hanging pair is settled with its own weight and stiffness.
    if (!this.independent) for (const key of ['stiffness', 'density']) delete used[key]
    const key = JSON.stringify([used, edits, this.independent ? pair : null, older])
    let inventory = this.generated.get(key)
    if (inventory) this.generated.delete(key)
    else {
      inventory = this.independent
        ? makePairInventory(this.engine, settings, edits, pair, older)
        : makeInventory(this.engine, settings, edits, older)
      while (this.generated.size >= keptInventories) this.generated.delete(this.generated.keys().next().value)
    }
    this.generated.set(key, inventory)
    return inventory
  }
  // The same guides, back in the pose that they were generated in.
  guides(settings, edits, pair, older) {
    const inventory = this.drawn(settings, edits, pair, older)
    for (const h of inventory) {
      h.line = h.rest.map(p => p.slice())
      delete h.velocity; delete h.feed
    }
    return inventory
  }

  generate({resetSections = false, before = null} = {}) {
    this.carried = null
    this.awaiting = before
    if (this.settings.gravity !== 9.81) this.staticPose = false
    this.halt()
    this.ticks = 0; this.shift = [0, 0, 0]; this.peaks = {}; this.changed = false
    this.generatedAt = this.settings.gravity
    if (this.independent) this.settings.patch = true
    this.older = false
    this.inventory = this.guides(this.settings, this.edits, resetSections ? crownPair : this.pair)
    this.archive.clear()
    if (resetSections) { this.pair = crownPair.slice(); this.selected = '' }
    this.crop()
    this.replant(resetSections)
    this.probes = makeProbes(this.owners())
    anchor(this.probes, this.owners(), this.head())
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
  }

  // Hand the current pose to whoever draws it. Hair geometry is generated for
  // this pose. Motion that follows is shown relative to it.
  publish() {
    const appearance = appearanceOf(this.settings)
    this.sections = this.strands.map(h => ({id: h.id, key: sectionKey(h, this.settings, appearance)}))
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

  // The exact root hairs of one section in its current pose.
  hairOf(h) {
    const key = sectionKey(h, this.settings) + (this.settings.patch ? 'p' : 'h')
    let g = this.hairs.get(key)
    if (g) this.hairs.delete(key)
    else {
      g = geometryFor(h, this.settings, this.settings.patch)
      while (this.hairs.size >= 4) this.hairs.delete(this.hairs.keys().next().value)
    }
    this.hairs.set(key, g)
    return g
  }

  // Follow the selected pair's own hairs from the previous date to this one.
  // One contact step per date that is applied.
  settleGrowth() {
    if (!this.awaiting) return false
    const before = this.awaiting, pair = this.owners()
    this.awaiting = null
    const hairs = pair.map(h => this.hairOf(h))
    const after = pair.map((h, k) => frame(h, this.settings, hairs[k], true))
    const {positions, stats} = carryGrowth(before, after)
    stats.errorMm = 0
    this.hairs.clear()
    pair.forEach((h, k) => {
      stats.errorMm = max(stats.errorMm, install(hairs[k], h, this.settings, positions[k]))
      h.feed = {version: 1, from: stats.from, day: stats.day, xyz: encode(positions[k])}
    })
    this.carried = stats
    this.publish()
    pair.forEach((h, k) => this.hairs.set(sectionKey(h, this.settings) + (this.settings.patch ? 'p' : 'h'), hairs[k]))
    this.touch('state')
    return true
  }

  // ---- Changing the case ----------------------------------------------------

  set(key, value) {
    if (value === this.settings[key]) return
    checkedSettings({...this.settings, [key]: value})
    if (liveKeys.includes(key) && (key !== 'gravity' || this.playing || this.changed)) {
      if (key === 'gravity') this.staticPose = false
      this.settings[key] = value
      this.measure(); this.touch('state')
      if (!this.playing && key === 'gravity') this.notice('Press play to apply the new gravity to this pose.')
      return
    }
    this.halt(); this.mark()
    if (key === 'stage') {
      if (!this.locks.has('length')) this.settings.length = stageLengths[value]
      else this.notice('Length is locked, so it stays at ' + this.settings.length + ' mm.')
      if (!this.locks.has('curl')) this.settings.curl = stageCurls[value]
    }
    const regrid = key === 'count' || key === 'pattern'
    if (regrid) {
      this.edits = {}
      this.notice('The scalp was parted again. Undo brings the previous locs back.')
    }
    if (key === 'seed') this.regroupAll()
    this.settings[key] = value
    if (key === 'slack') { this.relink(); this.measure(); this.touch('state'); return }
    this.generate({resetSections: regrid})
  }

  // Several settings at once, generated once.
  setTogether(patch) {
    const next = checkedSettings({...this.settings, ...patch})
    if (sameValue(next, this.settings)) return
    const regrid = next.count !== this.settings.count || next.pattern !== this.settings.pattern
    this.halt(); this.mark()
    if (next.seed !== this.settings.seed) this.regroupAll()
    this.settings = next
    if (regrid) this.edits = {}
    this.generate({resetSections: regrid})
  }

  // Time, growth and care. A still pose is carried forward hair by hair when
  // only time moves on.
  grow(partial) {
    const next = {...this.settings, ...partial}
    if (sameValue(this.settings, next)) return
    const checked = checkedSettings(next)
    const carry = this.canCarry(partial)
    this.settleGrowth()
    const before = carry ? this.owners().map(h => frame(h, this.settings, this.hairOf(h))) : null
    this.halt(); this.mark()
    this.settings = checked
    this.generate({before})
  }
  canCarry(partial) {
    const s = this.settings
    return !!(s.cycling && s.arealRoots && s.coherentRoots && !this.changed && !this.playing && !this.released.length &&
      Object.keys(partial).length === 1 && partial.ageDays > s.ageDays)
  }

  // What the guides would look like at other settings, without changing the case.
  look(partial) {
    const settings = checkedSettings({...this.settings, ...partial}), {patch} = settings
    // Another grid has other sections, so nothing that names one carries over.
    const regrid = settings.count !== this.settings.count || settings.pattern !== this.settings.pattern
    const pair = regrid ? crownPair : this.pair, inventory = this.drawn(settings, regrid ? {} : this.edits, pair)
    const shown = patch ? pair.map(id => inventory.find(h => h.id === id)) : inventory
    const boxes = patch ? {patchBoxes: shown.map(h => h.box)} : null
    // Copies in the generated pose. The guides on screen can be these same ones.
    return {settings, strands: shown.map(h => {
      const {velocity, feed, patchBoxes, ...copy} = h
      return {...copy, line: h.rest, patch, ...boxes, _mat: h._mat, _start: h._start}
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
    this.settings = stock(stage, everything ? this.independent : this.settings.patch)
    this.edits = {}
    this.locks = new Set(startingLocks)
    this.scope = 'unlocked'
    this.selected = ''
    this.placeHead()
    this.generate({resetSections: true})
  }

  // Values for one loc that override the generated ones.
  adjust(id, values) {
    if (!this.find(id)) return
    this.halt(); this.mark()
    if (Object.keys(values).length) {
      this.edits = {...this.edits, [id]: {...values}}
      this.locks.add('count'); this.locks.add('pattern')
      this.notice(id + ' keeps its own values. The number of locs and the part pattern are now locked.')
    } else {
      const {[id]: _, ...rest} = this.edits
      this.edits = rest
      this.notice(id + ' uses the generated values again.')
    }
    checkedSettings(this.settings)
    this.generate()
  }

  // ---- Chance ---------------------------------------------------------------

  // New starting lengths and loose roots on the same head.
  redrawLengths() {
    const resume = this.playing, s = this.settings
    if ((this.locks.has('length') || s.lengthSpread === 0) && this.locks.has('growth')) return
    this.halt(); this.mark()
    if (!this.locks.has('growth')) s.growthKey = s.growthKey % 2147483646 + 1
    if (!this.locks.has('length') && s.lengthSpread > 0) s.lengthKey = s.lengthKey % 2147483646 + 1
    this.generate()
    if (resume) this.play()
  }

  // A new head from a new seed. Locked settings keep their values.
  randomize(onlySeed = this.scope === 'seeds') {
    const s = this.settings, next = varied(s, this.locks, specs, shuffleSeed(s.seed), onlySeed)
    const same = s.count === next.count && s.pattern === next.pattern
    this.applyTrial({settings: next, edits: same ? this.edits : {}, pair: same ? this.pair : crownPair, locks: [...this.locks]})
  }

  // ---- Trial plans ----------------------------------------------------------

  get history() { return this.study?.scope === 'growth' ? this.openedDraws : this.openedSeeds }
  seen(t) { return this.history.has(trialKey(this.study, t)) }
  matches(t) {
    return sameValue([...this.locks].sort(), [...t.locks].sort()) && sameValue(t.edits, this.edits) &&
      sameValue(t.pair, this.pair) && sameValue(t.settings, this.settings)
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

  buildPlan(scope = this.scope) {
    this.scope = scope
    const s = this.settings
    if (scope === 'growth' && !s.arealRoots) throw Error('This older case has no individual hairs. Load a preset first.')
    this.noteOpened()
    this.study = scope === 'growth'
      ? drawPlan(s, this.locks, this.pair, this.edits, firstUnused(s.productionKey, this.openedDraws))
      : plan(s, this.locks, specs, scope === 'seeds', this.pair, this.edits, unusedRound(s.seed, this.openedSeeds))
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
    this.settings = {...t.settings}
    this.locks = new Set(t.locks)
    this.pair = t.pair.slice()
    this.edits = structuredClone(t.edits)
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
    const now = this.entry('Baseline')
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
    this.study = study
    this.scope = study.scope
    for (const key of opened) this.history.add(key)
    this.touch('state')
    return workspace
  }

  // ---- Selecting ------------------------------------------------------------

  choose(id, neighbour) {
    const h = this.find(id)
    if (!h) return
    const near = this.inventory.filter(o => adjacent(h, o))
    const second = near.find(t => t.id === neighbour) || near.find(t => this.pair.includes(t.id)) || near[0]
    const same = this.pair.includes(id) && this.pair.includes(second.id)
    if (!same) this.changePair([id, second.id])
    this.selected = id
    this.measure(); this.touch('state')
  }
  deselect() { this.selected = ''; this.touch('state') }

  // Test hairs and the X01 position belong to a pair. Put away one, take out the other.
  changePair(pair) {
    if (pair.every(id => this.pair.includes(id))) return
    const resume = this.playing
    this.settleGrowth()
    this.halt()
    if (this.archive.has(pair.slice().reverse().join())) pair = pair.slice().reverse()
    if (this.probes.length) this.archive.set(this.pair.join(), {shift: this.shift, probes: this.probes})
    const saved = this.archive.get(pair.join())
    this.pair = pair.slice()
    this.archive.delete(this.pair.join())
    this.probes = saved?.probes || makeProbes(this.owners())
    this.shift = saved?.shift || [0, 0, 0]
    anchor(this.probes, this.owners(), this.head())
    if (this.settings.cross && !this.settings.patch) this.relink()
    if (this.settings.patch) { this.crop(); this.publish() }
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
    this.crop()
    this.resetHairFrames(false)
    this.publish(); this.measure(); this.touch('state')
  }
  crownPair() {
    this.halt()
    if (this.independent && !crownPair.every(id => this.pair.includes(id))) {
      this.mark()
      this.generate({resetSections: true})
      return
    }
    this.changePair(crownPair)
    this.selected = this.pair[0]
    this.crop(); this.publish(); this.measure(); this.touch('state')
  }

  // ---- Motion ---------------------------------------------------------------

  play() {
    if (this.playing) return
    this.settleGrowth()
    this.staticPose = false
    this.recording = {format: 'LocLab.Motion.3', start: structuredClone(this.snapshot()), dt: step, frames: []}
    this.solver = this.engine.dynamics(this.strands, this.settings)
    this.solver.reset(this.position.toArray(), this.rotation.toArray(), true)
    this.playing = true
    this.changed = true
    this.measure(); this.touch('state')
  }
  pause() {
    if (!this.playing) return
    this.halt()
    this.moved(); this.measure(); this.touch('state')
  }
  halt() {
    if (this.playing) {
      this.solver?.checkpoint()
      this.finishRecording()
      this.touch('state')
    }
    this.playing = false
    this.grip = null
    this.solver = null
    this.targetPosition.copy(this.position)
    this.targetRotation.copy(this.rotation)
  }
  finishRecording() {
    if (this.recording?.frames.length && !this.recording.end) this.recording.end = structuredClone(this.snapshot())
  }

  // One fixed step of 1/90 s. The head follows its target at a bounded speed,
  // so a jump of the pointer never becomes an instant rotation.
  integrate() {
    const {position: p, rotation: q, targetPosition: tp, targetRotation: tq, grip, settings: s} = this
    const turn = q.angleTo(tq), distance = p.distanceTo(tp)
    if (distance < .001) p.copy(tp); else p.lerp(tp, min(.135, 3.2 / distance))
    if (turn < 1e-5) q.copy(tq); else q.rotateTowards(tq, min(.022, turn * .12))
    const loc = grip?.target && grip.kind === 'loc' ? {id: grip.id, index: grip.index, target: grip.target} : null
    const probe = grip?.target && grip.kind === 'probe' ? {id: grip.id, target: grip.target} : null
    const hair = grip?.target && grip.kind === 'hair' ? {id: grip.id, index: grip.index, target: grip.target} : null
    this.solver.step(step, p.toArray(), q.toArray(), loc)
    moveProbes(this.probes, this.owners(), this.head(), s.gravity, probe)
    advanceReleased(this.released, this.strands, this.head(), s.gravity, hair)
    this.ticks++
    if (this.recording && !this.recording.end) {
      this.recording.frames.push([p.toArray(), q.toArray(), loc, s.gravity, s.stiffness, s.damping, s.density, probe, hair])
      if (this.recording.frames.length === recordLimit) this.finishRecording()
    }
    if (this.ticks % 15 === 0) { this.measure(); this.touch('state') }
    else {
      const now = clearance(this.strands)
      this.raisePeaks(now, this.engine.metrics(this.strands).maxSkinIntrusion)
    }
    this.moved()
  }

  // The settled shape at rest, with today's roots and no motion.
  standStill() {
    if (this.staticPose && !this.changed) return
    this.halt(); this.mark()
    this.staticPose = true
    this.settings.gravity = 9.81
    this.generate()
  }
  earth() {
    this.settings.gravity = 9.81
    this.settings.freeHang = true
    this.play()
    this.measure(); this.touch('state')
  }
  releasePulls() { this.halt(); this.mark(); this.generate() }
  settleContact() {
    this.halt(); this.settleGrowth(); this.mark()
    this.engine.settle(this.strands, this.settings)
    this.keepPose()
  }
  // A scripted trial that draws the two locs apart. It certifies nothing.
  spread() {
    this.pause(); this.settleGrowth(); this.mark()
    const [a, b] = this.owners(), apart = vec(a.p).sub(vec(b.p)).normalize()
    for (const [h, way] of [[a, 1], [b, -1]]) {
      const i = min(h.line.length - 1, ceil(28 * (h.line.length - 1) / h.L))
      this.engine.pull(this.strands, h.id, i, vec(h.line[i]).addScaledVector(apart, 13 * way).toArray(), this.settings)
    }
    this.engine.settle(this.strands, this.settings)
    this.keepPose()
  }
  // A paused edit has no momentum. The hairs are generated again on the new pose.
  keepPose() {
    for (const h of this.strands) delete h.velocity
    this.changed = true
    anchor(this.probes, this.owners(), this.head())
    this.publish(); this.measure(); this.touch('state')
  }

  // ---- Holding and pulling --------------------------------------------------

  // Take hold of a point. `kind` is loc, hair, probe, crossing, turn or move.
  // Returns where the held point is now, so the pointer can keep its offset.
  hold({kind, id, index}) {
    if (kind === 'loc') {
      const h = this.strands.find(t => t.id === id)
      if (!h || !h.line[index]) return null
      this.settleGrowth()
      this.choose(id); this.mark()
      this.grip = {kind, id, index, start: h.line[index].slice()}
    } else if (kind === 'hair') {
      const f = this.currentHair()
      if (!f) return null
      this.mark()
      const at = gripAt(f, this.gripPercent)
      this.grip = {kind, id: f.id, index: at, start: f.state.line[at].slice()}
    } else if (kind === 'probe') {
      const f = this.probes.find(p => p.id === id)
      if (!f) return null
      this.mark()
      this.grip = {kind, id, start: f.line.at(-1).slice()}
    } else if (kind === 'crossing') {
      if (!this.link) return null
      this.pause(); this.mark()
      this.grip = {kind, start: this.shift.slice()}
    } else if (kind === 'turn' || kind === 'move') {
      this.mark()
      if (!this.staticPose && !this.playing) this.play()
      this.grip = {kind, start: this.head()}
    } else throw Error('Unknown grip ' + kind)
    this.touch('state')
    return this.grip.start
  }

  // Move what is held. The target is a point in the head's own frame, except
  // for the head itself, which takes a position or an orientation in the room.
  drag(target) {
    const {grip} = this
    if (!grip) return
    if (grip.kind === 'turn' || grip.kind === 'move') {
      if (target.quaternion) this.targetRotation.fromArray(target.quaternion).normalize()
      if (target.position) this.targetPosition.fromArray(target.position).clampLength(0, 240)
      if (!this.playing) this.carryStill()
      return
    }
    if (grip.kind === 'crossing') {
      this.changed = true
      this.shift = vec(target).clampLength(0, 60).toArray()
      this.relink()
      return
    }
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

  letGo() {
    const {grip} = this
    this.grip = null
    if (!grip) return
    if (grip.kind === 'loc' && !this.playing && grip.pulled) {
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
  // Clear any tilt without launching the hair. The shape of the hair stays.
  straighten(recentre = false) {
    if (!recentre && !this.playing && this.rotation.angleTo(upright) < 1e-10) return false
    this.halt(); this.settleGrowth(); this.mark()
    if (recentre) this.position.set(0, 0, 0)
    this.rotation.identity()
    this.targetRotation.identity(); this.targetPosition.copy(this.position)
    this.resetHairFrames()
    for (const h of this.inventory) delete h.velocity
    anchor(this.probes, this.owners(), this.head())
    this.moved(); this.measure(); this.touch('state')
    return true
  }

  // ---- Single hairs ---------------------------------------------------------

  resetHairFrames(all = true) {
    const now = this.head()
    for (const r of this.released) if (all || !sameValue(now, r.state.frame)) resetFilament(r.state, now)
  }
  // A number only names one follicle inside the grid it was drawn on.
  regroupAll() { this.released = []; this.hair = '' }

  // Carry released hairs over to a new set of guides, where they still exist.
  replant(reset) {
    if (!this.released.length) return
    const cache = new Map(), next = []
    for (const r of this.released) {
      const h = this.find(r.owner)
      if (reset || !h || r.serial >= footprint(h, this.settings).hairs) continue
      const key = h.id + '/' + r.patch
      if (!cache.has(key)) cache.set(key, geometryFor(h, this.settings, r.patch))
      const now = production(this.settings, h, r.serial)
      if ((now.generation ?? 0) !== (r.generation ?? 0) || now.generation && !now.activeMm) continue
      try { next.push(free(h, r.serial, cache.get(key), this.settings, this.head(), r.material, r.patch)) }
      catch { this.notice('A released hair could not be carried over. Undo restores it.', 'warning') }
    }
    if (next.length !== this.released.length) this.notice('Released hairs that no longer exist went back into their loc. Undo restores them.')
    this.released = next
    if (!this.currentHair()) this.hair = ''
  }

  // Free one hair of the active loc so it can be pulled on its own.
  takeHair(serial) {
    const h = this.find(this.active), id = hairId(h, serial)
    this.settleGrowth()
    this.halt()
    let f = this.released.find(r => r.id === id)
    if (!f) {
      if (this.changed) this.publish()
      const g = this.hairOf(h)
      if (!Number.isInteger(serial) || serial < 0 || serial >= g.userData.hairs) throw Error('Choose a hair number from 1 to ' + g.userData.hairs + '.')
      if (!g.userData.lengths?.[serial] && this.settings.arealRoots) throw Error('This hair has just shed. Move time forward for new growth.')
      if (this.released.length >= freeHairLimit) throw Error('Put back one of the ' + freeHairLimit + ' released hairs first.')
      try { f = releasePose(h, serial, g, this.settings, this.head(), this.material, this.strands.filter(t => t !== h)) }
      catch { throw Error('This hair cannot be released in its current shape.') }
      this.mark()
      this.released = [...this.released, f]
    }
    this.selected = h.id
    this.hair = f.id
    this.touch('state', 'pose')
    return {id: f.id, serial, line: f.state.line}
  }
  // The hair closest to a pointer ray, in the frame of the head.
  pickHair({origin, direction}, tolerance) {
    const h = this.find(this.active)
    this.settleGrowth()
    if (this.changed && !this.playing) this.publish()
    const taken = new Set(this.released.filter(r => r.owner === h.id).map(r => r.serial))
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
    const f = this.released.find(r => r.id === id)
    if (!f) return
    if (f.owner !== this.active) this.choose(f.owner)
    this.hair = f.id
    this.selected = f.owner
    this.touch('state', 'pose')
  }
  putHairBack(id = this.hair) {
    this.halt(); this.mark()
    this.released = this.released.filter(r => r.id !== id)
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
      resetFilament(f.state, this.head())
    }
    this.touch('state', 'pose')
  }
  setGrip(percent) { this.gripPercent = percent; this.touch('state', 'pose') }

  // Everything known about one hair of the active loc.
  hairReadings(serial) {
    const h = this.find(this.active), total = footprint(h, this.settings).hairs
    const k = min(total - 1, max(0, serial)), p = production(this.settings, h, k), f = this.released.find(r => r.id === hairId(h, k))
    const out = {id: hairId(h, k), serial: k, total, paused: p.paused, rate: p.rate, produced: p.produced, active: p.activeMm ?? p.produced,
      phase: p.phase ?? null, generation: p.generation ?? 0, shed: p.shedMm ?? 0, free: !!f}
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
    this.settleGrowth()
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
    if (!partActions.has(action)) throw Error('Unknown action ' + action)
    if (action === 'scan') this.settleGrowth()
    return this.parting[action](...args)
  }
  // Everything that a trial of root contact starts from. It runs in a worker of
  // its own and takes the exact hairs of every loc on screen.
  contactSetup({amplitudeMm, friction, steps, compare}, view = {}) {
    if (!(amplitudeMm >= 0 && amplitudeMm <= .24 && friction >= 0 && friction <= 1 && [4, 8, 16].includes(steps) && typeof compare === 'boolean'))
      throw Error('The press can be 0 to 240 µm and the friction 0 to 1.')
    const {settings: s} = this
    if (this.visibleHairs().length) throw Error('Put the hairs that were taken out back first. Their shape has changed.')
    if (!s.arealRoots || !s.coherentRoots) throw Error('This test needs roots that loosen over time. Turn that on in the Growth card.')
    this.pause(); this.settleGrowth()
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
    const now = clearance(this.strands)
    this.info = {...this.engine.metrics(this.strands), clearance: now}
    this.raisePeaks(now, this.info.maxSkinIntrusion)
  }
  // Growth of one loc, summed over its hairs.
  growthOf(id = this.active) {
    const h = this.find(id), s = this.settings, {samples, ...sum} = sectionLedger(h, s)
    return {...sum, id, history: h.history ?? null, length: h.L, startLength: h.history?.baseLength ?? h.L,
      startLoose: h.history?.baseLoose ?? h.traits.growth, loose: h.history?.loose ?? h.traits.growth, rate: h.history?.rate ?? s.rate}
  }

  // What one loc is made with: drawn by chance or set by hand.
  traitsOf(id = this.active) {
    const h = this.find(id), {history} = h
    return {diameter: 2 * h.r, length: history?.baseLength ?? h.L, growth: history?.baseLoose ?? h.traits.growth, rate: history?.rate ?? this.settings.rate, u: h.offset[0], v: h.offset[1]}
  }
  // The whole head in numbers. With `everyHair` it is the file that people
  // save: every loc, every hair and the comparison with published rates.
  growthReport(everyHair = false) {
    return growthReport(this.settings, this.inventory, this.active, everyHair)
  }
  // What the growth card shows: the head, the chosen loc and how the loose
  // hair at its root changed from day to day.
  growthSummary() {
    const {sections, hairTotals, comparison, locking, selected} = this.growthReport(), row = sections.find(r => r.id === selected)
    // Pairs that can hand on a pull, strongest first.
    const holding = sections.flatMap(r => (r.links ?? []).filter(l => l.loading?.stations && r.id < l.id)
      .map(l => ({pair: [r.id, l.id], weight: l.loading.effective, stations: l.loading.stations}))).sort((a, b) => b.weight - a.weight)
    return {locs: sections.length, hairTotals, comparison, locking: locking ?? null, row, trend: row ? looseTrend(this.settings, row) : [], holding}
  }
  // The same head with today's care, without care and with a retwist today.
  matched() { return matchedTable(this.settings, this.find(this.active)) }
  matchedFile() { return matchedRows(this.settings, this.inventory, this.edits) }
  // The last run as a file: where it started, every input and where it ended.
  motionRecord() {
    this.pause()
    return this.recording?.end ? this.recording : null
  }

  // ---- Undo -----------------------------------------------------------------

  // A light copy of the case. Guides are kept by reference, because they can
  // always be generated again from the settings. Only their pose is copied.
  entry(label = '') {
    this.solver?.checkpoint()
    const pose = new Map()
    for (const h of this.inventory) {
      const flat = new Float64Array(3 * h.line.length)
      h.line.forEach((p, i) => { flat[3 * i] = p[0]; flat[3 * i + 1] = p[1]; flat[3 * i + 2] = p[2] })
      pose.set(h.id, {line: flat, velocity: h.velocity ? Float64Array.from(h.velocity) : null, feed: h.feed})
    }
    return {
      label, settings: {...this.settings}, locks: [...this.locks], edits: this.edits, pair: this.pair.slice(), selected: this.selected,
      staticPose: this.staticPose, generatedAt: this.generatedAt, changed: this.changed, ticks: this.ticks, shift: this.shift.slice(),
      peaks: {...this.peaks}, head: this.head(), scope: this.scope, inventory: this.inventory, pose, carried: this.carried,
      probes: structuredClone(this.probes), archive: structuredClone([...this.archive]), released: structuredClone(this.released),
      hair: this.hair, gripPercent: this.gripPercent, material: this.material, older: this.older,
    }
  }
  mark(label = '') {
    this.remember(this.entry(label))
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
    this.halt()
    this.future.push(this.entry(last.label))
    this.bringBack(last)
  }
  redo() {
    const next = this.future.pop()
    if (!next) return
    this.halt()
    this.remember(this.entry(next.label))
    this.bringBack(next)
  }
  bringBack(e) {
    this.halt()
    this.awaiting = null
    const inventory = e.inventory ?? this.guides({...e.settings, gravity: e.generatedAt}, e.edits, e.pair, e.older)
    for (const h of inventory) {
      const saved = e.pose.get(h.id)
      for (let i = 0; i < h.line.length; i++) h.line[i] = [saved.line[3 * i], saved.line[3 * i + 1], saved.line[3 * i + 2]]
      if (saved.velocity) h.velocity = Array.from(saved.velocity); else delete h.velocity
      if (saved.feed) h.feed = saved.feed; else delete h.feed
    }
    Object.assign(this, {
      inventory, settings: {...e.settings}, locks: new Set(e.locks), edits: e.edits, pair: e.pair.slice(), selected: e.selected,
      staticPose: e.staticPose, generatedAt: e.generatedAt, changed: e.changed, ticks: e.ticks, shift: e.shift.slice(), peaks: {...e.peaks},
      scope: e.scope, carried: e.carried, probes: structuredClone(e.probes), archive: new Map(structuredClone(e.archive)),
      released: structuredClone(e.released), hair: e.hair, gripPercent: e.gripPercent, material: e.material, older: e.older,
    })
    this.position.fromArray(e.head.position); this.rotation.fromArray(e.head.quaternion)
    this.targetPosition.copy(this.position); this.targetRotation.copy(this.rotation)
    this.crop()
    this.publish(); this.measure(); this.touch('state')
  }

  // ---- Saved cases ----------------------------------------------------------

  // The complete case as a file. `view` adds what only the screen knows: the
  // camera, the layer on show and the highlights.
  snapshot(view = {}) {
    this.settleGrowth()
    this.solver?.checkpoint()
    for (const [key, group] of this.archive) anchor(group.probes, this.owners(key.split(',')), this.head())
    const s = this.settings, {camera, display = 'hair', trace: traced = false, showProbes = false} = view
    return {
      version: 'LocLab.3', ...(this.carried ? {feedStats: this.carried} : {}), ...(this.independent ? {independentPair: true} : {}),
      released: this.released, hairIdNow: this.hair, gripPercent: this.gripPercent, showProbes, staticPose: this.staticPose,
      settings: {...s}, scope: this.scope, generatedAt: this.generatedAt, changed: this.changed, locks: [...this.locks],
      edits: this.edits, pair: this.pair.slice(), shift: this.shift, selected: this.selected, strands: this.strands,
      background: s.patch ? this.inventory.filter(h => !this.pair.includes(h.id)) : [], head: this.head(), ticks: this.ticks, camera,
      crossing: this.crossing, probes: this.probes, archive: [...this.archive],
      metrics: {...this.engine.metrics(this.strands), clearance: clearance(this.strands)}, peaks: this.peaks, display, trace: traced,
    }
  }

  // Replace the case with a saved one. Returns the saved view. Nothing changes
  // if any part of the file fails its check.
  restore(record) {
    const make = (settings, edits, pair, older) => this.guides(settings, edits, pair, older)
    // Reading a file can touch the guides on screen when both are the same set.
    const now = this.inventory.length ? this.entry('Open file') : null
    let c, archive
    try {
      c = checkedPose(record, this.independent, make)
      for (const h of c.inventory) {
        h.line = c.lines.get(h.id).map(p => p.slice())
        if (c.velocities.has(h.id)) h.velocity = c.velocities.get(h.id)
        if (c.feeds.has(h.id)) h.feed = c.feeds.get(h.id)
      }
      ({archive} = checkedAttachments(record, c))
    } catch (error) {
      if (now) this.bringBack(now)
      throw error
    }
    if (now) { this.remember(now); this.future.length = 0 }
    const {settings, legacy} = c
    this.halt()
    this.awaiting = null
    Object.assign(this, {
      older: c.older, inventory: c.inventory, settings, locks: new Set(c.locks), edits: c.edits, pair: c.pair.slice(), selected: record.selected || '',
      staticPose: record.staticPose ?? (!record.changed && record.ticks === 0 && settings.gravity === 9.81),
      generatedAt: c.gravity, changed: legacy ? true : !!record.changed, ticks: record.ticks, shift: record.shift.slice(),
      peaks: legacy ? {} : {...record.peaks}, archive, scope: record.scope ?? 'unlocked', carried: record.feedStats || null,
      released: record.released || [], hair: record.hairIdNow || '', gripPercent: record.gripPercent ?? 100,
    })
    this.position.fromArray(record.head.position); this.rotation.fromArray(record.head.quaternion)
    this.targetPosition.copy(this.position); this.targetRotation.copy(this.rotation)
    this.crop()
    this.probes = legacy ? makeProbes(this.owners()) : record.probes
    if (legacy) anchor(this.probes, this.owners(), this.head())
    this.publish(); this.measure(); this.noteOpened(); this.touch('state')
    return {camera: c.camera, display: ['hair', 'roots', 'guide'].includes(record.display) ? record.display : 'hair',
      trace: settings.cross && !!record.trace, showProbes: record.showProbes ?? false}
  }
}
