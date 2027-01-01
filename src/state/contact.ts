// The trial of root contact: two roots are pressed together and let go, and
// every contact between the root hairs is worked out. It runs in a worker of
// its own, so the page stays usable. The case itself does not change.
import {tell, warn} from './tell'
import fieldUrl from '../../lab/field/field.wasm?url'
import ContactWorker from '../../lab/field/worker.js?worker'
import type {Settings, Strands} from '@/sim/protocol'
import {wordsFor} from '@/sim/words'
import headUrl from '@/generated/contact-head.bin?url'
import {lab} from './lab'
import {makeStore, useStore} from './store'

export type Pose = 'initial' | 'held' | 'released' | 'control'
export interface Touch { a: string; b: string; edgeA: number; edgeB: number; alpha: number; beta: number; gapMm: number }
export interface Moment { metrics: Record<string, number>; matrix: {sections: string; hairPairs: number; maxOverlapMm: number}[]; pairs: Touch[] }
interface Run { held: Moment; released: Moment; sharedAfterRelease: {hairPairs: number; edgePairs: number} }
export interface Result {
  version: string; scope: Record<string, number>; config: Options & {gravity: number[]; axis: number[]}; releaseTimeMs: number
  initial: Moment; control: Run | null; loaded: Run; differences?: {id: string; maxMm: number}[]; input: {settings: Settings; pair: string[]; [key: string]: unknown}
}
export interface Options { amplitudeMm: number; friction: number; steps: number; compare: boolean }

interface State { running: boolean; text: string; share: number; problem: string; result: Result | null; pose: Pose; poses: Pose[] }
const start: State = {running: false, text: '', share: 0, problem: '', result: null, pose: 'initial', poses: []}
const store = makeStore<State>(start)
export const useContact = <R,>(pick: (state: State) => R) => useStore(store, pick)
export const momentOf = (r: Result, pose: Pose) => pose === 'control' ? r.control!.released : pose === 'initial' ? r.initial : r.loaded[pose]

class Contact {
  readonly store = store
  private worker: Worker | null = null
  private keys: string[] = []
  private latest: Strands | null = null
  private round = 0
  // How it was pressed last, and the values of the file that was open then. Whoever comes back to the page finds them beside the results.
  private last: {options: Options; trial: Options | null} | null = null
  get options() { const {trial} = lab.state; return this.last?.trial === trial ? this.last.options : trial }

  // The simulator has new guides. A trial belongs to the hairs it started from.
  strands(message: Strands): Strands {
    this.latest = message
    const {result, running, pose} = store.get()
    if (!result && !running || message.preview) return message
    if (message.rows.length !== this.keys.length || message.rows.some((r, i) => r.key !== this.keys[i])) {
      this.close()
      tell(running ? 'The contact test stopped, because the case changed.' : 'The contact test is closed, because the case changed.')
      return message
    }
    return this.posed(message, pose)
  }
  private posed(message: Strands, pose: Pose): Strands {
    return pose === 'initial' ? message : {...message, rows: message.rows.map(r => ({...r, key: r.key + '#' + pose}))}
  }

