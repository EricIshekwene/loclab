// How the hair grows, what holds it and what is done to it.
import {useEffect, useState} from 'react'
import {switches} from '#lab/settings.js'
import {Card, closePanel, Folds, More} from '@/components/app/panel'
import {Care} from '@/components/app/care'
import {Hint} from '@/components/app/hint'
import {LoosePlot} from '@/components/app/loose-plot'
import {SettingRow} from '@/components/app/setting-row'
import {Doi, mm, Note, Readings, signed, Stat, Title, um, whole} from '@/components/app/stats'
import {SwitchRow} from '@/components/app/switch-row'
import {Button} from '@/components/ui/button'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {eventsOf, kindsOf} from '@/state/events'
import {saveJson} from '@/state/files'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {about} from '@/state/time'
import {countsOf, grownFolds, GrownMore, GrownRows, lengthOf, noLoc, share, sinceRetwist, ToRealHairs, useGrown, wide} from './grown'
import {RateFromStudy} from './rates'
import {SquareGrowth, useSquare} from './square'

interface Summary {
  locs: number
  hairTotals: {hairs: number; growing: number; paused: number; densityPerCm2: number | null; meanProductionMm: number | null; meanProducingRate: number | null; shedMm?: number; renewals?: number}
  comparison: {studies: {group: string; n: number | null; rate: number; producingDifferenceMmDay: number | null; producingLinearDifferenceMm: number | null}[]}
  locking: {enabled: boolean; allowSharedRoots: boolean; linkedPairs: number; transmittingPairs: number} | null
  row: Record<string, any> | null
  trend: [number, number][]
  holding: {pair: [string, string]; weight: number; stations: number}[]
}
export const noHairs = 'This older case has no single hairs'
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
export function GrowthPanel({className}: {className?: string}) {
  const square = useSquare(), grown = useGrown(), Kind = square ? SquareGrowth : grown ? GrownGrowth : ShapedGrowth
  return <Kind className={className} />
}

// A loc that is made of nothing but its own hairs.
function GrownGrowth({className}: {className?: string}) {
  const selected = useCase(c => c.selected) ?? '', loc = useCase(c => c.grown.find(g => g.id === c.selected) ?? c.grown[0]), day = loc?.day ?? 0
  return (
    <Card title="Growth" onClose={closePanel} className={className}>
      <div className="grid grid-cols-3 gap-1.5">
        <Stat label="New growth" value={loc ? loc.since.toFixed(1) : '–'} unit="mm" note={loc && sinceRetwist(loc)} hint="Hair grown since the last retwist, pulled straight" />
        <Stat label="Length" value={loc ? lengthOf(loc) : '–'} unit="mm" note={loc && wide(loc)} hint="From the skin to its end, hanging" />
        <Stat label="Locked" value={loc && !noLoc(loc) ? Math.round(100 * loc.locked) : '–'} unit="%" note={loc && !noLoc(loc) && `${share(loc.half)} half locked`} hint="Part of the loc whose hairs hold each other. Locked: every 4 mm or closer. Half locked: every 4 to 10 mm." />
      </div>
      <Note className="mt-1.5">{loc ? `Loc ${loc.id} on day ${day.toLocaleString('en')}. New growth counts as if it were pulled straight.` : 'Its hairs are being counted.'}{!selected && ' Choose another loc to see its growth.'}</Note>

      <Care />

      <Title>Speed and habits</Title>
      <SettingRow name="hair.growthSpeed" />
      <RateFromStudy setting="hair.growthSpeed" unit={1000} />
      <GrownRows on="growth" but="hair.growthSpeed" />

      <Folds holds={grownFolds('growth')}>
        <GrownMore on="growth" />
        <More title="What has grown" about="All numbers of this loc, hair by hair">{loc && <Readings label={'Growth of loc ' + loc.id} rows={countsOf(loc)} />}</More>
      </Folds>
      <Note className="mt-3 border-t border-line pt-3">{day > 0 ? `${about(day)[0].toUpperCase() + about(day).slice(1)} after the start. ` : ''}How fast hairs lock is an estimate of the model. It has not been measured on real locs.</Note>
    </Card>
  )
}

// So long after a retwist the parts between these locs still look bare, which they would not on a person [days].
const bareAfter = 90

