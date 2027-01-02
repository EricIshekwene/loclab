// What the scalp is made of, beside the picture of its cut face: a name for every
// layer from the skin to the bone, and a line from each name to the layer itself.
import {useEffect, useMemo, useRef, useState} from 'react'
import {X} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {lab, useCase, useLab} from '@/state/lab'
import type {Label} from '@/viewer/scalp.worker'
import {SwitchRow} from './switch-row'
import {useScreen, type Screen} from './use-screen'

// Only a whole head can be cut open. Without the other locs around them two locs stand on a cut piece as well.
export function useWhole() {
  const head = useLab(s => s.workspace === 'head'), patch = useCase(c => c.settings.patch)
  return head && !patch
}
const thick = (mm: number) => `${Number(mm.toPrecision(2))} mm`

export function Layers({screen}: {screen: Screen}) {
  const under = useLab(s => s.under), head = useWhole(), wide = screen === 'wide'
  const [found, setFound] = useState(lab.viewer.layerNames), card = useRef<HTMLDivElement>(null), lines = useRef<SVGSVGElement>(null)
  // Whoever looks down from the top of the head sees the bone above the skin. Then the names stand in
  // that order too, so that no line crosses another. It is decided whenever the view comes to rest.
  const [boneUp, setBoneUp] = useState(false), labels = useMemo(() => boneUp ? found.toReversed() : found, [found, boneUp])
  useEffect(() => {
    if (under === null) return
    let over = false
    const place = () => {
      const {viewer} = lab, all = viewer.layerNames
      // The names come together with the first picture that shows their layers. On the way there it doesn't yet.
      if (all !== found) return all.length && viewer.rig.flying ? undefined : () => { if (!over) setFound(all) }
      if (all.length > 1 && !viewer.rig.busy && !viewer.dragging) {
        const rise = viewer.locate(all[0].point).y - viewer.locate(all.at(-1)!.point).y
        if (Math.abs(rise) > 6) setBoneUp(rise > 0)
      }
      const box = card.current, rows = box ? [...box.querySelectorAll('[data-layer]')] : []
      if (!box || !lines.current || rows.length !== labels.length) return
      const left = box.getBoundingClientRect().left, seen = viewer.facesCut(), spots = viewer.layerSpots(labels), drawn = spots.map((spot, i) => {
        const row = rows[i].getBoundingClientRect(), y = row.top + row.height / 2
        return seen && spot.inside && spot.x < left ? {spot, ends: [[left - (wide ? 14 : 8), y], [left, y]]} : null
      })
      return () => {
        if (over) return
        lines.current?.querySelectorAll('g').forEach((g, i) => {
          const at = drawn[i], [line, dot] = g.children
          g.style.visibility = at ? '' : 'hidden'
          if (!at) return
          line.setAttribute('points', [[at.spot.x, at.spot.y], ...at.ends].map(p => p.map(v => v.toFixed(1)).join()).join(' '))
          dot.setAttribute('cx', at.spot.x.toFixed(1)); dot.setAttribute('cy', at.spot.y.toFixed(1))
        })
      }
    }
    if (lab.viewer.layerNames === found) place()?.(); else lab.viewer.invalidate()
    const stop = lab.onFrame(place)
    return () => { over = true; stop() }
  }, [under, found, labels, wide])
  if (under === null) return null
  return <>
    <svg ref={lines} className="pointer-events-none absolute inset-0 size-full transition-opacity duration-200 group-data-loading/labels:opacity-0" aria-hidden>
      {labels.map(({layer}) => <g key={layer} style={{visibility: 'hidden'}}>
        <polyline fill="none" stroke="var(--primary)" strokeWidth="1.25" /><circle r={wide ? 4 : 3} fill="var(--primary)" stroke="var(--card)" strokeWidth="1.5" />
      </g>)}
    </svg>
    <div className={cn('pointer-events-none absolute flex items-center', wide ? 'top-46 right-5 bottom-30 w-58' : cn('right-2 bottom-(--bars) w-38', screen === 'low' ? 'top-3' : 'top-16'))}>
      <section ref={card} aria-label="Under the skin" className={cn('floating scroller pointer-events-auto flex max-h-full w-full animate-in flex-col overflow-y-auto fade-in-0', wide ? 'rounded-3xl p-2' : 'rounded-2xl p-1')}>
        <header className={cn('flex shrink-0', wide ? 'items-start pt-1 pl-3' : 'items-center pl-2')}>
          <div className="min-w-0 flex-1 py-1"><h2 className={cn('leading-tight font-semibold', wide ? 'text-sm' : 'text-xs')}>Under the skin</h2>
            {wide && <p className="text-xs text-muted-foreground">{!head ? 'The cut side of the scalp' : under ? `At the root of loc ${under}` : 'In the middle of the view'}</p>}</div>
          <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => lab.lookUnder(null)} aria-label="Close the look under the skin" hint="Closes the skin again" keys="Esc"><X /></Button>
        </header>
        {!labels.length && <p role="status" className={cn('pb-2 text-xs text-muted-foreground', wide ? 'px-3' : 'px-2')}>Opening the skin…</p>}
        {/* On a small screen the lines are as high as a finger needs, and lower where not all of them would fit. */}
        <ul className={wide ? 'mt-1 shrink-0' : 'flex min-h-0 flex-col'}>{labels.map(label => <li key={label.layer} data-layer={label.layer} className={cn(!wide && 'flex min-h-7 shrink basis-10')}><Name {...label} wide={wide} /></li>)}</ul>
      </section>
    </div>
  </>
}

