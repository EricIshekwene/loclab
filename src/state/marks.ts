// Hairs that a test points out, drawn over everything else. The first hair of
// a pair is orange and the second one blue, in every test.
import {lab} from './lab'

export const orange = 0xe0662f, blue = 0x2e7cc2
export interface Marked { lines: {side: number; points: number[][]}[]; marks: {side: number; at: number[]}[]; owner?: string | null }

export function mark(name: string, drawing: Marked | null, first = 0) {
  const {extras} = lab.viewer
  extras.clear(name)
  if (drawing) {
    for (const side of [0, 1]) extras.lines(`${name}:${side}`, drawing.lines.filter(l => l.side === side).map(l => l.points), side === first ? orange : blue, {width: .09, least: 2.4, over: true})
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
