// How fine each loc of real hairs is drawn. From further away one cannot tell the
// drawings apart, and close up there is no room in memory for the finest drawing of
// every loc. So the room is shared out, nearest loc first.

export const finer = ['full', 'mid', 'near'] as const
export type Finer = typeof finer[number]
// From how many pixels per mm on each of them is needed.
export const grownFrom: Record<Finer, number> = {near: 1.7, mid: 4.2, full: 12}
// What a metre of hair takes in each of them [bytes].
export const grownBytes: Record<Finer, number> = {near: 25e3, mid: 41e3, full: 120e3}
// A loc keeps its drawing a little longer than it would get it, so that a small movement changes nothing.
export const keep = 1.12

interface Near { density: number; inView: boolean; wish: string }

// First each loc gets the lightest of the finer drawings that it is near enough for. What is left
// then goes to the nearest of them for the next one, and so on. Without an entry it stays at `far`.
export function shareOut<L extends Near>(locs: L[], budget: number, metres: (loc: L) => number) {
  const out = new Map<L, Finer>(), near = locs.slice().sort((a, b) => b.density - a.density)
  let taken = 0
  for (let k = finer.length - 1; k >= 0; k--) for (const loc of near) {
    const level = finer[k], lighter = finer[k + 1], at = finer.indexOf(loc.wish as Finer), held = at >= 0 && at <= k
    if (lighter && out.get(loc) !== lighter || loc.density < grownFrom[level] / (held ? keep : 1)) continue
    // What is not in the picture keeps what it has.
    if (!loc.inView) { if (held) out.set(loc, level); continue }
    const more = (grownBytes[level] - (lighter ? grownBytes[lighter] : 0)) * metres(loc)
    if (taken + more > budget * (held ? keep : 1)) break
    taken += more; out.set(loc, level)
  }
  return out
}
