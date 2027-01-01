// What is done to the hair on a certain day: a wash, a cut, a retwist. The list
// and the form for a new one stand in the Growth card, and every day has its
// mark on the time track, where it can be changed as well.
import {useEffect, useRef, useState, type ReactNode} from 'react'
import {ChevronDown, Plus, Trash2, X} from 'lucide-react'
import {cn} from 'cn'
import {regionAt} from '#lab/hair/areas.js'
import {regions} from '#lab/hair/events.js'
import {switchKey} from '#lab/hair/settings.js'
import {useGrowable, useGrown} from '@/panels/grown'
import {useSquare} from '@/panels/square'
import {Button} from '@/components/ui/button'
import {NumberField} from '@/components/ui/number-field'
import {Popover, PopoverContent, PopoverTitle, PopoverTrigger} from '@/components/ui/popover'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {eventsOf, inPlace, kindsOf, openKinds, type CareEvent, type EventKind, type Where} from '@/state/events'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {about} from '@/state/time'
import {reading} from '@/state/reading'
import {Said, SettingRow, ValueLine} from './setting-row'
import {Note, Title, whole} from './stats'

export const useEvents = () => { const settings = useSettings(), square = useSquare(), list = useCase(c => c.events) as CareEvent[] | undefined; return eventsOf(settings, list, square) }
function useKind(kind: string) { const settings = useSettings(), square = useSquare(); return kindsOf(settings, square).find(k => k.kind === kind) }
const onDay = (day: number) => `Day ${whole(day)}`

// Its values in a few words, for the line in the list.
function inShort({options}: EventKind, event: CareEvent) {
  return options.map(item => {
    const value = Number(event[item.key] ?? item.value)
    return item.options ? item.options[value] : item.key === 'hairs' ? `${whole(value)} ${value === 1 ? 'hair' : 'hairs'}` : reading(item).text(value)
  }).join(' · ')
}

const Badge = ({kind: {icon: Icon}}: {kind: EventKind}) => <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary"><Icon className="size-4.5" aria-hidden /></span>
const Heading = ({kind, children}: {kind: EventKind; children: ReactNode}) => (
  <div className="flex items-start gap-3"><Badge kind={kind} /><div className="grid flex-1 gap-0.5">{children}<p className="text-xs leading-relaxed text-muted-foreground">{kind.help}</p></div></div>
)

// ---- Where ----------------------------------------------------------------------

const keyOf = (where: Where | undefined) => !where ? 'head' : where.region ? 'region:' + where.region : 'locs:' + where.locs!.join()
const whereOf = (key: string): Where | undefined => key === 'head' ? undefined : key.startsWith('region:') ? {region: key.slice(7)} : {locs: key.slice(5).split(',')}

function Place({kind, where, set}: {kind: EventKind; where: Where | undefined; set(where: Where | undefined): void}) {
  const square = useSquare(), two = useLab(s => s.workspace === 'pair'), pair = useCase(c => c.pair) ?? [], selected = useCase(c => c.selected) ?? '', settings = useSettings()
  const locs: Where[] = square ? [] : two ? [...pair.map(id => ({locs: [id]})), {locs: pair}] : selected ? [{locs: [selected]}] : []
  const places = [...kind.where === 'locs' ? [] : [undefined, ...(regions as readonly string[]).map(region => ({region}))], ...locs]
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
          <SelectTrigger size="sm" className="h-7 max-w-48 text-xs pointer-coarse:h-10" aria-label="Where"><SelectValue /></SelectTrigger>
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
  const now = Number(useCase(c => c.settings.ageDays) ?? 0), [typed, setTyped] = useState<number | null>(null), [said, say] = useState(''), day = Math.max(kind.first, Math.round(typed ?? event.day))
  useEffect(() => setTyped(null), [event.day])
  return (
    <div className="grid gap-1">
      <div className="flex h-9 items-center gap-2 pointer-coarse:h-11">
        <span className="flex-1 text-sm font-medium">On day</span>
        <NumberField value={event.day} min={kind.first} grid={1} typing={setTyped} say={say} set={next => { setTyped(null); set({day: next!}) }} aria-label="On day" className="h-8 w-24 text-right pointer-coarse:h-10" />
        {remove && <Button variant="ghost" size="icon-sm" className="-mr-1.5 rounded-full" onClick={remove} aria-label={`Remove ${kind.name.toLowerCase()} on day ${event.day}`}><Trash2 /></Button>}
      </div>
      <Said text={said} />
      <p className="tabular text-xs text-muted-foreground">
        {about(day)[0].toUpperCase() + about(day).slice(1)}{day > now ? ' · still to come' : day === now ? ' · today' : ` · ${whole(now - day)} ${now - day === 1 ? 'day' : 'days'} ago`}
      </p>
      {kind.where !== 'head' && <Place kind={kind} where={event.where} set={where => set({where})} />}
      {kind.options.map(item => <ValueLine key={item.key} name={`${kind.kind}.${item.key}`} item={item} value={Number(event[item.key] ?? item.value)} usual={item.value} set={value => set({[item.key]: value})} />)}
      {kind.settings?.map(key => <SettingRow key={key} name={key} />)}
    </div>
  )
}
// The fields of one that is on the list. They show a change at once, and what
// counts again when the simulator has refused it.
function Editor({kind, event}: {kind: EventKind; event: CareEvent}) {
  const [shown, setShown] = useState(event)
  useEffect(() => setShown(event), [event.id, event.day, JSON.stringify(event)])
  return <Fields kind={kind} event={shown} remove={() => void lab.removeCare(event)} set={change => {
    const next = {...shown, ...change}
    if (change.where === undefined && 'where' in change) delete next.where
    setShown(next)
    void lab.changeCare(next).then(done => { if (!done) setShown(event) })
  }} />
}

