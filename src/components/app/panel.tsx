// The card next to the rail. On a phone it is a sheet above the time card.
import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {ChevronDown, ChevronLeft, X} from 'lucide-react'
import {cn} from 'cn'
import {Accordion as AccordionPrimitive} from '@base-ui/react/accordion'
import {Button} from '@/components/ui/button'
import {lab, useLab} from '@/state/lab'

// Whoever works with the keyboard is back where a card was opened when it closes.
let opener: HTMLElement | null = null
function useWayBack() {
  const box = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const card = box.current!, now = document.activeElement
    if (now instanceof HTMLElement && now !== document.body && !now.closest('#panel')) opener = now
    return () => {
      if (!card.contains(document.activeElement)) return
      queueMicrotask(() => (document.getElementById('panel') ?? (opener?.isConnected ? opener : document.querySelector('canvas')))?.focus({preventScroll: true}))
    }
  }, [])
  return box
}

export function Card({title, note, back, onClose, action, children, className, label}: {
  title: string; note?: ReactNode; back?: () => void; onClose(): void; action?: ReactNode; children: ReactNode; className?: string; label?: string
}) {
  // The lower edge fades while there is more below.
  const box = useWayBack(), end = useRef<HTMLDivElement>(null), [more, setMore] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setMore(!entry.isIntersecting), {root: end.current!.parentElement, rootMargin: '0px 0px 12px 0px'})
    watch.observe(end.current!)
    return () => watch.disconnect()
  }, [])
  return (
    <section ref={box} id="panel" tabIndex={-1} aria-label={label ?? title} className={cn('floating pointer-events-auto flex outline-none min-h-0 animate-in flex-col overflow-hidden rounded-[28px] duration-150 fade-in-0', className)}>
      <header className="flex shrink-0 items-center gap-1 pt-3 pr-3 pb-1 pl-5">
        {back && <Button variant="ghost" size="icon-sm" className="-ml-2.5 rounded-full" onClick={back} aria-label="Back"><ChevronLeft /></Button>}
        <h2 className="flex-1 truncate text-base font-semibold tracking-tight">{title}</h2>
        {action}
        <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={onClose} aria-label={'Close ' + title[0].toLowerCase() + title.slice(1)}><X /></Button>
      </header>
      <div className={cn('scroller @container min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5', more && 'fading')}>
        {note && <p className="mb-2 text-xs leading-relaxed text-muted-foreground">{note}</p>}
        {children}
        <div ref={end} aria-hidden className="h-px" />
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
// `holds` says which settings are in which fold, so that a setting that was
// searched for comes into view.
export function Folds({children, holds}: {children: ReactNode; holds?: Record<string, string[]>}) {
  const wanted = useLab(s => s.spotlight), [open, setOpen] = useState<string[]>([])
  useEffect(() => {
    const fold = wanted && Object.entries(holds ?? {}).find(([, keys]) => keys.includes(wanted))?.[0]
    if (fold) setOpen(o => o.includes(fold) ? o : [...o, fold])
  }, [wanted])
  return <AccordionPrimitive.Root className="mt-3" value={open} onValueChange={value => setOpen(value as string[])} multiple>{children}</AccordionPrimitive.Root>
}
