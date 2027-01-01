// Sets how fast hair grows to what a study measured.
import {cohortRates} from '#lab/follicles.js'
import {Hint} from '@/components/app/hint'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {lab, useSetting} from '@/state/lab'

// Loussouarn and others 2016: the mean of all 427 people of African descent in it, then its groups. And an earlier study of 38 adults.
const rates = [{group: 'Mean of 427 people', rate: .298}, ...cohortRates.map(r => ({group: r.group, rate: r.rate})), {group: '38 adults, 2001', rate: .256}]

// `unit` = what one millimetre is in the unit of the setting.
export function RateFromStudy({setting = 'rate', unit = 1}: {setting?: string; unit?: number}) {
  const rate = Number(useSetting(setting) ?? 0) / unit, known = rates.find(r => Math.abs(r.rate - rate) < 1e-9)
  const items = rates.map(r => ({value: String(r.rate), label: r.group}))
  return (
    <div className="-mt-0.5 mb-1 flex items-center gap-2">
      <span className="flex-1 text-xs text-muted-foreground">Rate from a study</span>
      <Select items={items} value={known ? String(known.rate) : null} onValueChange={value => { if (value) void lab.apply({[setting]: Math.round(Number(value) * unit * 1e6) / 1e6}) }}>
        <Hint text="Sets the speed to the average that a study measured for a group of people" side="top"><SelectTrigger size="sm" className="h-7 max-w-44 text-xs" aria-label="Rate from a study"><SelectValue placeholder="My own" /></SelectTrigger></Hint>
        <SelectContent align="end">{rates.map(r => <SelectItem key={r.group} value={String(r.rate)}>{r.group}<span className="tabular ml-auto pl-3 text-muted-foreground">{r.rate.toFixed(3)}</span></SelectItem>)}</SelectContent>
      </Select>
    </div>
  )
}