// A loc with a given shape and hairs on its surface.
function ShapedGrowth({className}: {className?: string}) {
  const settings = useSettings(), summary = useSummary(), selected = useCase(c => c.selected) ?? '', planning = useLab(s => !!s.plan)
  const row = useCase(c => c.growth.find(g => g.id === c.selected) ?? c.growth[0]), day = Number(settings.ageDays ?? 0)
  const history = (row?.history ?? {}) as Record<string, number>, on = (key: string) => !!settings[key]
  const locked = (history.natural ?? 0) + (history.bound ?? 0), {holding = [], locking, trend = []} = summary ?? {}
  const events = eventsOf(settings).map(e => ({day: e.day, name: kindsOf(settings).find(k => k.kind === e.kind)!.name})), tended = Math.max(0, ...eventsOf(settings).filter(e => e.kind === 'retwist' && e.day <= day).map(e => e.day))
  return (
    <Card title="Growth" onClose={closePanel} className={className}>
      <div className="grid grid-cols-3 gap-1.5">
        <Stat label="Loose hair" value={row ? row.loose.toFixed(1) : '–'} unit="mm" note={row && day > 0 ? `${row.startLoose.toFixed(1)} at start` : 'at the start'} hint="Between the skin and the firm loc" />
        <Stat label="New growth" value={(history.produced ?? 0).toFixed(1)} unit="mm" note={row ? `${row.rate.toFixed(3)} mm/day` : ''} hint="Hair that grew since day 0" />
        <Stat label="Locked in" value={locked.toFixed(1)} unit="mm" note={history.bound ? `${history.bound.toFixed(1)} by retwist` : 'by itself'} hint="New growth that has become firm loc" />
      </div>
      <Note className="mt-1.5">Loc {row?.id} on day {day.toLocaleString('en')}.{!selected && ' Choose another loc to see its growth.'}</Note>

      <Care />
      {!planning && day - tended > bareAfter && <ToRealHairs className="mt-3">After {about(day - tended)} without a retwist these older locs show more bare skin than real ones. Locs of real hairs fill the parts.</ToRealHairs>}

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
            {!locking.allowSharedRoots ? 'Neighbours cannot marry in this case.' : !locking.linkedPairs ? 'No neighbouring locs are linked at the root today.'
              : `${whole(locking.transmittingPairs)} of ${whole(locking.linkedPairs)} linked pairs of neighbours hold each other at the root. These are estimates of the model, not proven knots.`}
          </Note>}
          {holding.length > 0 && <Holding holding={holding} />}
        </More>
        <More title="Differences between hairs and locs">
          <SettingRow name="hairSpreadPct" disabled={!on('arealRoots')} />
          <SettingRow name="rateSpread" />
          <SettingRow name="projection" />
          <Button variant="secondary" size="sm" className="mt-1 w-full" disabled={!on('arealRoots')} onClick={() => void nextGrowth(settings)} hint="The same head on day 0, then other growth" why={noHairs}>Let the same head grow differently</Button>
        </More>
        <More title="What has grown" about="This loc now, and at the start">
          {row && day > 0 && trend.length > 1 && <LoosePlot points={trend} events={events} />}
          {!day && <p className="mb-1 text-[13px]">Nothing has grown yet on day 0. Move the time to see new hair.</p>}
          {row && <Readings label={'Growth of loc ' + row.id} rows={[
            ['Length of the loc', mm(row.length), day ? `${row.startLength.toFixed(1)} at start` : undefined],
            ['Loose hair at the root', mm(row.loose), day ? `${row.startLoose.toFixed(1)} at start` : undefined],
            ...(day ? [
              ['New hair, along the hair', mm(history.produced ?? 0)],
              ['New hair, along the loc', mm(history.added ?? 0)],
              ['Locked by itself', mm(history.natural ?? 0)],
              ['Gathered by a retwist', mm(history.bound ?? 0)],
            ] as [string, string][] : []),
            ...(day && on('cycling') && row.hairs ? [['Hair shed, for each root', mm(Number(row.shedMm ?? 0) / Number(row.hairs))] as [string, string], ['Hairs that started again', whole(Number(row.renewals ?? 0))] as [string, string]] : []),
            ['Root hairs in this loc', whole(Number(row.hairs ?? 0)), `${whole(Number(row.growing ?? 0))} growing`],
            ...(summary ? [[summary.locs === 2 ? 'Root hairs in both locs' : 'Root hairs on the head', whole(summary.hairTotals.hairs), summary.hairTotals.densityPerCm2 ? `${whole(summary.hairTotals.densityPerCm2)} per cm²` : undefined] as [string, string, string | undefined]] : []),
          ]} />}
          <CarriedOn />
          <Button variant="secondary" size="sm" className="mt-2 w-full" hint="A file with the growth of every hair" onClick={() => void lab.run('Counting every hair', async () => {
            const report = await lab.call('growthReport', true)
            if (report) saveJson(`LocLab-growth-${settings.seed}-day-${day}`, report)
          })}>Save the growth of every hair</Button>
        </More>
        <More title="Compare with studies" about="This head beside people in published studies">
          {summary && <table className="tabular w-full text-right text-xs">
            <thead className="text-muted-foreground"><tr className="border-b border-line"><th scope="col" className="py-1.5 text-left font-normal">Group</th><th scope="col" className="font-normal">Study<br />mm/day</th><th scope="col" className="font-normal">This head<br />mm/day</th>{day > 0 && <th scope="col" className="font-normal">By day {day.toLocaleString('en')}<br />mm</th>}</tr></thead>
            <tbody>{summary.comparison.studies.map(s => (
              <tr key={s.group} className="border-b border-line last:border-0"><th scope="row" className="py-1.5 text-left font-medium">{s.group}</th><td>{s.rate.toFixed(3)}</td><td>{signed(s.producingDifferenceMmDay, 3)}</td>{day > 0 && <td>{signed(s.producingLinearDifferenceMm, 1)}</td>}</tr>
            ))}</tbody>
          </table>}
          <Note className="mt-2">Compares the growing hairs here with each study’s average. The studies measured scalp hair. They do not show how much of a loc is kept.</Note>
          <Note className="mt-2">Sources: Loussouarn 2001, 38 adults, 0.256 ± 0.044 mm/day, <Doi id="10.1046/j.1365-2133.2001.04350.x" />. Loussouarn and others 2016, South Africa 114, West Africans in Paris 152, Chicago 64 people, <Doi id="10.1684/ejd.2015.2726" />. In all three groups 12% of the hairs were resting. Brazilian curl types VI to VIII: 194 ± 66 hairs per cm², number of people not given.</Note>
        </More>
      </Folds>
      <Note className="mt-3 border-t border-line pt-3">{day > 0 ? `${about(day)[0].toUpperCase() + about(day).slice(1)} after the start. ` : ''}Locking, loosening and shared roots are estimates of the model. Long times have not been checked against real hair.</Note>
    </Card>
  )
}
// The hairs of two neighbours are led from day 0 to this day, past each other.
function CarriedOn() {
  const c = useCase(s => s.carried)
  if (!c) return null
  const {pairs = 0, peakMm} = c.remaining ?? {}
  return (
    <Note className="mt-2">
      Every day is worked out from day 0. So the same day always shows the same hair. Until day {whole(c.day)}, {whole(c.carried)} hairs of {c.owners.join(' and ')} grew on from where they lay then.
      {c.previouslyEmpty > 0 && ` ${whole(c.previouslyEmpty)} came out of pores that were empty.`}{c.renewed > 0 && ` ${whole(c.renewed)} fell out and started again.`}
      {` ${whole(pairs)} ${pairs === 1 ? 'pair of hairs touches' : 'pairs of hairs touch'}${c.stop && Number.isFinite(peakMm) ? `, at most ${um(peakMm)} deep after ${c.sweeps} rounds` : ''}.`} The model does not count the part between them as clear.
    </Note>
  )
}

