// The drawing of one loc at one level of detail, as lab/section.js builds it.
import type {Level} from '@/sim/protocol'

export interface PackedHairs {
  pack: Uint32Array
  place: Float32Array | null
  exact: boolean
  index: Uint16Array | Uint32Array
  cuts: Uint32Array
  batches: number
  // First point and number of points of each root hair.
  slots: Uint32Array
  // The same for the pieces of the wound and loose hairs: 4 x number + kind, first point, number of points.
  parts: Uint32Array
  points: number
  hairs: number
  joints: number
  low: [number, number, number]
  size: [number, number, number]
}
// Where the root hairs come out of the skin, see lab/scalp/openings.js. In mm of
// the head as it is drawn; `u` and `v` are the angles on the plain head.
export interface Openings {
  count: number
  u: Float32Array
  v: Float32Array
  position: Float32Array
  exit: Float32Array
  wide: Float32Array
  thin: Float32Array
  phase: Uint8Array
}
export interface Section {
  id: string
  level: Level
  strands: PackedHairs
  core: {place: Float32Array; normal: Int8Array; at: Float32Array; colour: Uint8Array; index: Uint16Array | Uint32Array}
  picture: {data: Uint8Array; width: number; height: number; end: number} | null
  shade: {left: number; top: number; width: number; height: number; data: Float32Array} | null
  openings: Openings | null
  stats: {time: Record<string, number>; ms: number; hairs: number; generated: number; drawn: number; freeEnds: number; longest: number}
}
