// Runs the simulator behind a message port: normally in its own worker, or on
// the page when a browser does not allow workers for local files.
import {loadEngine} from '../../lab/engine.js'
import {Simulation} from '../../lab/simulation.js'
import {insideAll} from '../../lab/hair/inside.js'
import {switchKey} from '../../lab/hair/settings.js'
import {summaryOf} from '../../lab/hair/summary.js'
import {readyHair, regions, Square} from '../../lab/scalp/square.js'
import {heights, widerOf} from '../../lab/square-drawing.js'
import {appearanceOf, sectionKey} from '../../lab/section-key.js'
import {Crew, type Watch} from './growing'
import type {Bare, Care, CaseState, FromSim, Grown, HairPath, Lost, Plot, Pose, Readings, Row, Settings, Stop, Strands, ToSim, Workspace} from './protocol'

type Sim = InstanceType<typeof Simulation>
type Port = {postMessage(message: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null}

// What the page may ask for. Everything else in the simulator stays inside.
const actions = new Set(['set', 'setTogether', 'grow', 'toggleLock', 'lockAll', 'loadPreset', 'adjust', 'redrawLengths', 'randomize',
  'setScope', 'buildPlan', 'trialWarnings', 'openTrial', 'holdBaseline', 'swapBaseline', 'studyRecord', 'loadStudy', 'choose', 'deselect',
  'isolate', 'crownPair', 'play', 'pause', 'standStill', 'earth', 'releasePulls', 'settleContact', 'spread', 'hold', 'letGo', 'straighten',
  'hairAt', 'pullHair', 'pluck', 'cutHair', 'putAllBack', 'takeHair', 'pickHair', 'showHair', 'selectHair', 'putHairBack', 'setHairMaterial', 'setGrip', 'hairReadings', 'hairRecord', 'crossings',
  'crossingRecord', 'nextCrossing', 'showCrossing', 'part', 'contactSetup', 'growthOf', 'growthReport', 'growthSummary', 'hairsOf', 'tanglesOf', 'setEvents', 'addEvent', 'removeEvent', 'matched', 'matchedFile', 'undo', 'redo',
  'snapshot', 'restore', 'motionRecord', 'moveTo', 'leftOut'])

// After a step in time the hairs of the pair still have to meet. What is in this
// list doesn't look at them and goes ahead meanwhile. Everything else waits.
const ahead = new Set(['set', 'setTogether', 'grow', 'toggleLock', 'lockAll', 'loadPreset', 'adjust', 'redrawLengths', 'randomize', 'setScope', 'buildPlan',
  'trialWarnings', 'openTrial', 'loadStudy', 'deselect', 'pause', 'letGo', 'setHairMaterial', 'setGrip', 'growthOf', 'growthReport', 'growthSummary', 'hairsOf', 'tanglesOf', 'setEvents', 'addEvent', 'removeEvent', 'matched', 'matchedFile',
  'undo', 'redo', 'restore', 'motionRecord'])
// What makes the hair anew. It does not wait until the locs of an older change have grown.
const remakes = new Set(['set', 'setTogether', 'grow', 'adjust', 'redrawLengths', 'randomize', 'loadPreset', 'setEvents', 'addEvent', 'removeEvent', 'undo', 'redo', 'swapBaseline', 'restore'])
// What a hand wants to take. It lets go of that when the case changes.
const grips = new Set(['hold', 'hairAt', 'pullHair', 'takeHair', 'pickHair'])

async function headData(address: string | null) {
  if (!address) return null
  const answer = await fetch(address).catch(() => null)
  if (!answer?.ok) throw Error('The head data could not be loaded.')
  return answer.arrayBuffer()
}

export function attachSim(port: Port, breathe: () => Promise<void>) {
  const post = (message: FromSim, transfer: Transferable[] = []) => port.postMessage(message, transfer)
  const sims = new Map<Workspace, Sim>()
  let engine: unknown, builders: MessagePort[] = [], build = 0, sent = {state: -1, pose: -1, lost: null as Lost[] | null, bare: null as Bare[] | null}, showing: Sim | null = null
  let looking = false, running = false, speed = 1
  // Locs grow side by side in the workers that draw the hairs.
  let crew = new Crew([]), stopping = false, skipping = false
  const watch = (sim: Sim, ticket: number, stale = () => false): Watch => {
    stopping = skipping = false
    return {
      stopped: () => stopping || stale(), skipped: () => skipping || queue.some(m => m.kind === 'open' || m.kind === 'call' && remakes.has(m.method)),
      onRound: round => post({kind: 'progress', workspace: sim.workspace as Workspace, ticket, ...round}),
    }
  }
  let work: Promise<void> = Promise.resolve()

  // ---- Telling the page what changed -----------------------------------------

  const flat = (strands: any[], pick = (h: any) => h.line) => {
    const starts = new Uint32Array(strands.length + 1)
    strands.forEach((h, i) => { starts[i + 1] = starts[i] + pick(h).length })
    const lines = new Float32Array(3 * starts[strands.length])
    let k = 0
    for (const h of strands) for (const p of pick(h)) { lines[k++] = p[0]; lines[k++] = p[1]; lines[k++] = p[2] }
    return {lines, starts}
  }
  // `whole` also tells what usually only comes when it has changed.
  function poseOf(sim: Sim, withLines: boolean, whole = false): Pose {
    const living: any = sim.living, lost: Lost[] | null = living ? living.lost() : null, told = whole || lost !== sent.lost
    const bare = sim.pulled.bare as Bare[], bared = whole || bare !== sent.bare
    sent.lost = lost; sent.bare = bare
    return {
      kind: 'pose', workspace: sim.workspace as Workspace, build, lines: withLines && !(sim instanceof Square) ? flat(sim.strands).lines : null,
      position: sim.position.toArray(), quaternion: sim.rotation.toArray(),
      targetPosition: sim.targetPosition.toArray(), targetQuaternion: sim.targetRotation.toArray(),
      probes: sim.probes.map((p: any) => ({id: p.id, owner: p.owner, line: p.line})),
      hairs: sim.hairLines() as HairPath[], crossing: sim.crossing?.line ?? null, speed,
      skin: living?.skin ?? null, lost: told ? lost : null, bare: bared ? bare : null, readings: sim.readings as Readings | null,
      pieces: living?.pieces.map((p: any) => ({id: p.id, kind: p.kind, owner: p.owner, serial: p.serial, line: p.line, radiusMm: p.radius, bulb: p.bulb})) ?? [],
    }
  }
  const postPose = (pose: Pose) => post(pose, [...(pose.lines ? [pose.lines.buffer] : []), ...(pose.skin?.levels.flatMap(g => g ? [g.data.buffer] : []) ?? [])] as Transferable[])

  function show(sim: Sim, strands: any[], settings: Settings, preview: boolean) {
    build++
    const appearance = appearanceOf(settings)
    const keys: string[] = strands.map((h, i) => h.plot ? h.key : preview ? sectionKey(h, settings, appearance) : sim.sections[i].key)
    const rows: Row[] = strands.map((h, i) => ({
      id: h.id, key: keys[i], joints: h.line.length, length: h.L, radius: h.r, root: h.p, normal: h.n, box: h.box, ...(h.plot && {plot: widerOf(h, settings)}),
    }))
    // Each worker gets the inputs of its own sections before the page asks for them.
    builders.forEach((target, w) => {
      const items = strands.flatMap((h, i) => i % builders.length === w ? [{key: keys[i], h: plain(h)}] : [])
      if (items.length) target.postMessage({kind: 'sources', settings, items})
    })
    const {lines, starts} = flat(strands), pose = {...poseOf(sim, false, true), skin: null}
    const message: Strands = {kind: 'strands', workspace: sim.workspace as Workspace, build, preview, settings: {...settings}, pair: sim.pair.slice(), rows, lines, starts, pose}
    post(message, [lines.buffer, starts.buffer])
    sent.pose = sim.revision.pose
    // The hairs are made for roots at rest. Where the skin has moved, they follow it from the first picture on.
    if (!preview && sim.living?.scalp?.moved) postPose(poseOf(sim, true, true))
  }
  // The guides that the hairs on show are made for.
  const shown = (sim: Sim) => sim instanceof Square ? [squareAt(sim.stand, sim.settings as Settings)] : sim.living ? sim.drawnFrom : sim.strands
  // A square of scalp in the form of a guide: straight up from its middle, with a joint for each
  // step of the table by height, and with what lab/square-drawing.js needs to draw its hairs.
  function squareAt(stand: any, settings: Settings) {
    const {plot: {id, box, p, n, L, r}, key, records: {position, normal, bend, wide, thin}, count, steps, points, lengths, generation, phase, thick, who, white} = stand
    return {
      plot: true, id, key, box, p, n, L, r, line: Array.from({length: heights + 1}, (_, i) => p.map((x: number, k: number) => x + i / heights * L * n[k])), sideMm: settings['square.side'],
      count, steps, points, lengths, generation, phase, thick, who, white, position, normal, bend, wide, thin,
    }
  }
  // Hidden parts of a guide do not survive a message on their own. Speed and twist of its pieces are not drawn.
  const plain = (h: any): any => {
    const {velocity: _, roll: _roll, ...copy} = h
    return {...copy, _mat: h._mat, _beside: h._beside, _start: h._start && {...h._start, _mat: h._start._mat, _start: undefined}}
  }

  // A loc that was grown is counted once for every day, and again when a hand has taken hairs out of it.
  const counted = new WeakMap<object, Grown>()
  function grownOf(sim: Sim, id: string): Grown {
    const h: any = sim.find(id), today: any = sim.handled([h])[0], key = today === h ? h.radii : today
    let sum = counted.get(key)
    if (!sum) counted.set(key, sum = {id, ...summaryOf(today, sim.settings)} as Grown)
    return sum
  }
  // What stands on a square of scalp today.
  function plotOf({stand, living, settings: s, gone: earlier, census}: any): Plot {
    const gone = new Map((living.lost() as Lost[]).map(l => [l.serial, l.stubMm])), lengths = Array.from(stand.lengths as Float32Array, (mm, k) => Math.min(mm, gone.get(k) ?? mm)).filter(mm => mm > 0)
    return {
      id: stand.plot.id, place: regions.find(({at: [u, v]}) => Math.abs(u - s['square.u']) < .005 && Math.abs(v - s['square.v']) < .005)?.id ?? null, sideMm: s['square.side'], areaMm2: stand.areaMm2,
      holes: stand.count, hairs: lengths.length, meanMm: lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length), longestMm: lengths.reduce((a, b) => Math.max(a, b), 0), heightMm: stand.plot.L,
      // Hairs that hands took on days before this one. Their holes stay empty until the next hair comes.
      earlier: earlier[census]?.length ?? 0,
    }
  }
  function stateOf(sim: Sim): CaseState {
    const {settings: s} = sim, plot = sim instanceof Square ? plotOf(sim) : null, own = s[switchKey] === true && !plot
    return {
      kind: 'state', workspace: sim.workspace as Workspace, settings: {...s}, locks: [...sim.locks] as string[], edits: sim.edits, pair: sim.pair.slice(),
      selected: sim.selected, neighbours: plot ? [] : sim.neighbours(), sections: sim.cells.map((h: any) => h.id), plot,
      staticPose: sim.staticPose, playing: sim.playing && !sim.resting, changed: sim.changed, ticks: sim.ticks, steps: sim.steps, canUndo: sim.canUndo, canRedo: sim.canRedo,
      held: sim.grip?.kind ?? '', info: sim.info, peaks: sim.peaks,
      carried: sim.carried && {...sim.carried, residuals: undefined}, settling: !!sim.awaiting,
      growth: own || plot ? [] : sim.pair.map((id: string) => sim.growthOf(id)), grown: own ? sim.pair.map((id: string) => grownOf(sim, id)) : [], events: sim.events as Care[], long: own ? sim.strands.reduce((sum: number, h: any) => sum + h.L, 0) / sim.strands.length : null, traits: plot ? {} : sim.traitsOf(),
      released: sim.freed as CaseState['released'],
      hair: sim.chosenHair, gripPercent: sim.gripPercent, material: sim.material, scope: sim.scope, baseline: !!sim.baseline,
      plan: plot ? null : sim.planState(), recorded: sim.recording?.frames.length ?? 0, readings: sim.readings as Readings | null,
    }
  }
  function report(sim: Sim) {
    if (sent.pose !== sim.revision.pose) { sent.pose = sim.revision.pose; postPose(poseOf(sim, true)) }
    if (sent.state !== sim.revision.state) { sent.state = sim.revision.state; const state = stateOf(sim); told.set(sim, state); post(state) }
  }
  // The same while the locs of a case are still missing: its values count already, everything else is as it was.
  const told = new Map<Sim, CaseState>()
  function reportValues(sim: Sim) {
    const {settings, locks, edits, steps, canUndo, canRedo} = sim, last = told.get(sim)
    if (last) post({...last, settings: {...settings}, locks: [...locks] as string[], edits, steps, canUndo, canRedo})
  }

  // ---- Doing what the page asks ----------------------------------------------

  function simOf(workspace: Workspace, change?: Settings, like: Sim | null = null): Sim {
    let sim = sims.get(workspace)
    if (!sim) {
      const options = {onStrands: (s: Sim) => { looking = false; if (s === showing) show(s, shown(s), s.settings, false) }}
      sim = workspace === 'scalp' ? new Square(engine, options) as unknown as Sim : new Simulation(engine, workspace, options)
      sim.waits = builders.length > 0
      sims.set(workspace, sim)
      showing = sim
      sim.open(change, headOf(like))
    }
    return sim
  }
  // What another view takes over. The place of the square of scalp is not part of the head.
  // A head that is still parted anew has the two locs of a new parting.
  const headOf = (sim: Sim | null) => (sim as any)?.shared ?? (sim?.due?.resetSections ? {settings: sim.settings, locks: sim.locks, edits: sim.edits, care: sim.care, pair: sim.homePair} : sim)
  // Bring a workspace to the front. All of them are views of one head, so it
  // takes over what was changed in the last one, unless `own` asks for the case
  // that it had before.
  function present(workspace: Workspace, change?: Settings, own = false) {
    const known = sims.has(workspace), last = showing && showing.workspace !== workspace ? showing : null
    last?.pause()
    const sim = simOf(workspace, change, own ? null : last)
    if (known && last && !own) sim.adopt(headOf(last))
    if (known && (showing !== sim || looking)) { showing = sim; looking = false; if (!sim.due) show(sim, shown(sim), sim.settings, false) }
    else if (known && change) sim.grow(change)
    sent = {...sent, state: -1, pose: sim.revision.pose}
    return sim
  }

  async function handle(message: ToSim) {
    if (message.kind === 'start') {
      builders = message.ports
      crew = new Crew(builders)
      try {
        [engine] = await Promise.all([headData(message.scalp).then(loadEngine), insideAll()])
        post({kind: 'ready'})
      } catch (error) { post({kind: 'ready', error: error instanceof Error ? error.message : String(error)}) }
      return
    }
    if (message.kind === 'drag') {
      if (!showing) return
      const notices = () => { const list = showing!.takeNotices(); if (list.length) post({kind: 'notices', workspace: showing!.workspace as Workspace, notices: list}) }
      try { showing.drag(message.target) }
      catch { showing.letGo() }
      // While time runs, the clock shows what the hand does. Otherwise every
      // step of the hand has its own answer.
      if (!showing.playing) { report(showing); notices() }
      return
    }
    const answer = (value?: unknown, error?: string) =>
      post({kind: 'answer', ticket: message.ticket, value, error, notices: showing?.takeNotices() ?? []})
    try {
      if (message.kind === 'open') {
        // Only the square of scalp needs the solved patches of loose hair.
        if (message.workspace === 'scalp') await readyHair()
        const sim = present(message.workspace, message.change, message.own)
        if (await crew.after(sim, watch(sim, message.ticket))) report(sim)
        answer()
        void getReady()
        return
      }
      const sim = simOf(message.workspace)
      if (message.kind === 'look') {
        if (message.change) {
          // A newer look, or the end of looking, takes the place of one that still grows.
          if (!await crew.before(sim, 'look', [message.change], watch(sim, message.ticket, () => queue.some(m => m.kind === 'look')))) { answer(); return }
          const {settings, strands, stand} = sim.look(message.change) as {settings: Settings; strands: any[]; stand?: any}
          looking = true
          show(sim, stand ? [squareAt(stand, settings)] : strands, settings, true)
        } else if (looking) { looking = false; show(sim, shown(sim), sim.settings, false) }
        answer()
        return
      }
      if (!actions.has(message.method)) throw Error('Unknown action ' + message.method)
      if (sim.awaiting && !ahead.has(message.method) && !(message.method === 'choose' && !message.args[1] && sim.pair.includes(message.args[0] as string)) && !await met(sim, message.method)) { answer(null); return }
      // A preview that is not applied leaves the case as it was.
      const before = build, wasLooking = looking
      if (!await crew.before(sim, message.method, message.args, watch(sim, message.ticket))) { sim.notice('Stopped. The case is as it was.'); answer(null); return }
      // A newer date takes the place of one whose hairs are still meeting.
      const value = (sim as any)[message.method](...message.args, ...(message.method === 'grow' ? [true] : []))
      // Something newer waits. It shows what this one has changed as well.
      if (!await crew.after(sim, watch(sim, message.ticket))) { reportValues(sim); answer(value); return }
      if (wasLooking && before === build) { looking = false; show(sim, shown(sim), sim.settings, false) }
      report(sim); answer(value)
      if (sim.playing) run()
      void getReady()
    } catch (error) {
      if (showing) report(showing)
      answer(undefined, error instanceof Error ? error.message : String(error))
    }
  }

  // Let the hairs of the pair meet, a piece at a time, before something is done that needs them.
  async function met(sim: Sim, method: string) {
    while (sim.awaiting) {
      await breathe()
      if (grips.has(method) && queue.some(m => m.kind === 'open' || m.kind === 'look' || m.kind === 'call' && ahead.has(m.method))) return false
      if (sim.settleGrowth(24)) report(sim)
    }
    return true
  }
  // The same while nothing else is asked for. The new date is on screen before.
  async function goOn() {
    // When the newer request came to nothing, what it had stopped is finished now.
    if (showing?.due && !looking && !queue.length) { const sim = showing; if (await crew.after(sim, watch(sim, 0))) report(sim) }
    while (showing?.awaiting && !looking && !queue.length) {
      await breathe()
      if (!queue.length && showing.settleGrowth(24)) { report(showing); void getReady() }
    }
  }

  // While nothing happens the scalp works out what the next pull needs, one part at a time, so that the hand does not wait.
  let ready = false
  async function getReady() {
    if (ready) return
    ready = true
    do await breathe()
    while (!queue.length && !crew.busy && showing && !showing.playing && !looking && showing.prepareNext())
    ready = false
  }

  // Requests run one after another. Of several previews or pointer positions
  // in a row only the newest counts.
  const queue: ToSim[] = []
  port.onmessage = ({data}: MessageEvent<ToSim | Stop>) => {
    if (data.kind === 'stop') { if (data.skip) skipping = true; else stopping = true; return }
    const last = queue.at(-1)
    if (last && last.kind === data.kind && data.kind === 'drag') queue[queue.length - 1] = data
    else if (last?.kind === 'look' && data.kind === 'look') {
      post({kind: 'answer', ticket: last.ticket, notices: []})
      queue[queue.length - 1] = data
    } else queue.push(data)
    work = work.then(async () => { const next = queue.shift(); if (next) await handle(next); await goOn() })
  }

  // ---- Time -------------------------------------------------------------------

  // Real time as long as the solver keeps up. When it does not, motion slows
  // down evenly and the page shows by how much.
  async function run() {
    if (running) return
    running = true
    try {
      let clock = performance.now(), owed = 0
      const recent: number[] = []
      while (showing?.playing) {
        const sim: Sim = showing, now = performance.now(), passed = Math.min(.1, (now - clock) / 1000)
        clock = now
        owed = Math.min(owed + passed, 3 / 90)
        let steps = 0
        // A clock that runs for a hand stops by itself, also between two steps.
        while (sim.playing && owed >= 1 / 90 && steps < 3) {
          sim.integrate(); owed -= 1 / 90; steps++
          if (performance.now() - now > 28) { owed = Math.min(owed, 1 / 90); break }
        }
        if (steps) {
          recent.push(steps / 90 / Math.max(passed, 1e-3))
          if (recent.length > 20) recent.shift()
          speed = Math.min(1, recent.reduce((a, b) => a + b, 0) / recent.length)
          report(sim)
          // What gives way while time runs has no request that it could answer.
          const notices = sim.takeNotices()
          if (notices.length) post({kind: 'notices', workspace: sim.workspace as Workspace, notices})
        }
        await work
        await breathe()
      }
    } finally {
      running = false
      speed = 1
    }
  }
}
