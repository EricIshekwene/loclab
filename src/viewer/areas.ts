// Which root areas stand on one piece of scalp, in the view of two locs.

// Two root areas that touch stand on one piece with straight sides, also where a parting sets them half a row apart. Cut along
// the edges of each, such a piece looks as if it had broken in two. Areas that don't touch keep a piece each.
export function piecesFor<Area extends {box: number[]}>(areas: Area[]): {box: number[]; areas: Area[]}[] {
  const touch = ([u, v, w, h]: number[], [x, y, p, q]: number[]) => Math.abs(u - x) < (Math.abs(w) + Math.abs(p)) / 2 + 1e-6 && Math.abs(v - y) < (Math.abs(h) + Math.abs(q)) / 2 + 1e-6
  if (areas.length !== 2 || !touch(areas[0].box, areas[1].box)) return areas.map(area => ({box: area.box, areas: [area]}))
  const span = (k: 0 | 1) => { const ends = areas.flatMap(({box}) => [-1, 1].map(side => box[k] + side * Math.abs(box[k + 2]) / 2)), low = Math.min(...ends), high = Math.max(...ends); return [(low + high) / 2, high - low] }
  const [u, w] = span(0), [v, h] = span(1)
  return [{box: [u, v, w, h], areas}]
}
