// Small controls for values that belong to a test, not to the case.
import {ArrowLeft, ArrowRight} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {NumberField, NumberFieldInput} from '@/components/ui/number-field'
import {Slider} from '@/components/ui/slider'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {whole} from './stats'

export function Dial({name, value, set, min = 0, max, step, unit = '', digits = 2, help, disabled = false}: {
  name: string; value: number; set(value: number): void; min?: number; max: number; step: number; unit?: string; digits?: number; help?: string; disabled?: boolean
}) {
  return (
    <div className="grid gap-1 py-1.5">
      <div className="flex h-7 items-center gap-1 pointer-coarse:h-10">
        <span className="flex-1 text-sm font-medium">{name}</span>
        <NumberField value={value} min={min} max={max} step={step} disabled={disabled} format={{maximumFractionDigits: digits}} onValueCommitted={v => { if (v !== null) set(Math.min(max, Math.max(min, v))) }}>
          <NumberFieldInput aria-label={name + (unit ? ', ' + unit : '')} onFocus={e => e.currentTarget.select()} className="h-7 w-16 rounded-lg border-transparent bg-transparent px-1.5 py-0 text-right font-medium hover:border-input focus-visible:bg-card pointer-coarse:h-10 pointer-coarse:border-line" />
        </NumberField>
        {unit && <span className="w-7 shrink-0 text-xs text-muted-foreground">{unit}</span>}
      </div>
      <Slider value={value} min={min} max={max} step={step} disabled={disabled} aria-label={name} onValueChange={v => set(Number((v as number).toFixed(6)))} />
      {help && <p className="text-xs leading-snug text-muted-foreground">{help}</p>}
    </div>
  )
}

// "3 of 88", with arrows and a number to type.
export function Turner({name, index, count, go, disabled = false}: {name: string; index: number; count: number; go(index: number): void; disabled?: boolean}) {
  const to = (i: number) => go((i % count + count) % count)
  return (
    <div className="flex items-center gap-1.5">
      <span className="flex-1 text-sm font-medium">{name}</span>
      <Button variant="ghost" size="icon-sm" className="rounded-full" disabled={disabled || count < 2} onClick={() => to(index - 1)} aria-label={'Previous ' + name.toLowerCase()}><ArrowLeft /></Button>
      <NumberField value={index + 1} min={1} max={Math.max(1, count)} step={1} disabled={disabled} onValueCommitted={v => { if (v) go(Math.min(count, Math.max(1, Math.round(v))) - 1) }}>
        <NumberFieldInput className="h-8 w-16 text-right pointer-coarse:h-10" aria-label={`${name}, 1 to ${count}`} />
      </NumberField>
      <span className="tabular text-xs text-muted-foreground">of {whole(count)}</span>
      <Button variant="ghost" size="icon-sm" className="rounded-full" disabled={disabled || count < 2} onClick={() => to(index + 1)} aria-label={'Next ' + name.toLowerCase()}><ArrowRight /></Button>
    </div>
  )
}

// One of a few words.
export function Choice<T extends string>({label, value, set, options, disabled = false}: {label: string; value: T; set(value: T): void; options: {value: T; name: string; off?: boolean}[]; disabled?: boolean}) {
  return (
    <ToggleGroup value={[value]} onValueChange={([next]) => { if (next) set(next as T) }} disabled={disabled} className="w-full gap-1 rounded-[20px] bg-muted p-1" aria-label={label}>
      {options.map(o => <ToggleGroupItem key={o.value} value={o.value} disabled={o.off} className="h-8 min-w-0 flex-1 rounded-full px-1.5 text-[13px] text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground pointer-coarse:h-10">{o.name}</ToggleGroupItem>)}
    </ToggleGroup>
  )
}
export const Dot = ({side}: {side: 0 | 1}) => <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full align-baseline" style={{background: side ? '#2E7CC2' : '#E0662F'}} />
