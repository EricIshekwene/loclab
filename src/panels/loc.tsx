// Everything about the loc that was clicked.
import {Fragment, useEffect, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight} from 'lucide-react'
import {tell} from '@/state/tell'
import {fields} from '#lab/design.js'
import {evenly} from '#lab/grid.js'
import {Hint} from '@/components/app/hint'
import {useWhole} from '@/components/app/layers'
import {Card, closePanel, Folds, More} from '@/components/app/panel'
import {Line, Said} from '@/components/app/setting-row'
import {force, mm, Note, Readings, Stat, whole} from '@/components/app/stats'
import {useSpotlight} from '@/components/app/spotlight'
import {useScreen} from '@/components/app/use-screen'
import {Button} from '@/components/ui/button'
import {NumberField} from '@/components/ui/number-field'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {Slider} from '@/components/ui/slider'
import {partsOf} from '@/state/events'
import {saveJson} from '@/state/files'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {hairName} from '@/state/names'
import {viewOf} from '@/state/views'
import {countsOf, sinceRetwist} from './grown'
import {useSquare} from './square'
import {Ties} from './ties'

const own: [key: string, name: string, unit: string, digits: number, about: string][] = [
  ['length', 'Length at the start', 'mm', 1, 'How long this loc is on day 0'], ['diameter', 'Thickness', 'mm', 2, 'How thick this loc is'],
  ['growth', 'Loose hair at the start', 'mm', 1, 'How much loose hair stands between the skin and this loc on day 0'], ['rate', 'Growth rate', 'mm/day', 3, 'How fast the hairs of this loc grow'],
  ['u', 'Root, sideways', '%', 1, 'Where the root stands in its section. 0 is the middle, and a larger number moves it to the right when you look at the face'],
  ['v', 'Root, front to back', '%', 1, 'Where the root stands in its section. 0 is the middle, and a larger number moves it towards the back of the head'],
  ['share', 'Hair of this loc', 'times', 2, 'How much hair this loc gets. 1 is as much as the others, 1.2 is a fifth more, and its section grows with it'],
]

export const LocPanel = ({className}: {className?: string}) => useSquare() ? <HairDetails className={className} /> : <LocDetails className={className} />

// A hair that is out of the square.
function HairDetails({className}: {className?: string}) {
  const hair = useCase(c => c.released.find(r => r.id === c.hair))
  if (!hair) return null
  return <Card title={`Hair ${hair.serial + 1}`} onClose={closePanel} className={className}><OneHair /></Card>
}

