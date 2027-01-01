// How skin looks: the head, the pieces of scalp that carry two locs, their cut
// layers and the roots in them. The looks themselves are in
// lab/scalp/skin-material.js and work with any lights of three.js. This file
// gives them the light of this studio, the shade of the hair and the openings
// of the hairs that are drawn.
import * as THREE from 'three'
import * as looks from '../../lab/scalp/skin-material.js'
import {hairCode, setHairStates} from '../../lab/scalp/geometry.js'
import {scalpOf} from '../../lab/scalp/settings.js'
import {sightShader} from '../../lab/scalp/sight.js'
import {Hired} from '@/sim/hire'
import type {Lost, Settings} from '@/sim/protocol'
import {lightUniforms, softShadow} from './light'
import {scalpUniforms} from './scalp'
import type {Openings} from './section'
import type {Pattern, Piece, PieceAsk, PoreMap, ToScalp, Window, WindowAsk} from './scalp.worker'
import ScalpWorker from './scalp.worker?worker'

// Darkening where hair lies close over the scalp, see scalp-shade.ts.
export const shadeUniforms = {
  uShade: {value: null as THREE.Texture | null},
  uShaded: {value: false},
}

type Shader = THREE.WebGLProgramParametersWithUniforms
type Look = {material: THREE.MeshPhysicalMaterial; depthMaterial: THREE.MeshDepthMaterial; uniforms: Record<string, THREE.IUniform>; set(settings: object): unknown; dispose(): void}
export type Skin = Look & {setPores(map: PoreMap | null): number; setTiles(tiles: object): void; setMatte(share: number): number}
type Roots = Look & {setDepths(galea: number, bone: number): void}
interface Options {settings?: object; shared: object; tiles?: object; face?: object | null; extend: (shader: Shader) => void; name?: string}
// The comments in lab/scalp only say "object", so the types are given here.
const {bufferGeometry, createRoots, createSkin, createTissue, plainTiles, tilesOf} = looks as unknown as {
  bufferGeometry(arrays: object): THREE.BufferGeometry
  createSkin(options: Options): Skin
  createTissue(options: Options): Look
  createRoots(options: Options): Roots
  plainTiles(): object
  tilesOf(relief: Pattern, pigment: Pattern): object
}
export {bufferGeometry}
// A cut can pass beside all roots. Then their shape has no points.
export const some = (shape: Record<string, unknown> | null): shape is Record<string, unknown> => !!shape && (shape.position as Float32Array).length > 0

