// Two roots are pressed together and let go. Every contact between single
// hairs is worked out, before, during and after the press.
import {useEffect, useMemo, useState} from 'react'
import {Choice, Dial, Dot, Turner} from '@/components/app/dial'
import {Hint} from '@/components/app/hint'
import {Folds, More} from '@/components/app/panel'
import {Doi, Note, percent, Readings, Stat, Title, um, whole, type Reading} from '@/components/app/stats'
import {SwitchRow} from '@/components/app/switch-row'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Progress} from '@/components/ui/progress'
import {Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue} from '@/components/ui/select'
import {contact, momentOf, useContact, type Options, type Pose, type Result, type Touch} from '@/state/contact'
import {saveJson} from '@/state/files'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {lookAt, mark, turn} from '@/state/marks'
import {inGroups, type Region} from './neighbours'

const usual: Options = {amplitudeMm: .12, friction: .32, steps: 4, compare: true}
const poseNames: Record<Pose, string> = {initial: 'Start', held: 'Pressed', released: 'Let go', control: 'No press'}
const poseHints: Record<Pose, string> = {initial: 'Before the press', held: 'While the roots are held together', released: 'After they were let go', control: 'The same time without a press'}
const pressed = (o: Options) => `${Math.round(o.amplitudeMm * 1000)} µm with friction ${o.friction.toFixed(2)}, ${(o.steps * .4).toFixed(1)} ms for each phase`
const region = (t: Touch) => [t.a.split('/')[0], t.b.split('/')[0]].sort().join(' + ')

export function RootsPage() {
  const settings = useSettings(), pair = useCase(c => c.pair) ?? [], opened = useLab(s => s.trial), {running, text, share, problem, result} = useContact(s => s)
  const [options, setOptions] = useState<Options>(contact.options ?? usual), change = (part: Partial<Options>) => setOptions(o => ({...o, ...part}))
  useEffect(() => { if (opened) setOptions(opened) }, [opened])
  const {config} = result ?? {}, other = !!config && pressed(config) !== pressed(options)
  return <>
    <Title>{pair.join(' and ')}, day {whole(Number(settings.ageDays ?? 0))}</Title>
    {running ? <div className="grid gap-2" role="status">
      <p className="text-sm">{text}…</p>
      <Progress value={100 * share} aria-label="Progress of the contact test" />
      <Button variant="secondary" size="sm" onClick={() => contact.cancel()} hint="Ends the test without a result">Cancel</Button>
      <Note>You can turn the head while it runs, or close this card. Changing the case stops the test.</Note>
    </div> : <>
      <Dial name="Press from each side" value={Math.round(options.amplitudeMm * 1000)} set={v => change({amplitudeMm: v / 1000})} max={240} step={5} unit="µm" digits={0} hint="How far each root is pushed towards the other. A hair is about 70 µm thick." />
      {!result && <Note className="mb-2">The middle of every loose hair is drawn toward the other loc, held and let go. LocLab then counts the hairs that touch.</Note>}
      <Button className="w-full" variant={result ? 'secondary' : 'default'} onClick={() => { mark('touch', null); void contact.run(options) }} hint="Presses, lets go and counts hairs that touch">{result ? 'Press again' : 'Press the two roots'}</Button>
      {problem && <Note alert className="mt-2">{problem}</Note>}
      {other && <Note className="mt-2">The results below come from a press of {pressed(config)}.</Note>}
      {!settings.patch && !result && <Note className="mt-2">Every loc on the head takes part, so this can take several minutes. <Hint text="Hides the others, so it is much faster" side="top"><button type="button" className="font-medium text-primary underline underline-offset-2" onClick={() => void lab.call('isolate', true)}>Show only these two locs</button></Hint> to make it quick.</Note>}
    </>}
    {result && <Outcome result={result} />}
    <Folds>
      {result && <More title="Hairs that touch" about="Go through every pair and look at it"><Pairs result={result} /></More>}
      {result && <More title="All measurements" about="Every number of this moment"><Measured result={result} /></More>}
      {!running && <More title="How hard and how long" about="Friction, time, and a run without the press">
        <Dial name="Friction" value={options.friction} set={v => change({friction: v})} max={1} step={.01} help="How much hairs grip each other. 0 is perfectly slippery." />
        <p className="mt-2 mb-1 text-sm font-medium">Time to press, and time to let go</p>
        <Choice label="Time of each phase" value={String(options.steps)} set={v => change({steps: Number(v)})} options={['4', '8', '16'].map(value => ({value, name: `${(Number(value) * .4).toFixed(1)} ms`, hint: `${value} steps of 0.4 thousandths of a second`}))} />
        <div className="mt-2"><SwitchRow name="Run it again without the press" help="Shows what the press itself did" on={options.compare} set={v => change({compare: v})} /></div>
      </More>}
      <More title="What this test assumes" about="What is simplified or left out">
        <div className="grid gap-2">
          <Note>The press is a distance, not a force. Roots stay in the skin and the locs themselves stay still. A step is 0.4 ms, so this is a short push on one day of growth.</Note>
          <Note>Two hairs touch when at most 1 µm is left between them at the moment that is measured. An overlap is how far two hairs still sit inside each other. Either hair can slide.</Note>
          {!!settings.patch && <Note>The piece of scalp carries hairs up to its edge. Hairs that reach past the edge have no scalp under them.</Note>}
          {!!settings.cross && <Note>The test strand X01 is left out.</Note>}
          <Note>Nothing here counts as solved, and no result shows what is safe on a person.</Note>
        </div>
      </More>
    </Folds>
    {result && <div className="mt-3 grid grid-cols-2 gap-1.5">
      <Button variant="secondary" size="sm" onClick={() => saveJson(`LocLab-Contact-${result.input.settings.seed}-day${result.input.settings.ageDays}`, result)} hint="A file with every touch and all measurements">Save this test</Button>
      <Button variant="secondary" size="sm" onClick={() => contact.close()} hint="Takes the result and the marks away">Close the test</Button>
    </div>}
  </>
}

