// Which root hairs of two locs touch, how that changes while they grow, and
// what it takes to pull them apart.
import {useCallback, useEffect, useRef, useState} from 'react'
import {Folds, More} from '@/components/app/panel'
import {Choice, Dial, Dot, Turner} from '@/components/app/dial'
import {Hint} from '@/components/app/hint'
import {reveal} from '@/components/app/reveal'
import {Note, Stat, Title, um, whole} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {saveJson} from '@/state/files'
import {lab, useCase, useSettings} from '@/state/lab'
import {lookAt, mark, turn, type Marked} from '@/state/marks'

type Outcome = 'touching' | 'apart' | 'outside' | 'shed'
interface Bundle {
  since: number; day: number; initial: number; remaining: number; slipped: number; shed: number; outside: number; action: string; solved: boolean
  motion: {hair: string; tipMm: number; othersMm: number; others: number} | null; hairs: {id: string; grips: number}[]
}
interface Report {
  problem: string; note: string; pair?: string[]; day?: number; scannedDays?: number[]; places: number; bundle: Bundle | null
  scan: {hairs: number; empty: number; pairs: number; added: number; counts: Record<Outcome, number>; before: number | null; repeated: number; fresh: number; absent: number; tested: number} | null
}
interface Pair extends Marked { index: number; a: string; b: string; place: number; overlapMm: number; scans: number; firstDay: number }
interface Pulled {
  outcome: 'held' | 'slipped' | 'off' | 'idle'; side: number; load: number; heldLoad: number; gripLoad: number; heldNeighbourMm: number; resistanceMm: number
  free: {along: number; neighbour: number}; trial: {along: number; neighbour: number}; poses: Record<'start' | 'isolated' | 'held' | 'end', Marked | null>; owner: string
}
interface Place extends Marked { id: number; since: number; day: number; a: string; b: string; state: Outcome; gapMm: number | null; from: number[]; now: {state: string; arcMm: number | null}[] }

const part = <T,>(action: string, ...args: unknown[]) => lab.call('part', action, ...args) as Promise<T | undefined>
const outcomes: Record<Outcome, string> = {touching: 'Touching today', apart: 'Moved apart', outside: 'Grown out of the root', shed: 'Hair was shed'}
// What was typed here stays while the hair grows and while the page is closed.
const hand = {load: .04, limit: .05, side: '0' as '0' | '1'}, all = {load: .04, limit: .05}
const shared = 'The pulled hair holds back too, because it stands in the skin. So only a part of a pull reaches the grip, about half of it when both hairs are alike.'

