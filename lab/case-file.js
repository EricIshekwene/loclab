// Reading saved cases and trial plans. Everything in a file is checked before
// it replaces what is on screen. A file that does not match the generated
// model is refused as a whole.
import {Quaternion, Vector3} from 'three'
import {adjacent, partition, withShares} from './grid.js'
import {extra, fields, plan} from './design.js'
import {checkedViews, drawPlan} from './draw-study.js'
import {sameLinks} from './felting.js'
import {checkRecords, geometryFor} from './individual.js'
import {validateProbes} from './probes.js'
import {checkEvents} from './hair/events.js'
import {choices as shears, jointsRound} from './scalp/cut.js'
import {resting} from './scalp/hang.js'
import {on as grown} from './hair/grown.js'
import {checkNames, gridAt} from './hair/parting.js'
import {completedHair, hairBase, hasHair, nowCalled, switchKey, wrongHair} from './hair/settings.js'
import {completed, hasScalp, scalpKeys, wrongIn} from './scalp/settings.js'
import {generatorVersion} from './section-key.js'
import {base, bounds, lockable, olderFileDefaults, specs} from './settings.js'

const {abs, max, round, PI} = Math
export const widestView = 260000, panLimit = 200000

export function check(ok, message = 'Something in this file doesn’t fit a case of LocLab.') {
  if (!ok) throw Error(message)
}

export function sameValue(x, y) {
  if (x === y) return true
  if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return false
  const keys = Object.keys(x)
  return keys.length === Object.keys(y).length && keys.every(k => Object.hasOwn(y, k) && sameValue(x[k], y[k]))
}
// The same for what was worked out, not typed in: two browsers can round the last digit of a sine or a power differently.
function sameWorkedOut(x, y) {
  if (typeof x === 'number' && typeof y === 'number') return abs(x - y) < 1e-6
  if (x === y) return true
  if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return false
  const keys = Object.keys(x)
  return keys.length === Object.keys(y).length && keys.every(k => Object.hasOwn(y, k) && sameWorkedOut(x[k], y[k]))
}

function vector(a, n = 3, limit = 3000) {
  check(Array.isArray(a) && a.length === n && a.every(x => Number.isFinite(x) && abs(x) <= limit))
  return a
}
const vec = a => new Vector3(...a)
const number = (x, low, high) => check(Number.isFinite(x) && x >= low && x <= high)
// A part that came off a loc has the name of this loc with a number behind it.
const named = (name, id) => check(typeof name === 'string' && name.startsWith(id + '#') && /^[1-9]\d{0,8}$/.test(name.slice(id.length + 1)))

// Every setting present, of the right type, in range and on its step.
export function checkedSettings(record) {
  const source = {...olderFileDefaults, ...record}, out = {}
  for (const [key, standard] of Object.entries(base)) {
    const value = source[key]
    check(typeof value === typeof standard)
    if (typeof standard === 'number') {
      const [low, high, step] = bounds(key, record[switchKey] === true), n = (value - low) / step
      // Hair of the growth engine has no last day.
      if (key === 'ageDays' && record[switchKey] === true) check(Number.isSafeInteger(value) && value >= 0)
      else check(value >= low && value <= high && abs(n - round(n)) < 1e-6)
    }
    out[key] = value
  }
  // Cases from before the living scalp have none of its settings. Newer ones have all of them.
  if (hasScalp(record)) {
    const whole = completed(record), wrong = wrongIn(whole)
    check(!wrong, wrong)
    for (const key of scalpKeys) out[key] = whole[key]
  }
  // The same goes for cases from before the growth engine.
  if (hasHair(record)) {
    const whole = completedHair(record), wrong = wrongHair(whole)
    check(!wrong, wrong)
    for (const key of Object.keys(hairBase)) out[key] = whole[key]
  }
  return out
}

