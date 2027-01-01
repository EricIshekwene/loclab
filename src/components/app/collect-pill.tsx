// While changes are collected: how many there are, and one button that applies
// them all. It stays in sight whichever card is open.
import {X} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {lab, useCase, useLab} from '@/state/lab'

export function CollectPill() {
  const on = useLab(s => s.together), draft = useLab(s => s.draft), settings = useCase(c => c.settings)
  if (!on) return null
  const n = Object.entries(draft).filter(([key, value]) => value !== settings?.[key]).length
  return (
    <div role="group" aria-label="Collected changes" className="floating pointer-events-auto mx-auto flex min-h-11 w-fit animate-in items-center gap-1.5 rounded-full py-1.5 pr-1.5 pl-4 text-[13px] fade-in-0 slide-in-from-bottom-1">
      <span role="status" className="tabular mr-1.5">{n ? `${n} ${n === 1 ? 'change' : 'changes'} collected` : 'Change what you like, then apply it in one go'}</span>
      {n > 0 && <>
        <Button size="sm" className="rounded-full" onClick={() => lab.applyCollected()} hint="Makes the hair once, with all of these changes">Apply</Button>
        <Button size="sm" variant="secondary" className="rounded-full" onClick={() => lab.forget()} hint="Everything stays as it is on screen">Drop them</Button>
      </>}
      <Button size="icon-sm" variant="ghost" className="rounded-full" onClick={() => lab.collect(false)} aria-label="Stop collecting" hint="From now on each change shows at once again"><X /></Button>
    </div>
  )
}
