// Turns guides into hairs. The simulation sends the guides of each loc
// straight to here, and the page asks for the ones it wants to see, in the
// order in which it wants them.
import {buffersOf, bytesOf, buildSection} from '../../lab/section.js'
import sample from '@/generated/sample.json'
import type {Section} from '@/viewer/section'
import type {FromBuilder, Level, Settings, ToBuilder} from './protocol'
import {openShelf, type Shelf} from './shelf'

interface Job { id: string; key: string; level: Level; order: number }
type Port = {postMessage(message: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null}

export function attachBuilder(port: Port, breathe: () => Promise<void>) {
  // What was sent, in order, so that a list made before it arrived does not ask twice.
  const sent: string[] = []
  let forgotten = 0, current = ''
  const post = (message: FromBuilder, transfer: Transferable[] = []) => { sent.push(message.key + message.level); port.postMessage(message, transfer) }
  const sources = new Map<string, {h: any; settings: Settings}>()
  let jobs: Job[] = [], busy = false, wake: (() => void) | null = null
  let shelf: Shelf | null = null
  // Storage that does not answer must not hold the hair up.
  const opening = Promise.race([openShelf().then(s => { shelf = s }, () => {}), new Promise(resolve => setTimeout(resolve, 400))])
  // Finished locs of the current case that are not stored yet.
  let unstored: {key: string; level: Level; section: Section; bytes: number}[] = [], storing = false, rest: ReturnType<typeof setTimeout> | undefined

  function receive({data}: MessageEvent<{kind: 'sources'; settings: Settings; items: {key: string; h: any}[]}>) {
    unstored = []
    for (const {key, h} of data.items) {
      // Two fields that do not count as part of a guide everywhere.
      const start = h._start
      Object.defineProperty(h, '_mat', {value: h._mat, enumerable: false, configurable: true})
      if (start) Object.defineProperty(start, '_mat', {value: start._mat, enumerable: false, configurable: true})
      Object.defineProperty(h, '_start', {value: start, enumerable: false, configurable: true})
      sources.delete(key)
      sources.set(key, {h, settings: data.settings})
    }
    // Enough for the current case, the one before it and a few previews.
    while (sources.size > 400) sources.delete(sources.keys().next().value!)
    wake?.()
  }

  port.onmessage = ({data}: MessageEvent<ToBuilder>) => {
    if (data.kind === 'port') { data.port.onmessage = receive; return }
    // The newest list replaces the old one, so nobody waits for stale work.
    while (forgotten < data.received) { sent.shift(); forgotten++ }
    const underway = new Set(sent).add(current)
    jobs = data.jobs.filter(j => !underway.has(j.key + j.level)).sort((a, b) => a.order - b.order)
    wake?.()
    work()
  }

  // The browser runs new code slowly at first and makes a fast version of what
  // it runs often. So practise the first look until the real locs are there.
  async function practise() {
    const {h, settings} = structuredClone(sample) as {h: any; settings: Settings}
    try { for (let i = 0; i < 40 && !sources.size && !jobs.length; i++) { buildSection(h, settings, 'draft'); await breathe() } }
    catch { /* The real ones will tell what is wrong. */ }
  }
  practise()

  async function work() {
    if (busy) return
    busy = true
    clearTimeout(rest)
    await opening
    while (jobs.length) {
      let i = jobs.findIndex(j => sources.has(j.key))
      if (i < 0) {
        // The guides are on their way.
        await new Promise<void>(resolve => { wake = resolve })
        wake = null
        continue
      }
      const [job] = jobs.splice(i, 1)
      current = job.key + job.level
      try { await make(job) }
      catch (error) { post({kind: 'failed', key: job.key, level: job.level, error: error instanceof Error ? error.message : String(error)}) }
      current = ''
      await breathe()
    }
    busy = false
    // All hair is on screen. When nothing new comes, put it on the shelf.
    if (shelf) rest = setTimeout(store, 1500)
  }
  async function store() {
    if (storing || busy) return
    storing = true
    try {
      while (unstored.length && !busy) { const {key, level, section, bytes} = unstored.shift()!; await shelf!.keep(key, level, section, bytes) }
      if (!busy) await shelf!.tidy()
    } catch { shelf = null; unstored = [] }  // No room, or storage is not allowed.
    storing = false
  }

  async function make({key, level}: Job) {
    // A loc that was drawn before comes back from storage. For a first look
    // the finished level is then as quick as the draft.
    const ready = level === 'draft' ? 'far' : level
    if (shelf?.has(key, ready)) {
      const found = await shelf.find(key, ready)
      if (found) { send(key, ready, found, true); return }
    }
    const {h, settings} = sources.get(key)!
    const section = buildSection(h, settings, level) as Section
    if (shelf && level === 'far') unstored.push({key, level, section: structuredClone(section), bytes: bytesOf(section)})
    send(key, level, section, false)
  }
  function send(key: string, level: Level, section: Section, stored: boolean) {
    post({kind: 'section', key, level, section, stored}, buffersOf(section))
  }
}
