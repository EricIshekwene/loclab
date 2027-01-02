// What care does to the same hairs. Head, hairs and speeds never change with it,
// so every difference comes from the care. Locs of the older kind show one loc
// with three kinds of care, locs of real hairs grow the whole head twice.
import {useEffect, useState} from 'react'
import {cn} from 'cn'
import {reserved} from '#lab/series.js'
import {Ask} from '@/components/app/ask'
import {Said, useSaid} from '@/components/app/setting-row'
import {Note, Title, whole} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {NumberField} from '@/components/ui/number-field'
import {save} from '@/state/files'
import {lab, useCase, useSettings} from '@/state/lab'
import {nextGrowth} from '../growth'
import {ToRealHairs, useGrown} from '../grown'
import {CaredFor} from './cared'

interface Matched {
  id: string; day: number; rate: number; inactive: boolean; growing: number; hairs: number; meanNewMm: number; natural: boolean
  rows: {care: 'selected' | 'untreated' | 'retwist'; looseMm: number; naturalMm: number; boundMm: number; lengthMm: number}[]
}
const last = 2147483646

export const ComparePage = () => useGrown() ? <CaredFor /> : <ThreeKinds />

function ThreeKinds() {
  const settings = useSettings(), selected = useCase(c => c.selected), pair = useCase(c => c.pair.join()), settling = useCase(c => c.settling), day = Number(settings.ageDays ?? 0), rooted = !!settings.arealRoots
  const [found, setFound] = useState<Matched & {of: unknown} | null>(null), [asked, setAsked] = useState<number | null>(null), draw = Number(settings.productionKey ?? 0), [said, say] = useSaid(draw)
  useEffect(() => {
    let live = true
    void lab.call('matched').then(m => { if (live && m) setFound({...m, of: settings}) })
    return () => { live = false }
  }, [settings, selected, pair, settling])
  // While the hair still grows to another day, the numbers and the day that stands with them are those of before.
  const old = !!found && found.of !== settings
  const names = {selected: old ? 'As it was' : 'As on screen', untreated: 'Nothing done', retwist: `Retwist on day ${whole(found?.day ?? day)}`}
  const take = (key: number) => { if (key !== draw) void lab.offer(`Growth ${key}. The head and day 0 stay the same.`, lab.apply({productionKey: key})) }
  const try_ = (key: number | null) => { if (key === null || key === draw) return; if (reserved(key)) setAsked(key); else take(key) }
  const table = async () => {
    const text = await lab.act('Working out all locs', 'matchedFile') as string | undefined
    if (text) save(`Growth-${settings.seed}-L${settings.lengthKey}-S${settings.growthKey}-H${draw}-D${day}.csv`, text, 'text/csv')
  }
  return <>
    <Title>{found ? `Loc ${found.id} on day ${whole(found.day)}` : 'Working it out'}</Title>
    {day === 0 && <Note className="mb-2">On day 0 nothing has grown yet, so only the retwist makes a difference. Move the time to see more.</Note>}
    {found && <div aria-busy={old} className={cn('transition-opacity', old && 'opacity-45')}>
      <table className="tabular w-full text-right text-[13px]">
        <caption className="sr-only">Lengths in millimetres for three kinds of care</caption>
        <thead className="text-xs text-muted-foreground"><tr className="border-b border-line align-bottom">
          <th scope="col" className="py-1.5 text-left font-normal">mm</th><th scope="col" className="font-normal">Loose</th>{found.natural && <th scope="col" className="pl-2 font-normal">Locked<br />by itself</th>}<th scope="col" className="pl-2 font-normal">By<br />retwist</th><th scope="col" className="pl-2 font-normal">Length</th>
        </tr></thead>
        <tbody>{found.rows.map(r => (
          <tr key={r.care} className="border-b border-line last:border-0"><th scope="row" className="py-2 text-left font-medium">{names[r.care]}</th>
            <td>{r.looseMm.toFixed(1)}</td>{found.natural && <td>{r.naturalMm.toFixed(1)}</td>}<td>{r.boundMm.toFixed(1)}</td><td>{r.lengthMm.toFixed(1)}</td></tr>
        ))}</tbody>
      </table>
      <Note className="mt-2">{found.growing.toLocaleString('en')} of its {found.hairs.toLocaleString('en')} hairs are growing, at {found.rate.toFixed(3)} mm a day{found.inactive ? '. All of them rest' : ''}. Each hair has made {found.meanNewMm.toFixed(1)} mm on average. “As on screen” uses the care on your time track.</Note>
    </div>}
    <Button variant="secondary" size="sm" className="mt-3 w-full" disabled={!rooted || old || !found} onClick={() => void table()} hint="These numbers for all locs, as a table" why={rooted ? `Day ${whole(day)} is still being worked out` : 'This older case has no single hairs'}>Save this table for every loc</Button>

    <Title>Same head, other growth</Title>
    <Note className="mb-2">Which hairs rest and how fast each one grows is chance. A number stands for one outcome. The head and day 0 never change with it.</Note>
    <div className="flex items-center gap-1.5">
      <label className="flex flex-1 items-center gap-2 text-sm">Growth
        <NumberField hint="The same number always gives the same growth" value={draw} min={0} max={last} grid={1} disabled={!rooted} set={try_} say={say} className="h-8 w-28 text-right" aria-label="Number of the growth" />
      </label>
      <Button size="sm" variant="secondary" disabled={!rooted || (!settings.cycling && !Number(settings.hairSpreadPct) && !Number(settings.idlePct)) || Number(settings.idlePct) === 100} onClick={() => void nextGrowth(settings)} hint="Other hairs rest and others grow faster" why="All hairs of this case grow alike">Another one</Button>
    </div>
    <Said text={said} />
    <Note className="mt-1.5">{reserved(draw) ? 'This number is one of those kept for the final check.' : 'Every fifth number is kept for the final check.'}</Note>

    <ToRealHairs className="mt-4 border-t border-line pt-3">These older locs take one retwist. Locs of real hairs take one every few weeks, and the same head can grow with and without it.</ToRealHairs>

    <Ask open={asked !== null} title="Look at a growth of the final check?" yes="Open it" onYes={() => take(asked!)} onClose={() => setAsked(null)}>
      <p>Every fifth number is kept for the final check. Once you have seen growth {asked}, don’t use it to judge what you tuned.</p>
    </Ask>
  </>
}
