// A name or a short explanation for a control, on hover and on focus. The first sentence says it in fewer than ten words,
// and what follows stands below it in a quieter tone. `data-hint` holds these words, or "beside" where the explanation stands
// next to the control, so that a test can find the controls that say nothing and those that say too much.
// `beyond` = this many pixels further away, where another control stands right beside this one: a hint stays as long as
// the pointer is on it, so it would bar the way there. `beside` = what it stands next to, when that is not the control
// itself but the group that it belongs to.
// On a touch screen a finger that stays on a control for half a second opens it, and the control does nothing then.
import {useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactElement, type RefObject} from 'react'
import {cn} from 'cn'
import {Kbd} from '@/components/ui/kbd'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'
import {asked} from '@/state/pointer'
import {split} from '@/state/short'

/** How long the mouse has to rest on something before its name appears [ms]. */
export const patience = 450

// A hint can lie over another control. A press there means that control and not the words, so it goes on to what lies below.
function passOn(e: MouseEvent<HTMLElement>) {
  const words = e.currentTarget, below = document.elementsFromPoint(e.clientX, e.clientY).find(el => !words.contains(el) && !el.contains(words))
  words.style.pointerEvents = 'none'
  const control = below?.closest<HTMLElement>('button, a[href], label, input, [role=tab]')
  control?.focus({preventScroll: true}); control?.click()
}

export function Words({text}: {text: string}) {
  const {main, rest} = split(text)
  return rest ? <span className="grid gap-0.5"><span data-main="">{main}</span><span className="text-background/75">{rest}</span></span> : <span data-main="">{main}</span>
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

export function Hint({text, keys, side = 'bottom', beyond = 0, beside, off, children}: {text: string; keys?: string; side?: 'top' | 'bottom' | 'left' | 'right'; beyond?: number; beside?: RefObject<Element | null>; off?: boolean; children: ReactElement}) {
  const [open, setOpen] = useState(false), held = useHeld(() => setOpen(true), () => setOpen(false))
  return (
    <Tooltip disabled={off} open={open && !off} onOpenChange={(next, {reason}) => { if (!next || asked(reason, patience)) setOpen(next) }}>
      <TooltipTrigger data-hint={off ? undefined : text} render={children} {...held} />
      <TooltipContent side={side} sideOffset={8 + beyond} anchor={beside} onClick={passOn} className={cn('max-w-80 text-balance', beyond > 0 && '*:data-[slot=tooltip-arrow]:hidden')}><Words text={text} />{keys && <Kbd className="ml-1.5">{keys}</Kbd>}</TooltipContent>
    </Tooltip>
  )
}
