// One place that connects the interface, the 3D view and the simulator. The
// interface reads the store and calls the methods here. Nothing else talks to
// the workers.
import {tell, tellAnew, untell, warn, type Action} from './tell'
import {switchKey} from '#lab/hair/settings.js'
import {relations} from '#lab/scalp/evidence.js'
import {squareUses} from '#lab/scalp/square-settings.js'
import {setting, stock} from '#lab/settings.js'
import {SimClient} from '@/sim/client'
import {layKeys, motionKeys, redraws, remakes, type CaseState, type HairKind, type Opened, type Settings, type Strands, type Workspace} from '@/sim/protocol'
import {wordsFor} from '@/sim/words'
import type {Direction, Insets, View} from '@/viewer/camera'
import type {Layer} from '@/viewer/hair'
import type {LightName} from '@/viewer/light'
import {Viewer, type Aim, type Hit, type Tool} from '@/viewer/viewer'
import {followAddress, showAddress} from './address'
import {eventsOf, idle, kindsOf, openKinds, planOf, type CareEvent} from './events'
import {wholeName} from './names'
import {reading, type Item} from './reading'
import {keepLight, keepWhole, lightOf, markOf, markTrying, readLast, readOwn, sameStep, type Kept} from './kept'
import {makeStore, useStore} from './store'
import {lastDay, spanFor, widerSpan} from './time'
import {canPull, layerIn, moves, viewOf} from './views'
import {force} from './weight'

// `loc` belongs to the chosen loc and `show` to the 3D view. The others are in
// the rail.
export type PanelName = 'hair' | 'head' | 'growth' | 'tools' | 'tests' | 'loc' | 'show'
// `share` says how much is done. `stop` is there when it can be stopped.
export interface Task { text: string; since: number; share?: number; stop?(): void }
// Hair that is being made, from the request until its picture is on the page: first the simulator works, then
// the hairs are drawn, and light and shadow come last. `grown`, `laid`, `met`: locs had to grow for it, to find
// their place at rest, or to get out of each other's way. `back`: one step back takes it back. Everything else
// can be given up while the simulator works, until it is `given` up. Both are offered as soon as it takes `long`.
export interface Making { text: string; step: 'work' | 'hair' | 'light'; grown?: boolean; laid?: boolean; met?: boolean; back?: boolean; long?: boolean; given?: boolean }
/** Can what is being made be taken back or given up now? Before there is a first case nothing could stay as it was. */
export const cancels = ({making, cases}: AppState) => !!making?.long && !making.given && (!!making.back || making.step === 'work' && Object.keys(cases).length > 0)

export interface AppState {
  workspace: Workspace
  cases: Partial<Record<Workspace, CaseState>>
  // Values that are on screen but not applied yet.
  draft: Settings
  // Collect changes and apply them in one go.
  together: boolean
  task: Task | null
  making: Making | null
  // The hairs of two locs still overlap, and their new hair waits for the end of that: how far they are.
  meeting: number | null
  // Shares of the locs that have a shape, and that have all their hairs.
  shapes: number
  hairs: number
  broken: string
  // The browser keeps the case for a reload. Some take nothing, for example where the person has forbidden it.
  kept: boolean
  panel: PanelName | null
  /** On a phone: the open card takes all the room that there is. */
  tall: boolean
  // A page inside a panel, such as one of the tests.
  page: string
  // A setting that was looked up and should stand out for a moment.
  spotlight: string
  // Something for a certain day that is being filled in. Without a kind it has to be chosen first.
  plan: CareEvent | {kind: ''; day?: number} | null
  // What was added last, until its line in the list has shown itself.
  freshCare: CareEvent['id'] | null
  menu: boolean
  dialog: '' | 'new' | 'help' | 'about' | 'finest' | 'locks'
  // Real physics is on, or on its way: time runs, and the hand can pull the hair and turn the head. Off, the hair hangs still
  // and every drag turns the view.
  physics: boolean
  tool: Tool
  // Where the chosen loc was clicked, as a place along its guide.
  held: number
  // Where the scissors would go through, while the pointer is on a loc.
  cut: {id: string; at: number} | null
  // The hand has let go. What the readings say about a pull is over, also while the simulator is still in the middle of a step.
  letGo: boolean
  layer: Layer
  light: LightName
  // Only the picture: all panels are hidden.
  alone: boolean
  felt: boolean
  shadows: boolean
  grid: boolean
  flat: boolean
  finest: boolean
  probes: boolean
  trace: boolean
  facing: Direction | ''
  away: boolean
  // The scalp is cut open under this loc, or in the middle of the view when it is ''.
  // In a view that stands on a cut piece of scalp: the names of its layers are shown.
  under: string | null
  // The locs on screen and how long they are on average, also while time is dragged.
  shown: {locs: number; longMm: number} | null
  // The settings of a case that is on its way to a view, or null. Until it is there, the cards and the time card show them.
  coming: Settings | null
  // The loc that a hand has pressed on, until the simulator holds it.
  taking: string
  // The mouse rests here on the cut side of a piece of scalp. A click there names its layers.
  over: {x: number; y: number} | null
  // How fast motion runs compared with real time.
  speed: number
  span: number
  // Time runs along the track.
  growing: boolean
  // Locs that are made of their own hairs are on their way to a day: the day that all of them have reached.
  rising: {day: number; from: number; to: number} | null
  // Locs are looking for the place where they hang at rest: share of the way, and how many they are.
  laying: {share: number; locs: number} | null
  // How many locs are cut off in the picture, because they would hang in front of the root that is looked at.
  parted: number
  // Changes that undo has taken back before their turn came. Redo brings them back.
  dropped: number
  // The setup of a root contact trial that came with a file.
  trial: {amplitudeMm: number; friction: number; steps: number; compare: boolean} | null
}

const store = makeStore<AppState>({
  workspace: 'head', cases: {}, draft: {}, together: false, task: null, making: null, meeting: null, freshCare: null, shapes: 0, hairs: 0, broken: '', kept: true, panel: null, tall: false, page: '', spotlight: '', plan: null,
  menu: false, dialog: '', physics: false, tool: 'look', held: 0, cut: null, letGo: false, layer: 'hair', light: 'studio', alone: false, felt: true, shadows: true, grid: false, flat: false, finest: false,
  probes: false, trace: false, facing: 'threeQuarter', away: false, under: null, over: null, shown: null, coming: null, taking: '', speed: 1, span: 365, growing: false, rising: null, laying: null, parted: 0, dropped: 0, trial: null,
})
export const useLab = <R,>(pick: (state: AppState) => R) => useStore(store, pick)
const empty: Settings = {}
// A head that nobody has changed yet: the third stage, with every other value as usual.
const untouched: Settings = {...stock(3)}
for (const {key, value} of Object.values(setting) as {key: string; value?: number}[]) if (value !== undefined) untouched[key] ??= value
export const caseOf = (s: AppState) => s.cases[s.workspace]
export const useCase = <R,>(pick: (state: CaseState) => R): R | undefined => useStore(store, s => { const c = caseOf(s); return c && pick(c) })
// The value of a setting as it is on screen, applied or not.
const settingsOf = (s: AppState) => s.coming ?? caseOf(s)?.settings ?? empty
export const useSetting = (key: string) => useStore(store, s => s.draft[key] ?? settingsOf(s)[key])
export const useSettings = () => useStore(store, settingsOf)
// The day that the hair on screen has reached. While a case is on its way to this view, its day stands there already.
const reached = (s: AppState) => Number(settingsOf(s).ageDays ?? 0)
export const useReached = () => useStore(store, reached)
// The day that somebody is going to.
export const useDay = () => useStore(store, s => Number(s.draft.ageDays ?? reached(s)))