function Outcome({result}: {result: Result}) {
  const pose = useContact(s => s.pose), poses = useContact(s => s.poses), {metrics} = momentOf(result, pose), alone = result.control?.released.metrics
  return (
    <div className="mt-3 grid gap-2">
      <Choice label="Moment to show" value={pose} set={p => contact.show(p)} options={poses.map(value => ({value, name: poseNames[value], hint: poseHints[value]}))} />
      <div className="grid grid-cols-2 gap-1.5">
        <Stat label="Pairs of hairs that touch" value={whole(metrics.betweenHairPairs)} note="between different locs" hint="Hairs less than 1 µm apart count as touching. “Hairs that touch over time” counts only hairs that meet." />
        <Stat label="Deepest overlap of these" value={(metrics.maxBetweenMm * 1000).toFixed(1)} unit="µm" note={`${whole(metrics.betweenOverlaps)} ${metrics.betweenOverlaps === 1 ? 'place overlaps' : 'places overlap'}`} />
      </div>
      {(pose === 'held' || pose === 'released') && <Torn share={result.loaded.held.metrics.maxHairStrain} />}
      {alone && (pose === 'released' || pose === 'control') && <p className="text-sm">After letting go, {whole(result.loaded.released.metrics.betweenHairPairs)} pairs touch. Without the press it is {whole(alone.betweenHairPairs)}.</p>}
      <Note>{metrics.overlaps ? 'Some hairs still overlap. ' : ''}{result.scope.unmappedVertices ? `${whole(result.scope.unmappedVertices)} points have no scalp under them. ` : ''}No crossing counts as solved.</Note>
    </div>
  )
}

