// The card next to the rail. On a phone it is a sheet above the time card.
import {createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {ChevronDown, ChevronLeft, ChevronUp, X} from 'lucide-react'
import {cn} from 'cn'
import {Accordion as AccordionPrimitive} from '@base-ui/react/accordion'
import {Button} from '@/components/ui/button'
import {lab, useLab} from '@/state/lab'
import {listed} from '@/state/short'
import {Hint} from './hint'
import {itemOf} from './setting-row'
import {screenNow, useScreen} from './use-screen'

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
  const box = useWayBack(), end = useRef<HTMLDivElement>(null), [more, setMore] = useState(false), phone = useScreen() === 'phone', tall = useLab(s => s.tall)
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setMore(!entry.isIntersecting), {root: end.current!.parentElement, rootMargin: '0px 0px 12px 0px'})
    watch.observe(end.current!)
    return () => watch.disconnect()
  }, [])
  return (
    <section ref={box} id="panel" tabIndex={-1} aria-label={label ?? title} className={cn('floating pointer-events-auto flex outline-none min-h-0 animate-in flex-col overflow-clip rounded-[28px] duration-150 fade-in-0', className)}>
      <header className="flex shrink-0 items-center gap-1 pt-3 pr-3 pb-1 pl-5">
        {back && <Button variant="ghost" size="icon-sm" className="-ml-2.5 rounded-full" onClick={back} aria-label="Back" hint="Back to the list"><ChevronLeft /></Button>}
        <h2 className="flex-1 truncate text-base font-semibold tracking-tight">{title}</h2>
        {action}
        {/* On a phone the hair keeps nearly half of the room, until somebody wants to see more of the card. */}
        {phone && (more || tall) && <Button variant="ghost" size="icon-sm" className="rounded-full" aria-pressed={tall} onClick={() => lab.store.set({tall: !tall})} aria-label="Tall card" hint={tall ? 'Makes room for the hair again' : 'Shows more of this card, over the hair'}>{tall ? <ChevronDown /> : <ChevronUp />}</Button>}
        <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={onClose} aria-label={'Close ' + title[0].toLowerCase() + title.slice(1)} hint="Close this card" keys="Esc"><X /></Button>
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
// What the hand does next happens on the model. On a small screen the card covers most of it, so it goes.
export const makeRoom = () => { if (screenNow() !== 'wide') closePanel() }

// The settings in each fold of a card.
const Inside = createContext<Record<string, string[]>>({})
// Rare settings, folded away under a plain name. `holds` tells in small print what is in there, `about` on hover.
// Without `about` it names the settings. That stands beside the card, where it covers no other line.
export function More({title, holds, about, children, value = title}: {title: string; holds?: string; about?: string; children: ReactNode; value?: string}) {
  const names = (useContext(Inside)[value] ?? []).map(key => itemOf(key)?.label).filter(Boolean), told = about ?? listed(names)
  return (
    <AccordionPrimitive.Item value={value} className="border-t border-line">
      <AccordionPrimitive.Header>
        <Hint text={told} side="right" beyond={18} off={!told}><AccordionPrimitive.Trigger {...(!told && holds && {'data-hint': 'beside'})} className="group flex min-h-11 w-full items-center gap-2 rounded-xl py-1.5 text-left text-sm font-medium outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <span className="grid min-w-0 flex-1">{title}{holds && <span className="truncate text-[11px] leading-4 font-normal text-muted-foreground group-data-panel-open:hidden">{holds}</span>}</span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-panel-open:rotate-180" aria-hidden />
        </AccordionPrimitive.Trigger></Hint>
      </AccordionPrimitive.Header>
      <AccordionPrimitive.Panel className="pb-3">{children}</AccordionPrimitive.Panel>
    </AccordionPrimitive.Item>
  )
}
// Folds of which only one is open at a time.
export const OneOf = ({children, className}: {children: ReactNode; className?: string}) => <AccordionPrimitive.Root data-one-of="" className={className}>{children}</AccordionPrimitive.Root>
// `holds` says which settings are in which fold, so that a setting that was
// searched for comes into view.
export function Folds({children, holds}: {children: ReactNode; holds?: Record<string, string[]>}) {
  const wanted = useLab(s => s.spotlight), [open, setOpen] = useState<string[]>([])
  useEffect(() => {
    const fold = wanted && Object.entries(holds ?? {}).find(([, keys]) => keys.includes(wanted))?.[0]
    if (fold) setOpen(o => o.includes(fold) ? o : [...o, fold])
  }, [wanted])
  return <Inside value={holds ?? {}}><AccordionPrimitive.Root className="mt-3" value={open} onValueChange={value => setOpen(value as string[])} multiple>{children}</AccordionPrimitive.Root></Inside>
}
