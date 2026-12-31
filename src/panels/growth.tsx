// How the hair grows, what holds it and what is done to it.
import {useEffect, useState} from 'react'
import {ChevronDown, Plus} from 'lucide-react'
import {cohortRates} from '#lab/follicles.js'
import {switches} from '#lab/settings.js'
import {Card, closePanel, Folds, More} from '@/components/app/panel'
import {EventFields} from '@/components/app/event-editor'
import {LoosePlot} from '@/components/app/loose-plot'
import {SettingRow} from '@/components/app/setting-row'
import {mm, Note, Readings, signed, Stat, Title, um, whole} from '@/components/app/stats'
import {SwitchRow} from '@/components/app/switch-row'
import {Button} from '@/components/ui/button'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {available, eventsOf, kindOf, moved, type CareEvent} from '@/state/events'
import {saveJson} from '@/state/files'
import {lab, useCase, useLab, useSetting, useSettings} from '@/state/lab'
import {about} from '@/state/time'
import {countsOf, grownFolds, GrownMore, GrownRows, sinceRetwist, useGrown} from './grown'

interface Summary {
  locs: number
  hairTotals: {hairs: number; growing: number; paused: number; densityPerCm2: number | null; meanProductionMm: number | null; meanProducingRate: number | null; shedMm?: number; renewals?: number}
  comparison: {studies: {group: string; n: number | null; rate: number; producingDifferenceMmDay: number | null; producingLinearDifferenceMm: number | null}[]}
  locking: {enabled: boolean; allowSharedRoots: boolean; linkedPairs: number; transmittingPairs: number} | null
  row: Record<string, any> | null
  trend: [number, number][]
  holding: {pair: [string, string]; weight: number; stations: number}[]
}
// The longer answers are worked out only while someone looks at them.
function useSummary() {
  const settings = useSettings(), selected = useCase(c => c.selected), pair = useCase(c => c.pair.join()), settling = useCase(c => c.settling), workspace = useLab(s => s.workspace)
  const [summary, setSummary] = useState<Summary | null>(null)
  useEffect(() => {
    let live = true
    void lab.call('growthSummary').then(found => { if (live && found) setSummary(found) })
    return () => { live = false }
  }, [settings, selected, pair, settling, workspace])
  return summary
}
const rates = [{group: 'Adults, 2001 study', rate: .256}, ...cohortRates.map(r => ({group: r.group, rate: r.rate}))]

// `unit` = what one millimetre is in the unit of the setting.
function RateFromStudy({setting = 'rate', unit = 1}: {setting?: string; unit?: number}) {
  const rate = Number(useSetting(setting) ?? 0) / unit, known = rates.find(r => Math.abs(r.rate - rate) < 1e-9)
  const items = rates.map(r => ({value: String(r.rate), label: r.group}))
  return (
    <div className="-mt-0.5 mb-1 flex items-center gap-2">
      <span className="flex-1 text-xs text-muted-foreground">Rate from a study</span>
      <Select items={items} value={known ? String(known.rate) : null} onValueChange={value => { if (value) void lab.apply({[setting]: Math.round(Number(value) * unit * 1e6) / 1e6}) }}>
        <SelectTrigger size="sm" className="h-7 max-w-44 text-xs" aria-label="Rate from a study"><SelectValue placeholder="My own" /></SelectTrigger>
        <SelectContent align="end">{rates.map(r => <SelectItem key={r.group} value={String(r.rate)}>{r.group}<span className="tabular ml-auto pl-3 text-muted-foreground">{r.rate.toFixed(3)}</span></SelectItem>)}</SelectContent>
      </Select>
    </div>
  )
}

function CareRow({event}: {event: CareEvent}) {
  const kind = kindOf(event.kind)!, Icon = kind.icon, [open, setOpen] = useState(false)
  return (
    <li className="rounded-2xl bg-muted">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <Icon className="size-4 text-primary" aria-hidden />
        <span className="flex-1 text-sm font-medium">{kind.name}</span>
        <span className="tabular text-xs text-muted-foreground">Day {event.day.toLocaleString('en')}</span>
        <ChevronDown className={'size-4 text-muted-foreground transition-transform ' + (open ? 'rotate-180' : '')} aria-hidden />
      </button>
      {open && <div className="px-3 pb-3"><EventFields event={event} title={false} /></div>}
    </li>
  )
}

