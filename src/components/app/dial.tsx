// Small controls for values that belong to a test, not to the case.
import {useState} from 'react'
import {ArrowLeft, ArrowRight} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {NumberField} from '@/components/ui/number-field'
import {Slider} from '@/components/ui/slider'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {Hint} from './hint'
import {Line, numberLook, Said} from './setting-row'
import {whole} from './stats'
import {Told} from './told'

// `help` stands under it, `hint` comes on hover. One of both is enough.
export function Dial({name, value, set, min = 0, max, step, unit = '', digits = 2, help, hint, disabled = false}: {
  name: string; value: number; set(value: number): void; min?: number; max: number; step: number; unit?: string; digits?: number; help?: string; hint?: string; disabled?: boolean
}) {
  const [said, say] = useState('')
  const line = (
    <div {...help && {'data-hint': 'beside'}} className="grid gap-1 py-1.5">
      <Line name={<span className="text-sm leading-[1.2] font-medium">{name}</span>} unit={unit}
        field={<NumberField value={value} min={min} max={max} step={step} unit={unit} digits={digits} set={typed => set(typed!)} say={say} disabled={disabled} aria-label={name + (unit ? ', ' + unit : '')} className={numberLook} />} />
      <Said text={said} />
      <Slider value={value} min={min} max={max} step={step} disabled={disabled} aria-label={name} onValueChange={v => { say(''); set(Number((v as number).toFixed(6))) }} />
      {help && <Told text={help} about={name.toLowerCase()} className="text-muted-foreground" />}
    </div>
  )
  return hint ? <Hint text={hint} side="right">{line}</Hint> : line
}

// "3 of 88", with arrows and a number to type.
export function Turner({name, index, count, go, disabled = false}: {name: string; index: number; count: number; go(index: number): void; disabled?: boolean}) {
  const to = (i: number) => go((i % count + count) % count), [said, say] = useState('')
  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-1.5">
        <span className="flex-1 text-sm font-medium">{name}</span>
        <Button variant="ghost" size="icon-sm" className="rounded-full" disabled={disabled || count < 2} onClick={() => to(index - 1)} aria-label={'Previous ' + name.toLowerCase()} hint={`The ${name.toLowerCase()} before this one`} why="There is only one"><ArrowLeft /></Button>
        <NumberField hint="Type a number to go straight there" value={index + 1} min={1} max={Math.max(1, count)} grid={1} set={typed => go(typed! - 1)} say={say} disabled={disabled} className="h-8 w-16 text-right pointer-coarse:h-10" aria-label={`${name}, 1 to ${count}`} />
        <span className="tabular text-xs text-muted-foreground">of {whole(count)}</span>
        <Button variant="ghost" size="icon-sm" className="rounded-full" disabled={disabled || count < 2} onClick={() => to(index + 1)} aria-label={'Next ' + name.toLowerCase()} hint={`The next ${name.toLowerCase()}`} why="There is only one"><ArrowRight /></Button>
      </div>
      <Said text={said} />
    </div>
  )
}

// One of a few words.
export function Choice<T extends string>({label, value, set, options, disabled = false}: {label: string; value: T; set(value: T): void; options: {value: T; name: string; hint?: string; off?: boolean}[]; disabled?: boolean}) {
  return (
    <ToggleGroup value={[value]} onValueChange={([next]) => { if (next) set(next as T) }} disabled={disabled} className="w-full gap-1 rounded-[20px] bg-muted p-1" aria-label={label}>
      {options.map(o => <ToggleGroupItem key={o.value} value={o.value} disabled={o.off} hint={o.hint} className="h-8 min-w-0 flex-1 rounded-full px-1.5 text-[13px] text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground pointer-coarse:h-10">{o.name}</ToggleGroupItem>)}
    </ToggleGroup>
  )
}
export const Dot = ({side}: {side: 0 | 1}) => <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full align-baseline" style={{background: side ? '#2E7CC2' : '#E0662F'}} />
