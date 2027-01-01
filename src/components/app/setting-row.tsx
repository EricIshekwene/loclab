// One setting: name, number, lock and slider. Everything about it comes from
// the list in lab/settings.js, so a new setting there needs no new screen.
import {useState, type ReactNode, type Ref} from 'react'
import {Lock, LockOpen, RotateCcw} from 'lucide-react'
import {cn} from 'cn'
import {bendOf, placeOf, valueAt} from '#lab/scale.js'
import {lockable, setting, stock} from '#lab/settings.js'
import {NumberField, NumberFieldInput} from '@/components/ui/number-field'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {Slider} from '@/components/ui/slider'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useCase, useSetting} from '@/state/lab'
import {Hint} from './hint'
import {useSpotlight} from './spotlight'

export interface Item {
  key: string; group: string; label: string; min: number; max: number; step: number; evidence: 'measured' | 'derived' | 'professional' | 'assumption' | 'design' | 'input'
  unit?: string; help?: string; source?: string; url?: string; who?: string; spread?: string | Spread; value?: number; options?: string[]; common?: boolean; share?: boolean; optional?: boolean; dated?: boolean; live?: boolean; held?: boolean
  // A value that is often wanted, when the one to start with is not.
  middle?: number
}
// How Randomize draws a value: between two ends, or around its middle. `sd` of a
// "logbell" is a share: one step up times 1 + sd, one step down divided by it.
type Spread = {law: 'even' | 'bell' | 'logbell' | 'mix' | 'given'; low?: number; high?: number; sd?: number; else?: [number, number]}
const items = setting as Record<string, Item>
export const itemOf = (key: string) => items[key]
const places = (step: number) => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))

// The units of the scalp settings are plain letters.
const signs: Record<string, string> = {none: '', ratio: '', 'SD of ln': '', x: '×', um: 'µm', deg: '°', gf: 'g', 'N/mm2': 'N/mm²', 'per cm2': '/cm²', 'ug/cm2': 'µg/cm²'}
// Shares and plain 0 to 1 scales read better as a percentage.
export function reading(item: Item) {
  const percent = item.share || item.unit === 'share' || (!item.unit && item.max <= 1), scale = percent ? 100 : 1, unit = item.unit ?? ''
  return {
    unit: percent ? '%' : signs[unit] ?? unit, scale, step: Number((item.step * scale).toFixed(6)), digits: places(item.step * scale),
    show: (value: number) => Number((value * scale).toFixed(places(item.step * scale))),
    // Back to the value that the simulator accepts: in range and on a step.
    keep: (shown: number) => {
      const n = Math.round((shown / scale - item.min) / item.step), most = Math.floor((item.max - item.min) / item.step + 1e-9)
      return Number((item.min + Math.min(most, Math.max(0, n)) * item.step).toFixed(6))
    },
  }
}
const evidenceText = {
  measured: 'Based on measurements.', derived: 'Worked out from measurements.', professional: 'From people who make or wear locs.', assumption: 'An estimate. It has not been measured.', design: '', input: '',
}
// How far apart people are, in words.
function varies(item: Item) {
  const {spread} = item
  if (!spread || typeof spread === 'string' || item.options) return spread && !item.options ? `How much it varies: ${spread}.` : ''
  const {show, unit} = reading(item), text = (value: number) => show(Math.min(item.max, Math.max(item.min, value))) + (unit && unit !== '%' ? ' ' : '') + unit, usual = item.value ?? item.min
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
        <button type="button" className="-mx-1 rounded-md px-1 text-left text-sm font-medium outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50">{item.label}</button>} />
      <PopoverContent side="right" sideOffset={14} className="w-72 gap-1.5 rounded-2xl p-3 text-xs leading-relaxed">
        <p>{item.help}</p>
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
    set={next => void lab.apply({[name]: next})} preview={next => lab.preview({[name]: next})} lock={lockable.includes(name) && <LockButton name={name} label={item.label} />} />
}

