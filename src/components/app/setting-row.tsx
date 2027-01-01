// One setting: name, number, lock and slider. Everything about it comes from
// the list in lab/settings.js, so a new setting there needs no new screen.
import {useState, type ReactNode, type Ref} from 'react'
import {Lock, LockOpen, RotateCcw} from 'lucide-react'
import {cn} from 'cn'
import {bendOf, placeOf, valueAt} from '#lab/scale.js'
import {lockable, setting, stock} from '#lab/settings.js'
import {NumberField} from '@/components/ui/number-field'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {Slider} from '@/components/ui/slider'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useCase, useSetting} from '@/state/lab'
import {useCalm} from '@/state/press'
import {reading, type Item} from '@/state/reading'
import {Hint} from './hint'
import {useSpotlight} from './spotlight'

const items = setting as Record<string, Item>
export const itemOf = (key: string) => items[key]
export type {Item}

const evidenceText = {
  measured: 'Based on measurements.', established: 'Established knowledge.', derived: 'Worked out from measurements.', professional: 'From people who make or wear locs.', assumption: 'An estimate. It has not been measured.', design: '', input: '',
}
// How far apart people are, in words.
function varies(item: Item) {
  const {spread} = item
  if (!spread || typeof spread === 'string' || item.options) return spread && !item.options ? `How much it varies: ${spread}.` : ''
  const {plain} = reading(item), text = (value: number) => plain(Math.min(item.max, Math.max(item.min, value))), usual = item.value ?? item.min
  switch (spread.law) {
    case 'even': return `Randomize takes anything from ${text(spread.low!)} to ${text(spread.high!)}.`
    case 'bell': return `Two in three people lie between ${text(usual - spread.sd!)} and ${text(usual + spread.sd!)}.`
    case 'logbell': return `Two in three people lie between ${text(usual * Math.exp(-spread.sd!))} and ${text(usual * Math.exp(spread.sd!))}.`
    case 'mix': return `Mostly between ${text(spread.else![0])} and ${text(spread.else![1])}, for some people between ${text(spread.low!)} and ${text(spread.high!)}.`
    default: return ''
  }
}

