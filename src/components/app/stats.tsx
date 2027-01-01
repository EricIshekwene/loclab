// Numbers: tiles for the few that matter, rows for the rest.
import type {ReactNode} from 'react'
import {cn} from 'cn'
import {Hint} from './hint'

export function Stat({label, value, unit, note, className, hint}: {label: string; value: ReactNode; unit?: string; note?: ReactNode; className?: string; hint?: string}) {
  const tile = (
    <div className={cn('grid content-start gap-0.5 rounded-2xl bg-muted px-2.5 py-2.5', className)}>
      <span className="text-[11px] leading-4 text-muted-foreground">{label}</span>
      <span className="tabular text-lg leading-6 font-semibold tracking-tight">{value}{unit && <span className="ml-0.5 text-xs font-medium text-muted-foreground">{unit}</span>}</span>
      {note && <span className="tabular text-[11px] leading-4 text-muted-foreground">{note}</span>}
    </div>
  )
  return hint ? <Hint text={hint} side="top">{tile}</Hint> : tile
}
export type Reading = [label: string, value: ReactNode, note?: string]
export function Readings({rows, label}: {rows: Reading[]; label?: string}) {
  return (
    <dl aria-label={label} className="tabular grid text-[13px]">
      {rows.map(([name, value, note]) => (
        <div key={name} className="flex items-baseline gap-3 border-b border-line py-1.5 last:border-0">
          <dt className="flex-1 text-muted-foreground">{name}</dt>
          <dd className="text-right font-medium">{value}{note && <span className="ml-1.5 font-normal text-muted-foreground">{note}</span>}</dd>
        </div>
      ))}
    </dl>
  )
}
export const Note = ({children, className, alert = false}: {children: ReactNode; className?: string; alert?: boolean}) =>
  <p role={alert ? 'alert' : undefined} className={cn('text-xs leading-relaxed', alert ? 'text-destructive' : 'text-muted-foreground', className)}>{children}</p>
// The study behind a number.
export const Doi = ({id}: {id: string}) => <Hint text="Opens the study in a new tab" side="top"><a href={'https://doi.org/' + id} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-primary">{id}</a></Hint>
export function Title({children, action}: {children: ReactNode; action?: ReactNode}) {
  return <div className="mt-4 mb-1.5 flex min-h-7 items-center gap-2 [.scroller>&]:first:mt-0"><h3 className="flex-1 text-sm font-medium">{children}</h3>{action}</div>
}
export const mm = (value: number | null | undefined, digits = 1) => value == null || !Number.isFinite(value) ? '–' : `${value.toFixed(digits)} mm`
// A pull reads as the weight that would pull as hard. Newtons mean little to most people, so they stand behind it.
export function grams(newtons: number) {
  const g = 101.97 * newtons
  return g < .05 ? '0 g' : g < 9.95 ? g.toFixed(1) + ' g' : g < 999.5 ? Math.round(g) + ' g' : (g / 1000).toFixed(2) + ' kg'
}
export const force = (newtons: number) => `${grams(newtons)} · ${newtons.toFixed(newtons < .0995 ? 3 : 2)} N`
// Short lengths in thousandths of a millimetre, from one millimetre on in millimetres.
export const um = (value: number) => Math.abs(value) < .99995 ? `${(value * 1000).toFixed(1)} µm` : `${value.toFixed(Math.abs(value) < 9.995 ? 2 : 1)} mm`
export const percent = (share: number) => { const n = share * 100; return (n < .00005 ? '0' : n.toFixed(n >= 9.95 ? 1 : n >= 1 ? 2 : n >= .01 ? 3 : 4)) + ' %' }
export const whole = (value: number) => Math.round(value).toLocaleString('en')
export const signed = (value: number | null, digits: number) => value == null ? '–' : Math.abs(value) < .5 * 10 ** -digits ? '0' : (value < 0 ? '−' : '+') + Math.abs(value).toFixed(digits)