export function PartPage() {
  const settings = useSettings(), pair = useCase(c => c.pair) ?? [], released = useCase(c => c.released), changed = useCase(c => c.changed), playing = useCase(c => c.playing), day = Number(settings.ageDays ?? 0)
  const [report, setReport] = useState<Report | null>(null), refresh = useCallback(() => void part<Report>('report').then(r => { if (r) { setReport(r); if (!r.scan) mark('part', null) } }), [])
  useEffect(refresh, [settings, pair.join(), released, changed, playing])
  useEffect(() => () => mark('part', null), [])
  const scan = async () => { mark('part', null); const r = await lab.act('Checking where hairs touch', 'part', 'scan') as Report | undefined; if (r) setReport(r); else refresh() }
  const save = async () => { const r = await part<{settings: Record<string, unknown>}>('record'); if (r) saveJson(`LocLab-Parting-${r.settings.seed}-day${day}`, r) }
  // While the hair still grows, the report on screen is about another day.
  const grows = report?.day !== undefined && report.day !== day, found = grows ? null : report?.scan, last = report?.scannedDays?.at(-1)
  return <>
    <Title>{pair.join(' and ')}, day {whole(day)}</Title>
    {report?.note && <Note className="mb-2">{report.note}</Note>}
    {report?.problem ? <>
      <Note className="mb-2">{report.problem}</Note>
      {changed && <Button size="sm" className="w-full" onClick={() => void lab.act('Settling the hair', 'standStill')} hint="The locs hang still again. Then they can be scanned.">Back to rest</Button>}
    </> : <Button className="w-full" variant={found ? 'secondary' : 'default'} disabled={grows} onClick={() => void scan()} hint="Looks for every root hair of one loc that touches one of the other" why="The hair still grows to this day">{found ? 'Scan again' : 'Scan this day'}</Button>}
    {!found && !report?.problem && <Note className="mt-2">{last === undefined ? 'Finds every root hair of one loc that touches a root hair of the other. Then let the hair grow and scan again: LocLab follows the same places along the same hairs.'
      : `Last scan on day ${whole(last)}, with ${whole(report!.places)} places followed. Scan this day to see what became of them.`}</Note>}

    {found && report && <>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Stat label="Pairs of hairs that touch" value={whole(found.pairs)} note={`of ${whole(found.hairs)} hairs`} />
        <Stat label="Places followed" value={whole(report.places)} note={`${whole(found.added)} new today`} />
      </div>
      {found.before !== null && <Note className="mt-2">Since day {whole(found.before)}: {whole(found.repeated)} pairs touch again, {whole(found.fresh)} are new and {whole(found.absent)} no longer touch.</Note>}
      {!found.pairs && <Note className="mt-2">No hairs touch in this pose. That does not prove that the part is free.</Note>}
      <Folds>
        {found.pairs > 0 && <More title="Pull two hairs that touch" about="See whether the grip between them holds or slips"><TwoHairs key={day} count={found.pairs} done={refresh} /></More>}
        {report.places > 0 && <More title="Places over time" about="What became of every place where two hairs touched"><Places total={report.places} counts={found.counts} /></More>}
        <More title="Pull a whole bundle" about="All touching hairs stuck together, as the worst case"><Stuck bundle={report.bundle} pairs={found.pairs} done={refresh} /></More>
        <More title="What this test assumes" about="What is simplified or left out">
          <div className="grid gap-2">
            <Note>Only the loose root hairs of these two locs are searched, and each hair counts as round. Two hairs can overlap because the model placed them so. Touching is not a knot.</Note>
            <Note>A place moves along its hair by exactly what the hair has grown since. A new hair never takes over the places of a hair that was shed.</Note>
            <Note>When you pull, the grip between two hairs is made up. It holds until the load is too high, then it slips and the other hair springs back. Roots stay in the skin and hairs keep their length. Skin, other hairs and the locs themselves are left out. Loads have no real unit yet.</Note>
            <Note>Another pair, other settings or an earlier day starts over. Save first if you need the results.</Note>
          </div>
        </More>
      </Folds>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <Button variant="secondary" size="sm" onClick={() => void save()} hint="A file with all places and what became of them">Save this test</Button>
        <Button variant="secondary" size="sm" onClick={() => { mark('part', null); void part('clear').then(refresh) }} hint="Forgets all places that were followed">Start over</Button>
      </div>
    </>}
  </>
}

