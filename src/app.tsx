// The whole screen. The head lies behind everything. Cards float around it and
// tell the camera how much room they take, so that the head stays in the middle
// of what is free.
import {useEffect, useRef, useState} from 'react'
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
import {Stage} from '@/components/app/stage'
import {TimeCard} from '@/components/app/time-card'
import {ToolPill} from '@/components/app/tool-pill'
import {MenuButton, Views} from '@/components/app/top-bar'
import {usePhone} from '@/components/app/use-screen'
import {Button} from '@/components/ui/button'
import {Toaster} from '@/components/ui/sonner'
import {TooltipProvider} from '@/components/ui/tooltip'
import {panelOf} from '@/panels'
import type {Start} from '@/state/links'
import {lab, useLab} from '@/state/lab'
import {useKeys} from '@/state/keys'

export function App({start}: {start: Start}) {
  const phone = usePhone(), panel = useLab(s => s.panel), away = useLab(s => s.away), alone = useLab(s => s.alone)
  const [ready, setReady] = useState(false), first = useRef(true)
  const Panel = panel && panelOf[panel]
  useKeys()
  // Tell the camera which part of the screen is free. On a phone that depends on
  // how high the bars at the bottom are, and a card can take 42 % of the screen.
  const bars = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ready) return
    const tell = () => {
      const high = innerHeight, taken = phone ? high - (bars.current?.getBoundingClientRect().top ?? high) + 8 : 0
      lab.setInsets(alone ? {left: 24, right: 24, top: 24, bottom: 24} : phone ? {left: 0, right: panel ? 72 : 0, top: 64, bottom: panel ? taken + 8 + .42 * high : taken}
        : {left: panel ? 440 : 96, right: innerWidth < 1100 ? 24 : 96, top: 64, bottom: 116}, first.current)
      first.current = false
    }
    tell()
    addEventListener('resize', tell)
    return () => removeEventListener('resize', tell)
  }, [ready, phone, panel, alone])

  return (
    <TooltipProvider delay={450}>
      <main className="fixed inset-0 overflow-hidden bg-background">
        <h1 className="sr-only">LocLab</h1>
        <Stage {...start} ready={() => setReady(true)} />
        {ready && <>
          {!alone && <Guard className="absolute bottom-40 left-1/2 -translate-x-1/2"><Callout /></Guard>}
          <div inert={alone} className={cn('pointer-events-none absolute inset-0 flex flex-col p-5 max-md:p-3 max-md:pb-[max(.75rem,env(safe-area-inset-bottom))]', alone && 'invisible')}>
            <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 max-md:grid-cols-[2.75rem_1fr] max-md:gap-2">
              <MenuButton small={phone} />
              <div className="grid justify-items-center gap-2"><Views /><Guard><ToolPill /></Guard></div>
            </header>
            <div className="absolute top-5 right-5 flex flex-col items-end gap-2 max-md:top-16 max-md:right-2">
              <Gizmo />
              {away && <Button variant="ghost" className="floating pointer-events-auto h-10 animate-in rounded-full bg-card px-3.5 fade-in-0" onClick={() => lab.fit()}><Focus className="text-primary" />Fit</Button>}
            </div>
            {phone && <ScaleBar className="visible absolute top-16 left-3" />}
            {!phone && (
              <div className="absolute top-26 bottom-30 left-5 flex items-start gap-3">
                <Rail />
                {Panel && <Guard key={panel}><Panel className="max-h-full w-84 slide-in-from-left-2" /></Guard>}
              </div>
            )}
            <footer className="mt-auto grid gap-2">
              <ProgressPill />
              <Guard><CollectPill /></Guard>
              {phone ? <>
                {Panel && <Guard key={panel}><Panel className="max-h-[42dvh] slide-in-from-bottom-4" /></Guard>}
                <div ref={bars} className="grid gap-2">
                  <Guard><TimeCard beside={<Chance small />} /></Guard>
                  <div className="floating pointer-events-auto rounded-[24px] p-1"><Rail flat /></div>
                </div>
              </> : (
                <div className="grid grid-cols-[1fr_minmax(0,40rem)_1fr] items-end gap-4">
                  <div><ScaleBar className="visible" /></div>
                  <Guard><TimeCard /></Guard>
                  <div className={cn('flex justify-end')}><Chance /></div>
                </div>
              )}
            </footer>
          </div>
        </>}
      </main>
      {ready && <Guard className="fixed top-24 left-1/2 -translate-x-1/2"><CommandMenu /><Dialogs /><DropZone /></Guard>}
      <Toaster position="top-center" offset={76} />
    </TooltipProvider>
  )
}
