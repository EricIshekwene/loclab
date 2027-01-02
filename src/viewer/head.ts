// The head: its shape, its face and the fine hair on it.
import * as THREE from 'three'
import colorUrl from '../../lab/head/color.webp?url'
import normalUrl from '../../lab/head/normal.webp?url'
import faceUrl from '@/generated/face.bin?url'
import headUrl from '@/generated/head.bin?url'
import sightUrl from '@/generated/sight.bin?url'
import {scalpCoordinates, scalpMovement} from '#lab/scalp/shader-chunks.js'
import {shelter} from './guides'
import {scalpUniforms} from './scalp'
import {joined} from '#lab/head/foot.js'
import type {Skins} from './skin'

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

// Even skin in the picture of the face, as linear colour: its middle value.
const plain = [.191, .0612, .0382]

export async function loadHead(skins: Skins, anisotropy: number) {
  const [shape, sight, face, color, normal] = await Promise.all([load(headUrl), load(sightUrl), load(faceUrl), picture(colorUrl, true, anisotropy), picture(normalUrl, false, anisotropy)])
  // The head, behind it the foot that it stands on, and the triangles of the head that go for it.
  let at = 0
  const floats = (n: number) => { const a = new Float32Array(shape, at, n); at += 4 * n; return a }
  const mesh = () => {
    const [points, corners] = new Uint32Array(shape, at, 2); at += 8
    const place = floats(3 * points), normal = floats(3 * points), uv = floats(2 * points), index = new Uint16Array(shape, at, corners)
    at += 4 * Math.ceil(corners / 2)
    return {place, normal, at: uv, index}
  }
  const bust = mesh(), foot = mesh(), [gone] = new Uint32Array(shape, at, 1), all = joined(bust, {...foot, gone: new Uint16Array(shape, at + 4, gone)}), points = all.place.length / 3, g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(all.place, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(all.normal, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(all.at, 2))
  g.setIndex(new THREE.BufferAttribute(all.index, 1))
  g.setAttribute('open', new THREE.BufferAttribute(new Uint8Array(points).fill(255), 1, true))
  // What each point sees past the head itself, see lab/scalp/sight.js.
  if (sight.byteLength !== 12 * points) throw Error('The head could not be loaded completely.')
  const seen = new THREE.InterleavedBuffer(new Int8Array(sight), 12)
  for (const [i, name] of ['sightA', 'sightB', 'sightC'].entries()) g.setAttribute(name, new THREE.InterleavedBufferAttribute(seen, 4, 4 * i, true))
  g.computeBoundingBox(); g.computeBoundingSphere()
  const skin = skins.forHead(color, normal, plain), head = new THREE.Mesh(g, skin.material)
  head.name = 'Head'; head.castShadow = head.receiveShadow = true; head.customDepthMaterial = skin.depthMaterial
  head.add(faceHair(face))
  return head
}

// The soft shade that the hair above it leaves on the skin.
export function shelterHead(head: THREE.Mesh, lines: Float32Array[], radii: number[]) {
  const {position, normal, open} = head.geometry.attributes as Record<string, THREE.BufferAttribute>
  shelter(position.array, normal.array, lines, radii, open.array as Uint8Array)
  open.needsUpdate = true
}

// Brows, upper lashes and the fine hair on cheeks and chin, as thin lines. They go along with the skin that they stand in.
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
  const look = new THREE.LineBasicMaterial({vertexColors: true, transparent: true, depthWrite: false}), lines = new THREE.LineSegments(g, look)
  look.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, scalpUniforms)
    shader.vertexShader = 'uniform vec2 uUnitToMm;\n' + scalpCoordinates + scalpMovement + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + scalpShiftAbout(position) / vec3(uUnitToMm, 1.);')
  }
  look.customProgramCacheKey = () => 'face-hair'
  lines.name = 'Brows, lashes and fine hair'
  lines.raycast = () => {}
  lines.renderOrder = 1
  return lines
}
