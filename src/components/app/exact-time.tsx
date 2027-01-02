// Type a time in any unit. The case stores whole days.
import {useState, type RefObject} from 'react'
import {CalendarPlus, Sprout} from 'lucide-react'
import {durationAmount, resolveDuration} from '#lab/duration.js'
import {Button} from '@/components/ui/button'
import {NumberField} from '@/components/ui/number-field'
import {PopoverClose, PopoverTitle} from '@/components/ui/popover'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {useSquare} from '@/panels/square'
import {openKinds} from '@/state/events'
import {lab, useDay, useSettings} from '@/state/lab'
import {about, checkpoints, inWords, lastDay, spanFor} from '@/state/time'
import {readTime, type TimeUnit as Unit} from '@/state/typed'
import {Hint} from './hint'
import {Said} from './setting-row'

const units: {value: Unit; label: string}[] = [{value: 'days', label: 'days'}, {value: 'weeks', label: 'weeks'}, {value: 'months', label: 'months'}, {value: 'years', label: 'years'}]
export const goTo = (days: number) => { lab.stopGrowing(false); if (days > lab.state.span * .985) lab.setSpan(spanFor(days)); void lab.apply({ageDays: days}) }

// Most people who open it want to see the hair grow, so that stands first. The keys go to the field all the same.
export function ExactTime({field}: {field: RefObject<HTMLInputElement | null>}) {
  const now = useDay(), settings = useSettings(), most = lastDay(settings), cared = openKinds(settings, useSquare()).length > 0
  const [unit, setUnit] = useState<Unit>('days'), [typed, setTyped] = useState<number | null>(null), [said, say] = useState('')
  const amount = typed ?? durationAmount(now, unit, most), {days, error} = resolveDuration(amount, unit, most)
  const go = (n: number) => { setTyped(null); say(''); goTo(n) }
  // "4 weeks" chooses the unit as well.
  const read = (text: string) => { const time = readTime(text); if (time) setUnit(time.unit); return time && time.amount }
  return (
    <form className="grid gap-3" onSubmit={e => { e.preventDefault(); if (days !== undefined) go(days) }}>
      <PopoverClose render={<Button type="button" className="h-10 bg-accent text-accent-foreground hover:bg-accent/70" onClick={() => void lab.grow()} hint="Time runs on until you stop it"><Sprout className="text-primary" />Watch the hair grow</Button>} />
      <PopoverTitle className="mt-1 font-semibold">Go to an exact time</PopoverTitle>
      <div className="flex gap-2">
        <NumberField ref={field} value={amount} min={0} step={unit === 'days' ? 1 : .5} digits={3} read={read} typing={setTyped} set={setTyped} say={say} className="flex-1 rounded-4xl" aria-label="Time" aria-invalid={!!error} data-hint="beside" autoFocus />
        <Select items={units} value={unit} onValueChange={value => setUnit(value as Unit)}>
          <Hint text="Days, weeks, months or years" side="top"><SelectTrigger className="w-28" aria-label="Unit"><SelectValue /></SelectTrigger></Hint>
          <SelectContent>{units.map(u => <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>)}</SelectContent>
        </Select>
        <PopoverClose render={<Button type="submit" disabled={days === undefined} hint="The hair grows to this time" why="Type a time first">Go</Button>} />
      </div>
      <Said text={said} />
      <p className="tabular text-xs text-muted-foreground" role={error ? 'alert' : undefined}>
        {error ? <span className="text-destructive">{error}</span> : unit === 'days' ? about(days!) : `Day ${days!.toLocaleString('en')}. A month is 365.2425 ÷ 12 days here.`}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {[0, ...checkpoints].map(day => (
          <PopoverClose key={day} render={<Button type="button" size="xs" variant="secondary" aria-pressed={day === now} className="aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={() => go(day)} hint={day === 0 ? 'Day 0, before anything has grown' : `Day ${day.toLocaleString('en')}`}>
            {day > 0 && day < 60 ? `${day} days` : inWords(day)}
          </Button>} />
        ))}
      </div>
      {cared && <PopoverClose render={<Button type="button" variant="secondary" size="sm" disabled={days === undefined} onClick={() => lab.plan('', days)} hint="Choose what is done on this day" why="Type a time first"><CalendarPlus className="text-primary" />Add care on this day…</Button>} />}
      {now > 0 && <p className="text-xs text-muted-foreground">Locking and shared roots are estimates of the model. Long times have not been checked against real hair.</p>}
    </form>
  )
}
