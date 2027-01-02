// One row of steps for all three views.
//
// Each view has a case of its own in the simulator, but all of them show one
// head. So undo takes back the newest step wherever it was made, and a change of
// view is no step. A step is kept as the case that was on screen before it,
// together with its view. What changed the head is taken back in the view on
// screen. What can only be seen in another view, such as a pull, brings that
// view to the front.
//
// One more case is kept to compare with. It is the same one for all views, too.
import {sameValue} from '../../lab/case-file.js'
import {adjacent} from '../../lab/grid.js'
import {checkEvents} from '../../lab/hair/events.js'
import {switchKey} from '../../lab/hair/settings.js'
import {squareKeys} from '../../lab/scalp/square-settings.js'
import type {Simulation} from '../../lab/simulation.js'
import type {KeptLoc, Settings, Standing, Workspace} from './protocol'

export type Sim = InstanceType<typeof Simulation>
// What the views have in common, in the form that `Simulation.adopt` takes.
export interface Head { settings: Settings; locks: Iterable<string>; edits: object; pair: string[]; care: object[]; cuts: object[] }
// A case whose locs may have to grow or to be laid, in the form that `Simulation.ungrown` and `Simulation.laying` take.
export interface Case { settings: Settings; edits: object; pair: string[]; events: object[]; older?: boolean }
// A case as `Simulation.entry` keeps it.
type State = any
// `swapped`: the step after this case changed it over with the kept one.
interface About { view: Workspace; head: Head; crossing: boolean; swapped?: boolean }

// So many cases of each view are kept besides the steps. They bring back what hands did there.
const keptStates = 4

const crownPair = (sim: Sim): string[] => sim.homePair
/** What another view takes over from this one. The place of the square of scalp is not part of the head, and a head that is still parted anew has the two locs of a new parting. */
export function headOf(sim: Sim): Head {
  const {settings, locks, edits, care, pair, cuts} = (sim as any).shared ?? sim
  return {settings: {...settings}, locks: [...locks], edits, care, cuts, pair: (sim.due?.resetSections ? crownPair(sim) : pair).slice()}
}
const plain = (settings: Settings) => Object.fromEntries(Object.entries(settings).filter(([key]) => key !== 'patch' && !squareKeys.includes(key)))
/** Is it the same head? The chosen pair only counts where it is all that is on show. */
export const sameHead = (a: Head, b: Head, pairs = false) => sameValue(plain(a.settings), plain(b.settings)) && sameValue(a.edits, b.edits) && sameValue(a.care, b.care) && sameValue(a.cuts, b.cuts) && (!pairs || a.pair.every(id => b.pair.includes(id)))

export class History {
  readonly past: State[] = []
  readonly future: State[] = []
  /** Steps made or taken back in all views, so that an offer to undo ends with the next one. */
  steps = 0
  private readonly known = new WeakMap<State, About>()
  private readonly kept = new Map<string, State[]>()
  // What a view had before the last thing that was brought into it.
  private left: State | null = null
  // The case to compare with.
  private one: State | null = null
  /** Another number means that another case is kept. */
  keeps = 0
  private get base() { return this.one }
  private set base(state: State | null) { if (state !== this.one) { this.one = state; this.keeps++ } }

  /** Makes a view part of this history. From here on every case that the view keeps knows its view and its head. */
  join(sim: Sim) {
    const keep = sim.entry.bind(sim), swap = sim.swapBaseline.bind(sim)
    sim.entry = (label = '') => { const state = keep(label); this.known.set(state, {view: sim.workspace as Workspace, head: headOf(sim), crossing: false}); return state }
    Object.defineProperty(sim, 'baseline', {configurable: true, get: () => this.base, set: (state: State | null) => { this.base = state }})
    Object.assign(sim, {
      swapBaseline: (at?: Standing) => this.swap(sim, swap, at),
      growBeside: (change: Settings, events: object[]) => this.beside(sim, change, events),
      keptGrowth: (id?: string) => this.keptGrowth(sim, id),
    })
    this.hand(sim)
  }
  private hand(sim: Sim) { Object.assign(sim, {past: this.past, future: this.future}) }

  // ---- A change of view --------------------------------------------------------

