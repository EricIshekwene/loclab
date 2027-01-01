// A name or a short explanation for a control, on hover and on focus.
import type {ReactElement, ReactNode} from 'react'
import {Kbd} from '@/components/ui/kbd'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'

export function Hint({text, keys, side = 'bottom', off, children}: {text: ReactNode; keys?: string; side?: 'top' | 'bottom' | 'left' | 'right'; off?: boolean; children: ReactElement}) {
  return (
    <Tooltip disabled={off}>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} sideOffset={8} className="max-w-64">{text}{keys && <Kbd className="ml-1.5">{keys}</Kbd>}</TooltipContent>
    </Tooltip>
  )
}
