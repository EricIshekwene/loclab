// Messages between the page, the simulation and the workers that build hair.
import type {Section} from '@/viewer/section'

export type Workspace = 'head' | 'pair' | 'scalp'
export type Settings = Record<string, number | boolean>
export type Level = 'draft' | 'far' | 'near' | 'mid' | 'full' | 'core'
// What makes the hair anew. It does not wait until the locs of an older change have grown.
export const remakes = new Set(['set', 'setTogether', 'grow', 'adjust', 'redrawLengths', 'randomize', 'loadPreset', 'setEvents', 'addEvent', 'removeEvent', 'undo', 'redo', 'swapBaseline', 'growBeside'])
// These settings act on hair that moves. Then they need no new hair.
export const motionKeys = new Set(['gravity', 'stiffness', 'damping', 'density'])
// Two of them lay hair anew that hangs still. Gravity decides as well how locs hang, but a change of it switches real physics on.
export const layKeys = new Set(['stiffness', 'density'])

// Settings of the scalp that give the hairs on screen another shape: single hairs leave the skin in another way or get another
// width, and locs hang in another way (`hangKeys` in lab/scalp/hang.js). Locs of real hairs grow anew (`rootKeys` in lab/hair/settings.js).
// All others say how firmly something holds, or what the skin looks like.
const shaping = {
  square: new Set(['exitBlend', 'exitScatter', 'directionScatter', 'unitDensity', 'follicleTurn', 'hairWide', 'hairThin', 'hairSpread']),
  locs: new Set(['hairWide', 'hairThin', 'hairSpread', 'hairModulus', 'weakShare', 'wetness', 'locBend']),
  own: new Set(['unitDensity', 'follicleTurn', 'hairWide', 'hairThin', 'hairSpread', 'hairModulus', 'exitBlend', 'exitScatter', 'directionScatter', 'wetness']),
}
/** Does a change of this setting give other hair, so that the picture of now has to wait for a new one? `own` = the locs are made of their own hairs. */
export const redraws = (key: string, workspace: Workspace, own = false) => !key.startsWith('scalp.') || shaping[workspace === 'scalp' ? 'square' : own ? 'own' : 'locs'].has(key.slice(6))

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
  // Clippers keep the hair of this section short, so it is no loc.
  short?: boolean
  // Beads, cuffs or rings on it: middle from the skin along the loc, half widths inside and outside, length [mm].
  beads?: {at: number; inner: number; outer: number; long: number}[]
  // Not a loc but a square of scalp with single hairs. Its line runs straight up to
  // the ends of the hair, `radius` reaches from its middle to a corner. The number says
  // how many times as wide as the square its hair is.
  plot?: number
  // A loc that scissors went through, of the older kind: the part of it that is there, from and to in mm along the loc.
  // Its line has all joints. Those beyond the cut are not to be drawn.
  cut?: [number, number]
  // The free part that came off. `of` names its loc: it is drawn with the hairs of that loc, from `cut[0]` on.
  of?: string
}
// Where a hair was taken: on the way from the scalp into a loc, or on the surface of a loc, wound round it or loose.
export type HairKind = 'root' | 'wound' | 'loose'
// `held`: the hand has it. The line includes how the skin has moved and how far the hair is stretched.
// On the surface of a loc `serial` counts free stretches. A hair that came apart there gives one
// line for each part, the others with #2, #3 behind the name.
export interface HairPath { id: string; kind: HairKind; owner: string; serial: number; line: number[][]; diameterMm: number; held: boolean }
// A stretch of hair on the surface of a loc that is out, so that the loc is drawn without it. Which
// hair: kind (1 wound, 2 loose) and number, as in lab/strands.js. From joint to joint of its guide, or the whole hair.
export interface Bare { owner: string; kind: number; number: number; from: number; to: number; whole: boolean }

// How the skin has moved: 4 numbers per place of a flat map of the head, see lab/scalp/chart.js,
// x fastest. Movement x, y, z in mm, then how much it is stretched.
export interface SkinGrid { frame: number[]; half: number; n: number; data: Float32Array }
// A hair or loc that came off. It lies in the hand or falls.
export interface Piece { id: string; kind: 'hair' | 'loc'; owner: string; serial: number; line: number[][]; radiusMm: number; bulb: boolean }
// A hair that is no longer whole: out with its root, snapped or cut. `stubMm` still
// stands on the head. `kept`: its outer part is still in the loc.
export interface Lost { owner: string; serial: number; state: 'out' | 'snapped' | 'cut'; stubMm: number; kept: boolean }
// What a pull does to the scalp now. Newtons, millimetres and degrees. None of
// these numbers says what is good or bad for a person.
export interface Readings {
  kind: 'none' | 'loc' | 'hair' | 'press' | 'twist'
  // Names of what is in the hand.
  loc: string; hair: string
  // Pull of the hand now, and the largest since it took hold.
  // The pull along the loc or hair at its root, and what the hand feels: the same together with the weight that it carries.
  pullN: number; handN: number; peakN: number
  // What the whole loc weighs.
  weightN: number
  // How the skin rises and slides, how the root of the loc turns.
  liftMm: number; slideMm: number; turnDeg: number
  // Hairs that hold, hairs that are tight, share of the hardest tenth, largest pull in one hair.
  hairs: number; pulling: number; topTenthShare: number; largestN: number
  pressN: number; pressMm: number
  // Does the loc slip through the hand, and by how much?
  slipping: boolean; gripMm: number
  // One hair: how much its coil has opened, how far its fibre is stretched and how far its root has slid.
  coilMm: number; stretchMm: number; slipMm: number
  // What the largest pull was measured on, until the next step: a loc, or a hair with its kind and number.
  of: {id: string; kind?: HairKind; serial?: number} | null
  // Hairs that are missing today or stand shorter, because a hand took them.
  lost: {release: number; break: number; cut: number}
  // Hairs that came out or snapped since the hand took hold of this loc.
  gave: number
  // In the hand is a part that was cut off. It has no root to pull at: the name of its loc, and of the locs that carry it because it has grown into them.
  free?: {loc: string; tied: string[]}
}

