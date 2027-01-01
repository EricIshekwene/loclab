// The window in the scalp of the whole head: the skin is taken out at one place, so that
// the layers down to the bone and the roots in them can be seen. Its shape comes from
// lab/scalp/window.js. Nothing of it exists while it is closed.
import * as THREE from 'three'
import {setOpening} from '../../lab/scalp/skin-material.js'
import {hangsOver, reachesSection} from '../../lab/scalp/window.js'
import type {Settings} from '@/sim/protocol'
import {shelter} from './guides'
import type {Cut, HairLayer} from './hair'
import {scalpUniforms} from './scalp'
import type {Label, Window} from './scalp.worker'
import type {Openings} from './section'
import {bufferGeometry, some, type Skins} from './skin'

// `u` and `v` are the angles on the plain head, see `scalpUV` in lab/scalp/shader-chunks.js.
// `toward` is the side that the window opens to, in the frame of the head, and `id` the loc
// over it, if there is one.
export interface Place {u: number; v: number; sideMm: number; toward: number[]; id?: string}
export interface Near {id: string; box: number[]; openings: Openings}

const one = new THREE.Vector3(1, 1, 1)

export class ScalpWindow {
  readonly group = new THREE.Group()
  labels: Label[] = []
  // The middle of the cut face on the skin, the way out of the skin there and the side it opens to.
  view: Window['view'] | null = null
  // The hairs whose skin is gone, by loc.
  onhairs: ((gone: Window['gone']) => void) | null = null
  // The mesh of the head, which knows what each of its points sees past the head itself.
  head: THREE.Mesh | null = null
  // Another place has been asked for, and its shape is still on the way.
  waits = false
  private place: Place | null = null
  private made = ''
  private readonly looks: Skins

  constructor(looks: Skins) { this.looks = looks; looks.onwindow = window => this.take(window) }
  get open() { return this.place }

  // `near` gives the holes of every loc that has been drawn.
  show(place: Place | null, settings: Settings, near: () => Near[]) {
    this.place = place
    if (!place) { if (this.made) { this.made = ''; this.looks.askWindow(null); this.clear() } return }
    const {u, v, sideMm, toward} = place, center = [u, v], sections = near().filter(s => (reachesSection as (box: number[], center: number[], side: number) => boolean)(s.box, center, sideMm))
    const refine = !!settings.coherentRoots && Number(settings.wearDays) > 0, width = Number(settings.width ?? 1), depth = Number(settings.depth ?? 1)
    const key = JSON.stringify([place, refine, width, depth, settings.seed, settings.ageDays, Object.entries(settings).filter(([name]) => name.startsWith('scalp.')),
      sections.map(({id, openings: o}) => [id, o.count, o.position[0], o.position[1], o.phase.reduce((all, x) => Math.imul(all, 31) + x | 0, 7)])])
    if (key === this.made) return
    this.made = key; this.waits = true
    this.looks.askWindow({center, toward, sideMm, under: !!place.id, refine, width, depth, sections})
  }
  private take(window: Window) {
    this.clear()
    const {tissue, roots} = this.looks.window, seen = this.seenFrom(window.view.point)
    const add = (arrays: object, {material, depthMaterial}: {material: THREE.Material; depthMaterial: THREE.Material}, name: string) => {
      const mesh = new THREE.Mesh(bufferGeometry(arrays), material), {light} = arrays as {light: Float32Array}, g = mesh.geometry
      g.userData.light = light
      g.setAttribute('open', new THREE.BufferAttribute(Uint8Array.from(light, x => 255 * Math.min(1, x)), 1, true))
      for (const [name, four] of seen) g.setAttribute(name, new THREE.BufferAttribute(Int8Array.from({length: 4 * light.length}, (_, i) => four[i % 4]), 4, true))
      mesh.name = name; mesh.customDepthMaterial = depthMaterial; mesh.castShadow = mesh.receiveShadow = true
      this.group.add(mesh)
      return mesh
    }
    add(window.tissue, tissue, 'Cut layers')
    // Before the hairs around have arrived no root may stand in the cut face.
    if (some(window.roots)) add(window.roots, roots, 'Roots').raycast = () => {}
    // The roots move like the layers they stand in.
    const {near, far} = window.tissue as unknown as {near: Float32Array; far: Float32Array}
    roots.setDepths(near[3], far[0])
    this.labels = window.labels; this.view = window.view
    setOpening(scalpUniforms, window.opening)
    this.onhairs?.(window.gone)
  }
  // Corners of the window on the skin and on its floor, and the root of the loc over it.
  corners() {
    const {view} = this
    if (!view) return []
    const {point, normal: n, toward: t, halfWidth, reach} = view, a = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], floor = this.labels.reduce((sum, l) => sum + (l.layer === 'skull' ? 0 : l.thicknessMm), 0)
    return [...[[1, 0, 0], [-1, 0, 0], [1, 1, 0], [-1, 1, 0], [1, 0, -1], [-1, 0, -1], [1, 1, -1], [-1, 1, -1]].map(([x, y, z]) => [x * halfWidth, y * reach, z * floor]), [0, 0, 6]]
      .map(([x, y, z]) => point.map((p, k) => p + x * a[k] + y * t[k] + z * n[k]))
  }
  // What the nearest point of the head sees past the head, as the numbers of `loadHead`.
  private seenFrom([x, y, z]: number[]): [string, number[]][] {
    const g = this.head?.geometry, place = g?.getAttribute('position'), wide = this.head?.parent?.scale ?? one
    let best = 0, least = Infinity
    if (place) for (let i = 0; i < place.count; i++) {
      const d = (place.getX(i) * wide.x - x) ** 2 + (8 + (place.getY(i) - 8) * wide.y - y) ** 2 + (place.getZ(i) - z) ** 2
      if (d < least) { least = d; best = i }
    }
    return ['sightA', 'sightB', 'sightC'].map((name, k) => {
      const at = g?.getAttribute(name) as THREE.InterleavedBufferAttribute | undefined
      return [name, at ? Array.from({length: 4}, (_, i) => at.data.array[at.data.stride * best + at.offset + i]) : k ? [0, 0, 0, 0] : [127, 0, 0, 0]]
    })
  }
  // A small piece of each of its looks, for the graphics to make the programs before the first window opens.
  samples() { return Object.values(this.looks.window).flatMap(({material, depthMaterial}) => [material, depthMaterial].map(look => new THREE.Mesh(new THREE.BufferGeometry(), look))) }
  // How much of each loc is shown, so that none hangs in front of the window.
  cuts(locs: HairLayer['locs']) {
    const cuts = new Map<string, Cut>()
    if (this.view) for (const {id, live, info} of locs) {
      const to = (hangsOver as (line: Float32Array, radius: number, view: Window['view'], own: boolean) => number)(live, info.radius, this.view, id === this.place?.id)
      if (to < info.length) cuts.set(id, [0, to])
    }
    return cuts
  }
  // The soft shade of the locs over the window.
  shade(lines: Float32Array[], radii: number[]) {
    for (const o of this.group.children) {
      const {position, normal, open} = (o as THREE.Mesh).geometry.attributes as Record<string, THREE.BufferAttribute>, light = (o as THREE.Mesh).geometry.userData.light as Float32Array, out = open.array as Uint8Array
      shelter(position.array, normal.array, lines, radii, out)
      for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, light[i])
      open.needsUpdate = true
    }
  }
  private clear() {
    for (const o of this.group.children) (o as THREE.Mesh).geometry.dispose()
    this.group.clear(); this.labels = []; this.view = null; this.waits = false
    setOpening(scalpUniforms, null)
    this.onhairs?.([])
  }
}
