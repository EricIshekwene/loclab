// The way home. When physics goes off, every loc is back in its place at once. On screen it takes a
// moment to get there, so that one sees which hair went where.

// How long that takes [ms]. Long enough to follow, and over before anybody waits for it.
export const wayHome = 380

/** Places between two poses of all joints, three numbers for each. Seen from the middle of the head every joint goes along the arc
 * between its two places, so hair that lay on the other side comes around the head and not through it. `share` 0 to 1. */
export function between(from: Float32Array, to: Float32Array, share: number, [x, y, z]: number[]) {
  const out = new Float32Array(to.length), {hypot, sin, PI} = Math
  for (let i = 0; i < to.length; i += 3) {
    const a = [from[i] - x, from[i + 1] - y, from[i + 2] - z], b = [to[i] - x, to[i + 1] - y, to[i + 2] - z], far = hypot(a[0], a[1], a[2]) || 1e-9, near = hypot(b[0], b[1], b[2]) || 1e-9
    const way = a.map((v, k) => (1 - share) * v / far + share * b[k] / near), across = a.reduce((sum, v, k) => sum + v * b[k], 0) / far / near
    // Between two places that lie opposite each other every way is as long. This one leads over the top.
    if (across < -.9) way[2] += sin(PI * share) * 10 * (-.9 - across)
    const long = hypot(way[0], way[1], way[2]) || 1e-9, r = (1 - share) * far + share * near
    out[i] = x + way[0] / long * r; out[i + 1] = y + way[1] / long * r; out[i + 2] = z + way[2] / long * r
  }
  return out
}