export function Care() {
  const settings = useSettings(), events = eventsOf(settings), free = available(settings), day = Number(settings.ageDays ?? 0)
  const add = (kind: string) => void lab.apply(moved({id: kind, kind, day: 0}, day || 30))
  return <>
    <Title action={free.length > 0 && (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="secondary" size="xs"><Plus />Add</Button>} />
        <DropdownMenuContent align="end" className="w-64">
          {free.map(({kind, name, icon: Icon, help}) => (
            <DropdownMenuItem key={kind} onClick={() => add(kind)} className="items-start gap-2.5 py-2">
              <Icon className="mt-0.5 text-primary" /><span className="grid gap-0.5"><span className="font-medium">{name}</span><span className="text-xs text-muted-foreground">{help}</span></span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    )}>Care on a certain day</Title>
    {events.length ? <ul className="grid gap-1.5">{events.map(event => <CareRow key={event.id} event={event} />)}</ul>
      : <Note>Nothing is done to the hair. Add a retwist or a separation and it appears on the time track.</Note>}
  </>
}

export const GrowthPanel = ({className}: {className?: string}) => useGrown() ? <GrownGrowth className={className} /> : <ShapedGrowth className={className} />

// A loc that is made of nothing but its own hairs.
function GrownGrowth({className}: {className?: string}) {
  const selected = useCase(c => c.selected) ?? '', loc = useCase(c => c.grown.find(g => g.id === c.selected) ?? c.grown[0]), day = loc?.day ?? 0
  return (
    <Card title="Growth" onClose={closePanel} className={className}>
      <div className="grid grid-cols-3 gap-1.5">
        <Stat label="New growth" value={loc ? loc.since.toFixed(1) : '–'} unit="mm" note={loc && sinceRetwist(loc)} />
        <Stat label="Length" value={loc ? loc.length.toFixed(0) : '–'} unit="mm" note={loc && `${loc.width.toFixed(1)} mm wide`} />
        <Stat label="Locked" value={loc ? Math.round(100 * loc.locked) : '–'} unit="%" note={loc && `${Math.round(100 * loc.half)}% half locked`} />
      </div>
      <Note className="mt-1.5">Loc {loc?.id} on day {day.toLocaleString('en')}.{!selected && ' Click another loc to see its growth.'}</Note>

      <Title>Speed and care</Title>
      <SettingRow name="hair.growthSpeed" />
      <RateFromStudy setting="hair.growthSpeed" unit={1000} />
      <GrownRows on="growth" but="hair.growthSpeed" />

      <Folds holds={grownFolds('growth')}>
        <GrownMore on="growth" />
        <More title="What has grown">{loc && <Readings label={'Growth of loc ' + loc.id} rows={countsOf(loc)} />}</More>
      </Folds>
      <Note className="mt-3 border-t border-line pt-3">{day > 0 ? `${about(day)[0].toUpperCase() + about(day).slice(1)} after the start. ` : ''}How fast hairs lock is an estimate of the model. It has not been measured on real locs.</Note>
    </Card>
  )
}

// A loc with a given shape and hairs on its surface.
function ShapedGrowth({className}: {className?: string}) {
  const settings = useSettings(), summary = useSummary(), selected = useCase(c => c.selected) ?? ''
  const row = useCase(c => c.growth.find(g => g.id === c.selected) ?? c.growth[0]), day = Number(settings.ageDays ?? 0)
  const history = (row?.history ?? {}) as Record<string, number>, on = (key: string) => !!settings[key]
  const locked = (history.natural ?? 0) + (history.bound ?? 0), {holding = [], locking, trend = []} = summary ?? {}
  const events = eventsOf(settings).map(e => ({day: e.day, name: kindOf(e.kind)?.name ?? e.kind}))
  return (
    <Card title="Growth" onClose={closePanel} className={className}>
      <div className="grid grid-cols-3 gap-1.5">
        <Stat label="Loose at root" value={row ? row.loose.toFixed(1) : '–'} unit="mm" note={row && day > 0 ? `${row.startLoose.toFixed(1)} at start` : 'at the start'} />
        <Stat label="New growth" value={(history.produced ?? 0).toFixed(1)} unit="mm" note={row ? `${row.rate.toFixed(3)} mm/day` : ''} />
        <Stat label="Locked in" value={locked.toFixed(1)} unit="mm" note={history.bound ? `${history.bound.toFixed(1)} by retwist` : 'by itself'} />
      </div>
      <Note className="mt-1.5">Loc {row?.id} on day {day.toLocaleString('en')}.{!selected && ' Click another loc to see its growth.'}</Note>

      <Care />

      <Title>Speed and number of hairs</Title>
      <SettingRow name="rate" />
      <RateFromStudy />
      <SettingRow name="idlePct" disabled={!on('arealRoots')} />
      <SettingRow name="fibreDensity" disabled={!on('arealRoots')} />

      <Folds holds={{
        'Locking and loosening': ['cohesion', 'wearDays', 'mixMm', 'naturalLocking', 'joinRoots', 'cycling', 'fieldGrowth', 'coherentRoots'],
        'Differences between hairs and locs': ['hairSpreadPct', 'rateSpread', 'projection'],
      }}>
        <More title="Locking and loosening">
          {(switches as {key: string; label: string; help: string; needs?: string[]}[]).filter(s => s.key !== 'organicShaft').map(({key, label, help, needs = []}) => (
            <SwitchRow key={key} setting={key} name={label} help={help} on={on(key)} disabled={!needs.every(on)} set={value => void lab.apply({[key]: value})} />
          ))}
          <SettingRow name="cohesion" disabled={!on('naturalLocking')} />
          <SettingRow name="wearDays" disabled={!on('coherentRoots')} />
          <SettingRow name="mixMm" disabled={!on('coherentRoots')} />
          {locking?.enabled && <Note className="mt-1">
            {locking.allowSharedRoots ? `${whole(locking.transmittingPairs)} of ${whole(locking.linkedPairs)} neighbouring pairs hold each other at the root. These are estimates of the model, not proven knots.` : 'Neighbours cannot marry in this case.'}
          </Note>}
          {holding.length > 0 && <Holding holding={holding} />}
        </More>
        <More title="Differences between hairs and locs">
          <SettingRow name="hairSpreadPct" disabled={!on('arealRoots')} />
          <SettingRow name="rateSpread" />
          <SettingRow name="projection" />
          <Button variant="secondary" size="sm" className="mt-1 w-full" disabled={!on('arealRoots')} onClick={() => void nextGrowth(settings)}>Let the same head grow differently</Button>
        </More>
        <More title="What has grown">
          {row && day > 0 && trend.length > 1 && <LoosePlot points={trend} events={events} />}
          {row && <Readings label={'Growth of loc ' + row.id} rows={[
            ['Length of the loc', mm(row.length), `${row.startLength.toFixed(1)} at start`],
            ['Loose at the root', mm(row.loose), `${row.startLoose.toFixed(1)} at start`],
            ['New hair, along the hair', mm(history.produced ?? 0)],
            ['New hair, along the loc', mm(history.added ?? 0)],
            ['Locked by itself', mm(history.natural ?? 0)],
            ['Gathered by a retwist', mm(history.bound ?? 0)],
            ...(on('cycling') && row.hairs ? [['Hair shed, for each root', mm(Number(row.shedMm ?? 0) / Number(row.hairs))] as [string, string], ['Hairs that started again', whole(Number(row.renewals ?? 0))] as [string, string]] : []),
            ['Root hairs in this loc', whole(Number(row.hairs ?? 0)), `${whole(Number(row.growing ?? 0))} growing`],
            ...(summary ? [[summary.locs === 2 ? 'Root hairs in both locs' : 'Root hairs on the head', whole(summary.hairTotals.hairs), summary.hairTotals.densityPerCm2 ? `${whole(summary.hairTotals.densityPerCm2)} per cm²` : undefined] as [string, string, string | undefined]] : []),
          ]} />}
          <CarriedOn />
          <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={() => void lab.run('Counting every hair', async () => {
            const report = await lab.call('growthReport', true)
            if (report) saveJson(`LocLab-growth-${settings.seed}-day-${day}`, report)
          })}>Save the growth of every hair</Button>
        </More>
        <More title="Compare with studies">
          {summary && <table className="tabular w-full text-right text-xs">
            <thead className="text-muted-foreground"><tr className="border-b border-line"><th scope="col" className="py-1.5 text-left font-normal">Group</th><th scope="col" className="font-normal">Study<br />mm/day</th><th scope="col" className="font-normal">This head<br />mm/day</th>{day > 0 && <th scope="col" className="font-normal">By day {day.toLocaleString('en')}<br />mm</th>}</tr></thead>
            <tbody>{summary.comparison.studies.map(s => (
              <tr key={s.group} className="border-b border-line last:border-0"><th scope="row" className="py-1.5 text-left font-medium">{s.group}</th><td>{s.rate.toFixed(3)}</td><td>{signed(s.producingDifferenceMmDay, 3)}</td>{day > 0 && <td>{signed(s.producingLinearDifferenceMm, 1)}</td>}</tr>
            ))}</tbody>
          </table>}
          <Note className="mt-2">Compares the hairs that are growing on this head with the average of each study. The studies measured scalp hair. They do not show how much of a loc is kept.</Note>
          <Note className="mt-2">Sources: Loussouarn 2001, 38 adults, 0.256 ± 0.044 mm/day, <Doi id="10.1046/j.1365-2133.2001.04350.x" />. Loussouarn and others 2016, South Africa 114, West Africans in Paris 152, Chicago 64 people, <Doi id="10.1684/ejd.2015.2726" />. In all three groups 12% of the hairs were resting. Brazilian curl types VI to VIII: 194 ± 66 hairs per cm², number of people not given.</Note>
        </More>
      </Folds>
      <Note className="mt-3 border-t border-line pt-3">{day > 0 ? `${about(day)[0].toUpperCase() + about(day).slice(1)} after the start. ` : ''}Locking, loosening and shared roots are estimates of the model. Long times have not been checked against real hair.</Note>
    </Card>
  )
}
// Two locs that grow on from day to day keep the place of every hair.
function CarriedOn() {
  const c = useCase(s => s.carried)
  if (!c) return null
  const {pairs = 0, peakMm} = c.remaining ?? {}
  return (
    <Note className="mt-2">
      From day {whole(c.from)} to day {whole(c.day)}, {whole(c.carried)} hairs of {c.owners.join(' and ')} grew on from where they lay.
      {c.previouslyEmpty > 0 && ` ${whole(c.previouslyEmpty)} came out of pores that were empty.`}{c.renewed > 0 && ` ${whole(c.renewed)} fell out and started again.`}
      {` ${whole(pairs)} ${pairs === 1 ? 'pair of hairs touches' : 'pairs of hairs touch'}${c.stop && Number.isFinite(peakMm) ? `, at most ${um(peakMm)} deep after ${c.sweeps} rounds` : ''}.`} The model does not count the part between them as clear.
    </Note>
  )
}
const Doi = ({id}: {id: string}) => <a href={'https://doi.org/' + id} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-primary">{id}</a>

// Another draw of which hairs rest and how fast each one grows. Every fifth
// draw is kept back for the final comparison.
export async function nextGrowth(settings: Record<string, unknown>) {
  const now = Number(settings.productionKey ?? 0), next = now + 1
  await lab.apply({productionKey: next % 5 === 0 ? next + 1 : next})
  lab.offerUndo('The same head, with other hairs resting and other speeds. Day 0 stays the same.')
}

function Holding({holding}: {holding: Summary['holding']}) {
  const [chosen, setChosen] = useState(''), value = holding.some(h => h.pair.join() === chosen) ? chosen : holding[0].pair.join(), pair = useLab(s => s.workspace === 'pair')
  const items = holding.map(h => ({value: h.pair.join(), label: h.pair.join(' and ')}))
  return (
    <div className="mt-2 flex items-center gap-2">
      <Select items={items} value={value} onValueChange={v => setChosen(String(v))}>
        <SelectTrigger size="sm" className="min-w-0 flex-1 text-xs" aria-label="Pairs that hold each other"><SelectValue /></SelectTrigger>
        <SelectContent>{holding.slice(0, 200).map(h => <SelectItem key={h.pair.join()} value={h.pair.join()}>{h.pair.join(' and ')}<span className="tabular ml-auto pl-3 text-muted-foreground">{h.weight.toFixed(2)}</span></SelectItem>)}</SelectContent>
      </Select>
      <Button size="sm" variant="secondary" onClick={() => void lab.lookAtPair(value.split(',') as [string, string], !pair)}>Look at it</Button>
    </div>
  )
}
