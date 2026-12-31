// The chosen loc says what it is, right where it is on the head.
import {useEffect, useRef} from 'react'
import {ChevronRight, X, ZoomIn} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {lab, useCase, useLab} from '@/state/lab'
import {Hint} from './hint'

export function Callout() {
  const id = useCase(c => c.selected) ?? '', details = useLab(s => s.details), growth = useCase(c => c.growth.find(g => g.id === c.selected)), settings = useCase(c => c.settings)
  const card = useRef<HTMLDivElement>(null), line = useRef<SVGPolylineElement>(null), dot = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!id) return
    const place = () => {
      const loc = lab.viewer.hair.find(id), box = card.current
      if (!loc || !box) return
      // Where it was clicked, or a third along the loc.
      const n = loc.live.length / 3, at = Math.min(n - 1, Math.max(0, lab.state.held || (n - 1) * .35)), k = Math.floor(at), t = at - k, m = Math.min(n - 1, k + 1)
      const spot = lab.viewer.locate([0, 1, 2].map(i => loc.live[3 * k + i] * (1 - t) + loc.live[3 * m + i] * t))
      const {width, height} = lab.viewer.rig, {insets} = lab.viewer.rig, w = box.offsetWidth, h = box.offsetHeight, gap = 34
      const right = spot.x + gap + w < width - insets.right - 12, x = right ? spot.x + gap : Math.max(insets.left + 12, spot.x - gap - w)
      const y = Math.min(height - insets.bottom - h - 8, Math.max(insets.top + 8, spot.y - h / 2)), seen = spot.inside
      box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      box.style.visibility = seen ? 'visible' : 'hidden'
      const edge = right ? x : x + w
      line.current?.setAttribute('points', seen ? `${spot.x.toFixed(1)},${spot.y.toFixed(1)} ${(edge + (right ? -10 : 10)).toFixed(1)},${(y + h / 2).toFixed(1)} ${edge.toFixed(1)},${(y + h / 2).toFixed(1)}` : '')
      if (dot.current) { dot.current.style.transform = `translate(-50%, -50%) translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`; dot.current.style.visibility = seen ? 'visible' : 'hidden' }
    }
    place()
    return lab.onFrame(place)
  }, [id])
  if (!id) return null
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg className="absolute inset-0 size-full" aria-hidden><polyline ref={line} fill="none" stroke="var(--primary)" strokeWidth="1.25" /></svg>
      <span ref={dot} className="absolute top-0 left-0 size-3 rounded-full border-2 border-card bg-primary shadow-sm" aria-hidden />
      <div ref={card} role="group" aria-label={'Loc ' + id} className="floating pointer-events-auto absolute top-0 left-0 flex items-center gap-1 rounded-[22px] py-1.5 pr-1.5 pl-4">
        <div className="mr-1 grid">
          <span className="text-sm leading-5 font-semibold whitespace-nowrap">Loc {id}</span>
          <span className="tabular text-xs leading-4 whitespace-nowrap text-muted-foreground">{growth ? `${Math.round(growth.length)} mm` : ''}{settings && Number(settings.ageDays) > 0 && growth ? ` · ${growth.loose.toFixed(1)} mm loose` : ' · drag it to pull'}</span>
        </div>
        <Hint text="Closer to its root" side="top"><Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => lab.viewer.focus(id, true)} aria-label="Zoom to the root"><ZoomIn /></Button></Hint>
        <Button variant="secondary" size="sm" className="rounded-full pr-2" aria-expanded={details} onClick={() => lab.store.set({details: !details})}>Details<ChevronRight /></Button>
        <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => lab.leave()} aria-label="Let go of this loc"><X /></Button>
      </div>
    </div>
  )
}
