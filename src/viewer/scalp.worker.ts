// Work for the scalp that takes too long for the page's own thread: the
// patterns of the skin, the map of all openings, and the pieces of scalp with
// their cut layers and roots.
import * as geometry from '../../lab/scalp/geometry.js'
import * as follicle from '../../lab/scalp/follicle.js'
import {scalpPoint, tissueAt} from '../../lab/scalp/regions.js'
import {openWindow} from '../../lab/scalp/window.js'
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
const {block, glandSeed, pigmentTile, poreMap, reliefTile} = geometry as unknown as {
  block(options: object): Piece; glandSeed(box: number[], seed: number): number; pigmentTile(size: number): Pattern; reliefTile(size: number): Pattern; poreMap(options: {sets: Openings[]}): PoreMap
}
type Records = {count: number; position: Float64Array; u: Float64Array; v: Float64Array; phase: Uint8Array}
const {folliclePath, rootRecords} = follicle as unknown as {folliclePath: unknown; rootRecords(options: object): Records}
const cutWindow = openWindow as unknown as (options: object) => Window

// A window in the scalp of the whole head, see lab/scalp/window.js.
export interface Opening {center: number[]; matrix: number[]; halfWidth: number; depth: number}
export interface Window {
  tissue: Arrays; roots: Arrays | null; labels: Label[]; opening: Opening; skipped: number
  gone: {id: string; serials: Uint32Array}[]; view: {point: number[]; normal: number[]; toward: number[]; halfWidth: number; reach: number}
}
// `under`: a loc stands at `center`.
export interface WindowAsk {center: number[]; toward: number[]; sideMm: number; under: boolean; refine: boolean; width: number; depth: number; sections: {id: string; box: number[]; openings: Openings}[]}
// `areas`: the root areas that the piece carries, each with the openings of its hairs.
export interface PieceAsk {box: number[]; refine: boolean; width: number; depth: number; areas: {box: number[]; openings: Openings | null}[]}
export type ToScalp =
  | {kind: 'patterns'}
  | {kind: 'pores'; ticket: number; sets: Openings[]}
  // `whole`: all settings of a case whose holes belong to the head, see `holesAt` in lab/hair/grown.js.
  | {kind: 'pieces'; ticket: number; settings: Record<string, number>; whole: Settings | null; seed: number; day: number; pieces: PieceAsk[]}
  | {kind: 'window'; ticket: number; settings: Record<string, number>; whole: Settings | null; seed: number; day: number; window: WindowAsk}

const buffers = (...parts: (Arrays | null)[]) => parts.flatMap(p => Object.values(p ?? {}).filter(x => ArrayBuffer.isView(x)).map(x => (x as Float32Array).buffer as ArrayBuffer))
const send = postMessage as (message: unknown, options: {transfer: Transferable[]}) => void

interface Head {refine: boolean; width: number; depth: number; settings: Record<string, number>; whole: Settings | null; seed: number; day: number}
// The skin in millimetres of the head as it is drawn.
const skinOf = ({refine, width, depth}: Head) => (u: number, v: number, out: number[]) => {
  scalpPoint(u, v, out)
  if (refine) { const more = surfaceGuard(u, v); out[0] += more * Math.sin(u); out[1] += more * Math.sin(v) * Math.cos(u); out[2] += more * Math.cos(v) * Math.cos(u) }
  out[0] *= width; out[1] = 8 + (out[1] - 8) * depth
  return out
}
// The same roots that the simulator pulls at, under the openings of the drawn hairs.
function rootsOf(box: number[], openings: Openings, {refine, width, depth, settings, whole, seed, day}: Head) {
  const {count, phase} = openings
  let records: Records | null = whole ? holesAt(box, whole, {day, refine, phaseOf: (k: number) => phase[k] === 4 ? 2 : phase[k]}) as Records : null
  // For a moment the openings can still be those of the case before.
  if (records?.count !== count) records = rootRecords({slot: {box}, count, settings, width, depth, seed, day})
  records.position.set(openings.position); records.u.set(openings.u); records.v.set(openings.v)
  for (let k = 0; k < count; k++) if (phase[k] === 4) records.phase[k] = 4
  return records
}
// The roots of several areas in one list. Every value that belongs to a root stands in an array with one or more numbers for each.
function joined(lists: Records[]): Records | null {
  const [first, ...more] = lists
  if (!more.length) return first ?? null
  const count = lists.reduce((sum, l) => sum + l.count, 0)
  return Object.fromEntries(Object.entries(first).map(([name, value]) => {
    if (!ArrayBuffer.isView(value)) return [name, value]
    const parts = lists.map(l => l[name as 'u']), all = new (value.constructor as Float64ArrayConstructor)(parts.reduce((sum, p) => sum + p.length, 0))
    let at = 0
    for (const p of parts) { all.set(p, at); at += p.length }
    return [name, all]
  }).concat([['count', count]])) as Records
}
function piece({box, areas}: PieceAsk, head: Head): Piece {
  const records = joined(areas.flatMap(({box, openings}) => openings?.count ? [rootsOf(box, openings, head)] : []))
  return block({surface: skinOf(head), tissueAt, settings: head.settings, box, records, path: records ? folliclePath : null, seed: glandSeed(box, head.seed)})
}
function windowIn({center, toward, sideMm, under, sections}: WindowAsk, head: Head): Window {
  const sets = sections.flatMap(({id, box, openings}) => openings.count ? [{id, records: rootsOf(box, openings, head), seed: glandSeed(box, head.seed)}] : [])
  return cutWindow({surface: skinOf(head), tissueAt, settings: head.settings, center, toward, sideMm, under, sets, path: folliclePath, seed: head.seed})
}

onmessage = ({data}: MessageEvent<ToScalp>) => {
  if (data.kind === 'patterns') {
    const relief = reliefTile(1024), pigment = pigmentTile(1024)
    send({kind: 'patterns', relief, pigment}, {transfer: [relief.data.buffer, pigment.data.buffer] as ArrayBuffer[]})
  } else if (data.kind === 'pores') {
    const map = poreMap({sets: data.sets})
    send({kind: 'pores', ticket: data.ticket, map}, {transfer: [...buffers(map as unknown as Arrays), ...map.place.map(p => p.buffer as ArrayBuffer)]})
  } else if (data.kind === 'window') {
    const {window: ask, settings, whole, seed, day} = data, window = windowIn(ask, {...ask, settings, whole, seed, day})
    send({kind: 'window', ticket: data.ticket, window}, {transfer: [...buffers(window.tissue, window.roots), ...window.gone.map(g => g.serials.buffer as ArrayBuffer)]})
  } else {
    const {settings, whole, seed, day} = data, pieces = data.pieces.map(p => piece(p, {...p, settings, whole, seed, day}))
    send({kind: 'pieces', ticket: data.ticket, pieces}, {transfer: pieces.flatMap(p => buffers(p.tissue, p.skin, p.roots))})
  }
}
