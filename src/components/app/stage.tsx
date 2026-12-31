// The canvas behind everything, and the keys that work on it.
import {useEffect, useRef} from 'react'
import {lab, useCase, useLab} from '@/state/lab'
import type {Settings, Workspace} from '@/sim/protocol'

export function Stage({workspace, change, ready}: {workspace: Workspace; change?: Settings; ready(): void}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const locs = useCase(c => c.settings.count), crop = useCase(c => !!c.settings.patch), day = useCase(c => c.settings.ageDays), broken = useLab(s => s.broken)
  useEffect(() => { lab.start(canvas.current!, workspace, change); ready() }, [])
  return (
    <div className="absolute inset-0">
      <canvas ref={canvas} tabIndex={0} role="img" className="size-full touch-none outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--ring)]"
        aria-label={`3D view of ${crop ? 'two locs' : `a head with ${locs ?? ''} locs`} on day ${day ?? 0}. Arrow keys turn it, plus and minus zoom.`} />
      {broken && <p role="alert" className="floating absolute top-24 left-1/2 max-w-md -translate-x-1/2 rounded-2xl px-4 py-3 text-sm text-destructive">{broken}</p>}
    </div>
  )
}
