// The 3D view. It owns the canvas, the camera and everything that is drawn,
// and knows nothing about the interface around it.
import * as THREE from 'three'
import type {Label} from './scalp.worker'
import type {Level, Pose, Row, Settings, Strands} from '@/sim/protocol'
import type {Wanted} from '@/sim/client'
import {CameraRig, directions, lens, type Direction, type Insets, type View} from './camera'
import {Beads} from './beads'
import {Extras} from './extras'
import {feltComes, feltReady, loadFelt} from './felt'
import {HairLayer, layers, type Cut, type Layer} from './hair'
import {between, wayHome} from './homing'
import {Hull} from './hull'
import {frameUniforms} from './hair-materials'
import {loadHead, shelterHead} from './head'
import {Pieces} from './piece'
import {Room} from './room'
import {Lights, lightUniforms, type LightName} from './light'
import {layerNow, setHeadSize, setSkin} from './scalp'
import {ScalpShade} from './scalp-shade'
import {clearSide, inFront, sideBySide, Turns} from './turns'
import {Skins} from './skin'
import type {Section} from './section'
import {ScalpWindow} from './window'
import {freeSide} from '../../lab/scalp/window.js'
import {scalpUV} from '../../lab/scalp/shader-chunks.js'
import {Finish, Floor} from './stage'

export type Tool = 'look' | 'turn' | 'move' | 'pull' | 'hair' | 'cut' | 'probe' | 'crossing'
// `skin`: how far away the pointer meets skin that is drawn, Infinity where there is none.
export type Hit = {kind: 'loc'; id: string; index: number; at: number; point: THREE.Vector3; distance: number; skin: number}
  // `cut`: on the cut side of a piece of scalp.
  | {kind: 'head'; point: THREE.Vector3; distance: number; skin: number; cut: boolean}

// What the viewer reports. The interface decides what it means.
export interface Ray { origin: number[]; direction: number[] }
// Where the pointer aims when it is about one single hair: how far beside the
// ray the hair may lie, and how large a pixel of the screen is there, in mm.
export interface Aim { ray: Ray; tolerance: number; pixel: number; skin: number }
// What a drag takes hold of. For a single hair it is the hair that is aimed at.
export interface Grip { kind: Tool | 'loc'; id?: string; index?: number; aim?: Aim }
type Shown = NonNullable<ReturnType<HairLayer['find']>>
export interface Events {
  want(jobs: Wanted[]): void
  // The hairs of a loc of real hairs where it is cut through.
  ends?(key: string, at: number[]): Promise<Float32Array[]>
  tap(hit: Hit | null, event: PointerEvent, aim: Aim): void
  // A drag that changes the simulation. `hold` answers with the start point.
  hold(grip: Grip): Promise<any>
  drag(target: unknown): void
  drop(): void
  // Without a pointer over the picture both are null.
  hover(hit: Hit | null, aim: Aim | null, x: number, y: number): void
  // A picture is being drawn. What lies over it is worked out now, and the
  // answer is called when the picture is on the page.
  frame(): (() => void) | void
  // The last picture is finished, not only asked for.
  shown?(): void
  // The picture is not the one of the present hair, and stays as it is until all of that hair is there. Then it is
  // off again. It is on from the start.
  veil(on: boolean): void
  view(): void
  trouble(message: string): void
  // A part of the picture can't be had, and the rest goes on without it.
  missing(what: string): void
  // So many locs are cut off in the picture, because they would hang in front of the root that one looks at.
  parted?(locs: number): void
}

const software = /swiftshader|llvmpipe|softpipe|software|basic render/i
// Graphics cards that draw ten million lines for one picture with ease.
const quick = /Apple M\d|GeForce|RTX|Radeon/i
// Pieces of hair lines in one picture while the view moves. An Apple M5 Pro
// draws 9.8 million in 15 ms on a sharp screen, and this many in about 6.
const lively = 3.5e6

export class Viewer {
  readonly renderer: THREE.WebGLRenderer
  readonly rig = new CameraRig()
  readonly hair: HairLayer
  readonly extras = new Extras()
  readonly beads = new Beads()
  readonly floor = new Floor()
  readonly slow: boolean
  tool: Tool = 'look'
  layer: Layer = 'hair'
  // How much detail to draw: chosen by distance, or always every point.
  fixedLevel: Level | null = null
  // Show the head without waiting for hair.
  bare = false
  probe = ''
  // The loc that a drag pulls, because it was clicked before.
  chosen = ''
  private neighbour = ''
  private painted = true

  private readonly scene = new THREE.Scene()
  // Head and hair move together inside this frame.
  private readonly model = new THREE.Group()
  private readonly shape = new THREE.Group()
  private readonly lights: Lights
  private readonly finish = new Finish()
  private readonly skins = new Skins()
  private readonly patch = new Pieces(this.skins)
  private readonly window = new ScalpWindow(this.skins)
  private readonly shade = new ScalpShade()
  private head: THREE.Mesh | null = null
  private headHull: Hull | null = null
  private frameTarget: THREE.WebGLRenderTarget
  private sumTarget: THREE.WebGLRenderTarget
  private readonly makeTarget: (samples: number, depth: boolean, type: THREE.TextureDataType) => THREE.WebGLRenderTarget
  private readonly canvas: HTMLCanvasElement
  private readonly events: Events
  private strands: Strands | null = null
  private settings: Settings = {}
  private raf = 0
  private last = 0
  private ratio = 1
  // Pixels of the picture for one of the screen, along each side: less than 1
  // for quick pictures of a motion, 2 for a still one of many lines, see `prepare`.
  private scale = 1
  private finer = 1
  private quality = 1
  private gathered = 0
  private frames = 1
  private touched = 0
  private slowest = 16
  // The shade of the hair on the skin, and the openings of the hairs in it.
  private readonly shading = new Turns(() => { this.shade.set(this.layer === 'guides' ? [] : this.hair.shades()); return !this.shade.settled })
  private readonly opening = new Turns(() => this.open())
  private opened = ''
  private size = {width: 1, height: 1}
  private disposed = false
  private lost = false
  // Hair that is only there in part is not shown. From the moment that locs need other hairs until all of those are
  // there, nothing is drawn: the last picture stays. `veiled` lasts until the picture of the new hair is on the page.
  private covered = false
  veiled = true
  private whole = 0
  private readonly gone = new AbortController()
  private sheltered = false
  // Pictures that the graphics card is still working on, and whether hair has
  // arrived since the last one. Drawing rests until `restUntil`.
  private drawing = 0
  private news = false
  private restUntil = 0
  // Where pictures take long, the page would stand still until each of them is
  // finished. There they are drawn beside the page, one at a time, see `beside`.
  private patient: boolean
  private aside = false
  private again = false
  // Counts what has changed in the scene. A picture in pieces is dropped when that happens.
  private changes = 0
  private dropped = 0
  // The browser fetches a new picture from the canvas with the next frame, and waits for all
  // work that the graphics have been given by then. So another picture begins one frame later.
  private fresh = false
  // How much hair a piece of a picture holds, in lines between two points.
  private bite = 3e5
  // Whether the shadows were there for the last picture.
  private lit = true
  private shadowed = false
  private restTimer = 0
  private readonly gl: WebGL2RenderingContext
  private readonly settledWaiters: (() => void)[] = []
  private readonly watch: ResizeObserver

