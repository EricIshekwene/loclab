// The canvas behind everything, and the keys that work on it.
import {useEffect, useRef} from 'react'
import {Button} from '@/components/ui/button'
import {saveCase} from '@/state/files'
import {lab, useCase, useLab} from '@/state/lab'
import type {Start} from '@/state/links'

export function Stage({workspace, change, trials, ready}: Start & {ready(): void}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const locs = useCase(c => c.settings.count), crop = useCase(c => !!c.settings.patch), day = useCase(c => c.settings.ageDays), plot = useCase(c => c.plot), broken = useLab(s => s.broken)
  useEffect(() => {
    if (!lab.start(canvas.current!, workspace, change)) return
    ready()
    if (trials) void lab.call('setScope', 'growth').then(() => lab.act('Making twelve trials', 'buildPlan', 'growth'))
  }, [])
  return (
    <div className="absolute inset-0">
      <canvas ref={canvas} tabIndex={0} role="img" className="size-full touch-none outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--ring)]"
        aria-label={`3D view of ${plot ? `${plot.sideMm} by ${plot.sideMm} mm of scalp with ${plot.hairs} single hairs` : crop ? 'two locs' : `a head with ${locs ?? ''} locs`} on day ${day ?? 0}. Arrow keys turn it, plus and minus zoom.`} />
      {broken && (
        <div role="alert" className="floating absolute top-1/2 left-1/2 grid w-[min(23rem,calc(100vw-2rem))] -translate-1/2 gap-3 rounded-3xl p-5 text-sm leading-relaxed">
          <p>{broken}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => location.reload()}>Reload the page</Button>
            {locs !== undefined && <Button size="sm" variant="secondary" onClick={() => void saveCase()}>Save this case first</Button>}
          </div>
        </div>
      )}
    </div>
  )
}
