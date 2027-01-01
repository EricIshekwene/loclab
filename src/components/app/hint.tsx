// A name or a short explanation for a control, on hover and on focus. `data-hint` marks every control that has one,
// so that a test can find those that say nothing. `beyond` = this many pixels further away, where another control stands
// right beside this one: a hint stays as long as the pointer is on it, so it would bar the way there.
import type {ReactElement, ReactNode} from 'react'
import {cn} from 'cn'
import {Kbd} from '@/components/ui/kbd'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'

export function Hint({text, keys, side = 'bottom', beyond = 0, off, children}: {text: ReactNode; keys?: string; side?: 'top' | 'bottom' | 'left' | 'right'; beyond?: number; off?: boolean; children: ReactElement}) {
  return (
    <Tooltip disabled={off}>
      <TooltipTrigger data-hint={off ? undefined : ''} render={children} />
      <TooltipContent side={side} sideOffset={8 + beyond} className={cn('max-w-64', beyond > 0 && '*:data-[slot=tooltip-arrow]:hidden')}>{text}{keys && <Kbd className="ml-1.5">{keys}</Kbd>}</TooltipContent>
    </Tooltip>
  )
}
