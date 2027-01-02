// Runs the simulator behind a message port: normally in its own worker, or on
// the page when a browser does not allow workers for local files.
import {checkedCase, checkedStudy} from '../../lab/case-file.js'
import {loadEngine} from '../../lab/engine.js'
import {Simulation} from '../../lab/simulation.js'
import {insideAll} from '../../lab/hair/inside.js'
import {hairBase, switchKey} from '../../lab/hair/settings.js'
import {summaryOf} from '../../lab/hair/summary.js'
import {wholeOf} from '../../lab/scalp/cut.js'
import {spread} from '../../lab/scalp/cuts.js'
import {unpackShapes} from '../../lab/scalp/hang.js'
import {caseFormat as squareFormat, readyHair, regions, Square} from '../../lab/scalp/square.js'
import {heights, widerOf} from '../../lab/square-drawing.js'
import {Crew, type Watch} from './growing'
import {headOf, History, type Case, type Head, type Sim} from './history'
import {lightFormat, motionKeys, remakes} from './protocol'
import {unchanged, wordsFor} from './words'
import type {Bare, Care, CaseState, Cutting, FromSim, Grown, HairPath, Helper, Light, Lost, Opened, Plot, Pose, Readings, Row, Settings, Standing, Stop, Strands, ToSim, Workspace} from './protocol'

