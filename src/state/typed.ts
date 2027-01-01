// What people type as a number, and what a field makes of it.
export interface Limits { min?: number; max?: number; grid?: number; unit?: string; digits?: number }

// A comma is a decimal comma ("1,5") or stands between thousands ("1,500"). It
// counts as the second only where a number of that size can be meant. A unit
// behind the number does no harm. Anything else is no number.
export function readNumber(text: string, {max = Infinity, unit = ''}: Limits = {}): number | null {
  const plain = (s: string) => s.replace(/[\s'’]/g, '').toLowerCase()
  let s = plain(text).replace(/^[−–]/, '-').replace(/^\+/, '')
  const sign = plain(unit)
  if (sign && s.endsWith(sign)) s = s.slice(0, -sign.length)
  const commas = s.split(',').length - 1, dots = s.split('.').length - 1
  if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(s) && (commas > 1 || dots || Math.abs(Number(s.replaceAll(',', ''))) <= max)) s = s.replaceAll(',', '')
  else if (commas === 1 && (!dots || /^-?\d{1,3}(\.\d{3})+,\d*$/.test(s))) s = s.replaceAll('.', '').replace(',', '.')
  return /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d{1,3})?$/.test(s) ? Number(s) : null
}

export const plainNumber = (value: number, digits = 6) => String(Number(value.toFixed(digits)))
export const withUnit = (value: number, {unit = '', digits}: Limits = {}) => plainNumber(value, digits) + (unit && !/^[%°/]/.test(unit) ? ' ' : '') + unit

// The nearest number that the field takes. `why` says in words what stood in the way.
export function fitNumber(typed: number, limits: Limits): {value: number; why: string} {
  const {min = -Infinity, max = Infinity, grid = 0} = limits
  if (typed > max) return {value: max, why: `The most here is ${withUnit(max, limits)}.`}
  if (typed < min) return {value: min, why: `The least here is ${withUnit(min, limits)}.`}
  if (!grid) return {value: typed, why: ''}
  const from = Number.isFinite(min) ? min : 0, value = Number((from + Math.round((typed - from) / grid) * grid).toFixed(9))
  return {value: Math.min(max, value), why: Math.abs(value - typed) > 1e-6 * grid ? `It goes in steps of ${withUnit(grid, limits)}.` : ''}
}
