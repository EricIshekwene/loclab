// What goes on beside the picture. The head stays in view and usable. Other hair has its own card, see `loader.tsx`.
import {Button} from '@/components/ui/button'
import {Progress} from '@/components/ui/progress'
import {Spinner} from '@/components/ui/spinner'
import {lab, useCase, useLab} from '@/state/lab'
import {cn} from 'cn'
import {hanging, useLasting} from './loader'
import {useScreen} from './use-screen'

export function ProgressPill() {
  const making = useLab(s => !!s.making), task = useLab(s => s.making ? null : s.task), hairs = useLab(s => s.hairs), growing = useLab(s => s.growing), layer = useLab(s => s.layer), rising = useLab(s => s.rising), laying = useLab(s => s.laying)
  const working = useLasting(!!task, 450), climbing = useLasting(!!rising && !growing && !making, 300), falling = useLasting(!!laying && !growing && !making, 300), filling = useLasting(!task && !growing && !making && layer !== 'guides' && hairs < 1, 700)
  const meeting = useLasting(!!useCase(c => c.settling) && !task && !growing && !making && hairs === 1, 700)
  const text = growing ? 'Growing' : climbing ? 'Growing the locs' : falling ? hanging(laying!.locs) : working ? task!.text : filling ? 'Drawing finer hair' : meeting ? 'Working out where the hairs of the two locs touch' : ''
  // On a small screen the names of the layers stand at the right edge down to the bars.
  const names = useLab(s => s.under !== null), small = useScreen() !== 'wide'
  return (
    <div role="status" aria-live="polite" className={cn('flex h-9 min-w-0 items-end justify-center', names && small && 'mr-40')}>
      {text && (
        <div className="floating pointer-events-auto relative flex h-9 max-w-full animate-in items-center gap-2 overflow-hidden rounded-full pr-4 pl-3 text-xs text-muted-foreground fade-in-0 slide-in-from-bottom-1">
          <Spinner className="size-3.5 text-primary" />
          <span className="truncate">{text}</span>
          {climbing && <Climb {...rising!} />}
          {falling && <Share value={laying!.share} />}
          {!climbing && !falling && !working && filling && <Share value={hairs} />}
          {!climbing && !falling && working && task?.share !== undefined && <Share value={task.share} />}
          {!climbing && working && task?.stop && <Button size="xs" variant="ghost" className="-mr-2" onClick={task.stop} hint="Everything stays as it was before">Cancel</Button>}
          {(growing || climbing) && <Button size="xs" variant="ghost" className="-mr-2" onClick={() => lab.stopHere()} hint="The hair stays on the day it reached">Stop</Button>}
        </div>
      )}
    </div>
  )
}
const Share = ({value}: {value: number}) => <span aria-hidden className="tabular w-8 text-right font-medium text-foreground">{Math.floor(value * 100)}%</span>
// The day that all locs have reached, and a thin line along the lower edge.
function Climb({day, from, to}: {day: number; from: number; to: number}) {
  const last = to.toLocaleString('en')
  return <>
    <span aria-hidden className="tabular text-right font-medium text-foreground" style={{minWidth: `${2 * last.length + 5}ch`}}>day {day.toLocaleString('en')} of {last}</span>
    <Progress value={day} min={from} max={to} aria-label="Growing the locs" getAriaValueText={() => `Day ${day} of ${to}`} className="absolute inset-x-0 bottom-0 *:data-[slot=progress-track]:h-0.5 *:data-[slot=progress-track]:rounded-none" />
  </>
}
