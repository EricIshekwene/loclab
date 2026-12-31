// The whole screen. The head lies behind everything. Cards float around it and
// tell the camera how much room they take, so that the head stays in the middle
// of what is free.
import {useEffect, useRef, useState} from 'react'
import {Focus} from 'lucide-react'
import {cn} from 'cn'
import {Callout} from '@/components/app/callout'
import {Chance} from '@/components/app/chance'
import {CommandMenu} from '@/components/app/command-menu'
import {Dialogs} from '@/components/app/dialogs'
import {DropZone} from '@/components/app/drop-zone'
import {Gizmo} from '@/components/app/gizmo'
import {ProgressPill} from '@/components/app/progress-pill'
import {Rail} from '@/components/app/rail'
import {Stage} from '@/components/app/stage'
import {TimeCard} from '@/components/app/time-card'
import {MenuButton, ViewButton, Workspaces} from '@/components/app/top-bar'
import {usePhone} from '@/components/app/use-screen'
import {Button} from '@/components/ui/button'
import {Toaster} from '@/components/ui/sonner'
import {TooltipProvider} from '@/components/ui/tooltip'
import {DetailsCard, panelOf} from '@/panels'
import type {Start} from '@/state/links'
import {lab, useLab} from '@/state/lab'
import {useKeys} from '@/state/keys'

export function App({start}: {start: Start}) {
  const phone = usePhone(), panel = useLab(s => s.panel), details = useLab(s => s.details), away = useLab(s => s.away)
  const [ready, setReady] = useState(false), first = useRef(true)
  const Panel = panel && panelOf[panel]
  useKeys()
  // Tell the camera which part of the screen is free.
  useEffect(() => {
    if (!ready) return
    const high = innerHeight
    lab.setInsets(phone ? {left: 0, right: 0, top: 64, bottom: panel || details ? high * .42 + 190 : 206}
      : {left: panel ? 440 : 96, right: details ? 372 : 96, top: 64, bottom: 116}, first.current)
    first.current = false
  }, [ready, phone, panel, details])

  return (
    <TooltipProvider delay={450}>
      <main className="fixed inset-0 overflow-hidden bg-background">
        <h1 className="sr-only">LocLab</h1>
        <Stage {...start} ready={() => setReady(true)} />
        {ready && <>
          <Callout />
          <div className="pointer-events-none absolute inset-0 flex flex-col p-5 max-md:p-3 max-md:pb-[max(.75rem,env(safe-area-inset-bottom))]">
            <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 max-md:grid-cols-[2.75rem_1fr_2.75rem] max-md:justify-items-center">
              <MenuButton small={phone} />
              <Workspaces />
              <div className="flex flex-col items-end gap-2">
                <ViewButton />
                <Gizmo />
                {away && <Button variant="ghost" className="floating pointer-events-auto h-10 animate-in rounded-full bg-card px-3.5 fade-in-0" onClick={() => lab.fit()}><Focus className="text-primary" />Fit</Button>}
              </div>
            </header>
            {!phone && (
              <div className="absolute top-26 bottom-30 left-5 flex items-start gap-3">
                <Rail />
                {Panel && <Panel key={panel} className="max-h-full w-84 slide-in-from-left-2" />}
              </div>
            )}
            {!phone && details && <DetailsCard className="absolute top-56 right-5 bottom-24 h-fit max-h-[calc(100%-20rem)] w-80 slide-in-from-right-2" />}
            <footer className="mt-auto grid gap-2">
              <ProgressPill />
              {phone ? <>
                {details ? <DetailsCard className="max-h-[42dvh] slide-in-from-bottom-4" /> : Panel && <Panel key={panel} className="max-h-[42dvh] slide-in-from-bottom-4" />}
                <TimeCard beside={<Chance small />} />
                <div className="floating pointer-events-auto rounded-[24px] p-1"><Rail flat /></div>
              </> : (
                <div className="grid grid-cols-[1fr_minmax(0,40rem)_1fr] items-end gap-4">
                  <span />
                  <TimeCard />
                  <div className={cn('flex justify-end')}><Chance /></div>
                </div>
              )}
            </footer>
          </div>
        </>}
      </main>
      {ready && <><CommandMenu /><Dialogs /><DropZone /></>}
      <Toaster position="top-center" offset={76} />
    </TooltipProvider>
  )
}
