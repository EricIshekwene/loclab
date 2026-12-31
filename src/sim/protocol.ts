// Messages between the page, the simulation and the workers that build hair.
import type {Section} from '@/viewer/section'

export type Workspace = 'head' | 'pair'
export type Settings = Record<string, number | boolean>
export type Level = 'draft' | 'far' | 'near' | 'mid' | 'full' | 'core'

// One loc as the viewer needs it. `key` names its exact hairs.
export interface Row {
  id: string
  key: string
  joints: number
  length: number
  radius: number
  root: [number, number, number]
  normal: [number, number, number]
  box: [number, number, number, number]
}
export interface HairPath { id: string; owner: string; serial: number; line: number[][]; diameterMm: number }

// A new set of guides to draw. Hairs are generated for exactly this pose.
export interface Strands {
  kind: 'strands'
  workspace: Workspace
  build: number
  preview: boolean
  settings: Settings
  pair: string[]
  rows: Row[]
  // All guide points one after another. Row i starts at `starts[i]`.
  lines: Float32Array
  starts: Uint32Array
  pose: Pose
}
// Where everything is right now.
export interface Pose {
  kind: 'pose'
  workspace: Workspace
  build: number
  lines: Float32Array | null
  position: number[]
  quaternion: number[]
  targetPosition: number[]
  targetQuaternion: number[]
  probes: {id: string; owner: string; line: number[][]}[]
  hairs: HairPath[]
  crossing: number[][] | null
  speed: number
}

export interface Growth {
  id: string
  length: number
  startLength: number
  startLoose: number
  loose: number
  rate: number
  history: Record<string, number> | null
  [key: string]: unknown
}
export interface PlanCase { name: string; split: string; stage: number; count: number; current: boolean; opened: boolean }
export interface Plan {
  scope: string; input: Settings; block?: number; round: number; locked: number; stale: boolean
  legacySupport: boolean; legacyHistory: boolean; cases: PlanCase[]
}
export interface CaseState {
  kind: 'state'
  workspace: Workspace
  settings: Settings
  locks: string[]
  edits: Record<string, Record<string, number>>
  pair: string[]
  selected: string
  neighbours: string[]
  sections: string[]
  staticPose: boolean
  playing: boolean
  changed: boolean
  ticks: number
  canUndo: boolean
  canRedo: boolean
  held: string
  info: Record<string, any> | null
  peaks: Record<string, number>
  carried: Record<string, any> | null
  settling: boolean
  growth: Growth[]
  // Starting values of the active loc.
  traits: Record<string, number>
  released: {id: string; owner: string; serial: number; material: string}[]
  hair: string
  gripPercent: number
  material: string
  scope: string
  baseline: boolean
  plan: Plan | null
  recorded: number
}
export interface Notice { text: string; kind: 'info' | 'warning' }

export type ToSim =
  | {kind: 'start'; scalp: ArrayBuffer | null; ports: MessagePort[]}
  | {kind: 'open'; workspace: Workspace; change?: Settings; ticket: number}
  | {kind: 'call'; workspace: Workspace; method: string; args: unknown[]; ticket: number}
  | {kind: 'look'; workspace: Workspace; change: Settings | null; ticket: number}
  | {kind: 'drag'; workspace: Workspace; target: unknown}
export type FromSim =
  | Strands | Pose | CaseState
  | {kind: 'answer'; ticket: number; value?: any; error?: string; notices: Notice[]}
  | {kind: 'ready'}

// The exact root hairs of one loc for the contact solver: centre lines, radii
// and which hairs have a free tip.
export interface Exact { x: Float32Array; r: Float32Array; free: Int32Array }
export type ToBuilder =
  | {kind: 'port'; port: MessagePort}
  // For the trial of root contact. A pose gets a name, and a drawing of it is
  // asked for with the key of the loc, a # and that name.
  | {kind: 'exact'; key: string; ticket: number}
  | {kind: 'path'; key: string; serial: number; ticket: number}
  | {kind: 'pose'; key: string; pose: string; x: Float32Array}
  | {kind: 'forget-poses'}
  | {kind: 'build'; jobs: {id: string; key: string; level: Level; stock: Level; order: number}[]; received: number}
export type FromBuilder =
  | {kind: 'section'; key: string; level: Level; section: Section; stored: boolean}
  | {kind: 'failed'; key: string; level: Level; error: string}
  | {kind: 'answer'; ticket: number; value?: any; error?: string}
