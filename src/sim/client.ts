// The page's side of the simulation. Everything heavy runs in workers: one for
// the simulator and a few that turn guides into hairs.
import type {CaseState, Exact, FromBuilder, FromSim, Helper, Level, Notice, Opened, Pose, Settings, Stop, Strands, ToBuilder, ToSim, Workspace} from './protocol'
import type {Section} from '@/viewer/section'
import {Hired} from './hire'
import {Homes} from './homes'
import guidesUrl from '@/generated/guides.json?url'
import hungUrl from '@/generated/hung.bin?url'
import scalpUrl from '@/generated/scalp.bin?url'
import SimWorker from './sim.worker?worker'
import BuilderWorker from './builder.worker?worker'

export interface Listener {
  strands(message: Strands): void
  pose(message: Pose): void
  state(message: CaseState): void
  section(key: string, level: Level, section: Section, stored: boolean): void
  failed(key: string, level: Level, error: string): void
  notices(notices: Notice[]): void
  // A file or a step back has brought another view to the front.
  view?(workspace: Workspace): void
  // Locs are growing: the day that all of them have reached, first and last day. Null when they are done.
  progress?(at: {day: number; from: number; to: number} | null): void
  // Locs are looking for the place where they hang at rest: share of the way, and how many they are. Null when they are there.
  laying?(at: {share: number; locs: number} | null): void
  // How far the hairs of two locs are on their way past each other, while their new hair waits for that.
  meeting?(share: number | null): void
}
// `stock` is the finished level that would do instead of a draft, if it is there.
export interface Wanted { id: string; key: string; level: Level; stock: Level; order: number }

export class SimClient {
  readonly ready: Promise<void>
  readonly builders: Hired[]
  // How many finished locs came from storage instead of being made again.
  restored = 0
  private readonly sim: Worker
  // `of`: the worker that was asked, if it was not the simulator.
  private readonly waiting = new Map<number, {resolve(value: any): void; reject(error: Error): void; of?: number}>()
  private readonly listener: Listener
  private readonly homes = new Homes(() => this.builders.length)
  // Answers so far from each worker. A worker then knows which of its finished
  // hairs were still on their way when a new list was made.
  private readonly received: number[] = []
  private ticket = 0
  // The request whose locs are growing or being laid.
  private busy = -1
  private began!: () => void

  constructor(listener: Listener, workers = 0) {
    this.listener = listener
    this.ready = new Promise(resolve => { this.began = resolve })
    // The simulator rests while hair is made, so every core can help. A large
    // machine keeps two for the page and the graphics.
    const cores = navigator.hardwareConcurrency || 4
    const count = workers || Math.max(2, Math.min(12, cores > 8 ? cores - 2 : cores))
    this.sim = new SimWorker({name: 'simulation'})
    this.sim.onmessage = e => this.receive(e.data)
    // A program that never arrived has no message to tell.
    this.sim.onerror = e => {
      console.error(e.message ?? 'The file of the simulator did not arrive.')
      this.broken(e.message === undefined ? 'The simulator could not be loaded. Check the connection, then reload the page.' : 'The simulator stopped, because something went wrong inside it.')
    }
    const ports: MessagePort[] = []
    for (let i = 0; i < count; i++) this.received.push(0)
    this.builders = Array.from({length: count}, (_, i) => new Hired({
      make: () => new BuilderWorker({name: 'hair ' + (i + 1)}),
      brief: (worker, again) => {
        const {port1, port2} = new MessageChannel()
        worker.onmessage = (e: MessageEvent<FromBuilder>) => {
          const m = e.data
          if (m.kind === 'answer') { this.settle(m.ticket, m.value, m.error); return }
          this.received[i]++
          if (m.kind === 'section') { if (m.stored) this.restored++; this.listener.section(m.key, m.level, m.section, m.stored) }
          else this.listener.failed(m.key, m.level, m.error)
        }
        worker.postMessage({kind: 'port', port: port1}, [port1])
        if (!again) { ports.push(port2); return }
        this.received[i] = 0
        for (const [ticket, {of}] of [...this.waiting]) if (of === i) this.settle(ticket, undefined, 'A part of LocLab had to start again. Try it once more.')
        // The simulator sends it the guides of its locs, and the page then asks for what is missing.
        this.send({kind: 'helper', index: i, port: port2}, [port2])
      },
      gone: () => this.broken('A part of LocLab could not be loaded. Check the connection, then reload the page.'),
    }))
    // It loads the head by itself, because the page's own thread is busy at the start.
    this.send({kind: 'start', scalp: new URL(scalpUrl, location.href).href, guides: new URL(guidesUrl, location.href).href, hung: new URL(hungUrl, location.href).href, ports}, ports)
  }