// Hairs can't snap in this test. Evans 2026 stretched 120 very curly hairs of one source until they snapped: 40 of
// 100 did at 45 to 50 % more length, none held more than 60 %, and about 9 of 100 snapped before 20 %.
const Torn = ({share}: {share: number}) => share < .1 ? null
  : <Note>While the roots were pressed, the most stretched hair was {percent(share)} longer than at rest. Hairs can’t snap in this test. {share >= .45 ? 'Most real ones would have snapped' : share >= .2 ? 'Some real ones would have snapped' : 'A few real ones snap that early'}: in a study of 120 very curly hairs most snapped at 45 to 50 %, and about one in eleven before 20 %. <Doi id="10.1111/ics.70142" /></Note>

function Measured({result}: {result: Result}) {
  const pose = useContact(s => s.pose), {metrics: m} = momentOf(result, pose), {scope: s, config: c} = result
  const rows: Reading[] = [
    ['Pairs of hairs between locs', whole(m.betweenHairPairs)], ['Overlaps between locs', whole(m.betweenOverlaps), m.betweenOverlaps ? 'at most ' + um(m.maxBetweenMm) : ''],
    ['All overlaps, also inside a loc', whole(m.overlaps), m.overlaps ? 'at most ' + um(m.maxOverlapMm) : ''], ['Deeper than 10 µm', whole(m.over10um)],
    ['Overlaps of hairs from one pore', whole(m.porePairOverlaps)], ['Deepest point inside the skin', um(m.maxSkinIntrusionMm)], ['Roots moved by', um(m.maxPoreDriftMm)],
    ['Most stretched hair', percent(m.maxHairStrain)], ['Most stretched piece', percent(m.maxEdgeStrain)],
  ]
  if (pose === 'released' || pose === 'control') {
    const shared = (pose === 'control' ? result.control! : result.loaded).sharedAfterRelease
    rows.push(['Touching both pressed and let go', `${whole(shared.hairPairs)} pairs`, `${whole(shared.edgePairs)} places`])
    if (result.differences && pose === 'released') rows.push(['Most that the press moved a point', um(Math.max(...result.differences.map(d => d.maxMm)))])
  }
  return <>
    <Readings label={'Measurements, ' + poseNames[pose]} rows={rows} />
    <Note className="mt-2">{whole(s.hairs)} hairs, pressed {Math.round(c.amplitudeMm * 1000)} µm from each side, friction {c.friction}, {result.releaseTimeMs.toFixed(1)} ms for each phase. Inside a loc the model lays hairs so close that many overlap before anything is pressed.</Note>
  </>
}

