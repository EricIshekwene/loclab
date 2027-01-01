// What the simulator is busy with. The head stays in view and usable.
import {useEffect, useState} from 'react'
import {Button} from '@/components/ui/button'
import {Progress} from '@/components/ui/progress'
import {Spinner} from '@/components/ui/spinner'
import {lab, useCase, useLab} from '@/state/lab'

// True once something has lasted long enough to be worth a word.
function useLasting(on: boolean, after: number) {
  const [lasting, setLasting] = useState(false)
  useEffect(() => {
    if (!on) { setLasting(false); return }
    const timer = setTimeout(() => setLasting(true), after)
    return () => clearTimeout(timer)
  }, [on, after])
  return on && lasting
}

export function ProgressPill() {
  const task = useLab(s => s.task), shapes = useLab(s => s.shapes), hairs = useLab(s => s.hairs), growing = useLab(s => s.growing), layer = useLab(s => s.layer), rising = useLab(s => s.rising)
  // At the very start there is nothing else to look at, so the word comes at once.
  const opened = !!useCase(c => c.kind), working = useLasting(!!task, opened ? 450 : 0), climbing = useLasting(!!rising && !growing, 300), filling = useLasting(!task && !growing && layer !== 'guides' && hairs < 1, 700)
  const meeting = useLasting(!!useCase(c => c.settling) && !task && !growing && hairs === 1, 700)
  const text = growing ? 'Growing. The single hairs follow when it stops.' : climbing ? 'Growing the locs' : working ? task!.text : filling ? shapes < 1 ? 'Shaping the locs' : 'Adding the single hairs'
    : meeting ? 'Working out where the hairs of the two locs touch' : ''
  return (
    <div role="status" aria-live="polite" className="flex h-9 items-end justify-center">
      {text && (
        <div className="floating pointer-events-auto relative flex h-9 animate-in items-center gap-2 overflow-hidden rounded-full pr-4 pl-3 text-xs text-muted-foreground fade-in-0 slide-in-from-bottom-1">
          <Spinner className="size-3.5 text-primary" />
          <span>{text}</span>
          {climbing && <Climb {...rising!} />}
          {!climbing && !working && filling && shapes === 1 && <Share value={hairs} />}
          {!climbing && working && task?.share !== undefined && <Share value={task.share} />}
          {!climbing && working && task?.stop && <Button size="xs" variant="ghost" className="-mr-2" onClick={task.stop}>Cancel</Button>}
          {(growing || climbing) && <Button size="xs" variant="ghost" className="-mr-2" onClick={() => lab.stopHere()}>Stop</Button>}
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
