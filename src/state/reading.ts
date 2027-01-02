// How the value of a setting reads: its unit, its steps, shares as a percentage.
import {withUnit, type Limits} from './typed.ts'

export interface Item {
  key: string; group: string; label: string; min: number; max: number; step: number; evidence: 'measured' | 'derived' | 'professional' | 'assumption' | 'design' | 'input'
  unit?: string; help?: string; source?: string; url?: string; who?: string; spread?: string | Spread; value?: number; options?: string[]; common?: boolean; share?: boolean; optional?: boolean; dated?: boolean; live?: boolean; held?: boolean
  // A value that is often wanted, when the one to start with is not.
  middle?: number
  // What nothing at all stands for, when the help text says it with too many words.
  zero?: string
  // The choices of other values of the same list for which this one counts. Without it, it always counts.
  only?: Readonly<Record<string, readonly number[]>>
}
// Does a value count for what was chosen beside it? `given` holds the choices, `all` the list with the usual ones.
export const counts = ({only}: Item, given: Readonly<Record<string, unknown>>, all: readonly Item[]) =>
  !only || Object.entries(only).every(([key, choices]) => choices.includes(Number(given[key] ?? all.find(item => item.key === key)?.value)))
const lower = (word: string) => /^.[A-Z]/.test(word) ? word : word.charAt(0).toLowerCase() + word.slice(1)
// One of several: "pass" of "passes", "hair" of "hairs".
const single = (noun: string) => noun.replace(/(ss)es\b|s\b/, '$1')
// What something is done with, or how. That says the most about it.
const telling = /^(What|How|With|Water|Hair)$/
// A value in words that need nothing beside them: "5 turns", "Hand 6 N", "Sleeps on cotton".
function inWords(item: Item, value: number, first: boolean) {
  const {label, options} = item, word = options?.[value]
  if (word !== undefined) return options!.join() === 'No,Yes' ? value ? label : 'No ' + lower(label) : first || telling.test(label) ? word : label + (/( on| by|ed)$/.test(label) ? ' ' : ': ') + lower(word)
  const {unit, show, text, zero} = reading(item), often = / every$/.test(label)
  if (value === 0 && zero) return zero.startsWith(lower(label) + ' ') ? label + zero.slice(label.length) : `${often ? label.slice(0, -6) : label} ${zero}`
  return unit ? often ? label.slice(0, -5) + again(item, value) : `${label} ${text(value)}` : `${show(value).toLocaleString('en')} ${lower(value === 1 ? single(label) : label).replace(/^number of /, '')}`
}
// The values of a care for its line in the list: the first one and the telling ones, and of the others only what was changed. All of them stand in its form.
export function briefly(options: readonly Item[], given: Readonly<Record<string, unknown>>) {
  const of = (item: Item) => Number(given[item.key] ?? item.value), counted = options.filter(item => counts(item, given, options))
  return counted.filter((item, i) => !i || (item.options && telling.test(item.label)) || of(item) !== item.value).map(item => inWords(item, of(item), item === counted[0]))
}
// How it comes again: "every day", "every 7 days".
export const again = (item: Item, value: number) => value === 1 && reading(item).unit ? 'every ' + single(reading(item).unit) : 'every ' + reading(item).text(value)

// What the habits of a head of real hairs do anyway around a day. Whoever adds one more should know that it comes on top.
export function habitOf(kind: string, settings: Readonly<Record<string, unknown>>, list: readonly {kind: string; day: number; [key: string]: unknown}[], day: number): string {
  const since = list.findLast(e => e.kind === 'habits' && e.day <= day), of = (key: string) => Number(since?.[key] ?? settings['hair.' + key] ?? 0)
  const planned = (what: string, often: number, unit: string) => often > 0 ? `${what} every ${often === 1 ? unit : `${often} ${unit}s`} is planned already. This one is extra.` : ''
  if (kind === 'wash') return planned('A wash', of('washEvery'), 'day')
  const hooked = of('retwistBy') === 2
  return kind === (hooked ? 'interlock' : 'retwist') ? planned(hooked ? 'Interlocking' : 'A retwist', of('retwistEvery'), 'week') : ''
}

// How Randomize draws a value: between two ends, or around its middle. `sd` of a
// "logbell" is a share: one step up times 1 + sd, one step down divided by it.
export type Spread = {law: 'even' | 'bell' | 'logbell' | 'mix' | 'given'; low?: number; high?: number; sd?: number; else?: [number, number]}

const places = (step: number) => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))
// The units of the simulator are plain letters. Some say nothing to a reader.
const signs: Record<string, string> = {
  none: '', ratio: '', 'SD of ln': '', exponent: '', 'of the year': '', x: '×', um: 'µm', deg: '°', gf: 'g', 'N/mm2': 'N/mm²', 'per cm2': '/cm²', 'ug/cm2': 'µg/cm²', 'per turn': '/turn', '% a year': '%/year',
  'x usual': '× usual', 'x usual hair': '× usual', 'x clean hair': '× clean', 'x Earth': '× Earth', 'g a week': 'g/week', 'h a week': 'h/week', 'h a day': 'h/day',
}
// Shares and chances read better as a percentage, and hair grows in millimetres on every card.
const others: Record<string, [scale: number, unit: string]> = {share: [100, '%'], chance: [100, '%'], '×100 %': [100, '%'], 'µm/day': [.001, 'mm/day'], 'N/mm': [1000, 'N/m'], rad: [180 / Math.PI, '°']}

// A zero is often no amount but a word. The help text of such a value starts with it: "0 = never."
export const zeroOf = ({zero, help = ''}: Item) => zero ?? /^0 = ([^.]+)\./.exec(help)?.[1]

export function reading(item: Item) {
  const {min, max, step, unit: own = ''} = item, [scale, unit] = others[item.share || (!own && max <= 1) ? 'share' : own] ?? [1, signs[own] ?? own], digits = places(step * scale)
  const show = (value: number) => Number((value * scale).toFixed(digits))
  // Back to the value that the simulator accepts: in range and on a step.
  const keep = (shown: number) => {
    const n = Math.round((shown / scale - min) / step), most = Math.floor((max - min) / step + 1e-9)
    return Number((min + Math.min(most, Math.max(0, n)) * step).toFixed(6))
  }
  // What the field of this setting takes, in the numbers that people see.
  const limits: Limits = {min: show(min), max: show(max), grid: Number((step * scale).toFixed(6)), unit, digits}
  const zero = zeroOf(item), plain = (value: number) => withUnit(show(value), limits)
  return {unit, digits, show, keep, limits, zero, plain, text: (value: number) => value === 0 && zero ? zero : plain(value)}
}

// What a hand feels of a loc whose root it doesn't pull. It speeds up within a step at no more than about nine times gravity,
// so what it feels beyond that comes from what the loc lies against.
export const inHand = ({handN, weightN}: {handN: number; weightN: number}) => handN > 10 * weightN ? 'pressed on head or locs' : 'its weight in your hand'
