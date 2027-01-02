// The scalp as the simulation moves it. The skin, its shadow and the root hairs
// all read the same two grids of movement, so they stay together.
import * as THREE from 'three'
import {beside, movementAt} from '../../lab/scalp/chart.js'
import {layerOrder} from '../../lab/scalp/geometry.js'
import {rootMovement, scalpCoordinates, scalpMovement} from '../../lab/scalp/shader-chunks.js'
import {scalpUniforms as makeUniforms, setMovement} from '../../lab/scalp/skin-material.js'
import type {Pose} from '@/sim/protocol'
import type {Label} from './scalp.worker'

type Values = {
  uScalpField0: THREE.IUniform<THREE.DataTexture>; uScalpField1: THREE.IUniform<THREE.DataTexture>
  uScalpHalf: THREE.IUniform<THREE.Vector2>; uScalpFrame: THREE.IUniform<THREE.Matrix3>
  uCutMatrix: THREE.IUniform<THREE.Vector4>; uCutPlace: THREE.IUniform<THREE.Vector4>
  uGeometryToUnit: THREE.IUniform<THREE.Vector2>; uUnitToMm: THREE.IUniform<THREE.Vector2>
}
export const scalpUniforms = makeUniforms() as Values

// Null means that the skin is at rest.
export function setSkin(skin: Pose['skin']) { moved = skin?.levels ?? []; setMovement(scalpUniforms, moved) }
let moved: NonNullable<Pose['skin']>['levels'] = []
// Where the middle of a layer in a cut face is drawn now: skin, fat and galea go along with a pull, the bone stays. The same as
// `tissueShift` in lab/scalp/skin-material.js, for one point. `all` are the layers at that place.
export function layerNow({point, depthMm}: Label, all: Label[]) {
  const under = (layer: string) => all.reduce((sum, l) => layerOrder.indexOf(l.layer) <= layerOrder.indexOf(layer) ? sum + l.thicknessMm : sum, 0), galea = under('galea')
  const share = 1 - Math.min(1, Math.max(0, (depthMm - galea) / Math.max(.01, under('loose') - galea)))
  if (share <= 0 || !moved.some(Boolean)) return point
  const {x, y} = scalpUniforms.uUnitToMm.value, from = [point[0] / x, (point[1] - 8) / y, point[2] - 53], far = Math.hypot(...from), e = from.map(a => a / far), [a, b] = beside(e) as number[][]
  const reach = 1.2 * depthMm / 92, around = depthMm > .05 ? [0, 1, 2, 3, 4, 5].map(i => i * Math.PI / 3) : []
  const shifts = [e, ...around.map(t => e.map((c, k) => c + reach * (Math.cos(t) * a[k] + Math.sin(t) * b[k])))].map(([p, q, r]) => movementAt(moved as object[], p, q, r, [0, 0, 0, 0]) as number[])
  return point.map((x, k) => x + share * shifts.reduce((sum, s) => sum + s[k], 0) / shifts.length)
}
// The head is drawn stretched by its width and depth.
export function setHeadSize(width: number, depth: number) { scalpUniforms.uUnitToMm.value.set(width, depth) }

export const scalpShader = scalpCoordinates + scalpMovement + rootMovement
