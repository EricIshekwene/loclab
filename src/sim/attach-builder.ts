// Turns guides into hairs. The simulation sends the guides of each loc
// straight to here, and the page asks for the ones it wants to see, in the
// order in which it wants them.
import {pack} from '../../lab/field/pack.js'
import {on as grown} from '../../lab/hair/grown.js'
import {insideFor} from '../../lab/hair/inside.js'
import {valuesOf} from '../../lab/hair/settings.js'
import {geometryFor} from '../../lab/individual.js'
import {buffersOf, bytesOf, buildSection, endsOf} from '../../lab/section.js'
import type {BufferGeometry} from 'three'
import sample from '@/generated/sample.json'
import type {Section} from '@/viewer/section'
import {help} from './growing'
import type {Exact, FromBuilder, Level, Settings, ToBuilder} from './protocol'
import {openShelf, type Shelf} from './shelf'

interface Job { id: string; key: string; level: Level; stock: Level; order: number }
type Port = {postMessage(message: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null}

export function attachBuilder(port: Port, breathe: () => Promise<void>) {
  // What was sent, in order, so that a list made before it arrived does not ask twice.
  const sent: string[] = []
  let forgotten = 0, current = ''
  const post = (message: Exclude<FromBuilder, {kind: 'answer'}>, transfer: Transferable[] = []) => { sent.push(message.key + message.level); port.postMessage(message, transfer) }
  const sources = new Map<string, {h: any; settings: Settings}>()
  let jobs: Job[] = [], asked = 0, busy = false, wake: (() => void) | null = null
  let shelf: Shelf | null = null, grower: ReturnType<typeof help> | null = null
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

  // ---- For the trial of root contact ---------------------------------------------

  const poses = new Map<string, Float32Array>(), known = new Map<string, Exact & {N: number}>()
  // The exact hairs of one loc. The last few are kept for looking at pairs.
  function exact(key: string) {
    let found = known.get(key)
    if (!found) {
      const {h, settings} = sources.get(key) ?? {}
      if (!h) throw Error('The hairs of this loc are gone. Run the test again.')
      const g = geometryFor(h, settings, !!settings!.patch) as BufferGeometry
      found = {...pack(g), N: g.userData.N}
      while (known.size >= 2) known.delete(known.keys().next().value!)
      known.set(key, found!)
    }
    return found!
  }
  // All hairs of a loc where it is cut through. They lie in the same blocks as those of its drawings.
  async function ends(key: string, at: number[], ticket: number) {
    const {h, settings} = sources.get(key) ?? {}
    try { if (settings) await insideFor(valuesOf(settings)) } catch { /* `endsOf` tells that the blocks are missing. */ }
    respond(ticket, () => {
      if (!h) throw Error('The hairs of this loc are gone.')
      const lists = endsOf(h, settings, at) as Float32Array<ArrayBuffer>[]
      return [lists, lists.map(l => l.buffer)]
    })
  }
  function respond(ticket: number, work: () => [value: unknown, transfer?: Transferable[]]) {
    try { const [value, transfer = []] = work(); port.postMessage({kind: 'answer', ticket, value} satisfies FromBuilder, transfer) }
    catch (error) { port.postMessage({kind: 'answer', ticket, error: error instanceof Error ? error.message : String(error)} satisfies FromBuilder) }
  }

  port.onmessage = ({data}: MessageEvent<ToBuilder>) => {
    if (data.kind === 'port') { grower = help(data.port); data.port.onmessage = e => { if (grower!.takes(e.data)) wake?.(); else receive(e) }; return }
    if (data.kind === 'pose') { poses.set(data.key + '#' + data.pose, data.x); return }
    if (data.kind === 'forget-poses') { poses.clear(); known.clear(); return }
    if (data.kind === 'exact') { respond(data.ticket, () => { const {x, r, free} = exact(data.key); known.delete(data.key); return [{x, r, free}, [x.buffer, r.buffer, free.buffer]] }); return }
    if (data.kind === 'path') {
      respond(data.ticket, () => {
        const [key] = data.key.split('#'), {x, N} = exact(key), from = poses.get(data.key) ?? x, first = data.serial * (N + 1)
        return [Array.from({length: N + 1}, (_, i) => [...from.subarray(3 * (first + i), 3 * (first + i) + 3)])]
      })
      return
    }
    if (data.kind === 'ends') { void ends(data.key, data.at, data.ticket); return }
    // The newest list replaces the old one, so nobody waits for stale work.
    while (forgotten < data.received) { sent.shift(); forgotten++ }
    const underway = new Set(sent).add(current)
    jobs = data.jobs.filter(j => !underway.has(j.key + j.level)).sort((a, b) => a.order - b.order)
    asked++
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
      // While locs grow only the quick first look is drawn, so that a growing head does not wait for hairs that it is about to replace.
      const pause = grower?.rest ?? 0, i = jobs.findIndex(j => (!pause || j.level === 'draft') && sources.has(j.key.split('#')[0]))
      if (i < 0) {
        // The guides are on their way.
        await new Promise<void>(resolve => { wake = resolve; if (pause) setTimeout(resolve, pause) })
        wake = null
        continue
      }
      const [job] = jobs.splice(i, 1)
      current = job.key + job.level
      try { await make(job); tries.delete(job.key + job.level) } catch (error) { again(job, error) }
      current = ''
      await breathe()
    }
    busy = false
    // All hair is on screen. When nothing new comes, put it on the shelf.
    if (shelf) rest = setTimeout(store, 1500)
  }
  // The connection or the storage can fail for a moment, so everything gets a second and a third try.
  const tries = new Map<string, number>()
  function again(job: Job, error: unknown) {
    const name = job.key + job.level, tried = (tries.get(name) ?? 0) + 1
    tries.set(name, tried)
    if (tried > 2) { post({kind: 'failed', key: job.key, level: job.level, error: error instanceof Error ? error.message : String(error)}); return }
    const list = asked
    // A newer list names it again if it is still wanted.
    setTimeout(() => { if (list === asked) { jobs.push(job); wake?.(); work() } }, 400 * tried)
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

  async function make({key, level, stock}: Job) {
    const [base, pose] = key.split('#')
    if (pose) {
      const {h, settings} = sources.get(base)!, x = poses.get(key)
      if (!x) throw Error('This pose is gone. Run the test again.')
      send(key, level, buildSection(h, settings, level, x) as Section, false)
      return
    }
    // A loc that was drawn before comes back from storage. For a first look
    // the finished level is then as quick as the draft.
    const ready = level === 'draft' ? stock : level
    if (shelf?.has(key, ready)) {
      const found = await shelf.find(key, ready)
      if (found) { send(key, ready, found, true); return }
    }
    const {h, settings} = sources.get(key)!
    // A square of scalp is drawn quicker than it could be stored.
    if (h.plot) { send(key, level, buildSection(h, settings, level) as Section, false); return }
    // Grown locs take the way their hairs lie from blocks that were solved before. Their first look has no hairs.
    if (grown(settings) && level !== 'draft') await insideFor(valuesOf(settings))
    const section = buildSection(h, settings, level) as Section
    if (shelf && (level === 'far' || level === 'near')) unstored.push({key, level, section: structuredClone(section), bytes: bytesOf(section)})
    send(key, level, section, false)
  }
  function send(key: string, level: Level, section: Section, stored: boolean) {
    post({kind: 'section', key, level, section, stored}, buffersOf(section))
  }
}
