// The canvas behind everything, and the keys that work on it.
import {useEffect, useMemo, useRef} from 'react'
import {Button} from '@/components/ui/button'
import {Tooltip, TooltipContent} from '@/components/ui/tooltip'
import {saveCase} from '@/state/files'
import {lab, useCase, useLab} from '@/state/lab'
import type {Start} from '@/state/links'
import {Words} from './hint'
import {Loader} from './loader'

export function Stage({workspace, change, trials, loading, ready}: Start & {loading: boolean; ready(): void}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const locs = useCase(c => c.sections.length - c.short), crop = useCase(c => !!c.settings.patch), day = useCase(c => c.settings.ageDays), plot = useCase(c => c.plot)
  useEffect(() => {
    if (!lab.start(canvas.current!, workspace, change)) return
    ready()
    if (trials) void lab.call('setScope', 'growth').then(() => lab.act('Making twelve trials', 'buildPlan', 'growth', lab.anyHead()))
  }, [])
  useEffect(() => lab.viewer?.blur(loading), [loading])
  return (
    <div className="absolute inset-0">
      <canvas ref={canvas} tabIndex={0} role="img" aria-busy={loading} className="size-full touch-none object-cover outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--ring)]"
        aria-label={`3D view of ${plot ? `${plot.sideMm} by ${plot.sideMm} mm of scalp with ${plot.hairs} single hairs` : crop ? 'two locs' : `a head with ${locs ?? ''} locs`} on day ${day ?? 0}. Arrow keys turn it, plus and minus zoom.`} />
      {loading && <Loader />}
      <CutHint />
    </div>
  )
}

// The cut side of a piece of scalp is part of the picture, so it has no button that could say what a click there does.
function CutHint() {
  const over = useLab(s => s.over), last = useRef(over)
  if (over) last.current = over
  const anchor = useMemo(() => ({getBoundingClientRect: () => new DOMRect(last.current?.x ?? 0, last.current?.y ?? 0, 0, 0)}), [over])
  return <Tooltip open={!!over}><TooltipContent side="top" sideOffset={14} anchor={anchor}><Words text="Click to name these layers" /></TooltipContent></Tooltip>
}

// Nothing can be drawn. This lies over the cards, because on a phone they take the same place.
export function Trouble() {
  const broken = useLab(s => s.broken), kept = useLab(s => s.kept), saved = useCase(c => c.settings.count !== undefined)
  return broken && (
    <div role="alert" className="floating pointer-events-auto absolute top-1/2 left-1/2 grid w-[min(23rem,calc(100vw-2rem))] -translate-1/2 gap-3 rounded-3xl p-5 text-sm leading-relaxed">
      <p>{broken}</p>
      {saved && <p className="text-muted-foreground">{kept ? 'Your case is kept. It comes back when you reload the page.' : lab.client?.alive ? 'This browser can’t keep your case. Save it before you reload.' : 'This browser can’t keep your case, so it will not come back.'}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => location.reload()}>Reload the page</Button>
        {saved && lab.client?.alive && <Button size="sm" variant="secondary" onClick={() => void saveCase()}>Save this case first</Button>}
      </div>
    </div>
  )
}
