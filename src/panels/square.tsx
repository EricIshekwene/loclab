// The cards of the Scalp view: single hairs on a square of skin. It is a window
// on the same head as in the other views, so only what changes these hairs is
// here. How locs are made, retwisted and washed has no effect on them.
import {useEffect, useState} from 'react'
import {regions, squareUses} from '#lab/scalp/square-settings.js'
import {Care} from '@/components/app/care'
import {Card, closePanel, Folds, More} from '@/components/app/panel'
import {SettingRow} from '@/components/app/setting-row'
import {Note, Stat, Title, whole} from '@/components/app/stats'
import {SwitchRow} from '@/components/app/switch-row'
import {Button} from '@/components/ui/button'
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group'
import {lab, useCase, useLab, useSettings} from '@/state/lab'
import {about} from '@/state/time'
import type {Plot} from '@/sim/protocol'
import {HeadNumber} from './head-number'
import {RateFromStudy} from './rates'
import {ScalpFolds} from './scalp'

export const useSquare = () => useLab(s => s.workspace === 'scalp')

const uses = squareUses as string[], hair = (...keys: string[]) => keys.map(key => 'hair.' + key), spots = regions as {id: string; label: string; at: number[]}[]
// Where each of them is. A new one that nobody has placed goes to the hair.
const layout = {
  hair: {'': ['square.hairMm', ...hair('turnMm', 'coilRise', 'density')], 'Thickness and color': hair('newHairMm', 'thinning', 'whiteShare')},
  head: {'': ['square.side'], 'Exact place': ['square.u', 'square.v']},
  growth: {
    'How long hairs grow and rest': hair('growMonths', 'growSpread', 'shortShare', 'restMonths', 'restSpread', 'fallDays', 'gapChance', 'gapMonths', 'gapSpread', 'holeLoss'),
    'What changes their speed': hair('speedSpread', 'speedThickness', 'season', 'startDayOfYear', 'oldSlowing'),
  },
} satisfies Record<string, Record<string, string[]>>
const person = ['hair.age'], shape = ['width', 'depth'], placed = new Set([...Object.values(layout).flatMap(card => Object.values(card).flat()), ...person, ...shape, 'hair.growthSpeed'])
layout.hair['Thickness and color'].push(...uses.filter(key => !placed.has(key)))
const rows = (keys: string[]) => keys.map(key => <SettingRow key={key} name={key} />)

// The card in which a setting can be found, or nothing when it has no effect here.
export function squareCard(key: string) {
  if (person.includes(key) || shape.includes(key)) return 'head' as const
  if (key === 'hair.growthSpeed') return 'growth' as const
  return (Object.keys(layout) as (keyof typeof layout)[]).find(card => Object.values(layout[card]).flat().includes(key)) ?? null
}

// Where the square lies, in words.
export const placeOf = (plot: Plot) => plot.place ? 'the ' + spots.find(s => s.id === plot.place)!.label.toLowerCase() : 'the scalp'
export const sizeOf = (plot: Plot) => `${plot.sideMm} × ${plot.sideMm} mm of ${placeOf(plot)}`

export function SquareHair({className}: {className?: string}) {
  const together = useLab(s => s.together), {'': top, ...folds} = layout.hair
  return (
    <Card title="Hair" onClose={closePanel} className={className}>
      {rows(top)}
      <Folds holds={folds}>
        {Object.entries(folds).map(([title, keys]) => <More key={title} title={title}>{rows(keys)}</More>)}
        <More title="What is left out here" about="What this view does not show or calculate"><LeftOut /></More>
      </Folds>
      <div className="mt-3 grid gap-2 border-t border-line pt-3">
        <SwitchRow name="Apply changes together" help="Collect several changes and make the hair once" on={together} set={on => lab.collect(on)} />
        <Button variant="outline" size="sm" className="bg-card" onClick={() => void lab.startOver()} hint="Back to the very first head. You can undo it.">Reset everything</Button>
      </div>
    </Card>
  )
}
// What the picture and the pull do not hold, in the words of the simulator.
function LeftOut() {
  const [all, setAll] = useState<{id: string; what: string; effect: string}[]>([])
  useEffect(() => { let live = true; void lab.call('leftOut').then(list => { if (live && list) setAll(list) }); return () => { live = false } }, [])
  return (
    <ul className="grid gap-2.5 text-xs leading-relaxed text-muted-foreground">
      {all.map(({id, what, effect}) => <li key={id}><span className="text-foreground">{what}</span> {effect}</li>)}
    </ul>
  )
}

export function SquareHead({className}: {className?: string}) {
  const plot = useCase(c => c.plot)
  return (
    <Card title="Head" onClose={closePanel} className={className}>
      <Title>Place on the head</Title>
      <ToggleGroup value={plot?.place ? [plot.place] : []} onValueChange={([place]) => { if (place) void lab.moveSquare(place) }} className="mb-2 flex w-full flex-wrap gap-1.5" aria-label="Place on the head">
        {spots.map(({id, label}) => (
          <ToggleGroupItem key={id} value={id} hint={/^(left|right)/i.test(label) ? `From the ${label.toLowerCase()}, as you see the face` : `Takes the square from the ${label.toLowerCase()}`} className="h-9 flex-1 basis-[calc(25%-.375rem)] rounded-full bg-muted px-2 text-xs whitespace-nowrap text-muted-foreground hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:ring-1 aria-pressed:ring-primary/50 pointer-coarse:h-10">{label}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      {rows(layout.head[''])}
      <Folds holds={{'Exact place': layout.head['Exact place']}}><More title="Exact place">{rows(layout.head['Exact place'])}</More></Folds>
      <Title>Person and shape</Title>
      {rows([...person, ...shape])}
      <ScalpFolds />
      <div className="mt-3 border-t border-line pt-3"><HeadNumber /></div>
      <Note className="mt-2">The skin around the square is worked out too, it is only not drawn.</Note>
    </Card>
  )
}

export function SquareGrowth({className}: {className?: string}) {
  const plot = useCase(c => c.plot), day = Number(useSettings().ageDays ?? 0), folds = layout.growth
  return (
    <Card title="Growth" onClose={closePanel} className={className}>
      <div className="grid grid-cols-3 gap-1.5">
        <Stat label="Hairs" value={plot ? whole(plot.hairs) : '–'} note={plot && `in ${whole(plot.holes)} holes`} hint="Hairs that stand on the square today. Some holes are empty for a while." />
        <Stat label="Length" value={plot ? plot.meanMm.toFixed(0) : '–'} unit="mm" note={plot && `longest ${plot.longestMm.toFixed(0)}`} hint="Mean length of a hair, pulled straight" />
        <Stat label="Height" value={plot ? plot.heightMm.toFixed(0) : '–'} unit="mm" note="over the skin" hint="How high the hair stands above the skin" />
      </div>
      <Note className="mt-1.5">{plot && sizeOf(plot)[0].toUpperCase() + sizeOf(plot).slice(1)} on day {day.toLocaleString('en')}{day > 0 && `, ${about(day)} after the start`}.</Note>
      <Care />
      <Title>Speed</Title>
      <SettingRow name="hair.growthSpeed" />
      <RateFromStudy setting="hair.growthSpeed" unit={1000} />
      <Folds holds={folds}>{Object.entries(folds).map(([title, keys]) => <More key={title} title={title}>{rows(keys)}</More>)}</Folds>
      <Note className="mt-3 border-t border-line pt-3">A hole stays empty after its hair was pulled out, until its next one comes: usually after about three months. Retwists, washing and sleep change locs. They don’t change these hairs.</Note>
    </Card>
  )
}
