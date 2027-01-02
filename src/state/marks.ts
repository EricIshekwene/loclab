// Hairs that a test points out, drawn over everything else. The first hair of
// a pair is orange and the second one blue, in every test.
import {lab} from './lab'

export const orange = 0xe0662f, blue = 0x2e7cc2
export interface Marked { lines: {side: number; points: number[][]}[]; marks: {side: number; at: number[]}[]; owner?: string | null }

// Hairs that are still being looked up give way when others were marked or all
// were hidden meanwhile. Ask for a turn first, then draw only if it still counts.
const turns = new Map<string, number>()
export function turn(name: string) {
  const mine = (turns.get(name) ?? 0) + 1
  turns.set(name, mine)
  return () => turns.get(name) === mine
}

export function mark(name: string, drawing: Marked | null, first = 0) {
  const {extras} = lab.viewer
  turn(name)
  extras.clear(name)
  if (drawing) {
    // The first hair lies on top. Many hairs on one spot are drawn finer, so that one can follow each of them.
    for (const side of [1 - first, first]) {
      const lines = drawing.lines.filter(l => l.side === side).map(l => l.points)
      extras.lines(`${name}:${side}`, lines, side === first ? orange : blue, lines.length > 12 ? {width: .05, least: 1.1, alpha: .55, over: true} : {width: .09, least: 2.4, over: true})
    }
    // Where the two hairs touch, the blue dot sits inside the orange one.
    drawing.marks.forEach((m, i) => {
      const own = m.side === first
      extras.ball(`${name}:halo${i}`, m.at, 0xffffff, 0, own ? 8 : 5.5, 410)
      extras.ball(`${name}:spot${i}`, m.at, own ? orange : blue, 0, own ? 6.5 : 4, own ? 411 : 412)
    })
  }
  lab.viewer.invalidate()
}
// Fly to the marked hairs, seen from outside the head.
export function lookAt({lines, owner}: Marked) {
  const points = lines.flatMap(l => l.points)
  if (!points.length) return
  lab.viewer.inspect(points, owner ?? '')
  lab.away()
}
