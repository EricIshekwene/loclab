// The scalp as the simulation moves it. The skin, its shadow and the root hairs
// all read the same two grids of movement, so they stay together.
import * as THREE from 'three'
import {layerOrder} from '../../lab/scalp/geometry.js'
import {rootMovement, scalpCoordinates, scalpMovement, scalpShiftAt} from '../../lab/scalp/shader-chunks.js'
import {scalpUniforms as makeUniforms, setMovement} from '../../lab/scalp/skin-material.js'
import type {Pose} from '@/sim/protocol'
import type {Label} from './scalp.worker'

type Values = {
  uScalpField0: THREE.IUniform<THREE.DataTexture>; uScalpField1: THREE.IUniform<THREE.DataTexture>
  uScalpBounds0: THREE.IUniform<THREE.Vector4>; uScalpBounds1: THREE.IUniform<THREE.Vector4>
  uCutMatrix: THREE.IUniform<THREE.Vector4>; uCutPlace: THREE.IUniform<THREE.Vector4>
  uGeometryToUnit: THREE.IUniform<THREE.Vector2>; uUnitToMm: THREE.IUniform<THREE.Vector2>
}
export const scalpUniforms = makeUniforms() as Values

// Null means that the skin is at rest.
export function setSkin(skin: Pose['skin']) { moved = skin?.levels ?? []; setMovement(scalpUniforms, moved) }
let moved: NonNullable<Pose['skin']>['levels'] = []
// Where the middle of a layer in a cut face is drawn now: skin, fat and galea go along with a pull, the bone stays. The same as
// `tissueShift` in lab/scalp/skin-material.js, for one point. `all` are the layers at that place, and `angles` gives `u` and `v` of a point.
export function layerNow({point, depthMm}: Label, all: Label[], angles: (point: number[]) => number[]) {
  const under = (layer: string) => all.reduce((sum, l) => layerOrder.indexOf(l.layer) <= layerOrder.indexOf(layer) ? sum + l.thicknessMm : sum, 0), galea = under('galea')
  const share = 1 - Math.min(1, Math.max(0, (depthMm - galea) / Math.max(.01, under('loose') - galea)))
  if (share <= 0 || !moved.some(Boolean)) return point
  const [u, v] = angles(point), reach = 1.2 * depthMm / 92, around = depthMm > .05 ? [0, 1, 2, 3, 4, 5].map(i => i * Math.PI / 3) : []
  const shifts = [[u, v], ...around.map(a => [u + reach * Math.cos(a), v + reach * Math.sin(a) / Math.max(.2, Math.cos(u))])].map(([p, q]) => scalpShiftAt(moved as object[], p, q) as number[])
  return point.map((x, k) => x + share * shifts.reduce((sum, s) => sum + s[k], 0) / shifts.length)
}
// The head is drawn stretched by its width and depth.
export function setHeadSize(width: number, depth: number) { scalpUniforms.uUnitToMm.value.set(width, depth) }

export const scalpShader = scalpCoordinates + scalpMovement + rootMovement
