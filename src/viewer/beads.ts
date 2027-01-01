// Beads, cuffs and rings on the locs. Where they sit and how big they are comes
// with each loc (lab/hair/beads.js). They go along with its middle line.
import * as THREE from 'three'
import type {Row} from '@/sim/protocol'
import {layers} from './hair'

type Bead = NonNullable<Row['beads']>[number]

// A cuff around the y axis: smooth inside, with rounded edges.
function cuff({inner, outer, long}: Bead) {
  const edge = Math.min(.35 * (outer - inner), .35 * long, .6), half = long / 2, points = [new THREE.Vector2(inner, -half), new THREE.Vector2(outer - edge, -half)]
  for (let i = 1; i < 5; i++) { const a = i / 5 * Math.PI / 2; points.push(new THREE.Vector2(outer - edge + edge * Math.sin(a), -half + edge - edge * Math.cos(a))) }
  const upper = points.slice(1).reverse().map(p => new THREE.Vector2(p.x, -p.y))
  return new THREE.LatheGeometry([...points, ...upper, new THREE.Vector2(inner, half), new THREE.Vector2(inner, -half)], 40)
}

export class Beads {
  readonly group = new THREE.Group()
  private readonly metal = new THREE.MeshStandardMaterial({color: 0xc99a4b, metalness: .45, roughness: .38, side: THREE.DoubleSide})
  private placed: {mesh: THREE.Mesh; row: number; at: number}[] = []
  private readonly up = new THREE.Vector3(0, 1, 0)
  private readonly way = new THREE.Vector3()

  get count() { return this.placed.length }

  set(rows: Row[]) {
    for (const {mesh} of this.placed) { mesh.geometry.dispose(); this.group.remove(mesh) }
    this.placed = rows.flatMap((r, row) => (r.beads ?? []).map(b => {
      const mesh = new THREE.Mesh(cuff(b), this.metal)
      mesh.layers.set(layers.solid)
      mesh.castShadow = mesh.receiveShadow = true
      this.group.add(mesh)
      return {mesh, row, at: b.at}
    }))
  }
  // `live` = the points of the middle line of each loc as it hangs now, one after another.
  place(locs: {live: Float32Array}[]) {
    for (const {mesh, row, at} of this.placed) {
      const p = locs[row]?.live, n = (p?.length ?? 0) / 3
      mesh.visible = n > 1
      if (n < 2) continue
      let left = at, i = 1, step = 0
      for (; ; i++) {
        this.way.set(p[3 * i] - p[3 * i - 3], p[3 * i + 1] - p[3 * i - 2], p[3 * i + 2] - p[3 * i - 1])
        step = this.way.length()
        if (left <= step || i === n - 1) break
        left -= step
      }
      mesh.position.set(p[3 * i - 3], p[3 * i - 2], p[3 * i - 1]).addScaledVector(this.way, step ? Math.min(1, Math.max(0, left / step)) : 0)
      mesh.quaternion.setFromUnitVectors(this.up, this.way.normalize())
    }
  }
  dispose() { this.set([]); this.metal.dispose() }
}
