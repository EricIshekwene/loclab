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
  // The same for the pieces of the wound and loose hairs, and for the rest of a root hair along a grown loc: 4 x number + kind, first point, number of points.
  parts: Uint32Array
  // Of a grown loc: how much of all its hairs is in here, and that the batches after
  // the first run from the middle of the loc to its surface, `layers` for each piece of it.
  share?: number
  layers?: number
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
  // Only for locs that are drawn from nothing but their own hairs, see lab/hair/drawing.js:
  // half width at every joint in mm, how fast light dies between the hairs in 1/mm, how far it
  // is along the loc to its end or to the end of its mat in mm, and whether a hair has others on
  // all sides there (1) or lies on the skin (0). Then the short side of a hair divided by its
  // long side. `spread` tells where the drawn hairs lie around every joint: from there to their
  // middle and half their width, along x, y and z.
  body?: {wide: Float32Array; dark: Float32Array; ahead?: Float32Array; full?: Float32Array; flat: number; spread?: Float32Array}
  // Only for a square of scalp with single hairs, see lab/square-drawing.js. For each hair its hole,
  // the way the skin looks there and one way across, four numbers each. And the square as a flat
  // place: its middle, the ways along, over and up, the height of its hair and its side in mm.
  plot?: {pores: Float32Array; p: number[]; along: number[]; over: number[]; up: number[]; tall: number; side: number}
  picture: {data: Uint8Array; width: number; height: number; end: number} | null
  shade: {left: number; top: number; width: number; height: number; data: Float32Array} | null
  openings: Openings | null
  stats: {time: Record<string, number>; ms: number; hairs: number; shown?: number; metres?: number; generated: number; drawn: number; freeEnds: number; longest: number}
}
