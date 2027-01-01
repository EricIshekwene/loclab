// A name or a short explanation for a control, on hover and on focus. `data-hint` marks every control that has one, and
// with "beside" those whose explanation stands next to them, so that a test can find the ones that say nothing.
// `beyond` = this many pixels further away, where another control stands right beside this one: a hint stays as long as
// the pointer is on it, so it would bar the way there. `beside` = what it stands next to, when that is not the control
// itself but the group that it belongs to.
import type {ReactElement, ReactNode, RefObject} from 'react'
import {cn} from 'cn'
import {Kbd} from '@/components/ui/kbd'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'

export function Hint({text, keys, side = 'bottom', beyond = 0, beside, off, children}: {text: ReactNode; keys?: string; side?: 'top' | 'bottom' | 'left' | 'right'; beyond?: number; beside?: RefObject<Element | null>; off?: boolean; children: ReactElement}) {
  return (
    <Tooltip disabled={off}>
      <TooltipTrigger data-hint={off ? undefined : ''} render={children} />
      <TooltipContent side={side} sideOffset={8 + beyond} anchor={beside} className={cn('max-w-64', beyond > 0 && '*:data-[slot=tooltip-arrow]:hidden')}>{text}{keys && <Kbd className="ml-1.5">{keys}</Kbd>}</TooltipContent>
    </Tooltip>
  )
}
