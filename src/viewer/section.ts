// The drawing of one loc at one level of detail, as lab/section.js builds it.
import type {Level} from '@/sim/protocol'

export interface PackedHairs {
  pack: Uint32Array
  place: Float32Array | null
  exact: boolean
  index: Uint16Array | Uint32Array
  cuts: Uint32Array
  batches: number
  slots: Uint32Array
  points: number
  hairs: number
  joints: number
  low: [number, number, number]
  size: [number, number, number]
}
export interface Section {
  id: string
  level: Level
  share: number
  strands: PackedHairs
  core: {place: Float32Array; normal: Int8Array; at: Float32Array; colour: Uint8Array; index: Uint16Array | Uint32Array}
  picture: {data: Uint8Array; width: number; height: number; end: number} | null
  shade: {left: number; top: number; width: number; height: number; data: Float32Array} | null
  stats: {time: Record<string, number>; ms: number; hairs: number; generated: number; drawn: number; freeEnds: number; longest: number}
}
