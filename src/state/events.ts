// What is done to the hair on a certain day. Locs that are made of their own
// hairs keep a list of it, with every kind of care that lab/hair/events.js is
// ready for. Older locs know one retwist and one separation, and each of them
// is a setting. Both have the same form here, so the time track and the cards
// do not care which one it is.
import {
  Baby, CalendarDays, CloudRain, Droplets, Leaf, Link2, Moon, Repeat, Scissors, ScissorsLineDashed, Split, SquareArrowUp, Tornado, Unlink, type LucideIcon,
} from 'lucide-react'
import {eventKinds} from '#lab/hair/events.js'
import {switchKey} from '#lab/hair/settings.js'
import type {Item} from '@/components/app/setting-row'
import type {Settings} from '@/sim/protocol'

export interface Where { locs?: string[]; region?: string }
// Without an id it is still being planned.
export interface CareEvent { id?: number | string; kind: string; day: number; where?: Where; [option: string]: unknown }
export interface EventKind {
  kind: string
  name: string
  icon: LucideIcon
  help: string
  where: 'any' | 'locs' | 'head'
  // The earliest day.
  first: number
  options: Item[]
  // Older locs: settings that belong to it, and the one that holds its day.
  settings?: string[]
  single?: string
}

const icons: Record<string, LucideIcon> = {
  retwist: Tornado, interlock: Link2, separate: Split, wash: Droplets, rain: CloudRain, sleep: Moon, cut: Scissors, cutloose: ScissorsLineDashed,
  pluck: SquareArrowUp, snap: Unlink, habits: Repeat, shed: Leaf, childbirth: Baby,
}
// The ones that are needed most come first, new ones of the engine last.
const order = Object.keys(icons), rank = ({kind}: {kind: string}) => order.includes(kind) ? order.indexOf(kind) : order.length
// Values that are often wanted, for sliders that would start in a corner.
const middle: Record<string, number> = {hairs: 30}

interface Option extends Omit<Item, 'group' | 'min' | 'max' | 'step'> { min?: number; max?: number; step?: number; ready: boolean }
interface Ready { kind: string; label: string; help: string; where: EventKind['where']; first?: number; ready: boolean; options: Option[] }
export const grownKinds: EventKind[] = (eventKinds as unknown as Ready[]).filter(k => k.ready).map(({kind, label, help, where, first = 0, options}) => ({
  kind, name: label, help, where, first, icon: icons[kind] ?? CalendarDays,
  options: options.filter(o => o.ready).map(({min = 0, max = 0, step = 1, ...o}) => ({...o, group: 'care', min, max: o.options ? o.options.length - 1 : max, step, middle: middle[o.key]})),
})).sort((a, b) => rank(a) - rank(b))

const olderKinds: EventKind[] = [
  {kind: 'retwist', name: 'Retwist', icon: Tornado, help: 'Gathers loose hair at the root into the loc. Hair further along stays as it is.', where: 'head', first: 0, options: [], settings: ['capture'], single: 'serviceDay'},
  {kind: 'separate', name: 'Separate roots', icon: Split, help: 'Draws the roots apart along the parts, so that they start again without the spread.', where: 'head', first: 0, options: [], single: 'separationDay'},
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

// A new one, with the usual values. New habits start from those that hold now.
export function planOf(kind: EventKind, today: number, settings: Settings, list: CareEvent[] = []): CareEvent {
  const now = kind.kind === 'habits' ? list.findLast(e => e.kind === 'habits' && e.day <= today) : undefined
  return {kind: kind.kind, day: Math.max(kind.first, today), ...Object.fromEntries(kind.options.map(({key, value}) => [key, now?.[key] ?? (kind.kind === 'habits' ? settings['hair.' + key] : undefined) ?? value]))}
}

// The part of the head in words. Left and right are those of the head map: the
// left side is where the locs are whose names start with L.
export const inPlace = (where: Where | undefined) => !where ? 'Whole head' : where.region ? where.region[0].toUpperCase() + where.region.slice(1) : where.locs!.length === 1 ? 'Loc ' + where.locs![0] : where.locs!.length === 2 ? where.locs!.join(' and ') : `${where.locs!.length} locs`
