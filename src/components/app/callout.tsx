// The chosen loc or hair says what it is, right where it is. In the hand it
// tells how hard it is pulled.
import {useEffect, useLayoutEffect, useRef} from 'react'
import {ChevronRight, CornerDownLeft, Hand, Layers2, X, ZoomIn} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {noLoc, lengthOf, wide} from '@/panels/grown'
import {lab, useCase, useLab} from '@/state/lab'
import {hairName} from '@/state/names'
import {hand} from '@/state/pointer'
import {Hint} from './hint'
import {useLasting} from './loader'
import {Pulling, usePull} from './pulling'
import {grams} from './stats'
import {useWhole} from './layers'
import {pillShown} from './tool-pill'

// A place along the guide of a loc, counted in joints.
function alongLoc(id: string) {
  const loc = lab.viewer.hair.find(id)
  if (!loc) return null
  // Where it was clicked, or a third along the loc.
  const n = loc.live.length / 3, at = Math.min(n - 1, Math.max(0, lab.state.held || (n - 1) * .35)), k = Math.floor(at), t = at - k, m = Math.min(n - 1, k + 1)
  return [0, 1, 2].map(i => loc.live[3 * k + i] * (1 - t) + loc.live[3 * m + i] * t)
}

const alongOf = (id: string, hair: boolean, share: number) => hair ? lab.viewer.extras.along(id, share, lab.grip.id === id ? lab.grip.index : -1) : alongLoc(id)

