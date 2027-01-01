// Locs that are made of their own hairs grow in the workers that draw them, side
// by side and in short rounds. The simulator only says which locs a case needs
// (`ungrown`, `coming`), waits for them (`waits`, `due`), and lays their guides
// (`finish`). So the page hears how far it is, growing can be stopped, and what
// was grown is already where the hairs are drawn.
import {shortName} from '../../lab/guides.js'
import {growTogether, helper} from '../../lab/hair/crew.js'
import {tell} from '../../lab/hair/grown.js'
import type {Case, Sim} from './history'

type Hand = (message: object) => Promise<any>
interface Helper { hand: Hand; leave(): void }
// `stopped` = somebody has had enough, `skipped` = something newer is waiting.
export interface Watch { onRound(round: {day: number; from: number; to: number}): void; stopped(): boolean; skipped(): boolean }

/** The part of a worker that draws hairs. `takes` answers what the simulator asks through their own port, and says whether a message was for it.
 * `rest` tells how long finished hairs should wait [ms]: while locs grow, the next round comes first. */
export function help(port: MessagePort) {
  const work = helper()
  let until = 0
  return {
    takes(data: any) {
      if (data.kind !== 'grow') return false
      try { port.postMessage({kind: 'grown', ticket: data.ticket, answer: work(data.message)}) }
      catch (error) { port.postMessage({kind: 'grown', ticket: data.ticket, error: error instanceof Error ? error.message : String(error)}) }
      // The next round follows at once. When none comes, growing was given up.
      until = data.message.last ? 0 : performance.now() + 1500
      return true
    },
    get rest() { return Math.max(0, until - performance.now()) },
  }
}
const skip = Symbol('skip'), left = Symbol('left')

// The other end of `help`. `leave` is for a worker that will not answer any more.
function helperAt(port: MessagePort): Helper {
  const open = new Map<number, {resolve(answer: unknown): void; reject(error: unknown): void}>()
  let ticket = 0
  port.onmessage = ({data}) => {
    const waiting = open.get(data.ticket)
    open.delete(data.ticket)
    if (data.error) waiting?.reject(Error(data.error)); else waiting?.resolve(data.answer)
  }
  return {
    hand: message => new Promise((resolve, reject) => { open.set(++ticket, {resolve, reject}); port.postMessage({kind: 'grow', ticket, message}) }),
    leave() { port.close(); for (const {reject} of open.values()) reject(left); open.clear() },
  }
}

/** The simulator's part. */
export class Crew {
  /** Is something growing at the moment? */
  busy = false
  /** Guides that were worked out before, by their short names. */
  known: Record<string, object> = {}
  private readonly helpers: Helper[]

  constructor(ports: MessagePort[]) { this.helpers = ports.map(helperAt) }
  /** A new worker has taken the place of one that is gone. What was growing starts again with it. */
  replace(i: number, port: MessagePort) { const gone = this.helpers[i]; this.helpers[i] = helperAt(port); gone.leave() }

  private async grow(sim: Sim, of: Case, watch: Watch) {
    // Where the guide is known already, the loc can stand. Its hairs then grow where somebody needs them.
    const items = (sim.ungrown(of) as {h: object; name: string; place: number}[]).filter(({name}) => {
      const guide = this.known[shortName(name)]
      if (guide) tell(name, guide)
      return !guide
    })
    if (!items.length) return {day: of.settings.ageDays as number, stopped: false}
    this.busy = true
    try {
      for (;;) try { return await growTogether({items, settings: of.settings, hands: this.helpers.map(h => h.hand), whole: of.pair, ...watch}) }
      catch (error) { if (error !== left) throw error }
    } finally { this.busy = false }
  }

  /** Before an action that shows another case at once: a look, a step back, a file. False when it was stopped; nothing has changed then. */
  async before(sim: Sim, next: Case | null, watch: Watch) { return !next || !(await this.grow(sim, next, watch)).stopped }

  /** After any other action: grows what its case still needs. When that is stopped, the case stays on the day that all locs have reached. With `whole`
   * it has to get to its own day: then stopping is a failure. False when something newer took its place: then `due` still says what is missing.
   * After a failure the case is nothing that could be shown. Whoever asked has to take it back. */
  async after(sim: Sim, watch: Watch, whole = false) {
    if (!sim.due) return true
    try {
      const pair = sim.due.resetSections ? sim.homePair : sim.pair
      const {day, stopped} = await this.grow(sim, {settings: sim.settings, edits: sim.edits, pair, events: sim.events},
        {...watch, stopped() { if (watch.skipped()) throw skip; return watch.stopped() }})
      if (stopped && whole) throw Error('Stopped. The view is as it was.')
      sim.finish(day)
      if (stopped) sim.notice('Growing was stopped on day ' + day.toLocaleString('en-US') + '.')
      return true
    } catch (error) {
      if (error === skip) return false
      sim.due = null
      throw error
    }
  }
}
