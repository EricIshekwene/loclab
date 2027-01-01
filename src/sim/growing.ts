// Locs that are made of their own hairs grow in the workers that draw them, side
// by side and in short rounds. The simulator only says which locs a case needs
// (`ungrown`, `coming`), waits for them (`waits`, `due`), and lays their guides
// (`finish`). So the page hears how far it is, growing can be stopped, and what
// was grown is already where the hairs are drawn.
import {growTogether, helper} from '../../lab/hair/crew.js'
import type {Simulation} from '../../lab/simulation.js'
import type {Settings} from './protocol'

type Sim = InstanceType<typeof Simulation>
type Hand = (message: object) => Promise<any>
interface Case { settings: Settings; edits: unknown; pair: string[]; events: unknown[] }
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
const skip = Symbol('skip')

/** The simulator's part. */
export class Crew {
  /** Is something growing at the moment? */
  busy = false
  private readonly hands: Hand[]

  constructor(ports: MessagePort[]) {
    this.hands = ports.map(port => {
      const open = new Map<number, {resolve(answer: unknown): void; reject(error: Error): void}>()
      let ticket = 0
      port.onmessage = ({data}) => {
        const waiting = open.get(data.ticket)
        open.delete(data.ticket)
        if (data.error) waiting?.reject(Error(data.error)); else waiting?.resolve(data.answer)
      }
      return message => new Promise((resolve, reject) => { open.set(++ticket, {resolve, reject}); port.postMessage({kind: 'grow', ticket, message}) })
    })
  }

  private async grow(sim: Sim, of: Case, watch: Watch) {
    const items = sim.ungrown(of) as {h: object; count: number; place: number}[]
    if (!items.length) return {day: of.settings.ageDays as number, stopped: false}
    this.busy = true
    // The two chosen locs are needed here with all their hairs: for their numbers, their roots and the hand.
    try { return await growTogether({items, settings: of.settings, hands: this.hands, whole: of.pair, ...watch}) }
    finally { this.busy = false }
  }

  /** Before an action that shows another case at once: a look, a step back, a file. False when it was stopped; nothing has changed then. */
  async before(sim: Sim, method: string, args: unknown[], watch: Watch) {
    const next = sim.coming(method, args) as Case | null
    return !next || !(await this.grow(sim, next, watch)).stopped
  }

  /** After any other action: grows what its case still needs. When that is stopped, the case stays on the day that all locs have reached.
   * False when something newer took its place: then `due` still says what is missing. */
  async after(sim: Sim, watch: Watch) {
    if (!sim.due) return true
    try {
      const pair = sim.due.resetSections ? sim.homePair : sim.pair
      const {day, stopped} = await this.grow(sim, {settings: sim.settings, edits: sim.edits, pair, events: sim.events},
        {...watch, stopped() { if (watch.skipped()) throw skip; return watch.stopped() }})
      sim.finish(day)
      if (stopped) sim.notice('Growing was stopped on day ' + day.toLocaleString('en-US') + '.')
      return true
    } catch (error) {
      if (error === skip) return false
      // The case goes back to what it was before the action.
      sim.due = null
      if (sim.canUndo) { sim.undo(); sim.future.pop() }
      throw error
    }
  }
}