// On a small screen the label is one short line that leads to the card of the loc, so that it hides little hair.
export function Callout({small}: {small: boolean}) {
  // A loc that was just pressed on has the label at once, before the simulator has answered.
  const taking = useLab(s => s.taking), slow = useLasting(!!taking, 250), selected = useCase(c => c.selected) ?? '', chosen = taking || selected, open = useLab(s => s.panel === 'loc'), beside = useLab(s => !!s.panel), growth = useCase(c => c.growth.find(g => g.id === chosen)), grown = useCase(c => c.grown.find(g => g.id === chosen)), settings = useCase(c => c.settings)
  // With the hair tool it is about the hair in the hand, not about its loc.
  const whole = useWhole(), square = useLab(s => s.workspace === 'scalp'), byHair = useLab(s => s.tool === 'hair' || s.workspace === 'scalp'), pulls = useLab(s => s.tool === 'pull' || s.tool === 'hair'), hair = useCase(c => c.released.find(r => r.id === c.hair)), grip = useCase(c => c.gripPercent) ?? 100
  const id = byHair ? hair?.id ?? '' : chosen, share = useRef(1)
  share.current = grip / 100
  // How hard it is pulled now, and how hard it was pulled last.
  const readings = useCase(c => c.readings), pull = usePull()
  const most = !pull && readings?.of?.id === id && readings.peakN >= .005 ? grams(readings.peakN) : '', gone = byHair && hair?.gone
  const peak = gone ? {snapped: 'snapped', out: 'came out', cut: 'cut'}[gone] + (most && gone !== 'cut' ? ` at ${most}` : '') : most && `highest pull ${most}`
  // While the scalp is open under it, the names of the layers stand there.
  const hushed = useLab(s => s.under !== null && s.workspace === 'head') && !pull, inBar = small && !!pull
  const card = useRef<HTMLDivElement>(null), line = useRef<SVGPolylineElement>(null), dot = useRef<HTMLSpanElement>(null), held = useRef(false), settle = useRef<(() => void) | null>(null)
  held.current = !!pull
  // With its buttons the label is larger than in the hand. It finds its place at once, not only with the next picture.
  useLayoutEffect(() => settle.current?.())
  useEffect(() => {
    if (!id || hushed) return
    // On a small screen the bar of the hand tells how hard it is pulled, so that the hair stays in sight. Here only the dot is left.
    if (inBar) {
      const mark = () => {
        const at = alongOf(id, byHair, share.current), spot = at && lab.viewer.locate(at)
        return () => { if (spot && dot.current) { dot.current.style.transform = `translate(-50%, -50%) translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`; dot.current.style.visibility = spot.inside ? '' : 'hidden' } }
      }
      mark()()
      return lab.onFrame(mark)
    }
    let over = false, outward = 0, dodged = '', last: {x: number; y: number; w: number; h: number} | null = null
    // Where the hair is comes from the picture that is being drawn. How large the label is and where the hand is, it asks when
    // that picture is on the page: a picture can take so long that the hair was let go in between.
    const place = () => {
      const at = alongOf(id, byHair, share.current), {rig} = lab.viewer
      if (!at) return
      const spot = lab.viewer.locate(at), {width, height, insets} = rig, middle = width / 2 + rig.centre.x, view = `${rig.yaw.toFixed(2)} ${rig.pitch.toFixed(2)}`, gap = 34
      // Close up a hair is longer than the gap beside it, so its label stands beyond its root and its tip.
      const ownEnds = byHair ? lab.viewer.extras.ends(id).map(p => lab.viewer.locate(p).x) : [], from = Math.max(spot.x - 90, Math.min(spot.x, ...ownEnds)) - gap, till = Math.min(spot.x + 90, Math.max(spot.x, ...ownEnds)) + gap
      const put = () => {
        const box = card.current
        if (over || !box) return
        const w = box.offsetWidth, h = box.offsetHeight
        // On the side away from the middle of the model, where it hides no other hair, else on the other side, else below or
        // above. While the model turns it changes sides only once the spot has clearly passed the middle.
        const free = {left: insets.left + 12, right: width - insets.right - 12, top: insets.top + (pillShown(lab.state) && !small ? 52 : 8), bottom: height - insets.bottom - 8}, seen = spot.inside
        // It moves a little closer before it changes sides.
        const off = spot.x - middle, room = (side: number) => side > 0 ? till + w < free.right + 20 : from - w > free.left - 20
        if (!outward || Math.abs(off) > 40 && dodged !== view) outward = off < 0 ? -1 : 1
        const below = spot.y + gap + h < free.bottom, inside = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
        const stand = (side: number, under = below) => {
          // Never below a card, also where the spot itself lies there.
          let x = inside(side ? side > 0 ? till : from - w : spot.x - w / 2, free.left, free.right - w)
          let y = side ? inside(spot.y - h / 2, free.top, free.bottom - h) : under ? spot.y + gap : Math.max(free.top, spot.y - gap - h)
          // Never under the axis figure in the upper right corner, and the button below it.
          const wide = small ? 124 : 140, high = small ? 184 : lab.state.away ? 188 : 140
          if (x + w > width - wide && y < high) { if (high + h < free.bottom) y = high; else x = Math.max(free.left, width - wide - w) }
          return {side, x, y, w, h}
        }
        // What falls back from a hand takes its label along, and a model that was turned does too. The label must not come to
        // lie under that hand: whoever goes on would press a button. It goes to another side, and stays there until the model is
        // turned. A hand that comes to the label by itself finds it where it is, also while the hair still swings.
        const meets = (b: {x: number; y: number; w: number; h: number}) => hand.x > b.x - 6 && hand.x < b.x + b.w + 6 && hand.y > b.y - 6 && hand.y < b.y + b.h + 6
        const usual = stand(room(outward) ? outward : room(-outward) ? -outward : 0), fits = (b: {x: number; y: number}) => b.x >= free.left && b.x + w <= free.right && b.y >= free.top && b.y + h <= free.bottom
        const busy = held.current || lab.viewer.dragging
        let to = usual
        if (busy) last = null
        else if (last && meets(last) && fits(last)) to = {...usual, x: last.x, y: last.y}
        else if (meets(usual)) {
          const other = [...[outward, -outward].filter(room).map(side => stand(side)), stand(0), stand(0, !below)].find(b => fits(b) && !meets(b))
          if (other) { to = other; dodged = view; outward = other.side || outward }
        }
        const {x, y} = to, side = Math.abs(spot.x - x - w / 2) > w / 2 + 8 ? Math.sign(x - spot.x) : 0
        if (!busy) last = {x, y, w, h}
        const ends = side ? [[x + (side < 0 ? w : 0) - side * 10, y + h / 2], [x + (side < 0 ? w : 0), y + h / 2]] : [[inside(spot.x, x + 14, x + w - 14), y > spot.y ? y : y + h]]
        box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
        box.style.visibility = seen ? '' : 'hidden'
        line.current?.setAttribute('points', seen ? [[spot.x, spot.y], ...ends].map(p => p.map(v => v.toFixed(1)).join()).join(' ') : '')
        if (dot.current) { dot.current.style.transform = `translate(-50%, -50%) translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`; dot.current.style.visibility = seen ? '' : 'hidden' }
      }
      return () => { settle.current = put; put() }
    }
    place()?.()
    const stop = lab.onFrame(place)
    return () => { over = true; settle.current = null; stop() }
  }, [id, byHair, small, beside, open, hushed, grip, inBar])
  if (!id || hushed) return null
  // The card of a loc has a part about single hairs. On the square of scalp the whole card is about the hair.
  const details = () => byHair && !square ? lab.showSetting('one hair', 'loc') : lab.show(open && !small ? null : 'loc')
  const name = byHair ? hairName(hair!) : `Loc ${id}`, long = grown ? Number(lengthOf(grown)) : growth?.length, free = grown?.root.loose ?? growth?.loose
  // Before the first hairs hold each other, all of a young loc is loose. Pulled straight that hair is longer than the loc.
  const loose = free === undefined ? '' : grown && noLoc(grown) ? wide(grown) : grown && !grown.reached.bud ? 'all of it loose' : `${free.toFixed(1)} mm loose`
  const brief = slow ? 'taking hold…' : peak || (beside ? '' : byHair ? pulls ? 'drag it' : '' : long ? `${Math.round(long)} mm` : ''), told = brief && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{brief}</span>
  const leave = !byHair && <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => lab.leave()} aria-label="Let go of this loc" hint="Let go of this loc" keys="Esc"><X /></Button>
  const back = byHair && <Hint text={square ? 'Put it back among the others' : 'Put it back into its loc'} side="top"><Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => void lab.call('putHairBack', id)} aria-label="Put the hair back"><CornerDownLeft /></Button></Hint>
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden transition-[opacity,visibility] duration-200 group-data-loading/labels:invisible group-data-loading/labels:opacity-0">
      {!inBar && <svg className="absolute inset-0 size-full" aria-hidden><polyline ref={line} fill="none" stroke="var(--primary)" strokeWidth="1.25" /></svg>}
      <span ref={dot} className="absolute top-0 left-0 size-3 rounded-full border-2 border-card bg-primary shadow-sm" aria-hidden />
      {inBar ? null : small ? (
        <div ref={card} role="group" aria-label={name} className="floating pointer-events-auto absolute top-0 left-0 flex items-center rounded-full p-0.5">
          {open ? <span className="tabular block py-1 pl-3 text-[13px] font-semibold whitespace-nowrap">{name}{told}</span>
            : <Button variant="ghost" size="sm" className="tabular rounded-full pr-2 font-semibold" onClick={details} aria-label={name + ', details'}>{name}{told}<ChevronRight /></Button>}
          {back}{leave}
        </div>
      ) : <div ref={card} role="group" aria-label={name} className={cn('floating absolute top-0 left-0 flex items-center gap-1 rounded-[22px] py-1.5 pr-1.5 pl-4', !pull && 'pointer-events-auto')}>
        <div className={cn('mr-1 grid', pull && 'min-w-32')}>
          {pull ? <Pulling name={name} pull={pull} /> : <>
          <span className="tabular text-sm leading-5 font-semibold whitespace-nowrap">{name}</span>
          <span className="tabular text-xs leading-4 whitespace-nowrap text-muted-foreground">
            {byHair ? [square ? 'Single hair' : `of loc ${hair!.owner}`, peak || pulls && 'drag it'].filter(Boolean).join(' · ')
              : [long && `${Math.round(long)} mm`, slow ? 'taking hold…' : peak || (settings && Number(settings.ageDays) > 0 && loose || pulls && 'drag it to pull')].filter(Boolean).join(' · ')}
          </span></>}
        </div>
        {!pull && <>{!byHair && !pulls && <Hint text="Pull it. That switches real physics on." keys="P" side="top"><Button variant="ghost" size="icon-sm" className="-mr-1 rounded-full" onClick={() => lab.setTool('pull')} aria-label="Pull this loc"><Hand /></Button></Hint>}
        {back || <Hint text="Closer to its root" side="top"><Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => lab.viewer.focus(id, true)} aria-label="Zoom to the root"><ZoomIn /></Button></Hint>}
        {!byHair && whole && <Hint text="Look under the skin at its root" side="top"><Button variant="ghost" size="icon-sm" className="-ml-1 rounded-full" onClick={() => lab.lookUnder(id)} aria-label="Look under the skin"><Layers2 /></Button></Hint>}
        <Button variant="secondary" size="sm" className="rounded-full pr-2" aria-expanded={open} onClick={details} hint={byHair ? 'Its numbers, and what you can do with it' : 'Its numbers, its neighbours, and values of its own'}>Details<ChevronRight /></Button>
        {leave}</>}
      </div>}
    </div>
  )
}
