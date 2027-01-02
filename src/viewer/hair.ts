// All locs on screen. For every loc it keeps the drawing that fits the
// distance, asks for a better one when the viewer comes closer, and carries
// finished drawings along when the guides move.
import * as THREE from 'three'
import {pieces} from '../../lab/section.js'
import {bodyAt, bodyOf, bodyRange, cutFace, endsByChance, endsOfHairs, faceAt, holdOf, looseAt, ringSize} from '../../lab/scalp/cut-face.js'
import {constantsOf, defaults} from '../../lab/scalp/evidence.js'
import {gapsOf} from '../../lab/scalp/gaps.js'
import {scalpOf} from '../../lab/scalp/settings.js'
import {shares} from '../../lab/strands.js'
import type {Bare, HairPath, Level, Lost, Row, Strands} from '@/sim/protocol'
import type {Wanted} from '@/sim/client'
import {GuideTable, openness} from './guides'
import {feltOn} from './felt'
import {endsFor, endsOn, type End} from './ends'
import {coreMaterial, coreShadowMaterial, faceMaterial, fatesAcross, frameUniforms, guideMaterial, lineMaterial, ribbonMaterial, tuftMaterial} from './hair-materials'
import {lightUniforms} from './light'
import {grownBytes, keep, shareOut} from './share'
import {plotMaterial, plotShadowMaterial, poresOf, setPlot} from './plot'
import type {Section} from './section'

export type Layer = 'hair' | 'roots' | 'guides'
// Hairs, and things shown on top of them, can be drawn apart from the rest.
export const layers = {solid: 0, hair: 1, marks: 2, core: 3}
// Pixels per millimetre from which the next level of detail is worth it. Locs
// of real hairs need it sooner, see share.ts: each of their lines stands for
// several hairs, and may not become wider than a pixel.
const midFrom = 6.5, fullFrom = 12
// From here on the thinnest hair is at least a pixel wide.
const solidFrom = 18
const detailBudget = 420e6, fewBytes = 64e6
// Memory of one loc at level `near`: for its hairs at the root, and for every
// millimetre of its length.
const nearRoot = .55e6, nearLength = 7.4e3
// Memory for one point of a hair, and for one ring of a core, in full detail,
// and for a millimetre of a loc whose hairs have not been made yet.
const fullPoint = 24, fullRing = 1208, fullLength = 46e3

interface Part {
  object: THREE.Line | THREE.Mesh; geometry: THREE.BufferGeometry; cuts: Uint32Array; batch: number; ribbon: boolean; packed: boolean
  piece: number; steps: number // Of a ribbon in full detail: how long its pieces are [mm], and in how many steps each of them bends now.
}
interface Drawn {
  key: string; level: Level; rest: Float32Array; length: number; radius: number; parts: Part[]; core: THREE.Mesh; tufts: THREE.Mesh | null; section: Section
  bytes: number; seen: number; picture: THREE.Texture | null
  pores: THREE.Texture | null // Of a square of scalp: the hole of each hair.
  fates: {of: Fates; cut?: Cut; rows: number[][]; texture: THREE.DataTexture; count: number} | null
  cut?: Cut; cutOf?: Fates; faces: THREE.Mesh[] // The part of the loc that is shown, and the faces where it was cut through.
  bare?: boolean // Hairs were taken out at its root, so one sees where it begins.
  body?: ReturnType<typeof bodyOf>
  ends?: {name: string; lists: Float32Array[] | null} // All hairs of a loc of real hairs at the places where it is cut, once a helper has sent them.
  face: (arrays: Face, layer: number) => void
}
interface Face { place: Float32Array; normal: Int8Array; at: Float32Array; tone: Uint8Array; index: Uint16Array | Uint32Array }
// The part of a loc that is there, from its root on: from and to, in mm.
export type Cut = [number, number]
// The hairs of a loc that are drawn apart from it, or that are no longer whole.
// Of the root hairs: how much of them still stands on the skin, and whether the
// rest is in the loc. Of the hairs on its surface: the stretches that are out.
interface Fates { roots: Map<number, {stump: number; kept: boolean}>; bare: Bare[] }
interface Loc {
  id: string; row: number; info: Row; key: string
  live: Float32Array; rest: Float32Array; open: Float32Array | null
  base: Drawn | null; detail: Drawn | null; shown: Drawn | null
  kept: Drawn | null  // What was on screen before a picture in full detail.
  moved: boolean; stale: boolean
  swell: number  // While a slider moves: how many times as thick it is shown as it is.
  centre: THREE.Vector3; reach: number
  density: number; inView: boolean; order: number; wish: Level
  sight: number  // Which of its pieces lie in the picture, one bit for each.
  failed: Set<string>
}

// Drawings of a loc for the whole view, from plain to fine. A close-up has a
// place of its own, so that there is something to go back to.
const plain: Partial<Record<Level, number>> = {draft: 1, far: 2, near: 3}
const closeUp = (level: Level) => !plain[level]
// Shown with every generated point.
// The share of a loc that lies in the picture.
const seen = ({sight}: Loc) => { let n = 0; for (let rest = sight; rest; rest &= rest - 1) n++; return n / pieces }
const exactly = (l: Loc) => l.info.plot ? l.base?.key === l.key : l.detail?.level === 'full' && l.detail.key === l.key

export class HairLayer {
  readonly group = new THREE.Group()
  readonly table = new GuideTable()
  readonly locs: Loc[] = []
  private readonly byId = new Map<string, Loc>()
  private readonly looks = new Map<string, THREE.ShaderMaterial>()
  private readonly coreLook = coreMaterial()
  private readonly tuftLook = tuftMaterial()
  private readonly coreShadow = coreShadowMaterial()
  private readonly guideLook = guideMaterial()
  private readonly faceLook = faceMaterial()
  private guides: THREE.Mesh | null = null
  // A square of scalp instead of locs: every hair stands alone.
  private plot = false
  private fates = new Map<string, Fates>()
  private released: {owner: string; serial: number}[] = []
  private lost: Lost[] = []
  private bare: Bare[] = []
  private cutOut: {id: string; serials: Uint32Array}[] = []
  private cuts = new Map<string, Cut>()
  // Both reasons for a cut: a loc that was cut through is there only in parts, and an open window ends the locs in front of it.
  private parted = new Map<string, Cut>()
  private opened = new Map<string, Cut>()
  // What an older loc is made of, for the ends of hairs where it is cut through: both
  // sides of a hair in mm, and the share of the loc that is hair.
  private stuff = {long: .098, thin: .058, share: 0}
  private fatesKey = ''
  private layer: Layer = 'hair'
  private chosen = ''
  private neighbour = ''
  private clock = 0
  build = 0
  // For a picture in full detail: the locs that are drawn now, and whether their
  // cores or their hairs. All others are left out.
  only: {ids: Set<string>; level: 'core' | 'full'} | null = null
  // A graphics card that can take it. Few locs are then always drawn with every
  // generated point, from any distance.
  strong = false
  // The locs are made of nothing but their own hairs.
  private grown = false
  // From how many pixels per millimetre the wound hairs of a loc are drawn one
  // by one instead of as a picture, and how much memory that may take.
  nearFrom = 3.2
  nearBudget = 90e6
  // Set when what casts a shadow has changed.
  shadowChanged = true
  // Single hairs wait until the shapes of all locs have been on screen once,
  // so that the first picture gets the whole processor.
  private hold = true
  // Nobody sees the hair before it is complete. So nothing is made for a first look.
  unseen = false
  private jobsKey = ''
  onshade: (() => void) | null = null
  onopenings: (() => void) | null = null
  // Asks a helper for the hairs of a loc of real hairs where it is cut through, in mm along it. Empty when it can't be had.
  onends: ((key: string, at: number[]) => Promise<Float32Array[]>) | null = null
  // How many of these questions wait for an answer.
  asking = 0
  readonly anisotropy: number

