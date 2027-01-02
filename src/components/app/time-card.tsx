// Time is the main control. Drag through it or type an exact time. The track has no last day: it gets longer when you
// reach its end. Everything that happens to the hair on a certain day sits on the same track.
// The round button before it is for real physics. The hair hangs still until somebody switches that on.
import {useEffect, useRef, useState, type PointerEvent, type ReactElement, type ReactNode} from 'react'
import {Slider} from '@base-ui/react/slider'
import {ChevronsRight, ChevronUp, Pause, Play} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'
import {lab, useDay, useLab, useReached, useSettings} from '@/state/lab'
import {pointed} from '@/state/pointer'
import {useGrown} from '@/panels/grown'
import {useSquare} from '@/panels/square'
import {about, lastDay, spanFor, ticksFor} from '@/state/time'
import {CareMarks} from './care'
import {ExactTime} from './exact-time'
import {Hint, patience} from './hint'
import {Retwists} from './retwists'

// Switches real physics on and off, and says which of both it is. On a small screen its word stands under it, like those of the
// tools: a round play button beside the time alone would promise that time runs on.
function Physics({small}: {small: boolean}) {
  const on = useLab(s => s.physics), Icon = on ? Pause : Play
  return (
    <Hint text={on ? 'Switch real physics off, so the hair hangs still' : 'Switch real physics on, then pull the hair'} keys="Space" side="top">
      <button type="button" aria-pressed={on} aria-label="Real physics" onClick={() => void lab.physics()}
        className={cn('group/physics flex shrink-0 items-center text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', small ? 'w-12 flex-col gap-0.5 rounded-2xl' : '-my-1 -ml-1 gap-2.5 rounded-full py-1 pr-3 pl-1 hover:bg-muted')}>
        <span className={cn('grid place-items-center rounded-full transition-colors', small ? 'size-8.5' : 'size-10', on ? 'bg-accent text-primary ring-1 ring-primary/50' : 'bg-primary text-primary-foreground group-hover/physics:bg-primary/85')}>
          <Icon className={cn('fill-current', small ? 'size-4.5' : 'size-5', !on && 'translate-x-px')} strokeWidth={0} aria-hidden />
        </span>
        {small ? <span aria-hidden className={cn('text-[11px] leading-3 font-medium', on ? 'text-primary' : 'text-muted-foreground')}>Physics</span> : (
          <span aria-hidden className="grid w-12">
            <span className="text-[13px] leading-5 font-semibold tracking-tight">Physics</span>
            <span className={cn('text-[11px] leading-4', on ? 'font-medium text-primary group-hover/physics:text-accent-foreground' : 'text-muted-foreground')}>{on ? 'On' : 'Off'}</span>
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
      <TooltipContent side="top" sideOffset={14} className="max-w-64"><span data-main=""><b className="tabular font-semibold">Day {day.toLocaleString('en')}</b> · {about(day)}</span></TooltipContent>
    </Tooltip>
  )
}

// `beside` puts other controls into the card. The track lies next to the date, in a
// row of its own, or nowhere while a card needs the room.
export function TimeCard({beside, track: where = 'beside'}: {beside?: ReactNode; track?: 'beside' | 'below' | 'none'}) {
  const small = !!beside
  const shown = useDay(), settings = useSettings(), applied = useReached()
  const square = useSquare(), grown = useGrown() || square, span = useLab(s => s.span), last = lastDay(settings)
  const [room, setRoom] = useState(500), box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), dragging = useRef(false), stretch = useRef<ReturnType<typeof setInterval>>(undefined)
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
    <section aria-label="Time" className={cn('floating pointer-events-auto w-full min-w-0 rounded-[28px]', !small ? 'px-4 pt-3 pb-2.5' : where === 'below' ? 'px-2.5 pt-2.5 pb-2' : 'p-1.5 pr-2.5')}>
      <div className={cn('flex items-center', small ? 'gap-2' : 'gap-3')}>
        <Physics small={small} />
        <Popover>
          <Hint text="Type an exact day, or watch the hair grow" side="top"><PopoverTrigger render={
            <button type="button" className={cn('group flex items-center gap-1 rounded-2xl bg-secondary py-1 pr-2 pl-3 text-left outline-none hover:bg-secondary/70 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-expanded:bg-accent', !small ? 'w-34 shrink-0' : where === 'beside' ? 'w-32 shrink-0' : 'max-w-34 min-w-0 flex-1')} aria-label={`Day ${shown}. Type an exact time.`}>
              <span className="grid min-w-0 flex-1">
                <span className="tabular truncate text-[17px] leading-5 font-semibold tracking-tight">Day {shown.toLocaleString('en')}</span>
                <span className="tabular truncate text-[11px] leading-4 text-muted-foreground group-aria-expanded:text-accent-foreground">{about(shown)}</span>
              </span>
              <ChevronUp className="size-4 shrink-0 text-muted-foreground max-[359px]:hidden transition-transform group-aria-expanded:rotate-180 group-aria-expanded:text-accent-foreground" aria-hidden />
            </button>} /></Hint>
          <PopoverContent side="top" align="start" sideOffset={16} className="w-80 rounded-3xl p-4" initialFocus={how => how === 'touch' || (field.current ?? true)}><ExactTime field={field} /></PopoverContent>
        </Popover>
        {where === 'beside' && track}
        {small && <div className="ml-auto">{beside}</div>}
        {/* Its place stays free at the start, so the track never moves under the hand. */}
        {!small && (
          <Hint text="A longer track, for later years" side="top">
            <Button variant="ghost" size="icon-sm" className={cn('-mr-2 -ml-1 rounded-full text-muted-foreground', !(span < last && shown > 0) && 'invisible')} onClick={() => lab.widen()} aria-label="Longer track"><ChevronsRight /></Button>
          </Hint>
        )}
      </div>
      {where === 'below' && track}
    </section>
  )
}