// ---- The list in the card -----------------------------------------------------------

function CareRow({event}: {event: CareEvent}) {
  const kind = useKind(event.kind), [open, setOpen] = useState(false)
  if (!kind) return null
  const {icon: Icon} = kind, where = kind.where === 'head' ? '' : inPlace(event.where), values = inShort(kind, event)
  return (
    <li className="rounded-2xl bg-muted">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="grid min-w-0 flex-1"><span className="truncate text-sm font-medium">{kind.name}</span>
          {(where || values) && <span className="truncate text-[11px] leading-4 text-muted-foreground">{[where, values].filter(Boolean).join(' · ')}</span>}</span>
        <span className="tabular text-xs text-muted-foreground">{onDay(event.day)}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <div className="px-3 pb-3"><Editor kind={kind} event={event} /></div>}
    </li>
  )
}

// First what it should be, then when, where and how.
function Plan() {
  const plan = useLab(s => s.plan)!, settings = useSettings(), square = useSquare(), grown = useGrown(), missing = useGrowable() && !grown && !square, kind = useKind(plan.kind), kinds = openKinds(settings, square), close = () => lab.store.set({plan: null})
  const box = 'grid gap-2 rounded-2xl border border-primary/45 p-3 outline-none'
  // The keyboard goes on inside the form, and the card shows it from its top when it does not fit below.
  const place = useRef<HTMLElement | null>(null), enter = (el: HTMLElement | null) => { place.current = el }
  useEffect(() => {
    const el = place.current, card = el?.closest('.scroller')
    if (!el || !card) return
    if (!el.contains(document.activeElement)) el.focus({preventScroll: true})
    const own = el.getBoundingClientRect(), room = card.getBoundingClientRect()
    if (own.top < room.top || own.bottom > room.bottom - 28) card.scrollTo({top: card.scrollTop + own.top - room.top - 4, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'})
  }, [plan.kind])
  if (!kind) return (
    <div key="choose" ref={enter} tabIndex={-1} role="group" aria-label="What is done" className={box}>
      <div className="flex items-center"><p className="flex-1 text-sm font-medium">What is done?</p><Button variant="ghost" size="icon-sm" className="-my-1 -mr-1.5 rounded-full" onClick={close} aria-label="Add nothing"><X /></Button></div>
      <div className="grid grid-cols-2 gap-1.5">
        {kinds.map(({kind, name, icon: Icon}) => (
          <button key={kind} type="button" onClick={() => lab.plan(kind)} className="flex min-h-10 items-center gap-2 rounded-xl bg-muted px-2.5 py-1.5 text-left text-xs leading-tight font-medium outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <Icon className="size-4 shrink-0 text-primary" aria-hidden />{name}
          </button>
        ))}
      </div>
      {missing && <Note>A wash, rain, a night or a cut changes locs of real hairs only. <button type="button" onClick={() => lab.showSetting(switchKey, 'hair')} className="rounded-sm text-primary underline underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">Turn on “Real hairs only”</button> in the Hair card for them.</Note>}
    </div>
  )
  const event = plan as CareEvent
  return (
    <form key={kind.kind} ref={enter} tabIndex={-1} aria-label={'Add: ' + kind.name.toLowerCase()} className={box} onSubmit={e => { e.preventDefault(); void lab.addCare(lab.state.plan as CareEvent) }}>
      <Heading kind={kind}><p className="text-sm font-medium">{kind.name}</p></Heading>
      <Fields kind={kind} event={event} set={change => {
        const next = {...event, ...change}
        if (next.where === undefined) delete next.where
        lab.store.set({plan: next})
      }} />
      <div className="grid grid-cols-2 gap-1.5"><Button type="submit" size="sm">Add</Button><Button type="button" variant="secondary" size="sm" onClick={close}>Cancel</Button></div>
    </form>
  )
}

export function Care() {
  const settings = useSettings(), square = useSquare(), grown = useGrown(), events = useEvents(), plan = useLab(s => s.plan), all = (useCase(c => c.events.length) ?? 0) - events.length
  // The form or a line that had the keyboard is gone: it goes on at the button.
  const add = useRef<HTMLButtonElement>(null), shown = useRef(false)
  useEffect(() => {
    if (shown.current && !plan && document.activeElement === document.body) add.current?.focus({preventScroll: true})
    shown.current = true
  }, [!plan, events.length])
  if (!kindsOf(settings, square).length) return null
  return <>
    <Title action={!plan && openKinds(settings, square).length > 0 && <Button ref={add} variant="secondary" size="xs" onClick={() => lab.plan()} aria-label="Add care on a certain day"><Plus />Add</Button>}>Care on a certain day</Title>
    {plan && <div className={cn(events.length > 0 && 'mb-1.5')}><Plan /></div>}
    {events.length > 0 && <ul className="grid gap-1.5">{events.map(event => <CareRow key={event.id} event={event} />)}</ul>}
    {!events.length && !plan && <Note>{square ? 'Nothing so far. Loose hair can be cut, or much of it can fall at once.' : grown ? 'Nothing besides the habits below. Add a single wash, a retwist, rain or a cut.' : 'Nothing is done to the hair. Add a retwist or a separation and it appears on the time track.'}</Note>}
    {square && all > 0 && <Note className="mt-1.5">{all === 1 ? 'One more thing is' : `${all} more things are`} done to the locs of this head. {all === 1 ? 'It does' : 'They do'} not reach these hairs.</Note>}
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
  return marksOf(useEvents(), span, room).map(({group, day}) => <Mark key={group.map(e => e.id).join()} group={group} left={place(day)} />)
}
function Mark({group, left}: {group: CareEvent[]; left: string}) {
  const [event] = group, kind = useKind(event.kind), one = group.length === 1, last = group.at(-1)!.day
  if (!kind) return null
  const {icon: Icon} = kind
  return (
    <Popover>
      <PopoverTrigger render={
        <button type="button" style={{left}} aria-label={one ? `${kind.name} on day ${event.day}` : `${group.length} things ${last === event.day ? `on day ${last}` : `from day ${event.day} to ${last}`}`}
          className={cn('tabular absolute -top-2 z-20 grid size-6 -translate-x-1/2 place-items-center rounded-full border border-edge/60 bg-card text-[11px] font-semibold text-primary outline-none',
            'after:absolute after:-inset-1.5 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:border-primary aria-expanded:bg-accent')}>
          {one ? <Icon className="size-3.5" aria-hidden /> : group.length}
        </button>} />
      <PopoverContent side="top" sideOffset={10} className="scroller max-h-(--available-height) w-80 gap-3 overflow-y-auto rounded-3xl p-4">
        {one ? <><Heading kind={kind}><PopoverTitle className="font-semibold">{kind.name}</PopoverTitle></Heading><Editor kind={kind} event={event} /></>
          : <><PopoverTitle className="font-semibold">{last === event.day ? onDay(last) : `Day ${whole(event.day)} to ${whole(last)}`}</PopoverTitle><ul className="grid gap-1.5">{group.map(e => <CareRow key={e.id} event={e} />)}</ul></>}
      </PopoverContent>
    </Popover>
  )
}
