// A name or a short explanation for a control, on hover and on focus. `data-hint` marks every control that has one, and
// with "beside" those whose explanation stands next to them, so that a test can find the ones that say nothing.
// `beyond` = this many pixels further away, where another control stands right beside this one: a hint stays as long as
// the pointer is on it, so it would bar the way there. `beside` = what it stands next to, when that is not the control
// itself but the group that it belongs to.
// On a touch screen a finger that stays on a control for half a second opens it, and the control does nothing then.
import {useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode, type RefObject} from 'react'
import {cn} from 'cn'
import {Kbd} from '@/components/ui/kbd'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'
import {asked} from '@/state/pointer'

/** How long the mouse has to rest on something before its name appears [ms]. */
export const patience = 450

// A hint can lie over another control. A press there means that control and not the words, so it goes on to what lies below.
function passOn(e: MouseEvent<HTMLElement>) {
  const words = e.currentTarget, below = document.elementsFromPoint(e.clientX, e.clientY).find(el => !words.contains(el) && !el.contains(words))
  words.style.pointerEvents = 'none'
  const control = below?.closest<HTMLElement>('button, a[href], label, input, [role=tab]')
  control?.focus({preventScroll: true}); control?.click()
}

// A finger that stays where it is.
function useHeld(open: () => void, close: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), from = useRef({x: 0, y: 0}), held = useRef(false), stop = () => clearTimeout(timer.current)
  useEffect(() => () => clearTimeout(timer.current), [])
  return {
    onPointerDown(e: PointerEvent) {
      stop(); held.current = false
      if (e.pointerType !== 'touch') return
      from.current = {x: e.clientX, y: e.clientY}
      timer.current = setTimeout(() => { held.current = true; open(); timer.current = setTimeout(close, 4000) }, 500)
    },
    onPointerMove(e: PointerEvent) { if (!held.current && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 8) stop() },
    onPointerUp() { if (!held.current) stop() },
    onPointerCancel() { if (!held.current) stop() },
    // Who wanted to know what a control does did not want to use it.
    onClickCapture(e: MouseEvent) { if (held.current) { held.current = false; e.preventDefault(); e.stopPropagation() } },
  }
}

export function Hint({text, keys, side = 'bottom', beyond = 0, beside, off, children}: {text: ReactNode; keys?: string; side?: 'top' | 'bottom' | 'left' | 'right'; beyond?: number; beside?: RefObject<Element | null>; off?: boolean; children: ReactElement}) {
  const [open, setOpen] = useState(false), held = useHeld(() => setOpen(true), () => setOpen(false))
  return (
    <Tooltip disabled={off} open={open && !off} onOpenChange={(next, {reason}) => { if (!next || asked(reason, patience)) setOpen(next) }}>
      <TooltipTrigger data-hint={off ? undefined : ''} render={children} {...held} />
      <TooltipContent side={side} sideOffset={8 + beyond} anchor={beside} onClick={passOn} className={cn('max-w-64', beyond > 0 && '*:data-[slot=tooltip-arrow]:hidden')}>{text}{keys && <Kbd className="ml-1.5">{keys}</Kbd>}</TooltipContent>
    </Tooltip>
  )
}
