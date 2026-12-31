// Work for the scalp that takes too long for the page's own thread: the
// patterns of the skin, the map of all openings, and the pieces of scalp with
// their cut layers and roots.
import * as geometry from '../../lab/scalp/geometry.js'
import * as follicle from '../../lab/scalp/follicle.js'
import {scalpPoint, tissueAt} from '../../lab/scalp/regions.js'
import {surfaceGuard} from '../../lab/skin-correction.js'
import {holesAt} from '../../lab/hair/grown.js'
import type {Settings} from '@/sim/protocol'
import type {Openings} from './section'

type Arrays = Record<string, unknown>
export interface Pattern {data: Uint8Array; size: number}
export interface PoreMap {index: Uint8Array; hairs: Float32Array; place: Uint32Array[]}
export interface Label {layer: string; title: string; words: string; thicknessMm: number; depthMm: number; point: number[]}
export interface Piece {tissue: Arrays; skin: Arrays; roots: Arrays | null; labels: Label[]; skipped: number}
// The comments in lab/scalp only say "object", so the types are given here.
const {block, pigmentTile, poreMap, reliefTile} = geometry as unknown as {
  block(options: object): Piece; pigmentTile(size: number): Pattern; reliefTile(size: number): Pattern; poreMap(options: {sets: Openings[]}): PoreMap
}
const {folliclePath, rootRecords} = follicle as unknown as {
  folliclePath: unknown
  rootRecords(options: object): {count: number; position: Float64Array; u: Float64Array; v: Float64Array; phase: Uint8Array}
}

export interface PieceAsk {box: number[]; open: boolean[]; refine: boolean; width: number; depth: number; openings: Openings | null}
export type ToScalp =
  | {kind: 'patterns'}
  | {kind: 'pores'; ticket: number; sets: Openings[]}
  // `whole`: all settings of a case whose holes belong to the head, see `holesAt` in lab/hair/grown.js.
  | {kind: 'pieces'; ticket: number; settings: Record<string, number>; whole: Settings | null; seed: number; day: number; pieces: PieceAsk[]}

const buffers = (...parts: (Arrays | null)[]) => parts.flatMap(p => Object.values(p ?? {}).filter(x => ArrayBuffer.isView(x)).map(x => (x as Float32Array).buffer as ArrayBuffer))
const send = postMessage as (message: unknown, options: {transfer: Transferable[]}) => void

// One piece of scalp in millimetres of the head as it is drawn.
function piece({box, open, refine, width, depth, openings}: PieceAsk, settings: Record<string, number>, whole: Settings | null, seed: number, day: number): Piece {
  const surface = (u: number, v: number, out: number[]) => {
    scalpPoint(u, v, out)
    if (refine) { const more = surfaceGuard(u, v); out[0] += more * Math.sin(u); out[1] += more * Math.sin(v) * Math.cos(u); out[2] += more * Math.cos(v) * Math.cos(u) }
    out[0] *= width; out[1] = 8 + (out[1] - 8) * depth
    return out
  }
  let records: ReturnType<typeof rootRecords> | null = null
  if (openings?.count) {
    // The same roots that the simulator pulls at, under the openings of the drawn hairs.
    const {count, phase} = openings
    if (whole) records = holesAt(box, whole, {day, refine, phaseOf: (k: number) => phase[k] === 4 ? 2 : phase[k]}) as ReturnType<typeof rootRecords>
    // For a moment the openings can still be those of the case before.
    if (records?.count !== count) records = rootRecords({slot: {box}, count, settings, width, depth, seed, day})
    records.position.set(openings.position); records.u.set(openings.u); records.v.set(openings.v)
    for (let k = 0; k < openings.count; k++) if (openings.phase[k] === 4) records.phase[k] = 4
  }
  return block({surface, tissueAt, settings, box, open, records, path: records ? folliclePath : null, seed})
}

onmessage = ({data}: MessageEvent<ToScalp>) => {
  if (data.kind === 'patterns') {
    const relief = reliefTile(1024), pigment = pigmentTile(1024)
    send({kind: 'patterns', relief, pigment}, {transfer: [relief.data.buffer, pigment.data.buffer] as ArrayBuffer[]})
  } else if (data.kind === 'pores') {
    const map = poreMap({sets: data.sets})
    send({kind: 'pores', ticket: data.ticket, map}, {transfer: [...buffers(map as unknown as Arrays), ...map.place.map(p => p.buffer as ArrayBuffer)]})
  } else {
    const pieces = data.pieces.map(p => piece(p, data.settings, data.whole, data.seed, data.day))
    send({kind: 'pieces', ticket: data.ticket, pieces}, {transfer: pieces.flatMap(p => buffers(p.tissue, p.skin, p.roots))})
  }
}
