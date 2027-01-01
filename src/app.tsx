// The whole screen. The head lies behind everything. Cards float around it and
// tell the camera how much room they take, so that the head stays in the middle
// of what is free.
import {useEffect, useRef, useState, type CSSProperties} from 'react'
import {Focus} from 'lucide-react'
import {cn} from 'cn'
import {Callout} from '@/components/app/callout'
import {Chance} from '@/components/app/chance'
import {CollectPill} from '@/components/app/collect-pill'
import {CommandMenu} from '@/components/app/command-menu'
import {Dialogs} from '@/components/app/dialogs'
import {DropZone} from '@/components/app/drop-zone'
import {Gizmo} from '@/components/app/gizmo'
import {Guard} from '@/components/app/guard'
import {ProgressPill} from '@/components/app/progress-pill'
import {Rail} from '@/components/app/rail'
import {ScaleBar} from '@/components/app/scale-bar'
import {Stage, Trouble} from '@/components/app/stage'
import {TimeCard} from '@/components/app/time-card'
import {ToolPill} from '@/components/app/tool-pill'
import {MenuButton, Views} from '@/components/app/top-bar'
import {useScreen} from '@/components/app/use-screen'
import {Button} from '@/components/ui/button'
import {Toaster} from '@/components/ui/sonner'
import {TooltipProvider} from '@/components/ui/tooltip'
import {panelOf} from '@/panels'
import type {Start} from '@/state/links'
import {lab, useLab} from '@/state/lab'
import {useKeys} from '@/state/keys'

export function App({start}: {start: Start}) {
  const screen = useScreen(), phone = screen === 'phone', low = screen === 'low', small = screen !== 'wide'
  const panel = useLab(s => s.panel), away = useLab(s => s.away), alone = useLab(s => s.alone)
  const [ready, setReady] = useState(false), first = useRef(true)
  const Panel = panel && panelOf[panel]
  useKeys()
  // Tell the camera which part of the screen is free. On a small one that depends on
  // how high the bars at the bottom are. A card on a phone takes a bit more than half
  // of what is left, so that the hair stays in view beside it.
  const bars = useRef<HTMLDivElement>(null), [{sheet, card}, setRoom] = useState({sheet: 0, card: 0})
  useEffect(() => {
    if (!ready) return
    const tell = () => {
      const high = innerHeight, top = small ? bars.current?.getBoundingClientRect().top ?? high : high, taken = high - top + 8
      const sheet = Math.round(Math.min(.42 * high, .55 * (top - 64))), card = low ? Math.round(Math.min(320, .44 * innerWidth)) : 336
      setRoom(now => now.sheet === sheet && now.card === card ? now : {sheet, card})
      lab.setInsets(alone ? {left: 24, right: 24, top: 24, bottom: 24} : phone ? {left: 0, right: panel ? 72 : 0, top: 64, bottom: panel ? taken + 8 + sheet : taken}
        : low ? {left: panel ? 80 + card : 72, right: panel ? 108 : 0, top: 60, bottom: taken} : {left: panel ? 440 : 96, right: innerWidth < 1100 ? 24 : 96, top: 64, bottom: 116}, first.current)
      first.current = false
    }
    tell()
    addEventListener('resize', tell)
    const watch = new ResizeObserver(tell)
    if (bars.current) watch.observe(bars.current)
    return () => { removeEventListener('resize', tell); watch.disconnect() }
  }, [ready, screen, panel, alone])

  // Next to a card the days step aside on a small screen. They stay for the card about growth when there is room.
  const track = !small ? 'beside' : Panel && (low || panel !== 'growth' || innerHeight < 620) ? 'none' : low ? 'beside' : 'below'
  return (
    <TooltipProvider delay={450}>
      <main className="fixed inset-0 overflow-hidden bg-background">
        <h1 className="sr-only">LocLab</h1>
        <Stage {...start} ready={() => setReady(true)} />
        {ready && <>
          {!alone && <Guard className="absolute bottom-40 left-1/2 -translate-x-1/2"><Callout small={small} /></Guard>}
          <div inert={alone} style={{'--sheet': sheet + 'px', '--side': card + 'px'} as CSSProperties}
            className={cn('pointer-events-none absolute inset-0 flex flex-col', small ? 'p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]' : 'p-5', low && 'pl-[max(.75rem,env(safe-area-inset-left))]', alone && 'invisible')}>
            <header className={cn('grid items-start', small ? 'grid-cols-[2.75rem_1fr] gap-2' : 'grid-cols-[1fr_auto_1fr] gap-3')}>
              <MenuButton small={small} />
              <div className={cn('grid justify-items-center gap-2', low && Panel && 'ml-[calc(var(--side)+1rem)]')}><Views /><Guard><ToolPill /></Guard></div>
            </header>
            <div className={cn('absolute flex flex-col items-end gap-2', small ? 'top-16 right-2' : 'top-5 right-5')}>
              <Gizmo />
              {away && <Button variant="ghost" className="floating pointer-events-auto h-10 animate-in rounded-full bg-card px-3.5 fade-in-0" onClick={() => lab.fit()}><Focus className="text-primary" />Fit</Button>}
            </div>
            {phone && <ScaleBar className="visible absolute top-16 left-3" />}
            {!phone && (
              <div className={cn('absolute flex items-start', low ? 'inset-y-3 gap-2' : 'top-26 bottom-30 left-5 gap-3')}>
                {low ? <div className="pt-13"><Rail bare /></div> : <Rail />}
                {Panel && <Guard key={panel}><Panel className="max-h-full w-(--side) slide-in-from-left-2" /></Guard>}
              </div>
            )}
            <footer className={cn('mt-auto grid gap-2', low && (Panel ? 'ml-[calc(var(--side)+4.25rem)]' : 'ml-15'))}>
              {low && <ScaleBar className="visible" />}
              <ProgressPill />
              <Guard><CollectPill /></Guard>
              {phone && Panel && <Guard key={panel}><Panel className="max-h-(--sheet) slide-in-from-bottom-4" /></Guard>}
              {small ? (
                <div ref={bars} className="grid gap-2">
                  <Guard><TimeCard beside={<Chance small />} track={track} /></Guard>
                  {phone && <div className="floating pointer-events-auto rounded-[24px] p-1"><Rail flat /></div>}
                </div>
              ) : (
                <div className="grid grid-cols-[1fr_minmax(0,40rem)_1fr] items-end gap-4">
                  <div><ScaleBar className="visible" /></div>
                  <Guard><TimeCard /></Guard>
                  <div className="flex justify-end"><Chance /></div>
                </div>
              )}
            </footer>
          </div>
        </>}
        <Trouble />
      </main>
      {ready && <Guard className="fixed top-24 left-1/2 -translate-x-1/2"><CommandMenu /><Dialogs /><DropZone /></Guard>}
      <Toaster position="top-center" offset={76} />
    </TooltipProvider>
  )
}