export function checkedCase(record, legacy = false) {
  const settings = checkedSettings(legacy ? {...extra, texture: 0, ...record.settings} : record.settings)
  const grid = partition(settings), edits = legacy ? {} : record.edits
  check(edits && typeof edits === 'object' && !Array.isArray(edits))
  for (const [id, values] of Object.entries(edits)) {
    check(grid.some(h => h.id === id) && values && typeof values === 'object' && !Array.isArray(values))
    for (const [key, n] of Object.entries(values))
      check(Object.hasOwn(fields, key) && Number.isFinite(n) && n >= fields[key][0] && n <= fields[key][1])
  }
  const {pair} = record, locks = Array.isArray(record.locks) ? record.locks.map(k => nowCalled[k] ?? k) : record.locks
  check(Array.isArray(locks) && new Set(locks).size === locks.length && locks.every(k => lockable.includes(k)))
  // What is done to the head on certain days. Its own sentences say what is wrong with it. Locs of the older kind carry it along.
  const events = record.events === undefined ? undefined : checkEvents(record.events)
  if (events) checkNames(settings, events)
  const today = sectionsToday(withShares(settings, edits), events)
  check(Array.isArray(pair) && pair.length === 2 && pair.every(id => today.some(h => h.id === id)) && adjacent(...pair.map(id => today.find(h => h.id === id))))
  const cuts = record.cuts === undefined ? undefined : checkedCuts(record, today)
  return {settings, edits, locks, pair, ...(events && {events}), ...(cuts && {cuts})}
}
// The sections that the head has on the day of the case. Something that was done to it can have parted it anew.
const sectionsToday = (settings, events = []) => grown(settings) ? gridAt(settings, events, settings.ageDays) : partition(settings)

// A trial plan. Returns the plan rebuilt from its inputs, never the file's own cases.
export function checkedStudy(o, workspace) {
  const growth = o.version === 'LocLab.Study.2'
  check((growth ? o.scope === 'growth' : o.version === 'LocLab.Study.1' && ['seeds', 'unlocked'].includes(o.scope)) &&
    Array.isArray(o.cases) && o.cases.length === 12)
  const input = checkedSettings(o.input), tagged = Object.hasOwn(o, 'workspace')
  if (tagged) check(o.workspace === 'head' || o.workspace === 'pair')
  if (o.workspace === 'pair') check(input.patch)
  // Older files can hold a cropped view without saying what supported it.
  const legacySupport = !tagged && input.patch || o.legacySupport === true
  const legacyHistory = !growth && !Object.hasOwn(o, 'opened') || o.legacyHistory === true
  const origin = tagged ? o.workspace : input.patch ? workspace : 'head'
  if (origin !== workspace) return {workspace: origin}
  const source = checkedCase({settings: input, locks: o.source.locks, edits: o.source.edits, pair: o.source.pair, events: o.source.events})
  if (growth) check(input.arealRoots && Number.isSafeInteger(o.block))
  const expected = growth
    ? drawPlan(input, new Set(source.locks), source.pair, source.edits, o.block, source.events)
    : plan(input, new Set(source.locks), specs, o.scope === 'seeds', source.pair, source.edits, Object.hasOwn(o, 'round') ? o.round : 0, source.events)
  const opened = checkedViews(expected, !growth && !Object.hasOwn(o, 'opened') ? [] : o.opened)
  const cases = o.cases.map((c, i) => {
    const t = checkedCase(c)
    check(sameValue({...t, split: c.split}, expected.cases[i]))
    return {...t, split: c.split}
  })
  return {
    workspace, opened,
    study: {...expected, cases, ...(legacySupport ? {legacySupport: true} : {}), ...(legacyHistory ? {legacyHistory: true} : {})},
  }
}

const looks = ['front', 'top', 'back', 'angle', 'left', 'right', 'bottom']
function checkedCamera(c) {
  vector(c.center, 3, panLimit)
  check(Number.isFinite(c.height) && c.height >= 10 && c.height <= widestView && Number.isFinite(c.pitch) &&
    abs(c.pitch) < PI / 2 && Number.isFinite(c.yaw) && abs(c.yaw) < 1e6)
  for (const key of ['grid', 'shadows', 'autoFit', 'cameraOnly']) check(c[key] == null || typeof c[key] === 'boolean')
  if (c.position != null) vector(c.position, 3, 4e6)
  if (c.lens != null) check(Number.isFinite(c.lens) && c.lens >= 5 && c.lens <= 90)
  return {...c, look: looks.includes(c.look) ? c.look : ''}
}

// Which workspace a file belongs to, before anything is generated.
export function fileWorkspace(o) {
  const model = o?.version === 'LocLab.Field.1' ? o.input : o
  if (model?.strands) return model.independentPair === true ? 'pair' : 'head'
  return null
}

/** What hands did to single hairs of grown locs, as events of that day.
 * @param {object[]} lost - entries {owner, serial, state, stubMm, kept}, see `lost` in lab/scalp/host.js
 * @param {number} day - the day on which it happened
 * @returns {object[]} `pluck` and `snap` events without a number, one for each loc and kind, for `checkEvents`
 */
