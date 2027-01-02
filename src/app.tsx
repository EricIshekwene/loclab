// The whole screen. The head lies behind everything, in the middle. Cards float
// around it and tell the camera how much room they take. The head makes way only
// for a card that would otherwise lie on top of it.
import {useEffect, useRef, useState, type CSSProperties} from 'react'
import {Focus} from 'lucide-react'
import {cn} from 'cn'
import {Callout} from '@/components/app/callout'
import {CutLine} from '@/components/app/cut-line'
import {Chance} from '@/components/app/chance'
import {CollectPill} from '@/components/app/collect-pill'
import {CommandMenu} from '@/components/app/command-menu'
import {Dialogs} from '@/components/app/dialogs'
import {DropZone} from '@/components/app/drop-zone'
import {Gizmo} from '@/components/app/gizmo'
import {Guard} from '@/components/app/guard'
import {Hint, patience} from '@/components/app/hint'
import {useLoading} from '@/components/app/loader'
import {Layers} from '@/components/app/layers'
import {ProgressPill} from '@/components/app/progress-pill'
import {Rail} from '@/components/app/rail'
import {ScaleBar} from '@/components/app/scale-bar'
import {Stage, Trouble} from '@/components/app/stage'
import {TimeCard} from '@/components/app/time-card'
import {pillShown, ToolPill} from '@/components/app/tool-pill'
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
  const panel = useLab(s => s.panel), away = useLab(s => s.away), alone = useLab(s => s.alone), tooled = useLab(pillShown)
  // The names of the layers under the skin. A card on a small screen takes their place for a while.
  const named = useLab(s => s.under !== null) && !(small && panel)
  const [ready, setReady] = useState(false), first = useRef(true), loading = useLoading()
  const Panel = panel && panelOf[panel], tall = useLab(s => s.tall) && phone && !!Panel
  useKeys()
  // Tell the camera which part of the screen is free. On a small one that depends on
  // how high the bars at the bottom are. A card on a phone takes a bit more than half
  // of what is left, so that the hair stays in view beside it.
  const bars = useRef<HTMLDivElement>(null), [{sheet, card, over, bottom}, setRoom] = useState({sheet: 0, card: 0, over: 76, bottom: 0})
  useEffect(() => {
    if (!ready) return
    const measure = () => {
      const high = innerHeight, top = small ? bars.current?.getBoundingClientRect().top ?? high : high, taken = high - top + 8
      const sheet = Math.round(Math.min(.42 * high, .55 * (top - 64))), card = low ? Math.round(Math.min(320, .44 * innerWidth)) : 352
      // Messages stand over Randomize, or over the time card where both would meet.
      const over = innerWidth < 1480 ? 124 : 76
      setRoom(now => now.sheet === sheet && now.card === card && now.over === over && now.bottom === taken ? now : {sheet, card, over, bottom: taken})
      lab.setInsets(alone ? {left: 24, right: 24, top: 24, bottom: 24} : phone ? {left: 0, right: named ? 160 : panel ? 72 : 0, top: tooled ? 124 : 64, bottom: panel ? taken + 8 + sheet : taken}
        : low ? {left: panel ? 80 + card : 72, right: named ? 168 : panel ? 92 : 0, top: panel && tooled ? 124 : 60, bottom: taken} : {left: panel ? 456 : 96, right: named ? 272 : innerWidth < 1100 ? 24 : 96, top: 64, bottom: 116}, first.current)
      first.current = false
    }
    measure()
    addEventListener('resize', measure)
    const watch = new ResizeObserver(measure)
    if (bars.current) watch.observe(bars.current)
    return () => { removeEventListener('resize', measure); watch.disconnect() }
  }, [ready, screen, panel, alone, tooled, named])

  // Next to a card the days step aside on a small screen. They stay for the card about growth when there is room.
  const track = !small ? 'beside' : Panel && (low || tall || panel !== 'growth' || innerHeight < 620) ? 'none' : low ? 'beside' : 'below'
  return (
    <TooltipProvider delay={patience}>
      <main className="fixed inset-0 overflow-clip bg-background" style={{'--sheet': sheet + 'px', '--side': card + 'px', '--bars': bottom + 'px'} as CSSProperties}>
        <h1 className="sr-only">LocLab</h1>
        <Stage {...start} loading={loading} ready={() => setReady(true)} />
        {ready && <>
          {/* A label points at something in the picture. While that lies blurred behind the loader it points at nothing. */}
          {!alone && <div className="group/labels" data-loading={loading || undefined}>
            <Guard className="hidden"><CutLine /></Guard>
            <Guard className="absolute bottom-40 left-1/2 -translate-x-1/2">{named && <Layers screen={screen} />}<Callout small={small} /></Guard>
          </div>}
          <div inert={alone} className={cn('pointer-events-none absolute inset-0 flex flex-col', small ? 'p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]' : 'p-5', low && 'pl-[max(.75rem,env(safe-area-inset-left))]', alone && 'invisible')}>
            <header className={cn('grid items-start', small ? 'grid-cols-[2.75rem_1fr] gap-2' : 'grid-cols-[1fr_auto_1fr] gap-3')}>
              <MenuButton small={small} />
              <div className={cn('grid justify-items-center gap-2', low && Panel && 'ml-[calc(var(--side)+1rem)]')}><Views />{!small && <Guard><ToolPill /></Guard>}</div>
            </header>
            {/* On a small screen the names of the layers stand where the small axes are, and the loader and a tall card need the room. */}
            <div id="axes" className={cn('absolute flex flex-col items-end gap-2', small ? 'top-16 right-2' : 'top-5 right-5', low && Panel && tooled && 'max-[763px]:top-32', phone && tooled && 'max-[359px]:invisible', small && (named || loading || tall) && 'invisible')}>
              <Gizmo small={small} />
              {away && <Hint text="Bring the whole model back into the middle" keys="F" side="left"><Button variant="ghost" className="floating pointer-events-auto h-10 animate-in rounded-full bg-card px-3.5 fade-in-0" onClick={() => lab.fit()}><Focus className="text-primary" />Fit</Button></Hint>}
            </div>
            {/* On a small screen the tool in the hand stands beside the hair, not on top of it. */}
            {small && (
              <div className={cn('absolute top-16 grid justify-items-start gap-2', (loading || tall) && 'invisible', phone ? 'left-3' : Panel ? 'left-[calc(var(--side)+5.75rem)]' : 'left-21')}>
                <Guard><ToolPill small /></Guard>{phone && !tall && <ScaleBar className="visible" />}
              </div>
            )}
            {!phone && (
              // In a narrow window the bar for the hand reaches over the card, which then stands below it.
              <div className={cn('absolute flex items-start', low ? 'inset-y-3 gap-2' : 'top-26 bottom-30 left-5 gap-3', !low && Panel && tooled && 'max-[1391px]:top-31')}>
                {low ? <div className="pt-13"><Rail bare /></div> : <Rail />}
                {Panel && <Guard key={panel}><Panel className="max-h-full w-(--side) slide-in-from-left-2" /></Guard>}
              </div>
            )}
            <footer className={cn('mt-auto grid gap-2', low && (Panel ? 'ml-[calc(var(--side)+4.25rem)]' : 'ml-15'))}>
              {low && <ScaleBar className="visible" />}
              <ProgressPill />
              <Guard><CollectPill /></Guard>
              {phone && Panel && <Guard key={panel}><Panel className={cn('slide-in-from-bottom-4', tall ? 'max-h-[calc(100dvh-var(--bars)-7.25rem)]' : 'max-h-(--sheet)')} /></Guard>}
              {small ? (
                <div ref={bars} className="grid gap-2">
                  <Guard><TimeCard beside={<Chance small />} track={track} /></Guard>
                  {phone && <div className="floating pointer-events-auto rounded-[24px] p-1"><Rail flat /></div>}
                </div>
              ) : (
                <div className="grid grid-cols-[1fr_minmax(0,44rem)_1fr] items-end gap-4">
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
      {/* On a small screen a message lies over the row with the views for a moment, as in Klarna and Uber Eats. Everywhere else it would hide hair or a card. */}
      <Toaster position={small ? low ? 'top-right' : 'top-center' : 'bottom-right'} offset={low ? {top: 8, right: 12} : {bottom: over, right: 20}} mobileOffset={{top: 'max(.5rem, env(safe-area-inset-top))', left: 12, right: 12}}
        style={{'--width': low ? `min(356px, 100vw - ${Panel ? card + 100 : 84}px)` : '356px'} as CSSProperties} />
    </TooltipProvider>
  )
}