  async run(options: Options) {
    this.close()
    this.last = {options, trial: lab.state.trial}
    const round = ++this.round, mine = () => round === this.round
    store.set({running: true, text: 'Getting every root hair ready', share: 0})
    try {
      const {layer, trace, probes} = lab.state
      const setup = await lab.ask('contactSetup', options, {camera: lab.viewer.rig.record(), display: layer === 'guides' ? 'guide' : layer, trace, showProbes: probes})
      const [wasm, head] = await Promise.all([fieldUrl, headUrl].map(async url => { const r = await fetch(url).catch(() => null); if (!r?.ok) throw Error('The contact solver could not be loaded. Check the connection, then reload the page.'); return r.arrayBuffer() }))
      if (!mine()) return
      this.keys = setup.keys
      const {keys} = this, total = keys.length, worker = this.worker = new ContactWorker(), coming = new Map<number, Promise<any>>()
      // The hair workers prepare the next few while the solver takes them in order.
      const ahead = 2 * lab.client.builders.length, prepare = (to: number) => { for (let i = 0; i < Math.min(total, to); i++) if (!coming.has(i)) { const next = lab.client.exact(keys[i]); next.catch(() => {}); coming.set(i, next) } }
      prepare(ahead)
      worker.onerror = e => { console.error(e.message); if (mine()) this.fail('The contact solver stopped. Try it again, or with two locs.') }
      worker.onmessage = async ({data: m}) => {
        if (!mine()) return
        try {
          if (m.type === 'request') {
            const values = await coming.get(m.index)!
            coming.set(m.index, Promise.resolve(null)); prepare(m.index + 1 + ahead)
            if (!mine()) return
            store.set({share: .15 * (m.index + 1) / total, text: total > 2 ? `Getting every root hair ready, loc ${m.index + 1} of ${total}` : 'Getting every root hair ready'})
            worker.postMessage({type: 'section', index: m.index, values, config: setup.config}, [values.x.buffer, values.r.buffer, values.free.buffer])
          } else if (m.type === 'progress') store.set({share: .15 + .85 * m.done / m.total, text: plain(m.text)})
          else if (m.type === 'pose') this.keep(m.phase, m.arrays)
          else if (m.type === 'failure') this.fail(wordsFor(m.text))
          else if (m.type === 'done') {
            this.keep('released', m.positions)
            worker.terminate(); this.worker = null
            const result: Result = {...m.result, input: setup.input}
            store.set({running: false, result, poses: ['initial', 'held', 'released', 'control'].filter(p => p === 'initial' || this.kept.has(p as Pose)) as Pose[]})
            this.show('released')
            const pairs = (run: Run) => run.released.metrics.betweenHairPairs, both = pairs(result.loaded)
            if (!this.watched) tell(`The press is done. After letting go, ${both} ${both === 1 ? 'pair of hairs touches' : 'pairs of hairs touch'}${result.control ? `, without the press ${pairs(result.control)}` : ''}.`, {action: {label: 'Show it', onClick: () => lab.show('tests', 'roots')}})
          }
        } catch (error) { if (mine()) this.fail(wordsFor(error)) }
      }
      worker.postMessage({type: 'start', wasm, head, sections: setup.sections, settings: setup.settings, pair: setup.pair}, [wasm, head])
    } catch (error) { if (mine()) this.fail(wordsFor(error)) }
  }
  private readonly kept = new Set<Pose>()
  private keep(pose: Pose, arrays: Float32Array[]) { arrays.forEach((x, i) => lab.client.keepPose(this.keys[i], pose, x)); this.kept.add(pose) }
  private fail(problem: string) { this.close(); store.set({problem}); if (!this.watched) warn(problem) }
  // Is the page on screen that shows how it goes?
  private get watched() { const {panel, page} = lab.state; return panel === 'tests' && page === 'roots' }

  // Put all root hairs where they were at one moment of the trial.
  show(pose: Pose) {
    store.set({pose})
    if (this.latest) lab.viewer.setStrands(this.posed(this.latest, pose))
  }
  cancel() { this.close(); tell('The contact test is cancelled. Your case is as it was.') }
  close() {
    const {pose} = store.get()
    this.round++
    this.worker?.terminate(); this.worker = null
    if (pose !== 'initial' && this.latest && !this.latest.preview) lab.viewer.setStrands(this.latest)
    if (this.kept.size) lab.client.forgetPoses()
    this.kept.clear(); this.keys = []
    lab.viewer?.extras.clear('touch')
    store.set({...start})
  }
  // The paths of two hairs that touch, as they lie at the chosen moment.
  async pathsOf(names: string[]) {
    const {pose} = store.get()
    return Promise.all(names.map(name => {
      const [id, hair] = name.split('/H'), row = this.latest!.rows.findIndex(r => r.id === id), key = this.keys[row]
      return lab.client.path(pose === 'initial' ? key : key + '#' + pose, Number(hair) - 1)
    }))
  }
}
export const contact = new Contact()
lab.onstrands = message => contact.strands(message)

const words: [RegExp, string][] = [
  [/^Measuring initial clearances/, 'Measuring the start'], [/^(Press|Relax) · load (\d+) of (\d+)/, 'Pressing, step $2 of $3'], [/^(Press|Relax) · measuring at hold/, 'Measuring while pressed'],
  [/^(Press|Relax) · release (\d+) of (\d+)/, 'Letting go, step $2 of $3'], [/^(Press|Relax) · checking residuals/, 'Measuring after letting go'],
  [/^Control · load (\d+) of (\d+)/, 'The same without a press, step $1 of $2'], [/^Control · release (\d+) of (\d+)/, 'The same without a press, second half, step $1 of $2'], [/^Control · .*/, 'Measuring the run without a press'],
]
const plain = (text: string) => { const known = words.find(([like]) => like.test(text)); return known ? text.replace(known[0], known[1]) : text }