function TwoHairs({count, done}: {count: number; done(): void}) {
  const [pair, setPair] = useState<Pair | null>(null), [side, setSide] = useState(hand.side), [load, setLoad] = useState(hand.load), [limit, setLimit] = useState(hand.limit)
  const [pulled, setPulled] = useState<Pulled | null>(null), [pose, setPose] = useState<keyof Pulled['poses']>('start'), result = useRef<HTMLDivElement>(null)
  useEffect(() => { Object.assign(hand, {side, load, limit}) }, [side, load, limit])
  useEffect(() => { if (pulled) reveal(result.current) }, [pulled])
  const show = async (index: number, look: boolean) => {
    const mine = look ? turn('part') : null, next = await part<Pair>('pairAt', index)
    if (!next) return
    setPair(next); setPulled(null); setPose('start')
    if (mine?.()) { mark('part', next, Number(side)); lookAt(next) }
  }
  useEffect(() => { void show(0, false) }, [])
  useEffect(() => { if (pair && !pulled) return; if (pulled) { const d = pulled.poses[pose]; if (d) mark('part', d, pulled.side) } }, [pose, pulled])
  const change = () => { if (pulled && pair) { setPulled(null); setPose('start'); mark('part', pair, Number(side)) } }
  const pull = async () => {
    const r = await part<Pulled>('pull', pair!.index, {side: Number(side), load, limit})
    if (!r) return
    setPulled(r); setPose('end'); lookAt({...r.poses.end!, owner: r.owner}); done()
  }
  if (!pair) return null
  const names = [pair.a, pair.b], texts = {
    held: `The grip held. It carried ${pulled?.gripLoad.toFixed(3)} of the pull of ${pulled?.load.toFixed(3)}, and the pulled hair moved ${pulled ? um(pulled.resistanceMm) : ''} less than it would alone.`,
    slipped: `The grip slipped when the pull reached ${pulled?.heldLoad.toFixed(3)}. By then it carried ${pulled?.gripLoad.toFixed(3)}, as much as it holds. The other hair had moved ${pulled ? um(pulled.heldNeighbourMm) : ''}, then it sprang back.`,
    off: 'No grip, so the pulled hair moved as it would alone.', idle: 'No load, so nothing moved.',
  }
  return (
    <div className="grid gap-2">
      <Turner name="Pair" index={pair.index} count={count} go={i => void show(i, true)} />
      <Note>{pair.overlapMm < 5e-5 ? 'They just touch.' : `They overlap by ${um(pair.overlapMm)}.`}{pair.scans > 1 ? ` They touched in ${pair.scans} scans in a row, since day ${whole(pair.firstDay)}.` : ''}</Note>
      <Choice label="Hair to pull" value={side} set={v => { setSide(v); setPulled(null); setPose('start'); mark('part', pair, Number(v)) }} options={[0, 1].map(i => ({value: String(i) as '0' | '1', name: names[i], hint: `Pulls ${names[i]}, and ${names[1 - i]} is its neighbour`}))} />
      <Note className="flex items-center gap-1.5"><Dot side={0} /> pulled <Dot side={1} /> its neighbour</Note>
      <Dial name="Pull" value={load} set={v => { setLoad(v); change() }} max={.2} step={.005} digits={3} hint="How hard the hair is pulled, on a made-up scale from 0 to 0.2" />
      <Dial name="The grip holds up to" value={limit} set={v => { setLimit(v); change() }} max={.2} step={.005} digits={3} help={'Both are on a made-up scale from 0 to 0.2. At 0 the hairs don’t hold each other. ' + shared} />
      <div className="grid grid-cols-2 gap-1.5"><Button size="sm" onClick={() => void pull()} hint="Pulls the chosen hair and shows whether the grip holds">Pull</Button><Button size="sm" variant="secondary" onClick={() => { mark('part', pulled?.poses[pose] ?? pair, Number(side)); lookAt(pulled?.poses[pose] ? {...pulled.poses[pose]!, owner: pulled.owner} : pair) }} hint="Goes close to the two hairs">Show them</Button></div>
      {pulled && <div ref={result} className="grid gap-2" role="status">
        <p className="text-sm">{texts[pulled.outcome]}</p>
        <table className="tabular w-full text-right text-[13px]">
          <thead className="text-xs text-muted-foreground"><tr className="border-b border-line"><th scope="col" className="py-1.5 text-left font-normal">Moved</th><th scope="col" className="font-normal">Alone</th><th scope="col" className="font-normal">Together</th></tr></thead>
          <tbody>
            <tr className="border-b border-line"><th scope="row" className="py-1.5 text-left font-medium">Pulled hair</th><td>{um(pulled.free.along)}</td><td>{um(pulled.trial.along)}</td></tr>
            <tr><th scope="row" className="py-1.5 text-left font-medium">Neighbour</th><td>{um(pulled.free.neighbour)}</td><td>{um(pulled.trial.neighbour)}</td></tr>
          </tbody>
        </table>
        <Choice<keyof Pulled['poses']> label="Moment to show" value={pose} set={setPose} options={[{value: 'start', name: 'Start', hint: 'Before the pull'}, {value: 'isolated', name: 'Alone', hint: 'Where the hair would go without its neighbour'}, ...(pulled.poses.held ? [{value: 'held' as const, name: 'Before', hint: 'Just before the grip slips'}] : []), {value: 'end', name: 'End', hint: 'After the pull'}]} />
      </div>}
    </div>
  )
}

