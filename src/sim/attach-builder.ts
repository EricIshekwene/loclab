// Turns guides into hairs. The simulation sends the guides of each loc
// straight to here, and the page asks for the ones it wants to see, in the
// order in which it wants them.
import {buffersOf, bytesOf, buildSection} from '../../lab/section.js'
import type {Section} from '@/viewer/section'
import type {FromBuilder, Level, Settings, ToBuilder} from './protocol'
import {openShelf, type Shelf} from './shelf'

interface Job { id: string; key: string; level: Level; order: number }
type Port = {postMessage(message: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null}

export function attachBuilder(port: Port, breathe: () => Promise<void>) {
  const post = (message: FromBuilder, transfer: Transferable[] = []) => port.postMessage(message, transfer)
  const sources = new Map<string, {h: any; settings: Settings}>()
  let jobs: Job[] = [], busy = false, wake: (() => void) | null = null
  let shelf: Shelf | null = null
  openShelf().then(s => { shelf = s }, () => {})

  function receive({data}: MessageEvent<{kind: 'sources'; settings: Settings; items: {key: string; h: any}[]}>) {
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
    jobs = data.jobs.slice().sort((a, b) => a.order - b.order)
    wake?.()
    work()
  }

  async function work() {
    if (busy) return
    busy = true
    while (jobs.length) {
      let i = jobs.findIndex(j => sources.has(j.key))
      if (i < 0) {
        // The guides are on their way.
        await new Promise<void>(resolve => { wake = resolve })
        wake = null
        continue
      }
      const [job] = jobs.splice(i, 1)
      try { await make(job) }
      catch (error) { post({kind: 'failed', key: job.key, level: job.level, error: error instanceof Error ? error.message : String(error)}) }
      await breathe()
    }
    busy = false
  }

  async function make({key, level}: Job) {
    // A loc that was drawn before comes back from storage. For a first look
    // the finished level is then as quick as the draft.
    if (shelf && level !== 'full') {
      const found = await shelf.find(key, level === 'draft' ? ['far'] : [level])
      if (found) { send(key, found.level, found.section, true); return }
    }
    const {h, settings} = sources.get(key)!
    const section = buildSection(h, settings, level) as Section
    if (shelf && level === 'far') shelf.keep(key, level, section, bytesOf(section))
    send(key, level, section, false)
  }
  function send(key: string, level: Level, section: Section, stored: boolean) {
    post({kind: 'section', key, level, section, stored}, buffersOf(section))
  }
}
