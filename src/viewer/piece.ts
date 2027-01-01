// The pieces of scalp in the view of two locs: skin on top, then all layers
// down to the bone in the cut faces, with the roots that lie in them.
import * as THREE from 'three'
import type {Settings} from '@/sim/protocol'
import {Hull} from './hull'
import type {Label, Piece} from './scalp.worker'
import type {Openings} from './section'
import {bufferGeometry, some, type Skins} from './skin'

export interface Ground {id: string; box: number[]; openings: Openings | null}

const close = (a: number, b: number) => Math.abs(a - b) < 1e-6
// Which sides of a section have no neighbour: front, larger u, back, smaller u.
function openSides(box: number[], all: number[][]) {
  const [u, v, w, h] = box, half = [Math.abs(w) / 2, Math.abs(h) / 2]
  return [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([x, y]) => !all.some(o => {
    if (o === box) return false
    const [p, q] = [Math.abs(o[2]) / 2, Math.abs(o[3]) / 2]
    return x ? close(u + x * half[0], o[0] - x * p) && Math.abs(v - o[1]) < half[1] + q - 1e-6 : close(v + y * half[1], o[1] - y * q) && Math.abs(u - o[0]) < half[0] + p - 1e-6
  }))
}

export class Pieces {
  readonly group = new THREE.Group()
  labels: Label[][] = []
  // How far the scalp reaches in every direction, for the camera.
  hull: Hull | null = null
  // From the skin to the lower side of the bone in mm, once it is known.
  get thickness() { return Math.max(0, ...this.labels.map(list => list.reduce((sum, l) => sum + l.thicknessMm, 0))) }
  // Pieces of another place or size have been asked for, and are still on the way.
  waits = false
  private place = ''
  private made = ''
  private readonly looks: Skins

  constructor(looks: Skins) { this.looks = looks; looks.onpieces = pieces => this.take(pieces) }

  // `single`: hairs stand on it one by one, in the holes of the head as the simulator counts them.
  show(grounds: Ground[], settings: Settings, single = false) {
    const refine = !single && !!settings.coherentRoots && Number(settings.wearDays) > 0, width = Number(settings.width ?? 1), depth = Number(settings.depth ?? 1)
    const look = Object.entries(settings).filter(([key]) => key.startsWith('scalp.')), key = JSON.stringify([grounds.map(({id, box, openings: o}) => [id, box, o?.count ?? 0, o?.position[0] ?? 0, o?.phase.reduce((all, x) => Math.imul(all, 31) + x | 0, 7) ?? 0]), refine, width, depth, settings.seed, settings.ageDays, look])
    if (key === this.made) return
    this.made = key
    const boxes = grounds.map(g => g.box), place = JSON.stringify(boxes)
    this.waits ||= place !== this.place; this.place = place
    this.looks.askPieces(grounds.map(({box, openings}) => ({box, openings, open: openSides(box, boxes), refine, width, depth})), single)
  }
  private take(pieces: Piece[]) {
    this.clear()
    this.waits = false
    const {piece, tissue, roots} = this.looks
    const add = (arrays: object, {material, depthMaterial}: {material: THREE.Material; depthMaterial: THREE.Material}, name: string) => {
      const mesh = new THREE.Mesh(bufferGeometry(arrays), material)
      mesh.name = name; mesh.customDepthMaterial = depthMaterial; mesh.castShadow = mesh.receiveShadow = true
      this.group.add(mesh)
      return mesh
    }
    for (const p of pieces) {
      add(p.skin, piece, 'Skin')
      add(p.tissue, tissue, 'Cut layers')
      if (some(p.roots)) add(p.roots, roots, 'Roots').raycast = () => {}
    }
    const solid = this.group.children.filter(o => o.name !== 'Roots') as THREE.Mesh[], box = new THREE.Box3()
    for (const {geometry} of solid) { geometry.computeBoundingBox(); box.union(geometry.boundingBox!) }
    const {x, y, z} = box.getCenter(new THREE.Vector3())
    this.hull = solid.length ? new Hull(x, y, z, box.getSize(new THREE.Vector3()).length() / 2) : null
    for (const {geometry} of solid) this.hull!.add(geometry)
    this.labels = pieces.map(p => p.labels)
    // The roots move like the layers they stand in.
    const middle = pieces[0]?.tissue as {near: Float32Array; far: Float32Array} | undefined
    if (middle) roots.setDepths(middle.near[3], middle.far[0])
  }
  clear() { for (const o of this.group.children) (o as THREE.Mesh).geometry.dispose(); this.group.clear(); this.labels = []; this.hull = null }
}