  constructor(anisotropy: number) {
    this.anisotropy = anisotropy
    this.group.name = 'Hair'
  }

  // ---- What there is ----------------------------------------------------------

  setStrands(message: Strands) {
    const {rows, lines, starts} = message
    if (!this.locs.length) this.hold = true
    this.plot = rows.some(r => r.plot)
    this.grown = !!message.settings['hair.on'] && !this.plot
    this.build = message.build
    const {hairWide, hairThin} = {...defaults(), ...scalpOf(message.settings)} as Record<string, number>
    this.stuff = {long: hairWide / 1000, thin: hairThin / 1000, share: Number(message.settings.density ?? 230) / 1000 / (constantsOf() as Record<string, number>).fibreDensity}
    const line = (i: number) => lines.subarray(3 * starts[i], 3 * starts[i + 1])
    const wanted = new Set(rows.map(r => r.id))
    for (const loc of this.locs.slice()) if (!wanted.has(loc.id)) this.remove(loc)
    this.table.fit(rows.length, Math.max(...rows.map(r => r.joints)))
    this.locs.length = 0
    rows.forEach((info, row) => {
      let loc = this.byId.get(info.id)
      if (!loc) {
        loc = {id: info.id, row, info, key: '', live: line(row), rest: line(row), open: null, base: null, detail: null, shown: null, kept: null, moved: false, swell: 1,
          stale: true, centre: new THREE.Vector3(), reach: 1, density: 0, inView: true, order: 0, wish: 'far', sight: 0, failed: new Set()}
        this.byId.set(info.id, loc)
      }
      Object.assign(loc, {row, info, live: line(row), stale: true, swell: 1})
      if (loc.key !== info.key) { loc.key = info.key; loc.failed.clear() }
      loc.rest = line(row)
      this.enclose(loc)
      this.locs.push(loc)
    })
    this.parted = new Map(rows.flatMap(({id, cut}) => cut ? [[id, cut] as const] : []))
    this.cuts = this.joined()
    // A part that came off shows the hairs of its loc, and those are drawn already.
    for (const loc of this.locs) {
      const from = loc.info.of && !loc.shown ? this.byId.get(loc.info.of)?.base : null
      if (from?.key === loc.key) { loc.base = this.make(loc, loc.key, from.level, from.section); this.pick(loc) }
    }
    this.reopen()
    this.makeGuides()
    this.refresh()
    this.shadowChanged = true
    this.jobsKey = ''
  }

  // How much light gets to each place on a loc, past the locs around it.
  private reopen() {
    const open = openness(this.locs.map(l => l.rest), this.locs.map(l => l.info.radius), this.locs.map(l => this.there(l, l.rest)))
    this.locs.forEach((loc, i) => { loc.open = open[i]; loc.stale = true })
  }
  // The part of a line along a loc that is there.
  private there(loc: Loc, line: Float32Array) {
    const cut = this.cuts.get(loc.id)
    if (!cut) return line
    const [a, b] = this.jointsOf(cut, loc.info.length, line.length / 3)
    return line.subarray(3 * Math.ceil(a), 3 * (b > 0 ? Math.floor(b) + 1 : 0))
  }
  private jointsOf([from, to]: Cut, length: number, points: number): Cut { const k = (points - 1) / length; return [Math.max(0, from * k), Math.min(points - 1, to * k)] }
  // The first and the last joint of a loc that is there, with a fraction.
  span(loc: Loc): Cut { const cut = this.cuts.get(loc.id), n = loc.live.length / 3; return cut ? this.jointsOf(cut, loc.info.length, n) : [0, n - 1] }
  // What is left of each loc in the picture when it was cut and a window is open as well.
  private joined() {
    const all = new Map(this.parted)
    for (const [id, [a, b]] of this.opened) { const own = all.get(id); all.set(id, own ? [Math.max(a, own[0]), Math.min(b, own[1])] : [a, b]) }
    return all
  }
  // Shows only a part of some locs, for an open window. The rest is there for the simulation, but not in the picture.
  setCuts(opened: Map<string, Cut>) { this.opened = opened; this.recut() }
  private recut() {
    const cuts = this.joined(), same = cuts.size === this.cuts.size && [...cuts].every(([id, [a, b]]) => { const old = this.cuts.get(id); return old && Math.abs(old[0] - a) < .05 && Math.abs(old[1] - b) < .05 })
    if (same) return
    this.cuts = cuts
    this.reopen(); this.refresh()
    this.makeGuides()
    this.shadowChanged = true
  }
  // The middle lines and the thickness of all locs, as far as they are there.
  bodies() { return {lines: this.locs.map(l => this.there(l, l.live)), radii: this.locs.map(l => l.info.radius * l.swell)} }

  // A look ahead: lays the hairs on screen along the guides of other values, such as those of a later day. They are
  // stretched for that or pushed together, and a loc that will be thicker swells. False when there are other locs then.
  lead({rows, lines, starts}: Strands) {
    if (rows.length !== this.locs.length || rows.some((row, i) => row.id !== this.locs[i].id)) return false
    const out = new Float32Array(3 * this.locs.reduce((sum, l) => sum + l.info.joints, 0))
    let to = 0
    this.locs.forEach((loc, row) => {
      const {joints, radius} = loc.info
      loc.swell = rows[row].radius / radius
      const from = 3 * starts[row], last = starts[row + 1] - starts[row] - 1
      for (let j = 0; j < joints; j++) {
        const at = j / (joints - 1) * last, i = Math.min(Math.floor(at), last - 1), f = at - i, k = from + 3 * i
        for (let c = 0; c < 3; c++) out[to++] = lines[k + c] * (1 - f) + lines[k + 3 + c] * f
      }
    })
    // Of a loc that was cut, as much is there as of the one that is shown by it.
    this.parted = new Map(rows.flatMap(({id, cut, length}, i) => { const k = this.locs[i].info.length / length; return cut ? [[id, [k * cut[0], k * cut[1]] as Cut] as const] : [] }))
    this.recut()
    this.setPose(out)
    return true
  }
  // A new pose of the same guides.
  setPose(lines: Float32Array) {
    let at = 0
    for (const loc of this.locs) {
      const n = 3 * loc.info.joints
      loc.live = lines.subarray(at, at + n); at += n
      loc.stale = true
      this.enclose(loc)
    }
    this.refresh()
    this.shadowChanged = true
  }

  // Where all joints are now, in the order of `setPose`.
  get pose() {
    const out = new Float32Array(this.locs.reduce((sum, l) => sum + l.live.length, 0))
    this.locs.reduce((at, l) => { out.set(l.live, at); return at + l.live.length }, 0)
    return out
  }

  private enclose(loc: Loc) {
    const {live, info} = loc
    // All around a square of scalp, from below the skin up to the ends of its hair.
    if (info.plot) { loc.centre.set(...info.root).addScaledVector(point.set(...info.normal), info.length / 2); loc.reach = Math.hypot(info.radius, info.length / 2) + 5; return }
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < live.length; i++) { const k = i % 3; if (live[i] < low[k]) low[k] = live[i]; if (live[i] > high[k]) high[k] = live[i] }
    loc.centre.set((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2)
    loc.reach = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2 + info.radius * loc.swell * 2 + 14
  }

