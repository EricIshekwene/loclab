// What the simulator is busy with. The head stays in view and usable.
import {useEffect, useState} from 'react'
import {Button} from '@/components/ui/button'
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
  const task = useLab(s => s.task), shapes = useLab(s => s.shapes), hairs = useLab(s => s.hairs), growing = useLab(s => s.growing), layer = useLab(s => s.layer)
  const working = useLasting(!!task, 450), filling = useLasting(!task && !growing && layer !== 'guides' && hairs < 1, 700)
  const meeting = useLasting(!!useCase(c => c.settling) && !task && !growing && hairs === 1, 700)
  const text = growing ? 'Growing. The single hairs follow when it stops.' : working ? task!.text : filling ? shapes < 1 ? 'Shaping the locs' : 'Adding the single hairs' : meeting ? 'Working out where the hairs of the two locs touch' : ''
  return (
    <div role="status" aria-live="polite" className="flex h-9 items-end justify-center">
      {text && (
        <div className="floating pointer-events-auto flex h-9 animate-in items-center gap-2 rounded-full pr-4 pl-3 text-xs text-muted-foreground fade-in-0 slide-in-from-bottom-1">
          <Spinner className="size-3.5 text-primary" />
          <span>{text}</span>
          {!working && filling && shapes === 1 && <Share value={hairs} />}
          {working && task?.share !== undefined && <Share value={task.share} />}
          {working && task?.stop && <Button size="xs" variant="ghost" className="-mr-2" onClick={task.stop}>Cancel</Button>}
          {growing && <Button size="xs" variant="ghost" className="-mr-2" onClick={() => lab.stopGrowing()}>Stop</Button>}
        </div>
      )}
    </div>
  )
}
const Share = ({value}: {value: number}) => <span className="tabular w-8 text-right font-medium text-foreground">{Math.floor(value * 100)}%</span>
