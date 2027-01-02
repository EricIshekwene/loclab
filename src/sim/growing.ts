// What a case needs before it can be shown, in short rounds with a pause after
// each. So the page hears how far it is, and somebody can have enough of it.
//
// Locs that are made of their own hairs grow in the workers that draw them, side
// by side. What was grown is then already where the hairs are drawn. After that,
// as locs of the older kind do right away, they look for the place where they
// hang at rest. The simulator does that itself, round by round (`laying`). It
// says which locs a case needs (`ungrown`, `unlaid`, `coming`), waits for them
// (`waits`, `due`), and takes up what was made (`finish`).
import {shortName} from '../../lab/guides.js'
import {growTogether, helper} from '../../lab/hair/crew.js'
import {tell} from '../../lab/hair/grown.js'
import type {Case, Sim} from './history'

type Hand = (message: object) => Promise<any>
interface Helper { hand: Hand; leave(): void }
// `onRound` tells the day that all locs have reached, `onLaid` the share of the way to their place at rest.
// `stopped` = somebody has had enough, `skipped` = something newer is waiting.
export interface Watch {
  onRound(round: {day: number; from: number; to: number}): void
  onLaid(at: {share: number; locs: number}): void
  stopped(): boolean
  skipped(): boolean
}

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
  private readonly breathe: () => Promise<void>
  private readonly piece: number

  /** `breathe` lets everybody who waits have a turn. Work that is shorter than `piece` goes on without a pause [ms]. */
  constructor(ports: MessagePort[], breathe: () => Promise<void>, piece = 12) { this.helpers = ports.map(helperAt); this.breathe = breathe; this.piece = piece }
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
    // Said at once, so that it can be stopped from the beginning. Until the locs have got through the first percent of a very long time nobody hears of them.
    watch.onRound({day: 0, from: 0, to: of.settings.ageDays as number})
    try {
      for (;;) try { return await growTogether({items, settings: of.settings, hands: this.helpers.map(h => h.hand), whole: of.pair, ...watch}) }
      catch (error) { if (error !== left) throw error }
    } finally { this.busy = false }
  }

  // Lets the locs find their place at rest. What was found stays with the simulator, and the action that needs it takes it from there.
  private async lay(sim: Sim, of: Case, watch: Watch, glance = false) {
    if (!sim.unlaid(of)) return true
    this.busy = true
    try {
      // One search can follow another: the locs of day 0 come after those of the case, and a loc that was in the way looks again. Nobody knows
      // beforehand how many there are, so each of them gets four fifths of the way that is left.
      let last = performance.now(), share = 0, from = 0, before = 0
      for (const at of sim.laying(of, glance)) {
        if (at.share < before) from = share
        before = at.share; share = from + .8 * (1 - from) * at.share
        if (performance.now() - last < this.piece) continue
        watch.onLaid({share, locs: at.locs})
        await this.breathe()
        if (watch.stopped()) return false
        last = performance.now()
      }
      return true
    } finally { this.busy = false }
  }

  /** Before an action that shows another case at once: a look (`glance`), a step back, a file. False when it was stopped; nothing has changed then. */
  async before(sim: Sim, next: Case | null, watch: Watch, glance = false) { return !next || !(await this.grow(sim, next, watch)).stopped && await this.lay(sim, next, watch, glance) }

  /** After any other action: makes what its case still needs. When growing is stopped, the case stays on the day that all locs have reached. With `whole`
   * it has to get to its own day: then stopping is a failure. False when something newer took its place: then `due` still says what is missing.
   * After a failure the case is nothing that could be shown. Whoever asked has to take it back. */
  async after(sim: Sim, watch: Watch, whole = false) {
    if (!sim.due) return true
    const halted = () => { if (watch.skipped()) throw skip; return watch.stopped() }, gaveUp = () => Error('Stopped. The view is as it was.')
    const now = (): Case => ({settings: sim.settings, edits: sim.edits, pair: sim.due!.resetSections ? sim.homePair : sim.pair, events: sim.events})
    try {
      const {day, stopped} = await this.grow(sim, now(), {...watch, stopped: halted})
      if (stopped && whole) throw gaveUp()
      sim.stayOn(day)
      // Locs have to lie somewhere, so only something newer puts an end to that. A view that nobody waits for any more stays closed.
      if (!await this.lay(sim, now(), {...watch, stopped: () => halted() && whole})) throw gaveUp()
      sim.finish()
      if (stopped) sim.notice('Growing was stopped on day ' + day.toLocaleString('en-US') + '.')
      return true
    } catch (error) {
      if (error === skip) return false
      sim.due = null
      throw error
    }
  }
}
