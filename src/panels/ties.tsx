// Which locs a grown loc has grown together with. It can only tell once the locs
// beside it are grown to the same day, so this is asked when its card is open.
import {useEffect, useState} from 'react'
import {ArrowRight} from 'lucide-react'
import {cn} from 'cn'
import {Hint} from '@/components/app/hint'
import {force, Note, Title, whole} from '@/components/app/stats'
import {lab, useCase, useLab, useSettings} from '@/state/lab'

// hairs = hairs that lie in both, joinedMm = how far from the skin the two are
// one, holds = pull that parts them there [N].
interface Tie { id: string; hairs: number; joinedMm: number; holds: number }

export function Ties({id}: {id: string}) {
  const settings = useSettings(), events = useCase(c => c.events), places = useCase(c => c.edits), busy = useLab(s => !!s.task), other = useCase(c => c.pair?.find(p => p !== id))
  const [found, setFound] = useState<{of: string; ties: Tie[]} | null>(null)
  useEffect(() => {
    if (busy) return
    let wanted = true
    lab.ask('growthOf', id).then(g => { if (wanted) setFound({of: id, ties: (g as {neighbours?: Tie[]}).neighbours ?? []}) }, () => {})
    return () => { wanted = false }
  }, [id, settings, events, places, busy])
  const ties = found?.of === id ? found.ties : null
  return <>
    <Title>Grown together with</Title>
    {ties?.length ? <>
      <ul className="grid gap-1.5">
        {ties.map(({id: name, hairs, joinedMm, holds}) => (
          <li key={name}>
            <Hint text={`Shows ${id} and ${name} together in Two locs`} side="top"><button type="button" aria-pressed={name === other} onClick={() => void lab.act('Opening ' + name, 'choose', id, name)}
              className={cn('flex w-full items-center gap-2 rounded-2xl bg-muted px-3 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:min-h-11', name === other && 'bg-accent text-accent-foreground')}>
              <span className="grid flex-1"><span className="text-sm font-medium">{name}</span>
                <span className="text-[11px] leading-4 text-muted-foreground">{hairs === 1 ? '1 hair' : `${whole(hairs)} hairs`}{joinedMm >= .5 && ` · joined up to ${joinedMm.toFixed(0)} mm`}</span></span>
              <span className="tabular text-xs">{force(holds)}</span>
              <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden />
            </button></Hint>
          </li>
        ))}
      </ul>
      <Note className="mt-1.5">Hairs that lie in both, and the pull that parts them near the skin. The hairs are counted. The pull is a value of the model, nobody has measured it.</Note>
    </> : <Note>{ties ? 'It shares no hair with the locs beside it.' : 'Counting the hairs they share.'}</Note>}
  </>
}