// Another draw of which hairs rest and how fast each one grows. Every fifth
// draw is kept back for the final comparison.
export async function nextGrowth(settings: Record<string, unknown>) {
  const now = Number(settings.productionKey ?? 0), next = now + 1
  await lab.offer('The same head, with other hairs resting and other speeds. Day 0 stays the same.', lab.apply({productionKey: next % 5 === 0 ? next + 1 : next}))
}

function Holding({holding}: {holding: Summary['holding']}) {
  const [chosen, setChosen] = useState(''), value = holding.some(h => h.pair.join() === chosen) ? chosen : holding[0].pair.join(), pair = useLab(s => s.workspace === 'pair')
  const items = holding.map(h => ({value: h.pair.join(), label: h.pair.join(' and ')}))
  return (
    <div className="mt-2 flex items-center gap-2">
      <Select items={items} value={value} onValueChange={v => setChosen(String(v))}>
        <Hint text="Neighbours whose root hairs hold each other. The number says how firmly, from 0 to 1." side="top"><SelectTrigger size="sm" className="min-w-0 flex-1 text-xs" aria-label="Pairs that hold each other"><SelectValue /></SelectTrigger></Hint>
        <SelectContent>{holding.slice(0, 200).map(h => <SelectItem key={h.pair.join()} value={h.pair.join()}>{h.pair.join(' and ')}<span className="tabular ml-auto pl-3 text-muted-foreground">{h.weight.toFixed(2)}</span></SelectItem>)}</SelectContent>
      </Select>
      <Button size="sm" variant="secondary" onClick={() => void lab.lookAtPair(value.split(',') as [string, string], !pair)} hint="Goes close to the roots of both">Look at it</Button>
    </div>
  )
}
