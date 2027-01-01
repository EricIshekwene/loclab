// Days in words, and the scale of the time track, which grows with the day that
// is chosen.
import {setting} from '#lab/settings.js'
import type {Settings} from '@/sim/protocol'

export const year = 365.2425, month = year / 12
// Hair that grows hair by hair goes on for as long as anyone asks. The older
// locs are worked out up to a last day.
export const lastDay = (settings: Settings): number => settings['hair.on'] === true ? Infinity : setting.ageDays.max

const round = (value: number, digits = 0) => Number(value.toFixed(digits))
const many = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`

// The nearest everyday unit, for reading only. The day itself stays exact.
export function inWords(days: number) {
  if (days === 0) return 'Start'
  if (days < 14) return many(days, 'day')
  if (days < 60) return many(round(days / 7), 'week')
  if (days < 700) return many(round(days / month), 'month')
  return many(round(days / year, days < 10 * year ? 1 : 0), 'year')
}
export const about = (days: number) => days === 0 ? 'The start' : (days < 14 ? '' : 'about ') + inWords(days)

// Full lengths of the track, from three months to as far as anyone asks.
const spans = [91, 183, 365, 731, 1826, 3652, 7305, 18262, 36524]
export function spanFor(day: number, least = 365) {
  const goal = Math.max(least, day * 1.12)
  const known = spans.find(s => s >= goal)
  if (known) return known
  let span = spans.at(-1)!
  while (span < goal) span *= 2
  return span
}
export function widerSpan(span: number) { return spans.find(s => s > span) ?? span * 2 }

export interface Tick { day: number; text: string }
export function ticksFor(span: number, room: number): Tick[] {
  const steps: [number, (n: number) => string][] = [
    [7, n => n + ' w'], [month, n => n + ' mo'], [2 * month, n => 2 * n + ' mo'], [3 * month, n => 3 * n + ' mo'], [6 * month, n => 6 * n + ' mo'],
    [year, n => n + ' y'], [2 * year, n => 2 * n + ' y'], [5 * year, n => 5 * n + ' y'], [10 * year, n => 10 * n + ' y'],
    [20 * year, n => 20 * n + ' y'], [50 * year, n => 50 * n + ' y'], [100 * year, n => 100 * n + ' y'], [200 * year, n => 200 * n + ' y'],
  ]
  const most = Math.max(2, Math.floor(room / 64))
  const [step, name] = steps.find(([s]) => span / s <= most) ?? [span / most, (n: number) => Math.round(n * span / most / year) + ' y']
  const out: Tick[] = []
  // Every length of the track ends on a whole number of months or years, so its end has a name too.
  for (let n = 1; n * step < span * 1.005; n++) {
    const text = name(n), months = /^(\d+) mo$/.exec(text)
    out.push({day: Math.round(n * step), text: months && Number(months[1]) % 12 === 0 ? Number(months[1]) / 12 + ' y' : text})
  }
  return out
}
// The days at which growth is compared with real examples.
export const checkpoints = [25, 52, 90, 180, 270, 365, 548, 730]
