// One event on the time track: a mark that opens its day and its options.
import {Trash2} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {Label} from '@/components/ui/label'
import {NumberField, NumberFieldInput} from '@/components/ui/number-field'
import {Popover, PopoverContent, PopoverTitle, PopoverTrigger} from '@/components/ui/popover'
import {kindOf, moved, removed, type CareEvent} from '@/state/events'
import {lab, useCase} from '@/state/lab'
import {about} from '@/state/time'
import {SettingRow} from './setting-row'

export function EventEditor({event, left, hidden}: {event: CareEvent; left: string; hidden: boolean}) {
  const kind = kindOf(event.kind)
  if (!kind || hidden) return null
  const Icon = kind.icon
  return (
    <Popover>
      <PopoverTrigger render={
        <button type="button" style={{left}} aria-label={`${kind.name} on day ${event.day}`}
          className={cn('absolute -top-2 z-10 grid size-6 -translate-x-1/2 place-items-center rounded-full border border-edge/60 bg-card text-primary outline-none',
            'hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:border-primary aria-expanded:bg-accent')}>
          <Icon className="size-3.5" aria-hidden />
        </button>} />
      <PopoverContent side="top" sideOffset={10} className="w-80 gap-3 rounded-3xl p-4">
        <EventFields event={event} />
      </PopoverContent>
    </Popover>
  )
}

export function EventFields({event, title = true}: {event: CareEvent; title?: boolean}) {
  const kind = kindOf(event.kind)!, now = Number(useCase(c => c.settings.ageDays) ?? 0), Icon = kind.icon
  const set = (day: number | null) => { if (day !== null && day !== event.day) void lab.apply(moved(event, Math.max(0, Math.round(day)))) }
  return (
    <div className="grid gap-3">
      {title && (
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary"><Icon className="size-4.5" aria-hidden /></span>
          <div className="grid gap-0.5"><PopoverTitle className="font-semibold">{kind.name}</PopoverTitle><p className="text-xs text-muted-foreground">{kind.help}</p></div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Label htmlFor={'day-' + event.id} className="flex-1 font-normal">On day</Label>
        <NumberField id={'day-' + event.id} value={event.day} min={0} step={1} largeStep={30} onValueCommitted={set} className="w-24"><NumberFieldInput className="h-8 text-right" /></NumberField>
        <Button variant="ghost" size="icon-sm" onClick={() => void lab.apply(removed(event))} aria-label={'Remove ' + kind.name.toLowerCase()}><Trash2 /></Button>
      </div>
      <p className="tabular -mt-2 text-xs text-muted-foreground">
        {about(event.day)}{event.day > now ? ' · still ahead of the day on screen' : event.day === now ? ' · today' : ` · ${(now - event.day).toLocaleString('en')} days before the day on screen`}
      </p>
      {kind.options.map(key => <SettingRow key={key} name={key} />)}
    </div>
  )
}
