// Where the scissors would go through: a line across the loc under the pointer, and how far from the skin that is. Editors of
// films show a cut like that, a line through the strip with its place beside it (VEED, Zoom, FLORA).
import {useLayoutEffect, useRef} from 'react'
import {lab, useLab} from '@/state/lab'

export function CutLine() {
  const cut = useLab(s => s.cut), line = useRef<HTMLDivElement>(null), tag = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!cut) return
    const put = () => {
      const at = lab.viewer.across(cut.id, cut.at), [bar, name] = [line.current, tag.current]
      if (!bar || !name) return
      bar.style.visibility = name.style.visibility = at?.inside ? '' : 'hidden'
      if (!at) return
      bar.style.width = `${2 * at.half}px`
      bar.style.transform = `translate(${at.x - at.half}px, ${at.y - 1.5}px) rotate(${at.turn}rad)`
      // The tag stands beside the end of the line that points to the right.
      const right = Math.cos(at.turn) < 0 ? -1 : 1, x = at.x + right * Math.cos(at.turn) * (at.half + 8), y = at.y + right * Math.sin(at.turn) * (at.half + 8)
      name.textContent = `${Math.round(at.mm)} mm`
      name.style.transform = `translate(${Math.min(x, lab.viewer.rig.width - 64)}px, ${y}px) translateY(-50%)`
    }
    put()
    return lab.onFrame(() => put)
  }, [cut])
  if (!cut) return null
  return (
    <div aria-hidden data-slot="cut-line" className="pointer-events-none absolute inset-0 overflow-clip group-data-loading/labels:hidden">
      <div ref={line} className="absolute top-0 left-0 h-[3px] rounded-full bg-primary shadow-[0_0_0_1.5px_var(--surface)]" />
      <div ref={tag} className="tabular absolute top-0 left-0 rounded-full bg-card px-2 py-0.5 text-xs font-medium whitespace-nowrap shadow-sm" />
    </div>
  )
}
