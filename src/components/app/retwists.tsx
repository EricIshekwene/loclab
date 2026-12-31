// The retwists of a grown head on the time track. They follow from its habits,
// so the marks can't be dragged: a click tells the rhythm and changes it.
import {useMemo} from 'react'
import {Tornado} from 'lucide-react'
import {Life} from '#lab/hair/life.js'
import {valuesOf} from '#lab/hair/settings.js'
import {Popover, PopoverContent, PopoverTitle, PopoverTrigger} from '@/components/ui/popover'
import {useSetting, useSettings} from '@/state/lab'
import {about} from '@/state/time'
import {SettingRow} from './setting-row'

const every = 'hair.retwistEvery', by = 'hair.retwistBy'

export function Retwists({span, room, place}: {span: number; room: number; place: (day: number) => string}) {
  const settings = useSettings(), seed = settings.seed, weeks = settings[every]
  const days = useMemo(() => new Life({seed: Number(seed), values: valuesOf(settings)}).before(span + 1).retwists as number[], [seed, weeks, span])
  // Marks need room to be hit, dots need room to be told apart.
  const each = room / Math.max(1, days.length)
  if (each >= 26) return days.map(day => <Mark key={day} day={day} left={place(day)} />)
  if (each < 7) return null
  return days.map(day => <span key={day} aria-hidden className="absolute top-0.5 size-1.5 -translate-x-1/2 rounded-full bg-primary/60" style={{left: place(day)}} />)
}

function Mark({day, left}: {day: number; left: string}) {
  const now = Number(useSetting('ageDays') ?? 0)
  return (
    <Popover>
      <PopoverTrigger render={
        <button type="button" style={{left}} aria-label={`Retwist on day ${day}`}
          className="absolute -top-1.5 z-10 grid size-5 -translate-x-1/2 place-items-center rounded-full border border-edge/60 bg-card text-primary outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:border-primary aria-expanded:bg-accent">
          <Tornado className="size-3" aria-hidden />
        </button>} />
      <PopoverContent side="top" sideOffset={10} className="w-80 gap-3 rounded-3xl p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary"><Tornado className="size-4.5" aria-hidden /></span>
          <div className="grid gap-0.5"><PopoverTitle className="font-semibold">Retwist on day {day.toLocaleString('en')}</PopoverTitle>
            <p className="text-xs text-muted-foreground">{about(day)}{day > now ? ', still ahead of the day on screen' : ''}. The days follow from the habit below and are never exactly the same number of weeks apart.</p></div>
        </div>
        <SettingRow name={every} />
        <SettingRow name={by} />
      </PopoverContent>
    </Popover>
  )
}