  /** `sim` takes over the head of another view. That is no step. When it had this head before, what hands did to it there comes back as well. False when it has it already. */
  over(sim: Sim, head: Head) {
    const state = this.stateFor(sim, head), other = !sameHead(headOf(sim), head, sim.workspace === 'pair')
    this.left = null
    if (state) {
      const states = this.kept.get(sim.workspace)!
      states.splice(states.indexOf(state), 1)
      sim.halt(); this.keep(sim.entry())
      sim.bringBack(state)
    }
    this.quietly(sim, () => sim.adopt(head as Sim))
    return other
  }
  // The case in which a view had this head before, when that is not the one that it has now.
  private stateFor(sim: Sim, head: Head): State | undefined {
    const pairs = sim.workspace === 'pair'
    return sameHead(headOf(sim), head, pairs) ? undefined : this.kept.get(sim.workspace)?.findLast(s => (s.inventory || !s.settings[switchKey]) && sameHead(this.known.get(s)!.head, head, pairs))
  }
  /** What has to be laid before a view takes over that head: the case that comes back with it, when its guides are gone. */
  returning(sim: Sim, head: Head): Case[] { const state = this.stateFor(sim, head); return state && !state.inventory ? [this.caseOf(sim, state)] : [] }
  private caseOf(sim: Sim, state: State): Case {
    return {settings: {...state.settings, gravity: state.generatedAt, ...state.formedWith}, edits: state.edits, pair: state.due?.resetSections ? crownPair(sim) : state.pair, events: state.events ?? [], older: state.older}
  }
  /** The case that a view had before it took over another head, or before a file came into it. False when nothing of it is kept. */
  takeBack(sim: Sim) {
    const states = this.kept.get(sim.workspace), at = this.left ? states?.indexOf(this.left) ?? -1 : -1
    this.left = null
    if (at < 0) return false
    sim.bringBack(states!.splice(at, 1)[0])
    return true
  }
  // Something that makes no step of its own. What was there before stays at hand.
  private quietly<T>(sim: Sim, work: () => T): T {
    const own: State[] = []
    Object.assign(sim, {past: own, future: []})
    try { return work() } finally { this.hand(sim); if (own.length) this.keep(own[0]) }
  }
  private keep(state: State) {
    const {view} = this.known.get(state)!, states = this.kept.get(view) ?? []
    // A case whose locs never finished growing has nothing that could come back.
    if (state.due) return
    this.left ??= state
    this.kept.set(view, [...states, state].slice(-keptStates))
  }

  // ---- A case to compare with ------------------------------------------------------

  // The head of the kept case as it stands there: on that day, and with those two locs when they are neighbours on it.
  private keptHead(sim: Sim, {day, pair}: Standing = {}): Head {
    const {head} = this.known.get(this.base)!, settings = {...head.settings, ageDays: day ?? head.settings.ageDays}
    if (!pair) return {...head, settings}
    const grid = sim.gridOf({settings, events: head.care, edits: head.edits}) as {id: string}[], [a, b] = pair.map(id => grid.find(h => h.id === id))
    return {...head, settings, pair: a && b && adjacent(a, b) ? pair : head.pair}
  }
  /** Whether the kept case can come back just as it was, with all that hands did to it. Elsewhere, and on another day, only its head can. */
  asKept(sim: Sim, at?: Standing) {
    if (!this.base) return false
    const {view, head} = this.known.get(this.base)!, there = this.keptHead(sim, at)
    return view === sim.workspace && there.settings.ageDays === head.settings.ageDays && (view !== 'pair' || there.pair.every(id => head.pair.includes(id)))
  }
  // Another head in the view on screen, as one step. The chosen loc stays chosen where there is one of that name.
  private bring(sim: Sim, head: Head) {
    const {selected} = sim as {selected: string}
    sim.adopt(head as unknown as Sim)
    if (selected && (sim.independent ? sim.pair.includes(selected) : (sim.gridOf() as {id: string}[]).some(h => h.id === selected))) sim.selected = selected
  }
  // The kept case and the one on screen change places. `swap` is what the simulator does when it is one of this view.
  private swap(sim: Sim, swap: () => void, at?: Standing) {
    if (!this.base) return
    const last = this.past.at(-1)
    if (this.asKept(sim, at)) swap()
    else {
      const head = this.keptHead(sim, at)
      if (sameHead(headOf(sim), head, sim.workspace === 'pair')) { sim.notice('The kept case is the same as the one on screen.'); return }
      sim.halt()
      const now = sim.entry('Baseline')
      this.bring(sim, head)
      this.base = now
    }
    const state = this.past.at(-1)
    if (state && state !== last) this.known.get(state)!.swapped = true
  }
  // A step back or forward over such a change brings the kept case back to its place, too. `left` is the case that leaves the screen.
  private swapBack(state: State, left: State) { if (this.known.get(state)?.swapped && left) { this.known.get(left)!.swapped = true; this.base = left } }
  // Keeps the case on screen and grows the same head once more, with other settings and another list of what is done to it. One step.
  private beside(sim: Sim, change: Settings, events: object[]) {
    sim.halt()
    const now = sim.entry('Baseline'), head = headOf(sim)
    this.bring(sim, {...head, settings: {...head.settings, ...change}, care: checkEvents(events)})
    this.base = now
  }
  // What a loc of the kept case says about itself on the day on screen.
  private keptGrowth(sim: Sim, id: string = sim.active): KeptLoc | null {
    if (!this.base) return null
    const head = this.keptHead(sim, {day: Number(sim.settings.ageDays)})
    return {settings: head.settings, events: head.care as KeptLoc['events'], loc: sim.growthIn(head, id)}
  }

