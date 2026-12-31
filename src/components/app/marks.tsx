// Small drawings that belong to LocLab.
import type {SVGProps} from 'react'

// One loc, growing from its root.
export function Logo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 28 28" fill="none" aria-hidden {...props}>
      <circle cx="14" cy="14" r="14" fill="var(--orange)" />
      <path d="M14 5.2c3.4 1.5 3.4 3.8 0 5.3s-3.4 3.8 0 5.3 3.4 3.8 0 5.3" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M14 5.2c-3.4 1.5-3.4 3.8 0 5.3s3.4 3.8 0 5.3-3.4 3.8 0 5.3" stroke="#fff" strokeOpacity=".55" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

// The five stages of a loc: first coils, then a tighter and longer shaft.
const shapes = [
  {end: 21, wide: 5.2, turns: 3, core: 0}, {end: 26, wide: 5, turns: 4, core: .25}, {end: 32, wide: 4.6, turns: 5, core: .5},
  {end: 38, wide: 4.2, turns: 7, core: .8}, {end: 44, wide: 4.4, turns: 8, core: 1},
]
export function StageMark({stage, ...props}: {stage: number} & SVGProps<SVGSVGElement>) {
  const {end, wide, turns, core} = shapes[stage], start = 5, step = (end - start) / turns
  let coil = `M12 ${start}`
  for (let i = 0; i < turns; i++) {
    const y = start + i * step, side = i % 2 ? -1 : 1
    coil += ` C${12 + side * wide} ${y + step * .15} ${12 + side * wide} ${y + step * .85} 12 ${y + step}`
  }
  return (
    <svg viewBox="0 0 24 48" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden {...props}>
      <path d="M4 4.5h16" strokeWidth="1.4" opacity=".45" />
      {core > 0 && <path d={`M12 ${start + 3}V${end - 1}`} strokeWidth={wide * 1.5} opacity={.12 + .2 * core} />}
      <path d={coil} strokeWidth="1.7" />
      <path d={coil} strokeWidth="1.7" transform={`matrix(-1 0 0 1 24 0)`} opacity={.35 + .4 * core} />
    </svg>
  )
}