// The light of the studio in a material of three.js. Its shadows are the soft
// ones that the hair uses too, with an edge that gets wider with the distance.
// On the head, `open` is how much of the room each point sees past the locs, and
// `vRoom` how much it sees past the head itself: of the weak light from the front,
// of what the skin mirrors, and of even light.
const studio = (sheltered: boolean) => (shader: Shader) => {
  Object.assign(shader.uniforms, lightUniforms)
  const swap = (text: string, from: string | RegExp, to: string) => {
    const next = text.replace(from, () => to)
    if (next === text) throw Error('The light of three.js has changed: ' + String(from).slice(0, 60))
    return next
  }
  const vertex = swap(shader.vertexShader, '#include <project_vertex>', /* glsl */`#include <project_vertex>
 vOpen = ${sheltered ? 'open' : '1.'}; vStudio = (modelMatrix * vec4(transformed, 1.)).xyz; vFacing = inverseTransformDirection(transformedNormal, viewMatrix);
 ${sheltered ? /* glsl */`{
  mat3 toHead = inverse(mat3(modelMatrix));
  vec3 facing = normalize(vFacing), from = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - vStudio);
  vRoom = vec3(roomSeen(normalize(toHead * uFillFrom)), roomSeen(normalize(toHead * reflect(-from, facing))), roomLight());
 }` : 'vRoom = vec3(1.);'}`)
  shader.vertexShader = `${sheltered ? `attribute float open;\nuniform vec3 uFillFrom;\n${sightShader}` : ''}varying float vOpen;\nvarying vec3 vStudio, vFacing, vRoom;\n${vertex}`
  // lights_fragment_begin is already written out in the skin, but not in the other materials.
  let text = shader.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin)
  text = swap(text, /getShadow\( directionalShadowMap\[ i \][^;]*vDirectionalShadowCoord\[ i \] \)/, '(UNROLLED_LOOP_INDEX == 0 ? keyShadow(vStudio, normalize(vFacing)) : rimShadow(vStudio, normalize(vFacing)))')
  // The last light is weak and has no shadow of its own. Locs around a point and the head itself take a part of it away.
  text = swap(text, /getDirectionalLightInfo\( directionalLight, directLight \);/, `getDirectionalLightInfo( directionalLight, directLight );
  #if UNROLLED_LOOP_INDEX > 1
  directLight.color *= mix(.3, 1., vOpen) * vRoom.x;
  #endif`)
  text = swap(text, '#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
 reflectedLight.indirectDiffuse *= mix(vec3(vOpen * vRoom.z), vec3(1.), material.diffuseColor * .8); reflectedLight.indirectSpecular *= vOpen * vRoom.y;`)
  shader.fragmentShader = `uniform vec3 uKeyFrom, uRimFrom;\nvarying float vOpen;\nvarying vec3 vStudio, vFacing, vRoom;\n${swap(text, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${softShadow}`)}`
}

const numbers = (settings: Settings) => scalpOf(settings) as Record<string, number>

// All skin of the viewer and the worker that prepares it.
export class Skins {
  // A piece of scalp is made in the millimetres of this head, the head itself is
  // the plain one and gets stretched.
  private readonly unit = {...scalpUniforms, uGeometryToUnit: {value: new THREE.Vector2(1, 1)}}
  readonly piece = createSkin({shared: this.unit, tiles: plainTiles(), extend: studio(false), name: 'piece'})
  readonly tissue = createTissue({shared: this.unit, extend: studio(false)})
  readonly roots = createRoots({shared: this.unit, extend: studio(false)})
  // The same for a window in the head, which lies in the shade of the hair. Made when the first one opens.
  private inHead: {tissue: Look; roots: Roots} | null = null
  get window() {
    if (!this.inHead) {
      this.inHead = {tissue: createTissue({shared: this.unit, extend: studio(true), name: 'window'}), roots: createRoots({shared: this.unit, extend: studio(true), name: 'window'})}
      for (const look of Object.values(this.inHead)) look.set(this.settings)
    }
    return this.inHead
  }
  private head: Skin | null = null
  private tiles: object | null = null
  private readonly helper: Hired
  // The newest question of each kind, for a worker that has to start again.
  private readonly asked = new Map<ToScalp['kind'], ToScalp>()
  private settings: Record<string, number> = {}
  private whole: Settings = {}
  private seed = 2026
  private day = 0
  private map: PoreMap | null = null
  private owners: {id: string; phase: Uint8Array}[] = []
  private lost: Lost[] = []
  private ticket = {pores: 0, pieces: 0, window: 0}
  private done = {pores: 0, pieces: 0, window: 0}
  onchange: (() => void) | null = null
  onpieces: ((pieces: Piece[]) => void) | null = null
  onwindow: ((window: Window) => void) | null = null
  // The skin stays plain, because the worker can't be had.
  onmissing: (() => void) | null = null
  missing = false

  constructor() {
    for (const look of [this.piece]) this.shade(look)
    this.asked.set('patterns', {kind: 'patterns'})
    this.helper = new Hired({
      make: () => new ScalpWorker({name: 'scalp'}),
      brief: worker => {
        worker.onmessage = e => this.receive(e)
        for (const [kind, message] of this.asked) if (kind === 'patterns' ? !this.tiles : this.done[kind] !== this.ticket[kind]) worker.postMessage(message)
      },
      gone: () => { this.missing = true; this.tiles ??= plainTiles(); this.done = {...this.ticket}; this.onmissing?.(); this.onchange?.() },
    })
  }
  private receive({data}: MessageEvent) {
    if (data.kind === 'patterns') {
      this.tiles = tilesOf(data.relief, data.pigment)
      this.piece.setTiles(this.tiles); this.head?.setTiles(this.tiles)
    } else {
      const kind = data.kind as 'pores' | 'pieces' | 'window'
      this.done[kind] = data.ticket
      if (data.ticket !== this.ticket[kind]) return
      if (kind === 'pieces') this.onpieces?.(data.pieces)
      else if (kind === 'window') this.onwindow?.(data.window)
      else { this.map = data.map; this.mark(); this.piece.setPores(this.map); this.head?.setPores(this.map) }
    }
    this.onchange?.()
  }
  private ask(message: ToScalp) {
    this.asked.set(message.kind, message)
    if (!this.helper.over) this.helper.worker.postMessage(message); else if (message.kind !== 'patterns') this.done[message.kind] = message.ticket
  }
  private shade(look: Skin) { look.uniforms.uRootShade = shadeUniforms.uShade; look.uniforms.uRootShadeOn = shadeUniforms.uShaded }

  // `plain` is the colour of even skin in the picture of the face.
  forHead(map: THREE.Texture, normalMap: THREE.Texture, plain: number[]) {
    const head = createSkin({shared: scalpUniforms, tiles: this.tiles ?? plainTiles(), extend: studio(true), name: 'head', face: {map, normalMap, normalScale: new THREE.Vector2(.45, -.45), plain}})
    this.shade(head)
    head.set(this.settings)
    if (this.map) head.setPores(this.map)
    return this.head = head
  }
  // Tone, oil, flakes and so on, and the size of this head.
  set(settings: Settings, width: number, depth: number) {
    this.settings = numbers(settings); this.whole = settings; this.seed = Number(settings.seed ?? 2026); this.day = Number(settings.ageDays ?? 0)
    this.unit.uGeometryToUnit.value.set(1 / width, 1 / depth)
    for (const look of this.all) look?.set(this.settings)
  }
  // The openings of all root hairs that are drawn, by loc.
  setOpenings(list: {id: string; openings: Openings}[]) {
    this.owners = list.map(({id, openings}) => ({id, phase: openings.phase}))
    this.ask({kind: 'pores', ticket: ++this.ticket.pores, sets: list.map(l => l.openings)})
  }
  // Hairs that were pulled out leave an open hole. Null means: the same as before.
  setLost(lost: Lost[] | null) {
    if (!lost || (!lost.length && !this.lost.length)) return
    this.lost = lost
    if (this.map && this.mark()) { this.piece.setPores(this.map); this.head?.setPores(this.map) }
  }
  private mark() {
    const {map} = this
    if (!map) return 0
    let changed = 0
    for (const [k, {id, phase}] of this.owners.entries()) {
      const own = this.lost.filter(l => l.owner === id)
      if (!own.length && !this.marked.has(id)) continue
      const states = Uint8Array.from(phase, hairCode)
      for (const l of own) if (l.serial < states.length) states[l.serial] = l.state === 'out' ? 2 : l.state === 'cut' ? 4 : 3
      if (own.length) this.marked.add(id); else this.marked.delete(id)
      changed += setHairStates(map, k, states) as number
    }
    return changed
  }
  private readonly marked = new Set<string>()

  // The holes of grown locs and of single hairs belong to the head. Those of the older locs are counted for each loc.
  askPieces(pieces: PieceAsk[], single: boolean) { this.ask({kind: 'pieces', ticket: ++this.ticket.pieces, settings: this.settings, whole: single || this.whole['hair.on'] ? this.whole : null, seed: this.seed, day: this.day, pieces}) }
  // A window in the scalp of the whole head. Null: none is wanted any more, also if one is on its way.
  askWindow(window: WindowAsk | null) {
    if (window) this.ask({kind: 'window', ticket: ++this.ticket.window, settings: this.settings, whole: this.whole['hair.on'] ? this.whole : null, seed: this.seed, day: this.day, window})
    else this.done.window = ++this.ticket.window
  }
  get opened() { return this.done.pores === this.ticket.pores }
  get settled() { return !!this.tiles && this.opened && this.done.pieces === this.ticket.pieces && this.done.window === this.ticket.window }
  dispose() { this.helper.end(); for (const look of this.all) look?.dispose() }
  private get all() { return [this.piece, this.tissue, this.roots, this.head, this.inHead?.tissue, this.inHead?.roots] }
}
