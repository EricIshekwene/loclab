// The scalp as the simulation moves it. The skin, its shadow and the root hairs
// all read the same two grids of movement, so they stay together.
import * as THREE from 'three'
import {rootMovement, scalpCoordinates, scalpMovement} from '../../lab/scalp/shader-chunks.js'
import {scalpUniforms as makeUniforms, setMovement} from '../../lab/scalp/skin-material.js'
import type {Pose} from '@/sim/protocol'

type Values = {
  uScalpField0: THREE.IUniform<THREE.DataTexture>; uScalpField1: THREE.IUniform<THREE.DataTexture>
  uScalpBounds0: THREE.IUniform<THREE.Vector4>; uScalpBounds1: THREE.IUniform<THREE.Vector4>
  uCutMatrix: THREE.IUniform<THREE.Vector4>; uCutPlace: THREE.IUniform<THREE.Vector4>
  uGeometryToUnit: THREE.IUniform<THREE.Vector2>; uUnitToMm: THREE.IUniform<THREE.Vector2>
}
export const scalpUniforms = makeUniforms() as Values

// Null means that the skin is at rest.
export function setSkin(skin: Pose['skin']) { setMovement(scalpUniforms, skin?.levels ?? []) }
// The head is drawn stretched by its width and depth.
export function setHeadSize(width: number, depth: number) { scalpUniforms.uUnitToMm.value.set(width, depth) }

export const scalpShader = scalpCoordinates + scalpMovement + rootMovement