export function handsOf(lost, day) {
  const groups = new Map()
  for (const {owner, serial, state, stubMm, kept} of lost) {
    const out = state === 'out', name = [owner, out, kept].join()
    // A root that let go while its loc was pulled stays in the loc like a hair that fell by itself. What a hand pulled out of it is gone.
    if (!groups.has(name)) groups.set(name, {day, kind: out ? 'pluck' : 'snap', where: {locs: [owner]}, holes: [], away: kept ? 2 : 1, ...(out ? {} : {leftMm: []})})
    const {holes, leftMm} = groups.get(name)
    holes.push(serial); leftMm?.push(stubMm)
  }
  return [...groups.values()]
}
// The same from a file: the diary of its scalp names every hair that came out, tore or was cut on that day. The last entry of a hair counts.
function lostIn(scalp) {
  const last = new Map((scalp?.scalp?.ledger?.events ?? []).map(e => [e.hair, e])), away = new Set(scalp?.away)
  return [...last].map(([hair, {type, arcMm = 0}]) => { const at = hair.lastIndexOf('/H'); return {owner: hair.slice(0, at), serial: Number(hair.slice(at + 2)) - 1, state: type === 'release' ? 'out' : 'cut', stubMm: arcMm, kept: !away.has(hair)} })
}

// What a file says besides its pose. The pose belongs to the locs that the case was made with, so a case whose locs were grown or laid anew is left without one.
// `diary`: keep the record of the hairs that came out, tore or were cut. Locs of real hairs have them in their list of events.
export const withoutPose = (o, diary = false) => ({...o, shift: [0, 0, 0], ticks: 0, changed: false, staticPose: o.settings.gravity === 9.81, peaks: {}, feedStats: null,
  released: [], hairIdNow: '', pulled: [], loose: [], gripPercent: 100, probes: null, scalp: diary && o.scalp?.scalp?.ledger ? {...o.scalp, pieces: [], scalp: {ledger: o.scalp.scalp.ledger}} : null, settling: false})

