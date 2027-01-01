// How large things are: a line of a round length in the middle of the view. It
// belongs to the floor grid and to the view without perspective.
import {useEffect, useState} from 'react'
import {cn} from 'cn'
import {lab, useCase, useLab} from '@/state/lab'

const lengths = [1, 2, 5, 10, 20, 50, 100]
export function ScaleBar({className}: {className?: string}) {
  const grid = useLab(s => s.grid), flat = useLab(s => s.flat), floor = !useCase(c => c.settings.patch), on = grid || flat, [size, setSize] = useState({mm: 10, wide: 60, lines: 10})
  useEffect(() => {
    if (!on) return
    const read = () => {
      const density = lab.viewer.rig.density(), mm = lengths.find(l => l * density >= 56) ?? 100, next = {mm, wide: Math.round(mm * density), lines: lab.viewer.floor.spacing(density)}
      return () => setSize(now => now.mm === next.mm && now.wide === next.wide && now.lines === next.lines ? now : next)
    }
    read()()
    return lab.onFrame(read)
  }, [on])
  if (!on) return null
  return (
    <div className={cn('grid w-fit gap-1 text-xs', className)} role="img" aria-label={`Scale: the line is ${size.mm} mm long ${flat ? 'everywhere' : 'in the middle of the view'}`}>
      <span className="tabular font-medium">{size.mm} mm</span>
      <span aria-hidden className="h-1.5 border-x-[1.5px] border-b-[1.5px] border-foreground" style={{width: size.wide}} />
      {grid && floor && <span className="tabular text-[11px] text-muted-foreground">Floor lines: {size.lines} mm</span>}
    </div>
  )
}
