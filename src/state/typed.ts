// What people type as a number, and what a field makes of it.
export interface Limits { min?: number; max?: number; grid?: number; unit?: string; digits?: number }

// Lengths can be typed in any of these, whatever the field counts in.
const lengths: Record<string, number> = {mm: 1, cm: 10, µm: .001, μm: .001, um: .001, m: 1000}

// A comma is a decimal comma ("1,5") or stands between thousands ("1,500"). It
// counts as the second only where a number of that size can be meant, or where
// the first would be too small. A unit behind the number does no harm. Anything
// else is no number.
export function readNumber(text: string, {min = -Infinity, max = Infinity, unit = ''}: Limits = {}): number | null {
  const plain = (s: string) => s.replace(/[\s'’]/g, '').toLowerCase()
  let s = plain(text).replace(/^[−–]/, '-').replace(/^\+/, '')
  const sign = plain(unit), other = lengths[sign] ? Object.keys(lengths).find(u => s.endsWith(u)) : undefined, times = other ? lengths[other] / lengths[sign] : 1
  if (other) s = s.slice(0, -other.length); else if (sign && s.endsWith(sign)) s = s.slice(0, -sign.length)
  const commas = s.split(',').length - 1, dots = s.split('.').length - 1
  if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(s) && (commas > 1 || dots || Math.abs(Number(s.replaceAll(',', ''))) * times <= max || Math.abs(Number(s.replace(',', '.'))) * times < min)) s = s.replaceAll(',', '')
  else if (commas === 1 && (!dots || /^-?\d{1,3}(\.\d{3})+,\d*$/.test(s))) s = s.replaceAll('.', '').replace(',', '.')
  return /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d{1,3})?$/.test(s) ? times === 1 ? Number(s) : Number((Number(s) * times).toPrecision(12)) : null
}

// A time with its unit, as in "4 weeks", "1,5 years" or "10d". The unit can be cut short, so it counts while somebody is still typing it.
export type TimeUnit = 'days' | 'weeks' | 'months' | 'years'
const times: Record<TimeUnit, string[]> = {days: ['days'], weeks: ['weeks', 'wks'], months: ['months', 'mos', 'mths'], years: ['years', 'yrs']}
export function readTime(text: string): {amount: number; unit: TimeUnit} | null {
  const [, number, word] = /^(.*[\d.])\s*([a-z]+)\.?$/i.exec(text.trim()) ?? [], amount = number ? readNumber(number, {min: 0}) : null
  const unit = word && (Object.keys(times) as TimeUnit[]).find(u => times[u].some(name => name.startsWith(word.toLowerCase())))
  return unit && amount !== null ? {amount, unit} : null
}

export const plainNumber = (value: number, digits = 6) => String(Number(value.toFixed(digits)))
export const withUnit = (value: number, {unit = '', digits}: Limits = {}) => plainNumber(value, digits) + (unit && !/^[%°/]/.test(unit) ? ' ' : '') + (value === 1 && /^[a-z]{3,}s$/.test(unit) ? unit.slice(0, -1) : unit)

// The nearest number that the field takes. `why` says in words what stood in the way.
export function fitNumber(typed: number, limits: Limits): {value: number; why: string} {
  const {min = -Infinity, max = Infinity, grid = 0} = limits
  if (typed > max) return {value: max, why: `The most here is ${withUnit(max, limits)}.`}
  if (typed < min) return {value: min, why: `The least here is ${withUnit(min, limits)}.`}
  if (!grid) return {value: typed, why: ''}
  const from = Number.isFinite(min) ? min : 0, value = Number((from + Math.round((typed - from) / grid) * grid).toFixed(9))
  return {value: Math.min(max, value), why: Math.abs(value - typed) > 1e-6 * grid ? `It goes in steps of ${withUnit(grid, limits)}.` : ''}
}

// The same word with one slip: a letter that is wrong, missing, too many or changed with its neighbour. What was typed may
// be only the beginning of the word. Short words have to be right up to two changed letters, and the first letter always.
export function nearly(typed: string, word: string) {
  if (typed.length < 4 || typed[0] !== word[0]) return false
  let i = 1; while (i < typed.length && typed[i] === word[i]) i++
  const goesOn = (from: number, at: number) => word.startsWith(typed.slice(from), at)
  const changed = typed[i] === word[i + 1] && typed[i + 1] === word[i] && goesOn(i + 2, i + 2)
  return i < typed.length && (changed || (typed.length > 4 && (goesOn(i + 1, i) || goesOn(i, i + 1) || goesOn(i + 1, i + 1))))
}