// A complete case with its pose. `guides(settings, edits, pair, older)` makes
// the reference guides that the file is compared with.
export function checkedPose(o, independent, guides) {
  const legacy = o.version === 'LocLab.2'
  check(legacy || o.version === 'LocLab.3', 'This is not a LocLab case.')
  const {settings, edits, locks, pair, events = [], cuts = []} = checkedCase(o, legacy), camera = checkedCamera(o.camera)
  vector(o.head.position, 3, 241)
  check(abs(new Quaternion(...vector(o.head.quaternion, 4, 1.001)).length() - 1) < 1e-5)
  vector(o.shift, 3, 61)
  check(Number.isSafeInteger(o.ticks) && o.ticks >= 0 && o.ticks < 1e12)
  // Time also runs while a single hair is pulled on a living scalp. The locs stand still meanwhile.
  check(o.staticPose == null || typeof o.staticPose === 'boolean' && (!o.staticPose || settings.gravity === 9.81 && (o.ticks === 0 || !!o.scalp)))
  const gravity = legacy ? settings.gravity : o.generatedAt
  check(Number.isFinite(gravity) && gravity >= 0 && gravity <= 19.62)
  // Stiffness and weight can change after the locs were made. Older files don't say so.
  const {stiffness, density} = o.formedWith ?? settings, formedWith = {stiffness, density}
  checkedSettings({...settings, ...formedWith})
  check(o.settling == null || typeof o.settling === 'boolean'); check(o.moving == null || typeof o.moving === 'boolean')
  check(['unlocked', 'seeds', 'growth'].includes(o.scope ?? 'unlocked'))
  check((o.independentPair === true) === independent && (!independent || settings.patch))

  // Locs of real hairs follow the growth laws of this version. A case that another version has grown keeps its settings and everything that was done to it, also the hairs that came out on its day. Its locs are grown anew, and hang by their own weight also when they didn't at that time.
  if (grown(settings) && o.grownBy !== generatorVersion) {
    if (!Object.hasOwn(o.settings, 'hangs')) settings.hangs = true
    const done = checkEvents([...events, ...handsOf(lostIn(o.scalp), settings.ageDays)])
    return {legacy, regrown: true, older: false, rests: null, settings, edits, locks, pair, events: done, cuts, camera, gravity, formedWith, inventory: guides({...settings, gravity, ...formedWith}, edits, pair, false, done)}
  }
  let inventory = guides({...settings, gravity, ...formedWith}, edits, pair, false, events)
  // Before version 19 the first part of every loc stood in the skin as it was drawn, and the loc hung from there. Nothing of such a pose fits locs that turn on their root hairs, so they are laid anew.
  if (settings.hangs && !(o.grownBy >= 19)) return {legacy, regrown: true, older: false, rests: null, settings, edits, locks, pair, events, cuts, camera, gravity, formedWith, inventory}
  check(Array.isArray(o.strands) && Array.isArray(o.background) &&
    o.strands.length === (settings.patch ? 2 : sectionsToday(settings, events).length) && o.background.length === inventory.length - o.strands.length)
  const saved = new Map([...o.strands, ...o.background].map(h => [h.id, h]))
  const same = (a, b) => Number.isFinite(a) && abs(a - b) < 1e-6
  const equal = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, k) => same(x, b[k]))
  // Older scenes can contain a sharp bend that is no longer generated. Accept
  // the older geometry only if the complete set of guides matches it.
  const differs = settings.arealRoots && !legacy && inventory.some(h => {
    const rest = saved.get(h.id)?.rest
    return Array.isArray(rest) && h.rest.some((p, i) => !equal(p, rest[i]))
  }), older = differs && !settings.hangs
  if (older) inventory = guides({...settings, gravity, ...formedWith}, edits, pair, true, events)
  // Where the locs hang to rest is searched, and another version or another browser can end a little beside it.
  // Then the pose of the file counts. Every loc still has to keep its root and the length of each of its pieces.
  const rests = differs && settings.hangs ? new Map([...saved].map(([id, h]) => [id, h.rest])) : null
  if (rests) {
    for (const h of inventory) {
      const rest = rests.get(h.id), long = (l, i) => vec(l[i]).distanceTo(vec(l[i - 1]))
      check(Array.isArray(rest) && rest.length === h.rest.length && equal(rest[0], h.rest[0]))
      for (const p of rest) vector(p, 3, max(3000, h.L + 700))
      for (let i = 1; i < rest.length; i++) check(abs(long(rest, i) - long(h.rest, i)) < 1e-5)
    }
    inventory = resting(inventory, rests)
  }

  const lines = new Map(), velocities = new Map(), rolls = new Map(), feeds = new Map()
  for (const h of inventory) {
    const a = saved.get(h.id)
    check(a && a.seed === h.seed && a.line.length === h.line.length && same(a.L, h.L) && same(a.r, h.r))
    for (const key of ['p', 'n', 'box', 'radii']) check(equal(a[key], h[key]))
    for (const p of a.line) vector(p, 3, max(3000, h.L + 700))
    // On a living scalp a root can have moved. Whether it fits the skin is checked when the scalp is planted.
    check(o.scalp ? vec(a.line[0]).distanceTo(vec(h.p)) < 60 : equal(a.line[0], h.p))
    check(!settings.patch || pair.includes(h.id) === o.strands.includes(a))
    for (let i = 1; i < a.line.length; i++) {
      const length = vec(a.line[i]).distanceTo(vec(a.line[i - 1]))
      check(length > .0001 && length < max(20, 2 * h.L / (h.line.length - 1)))
    }
    if (!legacy) {
      check(!h.history && !a.history || sameWorkedOut(h.history, a.history))
      check(sameLinks(h.links ?? [], a.links ?? []))
      check(equal(a.offset, h.offset) && Object.keys(h.traits).every(k => same(a.traits[k], h.traits[k])))
      check(a.rest.length === h.rest.length && a.rest.every((p, i) => equal(p, h.rest[i])))
      // A loc that a hand lets go of on a living scalp swings as fast as its bend throws it.
      if (a.velocity != null) velocities.set(h.id, vector(a.velocity, 3 * a.line.length, o.scalp ? 30000 : 2251))
      if (a.roll != null) rolls.set(h.id, vector(a.roll, a.line.length, 1000))
    }
    if (a.feed) {
      check(settings.cycling && settings.arealRoots && a.feed.version === 1 && a.feed.day === settings.ageDays &&
        Number.isInteger(a.feed.from) && a.feed.from >= 0 && a.feed.from < a.feed.day &&
        typeof a.feed.xyz === 'string' && a.feed.xyz.length <= 240000000)
      const feed = {version: 1, from: a.feed.from, day: a.feed.day, xyz: a.feed.xyz}
      const trial = Object.create(h, {feed: {value: feed, enumerable: true}, line: {value: h.line, enumerable: true}})
      geometryFor(trial, settings, settings.patch).dispose()
      feeds.set(h.id, feed)
    }
    lines.set(h.id, a.line)
  }
  return {legacy, older, rests, settings, edits, locks, pair, events, camera, gravity, formedWith, inventory, lines, velocities, rolls, feeds, cuts, loose: checkedLoose(o, inventory)}
}