  private remove(loc: Loc) {
    for (const d of [loc.base, loc.detail, loc.kept]) this.drop(d)
    this.byId.delete(loc.id)
  }
  private drop(d: Drawn | null) {
    if (!d) return
    for (const p of d.parts) { this.group.remove(p.object); p.geometry.dispose() }
    this.group.remove(d.core); d.core.geometry.dispose(); d.picture?.dispose(); d.pores?.dispose(); d.fates?.texture.dispose()
    if (d.tufts) this.group.remove(d.tufts)
    this.unface(d)
  }
  private unface(d: Drawn) { for (const f of d.faces) { this.group.remove(f); f.geometry.dispose() } d.faces = [] }

  // Write the guides of each loc for the drawing that it shows now.
  private refresh() {
    for (const loc of this.locs) {
      if (!loc.stale) continue
      loc.stale = false
      loc.moved = this.table.write(loc.row, loc.shown?.rest ?? loc.rest, loc.live, loc.open, loc.shown?.section.body, this.cuts.get(loc.id)?.[1], loc.shown?.length, loc.swell)
      // The guide layer always needs the live line, also while an older drawing is up.
      if (loc.shown && loc.shown.rest.length !== loc.live.length) loc.moved = false
    }
    frameUniforms.uGuides.value = this.table.texture.value
    frameUniforms.uSpan.value = this.table.span
  }

  // ---- Finished drawings ------------------------------------------------------

  // Returns false when the drawing is no longer needed.
  add(key: string, level: Level, section: Section) {
    // The parts of a loc that was cut show the same hairs. A close-up goes to those that asked for it.
    const detail = closeUp(level), all = this.locs.filter(l => l.key === key), those = all.length > 1 && detail ? all.filter(l => l.wish === level) : all
    let used = false
    for (const loc of those) {
      const old = detail ? loc.detail : loc.base
      if (!detail && old?.key === key && plain[old.level]! > plain[level]!) continue
      const drawn = this.make(loc, key, level, section)
      if (detail) loc.detail = drawn; else loc.base = drawn
      this.pick(loc)
      if (this.only && detail && old && !loc.kept) loc.kept = old; else this.drop(old)
      used = true
    }
    if (!used) return false
    this.jobsKey = ''
    this.shadowChanged = true
    if (section.shade) this.onshade?.()
    if (section.openings) this.onopenings?.()
    return true
  }
  failed(key: string, level: Level) { for (const loc of this.locs) if (loc.key === key) loc.failed.add(level); this.jobsKey = '' }