type Port = {postMessage(message: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null}

// What the page may ask for. Everything else in the simulator stays inside.
const actions = new Set(['set', 'setTogether', 'grow', 'toggleLock', 'lockAll', 'loadPreset', 'adjust', 'redrawLengths', 'randomize',
  'setScope', 'buildPlan', 'trialWarnings', 'openTrial', 'holdBaseline', 'swapBaseline', 'growBeside', 'keptGrowth', 'studyRecord', 'choose', 'deselect',
  'isolate', 'crownPair', 'play', 'pause', 'standStill', 'earth', 'releasePulls', 'settleContact', 'spread', 'hold', 'letGo', 'straighten',
  'hairAt', 'pullHair', 'pluck', 'cutHair', 'cutLoc', 'putAllBack', 'takeHair', 'pickHair', 'showHair', 'selectHair', 'putHairBack', 'setHairMaterial', 'setGrip', 'hairReadings', 'hairRecord', 'crossings',
  'crossingRecord', 'nextCrossing', 'showCrossing', 'part', 'contactSetup', 'growthOf', 'growthReport', 'growthSummary', 'hairsOf', 'tanglesOf', 'setEvents', 'addEvent', 'removeEvent', 'matched', 'matchedFile', 'undo', 'redo',
  'snapshot', 'motionRecord', 'moveTo', 'leftOut'])

// After a step in time the hairs of the pair still have to meet. What is in this
// list doesn't look at them and goes ahead meanwhile. Everything else waits.
const ahead = new Set(['set', 'setTogether', 'grow', 'toggleLock', 'lockAll', 'loadPreset', 'adjust', 'redrawLengths', 'randomize', 'setScope', 'buildPlan',
  'trialWarnings', 'openTrial', 'deselect', 'pause', 'letGo', 'setHairMaterial', 'setGrip', 'growthOf', 'growthReport', 'growthSummary', 'hairsOf', 'tanglesOf', 'setEvents', 'addEvent', 'removeEvent', 'matched', 'matchedFile',
  'undo', 'redo', 'motionRecord', 'holdBaseline', 'swapBaseline', 'growBeside', 'keptGrowth'])
// What counts hairs that touch. For that the pair has to meet, also where nobody has asked for it yet.
const counting = (method: string, args: unknown[]) => ['crossings', 'crossingRecord', 'nextCrossing', 'contactSetup'].includes(method) || method === 'part' && args[0] === 'scan'
// What a hand wants to take. It lets go of that when the case changes.
const grips = new Set(['hold', 'hairAt', 'pullHair', 'takeHair', 'pickHair'])
// After these the hair has to stay as they have put it, so physics goes off.
const placing = new Set(['loadPreset', 'openTrial', 'spread'])
// A preview may take this long before a newer one takes its place [ms].
const patience = 600

async function headData(address: string | null) {
  if (!address) return null
  const answer = await fetch(address).catch(() => null)
  if (!answer?.ok) throw Error('The data of the head could not be loaded. Check the connection, then reload the page.')
  return answer.arrayBuffer()
}

export function attachSim(port: Port, breathe: () => Promise<void>) {
  const post = (message: FromSim, transfer: Transferable[] = []) => port.postMessage(message, transfer)
  const sims = new Map<Workspace, Sim>(), history = new History()
  let engine: unknown, builders: MessagePort[] = [], build = 0, sent = {state: -1, pose: -1, lost: null as Lost[] | null, bare: null as Bare[] | null}, showing: Sim | null = null
  let looking = false, running = false, speed = 1, anew = true
  // Real physics. Once somebody has switched it on, time runs on through every change, until they switch it off. Otherwise the hair
  // hangs still. `returned`: it was just switched off, and the page doesn't know yet that everything is back in its place.
  let alive = false, returned = false
  // Locs grow side by side in the workers that draw the hairs, and find their place at rest here, round by round.
  let crew = new Crew([], breathe), stopping = false, skipping = false
  const watch = (sim: Sim, ticket: number, stale = () => false): Watch => {
    stopping = skipping = false
    return {
      stopped: () => stopping || stale(), skipped: () => skipping || queue.some(m => m.kind === 'open' || m.kind === 'file' || m.kind === 'call' && remakes.has(m.method)),
      onRound: round => post({kind: 'progress', workspace: sim.workspace as Workspace, ticket, ...round}),
      onLaid: at => post({kind: 'laying', workspace: sim.workspace as Workspace, ticket, ...at}),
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
      kind: 'pose', workspace: sim.workspace as Workspace, build, lines: withLines && !(sim instanceof Square) ? flat([...sim.strands, ...sim.loose.map(h => ({line: spread(h as any)}))]).lines : null,
      position: sim.position.toArray(), quaternion: sim.rotation.toArray(),
      targetPosition: sim.targetPosition.toArray(), targetQuaternion: sim.targetRotation.toArray(),
      probes: sim.probes.map((p: any) => ({id: p.id, owner: p.owner, line: p.line})),
      hairs: sim.hairLines() as HairPath[], crossing: sim.crossing?.line ?? null, speed,
      skin: living?.skin ?? null, lost: told ? lost : null, bare: bared ? bare : null,
      pieces: living?.pieces.map((p: any) => ({id: p.id, kind: p.kind, owner: p.owner, serial: p.serial, line: p.line, radiusMm: p.radius, bulb: p.bulb})) ?? [],
    }
  }
  const postPose = (pose: Pose) => post(pose, [...(pose.lines ? [pose.lines.buffer] : []), ...(pose.skin?.levels.flatMap(g => g ? [g.data.buffer] : []) ?? [])] as Transferable[])

  // Two locs whose hairs still have to meet. They come on the page when that is done, so that their hair is drawn only once.
  let held: Sim | null = null, toldShare: number | null = null
  function tellMeeting() {
    const share = held && Math.floor(100 * held.met) / 100
    if (share !== toldShare) { toldShare = share; post({kind: 'meeting', share}) }
  }
  function show(sim: Sim, strands: any[], settings: Settings, preview: boolean) {
    build++
    if (!preview) held = null
    // For a look at other values the hairs on screen are laid along the new guides. Only a square of scalp is drawn for it.
    const cutOf = (h: any, i: number) => { const cut = preview || h.plot ? h.cut : (sim.bodyOf(sim.strands[i]) as any).cut; return cut && {cut} }
    const plot = strands.some(h => h.plot), keys: string[] = strands.map((h, i) => h.plot ? h.key : preview ? '' : sim.sections[i].key)
    const rows: Row[] = strands.map((h, i) => ({
      id: h.id, key: keys[i], joints: h.line.length, length: h.L, radius: h.r, root: h.p, normal: h.n, box: h.box, ...(h.plot ? {plot: widerOf(h, settings)} : sim.clipped(h, settings) && {short: true}), ...(h.beads && {beads: h.beads}), ...cutOf(h, i),
    }))
    // Free parts come after the locs. Each has the joints and the hairs of its loc, and only shows its own stretch of them.
    const loose = (plot ? [] : sim.loose as any[]).flatMap(h => { const i = strands.findIndex(s => s.id === (wholeOf(h) as any).id); return i < 0 ? [] : [{h, i}] })
    for (const {h, i} of loose) { const {cut: _, ...row} = rows[i]; rows.push({...row, id: h.id, of: row.id, cut: h.cut}) }
    // A bead stays on the part that it sits on.
    for (const row of rows) if (row.cut && row.beads) { const [from, to] = row.cut; row.beads = row.beads.filter(b => b.at > from && b.at < to) }
    // Each worker gets the inputs of its own sections before the page asks for them.
    if (!preview || plot) builders.forEach((target, w) => {
      const items = strands.flatMap((h, i) => i % builders.length === w ? [{key: keys[i], h: plain(h)}] : [])
      if (items.length) target.postMessage({kind: 'sources', settings, items})
    })
    const {lines, starts} = flat([...strands, ...loose.map(({h, i}) => preview ? {line: spread(h)} : strands[i])]), pose = {...poseOf(sim, false, true), skin: null}
    const message: Strands = {kind: 'strands', workspace: sim.workspace as Workspace, build, preview, anew, settings: {...settings}, pair: sim.pair.slice(), rows, lines, starts, pose}
    post(message, [lines.buffer, starts.buffer])
    sent.pose = sim.revision.pose
    tellMeeting()
    // The hairs are made for locs in their places. Where the skin or a loc has moved, they follow it from the first picture on.
    if (!preview && sim.living && (sim.living.scalp?.moved || sim.changed || !sim.staticPose || sim.cuts.length)) postPose(poseOf(sim, true, true))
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
  // The scalp only counts lost hairs while something moves, and it keeps the largest pull for the next
  // loc as well. So the hairs are counted in their list, and a pull is told together with what was pulled.
  const counts = {out: 'release', snapped: 'break', cut: 'cut'} as const, pulls = new WeakMap<Sim, {steps: number; of: Readings['of']}>()
  function readingsOf(sim: Sim): Readings | null {
    const now = sim.readings as Omit<Readings, 'of' | 'gave'> | null, lost = {release: 0, break: 0, cut: 0}
    if (!now) return null
    const {since} = sim.living as any, gave = !now.free && (now.kind === 'loc' || now.kind === 'twist') ? since.release + since.break : 0
    for (const {state, stubMm} of (sim.living as any).lost() as Lost[]) if (stubMm < Infinity) lost[counts[state]]++
    // That list is about roots. A hair from the surface of a loc leaves its root where it was.
    for (const {id, gone} of sim.freed as CaseState['released']) if (gone && id.includes('/S')) lost[counts[gone]]++
    if (now.kind === 'hair') {
      const hair = (sim.freed as CaseState['released']).find(r => r.id === now.hair)
      if (hair) pulls.set(sim, {steps: history.steps, of: {id: hair.id, kind: hair.kind, serial: hair.serial}})
    } else if (now.kind !== 'none' && !now.free) pulls.set(sim, {steps: history.steps, of: {id: now.loc}})
    const last = pulls.get(sim)
    return {...now, lost, gave, of: last?.steps === history.steps ? last.of : null}
  }
  // What a loc holds is counted hair by hair. At the very first opening that comes right after the head is there.
  let early = true
  function stateOf(sim: Sim): CaseState {
    const {settings: s} = sim, plot = sim instanceof Square ? plotOf(sim) : null, own = s[switchKey] === true && !plot
    return {
      kind: 'state', workspace: sim.workspace as Workspace, settings: {...s}, locks: [...sim.locks] as string[], edits: sim.edits, pair: sim.pair.slice(),
      cuts: sim.cuts as Cutting[], selected: sim.selected, neighbours: plot ? [] : sim.neighbours(), sections: sim.cells.map((h: any) => h.id), short: plot ? 0 : sim.short, plot,
      staticPose: sim.staticPose, playing: alive, changed: sim.changed, stale: sim.stale, ticks: sim.ticks, steps: history.steps, canUndo: sim.canUndo, canRedo: sim.canRedo,
      held: sim.grip?.kind ?? '', info: sim.info, peaks: sim.peaks,
      carried: sim.carried && {...sim.carried, residuals: undefined}, settling: !!sim.awaiting,
      growth: own || plot ? [] : sim.pair.map((id: string) => sim.growthOf(id)), grown: own && !early ? sim.pair.map((id: string) => grownOf(sim, id)) : [], events: sim.events as Care[], traits: plot ? {} : sim.traitsOf(),
      released: sim.freed as CaseState['released'],
      hair: sim.chosenHair, gripPercent: sim.gripPercent, material: sim.material, scope: sim.scope, baseline: !!sim.baseline, keeps: history.keeps,
      plan: plot ? null : sim.planState(), recorded: sim.recording?.frames.length ?? 0, readings: readingsOf(sim),
    }
  }
  function report(sim: Sim) {
    // The page still shows the hair before. Places of other guides would pull it out of shape. A view whose first locs still grow has none at all.
    if (held === sim || sim.due) { reportValues(sim); tellMeeting(); return }
    if (sent.pose !== sim.revision.pose) { sent.pose = sim.revision.pose; postPose({...poseOf(sim, true), home: returned}); returned = false }
    if (sent.state !== sim.revision.state) { sent.state = sim.revision.state; const state = stateOf(sim); told.set(sim, state); post(state) }
  }
  // The same while the locs of a case are still missing: its values count already, everything else is as it was.
  const told = new Map<Sim, CaseState>(), values = new WeakMap<Sim, string>()
  function reportValues(sim: Sim) {
    const {settings, locks, edits, canUndo, canRedo} = sim, settling = !!sim.awaiting, last = told.get(sim), now = [sim.revision.state, history.steps, settling].join()
    if (!last || values.get(sim) === now) return
    values.set(sim, now)
    post({...last, settings: {...settings}, locks: [...locks] as string[], edits, steps: history.steps, canUndo, canRedo, settling})
  }

  // ---- Doing what the page asks ----------------------------------------------

  // Locs that are made of their own hairs take them from blocks of hair that were solved before. These
  // are loaded beside everything else, so that only a case with such locs waits for them.
  let solved = false
  const loadSolved = () => insideAll().then(() => { solved = true }, () => { throw Error('The hairs of grown locs could not be loaded. Check the connection, then try again.') })
  // The locs of the opening head come with LocLab, so nothing has to grow before they stand. Without this file they grow here, and are the same.
  let guides: {address: string | null; here?: Promise<unknown>} = {address: null}
  function loadGuides() {
    const {address} = guides
    if (!address) return
    const file = () => fetch(address).then(answer => answer.ok ? answer.json() : {}).then(known => { crew.known = known }, () => {})
    return guides.here ??= Promise.race([file(), new Promise(resolve => setTimeout(resolve, 1500))])
  }
  // How the locs of the opening head hang comes with LocLab too. Without this file it is worked out here, and is the same.
  const loadHung = (address: string | null) => !address ? null
    : Promise.race([fetch(address).then(async answer => { if (answer.ok) unpackShapes(await answer.arrayBuffer()) }).catch(() => {}), new Promise(resolve => setTimeout(resolve, 1500))])
  // The head that LocLab opens with. To stand, its locs only need their guides.
  const opens = (message: ToSim | Stop | Helper) => message.kind === 'open' && !showing && message.workspace !== 'scalp'
  // Only the square of scalp needs the solved patches of loose hair.
  const loadLoose = () => readyHair().catch(() => { throw Error('The hairs of the scalp could not be loaded. Check the connection, then try again.') })
  const grows = (settings: any) => settings?.[switchKey] === true
  function wantsGrown(message: ToSim) {
    if (grows(showing?.settings)) return true
    if (message.kind === 'open') return grows(showing ? message.change : {...hairBase, ...message.change})
    if (message.kind === 'look') return grows(message.change)
    if (message.kind === 'file') { const record = message.record as any; return grows(record?.settings) || grows(record?.input) }
    if (message.kind !== 'call') return false
    const {method, args} = message, {baseline, study} = showing ?? {} as any
    return args.some(a => a === switchKey || grows(a)) || grows((method === 'undo' ? history.past : method === 'redo' ? history.future : method === 'swapBaseline' ? [baseline] : method === 'openTrial' ? [study?.cases[args[0] as number]] : []).at(-1)?.settings)
  }

  // A view that has no case yet.
  function make(workspace: Workspace): Sim {
    const options = {onStrands: (s: Sim) => {
      looking = false
      if (s !== showing) return
      if (s.awaiting && s.strands.length < 3) held = s; else show(s, shown(s), s.settings, false)
    }}
    const sim = workspace === 'scalp' ? new Square(engine, options) as unknown as Sim : new Simulation(engine, workspace, options)
    sim.waits = builders.length > 0
    history.join(sim)
    return sim
  }
  function front(sim: Sim) {
    showing = sim; looking = false; held = null
    post({kind: 'view', workspace: sim.workspace as Workspace})
    if (sim.awaiting && sim.strands.length < 3) held = sim
    else if (!sim.due) show(sim, shown(sim), sim.settings, false)
    sent = {...sent, state: -1, pose: sim.revision.pose}
    tellMeeting()
  }
  // The newest step is a case whose hair has not been on screen yet.
  let unseen = false
  // What was on screen before another view or a file was opened. It can come back until the hair of the new one is there, or something is done to it.
  let wayBack: (() => void) | null = null
  function goBack() { const back = wayBack; wayBack = null; back?.(); return !!back }
  // Brings a view to the front. It takes over the head of the view before it.
  async function present(workspace: Workspace, ticket: number, change?: Settings) {
    if (workspace === 'scalp') await loadLoose()
    const last = showing && showing.workspace !== workspace ? showing : null, known = sims.get(workspace), sim = known ?? make(workspace)
    if (last && !await parked(last, ticket)) throw Error('Stopped. The view is as it was.')
    if (!known) { sim.open(change, last && headOf(last) as unknown as Sim); sims.set(workspace, sim) }
    let taken = !known
    if (known && last) {
      for (const of of history.returning(sim, headOf(last))) if (!await crew.before(sim, of, watch(sim, ticket))) throw Error('Stopped. The view is as it was.')
      taken = history.over(sim, headOf(last))
    }
    if (!known || last || looking) front(sim)
    wayBack = last && (() => {
      if (taken && !(known && history.takeBack(sim))) sims.delete(workspace)
      showing = last; front(last)
    })
    if (known && !last && change) history.act(sim, () => sim.grow(change))
    else if (sim.due) history.fresh = sim
    sent = {...sent, state: -1}
    try { if (!await crew.after(sim, watch(sim, ticket), !!last)) return sim }
    catch (error) {
      // It can't be shown. It goes back to what it had, and the view before stays.
      goBack()
      throw error
    }
    history.fresh = null
    report(sim)
    return sim
  }
  // The light part of a case, checked like a file. Its hair is made anew, so its locs hang by their own weight, also when it was kept before they did.
  function checkedHead(record: Light): Head {
    const settings = {hangs: true, ...record.settings}, {locks, edits, pair, events = [], cuts = []} = checkedCase({...record, settings, scalp: true}) as Light
    return {settings, locks, edits, pair, care: events, cuts}
  }

  // Opens a saved case or trial plan in the view that it belongs to. When something in it is wrong, nothing has changed.
  async function openFile(record: any, ticket: number, moving = false): Promise<Opened | null> {
    if (/^LocLab\.Study/.test(String(record?.version))) {
      const guess = record.workspace === 'pair' ? 'pair' : 'head', view = checkedStudy(record, guess).workspace as Workspace
      if (view !== guess) checkedStudy(record, view)
      // A plan leaves the case as it is. It is only on show in its own view.
      const sim = await present(view, ticket)
      sim.loadStudy(record)
      report(sim)
      return {view, study: true}
    }
    const light = record?.version === lightFormat, last = showing
    const view: Workspace = light ? record.view : record?.version === squareFormat ? 'scalp' : record?.independentPair ? 'pair' : 'head'
    if (view === 'scalp') await loadLoose()
    const known = sims.get(view), sim = known ?? make(view), head = light ? checkedHead(record) : null
    const next = head ? {settings: sim.dressed({...head.settings, patch: sim.settings.patch}) as Settings, edits: head.edits, pair: head.pair, events: head.care} : coming(sim, 'restore', [record])
    const gaveUp = () => { (last ?? sim).notice('Stopped. The case is as it was.'); return null }
    if (!await crew.before(sim, next, watch(sim, ticket))) return gaveUp()
    // A file that is refused changes nothing, so physics goes on.
    const went = last?.playing && !last.resting && !!last.living
    if (last && !await parked(last, ticket)) return gaveUp()
    let opened: Partial<Opened>
    try { opened = history.open(last, sim, () => !head ? sim.restore(record) : known ? sim.adopt(head as Sim) : sim.open({}, head as Sim)) as Partial<Opened> } catch (error) { if (went) { wake(true); live(last!) } throw error }
    sims.set(view, sim)
    wayBack = last && (() => {
      if (last === sim) { history.cancel(sim); return }
      history.go(sim, last, true); history.future.pop()
      if (!known || !history.takeBack(sim)) sims.delete(view)
      showing = last; front(last)
    })
    // Hair that was on its way when the file was made comes to rest here, and a head that was turned stands upright again.
    if ((moving || record.moving) && !head) {
      const turned = Math.abs(sim.targetRotation.w) < .999
      sim.play(); rest(sim)
      if (turned) sim.notice('The head was turned when this case was saved. It stands upright while physics is off.')
    }
    if (sim !== last) front(sim)
    report(sim)
    return head ? {view, study: false} : {...opened, view, study: false}
  }

  // One step back or forward, wherever it was made. It can lead to another view.
  async function travel(sim: Sim, back: boolean, ticket: number) {
    const next = history.next(sim, back)
    if (!next) return
    const to = next.here ? sim : sims.get(next.view) ?? make(next.view)
    const gaveUp = () => sim.notice('Stopped. The case is as it was.')
    for (const of of history.needs(sim, to, back)) if (!await crew.before(to, of, watch(to, ticket))) return gaveUp()
    if (to !== sim && !await parked(sim, ticket)) return gaveUp()
    history.go(sim, to, back)
    if (to === sim) return
    sims.set(next.view, to)
    front(to)
  }
  // The kept case on another day or from another view grows afterwards, like any change.
  const coming = (sim: Sim, method: string, args: unknown[]) => method === 'swapBaseline' && !history.asKept(sim, args[0] as Standing) ? null : sim.coming(method, args) as Case | null

  async function handle(message: ToSim) {
    if (message.kind === 'start') {
      guides = {address: message.guides}
      try {
        const hung = loadHung(message.hung)
        engine = await headData(message.scalp).then(loadEngine)
        await hung
        post({kind: 'ready'})
      } catch (error) { post({kind: 'ready', error: wordsFor(error, 'The simulator could not start. Reload the page to try again.')}) }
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
      // What comes after the opening can ask for single hairs.
      if (!solved && wantsGrown(message)) await (opens(message) ? loadGuides() : loadSolved())
      anew = message.kind !== 'call' || remakes.has(message.method)
      if (message.kind === 'open' || message.kind === 'file') {
        unseen = false
        const opened = message.kind === 'file' ? await openFile(message.record, message.ticket, message.moving) : void await present(message.workspace, message.ticket, message.change)
        if (await meet()) { wayBack = null; report(showing!) }
        else if (stopping && goBack()) {
          if (message.kind === 'open') throw Error('Stopped. The view is as it was.')
          showing!.notice('Stopped. The case is as it was.'); report(showing!); answer(null)
          return
        }
        answer(opened)
        if (showing?.playing) void run()
        if (early && showing) { early = false; await breathe(); sent.state = -1; report(showing) }
        // These 4 MB would hold up the head, so they come after it.
        void loadSolved().catch(() => {})
        void getReady()
        return
      }
      const sim = showing
      // The view has changed since this was asked.
      if (!sim || sim.workspace !== message.workspace) { answer(null); return }
      if (message.kind === 'look') {
        if (message.change) {
          // A newer look, or the end of looking, takes the place of one that needs long. A quick one is shown all the same, so that something is seen while a slider moves.
          const began = performance.now(), on = watch(sim, message.ticket, () => performance.now() - began > patience && queue.some(m => m.kind === 'look'))
          if (!await crew.before(sim, coming(sim, 'look', [message.change]), {...on, stopped: () => on.stopped() || on.skipped()}, true)) { answer(); return }
          const {settings, strands, stand} = sim.look(message.change) as {settings: Settings; strands: any[]; stand?: any}
          looking = true
          show(sim, stand ? [squareAt(stand, settings)] : strands, settings, true)
        } else if (looking) { looking = false; show(sim, shown(sim), sim.settings, false) }
        answer()
        return
      }
      const {method, args, ticket} = message, back = method === 'undo'
      if (!actions.has(method)) throw Error('Unknown action ' + method)
      if (counting(method, args)) sim.askToMeet()
      if (sim.awaiting && !ahead.has(method) && !(method === 'choose' && !args[1] && sim.pair.includes(args[0] as string)) && !await met(sim, method)) { answer(null); return }
      if (remakes.has(method)) wayBack = null
      // A preview that is not applied leaves the case as it was.
      const before = build, wasLooking = looking, {steps} = history, {awaiting} = sim
      let value: unknown
      if (method === 'play') wake(true)
      if (method === 'pause') {
        if (sim.stale && !await laidAnew(sim, ticket)) { sim.notice('Stopped. Real physics stays on.'); answer(null); return }
        rest(sim)
      }
      else if (back || method === 'redo') await travel(sim, back, ticket)
      else {
        if (!await crew.before(sim, coming(sim, method, args), watch(sim, ticket))) { sim.notice('Stopped. The case is as it was.'); answer(null); return }
        // The first hand or another gravity starts time, when it waits for something else. Hair that hangs still would not show another gravity at all.
        if (method === 'set' && args[0] === 'gravity') wake(true)
        if (method === 'pullHair' || method === 'hold' && (args[0] as {kind: string}).kind !== 'crossing' || method === 'set' && motionKeys.has(args[0] as string)) live(sim)
        // It takes the place of a change whose hairs are still meeting. What nobody has seen is nothing that somebody could want to go back to.
        const hidden = unseen && held === sim
        value = history.act(sim, () => (sim as any)[method](...args))
        if (hidden && history.steps > steps) history.forgetUnseen(sim)
      }
      const now = showing!
      if (placing.has(method)) wake(false)
      // Some actions start it themselves.
      else if (now.playing && !now.resting) wake(true)
      try {
        // Something newer waits. It shows what this one has changed as well.
        if (!await crew.after(now, watch(now, ticket))) { reportValues(now); answer(value); return }
      } catch (error) {
        // The case goes back to what it was before the action.
        if (history.steps > steps) { if (back || method === 'redo') history.go(now, now, !back); else history.cancel(now) }
        throw error
      }
      history.fresh = null
      // A look that came to nothing ends here. A question leaves it as it is.
      if (wasLooking && before === build && held !== now && remakes.has(method)) { looking = false; show(now, shown(now), now.settings, false) }
      // Its new values count at once, its hair when it is finished.
      if (now.awaiting && (remakes.has(method) || now.awaiting !== awaiting)) { reportValues(now); tellMeeting(); await meet() }
      if (history.steps > steps) unseen = !back && method !== 'redo' && held === now
      report(now); answer(value)
      // A question holds the hairs up for one piece at most, also when the page asks one thing after another.
      if (now.awaiting && queue.length && !looking) { anew = !!held; if (now.settleGrowth(24)) report(now); else tellMeeting() }
      if (now.playing) run()
      void getReady()
    } catch (error) {
      // Whatever else is wrong by now: without an answer the page would wait for ever.
      try { if (showing) report(showing) } catch (second) { console.warn(second) }
      answer(undefined, message.kind === 'file' ? unchanged(wordsFor(error, 'This file can’t be opened, because something in it is damaged.')) : wordsFor(error))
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
  // The same until something else is asked for, or somebody has had enough of it. Says whether it has come to an end now.
  async function meet() {
    const sim = showing, others = () => queue.length || stopping || skipping
    while (sim?.awaiting && sim === showing && !looking && !others()) {
      await breathe()
      if (!others() && sim.settleGrowth(24)) return true
      tellMeeting()
    }
    return false
  }
  // What is left to do while nothing is asked for.
  async function goOn() {
    // When the newer request came to nothing, what it had stopped is finished now.
    anew = !!showing?.due
    if (showing?.due && !looking && !queue.length) {
      const sim = showing
      try { if (await crew.after(sim, watch(sim, 0))) { history.fresh = null; report(sim) } }
      catch (error) {
        if (history.fresh === sim) history.takeBack(sim); else history.cancel(sim)
        sim.notice(wordsFor(error), 'warning')
        report(sim)
      }
      // Nobody waits for this answer, but it ends what the page tells about it.
      post({kind: 'answer', ticket: 0, notices: sim.takeNotices()})
    }
    anew = !!held
    stopping = skipping = false
    if (await meet()) { wayBack = null; report(showing!); void getReady() }
    else if (stopping && goBack()) { showing!.notice('Stopped. The view is as it was.'); report(showing!); post({kind: 'answer', ticket: 0, notices: showing!.takeNotices()}) }
    anew = false
  }

  // While nothing happens the scalp works out what the next pull needs, one part at a time, so that the hand does not wait.
  let ready = false
  async function getReady() {
    if (ready) return
    ready = true
    try {
      // Without the solved blocks there is nothing to prepare yet. What needs them later says so.
      if (!solved && grows(showing?.settings) && !await loadSolved().then(() => true, () => false)) return
      do await breathe()
      while (!queue.length && !crew.busy && showing && !showing.playing && !looking && showing.prepareNext())
    } finally {
      ready = false
      if (showing && !queue.length && !looking && !showing.due && !showing.awaiting && !showing.grip) live(showing)
    }
  }

  // Requests run one after another. Of several previews or pointer positions in a row only the newest counts, and a
  // preview that still waits is left out once the case itself changes.
  const queue: ToSim[] = []
  port.onmessage = ({data}: MessageEvent<ToSim | Stop | Helper>) => {
    if (data.kind === 'stop') { if (data.skip) skipping = true; else stopping = true; return }
    // The helpers are known at once: one of them may be replaced while the start still waits for its turn.
    if (data.kind === 'start') { builders = data.ports; crew = new Crew(builders, breathe) }
    if (data.kind === 'helper') {
      builders[data.index]?.close(); builders[data.index] = data.port; crew.replace(data.index, data.port)
      // It needs the guides of its locs. Those that are growing come when they are done.
      if (showing && !showing.due) { looking = false; anew = true; show(showing, shown(showing), showing.settings, false) }
      return
    }
    const last = queue.at(-1)
    if (last && last.kind === data.kind && data.kind === 'drag') queue[queue.length - 1] = data
    else if (last?.kind === 'look' && (data.kind === 'look' || data.kind === 'call' && remakes.has(data.method))) {
      post({kind: 'answer', ticket: last.ticket, notices: []})
      queue[queue.length - 1] = data
    } else queue.push(data)
    // This request comes right after the start, so the file is here as soon as the head.
    if (opens(data) && wantsGrown(data)) void loadGuides()
    // What has come meanwhile gets into the queue first. Otherwise every step of a slider would be worked out, one after another.
    work = work.then(breathe).then(async () => { const next = queue.shift(); if (next) await handle(next); await goOn() })
      // Nothing that goes wrong may keep the next request from being answered.
      .catch(error => { if (showing) post({kind: 'notices', workspace: showing.workspace as Workspace, notices: [{kind: 'warning', text: wordsFor(error)}]}) })
  }

  // ---- Time -------------------------------------------------------------------

  // Real physics is on or off for the page, which has to hear about it even if nothing else has changed.
  function wake(on: boolean) { if (alive !== on) { alive = on; sent.state = -1 } }
  // While physics is on, time runs. After a change of the hair it starts again once the scalp has worked out what the next pull needs.
  function live(sim: Sim) {
    if (!alive || sim.playing && !sim.resting) return
    sim.play()
    void run()
  }
  // Physics goes off: the hand opens and time stops. The head stands upright in the middle and the hair hangs where it does without a hand.
  // To swing there would take seconds, in which a word says "Off" beside hair that moves. So the page only lets what it shows glide home.
  function rest(sim: Sim) {
    wake(false)
    if (!sim.playing || sim.resting) return
    if (!sim.living) { sim.pause(); return }
    sim.letGo()
    // After a change of gravity, stiffness or weight the locs have another place, and are laid anew.
    if (sim.stale) anew = true; else returned = true
    park(sim)
  }
  // Gravity, stiffness or weight have changed while time ran. The locs look for their new place while everybody can still have enough of it.
  const laidAnew = (sim: Sim, ticket: number) => crew.before(sim, {settings: sim.settings, edits: sim.edits, pair: sim.pair, events: sim.events} as Case, watch(sim, ticket))
  async function parked(sim: Sim, ticket: number) {
    if (sim.stale && !await laidAnew(sim, ticket)) return false
    park(sim)
    return true
  }
  // The same at once, for a view that goes out of sight.
  function park(sim: Sim) {
    const moves = sim.playing && !sim.resting && !!sim.living
    alive = false
    if (moves) sim.switchTo(true)
    sim.pause()
    if (!moves) return
    sim.targetPosition.set(0, 0, 0); sim.targetRotation.identity()
    sim.carryStill()
  }
  // Nothing moves: no loc, no skin, no single hair, not the head, and nothing is in the hand. Then there is nothing to tell and nothing to draw.
  let lines: number[][][] = []
  function asleep(sim: Sim) {
    const {living, solver, pulled, position, rotation} = sim
    if (!living || !solver || sim.grip || !solver.quiet || !living.scalp!.quiet || living.pieces.length || pulled.busy || position.distanceToSquared(sim.targetPosition) || rotation.angleTo(sim.targetRotation) > 1e-6) return false
    const now = [...sim.hairLines(), ...sim.probes].map((h: any) => h.line as number[][])
    if (now.length === lines.length && now.every((line, i) => line.length === lines[i].length && line.every((p, k) => p.every((x, c) => Math.abs(x - lines[i][k][c]) < .002)))) return true
    lines = now.map(line => line.map(p => p.slice()))
    return false
  }

  // Real time as long as the solver keeps up. When it does not, motion slows
  // down evenly and the page shows by how much.
  async function run() {
    if (running) return
    running = true
    try {
      let clock = performance.now(), owed = 0, slept = false
      const recent: number[] = []
      while (showing?.playing) {
        const sim: Sim = showing, now = performance.now(), passed = Math.min(.1, (now - clock) / 1000)
        clock = now
        // While a slider moves, other hair is on show. Time waits until that is over.
        if (looking) { await work; await new Promise(resolve => setTimeout(resolve, 25)); continue }
        owed = Math.min(owed + passed, 3 / 90)
        const known = sent.pose === sim.revision.pose && sent.state === sim.revision.state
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
          const sleeps = sim.playing && asleep(sim)
          // While all hair sleeps only the clock goes on. Nothing of that has to be told, also not with the next answer.
          if (sleeps && slept && known) sent = {...sent, pose: sim.revision.pose, state: sim.revision.state}; else report(sim)
          slept = sleeps
          // What gives way while time runs has no request that it could answer.
          const notices = sim.takeNotices()
          if (notices.length) post({kind: 'notices', workspace: sim.workspace as Workspace, notices})
        }
        await work
        // Until the next step is due, the processor has a rest as well.
        if (owed < 1 / 90) await new Promise(resolve => setTimeout(resolve, slept ? 25 : 1000 * (1 / 90 - owed))); else await breathe()
      }
    } catch (error) {
      // Time stands still then, and somebody is told why.
      if (!showing) return
      wake(false)
      showing.pause(); report(showing)
      post({kind: 'notices', workspace: showing.workspace as Workspace, notices: [{kind: 'warning', text: wordsFor(error, 'The hair stopped moving, because something in the calculation went wrong. “Back to rest” in the card Tools brings it back.')}]})
    } finally {
      running = false
      speed = 1
    }
  }
}