// Locs that scissors went through since the head was last made: each cut, with the name of the part that came off.
function checkedCuts({cuts, scalp}, sections) {
  check(Array.isArray(cuts) && cuts.length <= 10000 && (!!scalp || !cuts.length))
  const list = cuts.map(({id, day, fromTipMm, part}) => {
    check(sections.some(h => h.id === id)); named(part, id)
    number(day, 0, 1e6); number(fromTipMm, 0, 1e6)
    return {id, day, fromTipMm, part}
  })
  check(new Set(list.map(c => c.part)).size === list.length)
  return list
}
// The parts that came off and have not fallen out of the picture.
function checkedLoose({loose = [], scalp}, inventory) {
  check(Array.isArray(loose) && loose.length <= 1000 && (!!scalp || !loose.length) && new Set(loose.map(h => h?.id)).size === loose.length)
  return loose.map(({id, of, cut, line, velocity, roll, spin, hand}) => {
    const whole = inventory.find(h => h.id === of)
    check(whole && Array.isArray(cut) && cut.length === 2); named(id, of)
    number(cut[0], 0, whole.L); number(cut[1], cut[0] + shears.least, whole.L)
    const {first, last, step} = jointsRound(whole, ...cut), count = last - first + 1, reach = whole.L + 3000
    check(Array.isArray(line) && line.length === count)
    for (const p of line) vector(p, 3, reach)
    for (let i = 1; i < count; i++) { const length = vec(line[i]).distanceTo(vec(line[i - 1])); check(length > .0001 && length < max(20, 2 * step)) }
    if (velocity !== undefined) vector(velocity, 3 * count, 30000)
    if (roll !== undefined) vector(roll, count, 1000)
    if (spin !== undefined) number(spin, -1e5, 1e5)
    if (hand !== undefined) vector(hand, 3, reach)
    return {id, of, cut, line, ...(velocity ? {velocity} : {}), ...(roll ? {roll} : {}), ...(spin ? {spin} : {}), ...(hand ? {hand} : {})}
  })
}

// The parts of a case that hang on the posed guides. Call after the lines are in place.
export function checkedAttachments(o, {legacy, settings, pair, inventory, feeds}) {
  const find = id => inventory.find(h => h.id === id), archive = new Map()
  if (!legacy) {
    check(validateProbes(o.probes, pair.map(find)) && Array.isArray(o.archive) && o.archive.length <= 512)
    for (const [key, item] of o.archive) {
      const owners = key.split(',').map(find)
      check(owners.length === 2 && adjacent(...owners) && !archive.has(key) && key !== pair.join())
      vector(item.shift, 3, 61)
      check(validateProbes(item.probes, owners))
      archive.set(key, item)
    }
    for (const key of ['overlap', 'strain', 'skin']) check(Number.isFinite(o.peaks[key]) && o.peaks[key] >= 0 && o.peaks[key] < 1e4)
  }
  check(!o.selected || pair.includes(o.selected))
  checkRecords(o.released ?? [], inventory, settings, check)
  check(o.hairIdNow == null || o.hairIdNow === '' || [...(o.released || []), ...(o.pulled || [])].some(f => f?.id === o.hairIdNow))
  check(o.gripPercent == null || Number.isInteger(o.gripPercent) && o.gripPercent >= 1 && o.gripPercent <= 100)
  check(o.showProbes == null || typeof o.showProbes === 'boolean')
  const stored = o.feedStats
  if (stored) check(stored.day === settings.ageDays && Array.isArray(stored.owners) && stored.owners.length === 2 &&
    stored.owners.every(id => feeds.get(id)?.from === stored.from) &&
    [stored.carried, stored.renewed, stored.remaining?.pairs].every(x => Number.isSafeInteger(x) && x >= 0))
  return {archive}
}