function Places({total, counts}: {total: number; counts: Record<Outcome, number>}) {
  const [wanted, setWanted] = useState<Outcome | 'all'>('all'), [place, setPlace] = useState<Place | null>(null)
  const show = async (id: number, look: boolean) => { const mine = look ? turn('part') : null, p = await part<Place>('placeAt', id); if (!p) return; setPlace(p); if (mine?.()) { mark('part', p); lookAt(p) } }
  useEffect(() => { void show(1, false) }, [])
  const step = async (from: number, by: number, only = wanted) => { const id = await part<number>('nextPlace', from, only === 'all' ? '' : only, by); if (id) void show(id, true) }
  const items = [{value: 'all', label: `All places, ${whole(total)}`}, ...(Object.keys(outcomes) as Outcome[]).map(o => ({value: o as string, label: `${outcomes[o]}, ${whole(counts[o])}`}))]
  const where = (i: 0 | 1) => { const {state, arcMm} = place!.now[i]; return state === 'shed' ? 'the hair was shed' : state === 'outside' ? 'grown out of the root' : `${arcMm!.toFixed(1)} mm` }
  return (
    <div className="grid gap-2">
      <Select items={items} value={wanted} onValueChange={v => { const next = v as Outcome | 'all'; setWanted(next); if (next !== 'all') void step(0, 1, next) }}>
        <Hint text="Shows only places with which this has happened" side="top"><SelectTrigger size="sm" className="w-full" aria-label="Which places"><SelectValue /></SelectTrigger></Hint>
        <SelectContent>{items.map(i => <SelectItem key={i.value} value={i.value} disabled={i.value !== 'all' && !counts[i.value as Outcome]}>{i.label}</SelectItem>)}</SelectContent>
      </Select>
      {place && <>
        <Turner name="Place" index={place.id - 1} count={total} go={i => { if (i === place.id % total) void step(place.id, 1); else if (i === (place.id - 2 + total) % total) void step(place.id, -1); else void show(i + 1, true) }} />
        <p className="text-sm">Seen first on day {whole(place.since)}. On day {whole(place.day)}: {place.state === 'apart' ? `${um(place.gapMm!)} apart` : place.state === 'touching' ? place.gapMm! < -1e-9 ? `touching, ${um(-place.gapMm!)} overlap` : 'touching' : outcomes[place.state].toLowerCase()}.</p>
        <table className="tabular w-full text-right text-[13px]">
          <thead className="text-xs text-muted-foreground"><tr className="border-b border-line"><th scope="col" className="py-1.5 text-left font-normal">Distance from the skin</th><th scope="col" className="font-normal">Then</th><th scope="col" className="font-normal">Now</th></tr></thead>
          <tbody>{([0, 1] as const).map(i => <tr key={i} className="border-b border-line last:border-0"><th scope="row" className="py-1.5 text-left font-medium"><Dot side={i} /> {i ? place.b : place.a}</th><td>{place.from[i].toFixed(1)} mm</td><td>{where(i)}</td></tr>)}</tbody>
        </table>
        <Button size="sm" variant="secondary" disabled={!place.lines.length} onClick={() => { mark('part', place); lookAt(place) }} hint="Goes close to this place" why="One of the two hairs is gone">Show it</Button>
      </>}
      <Note>One touch can count as several places. A gap or a shed hair does not prove that the part is free.</Note>
    </div>
  )
}