export function About({item}: {item: Item}) {
  return (
    <Popover>
      <PopoverTrigger openOnHover delay={320} closeDelay={140} render={
        <button type="button" className="-mx-1 rounded-md px-1 text-left text-sm leading-[1.2] font-medium text-pretty outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50">{item.label}</button>} />
      <PopoverContent side="right" sideOffset={14} className="w-72 gap-1.5 rounded-2xl p-3 text-xs leading-relaxed">
        <p>{item.help}{item.unit === 'N' && ' 1 N is the pull of a weight of 102 g.'}</p>
        {varies(item) && <p className="text-muted-foreground">{varies(item)}</p>}
        {evidenceText[item.evidence] && <p className="text-muted-foreground">
          {evidenceText[item.evidence]}{item.who && ` ${item.who[0].toUpperCase()}${item.who.slice(1)}.`} {item.url
            ? <a href={item.url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">{item.source}</a> : item.source}
        </p>}
      </PopoverContent>
    </Popover>
  )
}

export function LockButton({name, label}: {name: string; label: string}) {
  const locked = !!useCase(c => c.locks.includes(name))
  return (
    <Hint side="top" text={locked ? 'Locked. Randomize keeps this value.' : 'Lock, so that Randomize keeps this value'}>
      <button type="button" aria-pressed={locked} aria-label={'Lock ' + label.toLowerCase()} onClick={() => lab.lock(name, !locked)}
        className={cn('grid size-7 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:size-10',
          locked ? 'bg-accent text-primary hover:bg-accent/70' : 'text-edge hover:bg-muted hover:text-foreground')}>
        {locked ? <Lock className="size-3.5" aria-hidden /> : <LockOpen className="size-3.5" aria-hidden />}
      </button>
    </Hint>
  )
}

export function SettingRow({name, disabled}: {name: string; disabled?: boolean}) {
  const item = itemOf(name), value = Number(useSetting(name) ?? item.value ?? item.min), stage = Number(useCase(c => c.settings.stage) ?? 3), {bright, row} = useSpotlight(name)
  return <ValueLine name={name} item={item} value={value} usual={Number((stock(stage) as unknown as Record<string, number>)[name] ?? item.value)} disabled={disabled} bright={bright} row={row}
    set={next => void lab.apply({[name]: next})} preview={next => lab.preview({[name]: next})} lock={lockable.includes(name) ? <LockButton name={name} label={item.label} /> : name.startsWith('square.') && <span className="w-7 pointer-coarse:w-10" />} />
}

// One layout for every value: what it is called, then columns that stand in the
// same places on a whole card. In a narrow card the name has a line of its own.
export function Line({name, mark, field, unit = '', lock}: {name: ReactNode; mark?: ReactNode; field: ReactNode; unit?: string; lock?: ReactNode}) {
  return (
    <div className="grid min-h-7 grid-cols-[minmax(0,1fr)_1.5rem_3.5rem_3rem_auto] items-center pointer-coarse:min-h-10 pointer-coarse:grid-cols-[minmax(0,1fr)_2.25rem_3.75rem_3rem_auto]">
      <div className="flex min-w-0 pr-1 @max-[17rem]:col-span-full @max-[17rem]:pt-1">{name}</div>
      <div className="col-start-2 grid justify-items-end">{mark}</div>
      {field}
      <span className="pl-0.5 text-xs whitespace-nowrap text-muted-foreground">{unit}</span>
      {lock}
    </div>
  )
}
export const numberLook = 'h-7 border-transparent bg-transparent px-1.5 py-0 text-right font-medium hover:border-input focus-visible:bg-card pointer-coarse:h-10 pointer-coarse:border-input'
// What was wrong with a number that someone typed. On a small card the line may
// stand at the very edge, so it comes into view.
const seen = (line: HTMLElement | null) => line?.scrollIntoView({block: 'nearest'})
export function Said({text}: {text: string}) {
  const words = useCalm(text)
  return words && <p role="alert" ref={seen} key={words} className="scroll-my-10 text-right text-xs leading-relaxed text-primary">{words}</p>
}

// A value with its name, for settings and for what is done on a certain day.
// Without `preview` only the line itself follows the hand.
interface Value {
  name: string; item: Item; value: number; set(value: number): void; preview?(value: number): void
  usual?: number; disabled?: boolean; bright?: boolean; row?: Ref<HTMLDivElement>; lock?: ReactNode
}
export const ValueLine = (line: Value) => line.item.options ? <ChoiceLine {...line} /> : <NumberLine {...line} />
const look = ({bright, disabled}: Value, gap: string) => cn('-mx-2 grid rounded-2xl px-2 py-1.5 transition-colors', gap, bright && 'bg-accent', disabled && 'opacity-50')

// A few named choices. Up to three fit beside each other.
function ChoiceLine(line: Value) {
  const {name, item, value, disabled, row, lock} = line, options = item.options!, long = options.length > 3 || options.join('').length > 34
  const items = options.map((label, i) => ({value: String(i), label})), set = (next: string | null | undefined) => { if (next && Number(next) !== value) line.set(Number(next)) }
  return (
    <div ref={row} data-setting={name} className={look(line, 'gap-1.5')}>
      <div className="flex min-h-7 items-center pointer-coarse:min-h-10">
        <div className="flex min-w-0 flex-1 pr-1"><About item={item} /></div>
        {long && (
          <Select items={items} value={String(value)} onValueChange={set} disabled={disabled}>
            <SelectTrigger size="sm" className="h-7 text-xs pointer-coarse:h-10" aria-label={item.label}><SelectValue /></SelectTrigger>
            <SelectContent align="end">{items.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {lock}
      </div>
      {!long && (
        <ToggleGroup value={[String(value)]} onValueChange={([next]) => set(next)} disabled={disabled} className="w-full gap-1 rounded-full bg-muted p-1" aria-label={item.label}>
          {items.map(i => <ToggleGroupItem key={i.value} value={i.value} className="h-8 flex-1 rounded-full px-2 text-xs text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground pointer-coarse:h-10">{i.label}</ToggleGroupItem>)}
        </ToggleGroup>
      )}
    </div>
  )
}

function NumberLine(line: Value) {
  const {name, item, disabled = false, usual = line.value, row, lock} = line, {unit, show, keep, limits, zero, text} = reading(item)
  const [held, setHeld] = useState<number | null>(null), value = held ?? line.value, [said, say] = useState('')
  const set = (next: number) => { setHeld(null); if (next !== line.value || line.preview) line.set(next) }, preview = line.preview ?? setHeld
  const slid = {set: (next: number) => { say(''); set(next) }, preview: (next: number) => { say(''); preview(next) }}
  return (
    <div ref={row} data-setting={name} className={look(line, 'gap-1')}>
      <Line name={<About item={item} />} unit={!value && zero && zero.length < 12 ? zero : unit} lock={lock}
        mark={Math.abs(value - usual) > item.step / 2 && !disabled ? (
          <Hint side="top" text={'Back to ' + text(usual)}>
            <button type="button" aria-label={'Reset ' + item.label.toLowerCase()} onClick={() => slid.set(usual)}
              className="grid size-6 place-items-center rounded-full text-edge outline-none pointer-coarse:size-9 hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"><RotateCcw className="size-3" aria-hidden /></button>
          </Hint>
        ) : item.evidence === 'assumption' && <Hint side="top" text={evidenceText.assumption}><span className="pr-1.5 text-[11px] text-muted-foreground"><span aria-hidden>est.</span><span className="sr-only">Estimate</span></span></Hint>}
        field={<NumberField {...limits} step={limits.grid} value={show(value)} set={typed => set(keep(typed!))} say={say} disabled={disabled} zero={zero} aria-label={item.label + (unit ? ', ' + unit : '')} className={numberLook} />} />
      <Said text={said} />
      {bendOf(item)
        ? <WideSlider item={item} value={value} disabled={disabled} {...slid} />
        : <Slider value={value} min={item.min} max={item.max} step={item.step} disabled={disabled} aria-label={item.label} says={text}
            onValueChange={next => slid.preview(keep(show(next as number)))} onValueCommitted={next => slid.set(keep(show(next as number)))} />}
    </div>
  )
}
// For very wide ranges the slider starts slowly, see lab/scale.js. It moves over
// places on the way, but the arrow keys still go from step to step of the value.
const way = 1000
function WideSlider({item, value, disabled, set, preview}: {item: Item; value: number; disabled: boolean; set(value: number): void; preview(value: number): void}) {
  const {keep, show, text} = reading(item), at = (place: number) => keep(show(valueAt(item, place / way)))
  const keys: Record<string, number> = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10}
  return (
    <Slider value={placeOf(item, value) * way} min={0} max={way} step={1} disabled={disabled} aria-label={item.label} says={place => text(at(place))}
      onKeyDownCapture={e => {
        const steps = (keys[e.key] ?? 0) * (e.shiftKey && !e.key.startsWith('Page') ? 10 : 1)
        if (!steps || disabled) return
        e.preventDefault()
        const next = keep(show(value + steps * item.step))
        if (next !== value) set(next)
      }}
      onValueChange={next => preview(at(next as number))} onValueCommitted={next => set(at(next as number))} />
  )
}