function LocDetails({className}: {className?: string}) {
  const id = useCase(c => c.selected) ?? '', growth = useCase(c => c.growth.find(g => g.id === c.selected)), grown = useCase(c => c.grown.find(g => g.id === c.selected)), settings = useSettings(), day = Number(settings.ageDays ?? 0)
  const pair = useCase(c => c.pair) ?? [], neighbours = useCase(c => c.neighbours) ?? [], other = pair.find(p => p !== id) ?? '', two = useLab(s => s.workspace === 'pair')
  const single = viewOf(useLab(s => s.workspace)).tools.includes('hair'), head = useWhole(), under = useLab(s => s.under), small = useScreen() !== 'wide'
  const values = useCase(c => c.edits[c.selected]), now = useCase(c => c.traits), crop = !!settings.patch, sections = useCase(c => c.sections) ?? [], halves = partsOf(id, sections)
  if (!id || !(growth || grown)) return null
  return (
    <Card title={'Loc ' + id} onClose={closePanel} className={className}>
      {grown && <div className="grid grid-cols-2 gap-1.5">
        <Stat label="Length" value={grown.length.toFixed(0)} unit="mm" note={`${grown.width.toFixed(1)} mm wide`} hint="From the skin to its end, as the loc hangs" />
        <Stat label="New growth, straight" value={grown.since.toFixed(1)} unit="mm" note={sinceRetwist(grown)} hint="Hair that grew since the last retwist, measured as if it were pulled straight. In the loc it lies in coils, so the loc gets longer by less." />
        <Stat label="Hairs in the scalp" value={whole(grown.standing)} note={`${whole(grown.growing)} growing`} hint="Hairs of this loc that stand in the skin" />
        <Stat label="Fell out, still inside" value={whole(grown.held)} note={`${whole(grown.lost)} lost`} hint="Hairs that left the skin and are held by the others. Lost ones fell to the ground." />
        {grown.added > 0 && <Stat className="col-span-2" label="Worked in by hand" value={whole(grown.added)} unit="hairs" note="Added, or an end that was put back. These hairs don’t grow." hint="Hairs of this loc that never stood in its own piece of skin" />}
      </div>}
      {growth && <div className="grid grid-cols-2 gap-1.5">
        <Stat label="Length" value={growth.length.toFixed(0)} unit="mm" note={day > 0 ? `${growth.startLength.toFixed(0)} at start` : undefined} hint="From the skin to its end" />
        <Stat label="Loose hair" value={growth.loose.toFixed(1)} unit="mm" note={day > 0 ? `${growth.startLoose.toFixed(1)} at start` : undefined} hint="Between the skin and the firm part of the loc" />
        <Stat label="Thickness" value={now ? now.diameter.toFixed(1) : '–'} unit="mm" hint="Across the firm part of the loc" />
        <Stat label="Root hairs" value={whole(Number(growth.hairs))} note={`${whole(Number(growth.growing))} growing`} hint="Hairs that hold this loc in the skin" />
      </div>}
      {halves.length > 0 && <Note className="mt-2">This loc was split. {halves.length === 1 ? 'The other half is ' : 'The other parts are '}{halves.map((name, i) => <Fragment key={name}>{i > 0 && ', '}{name === other || !neighbours.includes(name) ? name
        : <Hint text={two ? `Shows ${id} and ${name} beside each other` : `Makes ${name} the neighbour`} side="top"><button type="button" onClick={() => void lab.act('Opening ' + name, 'choose', id, name)} className="rounded-sm text-primary underline underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{name}</button></Hint>}</Fragment>)}.</Note>}

      <div className="mt-3 flex items-center gap-2">
        <span className="flex-1 text-sm">Neighbour</span>
        <Select items={neighbours.map(n => ({value: n, label: n}))} value={other} onValueChange={n => void lab.act('Opening ' + n, 'choose', id, n)}>
          <Hint text="The loc that stands beside it in Two locs" side="top"><SelectTrigger size="sm" className="w-28" aria-label="Neighbour"><SelectValue /></SelectTrigger></Hint>
          <SelectContent align="end">{neighbours.map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Button variant="secondary" size="sm" onClick={() => { lab.viewer.focus(id, true); lab.away() }} hint="Goes close to the scalp where this loc grows">Zoom to its root</Button>
        <Button variant="secondary" size="sm" onClick={() => { lab.viewer.focus(id); lab.away() }} hint="Goes back until the loc is in the picture from root to tip">Show the whole loc</Button>
      </div>
      {head && <Button variant="secondary" size="sm" className="mt-1.5 w-full" aria-pressed={under === id} onClick={() => { lab.lookUnder(under === id ? null : id); if (small && under !== id) lab.show(null) }} hint="Cuts the skin open beside its root and names every layer">{under === id ? 'Close the skin again' : 'Look under the skin'}</Button>}
      {!two && <Button variant="secondary" size="sm" className="mt-1.5 w-full" onClick={() => void lab.open('pair')} hint="Shows only these two, on their piece of scalp. Single hairs can be pulled there.">Open {id} and {other} in Two locs</Button>}
      {!two && <Button variant="secondary" size="sm" className="mt-1.5 w-full" onClick={() => void lab.call('isolate', !crop)} hint={crop ? 'The whole head comes back' : 'Only the two stay. They are worked out much faster.'}>{crop ? 'Show all locs again' : `Hide all locs but ${id} and ${other}`}</Button>}

      {grown && <Ties id={id} />}
      <Folds holds={parts}>
        {grown && <More title="All its numbers" about="Everything that was counted in this loc, hair by hair"><Readings label={'Numbers of loc ' + id} rows={countsOf(grown)} /></More>}
        <More title="Values of this loc only" about="Make this one loc longer, thicker or faster than the others">
          <Own id={id} values={values} now={now} only={[...grown ? places : own.slice(0, 6).map(([key]) => key), ...Number(settings.pattern) === evenly ? ['share'] : []]} />
        </More>
        {single && !grown && <More title="One single hair" about="Pick a hair by its number, take it out, pluck it or cut it"><OneHair /></More>}
      </Folds>
    </Card>
  )
}

// The label of a single hair leads to this part.
const parts = {'One single hair': ['one hair']}
const none: Record<string, number> = {}
// A loc that grows hair by hair can only be given another place. All else follows from its hairs.
const places = ['u', 'v']
function Own({id, values = none, now, only}: {id: string; values?: Record<string, number>; now?: Record<string, number>; only: string[]}) {
  const [typed, setTyped] = useState<Record<string, number | null>>({}), [said, say] = useState<[key: string, why: string]>(['', ''])
  useEffect(() => setTyped({}), [id, values])
  const next = {...values, ...typed}, changed = Object.keys(typed).some(k => typed[k] !== (values[k] ?? null))
  const apply = () => void lab.act('Changing loc ' + id, 'adjust', id, Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null && v !== undefined)))
  return (
    <form className="grid gap-1" onSubmit={e => { e.preventDefault(); apply() }}>
      {own.filter(([key]) => only.includes(key)).map(([key, name, unit, digits, about]) => {
        const [low, high] = (fields as Record<string, number[]>)[key]
        const take = (v: number | null) => setTyped(t => ({...t, [key]: v}))
        return <div key={key}>
          <Line name={<span className="text-sm leading-[1.2]">{name}</span>} unit={unit}
            field={<NumberField value={next[key] ?? null} optional min={low} max={high} step={10 ** -digits} digits={4} unit={unit} typing={take} set={take} say={why => say([key, why])}
              className="h-8 px-2 text-right pointer-coarse:h-10" aria-label={`${name}, ${unit}`} placeholder={now?.[key]?.toFixed(digits)} hint={about + '. Empty keeps what the settings and chance gave it.'} />} />
          {said[0] === key && <Said text={said[1]} />}
        </div>
      })}
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Button type="submit" size="sm" disabled={!changed} hint="Makes this loc again with the values above" why="Type a value first">Apply to {id}</Button>
        <Button type="button" size="sm" variant="secondary" disabled={!Object.keys(values).length} onClick={() => void lab.act('Changing loc ' + id, 'adjust', id, {})} hint="Takes its own values away again" why="This loc has no values of its own">As generated</Button>
      </div>
      <Note className="mt-1">An empty field uses the generated value. Own values lock the number of locs and the parting.</Note>
    </form>
  )
}

const models: [string, string][] = [['illustrative', 'A flexible hair'], ['switchHair', 'A hair switch']]
export function OneHair() {
  // On a square of scalp the hairs belong to the square, not to a loc.
  const square = useSquare(), selected = useCase(c => c.plot ? c.plot.id : c.selected) ?? '', hair = useCase(c => c.hair) ?? '', released = useCase(c => c.released) ?? [], grip = useCase(c => c.gripPercent) ?? 100, material = useCase(c => c.material) ?? 'illustrative'
  const day = useCase(c => c.settings.ageDays), physics = useLab(s => s.physics), build = useCase(c => c.settings)
  // The numbers here are those of the hairs that come from the scalp.
  const current = released.find(r => r.id === hair && r.owner === selected && r.kind === 'root'), [number, setNumber] = useState(1), [read, setRead] = useState<Record<string, any> | null>(null)
  const mine = released.filter(r => r.owner === selected && r.kind === 'root'), [said, say] = useState('')
  const wound = released.find(r => r.id === hair && r.owner === selected && r.kind !== 'root'), {row} = useSpotlight('one hair')
  // The card goes along with the hand. But when the hair in the hand is gone or back in its place, it stays at its number.
  const before = useRef(current?.id)
  useEffect(() => {
    const left = before.current && !released.some(r => r.id === before.current)
    before.current = current?.id
    if (current && !left) setNumber(current.serial + 1)
  }, [current?.id])
  // What "Show it" has marked goes along with the number.
  const marks = useRef(false), unmark = () => { marks.current = false; lab.markHair(null) }
  useEffect(() => { if (marks.current) lab.markHair(number - 1) }, [number])
  useEffect(() => { let live = true; void lab.call('hairReadings', number - 1).then(r => { if (live) setRead(r ?? null) }); return () => { live = false } }, [number, selected, hair, day, grip, material, released, build])
  const total: number | undefined = read?.total
  // Somebody may be faster than the count of the hairs.
  const step = async (by: number) => { const all = total ?? (await lab.call('hairReadings', 0))?.total; if (all) setNumber(n => (n - 1 + by + all) % all + 1) }
  const show = () => { marks.current = true; void lab.showHair(number - 1) }, free = read?.free, fate = read?.fate as {state: string; stubMm: number | null} | null | undefined, lost = fate?.state === 'out', empty = (lost || read?.phase === 'empty') && !free
  return (
    <div ref={row} className="grid gap-2">
      {wound && <Surface id={wound.id} name={hairName(wound)} />}
      <div className="flex items-center gap-1.5">
        <span className="flex-1 text-sm">Hair</span>
        <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => void step(-1)} aria-label="Previous hair" hint="The hair before this one"><ArrowLeft /></Button>
        <NumberField hint="Every hair has a number. Type one to see what is known about it." value={number} min={1} max={total} grid={1} set={typed => setNumber(typed!)} say={say} className="h-8 w-18 text-right pointer-coarse:h-10" aria-label={`Hair number${total ? `, 1 to ${total}` : ''}`} />
        <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => void step(1)} aria-label="Next hair" hint="The next hair"><ArrowRight /></Button>
        <span className="tabular text-xs text-muted-foreground">{total && `of ${whole(total)}`}</span>
      </div>
      <Said text={said} />
      <div className="grid grid-cols-2 gap-1.5">
        <Button variant="secondary" size="sm" onClick={show} hint="Marks this hair in the picture and goes there">Show it</Button>
        <Button variant="secondary" size="sm" onClick={() => { lab.setTool('hair'); if (!square) { lab.viewer.focus(selected, true); lab.away() } }} hint="Then press on any hair in the picture and drag it">Pick by hand</Button>
        {free ? <>
          <Button size="sm" onClick={() => { void lab.call('selectHair', read!.id); lab.setTool('hair') }} hint="Puts it into your hand. Then drag it in the picture.">Pull it</Button>
          <Button variant="secondary" size="sm" onClick={() => { void lab.call('putHairBack', read!.id); lab.setTool('look') }} hint="Back to its place among the others">Put it back</Button>
        </> : <Button size="sm" className="col-span-2" disabled={empty} onClick={() => { marks.current = false; void lab.takeHair(number - 1) }} hint="Frees it from the other hairs, so that you can drag it. Its root stays in the scalp." why="No hair stands in this hole today">Take it out and pull it</Button>}
      </div>
      {!empty && <Lose serial={number - 1} done={unmark} />}
      {empty && <Note>{lost ? 'This hair came out by its root. The next one grows from its hole when time goes on.' : 'No hair stands in this hole today. Its next one comes when time goes on.'}</Note>}
      {free && <>
        {current?.serial === number - 1 && <div className="grid gap-1">
          <div className="flex items-baseline text-sm"><span className="flex-1">Hold it at</span><span className="tabular font-medium">{grip}%</span><span className="ml-1 text-xs text-muted-foreground">of its length{read?.gripMm ? `, ${read.gripMm.toFixed(1)} mm` : ''}</span></div>
          <Slider value={grip} min={1} max={100} step={1} aria-label="Place of the grip" onValueChange={v => lab.holdAt(v as number)} />
          <Note>The dot on the hair marks this place. Drag it there.</Note>
        </div>}
        <Material material={material} />
        <Button variant="secondary" size="sm" onClick={() => void lab.physics(!physics, physics ? undefined : 'hair')} hint={physics ? 'The hair hangs still again' : 'Then you can drag this hair, and it swings home when you let go'} keys="Space">{physics ? 'Switch real physics off' : 'Switch real physics on'}</Button>
        <Button variant="secondary" size="sm" onClick={() => void lab.call('hairRecord').then(r => { if (r) saveJson(`LocLab-${read!.id.replace('/', '-')}`, r) })} hint="A file with its shape and its numbers">Save this hair</Button>
      </>}
      {read && <Readings label={'Hair ' + read.id} rows={[
        ['Name', read.id],
        ['Grows', read.paused || empty ? 'not now' : `${Number(read.rate).toFixed(3)} mm/day`, lost ? 'came out' : read.phase ? phases[read.phase] : undefined],
        ...(fate && !lost && fate.stubMm !== null ? [['Left on the head', mm(fate.stubMm, 1), fate.state === 'cut' ? 'cut' : 'snapped'] as [string, string, string]] : []),
        ['New since the start', mm(read.produced, 2)],
        ...(read.shed ? [['Shed', mm(read.shed, 2), `${read.generation} times`] as [string, string, string]] : []),
        ...(free ? [['Length', mm(read.length, 1)] as [string, string], ['Thickness', `${(read.diameterMm * 1000).toFixed(0)} µm`] as [string, string]] : []),
      ]} />}
      {mine.length > 1 && <Note>{mine.length} hairs {square ? 'are' : 'of this loc are'} out: {mine.map(r => r.serial + 1).join(', ')}.</Note>}
    </div>
  )
}

// A piece of hair from the surface of a loc. The numbers below are those of the holes in the scalp, and it has none of them.
function Surface({id, name}: {id: string; name: string}) {
  const [read, setRead] = useState<{length: number; diameterMm: number} | null>(null)
  useEffect(() => { let live = true; void lab.call('hairReadings', id).then(r => { if (live) setRead(r ?? null) }); return () => { live = false } }, [id])
  return (
    <div className="grid gap-2 rounded-2xl bg-muted p-3">
      <p className="text-sm font-medium">{name} is out</p>
      {read && <Readings label={name} rows={[['Free length', mm(read.length, 1)], ['Thickness', `${(read.diameterMm * 1000).toFixed(0)} µm`]]} />}
      <Note>It lay on the surface of this loc. Which hole it grows from isn’t known, so the numbers below are about other hairs.</Note>
      <Button variant="outline" size="sm" onClick={() => void lab.call('putHairBack', id)} hint="Back to its place in the loc">Put it back into the loc</Button>
    </div>
  )
}

// Two ways to lose a hair without a hand on it: pulled along its own direction until something gives, or cut.
function Lose({serial, done}: {serial: number; done(): void}) {
  const [stays, setStays] = useState(5), [said, say] = useState('')
  const cut = () => void lab.call('cutHair', {serial, arcMm: stays}).then((r: {forceN: number; arcMm: number} | undefined) => { if (!r) return; done(); tell(`Hair ${serial + 1} is cut. ${r.arcMm.toFixed(1)} mm of it stay on the head. The blade pressed with ${force(r.forceN)}.`) })
  return <>
    <div className="flex items-center gap-1.5">
      <Button variant="secondary" size="sm" className="flex-1" onClick={() => { done(); void lab.call('pluck', serial) }} hint="Pulls it straight out, until its root lets go or the hair snaps">Pluck it</Button>
      <Button variant="secondary" size="sm" className="flex-1" onClick={cut} hint="Cuts it with scissors, so that the length beside this button stays">Cut it to</Button>
      <NumberField value={stays} min={.1} max={1000} step={.5} digits={1} unit="mm" set={typed => setStays(typed!)} say={say} className="h-8 w-16 text-right pointer-coarse:h-10" aria-label="Length that stays on the head, mm" hint="How much of the hair stays on the head, counted from the skin" />
      <span className="text-xs text-muted-foreground">mm</span>
    </div>
    <Said text={said} />
  </>
}
const phases: Record<string, string> = {anagen: 'growing phase', catagen: 'ending phase', telogen: 'resting phase', ready: 'ready to fall', empty: 'empty', paused: 'paused'}

function Material({material}: {material: string}) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-sm">Bends like</span>
      <Select items={models.map(([value, label]) => ({value, label}))} value={material} onValueChange={v => void lab.call('setHairMaterial', v)}>
        <Hint text="How stiff the hair is. “A hair switch” is about nine times as stiff, as measured on bought strands of hair." side="top"><SelectTrigger size="sm" className="w-40" aria-label="Bending model"><SelectValue /></SelectTrigger></Hint>
        <SelectContent align="end">{models.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  )
}
