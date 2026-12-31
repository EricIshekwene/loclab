// One loc, three kinds of care. Head, hairs and speeds are the same in all
// three, so every difference comes from the care.
import {useEffect, useState} from 'react'
import {reserved} from '#lab/series.js'
import {Ask} from '@/components/app/ask'
import {Note, Title, whole} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import {NumberField, NumberFieldInput} from '@/components/ui/number-field'
import {save} from '@/state/files'
import {lab, useCase, useSettings} from '@/state/lab'
import {nextGrowth} from '../growth'

interface Matched {
  id: string; day: number; rate: number; inactive: boolean; growing: number; hairs: number; meanNewMm: number; natural: boolean
  rows: {care: 'selected' | 'untreated' | 'retwist'; looseMm: number; naturalMm: number; boundMm: number; lengthMm: number}[]
}
const last = 2147483646

export function ComparePage() {
  const settings = useSettings(), selected = useCase(c => c.selected), pair = useCase(c => c.pair.join()), settling = useCase(c => c.settling), day = Number(settings.ageDays ?? 0), rooted = !!settings.arealRoots
  const [found, setFound] = useState<Matched | null>(null), [asked, setAsked] = useState<number | null>(null), draw = Number(settings.productionKey ?? 0)
  useEffect(() => {
    let live = true
    void lab.call('matched').then(m => { if (live && m) setFound(m) })
    return () => { live = false }
  }, [settings, selected, pair, settling])
  const names = {selected: 'As on screen', untreated: 'Nothing done', retwist: `Retwist on day ${whole(day)}`}
  const use = (key: number) => { if (key !== draw) void lab.apply({productionKey: key}).then(() => lab.offerUndo(`Growth ${key}. The head and day 0 stay the same.`)) }
  const try_ = (key: number | null) => { if (key === null || key === draw) return; if (reserved(key)) setAsked(key); else use(key) }
  const table = async () => {
    const text = await lab.act('Working out all locs', 'matchedFile') as string | undefined
    if (text) save(`Growth-${settings.seed}-L${settings.lengthKey}-S${settings.growthKey}-H${draw}-D${day}.csv`, text, 'text/csv')
  }
  return <>
    <Title>{found ? `Loc ${found.id} on day ${whole(day)}` : 'Working it out'}</Title>
    {day === 0 && <Note className="mb-2">On day 0 all three are the same. Move the time to see a difference.</Note>}
    {found && <>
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
    </>}
    <Button variant="secondary" size="sm" className="mt-3 w-full" disabled={!rooted} onClick={() => void table()}>Save this table for every loc</Button>

    <Title>Same head, other growth</Title>
    <Note className="mb-2">Which hairs rest and how fast each one grows is chance. A number stands for one outcome. The head and day 0 never change with it.</Note>
    <div className="flex items-center gap-1.5">
      <label className="flex flex-1 items-center gap-2 text-sm">Growth
        <NumberField value={draw} min={0} max={last} step={1} disabled={!rooted} format={{useGrouping: false}} onValueCommitted={value => try_(value === null ? null : Math.round(value))}><NumberFieldInput className="h-8 w-28 text-right" aria-label="Number of the growth" /></NumberField>
      </label>
      <Button size="sm" variant="secondary" disabled={!rooted || (!settings.cycling && !Number(settings.hairSpreadPct) && !Number(settings.idlePct)) || Number(settings.idlePct) === 100} onClick={() => void nextGrowth(settings)}>Another one</Button>
    </div>
    <Note className="mt-1.5">{reserved(draw) ? 'This number is one of those kept for the final check.' : 'Every fifth number is kept for the final check.'}</Note>

    <Ask open={asked !== null} title="Look at a growth of the final check?" yes="Open it" onYes={() => use(asked!)} onClose={() => setAsked(null)}>
      <p>Every fifth number is kept for the final check. Once you have seen growth {asked}, don’t use it to judge what you tuned.</p>
    </Ask>
  </>
}