// A value with its name, for settings and for what is done on a certain day.
// Without `preview` only the line itself follows the hand.
interface Line {
  name: string; item: Item; value: number; set(value: number): void; preview?(value: number): void
  usual?: number; disabled?: boolean; bright?: boolean; row?: Ref<HTMLDivElement>; lock?: ReactNode
}
export const ValueLine = (line: Line) => line.item.options ? <ChoiceLine {...line} /> : <NumberLine {...line} />
const lineLook = ({bright, disabled}: Line, gap: string) => cn('-mx-2 grid rounded-2xl px-2 py-1.5 transition-colors', gap, bright && 'bg-accent', disabled && 'opacity-50')

// A few named choices. Up to three fit beside each other.
function ChoiceLine(line: Line) {
  const {name, item, value, disabled, row, lock} = line, options = item.options!, long = options.length > 3 || options.join('').length > 34
  const items = options.map((label, i) => ({value: String(i), label})), set = (next: string | null | undefined) => { if (next && Number(next) !== value) line.set(Number(next)) }
  return (
    <div ref={row} data-setting={name} className={lineLook(line, 'gap-1.5')}>
      <div className="flex h-7 items-center gap-1 pointer-coarse:h-10">
        <About item={item} /><span className="flex-1" />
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

function NumberLine(line: Line) {
  const {name, item, disabled = false, usual = line.value, row, lock} = line, {unit, show, keep, step, digits} = reading(item)
  const [held, setHeld] = useState<number | null>(null), value = held ?? line.value
  const set = (next: number) => { setHeld(null); if (next !== line.value || line.preview) line.set(next) }, preview = line.preview ?? setHeld
  return (
    <div ref={row} data-setting={name} className={lineLook(line, 'gap-1')}>
      <div className="flex h-7 items-center gap-1 pointer-coarse:h-10">
        <About item={item} />
        {item.evidence === 'assumption' && <span className="text-[11px] text-muted-foreground">estimate</span>}
        <span className="flex-1" />
        {Math.abs(value - usual) > item.step / 2 && !disabled && (
          <Hint side="top" text={`Back to ${show(usual)}${unit && unit !== '%' ? ' ' : ''}${unit}`}>
            <button type="button" aria-label={'Reset ' + item.label.toLowerCase()} onClick={() => set(usual)}
              className="grid size-6 place-items-center rounded-full text-edge outline-none pointer-coarse:size-10 hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"><RotateCcw className="size-3" aria-hidden /></button>
          </Hint>
        )}
        <NumberField value={show(value)} min={show(item.min)} max={show(item.max)} step={step} disabled={disabled} format={{maximumFractionDigits: digits}}
          onValueCommitted={typed => { if (typed !== null && keep(typed) !== value) set(keep(typed)) }}>
          <NumberFieldInput aria-label={item.label + (unit ? ', ' + unit : '')} onFocus={e => e.currentTarget.select()}
            className="h-7 w-14 rounded-lg border-transparent bg-transparent px-1.5 py-0 text-right font-medium hover:border-input focus-visible:bg-card pointer-coarse:h-10 pointer-coarse:w-16 pointer-coarse:border-line" />
        </NumberField>
        <span className="min-w-7 shrink-0 text-xs text-muted-foreground">{unit}</span>
        {lock}
      </div>
      {bendOf(item)
        ? <WideSlider item={item} value={value} disabled={disabled} set={set} preview={preview} />
        : <Slider value={value} min={item.min} max={item.max} step={item.step} disabled={disabled} aria-label={item.label}
            onValueChange={next => preview(keep(show(next as number)))} onValueCommitted={next => set(keep(show(next as number)))} />}
    </div>
  )
}
// For very wide ranges the slider starts slowly, see lab/scale.js. It moves over
// places on the way, but the arrow keys still go from step to step of the value.
const way = 1000
function WideSlider({item, value, disabled, set, preview}: {item: Item; value: number; disabled: boolean; set(value: number): void; preview(value: number): void}) {
  const {keep, show, unit} = reading(item), at = (place: number) => keep(show(valueAt(item, place / way)))
  const keys: Record<string, number> = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10}
  return (
    <Slider value={placeOf(item, value) * way} min={0} max={way} step={1} disabled={disabled} aria-label={item.label}
      says={place => `${show(at(place))}${unit && unit !== '%' ? ' ' : ''}${unit}`}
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
