// Locs that are made of nothing but their own hairs. The settings come from the
// growth engine with their names, texts and cards, so a new one there appears
// here by itself: at the top of its card when it is a common one, in the last
// fold of its card otherwise.
import {cn} from 'cn'
import {hairSettings} from '#lab/settings.js'
import {switchKey} from '#lab/hair/settings.js'
import type {ReactNode} from 'react'
import {Folds, More} from '@/components/app/panel'
import {SettingRow, type Item} from '@/components/app/setting-row'
import {mm, Note, whole, type Reading} from '@/components/app/stats'
import {SwitchRow} from '@/components/app/switch-row'
import {Button} from '@/components/ui/button'
import type {Grown} from '@/sim/protocol'
import {lab, useCase, useSetting} from '@/state/lab'

type Where = 'hair' | 'head' | 'growth'
interface Fold { title: string; keys: string[] }
const rows = hairSettings as (Item & {panel: string})[], name = (key: string) => 'hair.' + key
// Which of the engine's cards are on which card here.
const cards: Record<string, Where> = {Head: 'head', Hair: 'hair', Growth: 'growth', Life: 'growth', Care: 'growth', Surroundings: 'growth'}
// The first day and the parts belong to the hair, whatever card the engine puts them on.
const firstDay = ['start', 'startMm', 'startUneven', 'startAreas', 'startAbove', 'startGel', 'partStray', 'area', 'restMm'].map(name)
export const cardOf = (key: string): Where => firstDay.includes(key) ? 'hair' : cards[rows.find(r => r.key === key)?.panel ?? ''] ?? 'growth'

const layout: Record<Where, {top: string[]; folds: Fold[]}> = {
  hair: {
    top: ['start', 'startMm', 'turnMm', 'density'].map(name),
    folds: [
      {title: 'Shape of the coils', keys: ['coilRise', 'curlSpread', 'curlAlong', 'flipChance'].map(name)},
      {title: 'Thickness and color', keys: ['newHairMm', 'thinning', 'whiteFrom'].map(name)},
      {title: 'Before the locs', keys: ['startGel', 'startUneven', 'startAreas', 'startAbove', 'before', 'beforeMm'].map(name)},
      {title: 'Grip and water', keys: ['friction', 'waterUptake'].map(name)},
    ],
  },
  head: {top: ['sex', 'age'].map(name), folds: []},
  growth: {
    top: ['growthSpeed', 'retwistEvery', 'retwistBy', 'separateBy', 'washEvery', 'nightCover'].map(name),
    folds: [
      {title: 'How long hairs grow and rest', keys: ['growMonths', 'growSpread', 'shortShare', 'restMonths', 'restSpread', 'fallDays', 'gapChance', 'gapMonths', 'gapSpread', 'holeLoss'].map(name)},
      {title: 'What changes their speed', keys: ['speedSpread', 'speedThickness', 'season', 'startDayOfYear', 'oldSlowing'].map(name)},
      {title: 'Washing and products', keys: ['firstWash', 'washWith', 'washRubs', 'washHand', 'dryHow', 'oilWeekly', 'hardWater'].map(name)},
      {title: 'Retwists and roots', keys: ['retwistGel', 'retwistPull', 'rootHold'].map(name)},
      {title: 'Sleep, sport and touch', keys: ['nightMoves', 'nightSlip', 'sideShare', 'headrest', 'sportHours', 'coverHours', 'coverWhat', 'touches', 'flakes'].map(name)},
      {title: 'Air, sun and dust', keys: ['humidity', 'sunHours', 'dust', 'gravity'].map(name)},
    ],
  },
}
// The rows for irregular parts and for hair that is kept short stand below the pattern, in hair.tsx.
const placed = new Set([...['partStray', 'area', 'restMm'].map(name), ...Object.values(layout).flatMap(({top, folds}) => [...top, ...folds.flatMap(f => f.keys)])])
for (const {key, common} of rows) if (!placed.has(key)) {
  const {top, folds} = layout[cardOf(key)]
  if (common || !folds.length) top.push(key); else folds.at(-1)!.keys.push(key)
}

// Settings of the older cases that also shape a grown loc: how many there are,
// where they stand and how they lie. The others change nothing there.
const lying = ['variation', 'bend', 'part'], shared = new Set(['count', 'pattern', 'scatter', ...lying]), older = new Set(['hair', 'vary', 'growth'])
export const without = (key: string, group: string) => older.has(group) && !shared.has(key)

export const useGrown = () => useSetting(switchKey) === true
// Cases from before this engine keep the hair they were saved with.
export const useGrowable = () => useCase(c => c.settings[switchKey] !== undefined) === true

// What only locs of real hairs can show, said where somebody misses it on the older ones. They are other locs, so nobody gets them by accident.
export function ToRealHairs({children, className, then}: {children: ReactNode; className?: string; then?(): void}) {
  const grown = useGrown(), possible = useGrowable()
  if (grown || !possible) return null
  return (
    <div className={cn('grid justify-items-start gap-2', className)}>
      <Note>{children}</Note>
      <Button type="button" variant="secondary" size="sm" onClick={() => { void lab.realHairs(true); then?.() }} hint="Undo brings these locs back">Change to real hairs</Button>
    </div>
  )
}

export const GrownRows = ({on, but = ''}: {on: Where; but?: string}) => layout[on].top.filter(key => key !== but).map(key => <SettingRow key={key} name={key} />)
export const grownFolds = (on: Where) => Object.fromEntries(layout[on].folds.map(f => [f.title, f.keys]))
export const GrownMore = ({on}: {on: Where}) => layout[on].folds.map(({title, keys}) => (
  <More key={title} title={title}>{keys.map(key => <SettingRow key={key} name={key} />)}</More>
))
export const GrownFolds = ({on}: {on: Where}) => <Folds holds={grownFolds(on)}><GrownMore on={on} /></Folds>
// How the locs of a grown head lie. Nothing in here changes a hair.
export const lies = {'How the locs lie': lying}
export const HowTheyLie = () => <More title="How the locs lie">{lying.map(key => <SettingRow key={key} name={key} />)}</More>

