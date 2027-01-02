// The neighbours whose hairs touch, in the order in which they matter for a press of two locs. A full head has hundreds of them.
export interface Region {id: string; n: number}
const titles = ['The two pressed locs', 'One of them with a neighbour', 'Other neighbours']
// `id` is "L01.06 + R01.06", the names in the order of the alphabet. Groups without any stay away.
export function inGroups(regions: readonly Region[], pair: readonly string[]) {
  const pressed = pair.slice().sort().join(' + '), rank = ({id}: Region) => id === pressed ? 0 : id.split(' + ').some(loc => pair.includes(loc)) ? 1 : 2
  return titles.map((title, at) => ({title, of: regions.filter(r => rank(r) === at)})).filter(g => g.of.length)
}
