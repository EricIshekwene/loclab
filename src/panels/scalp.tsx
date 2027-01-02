// The settings of the living scalp: skin, roots, single hairs, and what a hand
// can do. Their names, texts and groups come from the simulator, so a new
// setting there appears here by itself. A group that no fold knows gets a fold
// of its own.
import {Fragment, type ReactNode} from 'react'
import {switchKey} from '#lab/hair/settings.js'
import {scalpGroups} from '#lab/settings.js'
import {Folds, More} from '@/components/app/panel'
import {SettingRow} from '@/components/app/setting-row'
import {Note, Title} from '@/components/app/stats'
import {lab, useCase, useLab, useSetting, useSettings} from '@/state/lab'
import {useCalm} from '@/state/press'

interface Group { id: string; label: string; help: string; keys: string[] }
interface Fold { title: string; groups: Group[]; seen?: () => ReactNode }
const groups = scalpGroups as Group[], some = (...ids: string[]) => ids.flatMap(id => groups.filter(g => g.id === id))
const head: Fold[] = [
  {title: 'Skin and soft tissue', groups: some('layers', 'skin-stretch', 'lift-and-press', 'slide-over-the-skull', 'settling-over-time')},
  {title: 'Hair roots', groups: some('how-hairs-leave-the-skin', 'shape-of-the-root', 'resting-hairs', 'root-hold')},
  {title: 'Single hairs', groups: some('hair-size-and-curl', 'hair-strength'), seen: () => <SeenOfHairs />},
  {title: 'Look of the skin', groups: some('skin-look')},
]
export const locScalp: Fold = {title: 'Material of the locs', groups: some('the-loc-itself')}
export const handScalp: Fold = {title: 'Fingers and blades', groups: some('hand-and-tools')}
const placed = new Set([...head, locScalp, handScalp].flatMap(f => f.groups.map(g => g.id)))
for (const group of groups) if (!placed.has(group.id)) head.push({title: group.label, groups: [group]})

export const keysOf = (fold: Fold) => fold.groups.flatMap(g => g.keys)
const byHand = new Set([locScalp, handScalp].flatMap(keysOf))
// The card in which a setting of the scalp can be found.
export const cardOf = (key: string) => byHand.has(key) ? 'tools' as const : 'head' as const

// Older cases have a head that does not give way. They have none of these settings.
export const useLiving = () => !!useCase(c => Object.keys(c.settings).some(key => key.startsWith('scalp.')))

// Where every hair has its own clock, how many rest follows from that clock, and the scalp has no share of its own to set.
// Real hairs also know by themselves which of them are ready to fall.
export function byClock(key: string, settings: Readonly<Record<string, unknown>>, square: boolean) {
  const real = !square && !!settings[switchKey]
  return key === 'scalp.restingShare' && (square || real || !!(settings.cycling && settings.arealRoots)) || key === 'scalp.readyShare' && real
}
export function ScalpGroups({fold}: {fold: Fold}) {
  const settings = useSettings(), square = useLab(s => s.workspace === 'scalp'), from = square || settings[switchKey] ? 'hair.restMonths' : 'idlePct'
  return <>{fold.seen?.()}{fold.groups.map(({id, label, help, keys}, i) => {
    const mine = keys.filter(key => !byClock(key, settings, square))
    return (
      <div key={id} className={i ? 'mt-3' : ''}>
        {fold.groups.length > 1 && <Title>{label}</Title>}
        {mine.length < keys.length ? <Note className="-mt-1 mb-1.5">How many hairs rest is set in the Growth card. <button type="button" data-hint="beside" className="rounded-sm text-primary underline underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={() => lab.showSetting(from, 'growth')}>Show it</button></Note>
          : help && <Note className="-mt-1 mb-1.5">{help}</Note>}
        {mine.map(key => <Fragment key={key}><SettingRow name={key} />{key === 'scalp.wetness' && <WetLook />}</Fragment>)}
      </div>
    )
  })}</>
}
// Whoever makes the hair wet looks for it in the picture.
function WetLook() {
  const words = useCalm(Number(useSetting('scalp.wetness') ?? 0) > 0 ? 'Wet hair looks dry in the picture. Only its weight and its softness count.' : '')
  return words && <Note className="mb-1.5">{words}</Note>
}
// What of these values one can see.
function SeenOfHairs() {
  const square = useLab(s => s.workspace === 'scalp'), real = !!useSetting(switchKey), curl = 'The curl that you see has its own settings.'
  return <Note className="mb-2">{square ? `All of these count when a hair is pulled. In the picture only the width shows. ${curl}`
    : `These count when a hair or a loc is pulled. Stiffer or heavier hairs also make the locs hang in another way.${real ? ` The width of a hair shows from close by. ${curl}` : ''}`}</Note>
}

export function ScalpFolds() {
  if (!useLiving()) return <Note className="mt-3">This case is from before the living scalp. Its head is hard and does not give way.</Note>
  return (
    <Folds holds={Object.fromEntries(head.map(fold => [fold.title, keysOf(fold)]))}>
      {head.map(fold => <More key={fold.title} title={fold.title}><ScalpGroups fold={fold} /></More>)}
    </Folds>
  )
}
