// Time is the main control. Drag through it or type an exact time. The track has no last day: it gets longer when you
// reach its end. Everything that happens to the hair on a certain day sits on the same track.
// The round button before it is for real physics. The hair hangs still until somebody switches that on.
import {useEffect, useRef, useState, type PointerEvent, type ReactElement, type ReactNode} from 'react'
import {Slider} from '@base-ui/react/slider'
import {ChevronsRight, Pause, Play} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'
import {lab, useLab, useSetting, useSettings} from '@/state/lab'
import {pointed} from '@/state/pointer'
import {useGrown} from '@/panels/grown'
import {useSquare} from '@/panels/square'
import {about, lastDay, spanFor, ticksFor} from '@/state/time'
import {CareMarks} from './care'
import {ExactTime} from './exact-time'
import {Hint, patience} from './hint'
import {Retwists} from './retwists'

// Switches real physics on and off, and says which of both it is.
function Physics({named}: {named: boolean}) {
  const on = useLab(s => s.physics), Icon = on ? Pause : Play
  return (
    <Hint text={on ? 'Switch real physics off. The hair swings back and hangs still.' : 'Switch real physics on. Then you can pull the hair and turn the head, and the hair swings and falls by its own weight.'} keys="Space" side="top">
      <button type="button" aria-pressed={on} aria-label="Real physics" onClick={() => void lab.physics()}
        className={cn('group/physics flex shrink-0 items-center rounded-full text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', named && '-my-1 -ml-1 gap-2.5 py-1 pr-3 pl-1 hover:bg-muted')}>
        <span className={cn('grid size-10 place-items-center rounded-full transition-colors', on ? 'bg-accent text-primary ring-1 ring-primary/50' : 'bg-primary text-primary-foreground group-hover/physics:bg-primary/85')}>
          <Icon className={cn('size-5 fill-current', !on && 'translate-x-px')} strokeWidth={0} aria-hidden />
        </span>
        {named && (
          <span aria-hidden className="grid w-12">
            <span className="text-[13px] leading-5 font-semibold tracking-tight">Physics</span>
            <span className={cn('text-[11px] leading-4', on ? 'font-medium text-primary' : 'text-muted-foreground')}>{on ? 'On' : 'Off'}</span>
          </span>
        )}
      </button>
    </Hint>
  )
}

// The day under the pointer, before one goes there.
function DayUnder({span, last, children}: {span: number; last: number; children: ReactElement}) {
  const [day, setDay] = useState(0), [open, setOpen] = useState(false), follow = (e: PointerEvent<HTMLElement>) => { const {left, width} = e.currentTarget.getBoundingClientRect(); setDay(Math.min(last, Math.max(0, Math.round((e.clientX - left) / width * span)))) }
  return (
    // It is about the place under the mouse, so it says nothing to somebody who uses the keys.
    <Tooltip trackCursorAxis="x" open={open} onOpenChange={(next, {reason}) => setOpen(next && reason === 'trigger-hover' && pointed(patience))}>
      <TooltipTrigger data-hint="" render={children} onPointerMove={follow} onKeyDownCapture={() => setOpen(false)} />
      <TooltipContent side="top" sideOffset={14} className="max-w-64"><span><b className="tabular font-semibold">Day {day.toLocaleString('en')}</b> · {about(day)}. Press to let the hair grow to this day, or drag.</span></TooltipContent>
    </Tooltip>
  )
}