  constructor(canvas: HTMLCanvasElement, events: Events) {
    this.canvas = canvas; this.events = events
    this.renderer = new THREE.WebGLRenderer({canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false})
    const gl = this.gl = this.renderer.getContext() as WebGL2RenderingContext, info = gl.getExtension('WEBGL_debug_renderer_info')
    const card = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '', small = matchMedia('(pointer: coarse)').matches
    this.slow = this.patient = software.test(card)
    if (this.slow) this.bearable = 2e6
    this.renderer.setPixelRatio(1)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.info.autoReset = false
    this.renderer.autoClear = false
    const float = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    const target = this.makeTarget = (samples: number, depth: boolean, type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(4, 4, {
      samples, type: float ? type : THREE.UnsignedByteType, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    })
    // Software renderers leave bright edges between their tiles when they
    // smooth dense lines. There, only the averaging of pictures smooths.
    this.frameTarget = target(this.slow ? 0 : 4, true, THREE.HalfFloatType)
    this.sumTarget = target(0, false, gl.getExtension('EXT_float_blend') && float ? THREE.FloatType : THREE.HalfFloatType)
    this.lights = new Lights(this.slow ? 1024 : 2048)
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    this.hair = new HairLayer(this.slow ? 1 : anisotropy)
    this.hair.strong = !this.slow
    if (quick.test(card) && !small) this.hair.nearFrom = 1.6
    if (!this.slow) this.hair.nearBudget = small ? 150e6 : 400e6
    this.hair.onshade = () => this.reshade()
    this.shade.onchange = () => { this.shading.done(this.hair.complete); this.redraw() }
    this.model.add(this.shape, this.hair.group, this.beads.group, this.extras.group)
    this.model.add(this.patch.group, this.window.group)
    this.window.onhairs = gone => { this.hair.setCutOut(gone); this.sheltered = false }
    // The hairs of a picture bring the same shade and the same openings once more.
    this.hair.onends = (key, at) => { this.paintFelt(); return (this.events.ends?.(key, at) ?? Promise.resolve([])).catch(() => []).finally(() => setTimeout(() => this.redraw())) }
    this.hair.onopenings = () => { if (!this.taking) this.opening.ask(this.hair.complete) }
    this.skins.onchange = () => { if (this.skins.opened) this.opening.done(this.hair.complete); this.hair.shadowChanged = true; if (this.peeks) this.lookUnder(); this.redraw() }
    this.scene.add(this.model, this.lights.group, this.floor.group)
    this.rig.camera.layers.enableAll()
    this.rig.skin = this.skinBetween
    this.rig.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.watch = new ResizeObserver(() => this.resize())
    this.watch.observe(canvas.parentElement ?? canvas)
    this.resize()
    this.listen()
    // The browser can give it back later. By then the shapes are gone from the memory of the page, so the page has to be opened anew.
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.events.trouble('The graphics card of this device stopped, so nothing can be drawn any more.') })
    this.skins.onmissing = () => this.events.missing(this.settings.patch ? 'The piece of scalp could not be made' : 'The fine pattern and the layers of the skin could not be made')
  }

  // Several views can ask for it while it is on its way.
  private heading: Promise<void> | null = null
  loadHead() { return this.heading ??= this.fetchHead().catch(error => { this.heading = null; throw error }) }
  private async fetchHead() {
    const head = await loadHead(this.skins, this.slow ? 2 : 8)
    if (!this.disposed) await this.warm(head)
    if (this.disposed) return
    this.head = this.window.head = head
    this.headHull = new Hull(0, 8, 30, 105).add(head.geometry)
    this.shape.add(head)
    this.floor.under(head)
    this.arrange()
    this.sheltered = false
    this.hair.shadowChanged = true
    this.invalidate()
  }
  // Has the graphics make the programs for something before it joins the scene. At its first
  // picture the page would stand still for that.
  private async warm(what: THREE.Object3D) {
    const {renderer, scene, rig: {camera}} = this
    renderer.setRenderTarget(this.frameTarget)
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(what, camera, scene)
    else { renderer.compile(what, camera, scene); await this.finished() }
    // Asked about its inputs later, a program would answer only when all drawing before it is done.
    if (!this.disposed) for (const program of renderer.info.programs ?? []) program.getUniforms()
  }
  get headLoaded() { return !!this.head }

  // ---- Showing the simulation -----------------------------------------------------

  setStrands(message: Strands) {
    this.homing = null
    // While a slider moves, the hairs on screen follow it as well as they can. The true ones are made when it has stopped.
    if (message.preview && !message.rows.some(r => r.plot)) { this.lookAt(message); return false }
    const first = !this.strands, other = this.strands?.workspace !== message.workspace || this.strands?.settings.patch !== message.settings.patch
    this.strands = message
    this.settings = message.settings
    // Locs that are not made of their own hairs have a painted surface.
    if (!message.settings['hair.on'] && !message.rows.some(r => r.plot)) this.paintFelt()
    this.hair.setStrands(message)
    this.beads.set(message.rows); this.beads.place(this.hair.locs)
    this.sheltered = false
    this.arrange()
    this.place(message.pose)
    // At a root one goes on looking at it, and other locs may hang in front of it now.
    if (this.root) this.part(this.root.id, this.rig.destination.to)
    this.extras.set(message.pose, message.rows)
    this.showScalp(message.pose)
    // Single hairs need a shadow picture that fits closely around them.
    if (first || other || this.plot) this.frameLights()
    // Two locs of the head on screen are drawn already, but the piece of scalp under them still has to be cut.
    if (this.covered || !first && !message.preview && (!this.grounded || this.layer !== 'guides' && this.hair.unready(message.anew))) this.cover()
    this.invalidate()
    return first || other
  }
  private lookAt(message: Strands) {
    if (this.covered || !this.hair.lead(message)) return
    this.beads.place(this.hair.locs)
    // The head can become wider or deeper on the way.
    this.settings = message.settings
    this.arrange()
    this.sheltered = false
    this.touch()
  }
  // What lies out of focus on the page is an old picture. Nobody turns it or touches anything in it.
  private get idle() { return this.covered || this.haze.on }
  private cover() {
    this.covered = this.hair.unseen = true; this.whole = 0
    this.hair.release()
    this.veil(true)
  }
  private veil(on: boolean) { if (on !== this.veiled) { this.veiled = on; this.events.veil(on) } }
  // Is all of the new hair there? The camera is at once where it goes to, so that the hair is made for that view.
  private uncover(now: number) {
    const {rig} = this
    rig.tick(now, .1); rig.apply()
    this.hair.update(rig.camera, this.size.height * this.ratio, this.model.matrixWorld, 1, this.fixedLevel)
    this.ask()
    if (this.filling) { this.whole = 0; return false }
    // Hair never stands in the air: it waits for the head, or for the piece of scalp under it.
    if (!this.grounded) return false
    // The skin gets its shade and its openings a moment after the last hair.
    const left = (this.whole ||= now) + 1500 - now
    if (!this.dressed && left > 0) { clearTimeout(this.restTimer); this.restTimer = window.setTimeout(() => this.next(), left); return false }
    this.covered = this.hair.unseen = false
    this.touched = 0; this.waits = this.whole
    return true
  }
  private get grounded() { return this.settings.patch ? !this.patch.waits || this.skins.missing : this.headLoaded }
  // The square of scalp on show, when there is one instead of locs.
  private get plot() { return this.strands?.rows.find(r => r.plot) ?? null }
  setPose(pose: Pose) {
    const {model} = this, lines = this.strands && pose.build === this.strands.build ? pose.lines : null
    const from = pose.home && lines && !this.covered && !this.rig.reducedMotion ? {lines: this.hair.pose, place: model.position.clone(), turn: model.quaternion.clone()} : null
    if (lines) this.lay(lines)
    this.place(pose)
    this.homing = from && lines ? {from: from.lines, to: lines, place: [from.place, model.position.clone()], turn: [from.turn, model.quaternion.clone()], began: performance.now()} : null
    this.extras.set(pose, this.strands?.rows ?? [])
    this.showScalp(pose)
    this.touch()
  }
  private lay(lines: Float32Array) { this.hair.setPose(lines); this.beads.place(this.hair.locs); this.sheltered = false; this.posed = performance.now() }
  // Hair and head on their way home, after physics was switched off.
  private homing: {from: Float32Array; to: Float32Array; place: THREE.Vector3[]; turn: THREE.Quaternion[]; began: number} | null = null
  private goHome() {
    if (!this.homing) return
    const {homing: {from, to, place, turn, began}, model} = this, t = Math.min(1, (performance.now() - began) / wayHome), share = t * t * (3 - 2 * t)
    this.lay(t < 1 ? between(from, to, share, middle.toArray()) : to)
    model.position.lerpVectors(place[0], place[1], share); model.quaternion.slerpQuaternions(turn[0], turn[1], share); model.updateMatrixWorld(true)
    if (t === 1) this.homing = null
    this.touched = performance.now(); this.gathered = 0
  }
  // The skin, and the hairs that are no longer where they grew.
  private showScalp(pose: Pose) {
    setSkin(pose.skin)
    this.hair.setReleased(pose.hairs)
    this.hair.setLost(pose.lost)
    this.hair.setBare(pose.bare)
    this.skins.setLost(pose.lost)
  }
  private place(pose: Pose) {
    this.model.position.fromArray(pose.position); this.model.quaternion.fromArray(pose.quaternion)
    // The head turns around its own middle.
    this.model.position.add(middle).sub(offset.copy(middle).applyQuaternion(this.model.quaternion))
    this.model.updateMatrixWorld(true)
    this.hair.shadowChanged = true
  }
  add(key: string, level: Level, section: Section) {
    const before = this.hair.progress.first
    if (!this.hair.add(key, level, section) || this.taking) return
    // The first complete head and the finished one are shown at once.
    if (this.covered || this.hair.complete || (before < 1 && this.hair.progress.first === 1)) this.invalidate()
    else this.arrived()
  }
  private arrange() {
    const crop = !!this.settings.patch, wide = Number(this.settings.width ?? 1), deep = Number(this.settings.depth ?? 1)
    // Without its locs nobody knows yet how large the head will be in the picture.
    if (this.head) this.head.visible = !crop && !!this.strands
    this.patch.group.visible = crop
    this.shape.scale.set(wide, deep, 1); this.shape.position.y = 8 * (1 - deep)
    setHeadSize(wide, deep)
    this.skins.set(this.settings, wide, deep)
    if (crop && this.strands) this.ground()
    this.window.show(crop ? null : this.window.open, this.settings, this.holes)
    this.shape.updateMatrixWorld(true)
  }
  // Settings that change the skin but no hair. While a slider moves, only the
  // colors follow.
  dress(settings: Settings, passing = false) {
    if (passing) this.skins.set(settings, Number(settings.width ?? 1), Number(settings.depth ?? 1))
    else { this.settings = settings; this.arrange() }
    this.invalidate()
  }
  // The pieces of scalp under the locs, with the openings that are known by now. A part that was cut off has none.
  private ground() {
    const {list} = this.hair.openings()
    this.patch.show(this.strands!.rows.filter(row => !row.of).map(({id, box}) => ({id, box, openings: list.find(l => l.id === id)?.openings ?? null})), this.settings, !!this.plot)
  }
  private open() {
    const {list, key} = this.hair.openings()
    if (key === this.opened) return false
    this.opened = key
    this.skins.setOpenings(list)
    if (this.settings.patch) this.ground()
    else if (this.window.open) this.window.show(this.window.open, this.settings, this.holes)
    return true
  }
  private readonly holes = () => {
    const {list} = this.hair.openings()
    return list.flatMap(({id, openings}) => { const loc = this.hair.find(id); return loc ? [{id, box: loc.info.box, openings}] : [] })
  }
  // Takes the skin out at one place of the whole head, so that its layers and the roots can
  // be seen. `u` and `v` are the middle of the cut face, as `placeUnder` gives them. Null closes it.
  openSkin(place: {u: number; v: number; sideMm?: number; toward?: number[]; id?: string} | null) {
    const to = place && !this.settings.patch ? {sideMm: 20, toward: this.viewerSide(), ...place} : null
    this.peeks = false
    this.window.show(to, this.settings, this.holes)
    this.hair.shadowChanged = true
    this.invalidate()
  }
  get openedSkin() { return this.window.open }
  // Flies to where one sees the layers best: into the window of the head as soon as it is there, from half way between above
  // and the side that it opens to, or at the cut face of the scalp that two locs or a square stand on.
  lookUnder(now = false) {
    const {open} = this.window, side = this.window.waits || this.settings.patch && this.patch.waits ? null : this.cutSide
    // The shape of the cut is still on its way.
    this.peeks = !side
    if (!side) return
    // Beside the names a phone has room for a part of the cut side only. It shows the part that they belong to, as large on a wide piece as on a narrow one.
    const {rig, model} = this, narrow = !open && rig.width - rig.insets.left - rig.insets.right < 300
    const points = open ? this.window.corners().flatMap(p => model.localToWorld(b.fromArray(p)).toArray()) : narrow ? this.besideNames(side) : cornersOf(new THREE.Box3().setFromObject(this.patch.group))
    a.copy(side.up).multiplyScalar(open ? 1 : .3).add(side.out).normalize().applyQuaternion(this.model.quaternion)
    // The names come with the first picture from there, and that has to show what they name.
    if (open) this.makeWay()
    this.fly(this.rig.frame(new Float32Array(points), Math.atan2(a.x, -a.y), Math.asin(Math.max(-1, Math.min(1, a.z))), narrow ? 1.1 : 1.25), now)
  }
  // The names point at places near one edge of the cut side. From there 11 mm inwards, from the hair over the skin down into the bone.
  private besideNames({at, out, up}: {at: THREE.Vector3; out: THREE.Vector3; up: THREE.Vector3}) {
    const {model} = this, edge = model.localToWorld(at.clone()), higher = up.clone().applyQuaternion(model.quaternion), aside = higher.clone().cross(out.clone().applyQuaternion(model.quaternion)).normalize()
    if (edge.clone().sub(new THREE.Box3().setFromObject(this.patch.group).getCenter(b)).dot(aside) < 0) aside.negate()
    const deep = this.layerNames.at(-1)!.depthMm + 3
    return [1.5, -11].flatMap(x => [4, -deep].flatMap(y => edge.clone().addScaledVector(aside, x).addScaledVector(higher, y).toArray()))
  }
  private peeks = false
  // The layers of a cut piece have their names beside them. Without them a click on that side asks for them.
  named = false
  // The names of the layers in the window, with a point in the frame of the head for each, and where to look at it from.
  get skinLabels() { return this.window.labels }
  get skinView() { return this.window.view }
  // The same wherever the scalp is cut. Of the two pieces under two locs the one further to the right has the names.
  get layerNames(): Label[] {
    if (this.window.open) return this.window.labels
    const {labels} = this.patch, [first = none, second] = labels
    return second?.length && (!first.length || this.locate(second[0].point).x > this.locate(first[0].point).x) ? second : first
  }
  // Where each of them is on screen. A pull takes the layers along.
  layerSpots(list = this.layerNames) { return list.map(label => this.locate(layerNow(label, list))) }
  // The cut face: a point at its upper edge, the way out of it, and the way out of the skin there.
  private get cutSide() {
    const {view} = this.window, at = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3()
    if (view) return {at: at.fromArray(view.point), out: out.fromArray(view.toward), up: up.fromArray(view.normal)}
    const list = this.layerNames
    if (list.length < 2) return null
    // A piece of scalp has the names on its front side: that is where v, the angle from the front to the back of the head, gets smaller.
    up.fromArray(list[0].point).sub(at.fromArray(list.at(-1)!.point)).normalize()
    at.fromArray(list[0].point)
    for (const k of ['x', 'y', 'z'] as const) { b.copy(at)[k] -= .5; out[k] = this.onScalp(b)[1]; b[k] += 1; out[k] -= this.onScalp(b)[1] }
    out.addScaledVector(up, -out.dot(up)).normalize()
    return {at, out, up}
  }
  // Is it turned to the eye?
  facesCut() { const side = this.cutSide; return !!side && this.model.worldToLocal(a.copy(this.rig.camera.position)).sub(side.at).dot(side.out) > 0 }
  // The loc whose root lies nearest to the middle of the picture, of those on the side that one sees.
  nearest() {
    const {rig} = this, eye = this.toModel(rig.camera.position), x = rig.width / 2 + rig.offset.x, y = rig.height / 2 + rig.offset.y
    let least = Infinity, found = ''
    for (const {id, live, info} of this.hair.locs) {
      const spot = this.locate(live), facing = a.copy(eye).sub(b.fromArray(live)).normalize().dot(b.fromArray(info.normal)), off = Math.hypot(spot.x - x, spot.y - y) / rig.height + .3 * (1 - facing)
      if (!info.plot && spot.inside && facing > .2 && off < least) { least = off; found = id }
    }
    return found
  }
  // The place on the scalp under a loc, and the side that it does not hang to. Without a loc:
  // where the middle of the view meets the head.
  placeUnder(id = ''): {u: number; v: number; toward?: number[]; id?: string} | null {
    const loc = id ? this.hair.find(id) : null
    if (loc) { const [u, v] = loc.info.box, side = freeSide(loc.live, loc.info.normal as unknown as number[]) as number[] | null; return {u, v, id, ...(side ? {toward: side} : {})} }
    const hit = this.head ? this.rig.ray(this.size.width / 2, this.size.height / 2, caster).intersectObject(this.head, false)[0] : null
    if (!hit) return null
    const [u, v] = this.onScalp(this.toModel(hit.point))
    return {u, v}
  }
  // The two angles of a place on the scalp, for a head of any width and depth.
  private onScalp(p: THREE.Vector3) { return scalpUV(p.x / Number(this.settings.width ?? 1), 8 + (p.y - 8) / Number(this.settings.depth ?? 1), p.z) as number[] }
  // The direction to the eye, in the frame of the head.
  private viewerSide() { return this.rig.camera.position.clone().sub(this.model.localToWorld(a.set(0, 8, 53))).applyQuaternion(turnA.copy(this.model.quaternion).invert()).normalize().toArray() }
  private frameLights() {
    const points = this.points(), box = new THREE.Box3().setFromArray(points)
    const centre = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2
    const {plot} = this
    this.lights.frame(centre, radius + (plot ? 3 : 12), plot?.length)
    this.rig.room = radius
  }
  // The scalp's own shading follows once a group of locs has arrived.
  private reshade() { if (!this.taking) this.shading.ask(this.hair.complete) }
  private redraw() { if (this.filling) this.arrived(); else this.invalidate() }
  // Is the skin as it stays? Its shade and its openings come a moment after the last hair.
  private get dressed() { return this.shading.idle && this.opening.idle && this.shade.settled && this.skins.settled }

  // ---- Camera ------------------------------------------------------------------------

  // Points around everything that should be in view, in the room. `short`: of the locs only as much as their root hairs can reach.
  points(what: 'all' | 'roots' | 'short' = 'all', now = true) {
    const out: number[] = [], p = new THREE.Vector3(), rows: Row[] = this.strands?.rows ?? [], at = now ? this.model.matrixWorld : upright
    const put = (x: number, y: number, z: number) => { p.set(x, y, z).applyMatrix4(at); out.push(p.x, p.y, p.z) }
    for (const loc of this.hair.locs) {
      if (loc.info.plot) continue
      const line = now ? loc.live : loc.rest, {settings} = this, reach = 30 + Number(settings['hair.on'] ? .3 : settings.rate ?? .3) * Number(settings.ageDays ?? 0)
      const end = what === 'roots' ? 3 : what === 'short' ? Math.ceil(line.length / 3 * Math.min(1, reach / loc.info.length)) * 3 : line.length
      for (let i = 0; i < end; i += 9) around(loc, i, 5, put, line)
    }
    if (!this.settings.patch && what !== 'roots') for (const q of [[0, -12, -147], [0, -86, -61], [0, 118, -146], [66, 107, -146], [-66, 107, -146], [89, 75, -132], [-89, 75, -132], [0, -108, 0], [0, 110, 40], [0, 8, 160], [84, 0, 0], [-84, 0, 0]]) put(q[0], q[1], q[2])
    // The pieces of scalp down to their lower corners.
    else if (this.settings.patch && what !== 'roots') {
      const wide = Number(this.settings.width ?? 1), long = Number(this.settings.depth ?? 1)
      for (const {root: [x, y, z], box: [u, v, w, h], plot, length} of rows) {
        const outer = Math.hypot(x / wide, (y - 8) / long, z - 53)
        // Single hairs reach highest over the square, and half as high beside it.
        const layers = [[outer, 1], [outer - (this.patch.thickness || 14), 1], ...(plot ? [[outer + length, 1], [outer + length / 2, plot]] : [])]
        for (const [r, wider] of layers) for (const i of [-.5, .5]) for (const j of [-.5, .5]) {
          const a = u + i * w * wider, b = v + j * h * wider
          put(wide * r * Math.sin(a), 8 + long * r * Math.sin(b) * Math.cos(a), 53 + r * Math.cos(b) * Math.cos(a))
        }
      }
    }
    if (!out.length) for (const row of rows) put(...row.root)
    if (!out.length) out.push(-100, -110, -147, 100, 110, 160)
    return new Float32Array(out)
  }
  // When the last pose came.
  private posed = -1e4
  // What the view is about by now. A whole head turns around its own upright axis, everything else around the
  // middle of its box. Hair that swings or is pulled counts where it hangs at rest, so the view stays as it is.
  private survey(now = performance.now() - this.posed > 400) {
    const points = this.points(this.layer === 'roots' ? 'short' : 'all', now), box = new THREE.Box3().setFromArray(points), middle = box.getCenter(new THREE.Vector3()), half = box.getSize(new THREE.Vector3()).multiplyScalar(.5)
    if (!this.settings.patch && (!now || Math.abs(this.model.quaternion.w) > .9999)) middle.x = now ? this.model.position.x : 0
    // From far below one only sees where the neck or the piece of scalp was cut.
    this.rig.lowest = this.settings.patch ? -1.2 : -.4
    this.rig.about({points, middle, half})
    return this.rig
  }
  // How far skin reaches from a point in a direction. Head and scalp are only known roughly, so a little is taken off.
  private readonly skinBetween = (from: THREE.Vector3, way: THREE.Vector3) => {
    const crop = !!this.settings.patch, hull = crop ? this.patch.hull : this.headHull, {head} = this
    if (!hull || !head && !crop) return 0
    inverse.copy((crop ? this.patch.group : head!).matrixWorld).invert()
    start.copy(from).applyMatrix4(inverse)
    return Math.max(0, hull.exit(start, toEye.copy(from).add(way).applyMatrix4(inverse).sub(start)) - hull.rough)
  }
  // The surface in the middle of the picture: hair or skin, or the hair that comes closest to it.
  private readonly front = () => {
    const {rig} = this, x = rig.width / 2 + rig.offset.x, y = rig.height / 2 + rig.offset.y, hit = this.pick(x, y, 0)
    if (hit) return hit.point
    let best = .5 * rig.height, found: THREE.Vector3 | null = null
    for (const {live, info} of this.hair.locs) for (let i = 0; i < live.length && !info.plot; i += 3) {
      const spot = rig.project(a.fromArray(live, i).applyMatrix4(this.model.matrixWorld)), off = Math.hypot(spot.x - x, spot.y - y)
      if (spot.depth > rig.camera.near && off < best) { best = off; found = a.clone() }
    }
    return found
  }
  go(direction: Direction, now = false) {
    const {yaw, pitch} = directions[direction], rig = this.survey()
    if (direction !== 'threeQuarter' || !this.settings.patch) return this.fly(rig.whole(yaw, pitch), now)
    // A piece of scalp is best seen from a little higher, and from the side its hair grows on.
    const out = new THREE.Vector3()
    for (const loc of this.hair.locs) out.add(new THREE.Vector3(...loc.info.normal as [number, number, number]))
    out.applyQuaternion(this.model.quaternion).normalize()
    const flat = Math.hypot(out.x, out.y), side = this.clearest((flat > .5 ? Math.atan2(out.x, -out.y) : 0) + yaw, .34) - yaw
    // Single hairs are looked at from obliquely above, wherever on the head they stand.
    if (this.plot) { const up = Math.atan2(out.z, flat); this.fly(rig.whole(side + yaw, up > 1.05 ? .72 : Math.max(.1, Math.min(1.2, up + .6))), now); return }
    this.fly(rig.whole(side + yaw, .34), now)
  }
  // Two locs are best seen from where they hang beside each other.
  private clearest(usual: number, pitch: number) {
    const [one, two] = this.hair.locs
    return two && this.hair.locs.length === 2 && !this.plot ? sideBySide(one.rest, two.rest, one.info.radius + two.info.radius, usual, pitch) : usual
  }
  // Brings everything back into view, from the side that the camera looks from now. Also a loc that is being pulled.
  fit(now = false) { const {to} = this.rig.destination; this.fly(this.survey(true).whole(to.yaw, to.pitch), now) }
  // Is all that is on show in the picture, from wherever it is looked at?
  sees() { return this.survey().sees() }
  // Does the view still hold what is on show in its middle, without much empty space around it?
  holds() { return !this.survey().strays(.97, 1.15, .004) }
  // Closer to one loc, or to its root.
  focus(id: string, root = false) { const view = this.near(id, root); if (view) { this.fly(view); if (root) this.part(id, view) } }
  near(id: string, root = false): View | null {
    const loc = this.hair.find(id)
    if (!loc) return null
    const points: number[] = [], p = new THREE.Vector3(), {live} = loc, end = root ? Math.min(live.length, 12) : live.length
    for (let i = 0; i < end; i += 3) around(loc, i, root ? 4 : 6, (x, y, z) => { p.set(x, y, z).applyMatrix4(this.model.matrixWorld); points.push(p.x, p.y, p.z) })
    const {yaw, pitch} = this.outside(loc.info.normal, root ? .85 : .45), all = new Float32Array(points), view = this.rig.frame(all, yaw, pitch, root ? 1.2 : 1.12)
    if (!root) return view
    const side = this.overRoot(loc, view)
    return this.rig.frame(all, side.yaw, side.pitch, 1.2)
  }
  // The side from which the root of a loc is seen best. From straight above it other locs often hang over it, and its own hair.
  private overRoot(loc: Shown, {yaw, pitch, distance}: View) {
    const {place, out, over} = this.aroundRoot(loc, distance)
    return clearSide(place, out, over, distance, {yaw, pitch}, [Math.max(this.rig.lowest, -.35), 1.35])
  }
  // The root that one looks at from close by, and how much is drawn of the locs that would hang in front of it all the same. They
  // are there for the simulation, and come back into the picture with the next view.
  private root: {id: string; tall: number; cuts: Map<string, Cut>} | null = null
  private part(id: string, view: Pick<View, 'yaw' | 'pitch' | 'target' | 'distance' | 'lens'>) {
    const loc = this.hair.find(id)
    if (!loc) return this.leaveRoot()
    const {yaw, pitch, target, distance, lens} = view, eye = [target.x + distance * Math.sin(yaw) * Math.cos(pitch), target.y - distance * Math.cos(yaw) * Math.cos(pitch), target.z + distance * Math.sin(pitch)]
    const {place, over, of} = this.aroundRoot(loc, distance), cuts = new Map<string, Cut>()
    for (const i of inFront(place, over, eye, 1.5)) {
      // One that stands there with its own root can't be taken out of the way.
      const {loc: other, along} = of[i], to = along - 1.5 * other.info.radius
      if (other !== loc && to > 2) cuts.set(other.id, [0, Math.min(to, cuts.get(other.id)?.[1] ?? Infinity)])
    }
    this.root = {id, tall: 2 * distance * Math.tan(THREE.MathUtils.degToRad(lens) / 2), cuts}
    this.makeWay(); this.sheltered = false
    this.events.parted?.(cuts.size)
    this.invalidate()
  }
  private leaveRoot() {
    if (!this.root) return
    this.root = null; this.makeWay(); this.sheltered = false
    this.events.parted?.(0)
    this.invalidate()
  }
  // What hangs in front of an open window, or of a root that somebody looks at, is drawn only up to there.
  private makeWay() { this.hair.setCuts(!this.window.open && this.root ? this.root.cuts : this.window.cuts(this.hair.locs)) }
  private aroundRoot(loc: Shown, distance: number) {
    const {model} = this, p = new THREE.Vector3(), root = new THREE.Vector3().fromArray(loc.live), over: number[] = [], of: {loc: Shown; along: number}[] = []
    const out = new THREE.Vector3().fromArray(loc.info.normal), side = a.set(0, 0, 1).cross(out).lengthSq() > .1 ? a.normalize().clone() : new THREE.Vector3(1, 0, 0), up = out.clone().cross(side)
    // A ring around it, as wide as the loc, and its middle, a little above the skin.
    const place = Array.from({length: 7}, (_, k) => {
      p.copy(root).addScaledVector(out, .8)
      if (k) p.addScaledVector(side, 1.1 * loc.info.radius * Math.cos(k * Math.PI / 3)).addScaledVector(up, 1.1 * loc.info.radius * Math.sin(k * Math.PI / 3))
      return p.applyMatrix4(model.matrixWorld).toArray() as number[]
    })
    for (const other of this.hair.locs) {
      const {live} = other
      for (let i = 0, along = 0; i < live.length; i += 3) {
        if (i) along += Math.hypot(live[i] - live[i - 3], live[i + 1] - live[i - 2], live[i + 2] - live[i - 1])
        if (other === loc && along < 14 || p.fromArray(live, i).distanceToSquared(root) > (distance + 10) ** 2) continue
        p.applyMatrix4(model.matrixWorld); over.push(p.x, p.y, p.z, .97 * other.info.radius); of.push({loc: other, along})
      }
    }
    return {place, out: out.applyQuaternion(model.quaternion).toArray() as number[], over, of}
  }
  // Looking at a place on the head from outside of it.
  private outside(normal: ArrayLike<number>, lift: number) {
    const out = new THREE.Vector3(normal[0], normal[1], normal[2]).applyQuaternion(this.model.quaternion), flat = Math.hypot(out.x, out.y)
    return {yaw: flat > .15 ? Math.atan2(out.x, -out.y) : this.rig.yaw, pitch: Math.max(.12, Math.min(1.2, Math.atan2(out.z, flat) * lift))}
  }
  // Closer to a few points of the head's own frame, such as one hair.
  inspect(points: number[][], owner = '', around = .8) {
    if (!points.length) return
    const out: number[] = [], p = new THREE.Vector3()
    for (const q of points) for (const s of [[around, 0, 0], [-around, 0, 0], [0, around, 0], [0, -around, 0], [0, 0, around], [0, 0, -around]]) {
      p.set(q[0] + s[0], q[1] + s[1], q[2] + s[2]).applyMatrix4(this.model.matrixWorld); out.push(p.x, p.y, p.z)
    }
    const loc = this.hair.find(owner), {yaw, pitch} = loc ? this.outside(loc.info.normal, .85) : this.rig
    this.fly(this.rig.frame(new Float32Array(out), yaw, pitch, 1.25))
  }
  fly(view: Partial<View>, now = false) {
    this.leaveRoot()
    const time = performance.now()
    now ||= this.covered
    this.rig.fly(view, time, now ? 1 : 420)
    if (now) this.rig.tick(time + 2, .1)
    this.touch(); this.events.view()
  }
  setInsets(insets: Insets, now = false) {
    // When the window changes, this is called before the canvas has noticed.
    const {width, height} = this.canvas.parentElement!.getBoundingClientRect()
    if (Math.round(width) !== this.size.width || Math.round(height) !== this.size.height) this.resize()
    this.rig.setInsets(insets, now); this.invalidate()
  }
  // The same direction, fitted to the free area again.
  reframe() { const {to} = this.rig.destination; if (this.hair.locs.length || this.headLoaded) this.fly(this.survey().whole(to.yaw, to.pitch), this.idle) }
  // The picture of curled hairs is painted when something needs it for the first time.
  private paintFelt() { loadFelt(this.slow ? 2 : this.hair.anisotropy, () => { frameUniforms.uFelted.value = this.painted; this.invalidate() }) }
  // The painted curls on the surface of the locs. Without them only hairs that
  // the simulator made are drawn.
  setFelt(on: boolean) { this.painted = on; frameUniforms.uFelted.value = on && feltReady(); this.invalidate() }
  setShadows(on: boolean) { this.renderer.shadowMap.enabled = on; this.hair.shadowChanged = true; this.shadowed = false; this.invalidate() }
  setLight(name: LightName) { this.lights.use(name); this.invalidate() }
  setFlat(flat: boolean) { this.fly({lens: flat ? lens.flat : lens.normal}) }
  // One step around the subject, for the arrow keys.
  nudge(x: number, y: number) { if (this.idle) return; this.rig.hold(this.front); this.rig.turn(x * .12, y * .12); this.touch(); this.events.view() }
  zoom(factor: number) { if (!this.idle) this.rig.scroll(Math.log(factor), this.front()); this.touch() }
  // Turning from outside of the picture, as the axes at the edge of the screen do. The ball that is held follows the pointer.
  readonly orbit = {
    start: () => { this.rig.hold(this.front); this.dragging = true },
    move: (dx: number, dy: number, time: number) => { if (this.idle) return; this.rig.drag(dx, dy, time, 1 / 40); this.touch(); this.events.view() },
    end: (time: number) => { if (!this.idle) this.rig.release(time); this.dragging = false; this.touch() },
  }
  setLayer(layer: Layer) { this.layer = layer; this.hair.setLayer(layer); this.reshade(); this.invalidate() }
  // The chosen loc is lit up, unless the hand works on single hairs.
  choose(id: string) { this.chosen = id; if (this.hair.choose(this.tool === 'hair' ? '' : id, this.neighbour)) this.invalidate() }
  // The one that a card calls its neighbour is lit up too, more faintly, so that a name in a list has a place on the head.
  setNeighbour(id: string) { this.neighbour = id; this.choose(this.chosen) }
  setTool(tool: Tool) { this.tool = tool; this.choose(this.chosen) }

  // ---- Pointing at things --------------------------------------------------------------

  pick(x: number, y: number, slack = 7): Hit | null {
    if (!this.strands) return null
    const ray = this.rig.ray(x, y, caster), solid = this.settings.patch ? this.patch.group.children : this.head ? [this.head] : []
    const skin = ray.intersectObjects(solid, false)[0]
    local.copy(ray.ray).applyMatrix4(inverse.copy(this.model.matrixWorld).invert())
    let best: Hit | null = null, score = Infinity
    for (const loc of this.hair.locs) {
      if (loc.info.plot || local.distanceSqToPoint(loc.centre) > loc.reach * loc.reach) continue
      const {live, info} = loc, [begin, end] = this.hair.span(loc)
      // In the root layer only the part near the scalp is there to be picked, and of a loc that was cut through only what is left.
      const last = this.layer === 'roots' ? Math.min(live.length, 3 * Math.ceil(2 + 12 * info.joints / info.length)) : live.length
      for (let i = 3 * Math.max(1, Math.floor(begin) + 1); i < last && i / 3 - 1 < end; i += 3) {
        a.fromArray(live, i - 3); b.fromArray(live, i)
        if (i / 3 > end) b.lerp(a, i / 3 - end)
        // Right on the middle line rounding can make the square a little less than nothing.
        const off = Math.sqrt(Math.max(0, local.distanceSqToSegment(a, b, onRay, onLoc))), middle = onRay.distanceTo(local.origin)
        if (off > info.radius + (slack && Math.max(.6, slack / this.rig.density(middle)))) continue
        // Its surface lies in front of its middle. Where the pointer is on the
        // loc, the spot is exactly under the pointer.
        const along = way.subVectors(b, a).normalize().dot(local.direction)
        let on = off < info.radius, depth = middle - Math.sqrt(Math.max(0, info.radius ** 2 - off ** 2) / Math.max(.25, 1 - along * along))
        // It ends flat in the skin, and where it is cut. A pointer that passes the end is beside it.
        const flat = i === 3 && onLoc.distanceToSquared(a) < 1e-6 ? a : end < info.joints - 1.000001 && i / 3 >= end && onLoc.distanceToSquared(b) < 1e-6 ? b : null
        if (on && flat) { depth = onRay.subVectors(flat, local.origin).dot(way) / along; on = depth > 0 && local.at(depth, onRay).distanceTo(flat) < info.radius; if (!on) { if (!slack) continue; depth = middle } }
        // A camera between the locs can stand inside of one. Its surface then lies behind, where nobody can point at it.
        if (depth < this.rig.camera.near || skin && depth > skin.distance + .3) continue
        // What is under the pointer comes before what is only close to it.
        const value = on ? depth : 1e6 + depth + Math.max(0, off - info.radius) * 60
        if (value < score) {
          score = value
          b.fromArray(live, i)
          best = {
            kind: 'loc', id: loc.id, index: Math.min(i / 3, Math.max(1, Math.floor(end))), at: i / 3 - 1 + a.distanceTo(onLoc) / Math.max(1e-6, a.distanceTo(b)), distance: depth,
            point: (on ? local.at(depth, new THREE.Vector3()) : onLoc.clone()).applyMatrix4(this.model.matrixWorld), skin: skin?.distance ?? Infinity,
          }
        }
      }
    }
    return best ?? (skin ? {kind: 'head', point: skin.point.clone(), distance: skin.distance, skin: skin.distance, cut: skin.object.name === 'Cut layers'} : null)
  }
  // Where a point of the head's frame is on screen, for labels.
  locate(p: ArrayLike<number>) {
    const spot = this.rig.project(b.set(p[0], p[1], p[2]).applyMatrix4(this.model.matrixWorld))
    return {...spot, inside: spot.depth > 0 && spot.x > 0 && spot.y > 0 && spot.x < this.size.width && spot.y < this.size.height}
  }
  // What lies where in the picture, for a label that should hide little of it: the face counts most. Of the loc `resting` it is
  // the line at rest that counts, because it falls back there.
  room(resting = '') {
    const {width, height} = this.size, room = new Room(width, height), {rig, settings} = this, hull = this.headHull, dense = (depth: number) => rig.density(Math.max(1, depth))
    if (!settings.patch && hull) {
      const eye = this.toModel(rig.camera.position)
      for (let pitch = -84; pitch <= 84; pitch += 8) for (let yaw = -180, step = Math.min(90, 8 / Math.cos(pitch * Math.PI / 180)); yaw < 180; yaw += step) {
        const p = pitch * Math.PI / 180, q = yaw * Math.PI / 180, x = Math.sin(q) * Math.cos(p), y = -Math.cos(q) * Math.cos(p), z = Math.sin(p), far = hull.along(x, y, z)
        const px = hull.x + far * x, py = hull.y + far * y, pz = hull.z + far * z, toward = Math.hypot(eye.x - px, eye.y - py, eye.z - pz)
        if (x * (eye.x - px) + y * (eye.y - py) + z * (eye.z - pz) < .1 * toward) continue
        const spot = this.locate([px, py, pz])
        room.mark(spot.x, spot.y, 8 * dense(spot.depth), Math.abs(yaw) < 42 && pz > -68 && pz < 50 ? 3 : .35)
      }
    } else if (settings.patch) for (const {root: [x, y, z], box: [u, v, w, h], plot, length} of this.strands?.rows ?? []) {
      const wide = Number(settings.width ?? 1), long = Number(settings.depth ?? 1), outer = Math.hypot(x / wide, (y - 8) / long, z - 53), deep = this.patch.thickness || 14
      for (const r of [outer - deep, outer - deep / 2, outer, ...(plot ? [outer + length / 2] : [])]) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const a = u + i * w / 4, b = v + j * h / 4, spot = this.locate([wide * r * Math.sin(a), 8 + long * r * Math.sin(b) * Math.cos(a), 53 + r * Math.cos(b) * Math.cos(a)])
        room.mark(spot.x, spot.y, outer * Math.max(w, h) / 7 * dense(spot.depth), .5)
      }
    }
    for (const {id, live, rest, info} of this.hair.locs) {
      if (info.plot) continue
      const line = id === resting ? rest : live
      let last = this.locate(line), i = 3
      for (; i < line.length; i += 3) { const spot = this.locate([line[i], line[i + 1], line[i + 2]]); room.band(last, spot, Math.max(4, info.radius * dense(spot.depth)), 1); last = spot }
    }
    return room
  }
  // Where a cut across a loc would lie in the picture: its middle, how it is turned, half its length in pixels, and how far from the skin it is [mm].
  across(id: string, at: number) {
    const loc = this.hair.find(id)
    if (!loc) return null
    const {live, info} = loc, last = live.length / 3 - 1, i = Math.max(0, Math.min(last - 1, Math.floor(at))), way = Math.max(0, Math.min(1, at - i)), joint = (k: number) => this.locate([live[3 * k], live[3 * k + 1], live[3 * k + 2]])
    const from = joint(Math.max(0, i - 1)), to = joint(Math.min(last, i + 2)), spot = this.locate([0, 1, 2].map(k => live[3 * i + k] + (live[3 * i + 3 + k] - live[3 * i + k]) * way))
    return {x: spot.x, y: spot.y, inside: spot.inside, turn: Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2, half: info.radius * loc.swell * this.rig.density(Math.max(1, spot.depth)) + 7, mm: (i + way) * info.length / last}
  }
  toModel(world: THREE.Vector3) { return world.clone().applyMatrix4(inverse.copy(this.model.matrixWorld).invert()) }
  modelRay(x: number, y: number) {
    local.copy(this.rig.ray(x, y, caster).ray).applyMatrix4(inverse.copy(this.model.matrixWorld).invert())
    return {origin: local.origin.toArray(), direction: local.direction.toArray()}
  }

  private listen() {
    const {canvas, rig} = this, pointers = new Map<number, {x: number; y: number}>()
    const at = (e: {clientX: number; clientY: number}) => { const r = canvas.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top} }
    // The spot exactly under the pointer, on hair or skin. Beside the model it is the surface in the middle of the picture.
    const grab = (x: number, y: number) => this.pick(x, y, 0)?.point ?? this.front()
    interface Drag {
      kind: 'turn-view' | 'pan' | 'held'; x: number; y: number; from: {x: number; y: number}; depth: number; started: boolean; turns?: boolean; tool: Tool
      hit: Hit | null; start: any; waiting: boolean; over?: boolean; touch?: boolean; quaternion?: THREE.Quaternion; position?: THREE.Vector3
    }
    let drag: Drag | null = null, pinch: {length: number; x: number; y: number; spot: THREE.Vector3 | null; depth: number} | null = null, tapped = {time: 0, x: 0, y: 0}

    const depthOf = (spot: THREE.Vector3 | null) => spot ? rig.project(spot).depth : rig.distance
    const measure = () => {
      const [p, q] = [...pointers.values()]
      return {length: Math.max(8, Math.hypot(p.x - q.x, p.y - q.y)), x: (p.x + q.x) / 2, y: (p.y + q.y) / 2}
    }
    canvas.addEventListener('pointerdown', e => {
      canvas.focus({preventScroll: true})
      if (this.idle) return
      canvas.setPointerCapture(e.pointerId)
      const p = at(e)
      pointers.set(e.pointerId, p)
      rig.stop()
      if (pointers.size === 2) {
        if (drag?.kind === 'held' && drag.started) this.letGo(drag)
        drag = null
        const m = measure(), spot = grab(m.x, m.y)
        rig.hold(this.front)
        pinch = {...m, spot, depth: depthOf(spot)}
        return
      }
      const sideways = e.button === 1 || e.button === 2 || e.shiftKey, tool = sideways ? 'look' : this.tool, view = tool === 'look' || tool === 'cut'
      drag = {kind: sideways ? 'pan' : view ? 'turn-view' : 'held', ...p, from: p, depth: rig.distance, started: false, tool, hit: null, start: null, waiting: false}
      if (drag.kind === 'held' && (tool === 'pull' || tool === 'hair')) drag.hit = this.pick(p.x, p.y)
      drag.touch = e.pointerType !== 'mouse'
    })
    canvas.addEventListener('pointermove', e => {
      const p = at(e)
      if (!pointers.has(e.pointerId)) { if (e.pointerType === 'mouse') this.hoverAt(p.x, p.y); return }
      pointers.set(e.pointerId, p)
      if (this.idle) { if (drag) { drag.x = p.x; drag.y = p.y } return }
      if (pinch && pointers.size === 2) {
        const m = measure()
        rig.pan(m.x - pinch.x, m.y - pinch.y, pinch.depth)
        rig.approach(pinch.length / m.length, pinch.spot)
        pinch.depth = depthOf(pinch.spot)
        pinch = {...pinch, ...m}
        this.touch(); this.events.view()
        return
      }
      if (!drag) return
      if (!drag.started) {
        if (Math.hypot(p.x - drag.from.x, p.y - drag.from.y) < (e.pointerType === 'touch' ? 6 : 3)) return
        drag.started = true
        this.dragging = true
        if (drag.kind === 'held') this.beginHold(drag)
        if (drag.kind === 'pan') { drag.depth = depthOf(grab(drag.from.x, drag.from.y)); rig.hold(this.front) }
      }
      // A hand that found nothing to hold turns the view.
      if (drag.kind === 'turn-view' && !drag.turns) { drag.turns = true; rig.hold(this.front); canvas.style.cursor = 'grabbing' }
      const dx = p.x - drag.x, dy = p.y - drag.y
      drag.x = p.x; drag.y = p.y
      if (drag.kind === 'turn-view') rig.drag(dx, dy, e.timeStamp)
      else if (drag.kind === 'pan') rig.pan(dx, dy, drag.depth)
      else this.moveHeld(drag, p)
      if (drag.kind !== 'held') this.events.view()
      this.touch()
    })
    const end = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return
      pinch = null
      const d = drag
      drag = null
      this.dragging = this.holdsLoc = false
      if (!d) return
      if (d.turns) canvas.style.cursor = 'default'
      if (d.started) {
        if (d.kind === 'turn-view' && !this.idle) rig.release(e.timeStamp)
        if (d.kind === 'held') this.letGo(d)
        this.touch()
        return
      }
      if (e.type !== 'pointerup' || e.button !== 0) return
      const p = at(e), twice = e.timeStamp - tapped.time < 420 && Math.hypot(tapped.x - p.x, tapped.y - p.y) < 18
      const hit = this.pick(p.x, p.y)
      // Scissors cut once, also at a double click.
      if (twice && this.tool === 'cut') return
      if (twice) {
        // Closer to that spot, or back to the whole from beside the model.
        if (hit) this.fly({target: hit.point, distance: Math.max(rig.distance * .36, 32)}); else { this.fit(); this.events.view() }
        tapped.time = 0
        return
      }
      tapped = {time: e.timeStamp, ...p}
      this.events.tap(hit, e, this.aimAt(p.x, p.y, e.pointerType !== 'mouse', hit))
    }
    // After a key such as Escape the next tap is a new one, however soon it comes.
    window.addEventListener('keydown', () => { tapped.time = 0 }, {signal: this.gone.signal})
    canvas.addEventListener('pointerup', end)
    canvas.addEventListener('pointercancel', end)
    canvas.addEventListener('pointerleave', () => this.hoverAt(-1, -1))
    canvas.addEventListener('contextmenu', e => e.preventDefault())
    let wheelSpot: THREE.Vector3 | null = null, wheelTime = 0
    canvas.addEventListener('wheel', e => {
      e.preventDefault()
      if (this.idle) return
      const p = at(e)
      // One gesture keeps its spot, also when the hair moves under the pointer.
      if (!wheelSpot || e.timeStamp - wheelTime > 220) wheelSpot = grab(p.x, p.y)
      wheelTime = e.timeStamp
      const amount = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1)
      rig.scroll(Math.max(-.5, Math.min(.5, amount * (e.ctrlKey ? .0085 : .00135))), wheelSpot)
      this.touch(); this.events.view()
    }, {passive: false})
  }

  dragging = false
  private holdsLoc = false
  // A finger may land further beside a hair than a mouse.
  private aimAt(x: number, y: number, touch: boolean, hit: Hit | null): Aim {
    const pixel = 1 / this.rig.density(hit?.distance ?? this.rig.distance)
    return {ray: this.modelRay(x, y), tolerance: (touch ? 14 : 8) * pixel, pixel, skin: hit?.skin ?? Infinity}
  }
  // Light up one hair, or none, and show that it can be taken.
  point(line: number[][] | null) {
    this.extras.find(line)
    if (this.tool === 'hair' && !this.dragging) this.canvas.style.cursor = line ? 'grab' : 'default'
    this.invalidate()
  }
  private beginHold(drag: any) {
    const {tool} = drag
    const {hit} = drag, loc = hit?.kind === 'loc' ? hit : null
    const grip: Grip | null = tool === 'pull' ? loc && {kind: 'loc', id: loc.id, index: loc.index}
      : tool === 'hair' ? {kind: 'hair', aim: this.aimAt(drag.from.x, drag.from.y, !!drag.touch, hit)}
      : tool === 'probe' ? {kind: 'probe', id: this.probe} : {kind: tool}
    if (!grip) { drag.kind = 'turn-view'; return }
    this.holdsLoc = grip.kind === 'loc'
    drag.waiting = true
    if (loc && tool === 'pull') this.canvas.style.cursor = 'grabbing'
    drag.quaternion = this.model.quaternion.clone()
    drag.position = this.offsetOf()
    this.events.hold(grip).then(start => {
      drag.waiting = false
      if (!start) { drag.kind = drag.over ? '' : 'turn-view'; return }
      drag.start = start
      if (!drag.over) this.canvas.style.cursor = 'grabbing'
      if (Array.isArray(start)) {
        const spot = new THREE.Vector3(...start as [number, number, number]).applyMatrix4(this.model.matrixWorld)
        drag.depth = this.rig.project(spot).depth
      }
      // The pointer has moved on meanwhile, or has already let go.
      this.moveHeld(drag, drag)
      if (drag.over) this.events.drop()
    }, () => { drag.waiting = false; drag.kind = drag.over ? '' : 'turn-view' })
  }
  private letGo(drag: any) {
    drag.over = true
    if (!drag.waiting && drag.start) this.events.drop()
  }
  // Where an upright piece of scalp stands, so that its middle stays where it is on the screen. A whole head turns about its own middle already.
  upright() {
    const hull = this.settings.patch ? this.patch.hull : null
    if (!hull) return null
    const own = new THREE.Vector3(hull.x, hull.y, hull.z).sub(middle)
    return own.clone().applyQuaternion(this.model.quaternion).add(this.offsetOf()).sub(own).toArray()
  }
  private offsetOf() { return this.model.position.clone().sub(middle).add(offset.copy(middle).applyQuaternion(this.model.quaternion)) }
  private moveHeld(drag: any, p: {x: number; y: number}) {
    if (drag.waiting || !drag.start) return
    const dx = p.x - drag.from.x, dy = p.y - drag.from.y, {camera} = this.rig
    if (drag.tool === 'turn') {
      const k = this.rig.grain
      const q = drag.quaternion.clone().premultiply(turnA.setFromAxisAngle(b.set(1, 0, 0).applyQuaternion(camera.quaternion), dy * k)).premultiply(turnA.setFromAxisAngle(b.set(0, 0, 1), dx * k))
      // A cut piece of scalp turns about its own middle, so that it stays where it is on the screen.
      const own = this.settings.patch ? this.patch.hull : null
      if (!own) { this.events.drag({quaternion: q.toArray()}); return }
      a.set(own.x, own.y, own.z).sub(middle)
      this.events.drag({quaternion: q.toArray(), position: a.clone().applyQuaternion(drag.quaternion).add(drag.position).sub(a.applyQuaternion(q)).toArray()})
      return
    }
    const mm = 1 / this.rig.density(drag.depth), move = new THREE.Vector3(dx * mm, -dy * mm, 0).applyQuaternion(camera.quaternion)
    if (drag.tool === 'move') { this.events.drag({position: move.add(drag.position).toArray()}); return }
    move.applyQuaternion(turnA.copy(this.model.quaternion).invert())
    const point = move.add(b.fromArray(drag.start)).toArray()
    // What is drawn over the head stays in front of it, so the simulator has to know from where one looks.
    this.events.drag(drag.tool === 'pull' || drag.tool === 'hair' ? {point, eye: a.copy(camera.position).applyMatrix4(inverse.copy(this.model.matrixWorld).invert()).toArray()} : point)
  }
  private hoverTime = 0
  private hoverLate = 0
  private hoverAt(x: number, y: number) {
    const now = performance.now(), wait = this.hoverTime + 40 - now
    clearTimeout(this.hoverLate)
    if (x >= 0 && (this.idle || this.dragging)) return
    // Of a quick movement the place where the mouse stops counts as well.
    if (x >= 0 && wait > 0) { this.hoverLate = window.setTimeout(() => this.hoverAt(x, y), wait); return }
    this.hoverTime = now
    const hit = x < 0 ? null : this.pick(x, y, 3)
    // Whether a single hair is there is known a moment later, see `point`.
    if (this.tool !== 'hair') this.canvas.style.cursor = hit?.kind === 'loc' && this.tool === 'pull' ? 'grab' : hit?.kind === 'loc' && this.tool === 'cut' ? 'crosshair' : hit?.kind === 'loc' || hit?.cut && !this.named ? 'pointer' : 'default'
    this.events.hover(hit, x < 0 ? null : this.aimAt(x, y, false, hit), x, y)
  }

  // ---- Drawing ----------------------------------------------------------------------------

  // Below 1 the picture is coarser and drawn faster. For tests that only ask
  // whether something works, on a machine without a graphics card.
  fineness = 1
  resize() {
    const box = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect(), width = Math.max(1, Math.round(box.width)), height = Math.max(1, Math.round(box.height))
    this.ratio = (this.slow ? 1 : Math.min(2, window.devicePixelRatio || 1)) * this.fineness
    this.size = {width, height}
    this.rig.resize(width, height)
    this.fitTargets(1)
    this.invalidate()
  }
  private fitTargets(scale: number, finer = 1) {
    const w = Math.max(1, Math.round(this.size.width * this.ratio * scale)), h = Math.max(1, Math.round(this.size.height * this.ratio * scale))
    this.scale = scale; this.finer = finer
    this.frameTarget.setSize(w * finer, h * finer); this.sumTarget.setSize(w, h)
  }

  // Something changed: draw again.
  invalidate() { this.gathered = 0; this.disturbed = true; this.changes++; this.next() }
  // While a picture is taken for a file, the one on screen rests.
  private taking = false
  private disturbed = false
  private next() {
    clearTimeout(this.restTimer); this.restTimer = 0
    if (this.aside) this.again = true
    else if (!this.raf && !this.disposed) this.raf = requestAnimationFrame(this.draw)
  }
  // More hair has arrived. While a head fills up, drawing takes turns with the
  // workers that make the hair: it rests eight times as long as it took.
  private arrived() {
    this.gathered = 0
    this.changes++
    this.news = true
    if (this.raf || this.restTimer || this.drawing || this.hair.progress.done > .9) return
    // The first shapes all come within a moment, so wait for the last one.
    const least = this.hair.progress.first < 1 ? 600 : 0
    this.restTimer = window.setTimeout(() => {
      this.restTimer = 0
      if (this.hair.progress.done <= .9) this.next()
    }, Math.max(least, this.restUntil - performance.now()))
  }
  // Resolves when the graphics card has done everything that it was asked for.
  private finished() {
    const {gl} = this, sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    return new Promise<void>(resolve => {
      const look = () => {
        if (!this.disposed && sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED && !gl.isContextLost()) { setTimeout(look, 5); return }
        gl.deleteSync(sync)
        resolve()
      }
      setTimeout(look, 0)
    })
  }
  // Notes when a picture is finished, and goes on.
  private async follow(from: number) {
    const hairs = this.hair.progress.first === 1
    this.drawing++
    await this.finished()
    if (this.disposed) return
    this.drawing--
    // The first pictures of a still view also bring new hair to the card.
    if (this.gathered > 2 && performance.now() - from > 120) this.patient = true
    this.rested(from, hairs)
    if (!this.drawing) this.goOn()
  }
  private rested(from: number, hairs: boolean) {
    const now = performance.now()
    this.restUntil = now + 8 * (now - from)
    this.events.shown?.()
    // The shapes of all locs have been on screen. What comes next is the finished picture.
    if (hairs && this.hair.waits) { this.cover(); this.invalidate() }
  }
  // Asks for the drawings that are missing.
  private ask() { const jobs = this.hair.wanted(); if (jobs) this.events.want(jobs) }
  private goOn() {
    if (this.gathered) { if (this.gathered < this.frames) this.next() }
    else if (this.news) this.arrived()
  }
  // Draws a picture while the page goes on, and puts it there when it is ready.
  // A still one that takes long comes in steps, so that a hand that wants to turn the
  // view does not wait for all of it.
  private async beside(from: number, moving: boolean, still: boolean, labels: (() => void) | void) {
    const {changes, frameTarget: {width, height}} = this, hairs = this.hair.progress.first === 1
    // Of hairs only the single ones on a square throw shadows, and those come with the whole picture. After
    // several pictures that were given up, one is drawn to its end whatever comes.
    const steps = still && this.long && this.lit && this.dropped < 4 && !(this.plot && this.renderer.shadowMap.needsUpdate)
    this.aside = true; this.drawing++
    let dropped = false
    if (steps) {
      for (const step of this.steps()) {
        step()
        await this.finished()
        if (this.disposed) return
        if (dropped = this.changes !== changes) break
      }
      if (!dropped) { this.paint([layers.marks]); this.gather() }
    } else {
      this.paint()
      if (still) this.gather()
      await this.finished()
      if (this.disposed) return
    }
    this.dropped = dropped ? this.dropped + 1 : 0
    if (still && !dropped) this.long = performance.now() - from > 300
    this.aside = false; this.drawing--
    // A picture of another size cannot be shown any more.
    if (!dropped && this.frameTarget.width === width && this.frameTarget.height === height) { this.show(still); labels?.() }
    if (!moving && !dropped) this.rested(from, hairs)
    if (!this.slow && still && performance.now() - from < 40) this.patient = false
    if (this.again || moving || dropped) { this.again = false; this.next() } else this.goOn()
    if (this.settled) this.calm()
  }
  // The steps of a still picture: first what is solid, with the shadows, and then the
  // hairs from the back to the front. Each of those takes about as long as one may have to wait.
  private *steps() {
    const aim = this.slow ? 150 : 30
    yield () => this.paint([layers.solid, layers.core])
    let begin = performance.now()
    for (const objects of this.hair.pieces(() => this.bite)) {
      yield () => this.paint([layers.hair], objects)
      const now = performance.now()
      this.bite = Math.max(3e4, Math.min(4e6, this.bite * Math.max(.5, Math.min(2, aim / Math.max(1, now - begin)))))
      begin = now
    }
  }
  // Whether the last still picture took so long that the next one comes in steps.
  private long = true
  // Hair is still on its way.
  private get filling() { return !this.bare && !this.hair.complete }
  // Something is moving: draw again, and quickly.
  touch() { this.touched = performance.now(); this.invalidate() }

  private readonly draw = (now: number) => {
    this.raf = 0
    if (this.disposed || this.taking || this.lost) return
    if (this.aside) { this.again = true; return }
    if (this.fresh) { this.fresh = false; this.next(); return }
    if (this.covered && !this.uncover(now)) return
    // A motion takes the same time on every screen, also where a picture takes seconds. After a rest it begins softly.
    const passed = now - this.last, dt = this.wasMoving ? Math.min(2, Math.max(.001, passed / 1000)) : 1 / 60, continuous = this.wasMoving && passed < 5000
    this.last = now
    const flying = this.rig.tick(now, dt)
    this.goHome()
    if (flying) this.events.view()
    else if (this.root && this.rig.tall > 3 * this.root.tall) this.leaveRoot()
    if (this.lightUp() || flying) { this.touched = performance.now(); this.gathered = 0 }
    // Before the first complete picture, what arrives is no motion that has to look smooth.
    const from = performance.now(), filled = !(this.filling && this.hair.waits), moving = flying || this.dragging || (filled && from - this.touched < 140), filling = !moving && this.filling
    this.adapt(moving, continuous, passed)
    this.wasMoving = moving
    // Some pictures would be out of date before they are finished: one of new locs without any
    // shape, and one that takes seconds while the skin still changes. They wait a moment for that,
    // and what is on screen stays.
    if (this.dragging || !(this.hair.blank || (!moving && !filling && this.laborious && !this.dressed))) this.waits = 0
    else {
      const left = (this.waits ||= from) + 1500 - from
      if (left > 0) {
        this.rig.apply()
        this.hair.update(this.rig.camera, this.size.height * this.ratio, this.model.matrixWorld, 1, this.fixedLevel)
        this.ask()
        clearTimeout(this.restTimer); this.restTimer = window.setTimeout(() => this.next(), left)
        return
      }
    }
    // Without a graphics card the very first look is coarser, and so it is there sooner.
    if (filling && this.slow) { this.quality = 1 / 8; this.hair.sketch = true; if (this.hair.waits) this.fitTargets(.5) }
    this.news = false

    const still = !moving && !filling
    this.prepare(still, filling)
    this.ask()
    const labels = this.events.frame()
    if (this.patient) { void this.beside(from, moving, still, labels); return }
    this.paint()
    if (still) this.gather()
    this.show(still)
    labels?.()
    if (moving) this.next()
    else void this.follow(from)
    if (this.settled) this.calm()
  }
  private calm() {
    for (const go of this.settledWaiters.splice(0)) go()
    if (!this.plot) void this.lookAhead()
  }
  // What the first cut through a loc and the first window in the scalp need is made once the
  // picture is finished and nobody moves anything. At the click the page would stand still for it.
  private ahead: THREE.Object3D[] = []
  private known = {cuts: false, window: false}
  private async lookAhead() {
    const busy = this.ahead.length > 0
    if (!this.known.cuts) { this.known.cuts = true; this.ahead.push(...this.hair.samples()) }
    if (!this.known.window && !this.settings.patch) { this.known.window = true; this.ahead.push(...this.window.samples()) }
    if (busy) return
    while (this.ahead.length) {
      await new Promise(r => setTimeout(r, 250))
      if (this.disposed) return
      if (!this.settled || this.dragging || this.taking || this.rig.busy) continue
      await this.warm(this.ahead[0])
      this.ahead.shift()
    }
  }
  private waits = 0
  // So many lines in view that it takes long without a graphics card. Near by, hairs are wider and
  // need several pictures to look smooth, unless a single one already takes seconds.
  private get laborious() { const {segments, densest} = this.hair; return this.slow && segments > (densest < 6 ? 6e5 : 4e6) }

  // The light on the chosen loc. In the hand a loc shows its own color, so that its hairs can be seen.
  private lightUp() { return this.hair.light(performance.now(), this.holdsLoc, this.rig.reducedMotion) }

  // For measuring: every hair in every picture, also while things move.
  steady = false
  // While things move, draw as many hairs as the graphics card can handle.
  private adapt(moving: boolean, continuous: boolean, ms: number) {
    if (!moving || this.steady) {
      this.quality = 1
      this.hair.sketch = false
      if (this.scale !== 1) this.fitTargets(1)
      return
    }
    const {segments} = this.hair, most = Math.min(1, (this.slow ? 1e6 : lively) / Math.max(1, segments))
    if (!continuous) {
      this.quality = Math.min(most, this.start.quality); this.fitTargets(this.start.scale)
      // It may have been slow for another reason, so a little more is tried every time.
      if (!this.slow) this.bearable *= 1.1
      this.hair.sketch = segments > this.bearable
      return
    }
    this.slowest += (ms - this.slowest) * (ms > 120 ? .8 : .3)
    // Near by, the time goes into pixels, so a coarser picture helps most. From
    // afar it goes into the number of hairs. A fast card stops at `lively`, so
    // that turning stays smooth on a screen with 120 pictures a second.
    const near = this.rig.density() * this.ratio > 12
    // In a close-up no hair can be left out. There the lighter drawing of each loc takes over.
    if (near && !this.hair.sketch && this.slowest > 60 && this.scale <= .5) { this.bearable = .8 * segments; this.slowest *= .3 }
    this.hair.sketch ||= segments > this.bearable
    if (this.slowest > 27) {
      if (this.scale > .5 && (near ? this.slowest > 45 : this.slowest > 60 && this.quality <= 1 / 15)) { this.fitTargets(.5); this.slowest *= .4 }
      else this.quality = Math.max(1 / 16, this.quality * Math.max(.3, Math.min(.72, 27 / this.slowest)))
    } else if (this.slowest < 19.5) {
      if (this.quality < most) this.quality = Math.min(most, this.quality * 1.15)
      else if (this.scale < 1 && this.slowest < 7) this.fitTargets(1)
    }
    this.start = {quality: this.quality, scale: this.scale}
  }
  // What the last motion could keep up with. The next one begins there.
  private start = {quality: 1, scale: 1}
  // With more lines than this in view, the finest drawing of a close-up is too slow for a motion.
  private bearable = Infinity
  private wasMoving = false

  // Step `i` of a smooth picture: the view moves by a part of a pixel, and the
  // soft shadows are tested at other places.
  private shift(i: number) {
    const x = halton(i + 1, 2) - .5, y = halton(i + 1, 3) - .5, pixel = this.ratio * this.finer
    this.rig.jitter = i || this.slow ? {x: x / pixel, y: y / pixel} : {x: 0, y: 0}
    this.rig.apply()
    lightUniforms.uSpin.value = i * .618034 % 1
  }
  // Everything that a picture needs before its first line is drawn. A still one
  // is the average of several, and so has smooth edges.
  private prepare(still: boolean, filling: boolean) {
    const {renderer, rig, model} = this
    // Points inside one pixel, evenly spread, so edges become smooth.
    frameUniforms.uFeltFine.value = still ? .3 : 1
    frameUniforms.uMean.value = still
    if (still) {
      // Without a graphics card it is the number of lines that takes long, not
      // that of pixels. So a picture of many thin lines is drawn once with four
      // times the pixels, instead of again and again.
      const once = this.laborious
      this.frames = once ? 1 : this.slow ? 6 : 24
      if (this.finer !== (once ? 2 : 1)) { this.gathered = 0; this.fitTargets(1, once ? 2 : 1) }
      this.shift(this.gathered)
    } else { this.fitTargets(this.scale); rig.jitter = {x: 0, y: 0}; rig.apply(); lightUniforms.uSpin.value = 0 }
    // Too slow for every step of a motion, so the last shade stays until it ends.
    if ((still || filling) && !this.sheltered && (this.head || this.settings.patch) && this.hair.locs.length) {
      this.makeWay()
      if (this.head && !this.settings.patch) {
        const {lines, radii} = this.hair.bodies()
        shelterHead(this.head, lines, radii)
        this.window.shade(lines, radii)
      }
      this.sheltered = true
    }
    renderer.info.reset()
    const height = this.size.height * this.ratio
    this.hair.update(rig.camera, height, model.matrixWorld, still ? 1 : this.quality, this.fixedLevel, this.scale * this.finer)
    // No shadow on the ground before something stands on it.
    this.floor.update(rig.pitch, rig.density(), !!this.head?.visible)
    // The studio turns with the viewer, so the light is good from all sides.
    if (this.lights.follow(rig.yaw, rig.pitch)) this.hair.shadowChanged = true
    // The first shapes already cast the shadows of the finished locs.
    if (this.hair.shadowChanged && !(filling && this.hair.progress.first === 1 && this.shadowed)) {
      renderer.shadowMap.needsUpdate = true; this.hair.shadowChanged = false
      this.shadowed = this.hair.progress.first === 1
    }
    this.extras.update(rig.camera, height * this.scale)
    this.lit = this.lights.share(renderer)
    renderer.setRenderTarget(this.frameTarget)
    renderer.setClearColor(0, 0); renderer.clear()
  }
  // Draws the scene, or only some layers of it and of the hair only `some`.
  private paint(which?: number[], some?: THREE.Object3D[]) {
    const {renderer, rig: {camera}} = this, others = some ? this.hair.hideBut(some) : []
    if (which) { camera.layers.disableAll(); for (const layer of which) camera.layers.enable(layer) }
    renderer.setRenderTarget(this.frameTarget)
    renderer.render(this.scene, camera)
    camera.layers.enableAll()
    for (const object of others) object.visible = true
  }
  // Adds the picture to the average of a still view.
  private gather() {
    this.finish.gather(this.renderer, this.frameTarget.texture, this.sumTarget, 1 / (this.gathered + 1))
    this.gathered++
    // A picture from before the first shadows does not count.
    if (!this.lit) { this.gathered = 0; this.next() }
  }
  // Puts the last picture on the page. The canvas gets a new size only now, so
  // that it is never empty.
  private show(still: boolean) {
    const {renderer, canvas, ratio, size: {width, height}} = this
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) renderer.setSize(width * ratio, height * ratio, false)
    this.page = still ? this.sumTarget : this.frameTarget
    this.finish.soften(renderer, this.page.texture, width, height)
    this.put()
    // The first shapes of the locs are no result yet, and neither is hair without the scalp under it.
    if (!this.covered && !this.filling && this.grounded && (this.bare || !this.hair.waits)) this.veil(false)
  }
  private page: THREE.WebGLRenderTarget | null = null
  private put() {
    const {size: {width, height}} = this
    this.finish.present(this.renderer, this.page!.texture, null, width / height, this.haze.share)
    this.fresh = this.patient
  }
  // The picture goes out of focus while other hair is made, and comes back into focus. Without a graphics card, or
  // while the next picture is being drawn, that happens at once.
  private readonly haze = {on: false, share: 0, from: 0, since: 0, raf: 0}
  blur(on: boolean) {
    const {haze} = this
    if (on === haze.on) return
    Object.assign(haze, {on, from: haze.share, since: performance.now()})
    cancelAnimationFrame(haze.raf)
    this.fade()
  }
  private readonly fade = () => {
    const {haze} = this, to = Number(haze.on), part = this.slow || this.drawing || this.rig.reducedMotion ? 1 : Math.min(1, (performance.now() - haze.since) / 260)
    haze.share = haze.from + (to - haze.from) * part * (2 - part)
    if (this.disposed) return
    if (this.page && !this.taking) this.put()
    if (part < 1) haze.raf = requestAnimationFrame(this.fade)
  }

  get settled() { return this.gathered >= this.frames && !this.aside && (this.bare || this.hair.complete && !this.hair.asking && !feltComes()) && this.dressed && (!!this.head || !!this.settings.patch) }
  // Resolves when everything in view is finished and smooth.
  async whenSettled() {
    while (!this.settled) {
      await new Promise<void>(resolve => { this.settledWaiters.push(resolve); setTimeout(resolve, 250) })
      if (!this.raf && !this.settled && this.gathered >= this.frames) await new Promise(r => setTimeout(r, 30))
    }
  }

  // Draws what is in view with every hair and every generated point, whatever
  // its size on screen. The locs are made and drawn a few at a time, from the
  // back to the front, so that very long hair fits into memory too. Returns null
  // when `stopped` says so, or when something changed meanwhile.
  private async inFull(progress: (share: number) => void, stopped: () => boolean) {
    const {renderer, rig, hair} = this, {camera} = rig, {width: w, height: h} = this.sumTarget, all = hair.lighter(), exact = hair.exact()
    const frames = Math.max(6, Math.min(this.slow ? 6 : 16, Math.floor(4e8 / (12 * w * h)))), pause = (ms = 0) => new Promise(r => setTimeout(r, ms))
    const make = (depth: boolean) => { const t = this.makeTarget(0, depth, THREE.HalfFloatType); t.setSize(w, h); return t }
    const targets = Array.from({length: frames}, () => make(true)), sum = make(false), height = this.size.height * this.ratio
    const draw = (layer: number) => {
      hair.update(camera, height, this.model.matrixWorld, 1, null)
      camera.layers.set(layer)
      targets.forEach((target, i) => { this.shift(i); renderer.setRenderTarget(target); renderer.render(this.scene, camera) })
      camera.layers.enableAll()
    }
    this.taking = true; this.disturbed = false; frameUniforms.uMean.value = true
    const over = () => stopped() || this.disturbed || this.disposed
    let finished = false
    try {
      renderer.setClearColor(0, 0)
      for (const target of targets) { renderer.setRenderTarget(target); renderer.clear() }
      hair.only = {ids: new Set(), level: 'core'}
      draw(layers.solid)
      // First all cores, because they hide what lies behind them. Then the
      // hairs, from the back to the front. Groups of 250 MB at a time. The locs
      // that are complete already are the closest.
      const stages = [{level: 'core', layer: layers.core, size: (l: typeof all[0]) => l.core, share: .1}, {level: 'full', layer: layers.hair, size: (l: typeof all[0]) => l.bytes, share: .9}] as const
      let before = 0
      for (const {level, layer, size, share} of stages) {
        const groups: string[][] = []
        for (let k = 0; k < all.length;) {
          const some: string[] = []
          for (let room = 25e7; k < all.length && (!some.length || room > size(all[k])); k++) { room -= size(all[k]); some.push(all[k].id) }
          groups.push(some)
        }
        let done = 0
        for (const some of [...groups, exact]) {
          if (!some.length) continue
          hair.only = {ids: new Set(some), level}
          hair.update(camera, height, this.model.matrixWorld, 1, null)
          this.ask()
          while (hair.waiting && !over()) { progress(before + share * (done + some.length - hair.waiting) / all.length); await pause(40) }
          if (over()) return null
          draw(layer)
          await this.finished()
          if (some !== exact) { hair.letGo(); done += some.length }
        }
        before += share
      }
      draw(layers.marks)
      targets.forEach((target, i) => this.finish.gather(renderer, target.texture, sum, 1 / (i + 1)))
      finished = true
      progress(1)
      return sum
    } finally {
      for (const target of targets) target.dispose()
      if (!finished) sum.dispose()
      hair.only = null; this.taking = false
      this.invalidate()
    }
  }
  // The view as a file, with every generated point of every hair. With `full`
  // false it is the picture on screen.
  async photo(options: {scale?: number; clear?: boolean; full?: boolean; free?: boolean; progress?(share: number): void; stopped?(): boolean} = {}): Promise<Blob | null> {
    const {scale = 1, clear = false, full = true, free = false, progress = () => {}, stopped = () => false} = options
    // Hair can still be on its way. Somebody who doesn't want to wait for it gets an answer at once.
    const there = this.whenSettled().then(() => true)
    while (!await Promise.race([there, new Promise(r => setTimeout(r, 100))])) if (stopped()) return null
    const detailed = full && this.hair.lighter().length ? await this.inFull(progress, stopped) : null
    if (stopped() || (full && !detailed && this.hair.lighter().length)) return null
    const w = Math.round(this.canvas.width * scale), h = Math.round(this.canvas.height * scale)
    const target = new THREE.WebGLRenderTarget(w, h, {type: THREE.UnsignedByteType, depthBuffer: false})
    this.finish.show.uniforms.uClear.value = clear
    this.finish.present(this.renderer, detailed?.texture ?? (this.gathered ? this.sumTarget.texture : this.frameTarget.texture), target, w / h)
    this.finish.show.uniforms.uClear.value = false
    detailed?.dispose()
    const data = new Uint8Array(4 * w * h)
    this.renderer.readRenderTargetPixels(target, 0, 0, w, h, data)
    target.dispose()
    // `free`: only what lies around the middle of the free part, so that open cards don't push the head to one side.
    const {offset, width} = this.rig, x = free ? 2 * Math.round(offset.x * w / width) : 0, y = free ? 2 * Math.round(offset.y * w / width) : 0
    const canvas = new OffscreenCanvas(w - Math.abs(x), h - Math.abs(y)), context = canvas.getContext('2d')!, image = context.createImageData(w, h)
    for (let row = 0; row < h; row++) image.data.set(data.subarray(4 * w * (h - 1 - row), 4 * w * (h - row)), 4 * w * row)
    context.putImageData(image, -Math.max(0, x), -Math.max(0, y))
    return canvas.convertToBlob({type: 'image/png'})
  }

  stats() {
    const {render, memory} = this.renderer.info
    return {...this.hair.stats(), calls: render.calls, lines: render.lines, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures,
      quality: this.quality, frameMs: this.slowest, scale: this.scale, software: this.slow}
  }
  dispose() {
    this.disposed = true; this.gone.abort()
    cancelAnimationFrame(this.raf); clearTimeout(this.restTimer); clearTimeout(this.hoverLate); this.shading.stop(); this.opening.stop()
    this.watch.disconnect(); this.hair.dispose(); this.beads.dispose(); this.shade.dispose(); this.skins.dispose(); this.finish.dispose(); this.frameTarget.dispose(); this.sumTarget.dispose(); this.renderer.dispose()
  }
}