  // ---- Steps ---------------------------------------------------------------------

  /** Runs an action of `sim` and counts its steps. While the locs of a newly opened view still grow, the simulator keeps no case of it. Then a light one is kept here, so that the first change can be taken back too. */
  act<T>(sim: Sim, work: () => T): T {
    const {steps} = sim, {length} = this.past, before = sim.due && this.fresh === sim ? sim.entry() : null
    try { return work() } finally {
      const made = sim.steps - steps
      if (before && made && this.past.length === length) { sim.remember(before); this.fresh = null }
      this.steps += made
    }
  }
  /** The view whose locs still grow because it was opened, not because something in it was changed. */
  fresh: Sim | null = null

  /** What the next step back or forward needs. `here`: it is done in the view on screen. Otherwise `view` comes to the front. */
  next(sim: Sim, back: boolean): {view: Workspace; here: boolean} | null {
    const state = (back ? this.past : this.future).at(-1)
    if (!state) return null
    const {view, head, crossing} = this.known.get(state)!
    return {view, here: view === sim.workspace || !crossing && !sameHead(head, headOf(sim))}
  }
  /** Cases whose locs have to be grown or laid before that step, in the view that will show it. */
  needs(sim: Sim, to: Sim, back: boolean): Case[] {
    const state = (back ? this.past : this.future).at(-1), {view, head, crossing} = this.known.get(state)!, all: Case[] = []
    const taken = ({settings, edits, care, pair}: Head) => ({settings: to.dressed({...settings, patch: to.settings.patch}) as Settings, edits, pair: to.workspace === 'pair' ? pair : to.pair, events: care})
    if (view !== to.workspace) return [...this.returning(to, head), taken(head)]
    if (to !== sim && !crossing) all.push(...this.returning(to, headOf(sim)), taken(headOf(sim)))
    // The guides of the newest steps are still there.
    if (!state.inventory) all.push(this.caseOf(to, state))
    return all
  }
  /** One step back or forward. `to` is the view that shows it: the one on screen, or the one where the step was made. */
  go(sim: Sim, to: Sim, back: boolean) {
    const from = back ? this.past : this.future, state = from.at(-1), {view, head, crossing} = this.known.get(state)!
    this.steps++
    if (view === to.workspace && (to === sim || !crossing)) {
      // It was made here. Another view first shows the head as it is now, as if somebody had gone there.
      if (to !== sim) { sim.pause(); this.over(to, headOf(sim)) }
      if (back) to.undo(); else to.redo()
      this.swapBack(state, (back ? this.future : this.past).at(-1))
      return
    }
    from.pop()
    sim.halt()
    const now = sim.entry(state.label)
    if (back) this.future.push(now); else sim.remember(now)
    this.swapBack(state, now)
    if (to === sim) { this.keep(state); this.over(sim, head) }
    else { this.known.get(now)!.crossing = true; to.bringBack(state) }
  }
  /** Forgets the case before the newest step, because its hair never came on screen. One step back then leads to what was there. */
  forgetUnseen(sim: Sim) { const state = this.past.at(-1), about = state && this.known.get(state); if (about?.view === sim.workspace && !about.crossing) this.past.pop() }
  /** Takes the newest step back for good, because what it asked for could not be made. */
  cancel(sim: Sim) { const state = this.past.at(-1); sim.undo(); this.swapBack(state, this.future.pop()) }

  /** A file replaces the case, also in another view. `work` opens it there; when it throws, nothing has changed. From there one step leads back to what was on screen before. */
  open<T>(from: Sim | null, to: Sim, work: () => T): T {
    if (!from || from === to) { const value = work(); this.steps++; return value }
    this.left = null
    from.pause()
    const before = from.entry('Open file'), value = this.quietly(to, work)
    this.known.get(before)!.crossing = true
    from.remember(before)
    this.future.length = 0
    this.steps++
    return value
  }
}