interface FoundHair { id: string; kind: HairKind; owner: string; serial: number; free: boolean; line: number[][]; index: number }
// How far along a line one of its points is, in percent of its length.
function shareOf(line: number[][], index: number) {
  const steps = line.map((p, i) => i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1], p[2] - line[i - 1][2]) : 0), sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
  return Math.min(100, Math.max(1, Math.round(100 * sum(steps.slice(0, index + 1)) / (sum(steps) || 1))))
}
// The beginning of a line, up to a given length.
function beginning(line: number[][], mm: number) {
  const out = line.slice(0, 1)
  for (let i = 1, left = mm; i < line.length && left > 0; i++) {
    const a = line[i - 1], step = Math.hypot(line[i][0] - a[0], line[i][1] - a[1], line[i][2] - a[2]), part = Math.min(1, left / (step || 1))
    out.push(a.map((v, k) => v + part * (line[i][k] - v))); left -= step
  }
  return out
}

const growthKeys = new Set(['ageDays', 'rate', 'serviceDay', 'capture', 'separationDay', 'cohesion', 'wearDays', 'mixMm', 'idlePct', 'hairSpreadPct',
  'fibreDensity', 'projection', 'rateSpread', 'productionKey', 'naturalLocking', 'joinRoots', 'cycling', 'fieldGrowth', 'coherentRoots', 'organicShaft'])
// These change the skin and the roots, but no hair is made again.
const ofScalp = (key: string) => key.startsWith('scalp.')
const skinOf = (settings: Settings) => Object.entries(settings).filter(([key]) => ofScalp(key)).join()
const doing = (change: Settings) => Object.keys(change).every(ofScalp) ? 'Changing the scalp' : 'ageDays' in change ? `Growing to day ${Number(change.ageDays).toLocaleString('en')}`
  : 'square.u' in change || 'square.v' in change ? 'Moving the square' : 'count' in change || 'pattern' in change ? 'Parting the scalp again' : 'seed' in change ? 'Making another head' : 'Updating the hair'

// Other values, other locs, or another place under the square of scalp.
// What is one step to take back. Going back and forward are none.
const steps = new Set(remakes); for (const method of ['undo', 'redo']) steps.delete(method)
// So long a change may take until its loader offers to take it back, in ms.
const patience = 4000
const makes = (method: string) => remakes.has(method) || method === 'choose' || method === 'moveTo'

// Some settings can't be larger than another one. Then the smaller one gives
// way, and the person is told why.
function inOrder(change: Settings, now: Settings) {
  for (const {low, high, why} of relations as {low: string; high: string; why: string}[]) {
    const a = 'scalp.' + low, b = 'scalp.' + high
    if (!(a in change || b in change)) continue
    const top = Number(change[b] ?? now[b]), {min, step} = setting[a]
    if (!(Number(change[a] ?? now[a]) > top)) continue
    change[a] = Number((min + Math.floor((top - min) / step + 1e-6) * step).toFixed(6))
    tell(`“${setting[a].label}” can’t be more than “${setting[b].label}”: ${why}.`)
  }
  return change
}

// The place and the size of the square only count in the Scalp view.
const without = (settings: Settings, start: string) => Object.fromEntries(Object.entries(settings).filter(([key]) => !key.startsWith(start)))
const placeOf = (settings: Settings) => [settings['square.u'], settings['square.v']].join()

// Does a square of scalp show anything of what lies between two cases? Much of a head concerns only its locs.
const squareKeys = new Set<string>([...squareUses, 'ageDays', 'gravity'])
function seenOnSquare(a: CaseState, b: CaseState) {
  const keys = Object.keys(b.settings).filter(key => a.settings[key] !== b.settings[key]), care = ({settings, events}: CaseState, square: boolean) => JSON.stringify(eventsOf(settings, events as CareEvent[], square))
  return keys.some(key => squareKeys.has(key) || /^(scalp|square)\./.test(key)) || care(a, true) !== care(b, true) || (!keys.length && care(a, false) === care(b, false))
}

class Lab {
  readonly store = store
  readonly keyName = /mac|iphone|ipad/i.test(navigator.platform) ? '⌘' : 'Ctrl '
  viewer!: Viewer
  client!: SimClient
  // A test can show the hairs in another pose. It gets to see new guides first.
  onstrands: (message: Strands) => Strands = message => message
  private started = false
  // Done once the first case is there. Nothing can be asked before that.
  private begun: Promise<unknown> = new Promise(() => {})
  private readonly watchers = new Set<() => (() => void) | void>()
  private readonly tasks: Task[] = []
  private readonly shownWaiters: (() => void)[] = []
  private readonly views = new Map<string, {view: View; away: boolean}>()
  private scene = ''
  private under = ''
  private side: unknown = null

  get state() { return store.get() }
  get case() { return caseOf(store.get()) }

  // ---- Starting -------------------------------------------------------------------

