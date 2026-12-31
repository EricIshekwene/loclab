// One setting: name, number, lock and slider. Everything about it comes from
// the list in lab/settings.js, so a new setting there needs no new screen.
import {useEffect, useRef} from 'react'
import {Lock, LockOpen, RotateCcw} from 'lucide-react'
import {cn} from 'cn'
import {lockable, setting, stock} from '#lab/settings.js'
import {NumberField, NumberFieldInput} from '@/components/ui/number-field'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {Slider} from '@/components/ui/slider'
import {lab, useCase, useLab, useSetting} from '@/state/lab'
import {Hint} from './hint'

export interface Item {
  key: string; group: string; label: string; min: number; max: number; step: number; evidence: 'measured' | 'assumption' | 'design'
  unit?: string; help?: string; source?: string; share?: boolean; optional?: boolean; dated?: boolean; live?: boolean; held?: boolean
}
const items = setting as Record<string, Item>
export const itemOf = (key: string) => items[key]
const places = (step: number) => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))

// Shares and plain 0 to 1 scales read better as a percentage.
export function reading(item: Item) {
  const percent = item.share || (!item.unit && item.max <= 1), scale = percent ? 100 : 1
  return {
    unit: percent ? '%' : item.unit === '×' ? '×' : item.unit ?? '', scale, step: Number((item.step * scale).toFixed(6)), digits: places(item.step * scale),
    show: (value: number) => Number((value * scale).toFixed(places(item.step * scale))),
    // Back to the value that the simulator accepts: in range and on a step.
    keep: (shown: number) => {
      const n = Math.round((shown / scale - item.min) / item.step), most = Math.floor((item.max - item.min) / item.step + 1e-9)
      return Number((item.min + Math.min(most, Math.max(0, n)) * item.step).toFixed(6))
    },
  }
}
const evidenceText = {
  measured: 'Based on measurements.', assumption: 'An estimate. It has not been measured on real locs.', design: '',
}

export function About({item}: {item: Item}) {
  return (
    <Popover>
      <PopoverTrigger openOnHover delay={320} closeDelay={60} render={
        <button type="button" className="-mx-1 rounded-md px-1 text-left text-sm font-medium outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50">{item.label}</button>} />
      <PopoverContent side="right" sideOffset={14} className="w-64 gap-1.5 rounded-2xl p-3 text-xs leading-relaxed">
        <p>{item.help}</p>
        {evidenceText[item.evidence] && <p className="text-muted-foreground">{evidenceText[item.evidence]}{item.source && ' ' + item.source}</p>}
      </PopoverContent>
    </Popover>
  )
}

export function LockButton({name, label}: {name: string; label: string}) {
  const locked = !!useCase(c => c.locks.includes(name))
  return (
    <Hint side="top" text={locked ? 'Locked. Randomize keeps this value.' : 'Lock, so that Randomize keeps this value'}>
      <button type="button" aria-pressed={locked} aria-label={'Lock ' + label.toLowerCase()} onClick={() => lab.lock(name, !locked)}
        className={cn('grid size-7 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
          locked ? 'bg-accent text-primary hover:bg-accent/70' : 'text-edge hover:bg-muted hover:text-foreground')}>
        {locked ? <Lock className="size-3.5" aria-hidden /> : <LockOpen className="size-3.5" aria-hidden />}
      </button>
    </Hint>
  )
}

export function SettingRow({name, disabled = false}: {name: string; disabled?: boolean}) {
  const item = itemOf(name), value = Number(useSetting(name) ?? item.min), stage = Number(useCase(c => c.settings.stage) ?? 3), bright = useLab(s => s.spotlight === name)
  const {unit, show, keep, step, digits} = reading(item), usual = Number((stock(stage) as unknown as Record<string, number>)[name]), row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!bright) return
    row.current?.scrollIntoView({block: 'center'})
    row.current?.querySelector<HTMLInputElement>('input[type=range]')?.focus({preventScroll: true})
    const timer = setTimeout(() => lab.store.set({spotlight: ''}), 2200)
    return () => clearTimeout(timer)
  }, [bright])
  return (
    <div ref={row} data-setting={name} className={cn('-mx-2 grid gap-1 rounded-2xl px-2 py-1.5 transition-colors', bright && 'bg-accent', disabled && 'opacity-50')}>
      <div className="flex h-7 items-center gap-1">
        <About item={item} />
        {item.evidence === 'assumption' && <span className="text-[11px] text-muted-foreground">estimate</span>}
        <span className="flex-1" />
        {Math.abs(value - usual) > item.step / 2 && !disabled && (
          <Hint side="top" text={`Back to ${show(usual)}${unit && unit !== '%' ? ' ' : ''}${unit}`}>
            <button type="button" aria-label={'Reset ' + item.label.toLowerCase()} onClick={() => void lab.apply({[name]: usual})}
              className="grid size-6 place-items-center rounded-full text-edge outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"><RotateCcw className="size-3" aria-hidden /></button>
          </Hint>
        )}
        <NumberField value={show(value)} min={show(item.min)} max={show(item.max)} step={step} disabled={disabled} format={{maximumFractionDigits: digits}}
          onValueCommitted={typed => { if (typed !== null && keep(typed) !== value) void lab.apply({[name]: keep(typed)}) }}>
          <NumberFieldInput aria-label={item.label + (unit ? ', ' + unit : '')} onFocus={e => e.currentTarget.select()}
            className="h-7 w-14 rounded-lg border-transparent bg-transparent px-1.5 text-right font-medium hover:border-input focus-visible:bg-card" />
        </NumberField>
        <span className="min-w-4 text-xs text-muted-foreground">{unit}</span>
        {lockable.includes(name) && <LockButton name={name} label={item.label} />}
      </div>
      <Slider value={value} min={item.min} max={item.max} step={item.step} disabled={disabled} aria-label={item.label}
        onValueChange={next => lab.preview({[name]: keep(show(next as number))})} onValueCommitted={next => void lab.apply({[name]: keep(show(next as number))})} />
    </div>
  )
}
