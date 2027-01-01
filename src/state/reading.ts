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