const listed = 1800
function Pairs({result}: {result: Result}) {
  const pose = useContact(s => s.pose), moment = momentOf(result, pose), wanted = result.input.pair.slice().sort().join(' + ')
  const [where, setWhere] = useState(wanted), [query, setQuery] = useState(''), [held, setHeld] = useState<{a: string; b: string} | null>(null)
  const regions = useMemo(() => {
    const list = moment.matrix.map(t => ({id: t.sections.split(' + ').sort().join(' + '), n: t.hairPairs}))
    list.sort((a, b) => a.id === wanted ? -1 : b.id === wanted ? 1 : a.id.localeCompare(b.id))
    if (!list.some(r => r.id === where)) list.push({id: where, n: 0})
    return list
  }, [moment, where])
  const search = query.trim().toUpperCase(), example = (moment.pairs.find(t => region(t) === wanted) ?? moment.pairs[0])?.a ?? result.input.pair[0] + '/H0224'
  const list = useMemo(() => moment.pairs.filter(t => search ? t.a.includes(search) || t.b.includes(search) : region(t) === where).sort((a, b) => a.gapMm - b.gapMm), [moment, where, search])
  const many = !!search && list.length > listed, found = held ? list.findIndex(t => t.a === held.a && t.b === held.b) : 0, index = Math.max(0, found), now = many ? undefined : held && found < 0 ? null : list[index]
  const show = async (pick: {a: string; b: string}, look: boolean) => {
    const mine = turn('touch'), touch = moment.pairs.find(t => t.a === pick.a && t.b === pick.b), lines = await contact.pathsOf([pick.a, pick.b])
    if (!mine()) return
    const spot = (side: 0 | 1) => { const i = side ? touch!.edgeB : touch!.edgeA, f = side ? touch!.beta : touch!.alpha, [a, b] = [lines[side][i], lines[side][i + 1]]; return {side, at: a.map((v, k) => v + f * (b[k] - v))} }
    const drawing = {lines: lines.map((points, side) => ({side, points})), marks: touch ? [spot(0), spot(1)] : [], owner: pick.a.split('/')[0]}
    mark('touch', drawing)
    if (look) lookAt(drawing)
  }
  const take = (touch: Touch | undefined, look = true) => { if (!touch) return; const pick = {a: touch.a, b: touch.b}; setHeld(pick); void show(pick, look) }
  // The same two hairs stay marked while the moment changes.
  useEffect(() => { if (held) void show(held, false) }, [pose])
  useEffect(() => () => mark('touch', null), [])
  const turnover = useMemo(() => {
    if (!result.control || search) return null
    const names = (pairs: Touch[]) => new Set(pairs.filter(t => region(t) === where).map(t => t.a + '|' + t.b)), a = names(result.loaded.released.pairs), b = names(result.control.released.pairs)
    const both = [...a].filter(name => b.has(name)).length
    return {both, pressed: a.size - both, alone: b.size - both}
  }, [result, where, search])
  const named = (r: Region) => ({value: r.id, label: `${r.id.replace(' + ', ' and ')}, ${whole(r.n)} ${r.n === 1 ? 'pair' : 'pairs'}`}), items = regions.map(named)
  return (
    <div className="grid gap-2">
      {regions.length > 1 && <Select items={items} value={where} onValueChange={v => { setWhere(String(v)); setHeld(null); mark('touch', null) }} disabled={!!search}>
        <Hint text="Neighbours whose hairs touch, and how many" side="top"><SelectTrigger size="sm" className="w-full" aria-label="Between which locs"><SelectValue /></SelectTrigger></Hint>
        <SelectContent>{inGroups(regions, result.input.pair).map(g => <SelectGroup key={g.title}><SelectLabel>{g.title}</SelectLabel>{g.of.map(named).map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectGroup>)}</SelectContent>
      </Select>}
      {turnover && <Note>After letting go, {whole(turnover.both)} pairs touch with and without the press, {whole(turnover.pressed)} only with it and {whole(turnover.alone)} only without it.</Note>}
      <Hint text="Hairs are named after their loc and number" side="top"><Input type="search" value={query} onChange={e => { setQuery(e.target.value); setHeld(null) }} placeholder={`Find a hair, such as ${example}`} maxLength={20} autoComplete="off" aria-label="Find a hair by its name" aria-invalid={!!search && !list.length} className="h-9" /></Hint>
      {search && <Note><span role="status">{many ? `${whole(list.length)} matches. Type more of the name.` : list.length ? `${whole(list.length)} ${list.length === 1 ? 'match' : 'matches'}` : 'No hair with this name touches another one at this moment.'}</span></Note>}
      {!many && list.length > 0 && <>
        <Turner name="Pair" index={index} count={list.length} go={i => take(list[i])} />
        {now && <p className="text-sm"><Dot side={0} /> {now.a} and <Dot side={1} /> {now.b} {now.gapMm < 0 ? `overlap by ${um(-now.gapMm)}` : `are ${um(now.gapMm)} apart`}.</p>}
        {now === null && held && <p className="text-sm"><Dot side={0} /> {held.a} and <Dot side={1} /> {held.b} don’t touch at this moment.</p>}
        <div className="grid grid-cols-2 gap-1.5">
          <Button size="sm" onClick={() => held ? void show(held, true) : take(list[0])} hint="Goes close to the place where they touch">Show both hairs</Button>
          <Button size="sm" variant="secondary" disabled={!held} onClick={() => { setHeld(null); mark('touch', null) }} hint="Takes the marks away" why="No hairs are shown">Hide them</Button>
        </div>
        <Note>Sorted by overlap, the deepest first. The dots mark where the two hairs touch.</Note>
      </>}
      {!search && !list.length && <Note>No hairs touch here at this moment.</Note>}
    </div>
  )
}
