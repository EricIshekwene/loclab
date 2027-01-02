// The same head of real hairs twice: cared for, and left alone. One of them is
// on screen, the other one is kept, and both say how the chosen loc has grown.
import {useEffect, useState} from 'react'
import {cn} from 'cn'
import {switchKey} from '#lab/hair/settings.js'
import {setting} from '#lab/settings.js'
import {again} from '@/state/reading'
import {SettingRow, type Item} from '@/components/app/setting-row'
import {grams, mm, Note, Title, whole} from '@/components/app/stats'
import {Button} from '@/components/ui/button'
import type {Grown, KeptLoc, Settings, Tie} from '@/sim/protocol'
import {differences, inOrder, isCaredFor, leftAlone, withoutCare, type Head} from '@/state/cared'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {bald, lengthOf, share} from '../grown'

type Loc = Grown & {neighbours: Tie[]}
const retwists = setting['hair.retwistEvery'] as unknown as Item, usual = Number(retwists.value)
const told = (g: Loc): [string, string][] => [
  ['Stage', g.stage],
  ['Length', lengthOf(g) + ' mm'],
  ['Width', bald(g) ? '–' : mm(g.width)],
  ['Locked', share(g.locked)],
  ['New growth, loose', mm(g.root.loose)],
  ['New growth, half locked', mm(g.root.half)],
  ['Fell out and lost', whole(g.lost)],
  ['Hairs shared with neighbours', whole(g.neighbours.reduce((sum, tie) => sum + tie.hairs, 0))],
  ['Pull that parts the closest', g.neighbours.length ? grams(Math.max(...g.neighbours.map(tie => tie.holds))) : '–'],
]
// So many settings in which they differ have a row of their own.
const most = 4

export function CaredFor() {
  const settings = useSettings(), list = useCase(c => c.events) ?? [], selected = useCase(c => c.selected), pair = useCase(c => c.pair) ?? [], steps = useCase(c => c.steps), kept = useCase(c => c.keeps), busy = useLab(s => !!s.task || !!s.making), day = Number(settings.ageDays ?? 0)
  const [found, setFound] = useState<{now: Loc; kept: KeptLoc | null; of: Settings} | null>(null), chosen = pair.join()
  useEffect(() => {
    if (busy) return
    let wanted = true
    Promise.all([lab.ask('growthOf'), lab.ask('keptGrowth')]).then(([now, kept]) => { if (wanted && now) setFound({now: now as Loc, kept: kept as KeptLoc | null, of: settings}) }, () => {})
    return () => { wanted = false }
  }, [settings, list, selected, chosen, steps, kept, busy])
  if (!found) return <Note>Counting the hairs of both.</Note>

  // How older locs grow is counted in other ways, so there is nothing to set beside each other.
  const older = !!found.kept && found.kept.settings[switchKey] !== true
  const here: Head = {settings, events: list}, there: Head | null = found.kept && !older ? {settings: found.kept.settings, events: found.kept.events} : null
  // While another day grows, the numbers are those of before.
  const old = busy || found.of !== settings, differ = there ? differences(here, there) : []
  const grow = (care: boolean) => void lab.offer(care ? 'This is the same head with care. The other one is kept.' : 'This is the same head without care. The other one is kept.',
    lab.act(care ? 'Growing it with care' : 'Growing it without care', 'growBeside', care ? {'hair.retwistEvery': usual, 'hair.separateBy': Number(setting['hair.separateBy' as keyof typeof setting].value)} : leftAlone, care ? list : withoutCare(list)))
  const late = day === 0 && <Note className="mt-2">On day 0 nothing has grown yet. Move the time to see what the care does.</Note>
  if (!there || !differ.length) {
    const cared = isCaredFor(here)
    return <>
      <Title>Care of this head</Title>
      <SettingRow name="hair.retwistEvery" />
      <SettingRow name="hair.separateBy" />
      <Button className="mt-3 w-full" onClick={() => grow(!cared)} hint="Keeps this head and grows it once more">{cared ? 'Grow it without care' : `Retwist it ${again(retwists, usual)}`}</Button>
      <Note className="mt-2">This head is kept, and the same one grows from day 0 {cared ? 'without retwists, separating, trimming and brushing' : 'with that care'}. Everything else stays as it is, so every difference comes from the care.</Note>
      {older && <Note className="mt-2">The head that you kept before has older locs, which can’t be compared here. This one takes its place.</Note>}
      {late}
    </>
  }

  const first = inOrder(here, there), heads = first ? [here, there] : [there, here], locs = first ? [found.now, found.kept!.loc] : [found.kept!.loc, found.now]
  const names = isCaredFor(heads[0]) && !isCaredFor(heads[1]) ? ['With care', 'Without care'] : ['First', 'Second'], onlyCare = differ.every(({0: name}) => [retwists.label, setting['hair.separateBy' as keyof typeof setting].label, 'On certain days'].includes(name))
  // A head with fewer locs can lack this one.
  const values = locs.map(loc => loc && told(loc)), both = values.every(list => list), rows = both ? told(found.now).map(([name], i) => [name, ...values.map(list => list![i][1])]) : []
  const apart = first ? differ : differ.map(([name, a, b]) => [name, b, a])
  return <>
    <Title>Loc {found.now.id} on day {whole(found.now.day)}</Title>
    <div aria-busy={old} className={cn('transition-opacity', old && 'opacity-45')}>
      <table className="tabular w-full text-right text-[13px]">
        <caption className="sr-only">The same loc in both heads</caption>
        <thead><tr>
          <th scope="col"><span className="sr-only">What is compared</span></th>
          {names.map((name, i) => { const on = (i === 0) === first; return (
            <th key={name} scope="col" className="w-26 pb-1.5 pl-1.5 font-normal">
              <Button variant="secondary" size="sm" aria-pressed={on} disabled={busy} className="w-full px-2 aria-pressed:bg-accent aria-pressed:text-accent-foreground" hint={on ? 'This head is on screen' : 'Shows this head instead'}
                onClick={() => { if (!on) void lab.act('Changing over', 'swapBaseline', {day, pair}) }}>{name}</Button>
            </th>
          ) })}
        </tr></thead>
        {[apart.slice(0, most), rows].map((list, part) => (
          <tbody key={part} className={cn(!part && 'text-muted-foreground')}>{list.map(([name, a, b]) => (
            <tr key={name} className="border-b border-line align-baseline"><th scope="row" className="py-1.5 pr-1 text-left font-normal text-muted-foreground">{name}</th><td className={cn(part && 'font-medium')}>{a}</td><td className={cn('pl-1.5', part && 'font-medium')}>{b}</td></tr>
          ))}</tbody>
        ))}
      </table>
    </div>
    {apart.length > most && <Note className="mt-2">They differ in {apart.length - most} more {apart.length === most + 1 ? 'setting' : 'settings'}.</Note>}
    <Note className="mt-2">{!both ? `The other head has no loc ${found.now.id}.` : onlyCare ? 'Both are the same head with the same hairs. Only the care differs.' : 'More than the care differs, so not every difference comes from it.'} Click another loc to compare it.</Note>
    {late}
    <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => void lab.call('holdBaseline')} hint="Forgets the other head">Start again from this head</Button>
  </>
}
