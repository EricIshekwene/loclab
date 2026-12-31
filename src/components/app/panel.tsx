// The card next to the rail. On a phone it is a sheet above the time card.
import type {ReactNode} from 'react'
import {ChevronDown, ChevronLeft, X} from 'lucide-react'
import {cn} from 'cn'
import {Accordion as AccordionPrimitive} from '@base-ui/react/accordion'
import {Button} from '@/components/ui/button'
import {lab} from '@/state/lab'

export function Card({title, note, back, onClose, action, children, className, label}: {
  title: string; note?: ReactNode; back?: () => void; onClose(): void; action?: ReactNode; children: ReactNode; className?: string; label?: string
}) {
  return (
    <section id="panel" aria-label={label ?? title} className={cn('floating pointer-events-auto flex min-h-0 animate-in flex-col overflow-hidden rounded-[28px] duration-150 fade-in-0', className)}>
      <header className="flex shrink-0 items-center gap-1 pt-3 pr-3 pb-1 pl-5">
        {back && <Button variant="ghost" size="icon-sm" className="-ml-2.5 rounded-full" onClick={back} aria-label="Back"><ChevronLeft /></Button>}
        <h2 className="flex-1 truncate text-base font-semibold tracking-tight">{title}</h2>
        {action}
        <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={onClose} aria-label={'Close ' + title.toLowerCase()}><X /></Button>
      </header>
      <div className="scroller min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">
        {note && <p className="mb-2 text-xs leading-relaxed text-muted-foreground">{note}</p>}
        {children}
      </div>
    </section>
  )
}
export const closePanel = () => lab.show(null)

// Rare settings, folded away under a plain name.
export function More({title, children, value = title}: {title: string; children: ReactNode; value?: string}) {
  return (
    <AccordionPrimitive.Item value={value} className="border-t border-line">
      <AccordionPrimitive.Header>
        <AccordionPrimitive.Trigger className="group flex h-11 w-full items-center gap-2 rounded-xl text-left text-sm font-medium outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <span className="flex-1">{title}</span><ChevronDown className="size-4 text-muted-foreground transition-transform group-data-panel-open:rotate-180" aria-hidden />
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
      <AccordionPrimitive.Panel className="pb-3">{children}</AccordionPrimitive.Panel>
    </AccordionPrimitive.Item>
  )
}
export function Folds({children, open}: {children: ReactNode; open?: string[]}) {
  return <AccordionPrimitive.Root className="mt-3" defaultValue={open} multiple>{children}</AccordionPrimitive.Root>
}
