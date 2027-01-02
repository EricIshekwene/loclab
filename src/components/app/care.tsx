// What is done to the hair on a certain day: a wash, a cut, a retwist. The list
// and the form for a new one stand in the Growth card, and every day has its
// mark on the time track, where it can be changed as well.
import {useEffect, useRef, useState, type ReactNode} from 'react'
import {ChevronDown, Plus, Repeat, Trash2, X} from 'lucide-react'
import {cn} from 'cn'
import {regionAt} from '#lab/hair/areas.js'
import {regions} from '#lab/hair/events.js'
import {ToRealHairs, useGrown} from '@/panels/grown'
import {useSquare} from '@/panels/square'
import {Button} from '@/components/ui/button'
import {NumberField} from '@/components/ui/number-field'
import {Popover, PopoverContent, PopoverTitle, PopoverTrigger} from '@/components/ui/popover'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {againOn, common, eventsOf, idle, inPlace, kindsOf, openKinds, placed, usually, whereFor, type CareEvent, type EventKind, type Fact, type Where} from '@/state/events'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {about} from '@/state/time'
import {again, briefly, counts, habitOf} from '@/state/reading'
import {split} from '@/state/short'
import {BothDays, folds} from './both-days'
import {Hint} from './hint'
import {More, OneOf} from './panel'
import {reveal} from './reveal'
import {Said, SettingRow, useSaid, ValueLine} from './setting-row'
import {Note, Title, whole} from './stats'
import {SwitchRow} from './switch-row'
import {Told} from './told'
import {screenNow} from './use-screen'

export const useEvents = () => { const settings = useSettings(), square = useSquare(), list = useCase(c => c.events) as CareEvent[] | undefined; return eventsOf(settings, list, square) }
function useKind(kind: string) { const settings = useSettings(), square = useSquare(); return kindsOf(settings, square).find(k => k.kind === kind) }
const onDay = (day: number) => `Day ${whole(day)}`

const repeated = (event: CareEvent) => Number(event.every ?? 0) > 0

// Its values in a few words, for the line in the list. First how it comes again.
function inShort(kind: EventKind, event: CareEvent) {
  const times = Number(event.times ?? 0), more = repeated(event) ? [again(kind.again[0], Number(event.every)), ...times > 0 ? [`${whole(times)} ${times === 1 ? 'time' : 'times'}`] : []] : []
  return [...more, ...briefly(kind.options, event)].join(' · ')
}

