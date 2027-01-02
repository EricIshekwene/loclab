// What is done to the hair on a certain day. Locs that are made of their own
// hairs keep a list of it, with every kind of care that lab/hair/events.js is
// ready for. Older locs know one retwist and one separation, and each of them
// is a setting. Both have the same form here, so the time track and the cards
// do not care which one it is.
import {
  Baby, Bath, Brush, Bug, CalendarDays, CircleDashed, CircleDot, CloudRain, CloudSun, Droplets, Dumbbell, Eraser, FishingHook, Flame, FlameKindling, Gem, Grab, Grid3x3, HardHat, Leaf, Link2, Merge, Moon, Palette, Pill, Plus, Repeat, Ribbon,
  Scissors, ScissorsLineDashed, Slice, Spline, Split, SprayCan, Sprout, SquareArrowUp, SquareSplitHorizontal, Stethoscope, Sticker, Tornado, Unlink, Waves, Wind, Bandage, type LucideIcon,
} from 'lucide-react'
import {daysOf} from '#lab/hair/care.js'
import {eventKinds, lasting} from '#lab/hair/events.js'
import {switchKey} from '#lab/hair/settings.js'
import type {Item} from './reading'
import type {Grown, Settings} from '@/sim/protocol'

export interface Where { locs?: string[]; region?: string }
// Without an id it is still being planned.
export interface CareEvent { id?: number | string; kind: string; day: number; where?: Where; [option: string]: unknown }
// What is known about hair before and after such a thing, and who says so.
export interface Fact { text: string; evidence: Item['evidence'] | 'established'; who?: string; source?: string; url?: string }
export interface EventKind {
  kind: string
  name: string
  icon: LucideIcon
  help: string
  where: 'any' | 'locs' | 'head'
  // The earliest day.
  first: number
  options: Item[]
  // How it comes again: every so many days, and how often. Without these it is done once.
  again: Item[]
  // What belongs together in the list to choose from.
  group?: string
  fact?: Fact
  // Older locs: settings that belong to it, and the one that holds its day.
  settings?: string[]
  single?: string
}

const icons: Record<string, LucideIcon> = {
  wash: Droplets, dry: Wind, deepclean: Bath, product: SprayCan,
  sleep: Moon, move: Dumbbell, style: Ribbon, hat: HardHat, swim: Waves, rain: CloudRain, lice: Bug,
  retwist: Tornado, interlock: Link2, crochet: FishingHook, separate: Split, trimfuzz: Eraser, closetip: CircleDot, brush: Brush,
  habits: Repeat, surroundings: CloudSun, start: Sprout, combine: Merge, split: SquareSplitHorizontal, cut: Scissors, shave: Slice, newpart: Grid3x3, addhair: Plus, repair: Bandage, combout: Spline, beads: Gem,
  pluck: SquareArrowUp, snap: Unlink, cutloose: ScissorsLineDashed, shed: Leaf, childbirth: Baby, medicine: Pill, bald: CircleDashed, fungus: Stethoscope, heat: Flame, colour: Palette, singe: FlameKindling, stuck: Sticker, snag: Grab,
}
// The ones that are needed most. Everything else stands in its group.
export const common = ['retwist', 'wash', 'separate', 'interlock', 'cut', 'product']
// Values that are often wanted, for sliders that would start in a corner.
const middle: Record<string, number> = {hairs: 30, every: 14, times: 10, retwistEvery: 5, 'dry.minutes': 60, 'combine.upToMm': 30}
// Short words for a zero where the engine has long ones.
const zero: Record<string, string> = {'dry.minutes': 'until dry', 'interlock.passes': 'until tight', 'habits.retwistEvery': 'never'}

interface Option extends Omit<Item, 'group' | 'min' | 'max' | 'step'> { min?: number; max?: number; step?: number; ready: boolean }
interface Ready { kind: string; label: string; help: string; group: string; fact?: Fact; where: EventKind['where']; first?: number; ready: boolean; options: Option[] }
const itemsOf = ({kind, options}: Ready, repeat: boolean): Item[] => options.filter(o => o.ready && (o.key === 'every' || o.key === 'times') === repeat).map(({min = 0, max = 0, step = 1, ...o}) =>
  ({...o, group: 'care', min, max: o.options ? o.options.length - 1 : max, step, middle: middle[`${kind}.${o.key}`] ?? middle[o.key], zero: zero[`${kind}.${o.key}`]}))
// A new kind of the engine appears here by itself, in its group.
export const grownKinds: EventKind[] = (eventKinds as unknown as Ready[]).filter(k => k.ready).map(k => ({
  kind: k.kind, name: k.label, help: k.help, group: k.group, fact: k.fact, where: k.where, first: k.first ?? 0, icon: icons[k.kind] ?? CalendarDays, options: itemsOf(k, false), again: itemsOf(k, true),
}))
// How often it comes again when somebody asks for that.
export const usually = 14

