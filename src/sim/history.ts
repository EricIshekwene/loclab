// One row of steps for all three views.
//
// Each view has a case of its own in the simulator, but all of them show one
// head. So undo takes back the newest step wherever it was made, and a change of
// view is no step. A step is kept as the case that was on screen before it,
// together with its view. What changed the head is taken back in the view on
// screen. What can only be seen in another view, such as a pull, brings that
// view to the front.
import {sameValue} from '../../lab/case-file.js'
import {switchKey} from '../../lab/hair/settings.js'
import {squareKeys} from '../../lab/scalp/square-settings.js'
import type {Simulation} from '../../lab/simulation.js'
import type {Settings, Workspace} from './protocol'

export type Sim = InstanceType<typeof Simulation>
// What the views have in common, in the form that `Simulation.adopt` takes.
export interface Head { settings: Settings; locks: Iterable<string>; edits: object; pair: string[]; care: object[] }
// A case whose locs may have to grow, in the form that `Simulation.ungrown` takes.
export interface Case { settings: Settings; edits: object; pair: string[]; events: object[] }
// A case as `Simulation.entry` keeps it.
type State = any
interface About { view: Workspace; head: Head; crossing: boolean }

// So many cases of each view are kept besides the steps. They bring back what hands did there.
const keptStates = 4

const crownPair = (sim: Sim): string[] => sim.homePair
/** What another view takes over from this one. The place of the square of scalp is not part of the head, and a head that is still parted anew has the two locs of a new parting. */
export function headOf(sim: Sim): Head {
  const {settings, locks, edits, care, pair} = (sim as any).shared ?? sim
  return {settings: {...settings}, locks: [...locks], edits, care, pair: (sim.due?.resetSections ? crownPair(sim) : pair).slice()}
}
const plain = (settings: Settings) => Object.fromEntries(Object.entries(settings).filter(([key]) => key !== 'patch' && !squareKeys.includes(key)))
/** Is it the same head? The chosen pair only counts where it is all that is on show. */
export const sameHead = (a: Head, b: Head, pairs = false) => sameValue(plain(a.settings), plain(b.settings)) && sameValue(a.edits, b.edits) && sameValue(a.care, b.care) && (!pairs || a.pair.every(id => b.pair.includes(id)))

export class History {
  readonly past: State[] = []
  readonly future: State[] = []
  /** Steps made or taken back in all views, so that an offer to undo ends with the next one. */
  steps = 0
  private readonly known = new WeakMap<State, About>()
  private readonly kept = new Map<string, State[]>()

  /** Makes a view part of this history. From here on every case that the view keeps knows its view and its head. */
  join(sim: Sim) {
    const keep = sim.entry.bind(sim)
    sim.entry = (label = '') => { const state = keep(label); this.known.set(state, {view: sim.workspace as Workspace, head: headOf(sim), crossing: false}); return state }
    this.hand(sim)
  }
  private hand(sim: Sim) { Object.assign(sim, {past: this.past, future: this.future}) }

  // ---- A change of view --------------------------------------------------------

  /** `sim` takes over the head of another view. That is no step. When it had this head before, what hands did to it there comes back as well. */
  over(sim: Sim, head: Head) {
    const pairs = sim.workspace === 'pair'
    if (!sameHead(headOf(sim), head, pairs)) {
      const states = this.kept.get(sim.workspace) ?? [], i = states.findLastIndex(s => (s.inventory || !s.settings[switchKey]) && sameHead(this.known.get(s)!.head, head, pairs))
      if (i >= 0) {
        const [state] = states.splice(i, 1)
        sim.halt(); this.keep(sim.entry())
        sim.bringBack(state)
      }
    }
    this.quietly(sim, () => sim.adopt(head as Sim))
  }
  /** The case that a view had before it took over another head. False when nothing is kept. */
  takeBack(sim: Sim) {
    const state = this.kept.get(sim.workspace)?.pop()
    if (state) sim.bringBack(state)
    return !!state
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
    if (!state.due) this.kept.set(view, [...states, state].slice(-keptStates))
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
  /** Cases whose locs have to be grown before that step, in the view that will show it. */
  needs(sim: Sim, to: Sim, back: boolean): Case[] {
    const state = (back ? this.past : this.future).at(-1), {view, head, crossing} = this.known.get(state)!, all: Case[] = []
    const taken = ({settings, edits, care, pair}: Head) => ({settings: to.dressed({...settings, patch: to.settings.patch}) as Settings, edits, pair: to.workspace === 'pair' ? pair : to.pair, events: care})
    if (view !== to.workspace) return [taken(head)]
    if (to !== sim && !crossing) all.push(taken(headOf(sim)))
    // The guides of the newest steps are still there.
    if (!state.inventory) all.push({settings: {...state.settings, gravity: state.generatedAt}, edits: state.edits, pair: state.due?.resetSections ? crownPair(to) : state.pair, events: state.events ?? []})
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
      return
    }
    from.pop()
    sim.halt()
    const now = sim.entry(state.label)
    if (back) this.future.push(now); else sim.remember(now)
    if (to === sim) { this.keep(state); this.over(sim, head) }
    else { this.known.get(now)!.crossing = true; to.bringBack(state) }
  }
  /** Takes the newest step back for good, because what it asked for could not be made. */
  cancel(sim: Sim) { sim.undo(); this.future.pop() }

  /** A file replaces the case, also in another view. `work` opens it there; when it throws, nothing has changed. From there one step leads back to what was on screen before. */
  open<T>(from: Sim | null, to: Sim, work: () => T): T {
    if (!from || from === to) { const value = work(); this.steps++; return value }
    from.pause()
    const before = from.entry('Open file'), value = this.quietly(to, work)
    this.known.get(before)!.crossing = true
    from.remember(before)
    this.future.length = 0
    this.steps++
    return value
  }
}