// The short name. What the layer does, and its name among doctors, come with it on demand.
function Name({layer, title, words, thicknessMm, depthMm, wide}: Label & {wide: boolean}) {
  // The point of a name lies in the middle of its layer, that of the bone just under its surface.
  const [name, other] = title.split(/ \((.*)\)/), top = depthMm - (layer === 'skull' ? Math.min(.5, thicknessMm / 2) : thicknessMm / 2), from = top < .05 ? '' : `It starts ${thick(top)} under the surface.`
  return (
    <Popover>
      <PopoverTrigger data-hint={words} openOnHover={wide} delay={200} closeDelay={100} render={
        <button type="button" className={cn('flex w-full items-center gap-2 text-left outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset aria-expanded:bg-muted',
          wide ? 'min-h-8 rounded-xl px-3 text-sm' : 'rounded-lg px-2 text-[11px] leading-tight')}>
          <span className="flex-1 font-medium">{name}</span><span className="tabular text-xs whitespace-nowrap text-muted-foreground">{thick(thicknessMm)}</span>
        </button>} />
      {/* Beside the list, so that the next name can be pressed. */}
      <PopoverContent aria-label={name} side="left" sideOffset={wide ? 20 : 10} className={cn('gap-1 rounded-2xl p-3 text-xs leading-relaxed', wide ? 'w-64' : 'w-50')}>
        <p data-main="">{words[0].toUpperCase() + words.slice(1)}.</p>
        {(from || other) && <p className="text-muted-foreground">{[from, other && `In a textbook: ${other}.`].filter(Boolean).join(' ')}</p>}
      </PopoverContent>
    </Popover>
  )
}

// On a small screen the picture needs the room of the card.
export function UnderSwitch() {
  const under = useLab(s => s.under), head = useWhole(), chosen = useCase(c => c.selected) ?? '', small = useScreen() !== 'wide'
  return <SwitchRow name="Look under the skin" on={under !== null} set={on => { lab.lookUnder(on ? chosen : null); if (on && small) lab.show(null) }}
    help={!head ? 'Every layer down to the bone, with its name' : chosen ? `Every layer down to the bone, beside ${chosen}` : 'Every layer down to the bone, in the middle'} />
}
