// Locs that are made of nothing but their own hairs. The settings come from the
// growth engine with their names, texts and cards, so a new one there appears
// here by itself: at the top of its card when it is a common one, in the last
// fold of its card otherwise.
import {hairSettings} from '#lab/settings.js'
import {switchKey} from '#lab/hair/settings.js'
import {Folds, More} from '@/components/app/panel'
import {SettingRow, type Item} from '@/components/app/setting-row'
import {SwitchRow} from '@/components/app/switch-row'
import {lab, useCase, useSetting} from '@/state/lab'

type Where = 'hair' | 'head' | 'growth'
interface Fold { title: string; keys: string[] }
const rows = hairSettings as (Item & {panel: string})[], name = (key: string) => 'hair.' + key
// Which of the engine's cards are on which card here.
const cards: Record<string, Where> = {Head: 'head', Hair: 'hair', Growth: 'growth', Life: 'growth', Care: 'growth'}
// The first day belongs to the hair, whatever card the engine puts it on.
const firstDay = ['start', 'startMm', 'startUneven'].map(name)
export const cardOf = (key: string): Where => firstDay.includes(key) ? 'hair' : cards[rows.find(r => r.key === key)?.panel ?? ''] ?? 'growth'

const layout: Record<Where, {top: string[]; folds: Fold[]}> = {
  hair: {
    top: ['start', 'startMm', 'turnMm', 'density'].map(name),
    folds: [
      {title: 'Shape of the coils', keys: ['coilRise', 'curlSpread', 'curlAlong', 'flipChance'].map(name)},
      {title: 'Thickness and color', keys: ['newHairMm', 'thinning', 'whiteShare', 'startUneven'].map(name)},
    ],
  },
  head: {top: ['sex', 'age'].map(name), folds: []},
  growth: {
    top: ['growthSpeed', 'retwistEvery', 'retwistBy', 'washEvery', 'nightCover'].map(name),
    folds: [
      {title: 'How long hairs grow and rest', keys: ['growMonths', 'growSpread', 'shortShare', 'restMonths', 'restSpread', 'fallDays', 'gapChance', 'gapMonths', 'gapSpread', 'holeLoss'].map(name)},
      {title: 'What changes their speed', keys: ['speedSpread', 'speedThickness', 'season', 'startDayOfYear', 'oldSlowing'].map(name)},
      {title: 'Washing, sleep and touch', keys: ['firstWash', 'washRubs', 'washHand', 'nightMoves', 'nightSlip', 'sideShare', 'touches'].map(name)},
    ],
  },
}
const placed = new Set(Object.values(layout).flatMap(({top, folds}) => [...top, ...folds.flatMap(f => f.keys)]))
for (const {key, common} of rows) if (!placed.has(key)) {
  const {top, folds} = layout[cardOf(key)]
  if (common || !folds.length) top.push(key); else folds.at(-1)!.keys.push(key)
}

export const useGrown = () => useSetting(switchKey) === true
// Cases from before this engine keep the hair they were saved with.
export const useGrowable = () => useCase(c => c.settings[switchKey] !== undefined) === true

export const GrownRows = ({on}: {on: Where}) => layout[on].top.map(key => <SettingRow key={key} name={key} />)
export const grownFolds = (on: Where) => Object.fromEntries(layout[on].folds.map(f => [f.title, f.keys]))
export const GrownMore = ({on}: {on: Where}) => layout[on].folds.map(({title, keys}) => (
  <More key={title} title={title}>{keys.map(key => <SettingRow key={key} name={key} />)}</More>
))
export const GrownFolds = ({on}: {on: Where}) => <Folds holds={grownFolds(on)}><GrownMore on={on} /></Folds>

export function GrownSwitch() {
  const on = useGrown(), possible = useGrowable()
  if (!possible) return null
  return (
    <div className="mb-2 border-b border-line pb-2">
      <SwitchRow setting={switchKey} name="Real hairs only" on={on} set={value => void lab.apply({[switchKey]: value})}
        help={on ? 'Every hair grows from its own hole, day by day, and the loc is nothing but these hairs. New: single hairs can’t be pulled yet.'
          : 'Grow each loc hair by hair from day 0. Without it, a loc is a solid body with hairs on its surface.'} />
    </div>
  )
}