// Points around the hair of a loc at one place of its guide (index of its x): as far out as
// the loc is thick and a little more, and where its hairs were really drawn. Roots that nobody
// separates grow into a mat that is much wider than the loc.
function around(loc: HairLayer['locs'][number], i: number, more: number, put: (x: number, y: number, z: number) => void, live = loc.live) {
  const r = loc.info.radius + more, [x, y, z] = [live[i], live[i + 1], live[i + 2]], spread = loc.shown?.section.body?.spread
  const six = (x: number, y: number, z: number, a: number, b: number, c: number) => { for (const s of [-1, 1]) { put(x + s * a, y, z); put(x, y + s * b, z); put(x, y, z + s * c) } }
  six(x, y, z, r, r, r)
  if (spread?.length === 2 * live.length) { const q = 2 * i; six(x + spread[q], y + spread[q + 1], z + spread[q + 2], spread[q + 3], spread[q + 4], spread[q + 5]) }
}
function halton(i: number, base: number) { let f = 1, r = 0; while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base) } return r }
const middle = new THREE.Vector3(0, 8, 53), offset = new THREE.Vector3(), upright = new THREE.Matrix4()
const caster = new THREE.Raycaster(), local = new THREE.Ray(), inverse = new THREE.Matrix4(), start = new THREE.Vector3(), toEye = new THREE.Vector3()
const none: Label[] = []
const cornersOf = ({min, max}: THREE.Box3) => [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y => [min.z, max.z].flatMap(z => [x, y, z])))
const a = new THREE.Vector3(), b = new THREE.Vector3(), onRay = new THREE.Vector3(), onLoc = new THREE.Vector3(), way = new THREE.Vector3(), turnA = new THREE.Quaternion()
