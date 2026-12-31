// How skin looks: the head, the pieces of scalp that carry two locs, their cut
// layers and the roots in them. The looks themselves are in
// lab/scalp/skin-material.js and work with any lights of three.js. This file
// gives them the light of this studio, the shade of the hair and the openings
// of the hairs that are drawn.
import * as THREE from 'three'
import * as looks from '../../lab/scalp/skin-material.js'
import {hairCode, setHairStates} from '../../lab/scalp/geometry.js'
import {scalpOf} from '../../lab/scalp/settings.js'
import type {Lost, Settings} from '@/sim/protocol'
import {lightUniforms, softShadow} from './light'
import {scalpUniforms} from './scalp'
import type {Openings} from './section'
import type {Pattern, Piece, PieceAsk, PoreMap, ToScalp} from './scalp.worker'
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

// The light of the studio in a material of three.js. Its shadow is the soft one
// that the hair uses too, with an edge that gets wider with the distance. On the
// head, `open` is how much of the room each point sees past the locs.
const studio = (sheltered: boolean) => (shader: Shader) => {
  Object.assign(shader.uniforms, lightUniforms)
  const swap = (text: string, from: string | RegExp, to: string) => {
    const next = text.replace(from, () => to)
    if (next === text) throw Error('The light of three.js has changed: ' + String(from).slice(0, 60))
    return next
  }
  let vertex = swap(shader.vertexShader, '#include <project_vertex>', /* glsl */`#include <project_vertex>
 vOpen = ${sheltered ? 'open' : '1.'}; vStudio = (modelMatrix * vec4(transformed, 1.)).xyz; vFacing = inverseTransformDirection(transformedNormal, viewMatrix);`)
  shader.vertexShader = `${sheltered ? 'attribute float open;\n' : ''}varying float vOpen;\nvarying vec3 vStudio, vFacing;\n${vertex}`
  // lights_fragment_begin is already written out in the skin, but not in the other materials.
  let text = shader.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin)
  text = swap(text, /getShadow\( directionalShadowMap\[ i \][^;]*vDirectionalShadowCoord\[ i \] \)/, 'keyShadow(vStudio, normalize(vFacing))')
  // The lights after the first one come from the other sides. Locs around a point take a part of them away.
  text = swap(text, /getDirectionalLightInfo\( directionalLight, directLight \);/, `getDirectionalLightInfo( directionalLight, directLight );
  #if UNROLLED_LOOP_INDEX > 0
  directLight.color *= mix(.3, 1., vOpen);
  #endif`)
  text = swap(text, '#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
 reflectedLight.indirectDiffuse *= mix(vec3(vOpen), vec3(1.), material.diffuseColor * .8); reflectedLight.indirectSpecular *= vOpen;`)
  shader.fragmentShader = `uniform vec3 uKeyFrom;\nvarying float vOpen;\nvarying vec3 vStudio, vFacing;\n${swap(text, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${softShadow}`)}`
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
  private head: Skin | null = null
  private tiles: object | null = null
  private readonly worker = new ScalpWorker({name: 'scalp'})
  private settings: Record<string, number> = {}
  private seed = 2026
  private day = 0
  private map: PoreMap | null = null
  private owners: {id: string; phase: Uint8Array}[] = []
  private lost: Lost[] = []
  private ticket = {pores: 0, pieces: 0}
  private done = {pores: 0, pieces: 0}
  onchange: (() => void) | null = null
  onpieces: ((pieces: Piece[]) => void) | null = null

  constructor() {
    for (const look of [this.piece]) this.shade(look)
    this.worker.onmessage = ({data}: MessageEvent) => {
      if (data.kind === 'patterns') {
        this.tiles = tilesOf(data.relief, data.pigment)
        this.piece.setTiles(this.tiles); this.head?.setTiles(this.tiles)
      } else {
        this.done[data.kind as 'pores' | 'pieces'] = data.ticket
        if (data.ticket !== this.ticket[data.kind as 'pores' | 'pieces']) return
        if (data.kind === 'pieces') this.onpieces?.(data.pieces)
        else { this.map = data.map; this.mark(); this.piece.setPores(this.map); this.head?.setPores(this.map) }
      }
      this.onchange?.()
    }
    this.ask({kind: 'patterns'})
  }
  private ask(message: ToScalp) { this.worker.postMessage(message) }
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
    this.settings = numbers(settings); this.seed = Number(settings.seed ?? 2026); this.day = Number(settings.ageDays ?? 0)
    this.unit.uGeometryToUnit.value.set(1 / width, 1 / depth)
    for (const look of [this.piece, this.tissue, this.roots, this.head]) look?.set(this.settings)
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

  askPieces(pieces: PieceAsk[]) { this.ask({kind: 'pieces', ticket: ++this.ticket.pieces, settings: this.settings, seed: this.seed, day: this.day, pieces}) }
  get settled() { return !!this.tiles && this.done.pores === this.ticket.pores && this.done.pieces === this.ticket.pieces }
  dispose() { this.worker.terminate(); for (const look of [this.piece, this.tissue, this.roots, this.head]) look?.dispose() }
}