  private failure: string | null = null
  // False when the simulator does not answer any more.
  get alive() { return !this.failure }
  onbroken: ((message: string) => void) | null = null
  private broken(message: string) {
    this.failure = message
    for (const {reject} of this.waiting.values()) reject(Error(message))
    this.waiting.clear()
    this.onbroken?.(message)
  }
  private send(message: ToSim | Stop | Helper, transfer: Transferable[] = []) { this.sim.postMessage(message, transfer) }

  private receive(m: FromSim) {
    if (m.kind === 'strands') {
      this.homes.learn(m.rows.map(row => row.key))
      this.listener.strands(m)
    } else if (m.kind === 'pose') this.listener.pose(m)
    else if (m.kind === 'state') this.listener.state(m)
    else if (m.kind === 'ready') { if (m.error) this.broken(m.error); else this.began() }
    else if (m.kind === 'notices') this.listener.notices(m.notices)
    else if (m.kind === 'view') this.listener.view?.(m.workspace)
    else if (m.kind === 'meeting') { if (m.share !== null) this.listener.laying?.(null); this.listener.meeting?.(m.share) }
    else if (m.kind === 'progress') { this.busy = m.ticket; this.listener.progress?.({day: m.day, from: m.from, to: m.to}) }
    else if (m.kind === 'laying') { this.busy = m.ticket; this.listener.progress?.(null); this.listener.laying?.({share: m.share, locs: m.locs}) }
    else {
      if (m.ticket === this.busy) { this.busy = -1; this.listener.progress?.(null); this.listener.laying?.(null) }
      if (m.notices.length) this.listener.notices(m.notices)
      this.settle(m.ticket, m.value, m.error)
    }
  }
  private settle(ticket: number, value: unknown, error?: string) {
    const w = this.waiting.get(ticket)
    this.waiting.delete(ticket)
    if (error) w?.reject(Error(error)); else w?.resolve(value)
  }
  private ask(build: (ticket: number) => ToSim): Promise<any> {
    if (this.failure) return Promise.reject(Error(this.failure))
    const ticket = ++this.ticket
    return new Promise((resolve, reject) => { this.waiting.set(ticket, {resolve, reject}); this.send(build(ticket)) })
  }

  open(workspace: Workspace, change?: Settings) { return this.ask(ticket => ({kind: 'open', workspace, change, ticket})) }
  // Null when somebody stopped it. `moving`: it was written while physics was on, so what is in the air swings home.
  file(record: unknown, moving = false): Promise<Opened | null> { return this.ask(ticket => ({kind: 'file', record, moving, ticket})) }
  call(workspace: Workspace, method: string, ...args: unknown[]) { return this.ask(ticket => ({kind: 'call', workspace, method, args, ticket})) }
  // Show other settings without applying them. `null` goes back to the case.
  look(workspace: Workspace, change: Settings | null) { return this.ask(ticket => ({kind: 'look', workspace, change, ticket})) }
  drag(workspace: Workspace, target: unknown) { this.send({kind: 'drag', workspace, target}) }
  // Locs that are growing stop within a moment. The case then stays on the day that all of them have reached. What shows another case at once,
  // such as a file, a step back or another view, is given up. With `skip` the case keeps its time, and its locs are finished with the change that follows.
  stop(skip = false) { this.send({kind: 'stop', skip}) }

  // Everything that should be built now, in order. It replaces the last list.
  build(jobs: Wanted[]) {
    const lists: Wanted[][] = this.builders.map(() => [])
    for (const job of jobs) lists[this.homeOf(job.key)].push(job)
    this.builders.forEach(({worker}, i) => worker.postMessage({kind: 'build', jobs: lists[i], received: this.received[i]}))
  }
  // The worker that has the guides of a loc. A pose is named after a #.
  private homeOf(key: string) { return this.homes.find(key.split('#')[0]) ?? 0 }
  private askBuilder(key: string, build: (ticket: number) => ToBuilder): Promise<any> {
    const ticket = ++this.ticket, of = this.homeOf(key)
    return new Promise((resolve, reject) => { this.waiting.set(ticket, {resolve, reject, of}); this.builders[of].worker.postMessage(build(ticket)) })
  }
  // The exact root hairs of a loc, and the path of one of them in a pose.
  exact(key: string): Promise<Exact> { return this.askBuilder(key, ticket => ({kind: 'exact', key, ticket})) }
  path(key: string, serial: number): Promise<number[][]> { return this.askBuilder(key, ticket => ({kind: 'path', key, serial, ticket})) }
  ends(key: string, at: number[]): Promise<Float32Array[]> { return this.askBuilder(key, ticket => ({kind: 'ends', key, at, ticket})) }
  keepPose(key: string, pose: string, x: Float32Array) { this.builders[this.homeOf(key)].worker.postMessage({kind: 'pose', key, pose, x} satisfies ToBuilder, [x.buffer]) }
  forgetPoses() { for (const {worker} of this.builders) worker.postMessage({kind: 'forget-poses'} satisfies ToBuilder) }
  end() { this.sim.terminate(); for (const builder of this.builders) builder.end() }
}
