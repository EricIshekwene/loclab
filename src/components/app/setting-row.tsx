// One setting: name, number, lock and slider. Everything about it comes from
// the list in lab/settings.js, so a new setting there needs no new screen.
import {Lock, LockOpen, RotateCcw} from 'lucide-react'
import {cn} from 'cn'
import {lockable, setting, stock} from '#lab/settings.js'
import {NumberField, NumberFieldInput} from '@/components/ui/number-field'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {Slider} from '@/components/ui/slider'
import {lab, useCase, useSetting} from '@/state/lab'
import {Hint} from './hint'
import {useSpotlight} from './spotlight'

export interface Item {
  key: string; group: string; label: string; min: number; max: number; step: number; evidence: 'measured' | 'derived' | 'assumption' | 'design'
  unit?: string; help?: string; source?: string; url?: string; who?: string; spread?: string; value?: number; share?: boolean; optional?: boolean; dated?: boolean; live?: boolean; held?: boolean
}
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
  measured: 'Based on measurements.', derived: 'Worked out from measurements.', assumption: 'An estimate. It has not been measured.', design: '',
}

export function About({item}: {item: Item}) {
  return (
    <Popover>
      <PopoverTrigger openOnHover delay={320} closeDelay={140} render={
        <button type="button" className="-mx-1 rounded-md px-1 text-left text-sm font-medium outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50">{item.label}</button>} />
      <PopoverContent side="right" sideOffset={14} className="w-72 gap-1.5 rounded-2xl p-3 text-xs leading-relaxed">
        <p>{item.help}</p>
        {item.spread && <p className="text-muted-foreground">How much it varies: {item.spread}.</p>}
        {evidenceText[item.evidence] && <p className="text-muted-foreground">
          {evidenceText[item.evidence]}{item.who && ` ${item.who[0].toUpperCase()}${item.who.slice(1)}.`} {item.source && (item.url
            ? <a href={item.url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">{item.source}</a> : item.source)}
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

export function SettingRow({name, disabled = false}: {name: string; disabled?: boolean}) {
  const item = itemOf(name), value = Number(useSetting(name) ?? item.min), stage = Number(useCase(c => c.settings.stage) ?? 3), {bright, row} = useSpotlight(name)
  const {unit, show, keep, step, digits} = reading(item), usual = Number((stock(stage) as unknown as Record<string, number>)[name] ?? item.value)
  return (
    <div ref={row} data-setting={name} className={cn('-mx-2 grid gap-1 rounded-2xl px-2 py-1.5 transition-colors', bright && 'bg-accent', disabled && 'opacity-50')}>
      <div className="flex h-7 items-center gap-1 pointer-coarse:h-10">
        <About item={item} />
        {item.evidence === 'assumption' && <span className="text-[11px] text-muted-foreground">estimate</span>}
        <span className="flex-1" />
        {Math.abs(value - usual) > item.step / 2 && !disabled && (
          <Hint side="top" text={`Back to ${show(usual)}${unit && unit !== '%' ? ' ' : ''}${unit}`}>
            <button type="button" aria-label={'Reset ' + item.label.toLowerCase()} onClick={() => void lab.apply({[name]: usual})}
              className="grid size-6 place-items-center rounded-full text-edge outline-none pointer-coarse:size-10 hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"><RotateCcw className="size-3" aria-hidden /></button>
          </Hint>
        )}
        <NumberField value={show(value)} min={show(item.min)} max={show(item.max)} step={step} disabled={disabled} format={{maximumFractionDigits: digits}}
          onValueCommitted={typed => { if (typed !== null && keep(typed) !== value) void lab.apply({[name]: keep(typed)}) }}>
          <NumberFieldInput aria-label={item.label + (unit ? ', ' + unit : '')} onFocus={e => e.currentTarget.select()}
            className="h-7 w-14 rounded-lg border-transparent bg-transparent px-1.5 py-0 text-right font-medium hover:border-input focus-visible:bg-card pointer-coarse:h-10 pointer-coarse:w-16 pointer-coarse:border-line" />
        </NumberField>
        <span className="min-w-7 shrink-0 text-xs text-muted-foreground">{unit}</span>
        {lockable.includes(name) && <LockButton name={name} label={item.label} />}
      </div>
      <Slider value={value} min={item.min} max={item.max} step={item.step} disabled={disabled} aria-label={item.label}
        onValueChange={next => lab.preview({[name]: keep(show(next as number))})} onValueCommitted={next => void lab.apply({[name]: keep(show(next as number))})} />
    </div>
  )
}