const olderKinds: EventKind[] = [
  {kind: 'retwist', name: 'Retwist', icon: Tornado, help: 'Gathers loose hair at the root into the loc. Hair further along stays as it is.', where: 'head', first: 0, options: [], again: [], settings: ['capture'], single: 'serviceDay'},
  {kind: 'separate', name: 'Separate roots', icon: Split, help: 'Draws the roots apart along the parting lines. They start again without the spread.', where: 'head', first: 0, options: [], again: [], single: 'separationDay'},
]
// Of all that is done to a head, this reaches single hairs on a square of scalp.
const onScalp = new Set(['cutloose', 'shed', 'childbirth'])
const day = (settings: Settings, {single}: EventKind) => Number(settings[single!] ?? -1)

const hasList = (settings: Settings) => settings[switchKey] === true
// Every kind that this case knows, and those that can still be added. The hairs on a
// square of scalp are single ones on every head, whatever its locs are made of.
export const kindsOf = (settings: Settings, square = false) => square ? grownKinds.filter(k => onScalp.has(k.kind)) : hasList(settings) ? grownKinds : olderKinds
export const openKinds = (settings: Settings, square = false) => kindsOf(settings, square).filter(k => !k.single || day(settings, k) < 0)
export function eventsOf(settings: Settings, list: CareEvent[] = [], square = false): CareEvent[] {
  const kinds = kindsOf(settings, square)
  return (square || hasList(settings) ? list.filter(e => kinds.some(k => k.kind === e.kind)) : kinds.filter(k => day(settings, k) >= 0).map(k => ({id: k.kind, kind: k.kind, day: day(settings, k)}))).sort((a, b) => a.day - b.day)
}

// What is done to single locs needs the name of one, and the names of two when they become one.
const least = (kind: EventKind) => kind.where !== 'locs' ? 0 : kind.kind === 'combine' ? 2 : 1
export const placed = (kind: EventKind, {where}: CareEvent) => (where?.locs?.length ?? 0) >= least(kind)
// The first of `locs` that it can be done to. They stand in the order in which they come into question.
export const whereFor = (kind: EventKind, locs: string[]): Where | undefined => least(kind) && locs.length >= least(kind) ? {locs: locs.slice(0, least(kind))} : undefined
// A new one, with the usual values. New habits and other surroundings start from those that hold now.
// New parts start from as many locs as the head has.
export function planOf(kind: EventKind, today: number, settings: Settings, list: CareEvent[] = [], locs: string[] = [], onHead = 0): CareEvent {
  const lasts = kind.kind in lasting, now = lasts ? list.findLast(e => e.kind === kind.kind && e.day <= today) : undefined, where = whereFor(kind, locs)
  return {kind: kind.kind, day: Math.max(kind.first, today), ...(where && {where}),
    ...Object.fromEntries(kind.options.map(({key, value}) => [key, now?.[key] ?? (lasts ? settings['hair.' + key] : undefined) ?? value])), ...Object.fromEntries(kind.again.map(({key}) => [key, 0])), ...(kind.kind === 'newpart' && onHead > 0 && {count: onHead})}
}
// Where an act could do nothing, and why. Only acts that bring hair into a loc tell that, and only those locs are known that have been counted.
export function idle(event: CareEvent, rows: Grown[] = []): {all: boolean; text: string} | null {
  const acts = rows.flatMap(({id, worked}) => { const act = worked.findLast(w => w.id === event.id); return act && act.why !== undefined ? [{id, why: act.why}] : [] }), none = acts.filter(a => a.why)
  if (!none.length) return null
  const all = none.length === acts.length
  return {all, text: all && none.every(a => a.why === none[0].why) ? none[0].why! : none.map(a => `${a.id}: ${a.why}`).join(' ')}
}
// The other parts of a loc that was split. They share its name up to the letter.
export function partsOf(id: string, sections: string[]) {
  const base = id.replace(/[a-z]+$/, '')
  return sections.filter(name => name !== id && name.replace(/[a-z]+$/, '') === base)
}
// The days on which it comes again, up to one.
export const againOn = (event: CareEvent, until: number): number[] => Number(event.every) > 0 && event.day < until ? (daysOf(event, until) as number[]).slice(1) : []

// The part of the head in words. Left and right are those of the head map: the
// left side is where the locs are whose names start with L.
export const inPlace = (where: Where | undefined) => !where ? 'Whole head' : where.region ? where.region[0].toUpperCase() + where.region.slice(1) : where.locs!.length === 1 ? 'Loc ' + where.locs![0] : where.locs!.length === 2 ? where.locs!.join(' and ') : `${where.locs!.length} locs`
