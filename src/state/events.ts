// What happens to the hair on a certain day. The simulator of today knows one
// retwist and one separation, each stored as a setting of its own. A case can
// also carry a list, `settings.events`, with any number of them. Both are read
// into the same form here, so the time track does not care which one it is.
import {Scissors, Split, Droplets, Moon, Sparkles, Tornado, Wind, type LucideIcon} from 'lucide-react'
import type {Settings} from '@/sim/protocol'

export interface CareEvent { id: string; kind: string; day: number; [option: string]: unknown }
export interface EventKind {
  kind: string
  name: string
  icon: LucideIcon
  help: string
  // Settings that belong to it, drawn as rows in its editor.
  options: string[]
  // Where the simulator keeps its day when it can only happen once.
  single?: string
}
export const kinds: EventKind[] = [
  {kind: 'retwist', name: 'Retwist', icon: Tornado, help: 'Gathers loose hair at the root into the loc. Hair further along stays as it is.', options: ['capture'], single: 'serviceDay'},
  {kind: 'separate', name: 'Separate roots', icon: Split, help: 'Draws the roots apart along the parts, so that they start again without the spread.', options: [], single: 'separationDay'},
  // Drawn as soon as the simulator can do them.
  {kind: 'wash', name: 'Wash', icon: Droplets, help: '', options: []},
  {kind: 'sleep', name: 'Sleep', icon: Moon, help: '', options: []},
  {kind: 'movement', name: 'Movement', icon: Wind, help: '', options: []},
  {kind: 'product', name: 'Product', icon: Sparkles, help: '', options: []},
  {kind: 'cut', name: 'Cut', icon: Scissors, help: '', options: []},
]
export const kindOf = (kind: string) => kinds.find(k => k.kind === kind)

export function eventsOf(settings: Settings): CareEvent[] {
  const list = (settings as {events?: CareEvent[]}).events, out: CareEvent[] = Array.isArray(list) ? list.map((e, i) => ({...e, id: e.id ?? e.kind + i})) : []
  for (const {kind, single} of kinds) if (single && Number(settings[single] ?? -1) >= 0) out.push({id: kind, kind, day: Number(settings[single])})
  return out.sort((a, b) => a.day - b.day)
}
// Kinds that can be added now.
export const available = (settings: Settings) => kinds.filter(k => k.single && Number(settings[k.single] ?? -1) < 0)
export function moved(event: CareEvent, day: number): Settings {
  const kind = kindOf(event.kind)
  return kind?.single ? {[kind.single]: day} : {}
}
// A day before the start means that it never happens.
export const removed = (event: CareEvent) => moved(event, -1)
