// While hair is made, the last picture lies blurred behind a card that says what is being done. The new hair
// comes on screen when it is complete, never in pieces.
import {useEffect, useState} from 'react'
import {Button} from '@/components/ui/button'
import {Progress} from '@/components/ui/progress'
import {Spinner} from '@/components/ui/spinner'
import {cancels, lab, useCase, useLab} from '@/state/lab'
import {useScreen} from './use-screen'

// True once something has lasted long enough to be worth a word.
export function useLasting(on: boolean, after: number) {
  const [lasting, setLasting] = useState(false)
  useEffect(() => {
    if (!on) { setLasting(false); return }
    const timer = setTimeout(() => setLasting(true), after)
    return () => clearTimeout(timer)
  }, [on, after])
  return on && (lasting || !after)
}
// Most changes of a loc take no longer than a blink. At the very start there is nothing else to look at.
export function useLoading() {
  const opened = !!useCase(c => c.kind), making = useLab(s => !!s.making && !s.broken)
  return useLasting(making, opened ? 220 : 0)
}

/** What goes on while locs look for their place at rest. */
export const hanging = (locs: number) => `Working out how ${locs} locs hang`

const wide = 288
export function Loader() {
  const making = useLab(s => s.making), rising = useLab(s => s.rising), laying = useLab(s => s.laying), meeting = useLab(s => s.meeting), hairs = useLab(s => s.hairs), locs = useLab(s => s.shown?.locs), workspace = useLab(s => s.workspace), cancel = useLab(cancels)
  const tall = useLab(s => s.tall && !!s.panel), slim = useScreen() === 'phone' && tall
  const plot = useCase(c => c.plot?.hairs), started = useLab(s => Object.keys(s.cases).length > 0), [most, setMost] = useState({of: '', share: 0})
  // Growing takes most of the time where locs have to grow. Then they find their place at rest, and after a long time the way of their hairs past each other
  // takes long as well. Nothing tells beforehand how long each of them takes, so these are the places on the bar where they end.
  const {step = 'work', grown, laid, met, text = ''} = making ?? {}, lie = grown ? .7 : laid ? .25 : .05, before = met ? .6 : lie
  const now = step === 'light' ? .97 : step === 'hair' ? before + (.95 - before) * hairs : rising ? .6 * (rising.day - rising.from) / Math.max(1, rising.to - rising.from)
    : laying ? grown ? .6 + .1 * laying.share : .25 * laying.share : meeting !== null ? lie + (.6 - lie) * meeting : 0
  // It never goes back, until something else is made.
  const share = Math.max(most.of === text ? most.share : 0, now), counted = step === 'hair' || !!rising || !!laying || meeting !== null
  // Kept while it draws and not in an effect: when many messages come at once, each effect would leave another one behind, and after fifty React gives up.
  if (most.of !== text || now > most.share) setMost({of: text, share})
  // It lies over the middle of the model, and beside an open card where that leaves less room.
  const {centre: {x, y}, insets} = lab.viewer?.rig ?? {centre: {x: 0, y: 0}, insets: {left: 0}}, half = innerWidth / 2
  const aside = Math.min(Math.max(x, insets.left + 8 + wide / 2 - half), half - 8 - wide / 2)
  const of = workspace === 'scalp' ? plot ? `${plot.toLocaleString('en')} single hairs` : 'the single hairs' : workspace === 'pair' ? 'the hair of both locs' : `the hair of ${locs ?? 'all'} locs`
  const doing = step === 'light' ? 'Adding light and shadow' : step === 'hair' ? `Drawing ${of}`
    : rising ? `Growing every hair: day ${rising.day.toLocaleString('en')} of ${rising.to.toLocaleString('en')}` : laying ? hanging(laying.locs) : meeting !== null ? 'Moving apart hairs that overlap' : started ? 'Working out how the hair lies' : 'Starting the simulator'
  const end = rising ? <Button size="xs" variant="ghost" className="-mr-2 pointer-coarse:h-10 pointer-coarse:px-4" onClick={() => lab.stopHere()} hint={making?.back || !started ? 'The hair stays on the day it reached' : 'Everything stays as it was before'}>Stop</Button>
    : cancel && <Button size="xs" variant="ghost" className="-mr-2 pointer-coarse:h-10 pointer-coarse:px-4" onClick={() => lab.cancel()} hint="Everything stays as it was before">Cancel</Button>
  // A tall card on a phone leaves no more than one line above it.
  if (slim) return (
    <div data-slot="loader" className="floating absolute inset-x-3 top-15 flex h-12 animate-in items-center gap-2.5 overflow-hidden rounded-full pr-4 pl-4 duration-300 fade-in-0">
      <Spinner className="size-4 shrink-0 text-primary" aria-hidden role="presentation" />
      <p role="status" className="min-w-0 flex-1 truncate text-sm font-medium">{text}</p>
      {counted && <span aria-hidden className="tabular text-xs text-muted-foreground">{Math.floor(100 * share)}%</span>}
      {end}
      <Progress value={100 * share} waits={!counted} aria-label={text} getAriaValueText={() => doing} className="absolute inset-x-0 bottom-0 *:data-[slot=progress-track]:h-0.5 *:data-[slot=progress-track]:rounded-none" />
    </div>
  )
  return (
    <div data-slot="loader" className="pointer-events-none absolute top-1/2 left-1/2" style={{translate: `calc(-50% + ${Math.round(aside)}px) calc(-50% + ${Math.round(y)}px)`}}>
      <div style={{width: wide}} className="floating pointer-events-auto grid animate-in grid-cols-1 gap-2.5 rounded-3xl px-4 pt-3.5 pb-4 duration-300 fade-in-0 zoom-in-95">
        <div className="flex min-h-7 items-center gap-2.5">
          <Spinner className="size-4 shrink-0 text-primary" aria-hidden role="presentation" />
          <p role="status" className="min-w-0 flex-1 truncate text-sm font-medium">{text}</p>
          {end}
        </div>
        <Progress value={100 * share} waits={!counted} aria-label={text} getAriaValueText={() => doing} className="*:data-[slot=progress-track]:h-1" />
        <p aria-hidden className="tabular flex justify-between gap-3 text-xs text-muted-foreground"><span>{doing}</span>{counted && <span>{Math.floor(100 * share)}%</span>}</p>
      </div>
    </div>
  )
}