function Stuck({bundle, pairs, done}: {bundle: Bundle | null; pairs: number; done(): void}) {
  const [hair, setHair] = useState(''), [grips, setGrips] = useState<{id: string; other: string}[]>([]), [grip, setGrip] = useState(''), [load, setLoad] = useState(all.load), [limit, setLimit] = useState(all.limit), moved = useRef<HTMLDivElement>(null)
  useEffect(() => { Object.assign(all, {load, limit}) }, [load, limit])
  // The answer to a pull stands below the button, maybe under the edge of the card.
  useEffect(() => { if (bundle?.motion) reveal(moved.current) }, [bundle?.motion])
  const chosen = bundle?.hairs.some(h => h.id === hair) ? hair : bundle?.hairs[0]?.id ?? '', held = grips.some(g => g.id === grip) ? grip : grips[0]?.id ?? ''
  useEffect(() => { if (!chosen) { setGrips([]); return } let live = true; void part<typeof grips>('gripsOf', chosen).then(g => { if (live && g) setGrips(g) }); return () => { live = false } }, [chosen, bundle])
  const show = async (id: string, link: string, look: boolean) => { const mine = turn('part'), g = await part<Marked | null>('group', id, link); if (g && mine()) { mark('part', g); if (look) lookAt(g) } }
  const act = async (action: string, look = false) => {
    // The list is sorted by grips. Whoever has not picked a hair keeps the one on screen, also when it has fewer grips now.
    if (chosen) setHair(chosen)
    const r = await lab.act('Working out the bundle', 'part', 'bundle', action, {hair: chosen, grip: held, load, limit}) as Bundle | undefined
    if (r) { done(); if (r.hairs.length || action === 'pull') await show(action === 'pull' ? chosen : r.hairs.some(h => h.id === chosen) ? chosen : r.hairs[0]?.id ?? '', held, look) }
  }
  if (!bundle) return (
    <div className="grid gap-2">
      <Note>The worst case: every pair that touches now is stuck together with one grip. Then pull a hair, or let it grow and scan again to see which grips hold.</Note>
      <Button size="sm" disabled={!pairs} onClick={() => void act('impose', true)} hint="Every pair that touches now gets a grip" why="No hairs touch">Stick all {whole(pairs)} pairs together</Button>
    </div>
  )
  const items = bundle.hairs.map(h => ({value: h.id, label: `${h.id}, ${h.grips} ${h.grips === 1 ? 'grip' : 'grips'}`}))
  const motion = bundle.motion && <div ref={moved} role="status"><Note>The tip of {bundle.motion.hair} moved {um(bundle.motion.tipMm)}. {bundle.motion.others ? `Of the ${whole(bundle.motion.others)} hairs that hung on it, the tip that moved most went ${um(bundle.motion.othersMm)}.` : 'No other hair hung on it.'} Both include what growth had already tensed.{!bundle.hairs.some(h => h.id === bundle.motion!.hair) && ' None of its grips is left.'}</Note></div>
  return (
    <div className="grid gap-2">
      <p className="text-sm" role="status"><b className="tabular font-semibold">{whole(bundle.remaining)} of {whole(bundle.initial)}</b> grips from day {whole(bundle.since)} still hold.{bundle.slipped + bundle.shed + bundle.outside > 0 && ` In the last step ${whole(bundle.slipped)} slipped, ${whole(bundle.shed)} went with a shed hair and ${whole(bundle.outside)} grew out of the root.`}</p>
      {bundle.hairs.length > 0 && <>
        <Select items={items} value={chosen} onValueChange={v => { setHair(String(v)); void show(String(v), '', false) }}>
          <Hint text="The hair that is pulled, and how many grips it has" side="top"><SelectTrigger size="sm" className="w-full" aria-label="Hair to pull"><SelectValue /></SelectTrigger></Hint>
          <SelectContent>{items.slice(0, 300).map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
        </Select>
        <Dial name="Pull" value={load} set={setLoad} max={.2} step={.005} digits={3} hint="How hard the hair is pulled, on a made-up scale from 0 to 0.2" />
        <Dial name="Each grip holds up to" value={limit} set={setLimit} max={.2} step={.005} digits={3} hint={'Above this load a grip slips. At 0 every grip slips that carries any load. ' + shared} />
        <div className="grid grid-cols-2 gap-1.5">
          <Button size="sm" onClick={() => void act('pull', true)} hint="Pulls it, and all hairs that hang on it come along">Pull this hair</Button>
          <Button size="sm" variant="secondary" onClick={() => void act('relax')} hint="Stops pulling. Grips that still hold stay.">Take the load off</Button>
        </div>
        {motion}
        {grips.length > 0 && <div className="flex items-center gap-1.5">
          <Select items={grips.map(g => ({value: g.id, label: g.other}))} value={held} onValueChange={v => { setGrip(String(v)); void show(chosen, String(v), false) }}>
            <Hint text="The other hair of a grip" side="top"><SelectTrigger size="sm" className="min-w-0 flex-1" aria-label="Grip to release"><SelectValue /></SelectTrigger></Hint>
            <SelectContent>{grips.map(g => <SelectItem key={g.id} value={g.id}>{g.other}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="sm" variant="secondary" onClick={() => void act('release')} hint="Takes this one grip away">Release this grip</Button>
        </div>}
        <Button size="sm" variant="secondary" disabled={!bundle.solved} onClick={() => void show(chosen, held, true)} hint="Goes close to this hair and all that hang on it" why="Pull a hair first">Show the bundle</Button>
        <Note className="flex items-center gap-1.5"><Dot side={0} /> this hair <Dot side={1} /> hairs that hang on it</Note>
      </>}
      {!bundle.hairs.length && <>{motion}<Note>No grip is left. That does not prove that the part is free.</Note></>}
      <Button size="sm" variant="secondary" onClick={() => { mark('part', null); void part('dropGrips').then(done) }} hint="No hair holds another one any more">Remove all grips</Button>
    </div>
  )
}