// After clippers at 0 mm, or on a bald patch, a loc can be without a single hair. Nothing can be measured on it then.
export const bald = (g: Grown) => !(g.width > 0)
// Hair that clippers keep short is no loc either: it has a length, but no width and no stage.
export const noLoc = (g: Grown) => bald(g) || g.short > 0
export const lengthOf = (g: Grown) => bald(g) ? '0' : g.length.toFixed(0)
export const wide = (g: Grown) => bald(g) ? 'no hair is left' : g.short ? 'kept short, no loc' : `${g.width.toFixed(1)} mm wide`
export const share = (value: number) => Number.isFinite(value) ? `${Math.round(100 * value)}%` : '–'
// A share of a loc that is not there is no number.
const partOf = (g: Grown, value: number) => noLoc(g) ? '–' : share(value)
const days = (n: number) => n === 0 ? 'today' : n === 1 ? 'yesterday' : `${whole(n)} days ago`
export const sinceRetwist = ({sinceRetwist: n, day}: Grown) => day === 0 ? 'at the start' : n === null ? 'no retwist yet' : `retwist ${days(n)}`
// Why a loc has the word for its stage: what it still waits for, as the rules in lab/hair/stages.js count it.
const reasonOf = (g: Grown) => bald(g) ? 'no hair is left' : g.short ? `clippers keep ${mm(g.short)}` : reached(g)
const reached = ({stage, reached: {half, locked, firm, closed}}: Grown) => stage === 'Starter' ? 'no bud yet'
  : stage === 'Budding' ? `${share(half)} holds in the wash`
  : stage === 'Teen' ? closed ? `${share(locked)} locked` : 'its end is open'
  : `${share(firm)} firm`
// Everything that a loc can say about itself, counted from its hairs.
export const countsOf = (g: Grown): Reading[] => [
  ['Stage', g.short ? 'No loc' : g.stage, reasonOf(g)],
  ['Length', `${bald(g) ? '0' : g.length.toFixed(1)} mm`, wide(g)],
  ['Weight, dry', `${g.grams.toFixed(2)} g`],
  ['Hairs in the scalp', whole(g.standing), `${whole(g.growing)} growing`],
  ['Holes without a hair', whole(g.empty), `of ${whole(g.holes)}`],
  ['Fell out, still in the loc', whole(g.held)],
  ['Ends that broke off, still in the loc', whole(g.parts)],
  ['Fell out and lost', whole(g.lost)],
  ...(g.added ? [['Worked in by hand', `${whole(g.added)} hairs`, 'added or put back'] as Reading] : []),
  ['Grown since the start', mm(g.grown), 'average hair, pulled straight'],
  ['New since the last retwist', mm(g.since), 'pulled straight'],
  ['New growth, loose', mm(g.root.loose), 'no hold within 10 mm'],
  ['New growth, half locked', mm(g.root.half), 'a hold every 4 to 10 mm'],
  ['New hair that no hand has laid', mm(g.fresh), 'pulled straight'],
  // Without a single hold the whole hair is free.
  ['Free hair between two holds', g.free < 1e5 ? mm(g.free) : '–', g.free < 1e5 || bald(g) ? undefined : 'nothing holds yet'],
  ['Locked', partOf(g, g.locked), 'under 4 mm free'],
  ['Half locked', partOf(g, g.half), '4 to 10 mm'],
  ['Still loose', partOf(g, g.loose), 'over 10 mm'],
  ['Washed', `${whole(g.washes)} times`, g.sinceWash === null ? undefined : `last ${days(g.sinceWash)}`],
  ['Retwisted', `${whole(g.retwists)} times`, g.sinceRetwist === null ? undefined : `last ${days(g.sinceRetwist)}`],
  ['Parted from its neighbours', `${whole(g.parted.slid)} hairs`, `${whole(g.parted.broke)} broke`],
  ...(g.opening ? [['Last time', days(g.day - g.opening.day), g.opening.left ? `${whole(g.opening.left)} ${g.opening.left === 1 ? 'hair crosses' : 'hairs cross'} still` : 'no hair crosses'] as Reading] : []),
  ['Broke in a comb or brush', `${whole(g.wear.combed)} hairs`],
  ['Worn through', `${whole(g.wear.wornOff)} hairs`],
  ...(g.wear.tears ? [['Torn off by a pull', `${whole(g.wear.tears)} times`, mm(g.wear.tornMm)] as Reading] : []),
  ...(g.lastEnd ? [[g.lastEnd.whole ? 'Whole loc fell off' : g.lastEnd.torn ? 'Last end torn off' : 'Last end cut off', mm(g.lastEnd.mm), days(g.day - g.lastEnd.day)] as Reading] : []),
]

export function GrownSwitch() {
  const on = useGrown(), possible = useGrowable()
  if (!possible) return null
  return (
    <div className="mb-2 border-b border-line pb-2">
      <SwitchRow setting={switchKey} name="Real hairs only" on={on} set={value => void lab.realHairs(value)}
        help={on ? 'Each loc is made of its single hairs only. Every hair grows from its own hole, day by day, so length and thickness follow from them. Single hairs can’t be pulled here yet.'
          : 'Grows each loc hair by hair from day 0. Without it, a loc is a solid body with hairs on its surface.'} />
    </div>
  )
}