  // False when this browser can't draw in 3D at all.
  start(canvas: HTMLCanvasElement, workspace: Workspace, change?: Settings) {
    if (this.started) return true
    this.started = true
    // After a reload everything is as it was.
    const found = readOwn(), own = found === 'broke' ? null : found
    if (own) workspace = own.view; else this.last = readLast()
    const day = Number(own?.light.settings.ageDays ?? change?.ageDays ?? 0)
    store.set({workspace, coming: {...untouched, ...own?.light.settings, ...(!own && change)}, span: spanFor(day)})
    followAddress(workspace, view => void this.open(view, undefined, true))
    try { this.viewer = this.view(canvas) } catch (error) {
      console.warn(error)
      store.set({broken: 'This browser can’t draw in 3D right now. LocLab needs WebGL 2. Turn on hardware acceleration in the settings of the browser, or open LocLab in another one.'})
      return false
    }
    const {viewer} = this
    this.client = new SimClient({
      strands: message => {
        // Somebody has moved the camera by hand. Hair that was in the picture as a whole stays in it when it gets longer.
        const whole = this.state.away && viewer.sees(), {rows} = message, locs = rows.filter(row => !row.plot && !row.short && !row.of)
        store.set({shown: locs.length ? {locs: locs.length, longMm: locs.reduce((sum, {length, cut = [0, length]}) => sum + cut[1] - cut[0], 0) / locs.length} : null})
        if (message.preview && !rows[0]?.plot) { viewer.setStrands(message); this.follow(); return }
        const fresh = viewer.setStrands(this.onstrands(message)), scene = message.workspace + (message.settings.patch && message.workspace !== 'scalp' ? ':pair' : '')
        if (fresh) {
          // Each scene keeps its own view. Where nobody has zoomed, all of it is in the middle again.
          if (this.scene && this.scene !== scene) this.views.set(this.scene, {view: viewer.rig.destination.to, away: this.state.away})
          const known = this.views.get(scene)
          this.scene = scene
          if (!known) this.face('threeQuarter', true); else { viewer.fly(known.view, true); if (!known.away) viewer.fit(true); this.look() }
        } else if (message.workspace === 'scalp' && this.under !== placeOf(message.settings)) {
          this.face('threeQuarter', true)
          // Whoever looks at the cut side sees that of the new place, and comes back to the outside of it.
          if (this.state.under !== null) { this.cameFrom = null; this.lookUnder('') }
        } else if (message.workspace === 'scalp' && this.state.under !== null) {
          // A wider square has a wider cut side.
          if (this.side !== message.settings['square.side']) viewer.lookUnder()
        } else if (whole && !viewer.sees()) this.fit(); else this.follow()
        // The square of scalp stays where it is on the screen, and the head moves below it.
        if (message.workspace === 'scalp') { this.under = placeOf(message.settings); this.side = message.settings['square.side'] }
        viewer.choose(this.case?.selected ?? '')
        this.tally()
      },
      pose: pose => {
        viewer.setPose(pose)
        if (pose.speed !== this.state.speed) store.set({speed: pose.speed})
        // The hair that is pointed at moves on while time runs.
        if (this.aim && pose.lines && performance.now() - this.pointed > 180) void this.point(this.aim)
      },
      state: state => { this.receive(state); this.rest() },
      // While the page asks for views itself, what it hears about them is older than what it has asked for.
      view: workspace => { if (!this.openings && workspace !== this.state.workspace) this.enter(workspace); if (!this.openings) this.front = workspace },
      section: (key, level, section) => {
        const before = viewer.hair.complete
        viewer.add(key, level, section)
        // Only the drawn hair tells how wide roots have become that nobody separates.
        if (this.tally() && !before) this.follow()
      },
      progress: at => {
        store.set(s => ({rising: at, making: at && s.making && !s.making.grown ? {...s.making, grown: true} : s.making}))
        if (at && this.queue.length) this.makeWay()
        else if (at && this.ending) { this.ending = false; this.client.stop() }
      },
      laying: at => {
        store.set(s => ({laying: at, making: at && s.making && !s.making.laid ? {...s.making, laid: true} : s.making}))
        if (at) this.makeWay()
      },
      meeting: share => {
        store.set(({making}) => ({meeting: share, making: share !== null && making && !making.met ? {...making, met: true} : making}))
        if (share === null && !this.makers && !this.viewer.veiled) this.made()
        else if (share !== null) this.makeWay()
      },
      failed: (key, level, error) => { console.error('Hair could not be made', key, level, error); viewer.hair.failed(key, level); this.missing('Some of the hair could not be made') },
      // What it says in one breath is one message: two of them would lie over each other.
      notices: list => {
        for (const say of [tell, warn]) { const texts = list.filter(n => (n.kind === 'warning') === (say === warn)).map(n => n.text); if (texts.length) say(texts.join(' ')) }
      },
    })
    this.client.onbroken = message => store.set({broken: message})
    if (workspace === 'head') this.fetchHead()
    this.front = workspace
    // The simulator takes this as soon as it can. The page's own thread is busy with the first picture then.
    this.begun = this.run(viewOf(workspace).opening, () => this.begin(own, change)
      .then(() => { if (found === 'broke') warn('Your case could not be opened again, so this is a new one. The old one waits in the menu.') })
      .catch(error => store.set({broken: wordsFor(error)})), true)
    addEventListener('pagehide', () => { this.keep(); if (!this.state.broken) markTrying(false) })
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.keep() })
    return true
  }
  // The first case: the one from before a reload, or a new one in the view that is asked for by now.
  private async begin(own: Kept | null, change?: Settings) {
    this.openings++
    this.sent = true
    try {
      if (own) markTrying(true)
      const back = own && await this.reopen(own), opened = back?.given ? null : back
      if (opened) tell(!opened.whole ? 'Your case is back. What you had pulled is at rest again.' : own!.behind ? 'Your case is back, without what moved in its last seconds. Undo starts from here.' : 'Your case is back. Undo starts from here.')
      if (!opened || this.state.workspace !== own!.view) { const {workspace} = this.state; await this.client.open(workspace, opened ? undefined : change); this.front = workspace }
      if (this.case) this.first = markOf(this.case)
      markTrying(false)
    } finally { this.openings--; this.arrived() }
  }
  // A case that the browser has kept. Hair that is made in another way by now no longer fits a whole case. Its light part always does.
  // A whole case from before locs hung by their own weight would bring its high arches back, so there the light part has to do as well.
  private async reopen({file: kept, light, camera, look, moving}: Kept): Promise<{whole: boolean; given?: boolean} | null> {
    let opened: Opened | null | undefined
    const file = light.settings.hangs === undefined ? null : kept
    try { if (file) opened = await this.client.file(file, moving) } catch { /* the light part is next */ }
    const whole = !!opened
    try { if (opened === undefined) opened = await this.client.file(light) } catch { return null }
    // Somebody has had enough of it.
    if (!opened) return {whole, given: true}
    const {layer, ...rest} = look
    this.setLayer(layer); this.setView(rest)
    if (camera) this.lookLike(camera as Parameters<Lab['lookLike']>[0])
    store.set({span: spanFor(Number(light.settings.ageDays))})
    return {whole}
  }
  // The last case of an earlier visit, for the menu.
  last: Kept | null = null
  async openLast() {
    const {last} = this
    if (!last) return
    await this.run('Opening your last case', async () => {
      const opened = await this.reopen(last)
      if (!opened) throw Error('Your last case can’t be opened any more.')
      if (!opened.given) this.offerUndo('Your last case is open.')
    }, true)
  }

  // ---- Keeping the case ---------------------------------------------------------

  private resting: ReturnType<typeof setTimeout> | undefined
  // What the case was when it was kept, and when it came on screen.
  private marked = ''
  private first = ''
  // Since when something is new, and how long the last file took [ms].
  private newSince = 0
  private cost = 0
  // When the case was changed last.
  private changed = {mark: '', time: 0}
  // It waits for a quiet moment. While physics runs there is none, so then it takes one every few seconds.
  private rest(least = 0) {
    const now = performance.now()
    this.newSince ||= now
    clearTimeout(this.resting)
    this.resting = setTimeout(() => void this.keepAll(), Math.max(least, Math.min(1000, this.newSince + 5000 + 40 * this.cost - now)))
  }
  // False while the case is as it was opened: looking at LocLab doesn't replace the last case.
  private keep() {
    const state = this.case
    if (!state || this.openings) return false
    const mark = markOf(state), {layer, light, felt, shadows, grid, flat} = this.state
    if (mark === this.first) return false
    if (mark !== this.changed.mark) this.changed = {mark, time: Date.now()}
    const kept = keepLight({view: state.workspace, time: this.changed.time, mark, camera: this.viewer.rig.record(), look: {layer, light, felt, shadows, grid, flat}, light: lightOf(state)})
    if (!kept && this.state.kept) warn('This browser keeps nothing. Save your case before you leave.', {id: 'unkept'})
    if (kept !== this.state.kept) store.set({kept})
    return true
  }
  private async keepAll() {
    const {task, growing, rising, laying, draft, meeting} = this.state
    // A file needs hairs that have met. Whatever is asked after it would wait for them as well.
    if (task || growing || rising || laying || meeting !== null || this.applying || this.openings || Object.keys(draft).length) { if (this.case) this.rest(1000); return }
    this.newSince = 0
    if (!this.keep()) return
    const mark = markOf(this.case!), {layer, trace, probes} = this.state, asked = performance.now()
    if (mark === this.marked) return
    const file = await this.client.call(this.state.workspace, 'snapshot', {camera: this.viewer.rig.record(), display: layer === 'guides' ? 'guide' : layer, trace, showProbes: probes}).catch(() => null)
    if (!file || !this.case || !sameStep(markOf(this.case), mark)) return
    this.marked = mark
    keepWhole(mark, file, this.changed.time)
    // A long step of the physics that it had to wait for says nothing about the next file.
    this.cost = Math.min(400, performance.now() - asked)
  }
  // The picture is not complete. Said once, and it stays until somebody has read it.
  private missing(what: string) { warn(`${what}, so the picture is not complete. Reload the page to try again.${this.state.kept ? ' Your case comes back.' : ''}`, {id: 'missing', duration: Infinity}) }
  private fetchHead() { void this.viewer.loadHead().catch(() => store.set({broken: 'The head could not be loaded. Check the connection, then reload the page.'})) }
  private view(canvas: HTMLCanvasElement): Viewer {
    const viewer: Viewer = new Viewer(canvas, {
      want: jobs => this.client.build(jobs),
      ends: (key, at) => this.client.ends(key, at),
      tap: (hit, _event, aim) => this.tap(hit, aim),
      hold: grip => {
        if (grip.aim) { store.set({letGo: false}); return this.holdHair(grip.aim) }
        // The label of a loc goes where the hand is, and the loc lights up at once: the first answer can take a second or two.
        const loc = grip.kind === 'loc' ? grip.id : undefined
        store.set({letGo: false, ...(loc && {held: grip.index, taking: this.viewer.hair.find(loc)?.info.of ?? loc})})
        if (!loc) return this.call('hold', grip)
        viewer.choose(loc)
        return this.call('hold', grip).finally(() => { store.set({taking: ''}); viewer.choose(this.case?.selected ?? '') })
      },
      drag: target => this.client.drag(this.state.workspace, target),
      drop: () => { store.set({letGo: true}); void this.call('letGo') },
      hover: (hit, aim, x, y) => {
        if (this.state.tool === 'hair') void this.point(aim)
        if (this.state.tool === 'cut') store.set({cut: hit?.kind === 'loc' ? {id: hit.id, at: hit.at!} : null})
        this.restAt(hit?.kind === 'head' && hit.cut && !viewer.named ? {x, y} : null)
      },
      view: () => this.look(),
      frame: () => {
        if (this.late && !viewer.dragging && !viewer.rig.coasts) this.follow()
        const then = [...this.watchers].map(watcher => watcher())
        return () => { this.tally(); for (const put of then) put?.() }
      },
      shown: () => { if (viewer.hair.progress.first === 1) for (const go of this.shownWaiters.splice(0)) go() },
      veil: on => { if (on) { if (!this.state.making) store.set({making: {text: 'Updating the hair', step: 'hair'}}); this.step('hair') } else this.made() },
      // The simulator still works, so the whole case is kept for the next page.
      trouble: message => { store.set({broken: message}); void this.keepAll() },
      missing: what => this.missing(what),
      parted: parted => store.set({parted}),
    })
    return viewer
  }

  private receive(state: CaseState) {
    const {cases, span, workspace} = this.state, day = Number(state.settings.ageDays), last = cases[state.workspace], before = last?.settings
    // What says the same as before stays the same object. Cards that have something worked out for it would ask again otherwise.
    if (last) for (const part of ['settings', 'edits', 'events', 'released', 'pair', 'neighbours', 'sections'] as const) if (JSON.stringify(last[part]) === JSON.stringify(state[part])) (state as unknown as Record<string, unknown>)[part] = last[part]
    store.set({cases: {...cases, [state.workspace]: state}})
    if (state.workspace !== workspace) return
    if (this.offered?.steps !== state.steps) this.endOffer()
    if (!canPull(this.state.tool, state.workspace, state.settings)) this.take('look')
    // Some actions switch physics on or off by themselves.
    if (!this.switching && state.playing !== this.state.physics) this.switched(state.playing)
    // A changed scalp comes without new hair, so the viewer hears about it here.
    if (before && skinOf(before) !== skinOf(state.settings)) this.viewer.dress(state.settings)
    this.viewer.choose(this.state.taking || state.selected)
    this.brighten(!before)
    if (day > span * .985 || span > spanFor(day) * 2.1) store.set({span: spanFor(day)})
    if (cases[state.workspace] && cases[state.workspace]!.steps !== state.steps) this.follow()
    // The details card is about a loc, or about a hair of the square.
    if (!(state.plot ? state.hair : state.selected) && this.state.panel === 'loc') this.show(null)
  }

  // ---- Asking the simulator ---------------------------------------------------------

  // Run something and show what is being done if it takes a while. With `making` the locs get other hairs by it.
  async run<T>(text: string, job: (tell: (news: Partial<Task>) => void) => Promise<T>, making = false, back = false): Promise<T | undefined> {
    let task: Task = {text, since: performance.now()}
    this.tasks.push(task); store.set({task: this.tasks[0]})
    if (making) {
      this.makers++; this.ending = false; store.set({making: {text, step: 'work', back}})
      clearTimeout(this.longer); this.longer = window.setTimeout(() => { const {making} = this.state; if (making) store.set({making: {...making, long: true}}) }, patience)
    }
    let stopping = false
    const tell = (news: Partial<Task>) => {
      if (stopping) return
      const {stop} = news
      // Whoever presses Cancel sees that it was heard. What is being done can need a moment until it ends.
      const next = {...task, ...news, ...(stop && {stop: () => { tell({text: 'Stopping', share: undefined, stop: undefined}); stopping = true; stop() }})}
      this.tasks[this.tasks.indexOf(task)] = next; task = next; store.set({task: this.tasks[0]})
    }
    try { return await job(tell) }
    catch (error) { warn(wordsFor(error)); return undefined }
    finally {
      this.tasks.splice(this.tasks.indexOf(task), 1); store.set({task: this.tasks[0] ?? null})
      if (making) { this.makers--; if (!this.viewer.veiled) this.made() }
    }
  }
  // How much of the hair is there. Says whether all of it is.
  private tally() {
    const {hair: {progress: {first, done}, complete}, veiled} = this.viewer
    store.set({shapes: first, hairs: complete ? 1 : Math.min(.99, done)})
    if (veiled) this.step(complete ? 'light' : 'hair')
    return complete
  }
  // How many requests for other hair are on their way. The newest one tells what is being made.
  private makers = 0
  private longer = 0
  private step(step: Making['step']) { const {making} = this.state; if (making && making.step !== step) store.set({making: {...making, step}}) }
  // The picture of the hair is on the page. It can still be that of an older request.
  private made() { if (this.makers || this.state.meeting !== null) this.step('work'); else store.set({making: null}) }
  // A quick action without a progress line. A failure still tells why.
  async call(method: string, ...args: unknown[]): Promise<any> {
    await this.begun
    try { return await this.client.call(this.state.workspace, method, ...args) }
    catch (error) { warn(wordsFor(error)); return undefined }
  }
  // Like call, but the one who asks deals with a failure.
  async ask(method: string, ...args: unknown[]): Promise<any> { await this.begun; return this.client.call(this.state.workspace, method, ...args) }
  act(text: string, method: string, ...args: unknown[]) { return this.send(makes(method), text, method, ...args) }
  // Normal gravity and real physics. Locs of an older file still stand in the arches of their time, so they are laid anew before.
  hang() { return this.case?.settings.hangs || this.case?.plot ? this.call('earth') : this.send(true, 'Letting the locs hang', 'earth') }
  private send(making: boolean, text: string, method: string, ...args: unknown[]) {
    return this.run(text, async () => { await this.begun; return this.client.call(this.state.workspace, method, ...args) }, making, steps.has(method))
  }

  // ---- Settings -------------------------------------------------------------------------

  // Show a value while a slider or the time track moves. Of several in a row
  // the simulator only looks at the newest.
  preview(change: Settings) {
    const draft = {...this.state.draft, ...change}
    store.set({draft})
    if (this.state.together) return
    const keys = Object.keys(change)
    if (keys.every(key => motionKeys.has(key))) {
      if (this.case?.playing) { for (const key of keys) void this.call('set', key, change[key]); return }
      if (!keys.some(key => layKeys.has(key))) return
    }
    if (keys.every(ofScalp)) { if (this.case) this.viewer.dress({...this.case.settings, ...draft}, true); return }
    void this.client.look(this.state.workspace, draft).catch(() => {})
  }
  // Take a preview back.
  forget() {
    if (!Object.keys(this.state.draft).length) return
    if (Object.keys(this.state.draft).some(ofScalp) && this.case) this.viewer.dress(this.case.settings)
    store.set({draft: empty})
    void this.client.look(this.state.workspace, null).catch(() => {})
  }

  private queue: Settings[] = []
  // What is being applied right now, and what undo has taken out of the queue.
  private underway: Settings = empty
  private dropped: Settings[] = []
  private applying = false
  private applied: Promise<void> = Promise.resolve()
  // Done when nothing is waiting any more, also when something else is being applied now.
  apply(change: Settings) {
    this.dropped = []
    store.set(s => ({draft: {...s.draft, ...change}, dropped: 0}))
    if (this.state.together) return Promise.resolve()
    this.queue.push(change)
    if (this.applying) this.makeWay()
    return this.flush()
  }
  // A newer change takes the place of the one that is still growing, being laid, or whose hairs are still on their way past each other.
  private makeWay() { if (this.queue.length) this.client.stop(true) }
  private flush() { if (!this.applying) this.applied = this.work(); return this.applied }
  // Changes that arrive while the simulator is busy are applied in one go.
  private async work() {
    this.applying = true
    while (this.queue.length) {
      const all = this.queue.splice(0), now = this.case?.settings ?? empty
      this.underway = Object.assign({}, ...all)
      const stage = all.findLast(c => 'stage' in c), here = this.state.workspace === 'scalp' ? this.underway : without(this.underway, 'square.')
      const rest = Object.fromEntries(Object.entries(inOrder({...here}, now)).filter(([key, value]) => key !== 'stage' && value !== now[key]))
      if (stage) await this.act('Changing the stage', 'set', 'stage', stage.stage, true)
      const keys = Object.keys(rest)
      if (!keys.length) { if (!stage) await this.client.look(this.state.workspace, null).catch(() => {}); continue }
      // What changes only a force or the skin leaves the hair as it is, and the picture stays sharp.
      const making = keys.some(key => redraws(key, this.state.workspace, now['hair.on'] === true))
      await (keys.every(key => growthKeys.has(key)) ? this.act(doing(rest), 'grow', rest)
        : keys.length === 1 ? this.send(making, doing(rest), 'set', keys[0], rest[keys[0]]) : this.send(making, doing(rest), 'setTogether', rest))
    }
    this.applying = false; this.underway = empty
    if (!this.state.together) store.set({draft: empty})
  }
  collect(on: boolean) { if (!on) this.forget(); store.set({together: on}) }
  applyCollected() {
    const draft = inOrder({...this.state.draft}, this.case?.settings ?? empty)
    store.set({together: false})
    if (Object.keys(draft).length) void this.apply(draft).then(() => store.set({together: true})); else store.set({together: true})
  }
  lock(key: string, on: boolean) { void this.call('toggleLock', key, on) }
  changeOver() { return this.offer('The kept case is on screen now. The one that was there is kept instead.', this.act('Changing over', 'swapBaseline')) }
  async keepBaseline() { await this.call('holdBaseline'); tell('This case is kept. Change something, then change over from the menu to compare.') }

  // ---- What is done on a certain day ---------------------------------------------------

  // Opens the form for it. Without a kind the card asks what it should be. The day is the one on screen, or one that was typed.
  plan(kind = '', day = this.state.plan?.day) {
    const {settings = empty, events = []} = this.case ?? {}, square = this.state.workspace === 'scalp', today = Math.round(day ?? Number(this.state.draft.ageDays ?? settings.ageDays ?? 0))
    const found = openKinds(settings, square).find(k => k.kind === kind)
    store.set({plan: found ? planOf(found, today, settings, events, this.atHand(), this.case?.sections.length) : {kind: '', day}})
    if (this.state.panel !== 'growth') this.show('growth')
  }
  // The locs that something can be done to, the one in hand first: the chosen one and those beside it, or the two on screen.
  atHand(): string[] {
    const {selected = '', pair = [], neighbours = []} = this.case ?? {}
    return this.state.workspace === 'pair' ? [...pair].sort((a, b) => Number(b === selected) - Number(a === selected)) : selected ? [selected, ...neighbours] : []
  }
  // False when the simulator has refused it. The message has told why.
  // What the simulator answers, or false when it has refused.
  private async change(text: string, method: string, ...args: unknown[]) {
    let answer: unknown = false
    await this.run(text, async () => { await this.begun; answer = await this.client.call(this.state.workspace, method, ...args) ?? true }, makes(method), steps.has(method))
    return answer
  }
  // Waits until the page knows something that comes with one of the next messages, and no longer than anything is going on.
  private until(known: () => boolean) {
    return new Promise<void>(done => { const look = () => { if (known() || !this.state.task) { end(); done() } }, end = store.subscribe(look); look() })
  }
  private kindOf(event: CareEvent) { return kindsOf(this.case?.settings ?? empty, this.state.workspace === 'scalp').find(k => k.kind === event.kind)! }
  // The form closes with the first press, so that a second one cannot add the same thing again. What the simulator refuses stands in the form again.
  async addCare(event: CareEvent | null) {
    if (!event) return
    store.set({plan: null})
    const {name, single} = this.kindOf(event), {day} = event, today = Number(this.case?.settings.ageDays ?? 0), on = `${name} on day ${day.toLocaleString('en')}`, sections = new Set(this.case?.sections), before = this.case?.steps ?? 0
    const done = single ? await this.apply({[single]: day}).then(() => eventsOf(this.case?.settings ?? empty).some(e => e.kind === event.kind))
      : await this.change(day > today ? 'Planning it' : `Growing from day ${day.toLocaleString('en')} on`, 'addEvent', event)
    if (!done) { if (!this.state.plan) store.set({plan: event}); return }
    const find = () => this.case?.events.find(e => e.id === done) as CareEvent | undefined
    // When something newer was asked for meanwhile, this one comes with the hair of that.
    if (!single) await this.until(() => !!find())
    const added = single ? undefined : find(), say = (text: string, more?: Action) => { if ((this.case?.steps ?? 0) > before + 1) tell(text); else this.offerUndo(text, more) }
    store.set({freshCare: single ? event.kind : added?.id})
    const nothing = added && idle(added, this.case?.grown), other = event.kind === 'split' ? this.case?.sections.find(id => !sections.has(id)) : undefined, half = event.where?.locs?.[0]
    if (nothing) return say(nothing.all ? `${on} changed nothing. ${nothing.text}` : `${on}. ${nothing.text}`)
    // Two locs only shows one of the halves.
    if (other && half) return say(`${on}. The other half of ${half} is ${other}.`, this.state.workspace === 'pair' ? {label: 'Show both halves', onClick: () => void this.act('Opening ' + other, 'choose', half, other)} : undefined)
    say(`${on}. ${day > today ? 'It happens when time gets there.' : 'The day is on the time track.'}`)
  }
  changeCare(event: CareEvent) {
    const {single} = this.kindOf(event)
    if (single) return this.apply({[single]: event.day}).then(() => true)
    return this.change('Growing with the change', 'setEvents', this.case!.events.map(e => e.id === event.id ? event : e))
  }
  async removeCare(event: CareEvent) {
    const {name, single} = this.kindOf(event)
    if (single) await this.apply({[single]: -1}); else if (!await this.change('Growing without it', 'removeEvent', event.id)) return
    this.offerUndo(`${name} on day ${event.day.toLocaleString('en')} is taken off, as if it had never been done.`)
  }

  // Locs of their own hairs, or those with a solid body. Neither kind comes from the other, so it says which ones stand there now.
  realHairs(on: boolean) { return this.offer(on ? 'New locs, grown hair by hair. They start short on day 0.' : 'These are the older locs.', this.apply({[switchKey]: on})) }

  // Everything as on the very first visit.
  startOver() { return this.offer('Everything is back to the start.', this.act('Starting again', 'loadPreset', 3, true)) }
  // Any number can be a head. Going on from the number of the last one would show the same few heads after every start.
  anyHead = () => 1 + Math.floor(Math.random() * 2147483645)
  randomize() {
    this.stopGrowing()
    const {length} = this.case?.locks ?? [], kept = `${length} locked ${length === 1 ? 'setting' : 'settings'} stayed the same.`
    void this.offer(length ? `Another head. ${kept}` : 'Another head.', this.act('Making another head', 'randomize', undefined, this.anyHead(), true), length ? {label: 'Which?', onClick: () => store.set({dialog: 'locks'})} : undefined)
  }
  // The head that belongs to a number. All other settings stay.
  setHead(seed: number) { this.stopGrowing(); void this.offer(`Head ${seed} is on screen.`, this.act('Making another head', 'set', 'seed', seed)) }
  // Tells what was done and offers to take it back, if it really was done.
  async offer(text: string, work: Promise<unknown>, more?: Action) {
    const before = this.case?.steps
    await work
    if (this.case?.steps !== before) this.offerUndo(text, more)
  }
  // The offer ends with the next step. Later it would take back something else.
  offerUndo(text: string, more?: Action) { this.offered = {steps: this.case?.steps, id: tell(text, {action: {label: 'Undo', onClick: () => this.undo()}, cancel: more})} }
  private offered: {steps?: number; id: string | number} | null = null
  private endOffer() { if (this.offered) { untell(this.offered.id); this.offered = null } }
  // The newest change goes first, also when it is still waiting for its turn or on its way.
  undo() {
    this.stopGrowing()
    const waiting = this.queue.pop()
    if (waiting) { this.dropped.push(waiting); store.set({draft: Object.assign({}, this.underway, ...this.queue), dropped: this.dropped.length }); return }
    if (this.case?.canUndo || this.applying) void this.travel('Going back', 'undo')
  }
  redo() {
    this.stopGrowing()
    const waiting = this.dropped.pop()
    if (waiting) { this.queue.push(waiting); store.set(s => ({draft: {...s.draft, ...waiting}, dropped: this.dropped.length})); void this.flush(); return }
    // While a step back is on its way, only the simulator knows what comes after it.
    if (this.case?.canRedo || this.travels) void this.travel('Going forward', 'redo')
  }
  private travels = 0
  // What can only be seen in another view brings that view to the front.
  private async travel(text: string, method: 'undo' | 'redo') {
    const {workspace} = this.state, before = this.case
    this.travels++
    await this.act(text, method)
    this.travels--
    const after = this.case
    if (this.state.workspace !== workspace) { if (this.state.workspace === this.front) tell(`That step was made in the view “${viewOf(this.front).name}”.`) }
    else if (workspace === 'scalp' && before && after && !seenOnSquare(before, after)) {
      const keys = Object.keys(after.settings).filter(key => after.settings[key] !== before.settings[key]), item = keys.length === 1 ? (setting as unknown as Record<string, Item | undefined>)[keys[0]] : undefined, value = Number(after.settings[keys[0]])
      tell(item ? `${item.label} is ${item.options?.[value] ?? reading(item).text(value)} again. The locs show it, this square of scalp doesn’t.` : 'That step was about the locs. Full head and Two locs show it, this square of scalp doesn’t.')
    }
  }

  // ---- Real physics ----------------------------------------------------------------------

  // The button shows at once what was asked for. The simulator first lets the hairs of the two locs meet, if they still have to.
  private switching = 0
  async physics(on = !this.state.physics, tool?: Tool) {
    const {workspace, physics} = this.state
    if (on === physics) { if (tool) this.take(tool); return }
    this.switched(on, tool)
    this.switching++
    if (!on && this.case?.stale) await this.run('Updating the hair', () => this.ask('pause'), true)
    else await this.call(on ? 'play' : 'pause')
    if (--this.switching || this.state.workspace !== workspace) return
    const playing = !!this.case?.playing
    if (playing !== this.state.physics) this.switched(playing)
  }
  private switched(on: boolean, tool?: Tool) {
    const {workspace, tool: now} = this.state
    store.set({physics: on})
    if (on) this.take(tool ?? (moves(now) || now === 'cut' ? now : viewOf(workspace).tools[0])); else if (moves(now)) this.take('look')
  }
  private take(tool: Tool) { this.viewer.setTool(tool); if (tool !== 'hair') void this.point(null); store.set({tool, cut: null}); this.brighten() }
  // The hair that was taken last is bright while it is the one that counts: with the hair tool in the hand, on the chosen loc, and on a square of scalp.
  private brighten(anew = false) {
    const state = this.case, {extras} = this.viewer, hair = state?.released.find(r => r.id === state.hair), id = hair && (state!.plot || this.state.tool === 'hair' || hair.owner === state!.selected) ? hair.id : ''
    if (extras.chosenHair === id && !anew) return
    extras.chosenHair = id; extras.refresh(); this.viewer.invalidate()
  }
  // What moves the hair or the head needs physics, so that goes on with it. Without a tool a drag turns the view.
  setTool(tool: Tool) { if (moves(tool)) void this.physics(true, tool); else this.take(tool) }

  // ---- Time -----------------------------------------------------------------------------

  widen() { store.set(s => ({span: widerSpan(s.span)})) }
  setSpan(span: number) { store.set({span}) }
  // Let time run along the track. Every step shows the shape of all locs. The
  // hairs follow where it stops.
  async grow() {
    if (this.state.growing || !this.case) return
    const {span} = this.state, last = lastDay(this.case.settings), run = ++this.runs
    let day = Number(this.case.settings.ageDays), before = performance.now()
    if (day >= span * .98) day = 0
    store.set({growing: true})
    const speed = span / 14
    while (this.state.growing && run === this.runs && day < span) {
      const now = performance.now()
      day = Math.min(span, day + speed * Math.min(1.2, (now - before) / 1000)); before = now
      const ageDays = Math.min(Math.round(day), last)
      store.set(s => ({draft: {...s.draft, ageDays}}))
      this.reached = ageDays
      try { await this.client.look(this.state.workspace, {ageDays}) } catch { break }
      await this.shapesShown()
      if (ageDays === last) break
    }
    if (run === this.runs) await this.stopGrowing()
  }
  private runs = 0
  private reached: number | null = null
  // The day that time has reached becomes that of the case at once, before anything that
  // is asked for next. The picture of it may still be on its way.
  // Without `keep` another day is chosen in the same breath.
  stopGrowing(keep = true) {
    if (!this.state.growing) return
    const day = this.reached
    this.reached = null; store.set({growing: false})
    if (keep && day !== null) return this.apply({ageDays: day})
  }
  // Stops what runs through time, on the day that it has reached. Locs that are only about to grow stop as soon as they have begun.
  get stoppable() { const {growing, rising, laying, making, draft} = this.state; return growing || !!rising || making?.step === 'work' && !laying && !!{...this.case?.settings, ...draft}['hair.on'] }
  private ending = false
  stopHere() { this.stopGrowing(); if (this.state.rising) this.client.stop(); else this.ending = !!this.state.making }
  // Everything stays as it was before. Whoever presses it sees at once that it was heard.
  cancel() {
    const {making} = this.state
    if (!cancels(this.state) || !making) return
    if (making.back) { this.undo(); return }
    store.set({making: {...making, text: 'Stopping', given: true}})
    this.client.stop()
  }
  // When nothing is growing or waiting to be applied anymore.
  async still() {
    this.stopGrowing()
    while (this.state.growing || this.applying || this.queue.length) await new Promise(r => setTimeout(r, 30))
  }
  private shapesShown() {
    return new Promise<void>(resolve => { this.shownWaiters.push(resolve); setTimeout(resolve, 2500) })
  }

  // ---- Workspaces and files ----------------------------------------------------------------

  // How many requests for a view are on their way, whether the first one has been sent, and the view that the simulator has on screen.
  private openings = 0
  private sent = false
  private front: Workspace = 'head'
  // The page goes to another view. `back`: the browser's history is there already.
  private enter(workspace: Workspace, back = false) {
    const view = viewOf(workspace), {growing, draft, together} = this.state
    this.endOffer()
    // Collected changes and a time that is running come along.
    const kept = !together ? growing && 'ageDays' in draft ? {ageDays: draft.ageDays} : empty : workspace === 'scalp' ? draft : without(draft, 'square.')
    this.cameFrom = null; this.viewer.named = false; this.restAt(null)
    store.set(s => ({workspace, draft: kept, page: '', plan: null, under: null, panel: s.panel === 'loc' || (s.panel && s.panel !== 'show' && !view.panels.includes(s.panel)) ? null : s.panel}))
    // Another view starts with hair that hangs still.
    store.set({physics: false})
    this.take('look')
    this.setLayer(this.state.layer)
    if (workspace === 'head' && !this.viewer.headLoaded) this.fetchHead()
    showAddress(workspace, back)
  }
  private arrived() { if (!this.openings) store.set({coming: null}) }
  // Another view of the same head.
  async open(workspace: Workspace, change?: Settings, back = false) {
    if (workspace === this.state.workspace && !change) return
    const from = this.state.coming ?? this.case?.settings
    // Where the square lies and how large it is stays as it was there.
    if (from || change) store.set({coming: {...untouched, ...this.state.cases[workspace]?.settings, ...from, ...change}})
    this.enter(workspace, back)
    // The first request takes the view that is asked for when it is sent.
    if (!this.sent) { await this.begun; return }
    this.openings++
    const opened = this.run(viewOf(workspace).opening, () => this.client.open(workspace, change).then(() => true), true)
    // Every view shows the same head, on the day that it has reached.
    void this.stopGrowing()
    const done = await opened
    this.openings--; this.arrived()
    if (done) this.front = workspace
    // It can't be shown, and nobody has gone on to another one.
    else if (this.state.workspace === workspace && this.front !== workspace) this.enter(this.front)
    store.set({span: spanFor(Number(this.case?.settings.ageDays ?? 0))})
  }
  // A saved case, or a trial plan. When something in it is wrong, nothing changes. Time that is running stops first, and what still
  // waits for its turn was meant for the case before. Otherwise both would go on in the one that is opened.
  openRecord(record: unknown) {
    void this.stopGrowing(); this.queue.length = 0
    return this.begun.then(() => this.client.file(record))
  }

  // ---- The 3D view -----------------------------------------------------------------------------

  // Called for every picture. An answer that is a function is called when that picture is on the page.
  onFrame(watcher: () => (() => void) | void) { this.watchers.add(watcher); return () => { this.watchers.delete(watcher) } }
  face(direction: Direction, now = false) { this.viewer.go(direction, now); store.set({facing: direction, away: false}) }
  fit() { this.viewer.fit(); store.set({away: false}) }
  // The camera moved by hand. Turning keeps the whole model in the middle. Zooming and moving the picture do not, and then there is a way back.
  // While the skin is open somebody looks at that, also as long as the camera is not there yet. Hair that arrives then must not take it back.
  private look() { const {rig} = this.viewer, {away, under} = this.state; if (!rig.flying) store.set({facing: rig.facing(), away: rig.moved || away && under !== null}) }
  setInsets(insets: Insets, now = false) { this.viewer?.setInsets(insets, now); if (this.viewer && !this.state.away) this.viewer.reframe() }
  // Longer, shorter or wider hair stays in view, unless somebody has moved the camera. A flight gets its new goal at once.
  // A hand on the model, or a turn that still runs out, goes first. The picture after it asks again.
  private follow() {
    const {viewer} = this
    this.late = !this.state.away && (viewer.dragging || viewer.rig.coasts)
    if (!this.late && !this.state.away && !viewer.holds()) viewer.reframe()
  }
  private late = false
  // Under the skin: the head is cut open under a loc, without a name under the one that is nearest to the middle of the view.
  // Two locs and a square stand on a cut piece of scalp already. Null closes it, and the camera goes back to where it was.
  private get whole() { return this.state.workspace === 'head' && !this.case?.settings.patch }
  lookUnder(id: string | null) {
    const {viewer, whole} = this, {under} = this.state
    if (id === null) {
      if (under === null) return
      const back = this.cameFrom
      this.cameFrom = null
      viewer.openSkin(null); viewer.named = false
      store.set({under: null, ...(back && {away: back.away})})
      // What was changed meanwhile can be larger than it was.
      if (back) { viewer.fly(back.view); this.follow() }
      return
    }
    if (whole) id ||= viewer.nearest()
    const place = whole ? viewer.placeUnder(id) : null
    if (whole && !place) { tell('The middle of the picture shows no scalp. Turn the head first, or click a loc.'); return }
    this.cameFrom ??= {view: viewer.rig.destination.to, away: this.state.away}
    // The card with the names takes room, but the view must not fly back to all of the hair for that.
    store.set({under: id, away: true, over: null})
    viewer.openSkin(place); viewer.named = true
    // First the card with the names takes its room, then the camera goes to what is left of the screen.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (this.state.under === id) viewer.lookUnder() }))
  }
  private cameFrom: {view: View; away: boolean} | null = null
  setLayer(layer: Layer) { this.viewer.setLayer(layerIn(this.state.workspace, layer)); store.set({layer}); this.follow() }
  setView(change: Partial<Pick<AppState, 'light' | 'felt' | 'shadows' | 'grid' | 'flat' | 'finest' | 'probes' | 'trace'>>, sure = false) {
    const {viewer} = this
    // Very much hair in full detail needs a yes first.
    if (change.finest && !sure && viewer.hair.fullBytes > 1.2e9) { store.set({dialog: 'finest'}); return }
    if (change.light) viewer.setLight(change.light)
    if (change.felt !== undefined) viewer.setFelt(change.felt)
    if (change.shadows !== undefined) viewer.setShadows(change.shadows)
    if (change.grid !== undefined) viewer.floor.gridOn = change.grid
    if (change.flat !== undefined) viewer.setFlat(change.flat)
    if (change.finest !== undefined) viewer.fixedLevel = change.finest ? 'full' : null
    if (change.probes !== undefined) { viewer.extras.showProbes = change.probes; viewer.extras.refresh() }
    if (change.trace !== undefined) { viewer.extras.trace = change.trace; viewer.extras.refresh() }
    viewer.invalidate()
    store.set(change)
  }

  // Hide all panels, or bring them back. A tap on the picture brings them back too.
  hide(alone = !this.state.alone) {
    if (alone === this.state.alone) return
    store.set({alone})
    if (alone) tell(matchMedia('(pointer: coarse)').matches ? 'Tap the picture to bring the panels back.' : 'Press Esc or click the picture to bring the panels back.', {id: 'alone', duration: 2500}); else untell('alone')
  }

  // A mouse that stays where it is for a moment asks what is there.
  private rests: ReturnType<typeof setTimeout> | undefined
  private restAt(over: AppState['over']) {
    clearTimeout(this.rests)
    if (this.state.over) store.set({over: null})
    if (over) this.rests = setTimeout(() => { if (!this.viewer.named && !this.viewer.dragging) store.set({over}) }, 450)
  }
  private tap(hit: Hit | null, aim: Aim) {
    this.restAt(null)
    if (this.state.alone) { this.hide(false); return }
    if (this.state.tool === 'hair') { void this.pickHair(aim); return }
    if (this.state.tool === 'cut') { if (hit?.kind === 'loc') void this.cutLoc(hit.id, hit.at!); return }
    // The cut side of the scalp tells what its layers are.
    if (hit?.kind === 'head' && hit.cut && !this.whole) { if (this.state.under === null) this.lookUnder(''); return }
    if (this.state.workspace === 'scalp') {
      const {physics} = this.state
      if (hit) tellAnew('pull', physics ? 'Choose “Pull a hair” first.' : 'Switch real physics on to pull hairs.', {action: {label: physics ? 'Pull a hair' : 'Switch on', onClick: () => void this.physics(true, 'hair')}})
      return
    }
    if (hit?.kind === 'loc') {
      // A part that was cut off belongs to its loc.
      const id = this.viewer.hair.find(hit.id)?.info.of ?? hit.id
      this.choose(id, hit.at)
      // The opening goes along to the other loc.
      if (this.state.under !== null && this.whole) this.lookUnder(id)
    }
    else if (this.case?.selected) this.leave()
  }
  choose(id: string, at = 0) {
    // A hair that was pointed out belongs to the loc that is left.
    if (id !== this.case?.selected) this.viewer.extras.find(null)
    this.viewer.choose(id)
    store.set({held: at})
    void this.call('choose', id)
  }
  // Scissors go through a loc where it was tapped. What comes off falls, and can be taken into the hand.
  private async cutLoc(id: string, at: number) {
    const place = this.viewer.across(id, at)
    store.set({cut: null})
    if (!place) return
    const whole = wholeName(id), made = await this.act('Cutting ' + whole, 'cutLoc', {id, arcMm: place.mm}) as {forceN: number; arcMm: number; part: string} | null | undefined
    // A mouse that came to rest just before the cut has pointed there once more.
    store.set({cut: null})
    if (made) this.offerUndo(`${whole === id ? `${id} is cut ${Math.round(made.arcMm)} mm from the skin` : `The piece of ${whole} is cut in two`}. Estimated force at the scissors: ${force(made.forceN)}.`)
  }
  leave() { this.viewer.choose(''); this.viewer.extras.find(null); if (this.state.panel === 'loc') this.show(null); void this.call('deselect') }

  // Takes back every turn of the head, and with `middle` also every way through the room.
  upright(middle = false) { return this.act('Standing the head upright', 'straighten', middle, middle ? null : this.viewer.upright()) }
  // Makes room where two locs lie inside each other, and says when there was nothing to do.
  async makeRoom() {
    const deep = () => this.case?.info?.clearance?.overlap ?? 0, before = deep(), mm = (value: number) => value.toFixed(value < .1 ? 2 : 1) + ' mm'
    if (before < .005) { tell('No two locs lie inside each other, so nothing had to move.'); return }
    await this.act('Letting the locs find room', 'settleContact')
    this.offerUndo(deep() < .005 ? `The locs lay up to ${mm(before)} inside each other. Now they only touch.` : `The locs lay up to ${mm(before)} inside each other. Now it is at most ${mm(deep())}.`)
  }

  // ---- Single hairs and pairs -----------------------------------------------------------------------

  // The hair that the hand would take lights up while the pointer moves. The
  // simulator answers one question at a time, always the newest.
  private aim: Aim | null = null
  private pointed = 0
  private pointing = false
  private lit = ''
  private async point(aim: Aim | null) {
    this.aim = aim
    if (this.pointing) return
    this.pointing = true
    for (let asked: Aim | null | undefined; asked !== this.aim;) {
      asked = this.aim
      const found = asked && await this.ask('hairAt', asked.ray, asked.tolerance, asked.pixel, asked.skin).catch(() => null) as FoundHair | null
      this.pointed = performance.now()
      if (found || this.lit) this.viewer.point(this.aim && found ? found.line : null)
      this.lit = this.aim && found ? found.id : ''
    }
    this.pointing = false
  }
  // Where the hand has a hair: the number of one of its points.
  grip = {id: '', index: -1}
  // A click takes one hair out of its loc, so that it can be looked at and
  // pulled. Nothing has to be chosen before.
  private async pickHair(aim: Aim) {
    const found = await this.call('hairAt', aim.ray, aim.tolerance, aim.pixel, aim.skin) as FoundHair | null | undefined
    if (!found) { if (found === null) tell('No hair there. Zoom in a little and press right on a hair.'); return }
    if (found.free) await this.call('selectHair', found.id)
    else {
      if (!this.case?.plot && found.owner !== this.case?.selected) await this.call('choose', found.owner)
      if (!await this.act('Taking the hair out', 'takeHair', found.kind === 'root' ? found.serial : found.id)) return
    }
    this.grip = {id: found.id, index: Math.max(1, found.index)}
    await this.call('setGrip', shareOf(found.line, this.grip.index))
  }
  // The place of the dot on a hair that is out, as a share of its length. Whoever drags the dot holds the hair there.
  holdAt(percent: number) { this.grip = {id: '', index: -1}; void this.call('setGrip', percent) }
  // A drag takes the hair under the pointer right where it is touched.
  private async holdHair(aim: Aim) {
    void this.point(null)
    const held = await this.call('pullHair', aim.ray, aim.tolerance, aim.pixel, aim.skin) as {id: string; index: number; at: number[]} | null | undefined
    if (!held) return null
    this.grip = {id: held.id, index: held.index}
    return held.at
  }
  // Point out where one hair of the chosen loc runs, without moving it. One that reaches over to the other loc is seen as far as
  // that place, `crosses` mm from its root, together with the beginning of both locs. Otherwise a long hair leaves its root very small.
  async showHair(serial: number, crosses = 0) {
    const found = await this.call('showHair', serial) as {line: number[][]; free: boolean} | undefined
    if (!found) return
    const {viewer} = this, pair = crosses ? this.case?.pair ?? [] : []
    const roots = pair.flatMap(id => { const live = viewer.hair.find(id)?.live; return live ? beginning(Array.from({length: live.length / 3}, (_, i) => [...live.subarray(3 * i, 3 * i + 3)]), 10) : [] })
    viewer.extras.find(found.free ? null : found.line)
    viewer.inspect(crosses ? [...beginning(found.line, crosses + 3), ...roots] : found.line, this.case?.selected || this.case?.pair[0])
    this.away()
  }
  // The same without going there, for the next hair. Where none stands, and with null, the mark goes away.
  async markHair(serial: number | null) {
    const found = serial === null ? null : await this.ask('showHair', serial).catch(() => null) as {line: number[][]; free: boolean} | null
    this.viewer.extras.find(found && !found.free ? found.line : null)
    this.viewer.invalidate()
  }
  // Another place of the head comes under the square of scalp.
  moveSquare(place: string) { return this.act('Moving the square', 'moveTo', place) }
  async takeHair(serial: number) {
    const found = await this.act('Taking the hair out', 'takeHair', serial) as {line: number[][]} | undefined
    if (!found) return
    this.viewer.extras.find(null)
    this.viewer.inspect(found.line, this.case?.selected)
    this.away(); this.setTool('hair')
  }
  async lookAtPair([a, b]: [string, string], alone: boolean) {
    await this.call('choose', a, b)
    if (alone && !this.case?.settings.patch) await this.call('isolate', true)
    this.viewer.focus(a, true); this.away()
  }
  async goToLoc(id: string) {
    // In a view with two locs it may have to be made first.
    if (this.viewer.hair.find(id)) this.choose(id); else await this.act('Opening loc ' + id, 'choose', id)
    // Two locs are seen beside each other, whole, with the chosen one marked.
    if (!this.whole) { this.face('threeQuarter'); return }
    const view = this.viewer.near(id)
    if (!view) return
    // With an open skin it is opened there, and closing it leads to that loc.
    if (this.state.under !== null && this.whole) { this.cameFrom = {view, away: true}; this.lookUnder(id) } else this.viewer.fly(view)
    this.away()
  }
  // The view that was saved with a case.
  lookLike(camera: {yaw: number; pitch: number; height: number; center: number[]; lens?: number}) {
    const {rig} = this.viewer
    this.viewer.fly(rig.fromRecord(camera), true)
    this.look()
  }
  // A close-up was asked for, so the way back should be in sight.
  away() { store.set({away: true}) }
  copy(text: string, told: string) {
    navigator.clipboard.writeText(text).then(() => tell(told), () => warn('The browser did not allow copying. The text is: ' + text))
  }

  show(panel: PanelName | null, page = '') { store.set(s => ({panel, page, plan: panel === 'growth' ? s.plan : null})) }
  // Opens the card of a setting. The setting lights up there.
  showSetting(key: string, panel: PanelName, page = '') { this.show(panel, page); setTimeout(() => store.set({spotlight: key}), 60) }
}
export const lab = new Lab()