// A new set of guides to draw. Hairs are generated for exactly this pose.
export interface Strands {
  kind: 'strands'
  workspace: Workspace
  build: number
  // A look at other values. No hair is made for it.
  preview: boolean
  // All of the hair is made anew, not only that of a loc in the hand.
  anew: boolean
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
  // Physics was switched off: the hair is back where it hangs, and can glide there on screen.
  home?: boolean
  // Null while the skin is at rest.
  skin: {levels: (SkinGrid | null)[]} | null
  pieces: Piece[]
  // Null means: the same as before.
  lost: Lost[] | null
  bare: Bare[] | null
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
// What a loc that is made of its own hairs says about itself. The words behind
// each number stand above `summaryOf` in lab/hair/summary.js.
// What came of an act that brought hair into a loc. `why` is a sentence when nothing could be done to it.
export interface Worked {id: number | string; day: number; kind: string; hairs?: number; overlapMm?: number; wideMm?: number; why?: string | null}
export interface Grown {
  id: string
  day: number
  grown: number
  // Length at which clippers keep this hair, in mm, 0 where it is a loc.
  short: number
  length: number
  width: number
  grams: number
  holes: number
  standing: number
  growing: number
  resting: number
  empty: number
  held: number
  // Outer ends of hairs that broke, which lie in the loc too.
  parts: number
  lost: number
  lostMm: number
  // Hairs in the loc that somebody worked in: from outside, or of an end that was put back.
  added: number
  // The end that came off last: whether it tore off by itself, and whether it was all of the loc, because its roots no longer bore it.
  lastEnd: {day: number; mm: number; torn: boolean; whole: boolean; hairs: number} | null
  worked: Worked[]
  fresh: number
  // Growth of an average hair since the last retwist, or since the start.
  since: number
  washes: number
  retwists: number
  sinceWash: number | null
  sinceRetwist: number | null
  // Hairs that hands drew out of the locs beside it while they separated roots, and those that broke then.
  parted: {slid: number; broke: number}
  loose: number
  half: number
  locked: number
  free: number
  // New growth from the skin on: how long the loose stretch is, and the half locked one after it, along the loc.
  root: {loose: number; half: number}
  // How far it is, in the words of the trade, and what the rules in lab/hair/stages.js look at:
  // shares of the loc, without the stretch next to the skin, with a hold at least every 10, 4 and 2 mm.
  stage: 'Starter' | 'Budding' | 'Teen' | 'Mature' | 'Rooted'
  reached: {bud: boolean; half: number; locked: number; firm: number; coil: number; closed: boolean}
  // The last hand that drew this loc from its neighbours, and how many hairs cross there still.
  opening: {day: number; slid: number; broke: number; left: number} | null
  // Hairs that broke under a comb, hairs that wore through, and what a strong pull tore off.
  wear: {combed: number; wornOff: number; tears: number; tornMm: number}
}
// A loc beside it that it has grown together with. hairs = hairs that lie in both, joinedMm = how far from the skin the two are
// one, holds = pull that parts them there [N].
export interface Tie { id: string; hairs: number; joinedMm: number; holds: number }
// The case that is kept to compare with, on the day on screen, and its loc of the name that was asked for.
export interface KeptLoc { settings: Settings; events: Care[]; loc: Grown & {neighbours: Tie[]} | null }
// Where the kept case is wanted: on another day, or with the two locs on screen.
export interface Standing { day?: number; pair?: string[] }
// What stands on the square of scalp today. Counts and mm. Its hairs name `id` as their owner.
export interface Plot { id: string; place: string | null; sideMm: number; areaMm2: number; holes: number; hairs: number; meanMm: number; longestMm: number; heightMm: number; earlier: number }
export interface PlanCase { name: string; split: string; stage: number; count: number; current: boolean; opened: boolean }
export interface Plan {
  scope: string; input: Settings; block?: number; round: number; locked: number; stale: boolean
  legacySupport: boolean; legacyHistory: boolean; cases: PlanCase[]
}
// Something that is done to a grown head on a certain day: its kind and options
// stand in lab/hair/events.js, `id` names it for `removeEvent`.
export interface Care {
  id: number
  day: number
  order: number
  kind: string
  where?: {locs?: string[]; region?: string}
  [option: string]: unknown
}
// Scissors went through a loc with a solid body: on which day, how far from the tip it would have had, and the name of the part that came off.
// The cuts of locs that are made of their own hairs stand in the list of care.
export interface Cutting { id: string; day: number; fromTipMm: number; part: string }
export interface CaseState {
  kind: 'state'
  workspace: Workspace
  settings: Settings
  locks: string[]
  edits: Record<string, Record<string, number>>
  pair: string[]
  cuts: Cutting[]
  selected: string
  neighbours: string[]
  // Only in the view of the scalp.
  plot: Plot | null
  sections: string[]
  // On so many of them clippers keep the hair short, so no loc stands there.
  short: number
  staticPose: boolean
  playing: boolean
  changed: boolean
  // The locs got another stiffness or weight while physics ran. They are laid anew when it goes off.
  stale: boolean
  ticks: number
  steps: number
  canUndo: boolean
  canRedo: boolean
  held: string
  info: Record<string, any> | null
  peaks: Record<string, number>
  carried: Record<string, any> | null
  settling: boolean
  growth: Growth[]
  // The same two locs when they are made of their own hairs, else nothing.
  grown: Grown[]
  // What is done to a grown head on certain days, in the order it is done.
  events: Care[]
  // Starting values of the active loc.
  traits: Record<string, number>
  // `gone` when it is no longer whole.
  released: {id: string; kind: HairKind; owner: string; serial: number; material: string; gone?: Lost['state']}[]
  hair: string
  gripPercent: number
  material: string
  scope: string
  // Is there a case to compare with? Another number in `keeps` means that another one is kept.
  baseline: boolean
  keeps: number
  plan: Plan | null
  recorded: number
  readings: Readings | null
}
export interface Notice { text: string; kind: 'info' | 'warning' }
// What makes a head, without what hands did to it. It is small and always at hand, so it can be kept in the moment in which the page goes away.
export const lightFormat = 'LocLab.Light.1'
export interface Light { version: typeof lightFormat; view: Workspace; settings: Settings; locks: string[]; edits: CaseState['edits']; pair: string[]; events: Care[]; cuts?: Cutting[] }
// What a file says about the screen, and the view that it belongs to. A trial plan leaves the case as it is.
export interface Opened { view: Workspace; study: boolean; camera?: any; display?: string; trace?: boolean; showProbes?: boolean }

export type ToSim =
  // `scalp` is the address of the head's data. Without it locs have nothing to lie on.
  | {kind: 'start'; scalp: string | null; guides: string | null; hung: string | null; ports: MessagePort[]}
  // All views show one head, so a view takes over the head of the one before it.
  | {kind: 'open'; workspace: Workspace; change?: Settings; ticket: number}
  // A saved case, the light part of one, or a trial plan. It opens in the view that it belongs to. When something in it is wrong, nothing changes.
  | {kind: 'file'; record: unknown; moving?: boolean; ticket: number}
  | {kind: 'call'; workspace: Workspace; method: string; args: unknown[]; ticket: number}
  | {kind: 'look'; workspace: Workspace; change: Settings | null; ticket: number}
  | {kind: 'drag'; workspace: Workspace; target: unknown}
// Read at once, before everything that waits. What is growing stays on the day that it has reached. With `skip` it
// makes room for something newer: the change counts with its full time, but its locs are only finished with the next one.
export type Stop = {kind: 'stop'; skip?: boolean}
// Another worker has taken the place of one that draws hairs. Read at once as well, because somebody can be waiting for the old one.
export type Helper = {kind: 'helper'; index: number; port: MessagePort}
export type FromSim =
  | Strands | Pose | CaseState
  // A file or a step back has brought another view to the front.
  | {kind: 'view'; workspace: Workspace}
  | {kind: 'answer'; ticket: number; value?: any; error?: string; notices: Notice[]}
  // Something happened while time was running, for example a hair came out.
  | {kind: 'notices'; workspace: Workspace; notices: Notice[]}
  // Locs are growing for the request with this ticket: the day that all of them have reached, first and last day.
  | {kind: 'progress'; workspace: Workspace; ticket: number; day: number; from: number; to: number}
  | {kind: 'laying'; workspace: Workspace; ticket: number; share: number; locs: number}
  // The new hair of two locs is not on the page yet, because their hairs still overlap: how far they are on their way past each other. Null when nothing waits for that.
  | {kind: 'meeting'; share: number | null}
  | {kind: 'ready'; error?: string}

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
  // All hairs of a loc of real hairs at places where it is cut through, in mm along it: see `endsAt` in lab/hair/drawing.js.
  | {kind: 'ends'; key: string; at: number[]; ticket: number}
  | {kind: 'build'; jobs: {id: string; key: string; level: Level; stock: Level; order: number}[]; received: number}
export type FromBuilder =
  | {kind: 'section'; key: string; level: Level; section: Section; stored: boolean}
  | {kind: 'failed'; key: string; level: Level; error: string}
  | {kind: 'answer'; ticket: number; value?: any; error?: string}
