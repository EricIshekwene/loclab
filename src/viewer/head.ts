// The head and the cut-out piece of scalp.
import * as THREE from 'three'
import colorUrl from '../../lab/head/color.webp?url'
import normalUrl from '../../lab/head/normal.webp?url'
import {grid, surface} from '../../lab/grid.js'
import type {Settings} from '@/sim/protocol'
import faceUrl from '@/generated/face.bin?url'
import headUrl from '@/generated/head.bin?url'
import {shelter} from './guides'
import {patchMaterial, skinMaterial, skinShadowMaterial} from './skin'

const load = async (url: string) => {
  const r = await fetch(url)
  if (!r.ok) throw Error('The head could not be loaded.')
  return r.arrayBuffer()
}
async function picture(url: string, color: boolean, anisotropy: number) {
  // Decoded off the page's own thread.
  const bitmap = await createImageBitmap(await (await fetch(url)).blob(), {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})
  const t = new THREE.Texture(bitmap)
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = anisotropy
  if (color) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

export async function loadHead(anisotropy: number) {
  const [shape, face, color, normal] = await Promise.all([load(headUrl), load(faceUrl), picture(colorUrl, true, anisotropy), picture(normalUrl, false, anisotropy)])
  const [points, corners] = new Uint32Array(shape, 0, 2)
  let at = 8
  const floats = (n: number) => { const a = new Float32Array(shape, at, n); at += 4 * n; return a }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(floats(3 * points), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(floats(3 * points), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(floats(2 * points), 2))
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(shape, at, corners), 1))
  g.setAttribute('open', new THREE.BufferAttribute(new Uint8Array(points).fill(255), 1, true))
  g.computeBoundingBox(); g.computeBoundingSphere()
  const head = new THREE.Mesh(g, skinMaterial(color, normal))
  head.name = 'Head'; head.castShadow = true; head.customDepthMaterial = skinShadowMaterial()
  head.add(faceHair(face))
  return head
}

// The soft shade that the hair above it leaves on the skin.
export function shelterHead(head: THREE.Mesh, lines: Float32Array[], radii: number[]) {
  const {position, normal, open} = head.geometry.attributes as Record<string, THREE.BufferAttribute>
  shelter(position.array, normal.array, lines, radii, open.array as Uint8Array)
  open.needsUpdate = true
}

// Brows, upper lashes and the fine hair on cheeks and chin, as thin lines.
function faceHair(buffer: ArrayBuffer) {
  // Per group: number of hairs, points per hair and how opaque they are per mm.
  const groups = [[1280, 6, 4.25], [204, 5, 7.75], [3410, 2, 3.70]], total = groups.reduce((n, [count, size]) => n + count * size, 0)
  if (buffer.byteLength !== 7 * total) throw Error('The head could not be loaded completely.')
  const packed = new Int16Array(buffer, 0, 3 * total), thick = new Uint8Array(buffer, 6 * total, total)
  const xyz = Float32Array.from(packed, v => v / 128), rgba = new Float32Array(4 * total), index: number[] = []
  let i = 0
  for (const [count, size, dense] of groups) for (let k = 0; k < count; k++) for (let j = 0; j < size; j++, i++) {
    rgba.set([.009, .005, .003, Math.min(.5, thick[i] / 2048 * dense)], 4 * i)
    if (j) index.push(i - 1, i)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(xyz, 3))
  g.setAttribute('color', new THREE.BufferAttribute(rgba, 4))
  g.setIndex(index)
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, depthWrite: false}))
  lines.name = 'Brows, lashes and fine hair'
  lines.raycast = () => {}
  lines.renderOrder = 1
  return lines
}

// The scalp under the two chosen sections, 2.5 mm thick, with a cut edge
// where no neighbour continues it.
export class Patch {
  readonly group = new THREE.Group()
  private readonly skin = patchMaterial()
  private readonly shadow = skinShadowMaterial()
  private made = ''

  show(boxes: number[][], settings: Settings) {
    const refine = !!settings.coherentRoots && Number(settings.wearDays) > 0, key = JSON.stringify([boxes, refine])
    if (key === this.made) return
    this.made = key
    this.clear()
    for (const box of boxes) this.group.add(this.piece(box, boxes, refine))
  }
  private piece(box: number[], all: number[][], refine: boolean) {
    const [u, v, w, d] = box, n = 25, top = grid(box, n, refine) as number[][]
    const place = top.flat(), at: number[] = [], index: number[] = [], normals: THREE.Vector3[] = [], cuts: number[][] = []
    const normal = (x: number, y: number) => surface(x + .007, y, refine).sub(surface(x - .007, y, refine))
      .cross(surface(x, y + .007, refine).sub(surface(x, y - .007, refine))).normalize()
    for (let k = 0; k < n * n; k++) {
      const x = k % n, y = Math.floor(k / n), a = u + (x / (n - 1) - .5) * w, b = v + (y / (n - 1) - .5) * d, out = normal(a, b)
      normals.push(out)
      place.push(...new THREE.Vector3(...top[k] as [number, number, number]).addScaledVector(out, -2.5).toArray())
      at.push(a * 6, b * 6)
      const m = n * n
      if (x < n - 1 && y < n - 1) index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n, k + m, k + m + n, k + m + 1, k + m + 1, k + m + n, k + m + n + 1)
      for (const t of [(x === 0 || x === n - 1) && y < n - 1 ? n : 0, (y === 0 || y === n - 1) && x < n - 1 ? 1 : 0]) {
        if (!t) continue
        const mx = a + (t === 1 ? w / 48 : 0), my = b + (t === n ? d / 48 : 0)
        if (all.some(o => o !== box && Math.abs(mx - o[0]) <= Math.abs(o[2]) / 2 + 1e-7 && Math.abs(my - o[1]) <= o[3] / 2 + 1e-7)) continue
        cuts.push([k, k + t])
      }
    }
    if (w < 0) index.reverse()
    at.push(...at)
    const point = (k: number) => new THREE.Vector3().fromArray(place, 3 * k), middle = point((n * n - 1) / 2)
    for (const [k, t] of cuts) {
      const j = place.length / 3, along = point(t).sub(point(k)), down = point(k + n * n).sub(point(k)), out = point(k).sub(middle)
      for (const l of [k, t, k + n * n, t + n * n]) place.push(...place.slice(3 * l, 3 * l + 3))
      at.push(0, 0, .04, 0, 0, .11, .04, .11)
      // Every cut side faces outwards. One that faces inwards would lie in its own shadow.
      index.push(...along.cross(down).dot(out) > 0 ? [j, j + 1, j + 2, j + 1, j + 3, j + 2] : [j, j + 2, j + 1, j + 1, j + 2, j + 3])
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(index)
    g.computeVertexNormals()
    g.setAttribute('upper', new THREE.BufferAttribute(new Float32Array(place.length / 3).fill(1, 0, n * n), 1))
    g.setAttribute('open', new THREE.BufferAttribute(new Uint8Array(place.length / 3).fill(255), 1, true))
    normals.forEach((p, k) => g.attributes.normal.setXYZ(k, p.x, p.y, p.z))
    const mesh = new THREE.Mesh(g, this.skin)
    mesh.castShadow = true; mesh.customDepthMaterial = this.shadow
    return mesh
  }
  clear() { for (const o of this.group.children) (o as THREE.Mesh).geometry.dispose(); this.group.clear() }
}