  private make(loc: Loc, key: string, level: Level, section: Section): Drawn {
    const {strands: s, core: c} = section, parts: Part[] = []
    const free = (attribute: THREE.BufferAttribute | THREE.InterleavedBuffer) => { attribute.onUpload(function (this: any) { this.array = null }); return attribute }
    const bound = new THREE.Sphere(new THREE.Vector3(), Infinity)
    const wide = 2 * (shares + 1)
    let bytes = s.pack.byteLength + s.index.byteLength + (s.place?.byteLength ?? 0)
    if (s.place) {
      const place = free(new THREE.InstancedInterleavedBuffer(s.place, 4)) as THREE.InstancedInterleavedBuffer
      const pack = free(new THREE.InstancedInterleavedBuffer(s.pack, 2)) as THREE.InstancedInterleavedBuffer
      for (let b = 0; b < s.batches; b++) {
        const cuts = s.cuts.slice(b * wide, (b + 1) * wide), first = cuts[0]
        if (cuts[2 * shares] - first < 2) continue
        const g = new THREE.InstancedBufferGeometry()
        g.setAttribute('corner', ribbons[0].corner); g.setIndex(ribbons[0].index)
        g.setAttribute('place0', new THREE.InterleavedBufferAttribute(place, 4, 4 * first))
        g.setAttribute('place1', new THREE.InterleavedBufferAttribute(place, 4, 4 * (first + 1)))
        g.setAttribute('pack0', new THREE.InterleavedBufferAttribute(pack, 2, 2 * first))
        g.setAttribute('pack1', new THREE.InterleavedBufferAttribute(pack, 2, 2 * (first + 1)))
        g.boundingSphere = bound
        const object = new THREE.Mesh(g, section.plot ? this.plotLook(false) : this.look(true, false, 0))
        parts.push({object, geometry: g, cuts, batch: b, ribbon: true, packed: false, piece: pieceOf(s.place, first, cuts[2 * shares]), steps: 1})
      }
    } else {
      // The hairs near the scalp are the first batch. They are thinner than a
      // pixel here, so lines are enough. The wound hairs of the later batches
      // are thicker, but not those of a loc that is made of nothing but real hairs.
      const lines = level === 'mid' && !section.body ? 1 : s.batches, end = s.cuts[lines * wide - 2], stop = s.cuts[lines * wide - 1]
      const pack = free(new THREE.BufferAttribute(s.pack.subarray(0, 4 * end), 4)) as THREE.BufferAttribute, index = free(new THREE.BufferAttribute(s.index.subarray(0, stop), 1)) as THREE.BufferAttribute
      const rest = lines < s.batches ? free(new THREE.InstancedInterleavedBuffer(s.pack.subarray(4 * end), 4)) as THREE.InstancedInterleavedBuffer : null
      for (let b = lines; b < s.batches && rest; b++) {
        const cuts = s.cuts.slice(b * wide, (b + 1) * wide), first = cuts[0] - end
        if (cuts[2 * shares] - cuts[0] < 2) continue
        const g = new THREE.InstancedBufferGeometry()
        g.setAttribute('corner', ribbons[0].corner); g.setIndex(ribbons[0].index)
        g.setAttribute('pack0', new THREE.InterleavedBufferAttribute(rest, 4, 4 * first))
        g.setAttribute('pack1', new THREE.InterleavedBufferAttribute(rest, 4, 4 * (first + 1)))
        g.boundingSphere = bound
        parts.push({object: new THREE.Mesh(g, this.look(true, true, 0)), geometry: g, cuts, batch: b, ribbon: true, packed: true, piece: 0, steps: 1})
      }
      for (let b = 0; b < lines; b++) {
        const cuts = s.cuts.slice(b * wide, (b + 1) * wide)
        if (cuts[2 * shares + 1] === cuts[1]) continue
        const g = new THREE.BufferGeometry()
        g.setAttribute('pack', pack); g.setIndex(index)
        g.boundingSphere = bound
        const object = new THREE.Line(g, this.look(false, true, 0))
        parts.push({object, geometry: g, cuts, batch: b, ribbon: false, packed: true, piece: 0, steps: 1})
      }
    }
    const g = new THREE.BufferGeometry()
    for (const [name, array, size, unit] of [['place', c.place, 4, false], ['normal', c.normal, 4, true], ['at', c.at, 2, false], ['tone', c.colour, 4, true]] as const) {
      g.setAttribute(name, free(new THREE.BufferAttribute(array, size, unit)) as THREE.BufferAttribute)
      bytes += array.byteLength
    }
    g.setIndex(free(new THREE.BufferAttribute(c.index, 1)) as THREE.BufferAttribute)
    bytes += c.index.byteLength
    g.boundingSphere = bound
    const core = new THREE.Mesh(g, this.coreLook)
    core.castShadow = true
    core.customDepthMaterial = this.coreShadow
    let picture: THREE.DataTexture | null = null
    if (section.picture) {
      const {data, width, height} = section.picture
      picture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat)
      picture.wrapS = THREE.RepeatWrapping; picture.magFilter = THREE.LinearFilter; picture.minFilter = THREE.LinearMipmapLinearFilter
      picture.generateMipmaps = true; picture.anisotropy = this.anisotropy; picture.needsUpdate = true
      bytes += data.byteLength * 1.34
    }
    // Up close the tufts between the drawn hairs get a surface of their own.
    const tufts = !section.body && (level === 'near' || level === 'mid' || level === 'full') ? new THREE.Mesh(g, this.tuftLook) : null
    const {plot} = section, pores = plot ? poresOf(plot) : null
    const drawn: Drawn = {key, level, rest: loc.rest, length: loc.info.length, radius: loc.info.radius, parts, core, tufts, section, bytes, seen: this.clock, picture, pores, fates: null, faces: [], face: () => {}}
    const row = (u: Record<string, THREE.IUniform>) => {
      const cut = this.cuts.get(loc.id)
      if (cut) { const [a, b] = this.jointsOf(cut, drawn.length, drawn.rest.length / 3); u.uCut.value.set(a || -1e4, cut[1] < drawn.length ? b : 1e5) } else u.uCut.value.set(-1e4, 1e5)
      u.uRow.value = loc.row; u.uJoints.value = drawn.rest.length / 3 - 1; u.uMoved.value = loc.moved; u.uSwell.value = loc.swell; u.uRadius.value = loc.info.radius * loc.swell; u.uOval.value = section.body?.flat ?? 1; u.uGrown.value = !!section.body
      // Of a loc of real hairs only the outline lights up: its hairs are what one wants to see. From near that is so for every loc.
      if (u.uTint) u.uTint.value = (this.lit.get(loc.id) ?? 0) * (section.body ? .18 : 1 - .7 * THREE.MathUtils.smoothstep(loc.density, 5, 14))
      if (u.uFeltAt) feltOn(loc.info.radius, loc.info.length, loc.row, u.uFeltAt.value)
    }
    for (const p of parts) {
      p.object.frustumCulled = false
      p.object.matrixAutoUpdate = false
      p.object.visible = false
      p.object.onBeforeRender = (_r, _s, _c, _g, material) => {
        const m = material as THREE.ShaderMaterial, u = m.uniforms
        row(u)
        if (u.uGain) u.uGain.value = p.object.userData.gain as number
        if (p.ribbon) u.uFirst.value = p.cuts[0]
        if (p.packed) { u.uLow.value.fromArray(s.low); u.uBox.value.fromArray(s.size) }
        if (m.defines.CHANGED) { const f = this.fateTable(loc, drawn); u.uFates.value = f.texture; u.uFateCount.value = f.count }
        if (plot) setPlot(u, plot, pores!)
        m.uniformsNeedUpdate = true
      }
      // Every single hair throws a shadow of its own.
      if (plot) {
        p.object.castShadow = true
        p.object.onBeforeShadow = (_r, _o, _c, lamp, _g, material) => {
          const m = material as THREE.ShaderMaterial, u = m.uniforms, {left, right} = lamp as THREE.OrthographicCamera
          row(u); setPlot(u, plot, pores!)
          u.uFirst.value = p.cuts[0]
          u.uAcross.value = lamp.userData.across / (right - left)
          if (m.defines.CHANGED) { const f = this.fateTable(loc, drawn); u.uFates.value = f.texture; u.uFateCount.value = f.count }
          m.uniformsNeedUpdate = true
        }
      }
      p.object.layers.set(layers.hair)
      this.group.add(p.object)
    }
    core.frustumCulled = false; core.matrixAutoUpdate = false; core.visible = false; core.layers.set(layers.core)
    core.onBeforeRender = () => {
      const u = this.coreLook.uniforms
      row(u)
      u.uPicture.value = picture; u.uPictured.value = !!picture; u.uPictureEnd.value = section.picture?.end ?? 1; u.uInside.value = !!section.body && level !== 'draft'
      this.coreLook.uniformsNeedUpdate = true
    }
    core.onBeforeShadow = () => { row(this.coreShadow.uniforms); this.coreShadow.uniformsNeedUpdate = true }
    drawn.face = (arrays, layer) => {
      const g = new THREE.BufferGeometry()
      for (const [name, array, size, unit] of [['place', arrays.place, 4, false], ['normal', arrays.normal, 4, true], ['at', arrays.at, 2, false], ['tone', arrays.tone, 4, true]] as const) g.setAttribute(name, new THREE.BufferAttribute(array, size, unit))
      g.setIndex(new THREE.BufferAttribute(arrays.index, 1)); g.boundingSphere = bound
      const mesh = new THREE.Mesh(g, this.faceLook)
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.layers.set(layer)
      mesh.castShadow = layer === layers.core; mesh.customDepthMaterial = this.coreShadow; mesh.onBeforeShadow = core.onBeforeShadow
      mesh.onBeforeRender = () => { const u = this.faceLook.uniforms; row(u); u.uInside.value = !!section.body; this.faceLook.uniformsNeedUpdate = true }
      this.group.add(mesh); drawn.faces.push(mesh)
    }
    this.group.add(core)
    if (tufts) {
      tufts.frustumCulled = false; tufts.matrixAutoUpdate = false; tufts.visible = false; tufts.layers.set(layers.hair)
      tufts.onBeforeRender = () => { row(this.tuftLook.uniforms); this.tuftLook.uniformsNeedUpdate = true }
      this.group.add(tufts)
    }
    return drawn
  }

  // Fits a drawing to the part of its loc that is there: which rings of its body are drawn, and the faces at the cuts.
  private trim(loc: Loc, d: Drawn) {
    const cut = this.cuts.get(loc.id), of = this.fates.get(loc.info.of ?? loc.id) ?? whole, {core, strands, body} = d.section
    // A loc of real hairs begins where they have come together, as wide as it goes on. Where the hairs in front of that are gone,
    // together with their skin, it is a face with hairs in it and not the closed end of a dark body.
    const bare = !!body && d.level !== 'draft' && this.cutOut.some(c => c.id === loc.id && c.serials.length > 0)
    if (cut === d.cut && bare === !!d.bare && (!(cut || bare) || of === d.cutOf)) return
    d.cut = cut; d.bare = bare; d.cutOf = of
    this.unface(d)
    const {geometry} = d.core
    if (!cut && !bare) { geometry.setDrawRange(0, Infinity); return }
    const points = d.rest.length / 3, [from, b] = this.jointsOf(cut ?? [0, d.length], d.length, points), a = bare ? Math.max(from, beginOf(core.place)) : from
    const {start, count} = bodyRange(core.place, a, b), seed = loc.row + 1, {rows} = this.fateTable(loc, d)
    // Close to the skin a loc is only a bundle of hairs. What fills its middle there is not cut, it is left out.
    const form = d.body ??= bodyOf(core), solid = (joint: number) => bodyAt(form, joint, [0, 0, 0, 0])[3] >= d.radius / 2
    // The thin tip of a loc is its own end, only a cut can lie where there is no body yet.
    geometry.setDrawRange(start, !(cut && cut[1] < d.length) || solid(b) ? count : 0)
    if (!(b > a)) return
    const sides = [[a, -1], [b, 1]].filter(([joint, side]) => side < 0 ? joint > 0 : !!cut && cut[1] < d.length), all = body ? this.endsOf(d, sides.map(([joint, side]) => side < 0 ? joint * d.length / (points - 1) : cut![1])) : null
    sides.forEach(([joint, side], i) => {
      const face = faceAt(core.place, joint, side)
      // A loc of the growth engine shows the ends of its own hairs, an older one has no hairs inside.
      if (solid(joint)) d.face(cutFace(face, joint, body ? [] : endsByChance(face, {...this.stuff, seed}) as object[]) as Face, layers.core)
      const seen = endsOfHairs(strands, joint, face, rows) as End[], own = all?.[i]?.length ? endsFor(endsOn(all[i], face), seen, holdOf(bodyAt(form, joint, [0, 0, 0, 0])[3])) : seen
      if (own.length) d.face(cutFace(face, joint, own, false) as Face, layers.hair)
    })
  }
  // The hairs that run through a cut. A drawing has only those that can be seen from outside, so the others are asked for.
  // Until they are here the face shows what the drawing has.
  private endsOf(d: Drawn, at: number[]) {
    const name = at.map(z => z.toFixed(2)).join()
    if (d.ends?.name !== name) {
      const mine = d.ends = {name, lists: null as Float32Array[] | null}
      if (!this.onends || d.level === 'draft' || !at.length) return null
      this.asking++
      void this.onends(d.key, at).then(lists => { if (d.ends === mine && lists.length) { mine.lists = lists; d.cut = undefined } }).finally(() => { this.asking-- })
    }
    return d.ends.lists
  }

  // Released hairs are drawn on their own, so their place in the loc is empty.
  setReleased(hairs: HairPath[]) { this.released = hairs.filter(h => h.kind === 'root'); this.sort() }
  // The same for hairs on the surface of a loc. Null means: the same as before.
  setBare(bare: Bare[] | null) { if (bare) { this.bare = bare; this.sort() } }
  // Hairs that were pulled out, snapped or cut. Null means: the same as before.
  setLost(lost: Lost[] | null) { if (lost) { this.lost = lost; this.sort() } }
  // Hairs whose skin was taken out, see window.ts. They are left out up to where they
  // disappear in the loc, or they would hang over the window.
  setCutOut(gone: {id: string; serials: Uint32Array}[]) {
    if (!gone.length && !this.cutOut.length) return
    this.cutOut = gone; this.fatesKey = ''; this.sort(); this.shadowChanged = true
  }
  private sort() {
    const key = this.released.map(r => r.owner + r.serial).join() + '/' + this.lost.map(l => [l.owner, l.serial, l.stubMm, l.kept].join(':')).join() + '/' + this.bare.map(b => [b.owner, b.kind, b.number, b.from].join(':')).join()
    if (key === this.fatesKey) return
    this.fatesKey = key
    this.fates = new Map()
    const of = (owner: string) => {
      let all = this.fates.get(owner)
      if (!all) this.fates.set(owner, all = {roots: new Map(), bare: []})
      return all
    }
    for (const {id, serials} of this.cutOut) for (const serial of serials) of(id).roots.set(serial, {stump: 0, kept: false})
    for (const l of this.lost) of(l.owner).roots.set(l.serial, {stump: l.stubMm, kept: l.kept})
    for (const r of this.released) of(r.owner).roots.set(r.serial, {stump: 0, kept: false})
    for (const b of this.bare) of(b.owner).bare.push(b)
  }
  // The same as a table for the graphics card, in the numbering of one drawing. A cut adds
  // the pieces of hair that nothing holds any more.
  private fateTable(loc: Loc, d: Drawn) {
    const of = this.fates.get(loc.info.of ?? loc.id) ?? whole, cut = this.cuts.get(loc.id)
    if (d.fates?.of === of && d.fates.cut === cut) return d.fates
    const {slots} = d.section.strands, rows: number[][] = gapsOf(d.section.strands, of.bare)
    for (const [serial, {stump, kept}] of of.roots) {
      const from = slots[2 * serial], count = slots[2 * serial + 1]
      if (!count) continue
      rows.push([from, from + count, stump > 0 ? from + this.reachOf(d, from, count, stump) : from - 1, kept ? 1 : 0])
    }
    rows.sort((a, b) => a[0] - b[0])
    if (cut) {
      const [a, b] = this.jointsOf(cut, d.length, d.rest.length / 3), known = rows.length
      let k = 0
      // What is hidden already needs no second entry.
      for (const row of looseAt(d.section.strands, d.body ??= bodyOf(d.section.core), d.radius / 2, a, b) as number[][]) {
        while (k < known && rows[k][1] <= row[0]) k++
        if (k === known || rows[k][0] >= row[1]) rows.push(row)
      }
      if (rows.length > known) rows.sort((a, b) => a[0] - b[0])
    }
    const height = Math.max(1, Math.ceil(rows.length / fatesAcross)), data = new Float32Array(4 * fatesAcross * height)
    rows.forEach((row, i) => data.set(row, 4 * i))
    if (!rows.length) data.set([-1, -1, -1, 0])
    d.fates?.texture.dispose()
    const texture = new THREE.DataTexture(data, fatesAcross, height, THREE.RGBAFormat, THREE.FloatType)
    texture.needsUpdate = true
    return d.fates = {of, cut, rows, texture, count: Math.max(1, rows.length)}
  }
  // How many points of a drawn hair lie within a length from its pore, with a fraction.
  private reachOf(d: Drawn, from: number, count: number, length: number) {
    const {place, pack, low, size} = d.section.strands, p = [0, 0, 0], q = [0, 0, 0]
    const read = (i: number, out: number[]) => {
      if (place) for (let k = 0; k < 3; k++) out[k] = place[4 * i + k]
      else for (let k = 0; k < 3; k++) { const v = pack[4 * i + (k >> 1)] >> 16 * (k & 1) << 16 >> 16; out[k] = low[k] + size[k] * (v / 32767 * .5 + .5) }
    }
    read(from, p)
    let left = length
    for (let i = 1; i < count; i++) {
      read(from + i, q)
      const step = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])
      if (left <= step) return i - 1 + left / Math.max(step, 1e-6)
      left -= step
      for (let k = 0; k < 3; k++) p[k] = q[k]
    }
    return count - 1
  }
  // The material for a kind of drawing. `density` is its size in the picture.
  private look(ribbon: boolean, packed: boolean, density: number, changed = false) {
    const thin = density < solidFrom, name = [ribbon, packed, thin, changed].join()
    let m = this.looks.get(name)
    if (!m) this.looks.set(name, m = ribbon ? ribbonMaterial(changed, thin, packed) : lineMaterial(changed))
    return m
  }

  // A small piece of each look that a loc gets where it was cut through or has lost hairs, for the graphics to make the programs beforehand.
  samples() {
    const g = new THREE.BufferGeometry()
    return [new THREE.Mesh(g, this.faceLook), new THREE.Line(g, this.look(false, true, 0, true)),
      ...[0, solidFrom].flatMap(density => [true, false].map(packed => new THREE.Mesh(g, this.look(true, packed, density, true))))]
  }

  // The same for single hairs on a square of scalp, on screen and in the shadow pictures.
  private readonly plotLooks = new Map<boolean, {look: THREE.ShaderMaterial; shadow: THREE.ShaderMaterial}>()
  private plotLook(changed: boolean, shadow = false) {
    let m = this.plotLooks.get(changed)
    if (!m) this.plotLooks.set(changed, m = {look: plotMaterial(changed), shadow: plotShadowMaterial(changed)})
    return shadow ? m.shadow : m.look
  }

  // ---- Every frame -------------------------------------------------------------

  // How brightly each loc is lit up, from 0 to 1. The light of the chosen one goes on
  // and off within a moment, not at once. In the hand a loc shows its own color.
  private readonly lit = new Map<string, number>()
  private litAt = 0
  // Says whether the light is still changing.
  light(now: number, held: boolean, atOnce: boolean) {
    const share = atOnce ? 1 : 1 - Math.exp(-Math.min(100, Math.max(0, now - this.litAt)) / 70)
    this.litAt = now
    let changing = false
    for (const {id} of this.locs) {
      const to = held ? 0 : id === this.chosen ? 1 : id === this.neighbour ? .45 : 0, from = this.lit.get(id) ?? 0, next = Math.abs(to - from) < .02 ? to : from + (to - from) * share
      if (next !== from) { this.lit.set(id, next); changing = true }
    }
    return changing
  }
  setLayer(layer: Layer) { this.layer = layer; frameUniforms.uRootsOnly.value = layer === 'roots'; this.shadowChanged = true; for (const loc of this.locs) this.pick(loc) }
  // Returns whether that changes the picture. The loc that stands beside it can be lit up as well, more faintly.
  choose(id: string, neighbour = '') {
    const other = id !== this.chosen || neighbour !== this.neighbour
    this.chosen = id; this.neighbour = neighbour
    if (this.guides) this.guideLook.uniforms.uChosen.value = this.byId.get(id)?.row ?? -1
    return other
  }

  private pick(loc: Loc) {
    const {base, detail, shown, key} = loc
    // A drawing of the current hairs is better than an older one, except that
    // the old close-up of a loc that only lies differently stays until the new
    // one is there.
    const close = closeUp(loc.wish) && detail && (detail.key === key || (detail === shown && this.follows(loc, loc.info)))
    const next = close ? detail : base?.key === key ? base : detail?.key === key ? detail : shown && (shown === base || shown === detail) ? shown : base ?? detail
    if (next === loc.shown) return
    loc.shown = next
    loc.stale = true
    this.refresh()
  }

  // Draws close-ups with the lighter hairs of the whole view, while the finest take too long.
  sketch = false
  // The locs from the back to the front.
  private order: Loc[] = []

  // `height` is that of the screen in pixels, and `grain` how many pixels the
  // picture has for one of them. `quality` is the share of all hairs to draw, from
  // 1/16 to 1. Fewer hairs are drawn more opaquely, so the hair keeps its weight.
  update(camera: THREE.PerspectiveCamera, height: number, frame: THREE.Matrix4, quality: number, fixed: Level | null, grain = 1) {
    this.clock++
    const pixels = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * camera.zoom
    frameUniforms.uPixels.value = pixels * grain
    eye.setFromMatrixPosition(camera.matrixWorld)
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(frame)
    frustum.setFromProjectionMatrix(view)
    inverse.copy(frame).invert(); eye.applyMatrix4(inverse)
    const order = this.locs.slice(), few = this.strong && this.fullBytes < fewBytes ? 'full' : null
    let memory = 0
    if (this.grown) this.reckon()
    for (const loc of order) {
      // The closest point of the loc gives its size on screen. Of a loc that is in the picture,
      // only what can be seen of it counts: its end may hang right beside the camera.
      const n = loc.live.length / 3 - 1, near = frustum.intersectsSphere(sphere.set(loc.centre, loc.reach)), part = this.cuts.has(loc.id) ? this.span(loc) : undefined
      let nearest = Infinity, passing = Infinity
      loc.sight = 0
      for (let piece = 0; piece < pieces; piece++) {
        let closest = Infinity
        for (let i = Math.floor(piece / pieces * n), end = Math.ceil((piece + 1) / pieces * n); i <= end; i++) {
          const d = (loc.live[3 * i] - eye.x) ** 2 + (loc.live[3 * i + 1] - eye.y) ** 2 + (loc.live[3 * i + 2] - eye.z) ** 2
          if (d < closest) closest = d
        }
        passing = Math.min(passing, closest)
        if (near && (loc.info.plot || this.pieceInView(loc, piece, part))) { loc.sight |= 1 << piece; nearest = Math.min(nearest, closest) }
      }
      loc.inView = loc.sight > 0
      loc.order = Math.hypot(loc.centre.x - eye.x, loc.centre.y - eye.y, loc.centre.z - eye.z)
      loc.density = pixels / Math.max(1, Math.sqrt(loc.inView ? nearest : passing))
      if (!loc.inView || loc.info.plot) continue
      if (loc.density > this.nearFrom / keep) memory += nearRoot + nearLength * loc.info.length
    }
    // The wound hairs one by one, for all locs in view or for none.
    const fine = memory < this.nearBudget, shared = this.grown && !fixed && !few && !this.only ? shareOut(order.filter(l => !l.info.plot), this.nearBudget, l => this.metres(l)) : null
    for (const loc of order) {
      const now = loc.wish, from = (level: number, held: boolean) => loc.density > (held ? level / keep : level)
      // A square of scalp has one drawing, with every hair and every point.
      const wish: Level = loc.info.plot ? 'far' : this.only ? !this.only.ids.has(loc.id) ? 'far' : exactly(loc) ? 'full' : this.only.level
        : fixed ?? few ?? (shared ? shared.get(loc) ?? 'far'
          : from(fullFrom, now === 'full') ? 'full' : from(midFrom, now === 'full' || now === 'mid') ? 'mid' : fine && from(this.nearFrom, now !== 'far') ? 'near' : 'far')
      if (wish !== now) { loc.wish = wish; this.jobsKey = '' }
      this.pick(loc)
      if (loc.inView && loc.shown) loc.shown.seen = this.clock
    }
    this.refresh()
    order.sort((a, b) => b.order - a.order)
    this.order = order
    const guidesOnly = this.layer === 'guides'
    if (this.guides) this.guides.visible = guidesOnly
    order.forEach((loc, rank) => {
      const fates = this.fates.get(loc.info.of ?? loc.id), cut = this.cuts.get(loc.id), shown = this.sketch && loc.shown === loc.detail && loc.base?.key === loc.detail?.key ? loc.base : loc.shown
      for (const d of [loc.base, loc.detail]) {
        if (!d) continue
        const on = d === shown && !guidesOnly && (!this.only || (this.only.ids.has(loc.id) && (d.level === 'full' || d.level === 'core')))
        if (on) this.trim(loc, d)
        d.core.visible = on && this.layer !== 'roots' && !d.section.plot
        for (const f of d.faces) f.visible = d.core.visible && loc.inView
        if (d.tufts) { d.tufts.visible = d.core.visible && loc.inView && frameUniforms.uFelted.value; d.tufts.renderOrder = 10.5 + rank }
        if (!on || !loc.inView) { for (const p of d.parts) p.object.visible = false; continue }
        // Close-ups draw only the eighths of a loc that are in the picture. A drawing that was not cut into eighths is seen as a whole.
        const {share = 1, layers: deep = 1, batches} = d.section.strands, inOrder = !!d.section.body, inEighths = batches > 1 + deep
        for (const p of d.parts) {
          p.object.visible = p.batch === 0 || (this.layer !== 'roots' && (!inEighths || (loc.sight >> Math.floor((p.batch - 1) / deep) & 1) > 0))
          if (!p.object.visible) continue
          // Hair that already fills its pixels cannot be drawn more opaquely.
          const inPicture = loc.density * grain, least = Math.min(1, .085 * inPicture / share), many = d.section.plot || (d.level === 'full' && inPicture >= solidFrom) ? 1 : Math.max(quality, least * .5)
          const step = Math.max(1, Math.min(shares, Math.ceil(many * shares)))
          p.object.userData.gain = shares / step / share
          p.object.renderOrder = 10 + rank
          // The root hairs are the first batch. Hairs on the surface can be in any. At a cut all of them end.
          p.object.material = d.section.plot ? this.plotLook(!!fates) : this.look(p.ribbon, p.packed, inPicture, !!cut || (!!fates && (p.batch === 0 || fates.bare.length > 0)))
          if (d.section.plot) p.object.customDepthMaterial = this.plotLook(!!fates, true)
          // From near the pieces of a hair bend, in steps of about 7 pixels. Without a graphics card in two steps at most, and only once the picture stands still.
          const steps = p.piece && (this.strong || frameUniforms.uMean.value) ? Math.max(1, Math.min(this.strong ? ribbons.length : 2, Math.round(p.piece * inPicture / 7))) : 1
          if (steps !== p.steps) { p.steps = steps; p.geometry.setAttribute('corner', ribbons[steps - 1].corner); p.geometry.setIndex(ribbons[steps - 1].index) }
          const c = p.cuts
          // Hairs that are stored from the inside to the outside: the outer ones stay.
          const outer = inOrder && p.batch > 0
          if (p.ribbon && outer && deep > 1) {
            const kept = Math.max(1, Math.round(step / shares * deep))
            p.object.visible = (p.batch - 1) % deep >= deep - kept
            p.object.userData.gain = deep / kept / share;
            (p.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.max(0, c[2 * shares] - c[0] - 1)
          } else if (p.ribbon) (p.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.max(0, c[2 * step] - c[0] - 1)
          else if (outer) p.geometry.setDrawRange(c[2 * (shares - step) + 1], c[2 * shares + 1] - c[2 * (shares - step) + 1])
          else p.geometry.setDrawRange(c[1], c[2 * step + 1] - c[1])
        }
      }
    })
    this.makeRoom()
  }

  // What `update` shows, from the back to the front and a few objects at a time: about as
  // many lines as `most` says just then. Drawn one after the other they give the same picture.
  *pieces(most: () => number) {
    const all: [THREE.Object3D, number][] = []
    for (const loc of this.order) {
      const d = loc.shown
      if (!d || !loc.inView) continue
      for (const p of d.parts) all.push([p.object, p.ribbon ? 2 * p.steps * (p.geometry as THREE.InstancedBufferGeometry).instanceCount : p.geometry.drawRange.count])
      if (d.tufts) all.push([d.tufts, 2e4])
      for (const f of d.faces) if (f.layers.isEnabled(layers.hair)) all.push([f, 1e3])
    }
    const list = all.filter(([object]) => object.visible)
    for (let i = 0; i < list.length;) {
      const some = [list[i][0]]
      for (let room = most() - list[i++][1]; i < list.length && list[i][1] <= room; i++) { room -= list[i][1]; some.push(list[i][0]) }
      yield some
    }
  }
  // Hides all other hair for a moment, and says what was hidden.
  hideBut(some: THREE.Object3D[]) {
    const stay = new Set(some), hidden: THREE.Object3D[] = []
    for (const object of this.group.children) if (object.visible && object.layers.isEnabled(layers.hair) && !stay.has(object)) { object.visible = false; hidden.push(object) }
    return hidden
  }

  private pieceInView(loc: Loc, piece: number, part?: Cut) {
    if (part && !(part[1] > part[0])) return false
    const n = loc.live.length / 3 - 1, a = Math.floor(piece / pieces * n), b = Math.ceil((piece + 1) / pieces * n)
    // Beyond a cut there is nothing, but a loose hair of the next piece can reach back by a centimetre.
    if (part) { const back = 10 * n / loc.info.length; if (a > part[1] + back || b < part[0] - back) return false }
    let x = 0, y = 0, z = 0, reach = 0
    for (const i of [a, b]) { x += loc.live[3 * i] / 2; y += loc.live[3 * i + 1] / 2; z += loc.live[3 * i + 2] / 2 }
    for (let i = a; i <= b; i++) reach = Math.max(reach, Math.hypot(loc.live[3 * i] - x, loc.live[3 * i + 1] - y, loc.live[3 * i + 2] - z))
    return frustum.intersectsSphere(sphere.set(point.set(x, y, z), reach + loc.info.radius * 2 + 12))
  }

  // Short pieces of line that the locs in view are made of, and how large the closest
  // of these locs is on screen, in pixels per mm.
  get segments() { return this.locs.reduce((sum, l) => sum + (l.inView && l.shown ? l.shown.section.stats.drawn * seen(l) : 0), 0) }
  get densest() { return this.locs.reduce((most, l) => l.inView ? Math.max(most, l.density) : most, 0) }
  // The locs in view from the back to the front: those that are drawn with less
  // than every generated point, with the memory that every point would take,
  // and those that are complete.
  lighter() {
    if (this.layer === 'guides') return []
    return this.locs.filter(l => l.inView && !exactly(l)).sort((a, b) => b.order - a.order)
      .map(l => ({id: l.id, bytes: this.grown ? grownBytes.full * this.metres(l) : fullPoint * (l.base?.section.stats.generated ?? 0), core: fullRing * Math.min(4096, l.info.length / .22)}))
  }
  exact() { return this.locs.filter(l => l.inView && exactly(l)).map(l => l.id) }
  // How many metres of hair a grown loc has. As long as they have not been made, this
  // is reckoned from the other locs: otherwise the whole head is made at one level of
  // detail first, and then again at the one that fits.
  private perLength = .6
  private metres(loc: Loc) { return this.made(loc) || this.perLength * loc.info.length }
  private made({base, key}: Loc) { return base?.key === key ? base.section.stats.metres ?? 0 : 0 }
  private reckon() {
    let metres = 0, length = 0
    for (const loc of this.locs) { const made = this.made(loc); if (made) { metres += made; length += loc.info.length } }
    if (length) this.perLength = metres / length
  }
  // The memory that all locs would take with every generated point. As long as
  // the hairs of a loc have not been made, its length has to do.
  get fullBytes() { return this.locs.reduce((sum, l) => sum + (this.grown ? grownBytes.full * this.metres(l) : fullPoint * (l.base?.section.stats.generated ?? 0) || fullLength * l.info.length), 0) }
  // Those of `only` that are still being made.
  get waiting() {
    const {only} = this
    return only ? this.locs.filter(l => only.ids.has(l.id) && !l.failed.has(only.level) && !exactly(l) && !(l.detail?.key === l.key && l.detail.level === only.level)).length : 0
  }
  // Forget the full detail of the locs that were just drawn for a picture.
  letGo() {
    for (const loc of this.locs) if (this.only?.ids.has(loc.id) && loc.detail?.level === this.only.level) {
      const d = loc.detail
      loc.wish = 'far'; this.pick(loc); loc.detail = loc.kept; loc.kept = null; this.drop(d)
      if (loc.shown === d) loc.shown = null
    }
  }

  // Close-ups are large. Those that were not seen for the longest time go first.
  private makeRoom() {
    let total = 0
    for (const loc of this.locs) total += loc.detail?.bytes ?? 0
    if (total <= detailBudget) return
    const old = this.locs.filter(l => l.detail && l.shown !== l.detail).sort((a, b) => a.detail!.seen - b.detail!.seen)
    for (const loc of old) {
      if (total <= detailBudget) return
      total -= loc.detail!.bytes
      this.drop(loc.detail); loc.detail = null
    }
  }

  // A loc that only lies differently keeps its hairs: they follow it to the new
  // place, and the new ones replace them when they are finished.
  private follows({shown}: Loc, {joints, radius, length, plot}: Row) {
    return !plot && !!shown && shown.level !== 'draft' && shown.rest.length === 3 * joints && shown.radius === radius && Math.abs(shown.length - length) < 1e-6
  }
  // Would one see hair that is not ready? That is so when a loc has none of its own yet, and, where all of the hair
  // is made anew (`all`), when more than one loc still shows the hairs of before.
  unready(all: boolean) {
    let old = 0
    for (const l of this.locs) if (l.shown?.key !== l.key && !l.failed.size) { if (!this.follows(l, l.info)) return true; old++ }
    return all && old > 1
  }
  // Which drawings are missing, most useful first. Returns null when the last
  // answer still holds.
  wanted(): Wanted[] | null {
    const jobs: Wanted[] = []
    for (const loc of this.locs) {
      const {id, key, base, detail, wish, inView, density, order, failed} = loc
      const place = order - 60 * Math.min(density, 20), stock: Level = wish === 'near' && inView ? 'near' : 'far', close = closeUp(wish)
      const has = base?.key === key ? plain[base.level]! : 0
      const add = (level: Level, rank: number) => { if (!failed.has(level)) jobs.push({id, key, level, stock, order: rank * 1e5 + place}) }
      if (loc.info.plot) { if (!has) add('far', 0); continue }
      if (!has && detail?.key !== key && !this.unseen && !this.follows(loc, loc.info)) add('draft', inView ? 0 : 1)
      if (this.hold) continue
      if (close && inView && !(detail?.key === key && detail.level === wish)) add(wish, 2)
      if (has < plain[stock]!) add(stock, inView ? (close ? 5 : has === plain.far ? 3.5 : 3) : 4)
    }
    const name = this.build + ':' + jobs.map(j => j.key + j.level).join()
    if (name === this.jobsKey) return null
    this.jobsKey = name
    return jobs
  }
  get waits() { return this.hold }
  // The picture that was just finished had a shape for every loc.
  release() { if (!this.hold) return false; this.hold = false; this.jobsKey = ''; return true }
  // Everything that is in view is there at the level that fits.
  get complete() {
    return this.locs.length > 0 && this.locs.every(l => l.failed.size > 0
      || l.base?.key === l.key && plain[l.base.level]! >= (l.inView && l.wish === 'near' ? 3 : 2) && (!l.inView || !closeUp(l.wish) || (l.detail?.key === l.key && l.detail.level === l.wish)))
  }
  // There are locs, but nothing of them can be shown yet.
  get blank() { return this.locs.length > 0 && this.locs.every(l => !l.shown) }
  get progress() {
    if (!this.locs.length) return {first: 0, done: 0}
    let first = 0, done = 0, all = 0
    for (const l of this.locs) {
      if (l.shown?.key === l.key || this.follows(l, l.info)) first++
      all++
      if (l.base?.key === l.key && l.base.level !== 'draft') done++
      // A close-up takes longest, and it has a drawing of its own.
      if (l.inView && closeUp(l.wish)) { all++; if (l.detail?.key === l.key && l.detail.level === l.wish) done++ }
    }
    return {first: first / this.locs.length, done: done / all}
  }
  // The locs that stand in the skin. A part that was cut off does not.
  private get rooted() { return this.locs.filter(l => !l.info.of) }
  // Where the root hairs of each loc come out of the skin, and a name for that list.
  openings() {
    const list = this.rooted.flatMap(l => { const d = l.shown?.section.openings ? l.shown : l.base; return d?.section.openings ? [{id: l.id, key: d.key, openings: d.section.openings}] : [] })
    return {list, key: list.map(l => l.key).join()}
  }
  shades() { return this.rooted.flatMap(l => { const d = l.shown?.section.shade ? l.shown : l.base; return d?.section.shade ? [d.section.shade] : [] }) }

  stats() {
    let bytes = 0, segments = 0, hairs = 0, shown = 0
    const levels: Record<string, number> = {}
    for (const l of this.locs) {
      for (const d of [l.base, l.detail, l.kept]) if (d) bytes += d.bytes
      if (l.shown) { levels[l.shown.level] = (levels[l.shown.level] ?? 0) + 1; hairs += l.shown.section.stats.hairs; shown += l.shown.section.stats.shown ?? l.shown.section.stats.hairs; if (l.inView) segments += l.shown.section.stats.drawn }
    }
    return {locs: this.locs.length, bytes: bytes + this.table.span * this.locs.length * 64, segments, hairs, shown, levels}
  }
  find(id: string) { return this.byId.get(id) }

  // ---- The guide layer -----------------------------------------------------------

  private makeGuides() {
    if (this.guides) { this.group.remove(this.guides); this.guides.geometry.dispose() }
    const g = new THREE.InstancedBufferGeometry(), rings = 96, sides = 8, ring: number[] = [], index: number[] = []
    for (let k = 0; k <= rings; k++) for (let i = 0; i <= sides; i++) {
      ring.push(k / rings, i / sides * 2 * Math.PI)
      if (k && i) { const v = ring.length / 2 - 1, w = sides + 1; index.push(v - w - 1, v - w, v, v - w - 1, v, v - 1) }
    }
    g.setAttribute('ring', new THREE.Float32BufferAttribute(ring, 2)); g.setIndex(index)
    g.setAttribute('loc', new THREE.InstancedBufferAttribute(new Float32Array(this.locs.flatMap(l => [l.row, l.info.joints - 1, Math.min(1.5, l.info.radius * .32), this.span(l)[1]])), 4))
    g.instanceCount = this.locs.length
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
    const mesh = this.guides = new THREE.Mesh(g, this.guideLook)
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = this.layer === 'guides'
    mesh.material.side = THREE.DoubleSide
    this.group.add(mesh)
    this.choose(this.chosen, this.neighbour)
  }

  dispose() {
    for (const loc of this.locs.slice()) this.remove(loc)
    this.table.dispose()
  }
}

// The joint at which the hairs of a loc have come together: the first ring of its body that is at least half as wide as the rings behind it.
// Before that the body is only a thin stem between them, see `tube` in lab/hair/drawing.js.
function beginOf(place: Float32Array) {
  const n = ringSize(place), rings = Math.min(40, place.length / 4 / n), half = Math.floor((n - 1) / 2), wide = Array.from({length: rings}, (_, k) => { const a = 4 * n * k, b = a + 4 * half; return Math.hypot(place[a] - place[b], place[a + 1] - place[b + 1], place[a + 2] - place[b + 2]) })
  const k = wide.findIndex((w, i) => w > .5 * Math.max(...wide.slice(i, i + 8)))
  return k > 0 ? place[4 * n * k + 3] : 0
}

const eye = new THREE.Vector3(), point = new THREE.Vector3(), view = new THREE.Matrix4(), inverse = new THREE.Matrix4()
const frustum = new THREE.Frustum(), sphere = new THREE.Sphere()
// A piece of a hair as a ribbon: two corners at its start and two at its end, and where it bends in steps, two more after each step.
const ribbons = [1, 2, 3, 4].map(steps => ({
  corner: new THREE.BufferAttribute(Float32Array.from({length: 4 * (steps + 1)}, (_, i) => i % 2 ? Math.floor(i / 4) / steps : i % 4 - 1), 2),
  index: new THREE.BufferAttribute(Uint16Array.from({length: 6 * steps}, (_, i) => 2 * Math.floor(i / 6) + [0, 1, 2, 2, 1, 3][i % 6]), 1),
}))
// How far two points of a hair lie apart, in the middle of some of them [mm].
function pieceOf(place: Float32Array, from: number, to: number) {
  const some = Array.from({length: 63}, (_, i) => { const a = 4 * Math.floor(from + (i + .5) / 63 * (to - from - 1)); return Math.hypot(place[a + 4] - place[a], place[a + 5] - place[a + 1], place[a + 6] - place[a + 2]) })
  return some.sort((a, b) => a - b)[31]
}
// A loc whose hairs are all where they belong.
const whole: Fates = {roots: new Map(), bare: []}
export {lightUniforms}
