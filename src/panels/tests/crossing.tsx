// Hairs that reach the other loc, and three test strands to pull by hand.
import {useEffect, useState} from 'react'
import {setting} from '#lab/settings.js'
import {Hint} from '@/components/app/hint'
import {SettingRow} from '@/components/app/setting-row'
import {Note, Title, whole} from '@/components/app/stats'
import {SwitchRow} from '@/components/app/switch-row'
import {Button} from '@/components/ui/button'
import {saveJson} from '@/state/files'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {viewOf} from '@/state/views'

interface Entry { id: string; owner: string; toward: string; serial: number; mm: number; released: boolean }
const most = 60

export function CrossingPage() {
  const settings = useSettings(), pair = useCase(c => c.pair) ?? [], released = useCase(c => c.released), settling = useCase(c => c.settling), day = Number(settings.ageDays ?? 0)
  const [list, setList] = useState<Entry[] | null>(null), [shown, setShown] = useState(''), rooted = !!settings.arealRoots, both = pair.join(' and ')
  const single = viewOf(useLab(s => s.workspace)).tools.includes('hair'), selected = useCase(c => c.selected)
  useEffect(() => setList(null), [pair.join()])
  // While hair moves, the last list stays until the next one is there.
  useEffect(() => {
    let live = true
    void lab.run('Following every hair', () => lab.ask('crossings')).then(found => { if (live) setList((found as Entry[] | undefined) ?? []) })
    return () => { live = false }
  }, [settings, pair.join(), released, settling])
  // The mark is gone as soon as its loc is left.
  const marked = selected && list?.some(e => e.id === shown && e.owner === selected) ? shown : ''
  const look = async (entry: Entry) => { setShown(entry.id); await lab.call('choose', entry.owner); await lab.showHair(entry.serial) }
  const next = () => { if (list?.length) void look(list[(list.findIndex(e => e.id === shown) + 1) % list.length]) }
  return <>
    <Title>{both}</Title>
    <p className="text-sm">{list === null ? 'Following every hair of both locs…' : list.length ? <><b className="tabular text-lg font-semibold">{whole(list.length)}</b> {list.length === 1 ? 'hair reaches' : 'hairs reach'} over the part to the other loc.</> : 'No hair reaches over the part.'}</p>
    {!!list?.length && <>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Button size="sm" onClick={next} hint="Marks a hair that crosses over and goes there">{shown ? 'Show the next one' : 'Show the first one'}</Button>
        <Button size="sm" variant="secondary" onClick={() => void lab.call('crossingRecord').then(r => { if (r) saveJson(`LocLab-crossings-${settings.seed}-day-${day}`, r) })} hint="A file with every hair that crosses over">Save the list</Button>
      </div>
      <ul className="scroller mt-2 grid max-h-48 overflow-y-auto rounded-2xl bg-muted p-1" aria-label="Hairs that cross over">
        {list.slice(0, most).map(e => (
          <li key={e.id}><Hint text={`A hair of loc ${e.owner} that reaches ${e.toward}. Shows it in the picture.`} side="right"><button type="button" aria-pressed={e.id === marked} onClick={() => void look(e)} className="tabular flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[13px] outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:bg-accent aria-pressed:text-accent-foreground">
            <span className="flex-1 font-medium">{e.id}</span><span className="text-xs text-muted-foreground">crosses {e.mm?.toFixed(1)} mm from its root</span></button></Hint></li>
        ))}
      </ul>
      {list.length > most && <Note className="mt-1.5">The first {most} are listed. The saved file has all of them.</Note>}
    </>}
    <Note className="mt-2">{settings.coherentRoots ? 'Follows the full path of each loose hair.' : 'Looks at the first 10 mm of each hair.'} Crossing over is not a knot, and nothing here counts as solved. To test another part, click a loc and choose its neighbour.</Note>

    <Title>Test hairs F01 and F02</Title>
    <Hand pull={single} />
    <Title>Test strand X01</Title>
    <Strand rooted={rooted} pull={single} />
    {!single && <Note className="mt-2">Pulling a test hair or the strand works in Two locs.</Note>}
  </>
}

function Hand({pull}: {pull: boolean}) {
  const on = useLab(s => s.probes), tool = useLab(s => s.tool), pair = useCase(c => c.pair) ?? [], [held, setHeld] = useState('')
  const take = (id: string) => { const off = tool === 'probe' && held === id; if (!off) lab.viewer.probe = id; setHeld(off ? '' : id); lab.setTool(off ? 'look' : 'probe') }
  return <>
    <SwitchRow name="Show two loose hairs" help={`One on ${pair[0]} and one on ${pair[1]}, to see how far a hair reaches over the part`} on={on} set={value => { lab.setView({probes: value}); if (!value && tool === 'probe') lab.setTool('look') }} />
    {on && pull && <div className="mt-1 grid grid-cols-2 gap-1.5">
      {['F01', 'F02'].map(id => <Button key={id} size="sm" variant={tool === 'probe' && held === id ? 'default' : 'secondary'} aria-pressed={tool === 'probe' && held === id} onClick={() => take(id)} hint={`Then drag anywhere to move the tip of ${id}`}>{tool === 'probe' && held === id ? `Pulling ${id}` : `Pull ${id}`}</Button>)}
    </div>}
    {on && tool === 'probe' && <Note className="mt-1.5">Drag anywhere to move the tip of {held}. Only the skin stops it. It passes through the other hair, because LocLab can’t work out yet how loose hairs catch on each other.</Note>}
  </>
}

function Strand({rooted, pull}: {rooted: boolean; pull: boolean}) {
  const on = !!useCase(c => c.settings.cross), trace = useLab(s => s.trace), tool = useLab(s => s.tool)
  return <>
    <SwitchRow name="Tie one strand over the part" help="A made-up strand that belongs to both locs, as a known problem to solve" on={on} set={value => { void lab.call('showCrossing', value); if (!value && tool === 'crossing') lab.setTool('look') }} />
    {on && <>
      <SettingRow name={setting.slack.key} />
      <SwitchRow name="Show it through the hair" help="Draws the strand on top, also where hair hides it" on={trace} set={value => lab.setView({trace: value})} />
      {pull && <Button size="sm" className="mt-1 w-full" variant={tool === 'crossing' ? 'default' : 'secondary'} aria-pressed={tool === 'crossing'} onClick={() => lab.setTool(tool === 'crossing' ? 'look' : 'crossing')} hint="Then drag anywhere to move its middle">{tool === 'crossing' ? 'Pulling the strand' : 'Pull the strand'}</Button>}
      {tool === 'crossing' && <Note className="mt-1.5">Drag anywhere to move the middle of the strand. Its ends stay in the locs. It keeps its length, so it stops when it is taut. It doesn’t pull the locs along.</Note>}
    </>}
    {!rooted && <Note className="mt-1.5">This older case has no single hairs.</Note>}
  </>
}
