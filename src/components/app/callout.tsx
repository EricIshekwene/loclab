// The chosen loc or hair says what it is, right where it is. In the hand it
// tells how hard it is pulled.
import {useEffect, useLayoutEffect, useRef} from 'react'
import {ChevronRight, CornerDownLeft, Hand, Layers2, X, ZoomIn} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {noLoc, lengthOf, wide} from '@/panels/grown'
import {lab, useCase, useLab} from '@/state/lab'
import {hairName, pulledName} from '@/state/names'
import {hand} from '@/state/pointer'
import {nearestSeen, standAt, type Box} from '@/viewer/room'
import {Hint} from './hint'
import {useLasting} from './loader'
import {Pulling, usePull} from './pulling'
import {grams} from './stats'
import {useWhole} from './layers'
import {pillShown} from './tool-pill'

// A place along the guide of a loc, counted in joints: where it is, or where it hangs at rest. A part that was cut off and is in the hand has a line of its own.
function alongLoc(id: string, resting = false) {
  const {hair, rig: {insets, width, height}} = lab.viewer, pull = lab.case?.readings, loc = (pull?.free?.loc === id ? hair.find(pull.loc) : undefined) ?? hair.find(id)
  if (!loc) return null
  // Where it was clicked, or a third along what is there of the loc. From near that place can lie outside of the picture.
  const line = resting ? loc.rest : loc.live, last = line.length / 3 - 1, [from, to] = hair.span(loc), at = Math.min(last, to, Math.max(from, lab.state.held || from + (to - from) * .35))
  return nearestSeen(line, at, (p, first) => {
    const {x, y, depth, inside} = lab.viewer.locate(p)
    return first ? inside : depth > 0 && x > insets.left + 16 && x < width - insets.right - 16 && y > insets.top + 16 && y < height - insets.bottom - 16
  })
}

const alongOf = (id: string, hair: boolean, share: number) => hair ? lab.viewer.extras.along(id, share, lab.grip.id === id ? lab.grip.index : -1) : alongLoc(id)