// `beside` puts other controls into the card. The track lies next to the date, in a
// row of its own, or nowhere while a card needs the room.
export function TimeCard({beside, track: where = 'beside'}: {beside?: ReactNode; track?: 'beside' | 'below' | 'none'}) {
  const small = !!beside
  const shown = Number(useSetting('ageDays') ?? 0), settings = useSettings(), applied = Number(settings.ageDays ?? 0)
  const square = useSquare(), grown = useGrown() || square, span = useLab(s => s.span), last = lastDay(settings)
  const [room, setRoom] = useState(500), box = useRef<HTMLDivElement>(null), dragging = useRef(false), stretch = useRef<ReturnType<typeof setInterval>>(undefined)
  useEffect(() => {
    if (!box.current) return
    const watch = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width))
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [where])
  // Holding the thumb at the end makes the track longer.
  const atEnd = (day: number) => {
    if (dragging.current && day >= span * .995 && span < last) stretch.current ??= setInterval(() => lab.widen(), 520)
    else { clearInterval(stretch.current); stretch.current = undefined }
  }
  useEffect(() => () => clearInterval(stretch.current), [])
  const place = (day: number) => Math.min(100, day / span * 100) + '%'
  const ticks = ticksFor(span, room), future = Math.max(shown, applied) > applied

  const track = (
    <div ref={box} className={cn('relative min-w-0 flex-1 pt-3 pb-4', where === 'below' && 'mx-1.5 mt-2.5 [@media(max-height:600px)]:mt-0')}>
      {/* Habits go by the clock. What is done on one certain day stands over them. */}
      {grown && !square && <Retwists span={span} room={room} place={place} />}
      <CareMarks span={span} room={room} place={place} />
      <Slider.Root
        value={Math.min(shown, span)} min={0} max={span} step={1} largeStep={Math.max(1, Math.round(span / 24))}
        onValueChange={(value, {reason}) => {
          const day = Math.min(value as number, last)
          lab.stopGrowing(false)
          dragging.current = reason === 'drag' || reason === 'track-press'
          if (day !== shown) lab.preview({ageDays: day})
          atEnd(day)
        }}
        onValueCommitted={value => {
          dragging.current = false; atEnd(0)
          const day = Math.min(value as number, last)
          void lab.apply({ageDays: day})
          if (day > span * .985) lab.setSpan(spanFor(day))
        }}
      >
        <DayUnder span={span} last={last}><Slider.Control className="flex h-6 w-full touch-none items-center select-none pointer-coarse:h-9">
          <Slider.Track className="relative h-1 w-full rounded-full bg-line">
            {/* Filled up to the day that is on the head. Lighter up to where you are going. */}
            {future && <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{width: place(shown)}} />}
            <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{width: place(Math.min(applied, shown))}} />
            <Slider.Thumb
              aria-label="Time" getAriaValueText={(_, value) => `Day ${value}, ${about(value)}`}
              className="block size-4 rounded-full border border-primary bg-card shadow-xs ring-ring/30 transition-[box-shadow] outline-none after:absolute after:-inset-2 hover:ring-4 active:ring-6 has-focus-visible:ring-4 has-focus-visible:ring-ring/50 pointer-coarse:size-5"
            />
          </Slider.Track>
        </Slider.Control></DayUnder>
      </Slider.Root>
      <div aria-hidden className="tabular absolute inset-x-0 bottom-0 h-3.5 text-[11px] leading-3.5 text-muted-foreground">
        <span className="absolute left-0">0</span>
        {ticks.map(tick => <span key={tick.day} className="absolute -translate-x-1/2 whitespace-nowrap" style={{left: place(tick.day)}}>{tick.text}</span>)}
      </div>
    </div>
  )
  return (
    <section aria-label="Time" className={cn('floating pointer-events-auto w-full rounded-[28px]', !small ? 'px-4 pt-3 pb-2.5' : where === 'below' ? 'px-2.5 pt-2.5 pb-2' : 'p-1.5 pr-2.5')}>
      <div className="flex items-center gap-3">
        <Physics named={!small} />
        <Popover>
          <Hint text="Type an exact time, go to a usual day, or watch the hair grow" side="top"><PopoverTrigger render={
            <button type="button" className={cn('group -mx-1 grid rounded-2xl px-2 py-1 text-left outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:bg-accent', where === 'none' ? 'min-w-0 flex-1' : 'w-29 shrink-0')} aria-label={`Day ${shown}. Type an exact time.`}>
              <span className="tabular truncate text-[17px] leading-5 font-semibold tracking-tight">Day {shown.toLocaleString('en')}</span>
              <span className="tabular truncate text-[11px] leading-4 text-muted-foreground group-aria-expanded:text-accent-foreground">{about(shown)}</span>
            </button>} /></Hint>
          <PopoverContent side="top" align="start" sideOffset={16} className="w-80 rounded-3xl p-4"><ExactTime /></PopoverContent>
        </Popover>
        {where === 'beside' && track}
        {small && <div className="ml-auto">{beside}</div>}
        {/* Its place stays free at the start, so the track never moves under the hand. */}
        {!small && (
          <Hint text="A longer track, so that you can go on to later years" side="top">
            <Button variant="ghost" size="icon-sm" className={cn('-mr-2 -ml-1 rounded-full text-muted-foreground', !(span < last && shown > 0) && 'invisible')} onClick={() => lab.widen()} aria-label="Longer track"><ChevronsRight /></Button>
          </Hint>
        )}
      </div>
      {where === 'below' && track}
    </section>
  )
}