// What is known about hair before and after it. What nobody has measured says so.
const levels: Record<Fact['evidence'], string> = {
  measured: 'Measured', established: 'Established knowledge', derived: 'Worked out, not measured', professional: 'From practice, not measured', assumption: 'Nobody has measured this', design: '', input: '',
}
function Known({fact: {text, evidence, who = '', source = '', url}}: {fact: Fact}) {
  const unknown = evidence === 'assumption', from = who && who[0].toUpperCase() + who.slice(1)
  return <>
    <p>{levels[evidence] && <b className="font-semibold text-foreground">{levels[evidence]}. </b>}{text}</p>
    {!unknown && <p>{from && from + '. '}{url ? <a href={url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">{source}</a> : !/^(own |diary$)/.test(source) && source}</p>}
  </>
}

const Badge = ({kind: {icon: Icon}}: {kind: EventKind}) => <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary"><Icon className="size-4.5" aria-hidden /></span>
const Heading = ({kind, children}: {kind: EventKind; children: ReactNode}) => (
  <div className="flex items-start gap-3"><Badge kind={kind} /><div className="grid flex-1 gap-0.5">{children}<div className={folds}><Told text={kind.help} about={kind.name.toLowerCase()} className="text-muted-foreground">{kind.fact && <Known fact={kind.fact} />}</Told></div></div></div>
)

// ---- Where ----------------------------------------------------------------------

const keyOf = (where: Where | undefined) => !where ? 'head' : where.region ? 'region:' + where.region : 'locs:' + where.locs!.join()
const whereOf = (key: string): Where | undefined => key === 'head' ? undefined : key.startsWith('region:') ? {region: key.slice(7)} : {locs: key.slice(5).split(',')}

// Locs that become one: the chosen loc, and which of its neighbours go with it. On the two locs it is always these two.
function Together({where, set}: {where: Where | undefined; set(where: Where | undefined): void}) {
  const two = useLab(s => s.workspace === 'pair'), selected = useCase(c => c.selected) ?? '', beside = useCase(c => c.neighbours) ?? []
  const [first = '', ...others] = where?.locs ?? [], offered = [...new Set([...others, ...(!two && first === selected ? beside : [])])].sort()
  if (!first) return <Note>Click one of the locs first. Then the locs beside it can be chosen here.</Note>
  return (
    <div className="grid gap-1.5 pt-1 pb-1.5">
      <p className="text-sm font-medium">Loc {first} with</p>
      <ToggleGroup multiple spacing={1.5} value={others} onValueChange={next => { if (next.length) set({locs: [first, ...next as string[]]}) }} className="w-full flex-wrap" aria-label={`Loc ${first} with`}>
        {offered.map(id => <ToggleGroupItem key={id} value={id} hint={others.includes(id) ? `Takes ${id} out again` : `${id} becomes one with ${first}`} className="tabular h-8 rounded-full bg-muted px-3 text-xs text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground pointer-coarse:h-10">{id}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  )
}

function Place({kind, where, set}: {kind: EventKind; where: Where | undefined; set(where: Where | undefined): void}) {
  const square = useSquare(), two = useLab(s => s.workspace === 'pair'), pair = useCase(c => c.pair) ?? [], selected = useCase(c => c.selected) ?? '', settings = useSettings(), single = kind.where === 'locs'
  const locs: Where[] = square ? [] : two ? [...pair.map(id => ({locs: [id]})), {locs: pair}] : selected ? [{locs: [selected]}] : []
  const places = [...single ? [] : [undefined, ...(regions as readonly string[]).map(region => ({region}))], ...locs]
  if (single && !where) return <Note>Click the loc first. Then its name stands here.</Note>
  if (!places.some(p => keyOf(p) === keyOf(where))) places.push(where)
  const items = places.map(p => ({value: keyOf(p), label: inPlace(p)}))
  // A wash at the back of the head changes nothing on two locs at the crown.
  const stands = square ? [regionAt(Number(settings['square.u'] ?? 0), Number(settings['square.v'] ?? 0))]
    : two ? pair.map(id => lab.viewer.hair.find(id)?.info.box).map(box => box && regionAt(box[0], box[1])) : []
  const misses = where?.region && stands.length > 0 && !stands.includes(where.region)
  return (
    <div className="grid gap-1">
      <div className="flex h-9 items-center gap-2 pointer-coarse:h-11">
        <span className="flex-1 text-sm font-medium">Where</span>
        <Select items={items} value={keyOf(where)} onValueChange={key => set(whereOf(key as string))}>
          <Hint text="Which locs it is done to. Left and right are as you see the face." side="top"><SelectTrigger size="sm" className="h-7 max-w-48 text-xs pointer-coarse:h-10" aria-label="Where"><SelectValue /></SelectTrigger></Hint>
          <SelectContent align="end">{items.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {misses && <Note>{square ? 'The square lies in another part, so these hairs stay as they are.' : 'The two locs here stand in other parts. The full head shows it.'}</Note>}
      {!two && !square && !selected && <Note>For a single loc, click the loc first.</Note>}
    </div>
  )
}

// ---- Day, place and values ---------------------------------------------------------

function Fields({kind, event, set, remove}: {kind: EventKind; event: CareEvent; set(change: Partial<CareEvent>): void; remove?(): void}) {
  // The words under the day go along while another one is typed.
  const now = Number(useCase(c => c.settings.ageDays) ?? 0), [typed, setTyped] = useState<number | null>(null), [said, say] = useSaid(event.day), day = Math.max(kind.first, Math.round(typed ?? event.day))
  useEffect(() => setTyped(null), [event.day])
  return (
    <div className="grid gap-1">
      <div className="flex h-9 items-center gap-2 pointer-coarse:h-11">
        <span className="flex-1 text-sm font-medium">On day</span>
        <NumberField hint="The day on which it is done" value={event.day} min={kind.first} grid={1} typing={setTyped} say={say} set={next => { setTyped(null); set({day: next!}) }} aria-label="On day" className="h-8 w-24 text-right pointer-coarse:h-10" />
        {remove && <Button variant="ghost" size="icon-sm" className="-mr-1.5 rounded-full" onClick={remove} aria-label={`Remove ${kind.name.toLowerCase()} on day ${event.day}`} hint="Removes it, as if it was never done"><Trash2 /></Button>}
      </div>
      <Said text={said} />
      <p className="tabular text-xs text-muted-foreground">
        {about(day)[0].toUpperCase() + about(day).slice(1)}{day > now ? ' · still to come' : day === now ? ' · today' : ` · ${whole(now - day)} ${now - day === 1 ? 'day' : 'days'} ago`}
      </p>
      {kind.where !== 'head' && (kind.kind === 'combine' ? <Together where={event.where} set={where => set({where})} /> : <Place kind={kind} where={event.where} set={where => set({where})} />)}
      {kind.options.filter(item => counts(item, event, kind.options)).map(item => <ValueLine key={item.key} name={`${kind.kind}.${item.key}`} item={item} value={Number(event[item.key] ?? item.value)} usual={item.value} set={value => set({[item.key]: value})} />)}
      {kind.settings?.map(key => <SettingRow key={key} name={key} />)}
      {kind.again.length > 0 && <SwitchRow name="Repeat" help="From this day on, again and again" on={repeated(event)} set={on => set({every: on ? usually : 0, times: 0})} />}
      {repeated(event) && kind.again.map(item => item.key === 'every' ? {...item, min: 1, value: usually} : item).map(item =>
        <ValueLine key={item.key} name={`${kind.kind}.${item.key}`} item={item} value={Number(event[item.key])} usual={item.value} set={value => set({[item.key]: value})} />)}
    </div>
  )
}
// The fields of one that is on the list. They show a change at once, and what
// counts again when the simulator has refused it.
function Editor({kind, event}: {kind: EventKind; event: CareEvent}) {
  const [shown, setShown] = useState(event)
  useEffect(() => setShown(event), [event.id, event.day, JSON.stringify(event)])
  return <div className="grid gap-2">
    <div className={folds}><Fields kind={kind} event={shown} remove={() => void lab.removeCare(event)} set={change => {
      const next = {...shown, ...change}
      if (change.where === undefined && 'where' in change) delete next.where
      setShown(next)
      void lab.changeCare(next).then(done => { if (!done) setShown(event) })
    }} /></div>
    <BothDays day={shown.day} />
  </div>
}

// ---- The list in the card -----------------------------------------------------------

function CareRow({event, fresh}: {event: CareEvent; fresh?: boolean}) {
  const kind = useKind(event.kind), [open, setOpen] = useState(false), wanted = useLab(s => s.spotlight), counted = useCase(c => c.grown), line = useRef<HTMLLIElement>(null)
  // A new one shows itself. Its place in the list depends on its day.
  useEffect(() => { if (fresh) { reveal(line.current); lab.store.set({freshCare: null}) } }, [fresh])
  // Somebody searched for one of its values.
  useEffect(() => { if (wanted && (kind?.single === wanted || kind?.settings?.includes(wanted))) setOpen(true) }, [wanted])
  if (!kind) return null
  // The whole head is the usual place, so it is only named where nothing else can be said.
  const {icon: Icon} = kind, nothing = idle(event, counted), values = inShort(kind, event), where = kind.where === 'head' || (!event.where && values) ? '' : inPlace(event.where)
  return (
    <li ref={line} className="rounded-2xl bg-muted">
      <Hint text={open ? 'Fold it up again' : 'Change or remove it'} side="top"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="grid min-w-0 flex-1"><span className="truncate text-sm font-medium">{kind.name}</span>
          {(where || values) && <span className="truncate text-[11px] leading-4 text-muted-foreground">{[where, values].filter(Boolean).join(' · ')}</span>}
          {nothing && <span className="text-[11px] leading-4">{nothing.all && 'No effect. '}{nothing.text}</span>}</span>
        {repeated(event) && <Repeat className="size-3 shrink-0 text-muted-foreground" aria-hidden />}
        <span className="tabular text-xs text-muted-foreground">{onDay(event.day)}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
      </button></Hint>
      {open && <div className="px-3 pb-3"><Editor kind={kind} event={event} /></div>}
    </li>
  )
}

// First what it should be, then when, where and how.
function Plan() {
  const plan = useLab(s => s.plan)!, settings = useSettings(), square = useSquare(), grown = useGrown(), events = useEvents(), kind = useKind(plan.kind), kinds = openKinds(settings, square), close = () => lab.store.set({plan: null})
  const box = 'grid gap-2 rounded-2xl border border-primary/45 p-3 outline-none'
  // The keyboard goes on inside the form, and the card shows it from its top when it does not fit below.
  const place = useRef<HTMLElement | null>(null), enter = (el: HTMLElement | null) => { place.current = el }
  useEffect(() => {
    const el = place.current
    if (!el) return
    if (!el.contains(document.activeElement)) el.focus({preventScroll: true})
    reveal(el)
  }, [plan.kind])
  // On a phone the usual card has room for a third of it, and its buttons would lie below the edge.
  useEffect(() => {
    if (screenNow() !== 'phone' || lab.state.tall) return
    lab.store.set({tall: true})
    return () => lab.store.set({tall: false})
  }, [])
  // What is done to single locs follows the loc that is clicked while the form is open.
  const selected = useCase(c => c.selected)
  useEffect(() => {
    const event = lab.state.plan as CareEvent | null, where = kind && whereFor(kind, lab.atHand())
    if (event && where && event.where?.locs?.[0] !== where.locs![0]) lab.store.set({plan: {...event, where}})
  }, [selected])
  if (!kind) {
    // A short list stands as it is. In a long one the usual things come first and the rest is sorted away.
    const long = kinds.length > 8, first = long ? common.flatMap(name => kinds.filter(k => k.kind === name)) : kinds, rest = kinds.filter(k => !first.includes(k)), groups = [...new Set(rest.map(k => k.group!))]
    const choices = (list: EventKind[]) => (
      <div className="grid grid-cols-2 gap-1.5">
        {list.map(({kind, name, help, icon: Icon}) => (
          // Here one sentence is enough. Whoever chooses it finds the rest in its form.
          <Hint key={kind} text={split(help).main} side="top"><button type="button" onClick={() => lab.plan(kind)} className="flex min-h-10 items-center gap-2 rounded-xl bg-muted px-2.5 py-1.5 text-left text-xs leading-tight font-medium outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:min-h-11">
            <Icon className="size-4 shrink-0 text-primary" aria-hidden />{name}
          </button></Hint>
        ))}
      </div>
    )
    return (
      <div key="choose" ref={enter} tabIndex={-1} role="group" aria-label="What is done" className={box}>
        <div className="flex items-center"><p className="flex-1 text-sm font-medium">What is done?</p><Button variant="ghost" size="icon-sm" className="-my-1 -mr-1.5 rounded-full" onClick={close} aria-label="Add nothing" hint="Close this list"><X /></Button></div>
        {choices(first)}
        {groups.length > 0 && <OneOf className="-mb-2">{groups.map(group => { const list = rest.filter(k => k.group === group); return <More key={group} title={first.some(k => k.group === group) ? 'More ' + group.toLowerCase() : group} holds={list.map(k => k.name).join(', ')}>{choices(list)}</More> })}</OneOf>}
        {!square && <ToRealHairs className="pt-1">Washes, rain, nights and cuts need locs of real hairs. Those are new locs, which start short on day 0.</ToRealHairs>}
      </div>
    )
  }
  const event = plan as CareEvent, habit = grown && !square ? habitOf(kind.kind, settings, events, event.day) : ''
  return (
    <form key={kind.kind} ref={enter} tabIndex={-1} aria-label={'Add: ' + kind.name.toLowerCase()} className={box} onSubmit={e => { e.preventDefault(); void lab.addCare(lab.state.plan as CareEvent | null) }}
      // Enter takes the number, as everywhere. There is more to say before it is added.
      onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault() }}>
      <Heading kind={kind}><p className="text-sm font-medium">{kind.name}</p></Heading>
      {habit && <Note>{habit}</Note>}
      <Fields kind={kind} event={event} set={change => {
        const next = {...event, ...change}
        if (next.where === undefined) delete next.where
        lab.store.set({plan: next})
      }} />
      <div className="grid grid-cols-2 gap-1.5"><Button type="submit" size="sm" disabled={!placed(kind, event)} hint="Adds it on this day" why="Choose the loc first">Add</Button><Button type="button" variant="secondary" size="sm" onClick={close} hint="Nothing is added">Cancel</Button></div>
      {/* Once a month for a year would be twelve of them, and these locs take one. */}
      {kind.kind === 'retwist' && !square && <ToRealHairs className="border-t border-line pt-2" then={() => { close(); lab.showSetting('hair.retwistEvery', 'growth') }}>These older locs take one retwist. Locs of real hairs take one every few weeks. Those are new locs, which start short on day 0.</ToRealHairs>}
    </form>
  )
}

export function Care() {
  const settings = useSettings(), square = useSquare(), grown = useGrown(), events = useEvents(), plan = useLab(s => s.plan), fresh = useLab(s => s.freshCare), all = (useCase(c => c.events.length) ?? 0) - events.length
  // The form or a line that had the keyboard is gone: it goes on at the button.
  const add = useRef<HTMLButtonElement>(null), shown = useRef(false)
  useEffect(() => {
    if (shown.current && !plan && document.activeElement === document.body) add.current?.focus({preventScroll: true})
    // The form was longer than the list. Without it the card would show what stands far below.
    if (shown.current && !plan) reveal(add.current)
    shown.current = true
  }, [!plan, events.length])
  if (!kindsOf(settings, square).length) return null
  return <>
    <Title action={!plan && openKinds(settings, square).length > 0 && <Button ref={add} variant="secondary" size="xs" onClick={() => lab.plan()} aria-label="Add care on a certain day" hint="Add a wash, a cut, a retwist or more"><Plus />Add</Button>}>Care on a certain day</Title>
    {plan && <div className={cn(events.length > 0 && 'mb-1.5')}><Plan /></div>}
    {events.length > 0 && <ul className="grid gap-1.5">{events.map(event => <CareRow key={event.id} event={event} fresh={event.id === fresh} />)}</ul>}
    {!events.length && !plan && <Note>{square ? 'Nothing so far. Loose hair can be cut, or much of it can fall at once.' : grown ? 'Nothing besides the habits below. Add a single wash, a retwist, rain or a cut.' : 'Nothing is done to the hair. Add a retwist or a separation and it appears on the time track.'}</Note>}
    {square && all > 0 && <Note className="mt-1.5">{all === 1 ? 'One more belongs' : `${all} more belong`} to the locs of this head. {all === 1 ? 'It doesn’t' : 'They don’t'} reach these hairs.</Note>}
  </>
}

// ---- The marks on the time track -------------------------------------------------------

// Marks that would lie on each other become one with a number. It stands at the
// first of its days, so that there is always room for a finger up to the next one.
export function marksOf(events: CareEvent[], span: number, room: number) {
  const groups: {day: number; group: CareEvent[]}[] = [], least = (room < 400 ? 30 : 26) * span / room
  for (const event of events) if (event.day <= span) {
    const last = groups.at(-1)
    if (last && event.day - last.day < least) last.group.push(event); else groups.push({day: event.day, group: [event]})
  }
  return groups
}
export function CareMarks({span, room, place}: {span: number; room: number; place: (day: number) => string}) {
  const events = useEvents()
  return <>
    {events.filter(repeated).map(event => <Again key={event.id} event={event} span={span} room={room} place={place} />)}
    {marksOf(events, span, room).map(({group, day}) => <Mark key={group.map(e => e.id).join()} group={group} left={place(day)} />)}
  </>
}
// The days on which it comes again are small rings behind its mark. Where they would touch they become a line.
function Again({event, span, room, place}: {event: CareEvent; span: number; room: number; place: (day: number) => string}) {
  const days = againOn(event, span), near = Number(event.every) * room / span < 8
  if (!days.length) return null
  if (near) return <span aria-hidden className="absolute top-1 h-0.5 rounded-full bg-primary/45" style={{left: place(event.day), width: `calc(${place(days.at(-1)!)} - ${place(event.day)})`}} />
  return days.map(day => <span key={day} data-again={day} aria-hidden className="absolute top-0.5 size-1.5 -translate-x-1/2 rounded-full border border-primary/70 bg-card" style={{left: place(day)}} />)
}
function Mark({group, left}: {group: CareEvent[]; left: string}) {
  const [event] = group, kind = useKind(event.kind), one = group.length === 1, last = group.at(-1)!.day
  if (!kind) return null
  const {icon: Icon} = kind
  return (
    <Popover>
      <Hint text={one ? `${kind.name} on day ${whole(event.day)}` : 'Click to see what is done on these days'} side="top"><PopoverTrigger render={
        <button type="button" style={{left}} aria-label={one ? `${kind.name} on day ${event.day}` : `${group.length} things ${last === event.day ? `on day ${last}` : `from day ${event.day} to ${last}`}`}
          className={cn('tabular absolute -top-2 z-20 grid size-6 -translate-x-1/2 place-items-center rounded-full border border-edge/60 bg-card text-[11px] font-semibold text-primary outline-none',
            'after:absolute after:-inset-1.5 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:border-primary aria-expanded:bg-accent')}>
          {one ? <Icon className="size-3.5" aria-hidden /> : group.length}
        </button>} /></Hint>
      <PopoverContent side="top" sideOffset={10} className="scroller max-h-(--available-height) w-80 gap-3 overflow-y-auto rounded-3xl p-4">
        {one ? <><Heading kind={kind}><PopoverTitle className="font-semibold">{kind.name}</PopoverTitle></Heading><Editor kind={kind} event={event} /></>
          : <><PopoverTitle className="font-semibold">{last === event.day ? onDay(last) : `Day ${whole(event.day)} to ${whole(last)}`}</PopoverTitle><ul className="grid gap-1.5">{group.map(e => <CareRow key={e.id} event={e} />)}</ul></>}
      </PopoverContent>
    </Popover>
  )
}