// On a small screen the label is one short line that leads to the card of the loc, so that it hides little hair. Beside that
// card it is only the name: everything else stands there.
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
  // What would hang in front of its root is not drawn while one looks at the root. The label says so.
  const parted = useLab(s => s.parted)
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
    let over = false, now: Box | null = null, shown: Box | null = null, chosen = '', run = 0, draw: ((b: Box) => void) | null = null
    // Where the hair is comes from the picture that is being drawn. How large the label is and where the hand is, it asks when
    // that picture is on the page: a picture can take so long that the hair was let go in between.
    const place = () => {
      const at = alongOf(id, byHair, share.current), {rig} = lab.viewer
      if (!at) return
      const spot = lab.viewer.locate(at), {width, height, insets} = rig, moves = lab.viewer.dragging || rig.flying, view = [rig.yaw, rig.pitch, rig.tall / 100, rig.centre.x / 100, rig.centre.y / 100].map(v => v.toFixed(2)).join()
      const ends = byHair ? lab.viewer.extras.ends(id).map(p => lab.viewer.locate(p)) : []
      // A loc that was let go falls and swings for a while. Its label goes at once to where the loc will hang, and waits there.
      const falls = !byHair && lab.state.physics, home = falls ? lab.viewer.locate(alongLoc(id, true)!) : spot
      const put = () => {
        const box = card.current
        if (over || !box) return
        const w = box.offsetWidth, h = box.offsetHeight, free = {left: insets.left + 12, right: width - insets.right - 12, top: insets.top + (pillShown(lab.state) && !small ? 52 : 8), bottom: height - insets.bottom - 8}
        // The axis figure in the upper right corner, and the button below it.
        const around = document.getElementById('axes')!.getBoundingClientRect(), axis = {x: around.x - 8, y: 0, w: width - around.x + 8, h: around.bottom + 8}
        draw = b => {
          const {x, y} = b, side = Math.abs(spot.x - x - w / 2) > w / 2 + 8 ? Math.sign(x - spot.x) : 0
          const line_ = side ? [[x + (side < 0 ? w : 0) - side * 10, y + h / 2], [x + (side < 0 ? w : 0), y + h / 2]] : [[Math.max(x + 14, Math.min(x + w - 14, spot.x)), y > spot.y ? y : y + h]]
          shown = b
          box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
          box.style.visibility = spot.inside ? '' : 'hidden'
          line.current?.setAttribute('points', spot.inside ? [[spot.x, spot.y], ...line_].map(p => p.map(v => v.toFixed(1)).join()).join(' ') : '')
          if (dot.current) { dot.current.style.transform = `translate(-50%, -50%) translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`; dot.current.style.visibility = spot.inside ? '' : 'hidden' }
        }
        // In the hand it goes along, beside what is pulled and never under the pointer.
        if (held.current) {
          const from = Math.min(spot.x - 90, hand.x - 24, ...ends.map(e => e.x)) - 34, till = Math.max(spot.x + 90, hand.x + 24, ...ends.map(e => e.x)) + 34, out = spot.x < width / 2 + rig.centre.x
          const fits = {left: from - w >= free.left, right: till + w <= free.right}, left = now && now.x < spot.x ? fits.left || !fits.right : now ? !fits.right && fits.left : out ? fits.left || !fits.right : !fits.right && fits.left
          const x = Math.max(free.left, Math.min(free.right - w, left ? from - w : till)), y = Math.max(free.top, Math.min(free.bottom - h, spot.y - h / 2)), low = axis.h + 4
          now = {x, y: x + w > axis.x && y < low ? low : y, w, h}; chosen = ''; cancelAnimationFrame(run); draw(now)
          return
        }
        // While the model turns the label stands still and only its line follows. Afterwards it looks for a better place.
        const key = `${view} ${w} ${h} ${Object.values(free)}`
        if (now && (moves || key === chosen)) { if (shown) draw(shown); return }
        const room = lab.viewer.room(falls ? id : '')
        if (ends.length > 1) room.band(ends[0], ends[1], 7, 2)
        const to = standAt(room, {w, h, spot: home, free, blocks: [axis], hand, now})
        if (!moves) chosen = key
        if (now && shown && Math.hypot(to.x - now.x, to.y - now.y) > 2 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const from = shown, began = performance.now(), step = () => {
            const t = Math.min(1, (performance.now() - began) / 180), k = 1 - (1 - t) ** 3
            if (over) return
            draw?.({...to, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k})
            if (t < 1) run = requestAnimationFrame(step)
          }
          cancelAnimationFrame(run); now = to; step()
        } else { cancelAnimationFrame(run); now = to; draw(to) }
      }
      return () => { settle.current = put; put() }
    }
    place()?.()
    const stop = lab.onFrame(place)
    return () => { over = true; settle.current = null; cancelAnimationFrame(run); stop() }
  }, [id, byHair, small, beside, open, hushed, grip, inBar])
  if (!id || hushed) return null
  // The card of a loc has a part about single hairs. On the square of scalp the whole card is about the hair.
  const details = () => byHair && !square ? lab.showSetting('one hair', 'loc') : lab.show(open && !small ? null : 'loc')
  const name = byHair ? hairName(hair!) : pull?.free ? pulledName(pull) : `Loc ${id}`, long = grown ? Number(lengthOf(grown)) : growth?.length, free = grown?.root.loose ?? growth?.loose
  // Before the first hairs hold each other, all of a young loc is loose. Pulled straight that hair is longer than the loc.
  const loose = free === undefined ? '' : grown && noLoc(grown) ? wide(grown) : grown && !grown.reached.bud ? 'all of it loose' : `${free.toFixed(1)} mm loose`
  const away = byHair || !parted ? '' : `${parted} in front cut away`
  // On a small screen with a card little is left of the picture. The card Tools tells the highest pull there.
  const tight = small && beside, brief = slow ? 'taking hold…' : tight ? away : peak || away || (beside ? '' : byHair ? pulls ? 'drag it' : '' : long ? `${Math.round(long)} mm` : ''), told = brief && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{brief}</span>
  const leave = !byHair && <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => lab.leave()} aria-label="Let go of this loc" hint="Let go of this loc" keys="Esc"><X /></Button>
  const back = byHair && <Hint text={square ? 'Put it back among the others' : 'Put it back into its loc'} side="top"><Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => void lab.call('putHairBack', id)} aria-label="Put the hair back"><CornerDownLeft /></Button></Hint>
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden transition-[opacity,visibility] duration-200 group-data-loading/labels:invisible group-data-loading/labels:opacity-0">
      {!inBar && <svg className="absolute inset-0 size-full" aria-hidden><polyline ref={line} fill="none" stroke="var(--primary)" strokeWidth="1.25" /></svg>}
      <span ref={dot} className="absolute top-0 left-0 size-3 rounded-full border-2 border-card bg-primary shadow-sm" aria-hidden />
      {inBar ? null : small || open && !byHair && !pull ? (
        <div ref={card} role="group" aria-label={name} className="floating pointer-events-auto absolute top-0 left-0 flex items-center rounded-full p-0.5">
          {open ? <span className={cn('tabular block py-1 pl-3 text-[13px] font-semibold whitespace-nowrap', !small && 'pr-3')}>{name}{told}</span>
            : <Button variant="ghost" size="sm" className="tabular rounded-full pr-2 font-semibold" onClick={details} aria-label={name + ', details'}>{name}{told}<ChevronRight /></Button>}
          {back}{!tight && !open && leave}
        </div>
      ) : <div ref={card} role="group" aria-label={name} className={cn('floating absolute top-0 left-0 flex items-center gap-1 rounded-[22px] py-1.5 pr-1.5 pl-4', !pull && 'pointer-events-auto')}>
        <div className={cn('mr-1 grid', pull && 'min-w-32')}>
          {pull ? <Pulling name={name} pull={pull} /> : <>
          <span className="tabular text-sm leading-5 font-semibold whitespace-nowrap">{name}</span>
          <span className="tabular text-xs leading-4 whitespace-nowrap text-muted-foreground">
            {byHair ? [square ? 'Single hair' : `of loc ${hair!.owner}`, peak || pulls && 'drag it'].filter(Boolean).join(' · ')
              : [long && `${Math.round(long)} mm`, slow ? 'taking hold…' : peak || away || (settings && Number(settings.ageDays) > 0 && loose || pulls && 'drag it to pull')].filter(Boolean).join(' · ')}
          </span></>}
        </div>
        {!pull && <>{!byHair && !pulls && <Hint text="Pull it. That switches real physics on." keys="P" side="top"><Button variant="ghost" size="icon-sm" className="-mr-1 rounded-full" onClick={() => lab.setTool('pull')} aria-label="Pull this loc"><Hand /></Button></Hint>}
        {back || <Hint text="Closer to its root" side="top"><Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => { lab.viewer.focus(id, true); lab.away() }} aria-label="Zoom to the root"><ZoomIn /></Button></Hint>}
        {!byHair && whole && <Hint text="Look under the skin at its root" side="top"><Button variant="ghost" size="icon-sm" className="-ml-1 rounded-full" onClick={() => lab.lookUnder(id)} aria-label="Look under the skin"><Layers2 /></Button></Hint>}
        <Button variant="secondary" size="sm" className="rounded-full pr-2" aria-expanded={open} onClick={details} hint={byHair ? 'Its numbers, and what you can do with it' : 'Its numbers, its neighbours, and values of its own'}>Details<ChevronRight /></Button>
        {leave}</>}
      </div>}
    </div>
  )
}
