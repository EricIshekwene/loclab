// The same head twice: cared for, and left alone. And in what two cases differ.
import {eventKinds} from '../../lab/hair/events.js'
import {switchKey} from '../../lab/hair/settings.js'
import {patterns, setting, stages, switches} from '../../lab/settings.js'
import {reading, type Item} from './reading.ts'

type Settings = Readonly<Record<string, unknown>>
interface Done { kind: string; day: number; [option: string]: unknown }
export interface Head { settings: Settings; events: readonly Done[] }

// What hands do to the locs themselves: retwists, drawing apart, trimming, brushing. A wash or a rainy day is none of it.
const care = new Set((eventKinds as unknown as {kind: string; group: string}[]).filter(k => k.group === 'Care').map(k => k.kind))
const habits = ['retwistEvery', 'separateBy']

// Nobody retwists the locs or draws them apart, by habit or on a certain day. All else happens as before.
export const leftAlone = {'hair.retwistEvery': 0, 'hair.separateBy': 0}
export const withoutCare = <T extends Done>(events: readonly T[]): T[] =>
  events.filter(e => !care.has(e.kind)).map(e => e.kind === 'habits' ? {...e, ...Object.fromEntries(habits.map(key => [key, 0]))} : e)
export const isCaredFor = ({settings, events}: Head) =>
  habits.some(key => Number(settings['hair.' + key]) > 0) || events.some(e => care.has(e.kind) || e.kind === 'habits' && habits.some(key => Number(e[key]) > 0))

const list = Object.values(setting) as Item[], names = new Map([...list.map(({key, label}) => [key, label]), ...(switches as {key: string; label: string}[]).map(({key, label}) => [key, label]), ['stage', 'Stage'], ['pattern', 'Parting pattern'], ['cross', 'Test strand'], ['hangs', 'Hangs by its own weight'], [switchKey, 'Real hairs only']] as [string, string][])
const words: Record<string, readonly string[]> = {stage: stages, pattern: patterns}
// What both show is the same day. Where the picture ends, the pad and the square of scalp are no part of the head. The three numbers draw the older
// kind of locs, and the rest stands the same way in every head of real hairs.
const others = new Set(['ageDays', 'patch', 'growthKey', 'lengthKey', 'productionKey', 'freeHang', 'balancedOverhang', 'refinePose', 'taperRoot', 'arealRoots'])
const aside = (key: string) => others.has(key) || key.startsWith('square.')
const worded = (key: string, value: unknown) => {
  const item = setting[key as keyof typeof setting] as unknown as Item | undefined
  if (typeof value === 'boolean') return value ? 'on' : 'off'
  if (words[key]) return words[key][Number(value)] ?? '–'
  return !item ? String(value ?? '–') : item.options ? item.options[Number(value)] ?? '–' : reading(item).text(Number(value))
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
// Without the number that the simulator gives to an entry.
const plain = (events: readonly Done[]) => events.map(({id, order, ...e}) => e)
export type Difference = [name: string, first: string, second: string]
/** Every setting in which two cases differ, with both of its values, and how many things are done on certain days where the lists differ. */
export function differences(a: Head, b: Head): Difference[] {
  const keys = [...new Set([...Object.keys(a.settings), ...Object.keys(b.settings)])].filter(key => !aside(key) && !same(a.settings[key], b.settings[key]))
  // The habits come first, because this is what people compare. The number of the head has no row of its own among the settings.
  const rank = (key: string) => habits.includes(key.replace('hair.', '')) ? 0 : key === 'seed' ? 1 : 2
  const rows = keys.sort((x, y) => rank(x) - rank(y)).map((key): Difference => [key === 'seed' ? 'Number of the head' : names.get(key) ?? key, worded(key, a.settings[key]), worded(key, b.settings[key])])
  const count = ({events}: Head) => events.length ? String(events.length) : 'none'
  return same(plain(a.events), plain(b.events)) ? rows : [...rows, ['On certain days', count(a), count(b)]]
}
/** The one that is cared for comes first. Two of a kind keep an order, whichever is on screen. */
export function inOrder(a: Head, b: Head): boolean {
  const often = ({settings}: Head) => Number(settings['hair.retwistEvery']) || Infinity
  if (isCaredFor(a) !== isCaredFor(b)) return isCaredFor(a)
  if (often(a) !== often(b)) return often(a) < often(b)
  return JSON.stringify([a.settings, a.events]) <= JSON.stringify([b.settings, b.events])
}
