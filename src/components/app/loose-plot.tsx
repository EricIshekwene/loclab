// Loose hair at the root of one loc, from the start to the day on screen.
import {useState} from 'react'
import {about} from '@/state/time'

const wide = 296, high = 124, left = 26, right = 8, bottom = 20, letter = 5.4

export function LoosePlot({points, events}: {points: [number, number][]; events: {day: number; name: string}[]}) {
  const [at, setAt] = useState<number | null>(null)
  const last = points.at(-1)!, days = Math.max(1, last[0]), most = Math.max(...points.map(p => p[1])), ceiling = Math.max(5, Math.ceil(most / 5) * 5)
  const x = (day: number) => left + (wide - left - right) * day / days
  // Names that would meet stand in rows of their own.
  const ends: number[] = [], names = events.filter(e => e.day <= days).sort((a, b) => a.day - b.day).map(({day, name}) => {
    const size = letter * name.length, at = Math.min(wide - right - size, Math.max(left, x(day) - size / 2)), free = ends.findIndex(end => end + 8 < at), row = free < 0 ? ends.length : free
    ends[row] = at + size
    return {day, name, at, row}
  }), top = 5 + 11 * ends.length
  const y = (value: number) => high - bottom - (high - top - bottom) * value / ceiling
  const near = at === null ? null : points.reduce((best, p) => Math.abs(p[0] - at) <= Math.abs(best[0] - at) ? p : best)
  const shown = near ?? last, ticks = days < 3 ? [0, days] : [0, Math.round(days / 2), days]
  return (
    <figure className="grid gap-1">
      <figcaption className="tabular flex items-baseline text-xs text-muted-foreground"><span className="flex-1">Loose hair, mm</span><span><b className="font-semibold text-foreground">{shown[1].toFixed(1)}</b> on day {shown[0].toLocaleString('en')}</span></figcaption>
      <svg viewBox={`0 0 ${wide} ${high}`} className="w-full touch-pan-y text-[11px]" role="img"
        aria-label={`Loose hair grows from ${points[0][1].toFixed(1)} mm at the start to ${last[1].toFixed(1)} mm on day ${last[0]}.`}
        onPointerMove={e => { const box = e.currentTarget.getBoundingClientRect(); setAt(((e.clientX - box.left) / box.width * wide - left) / (wide - left - right) * days) }} onPointerLeave={() => setAt(null)}>
        {[0, ceiling / 2, ceiling].map(v => (
          <g key={v}><line x1={left} x2={wide - right} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={left - 6} y={y(v) + 3} textAnchor="end" fill="var(--quiet)">{v}</text></g>
        ))}
        {ticks.map((day, i) => <text key={i} x={x(day)} y={high - 5} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'} fill="var(--quiet)">{i === 0 ? 'Start' : 'Day ' + day.toLocaleString('en')}</text>)}
        {names.map(({day, name, at, row}) => (
          <g key={name}><line x1={x(day)} x2={x(day)} y1={11 * row + 12} y2={high - bottom} stroke="var(--edge)" strokeDasharray="2 3" /><text x={at} y={11 * row + 9} fill="var(--quiet)">{name}</text></g>
        ))}
        <polyline points={points.map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} fill="none" stroke="var(--dark-orange)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {near && <line x1={x(near[0])} x2={x(near[0])} y1={top} y2={high - bottom} stroke="var(--ink)" strokeOpacity=".35" />}
        <circle cx={x(shown[0])} cy={y(shown[1])} r="4.5" fill="var(--dark-orange)" stroke="var(--surface)" strokeWidth="2" />
      </svg>
      <span className="sr-only">{about(last[0])}</span>
    </figure>
  )
}
