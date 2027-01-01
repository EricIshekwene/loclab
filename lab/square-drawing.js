// The drawing of a square of scalp with single hairs, in the form of lab/section.js.
//
// Every line on screen is a hair of the simulation, at its place and with its
// thickness of today. Nothing is painted and no hair is left out, so there is
// one level of detail for all distances. Between the points of the simulation,
// half a millimetre apart, the line follows a smooth curve through them.
//
// Two things need all hairs at once and are worked out here: how much light from
// all sides still gets to each point between the hairs, and how much hair lies
// above each height, for the weak light from the front. The shadows of the lamps
// are not in here: every hair throws its own when it is drawn.
import {ink, openedBy} from './hair/drawing.js'
import {draw, purposes as P} from './hair/random.js'
import {across, cross} from './hair/vectors.js'
import {openingsOf} from './scalp/openings.js'
import {Hairs, packHairs, root} from './strands.js'

const {PI, abs, cbrt, ceil, cos, exp, floor, max, min, sin, sqrt} = Math

// Steps of the table by height. The square has a guide with this many joints.
export const heights = 32
// Points of all hairs together, and pieces for each piece of the simulation.
const most = 1.2e6, finest = 3
// Boxes in which the hair is counted: their size at least [mm], and how many there may be.
const boxes = {least: .5, most: 120000}
// Directions from which light comes out of the half space over the skin: angle from
// straight up, and how many around. Each ring stands for its share of that half space.
const rings = [{angle: 0, turns: 1, share: .06}, {angle: .66, turns: 5, share: .366}, {angle: 1.28, turns: 8, share: .574}]
// How long the first stretch of a hair is that shades the skin around its hole [mm].
const near = 4.8
const hairs = new Hairs()

/** The square as a flat place: its middle, the way along both angles of the head map, and straight up.
 * @param {object} h - the square @param {number} width @param {number} depth - of the head
 */
function flatOf({box: [u, v], p, n}, width, depth) {
  const along = across([width * cos(u), -depth * sin(v) * sin(u), -cos(v) * sin(u)], n)
  return {p, along, up: n, over: cross(n, along)}
}

/** How much wider than the square its hair is, so that a view can hold all of it.
 * @param {object} h - the square, as in `drawSquare` @param {object} s - settings of the case
 * @returns {number} width of the hair / width of the square; two of a hundred hairs reach further
 */
export function widerOf(h, s) {
  const {p, along, over} = flatOf(h, s.width, s.depth), {points, lengths, steps, count, sideMm} = h, jump = ceil(steps / 12), reach = []
  for (let k = 0; k < count; k++) {
    if (!(lengths[k] > 0)) continue
    let most = 0
    for (let i = steps; i > 0; i -= jump) {
      const o = 3 * (k * (steps + 1) + i), x = points[o] - p[0], y = points[o + 1] - p[1], z = points[o + 2] - p[2]
      most = max(most, abs(x * along[0] + y * along[1] + z * along[2]), abs(x * over[0] + y * over[1] + z * over[2]))
    }
    reach.push(most)
  }
  reach.sort((a, b) => a - b)
  return max(1, 2 * (reach[floor(.98 * (reach.length - 1))] ?? 0) / sideMm)
}

/** The drawing.
 * @param {object} h - the square: {id, L, box, p, n, sideMm, count, steps, points, lengths, generation, phase, thick, who, white, position, normal, bend, wide, thin}, see `standOf` in lab/scalp/square.js
 * @param {object} s - settings of the case @param {Function} shade - `scalpShade` of lab/section.js
 */
export function drawSquare(h, s, shade) {
  const started = performance.now(), time = {}, lap = name => { const now = performance.now(); time[name] = now - mark; mark = now }
  let mark = started
  const {count, steps, lengths, generation, thick, who, white, position, normal, bend, wide, thin} = h, {seed, width, depth} = s
  const widths = Float32Array.from({length: count}, (_, k) => sqrt(wide[k] * thin[k]) / 1000), pieces = max(1, min(finest, floor(most / (count * steps)))), n = steps * pieces
  const points = smooth(h.points, count, steps, pieces), flat = flatOf(h, width, depth)
  lap('curves')
  const {open, body} = lightAmong({points, n, count, lengths, widths, flat, sideMm: h.sideMm, tall: h.L})
  lap('light')

  hairs.clear()
  let standing = 0, freeEnds = 0, metres = 0, longest = 0, flatness = 0
  for (let k = 0; k < count; k++) {
    flatness += thin[k] / wide[k] / count
    const long = lengths[k]
    if (!(long > 0)) continue
    standing++; freeEnds++; metres += long / 1000; longest = max(longest, long)
    const [r, g, b] = ink(seed, who[k], generation[k], white[k]), a = 3 * (n + 1) * k, w = (steps + 1) * k
    let stretch = -1, light = 1
    hairs.reserve(n + 1); hairs.begin(root, 0, k)
    for (let i = 0; i <= n; i++) {
      // Every 3 mm of a hair, counted from its tip, have a shade of their own.
      const m = floor(long * (1 - i / n) / 3), q = min(steps - 1, floor(i / pieces)), f = i / pieces - q, j = a + 3 * i
      if (m !== stretch) { stretch = m; light = .86 + .28 * draw(seed, P.look, who[k], m, 33) }
      // The number of the hair, and after the point how much light from all sides gets here.
      hairs.add(points[j], points[j + 1], points[j + 2], k + .998 * open[(n + 1) * k + i], widths[k] * (thick[w + q] + f * (thick[w + q + 1] - thick[w + q])), min(255, r * light), min(255, g * light), min(255, b * light))
    }
    hairs.end()
  }
  const strands = packHairs(hairs, heights, {exact: true, flattened: true})
  lap('pack')

  // What the skin has to know about the hairs that come out of it.
  const first = min(n, ceil(near / max(1e-3, longest / n))), low = new Float32Array(3 * (first + 1) * count)
  for (let k = 0; k < count; k++) low.set(points.subarray(3 * (n + 1) * k, 3 * ((n + 1) * k + first + 1)), 3 * (first + 1) * k)
  const roots = {points: low, stride: 3, steps: first, count, normals: normal, widths, lengths}
  // Where each hole is, where the skin looks there, and one direction across. With them a hair moves with its hole.
  const pores = new Float32Array(12 * count)
  for (let k = 0; k < count; k++) {
    const N = [normal[3 * k], normal[3 * k + 1], normal[3 * k + 2]], side = across([bend[3 * k], bend[3 * k + 1], bend[3 * k + 2]], N) ?? flat.along
    for (let c = 0; c < 3; c++) { pores[12 * k + c] = position[3 * k + c]; pores[12 * k + 4 + c] = N[c]; pores[12 * k + 8 + c] = side[c] }
  }
  const shaded = shade(roots, s), openings = openedBy(openingsOf({...roots, width, depth}), h, k => h.phase[k])
  lap('skin')
  return {
    id: h.id, level: 'far', strands, picture: null, shade: shaded, openings,
    core: {place: new Float32Array(4), normal: new Int8Array(4), at: new Float32Array(2), colour: new Uint8Array(4), index: new Uint16Array(3)},
    body: {...body, flat: flatness},
    plot: {pores, ...flat, tall: h.L, side: h.sideMm},
    stats: {time, ms: performance.now() - started, hairs: standing, shown: standing, metres, generated: standing * n, drawn: standing * n, freeEnds, longest},
  }
}

/** Points between those of the simulation, on a curve that runs through all of them.
 * @equation Catmull-Rom spline; before the first and after the last point the curve goes on straight
 */
function smooth(from, count, steps, pieces) {
  if (pieces === 1) return from
  const n = steps * pieces, out = new Float32Array(3 * (n + 1) * count)
  for (let k = 0; k < count; k++) {
    const a = 3 * (steps + 1) * k, b = 3 * (n + 1) * k
    for (let i = 0; i < steps; i++) for (let c = 0; c < 3; c++) {
      const j = a + 3 * i + c, p1 = from[j], p2 = from[j + 3], p0 = i ? from[j - 3] : 2 * p1 - p2, p3 = i + 2 <= steps ? from[j + 6] : 2 * p2 - p1
      for (let q = 0; q < pieces; q++) {
        const f = q / pieces
        out[b + 3 * (i * pieces + q) + c] = p1 + .5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)))
      }
    }
    for (let c = 0; c < 3; c++) out[b + 3 * n + c] = from[a + 3 * steps + c]
  }
  return out
}

/** How far light gets between the hairs. The hair is counted in small boxes: a box with more of it lets less light through.
 * @equation light dies at the rate pi/4 x width x length of hair in a volume, for hairs in all directions; open = mean of exp(-rate x way) over the directions of the half space over the skin
 * @returns {{open: Float32Array, body: {wide: Float32Array, dark: Float32Array}}} light from all sides at every point, 1 without any hair;
 *   for each height from the skin to the top how much hair light has to pass on its way straight down [none], and how fast it dies there [1/mm]
 */
function lightAmong({points, n, count, lengths, widths, flat: {p, along, over, up}, sideMm, tall}) {
  const total = (n + 1) * count, at = new Float32Array(3 * total), low = [Infinity, Infinity, 0], high = [-Infinity, -Infinity, 1]
  for (let i = 0; i < total; i++) {
    const j = 3 * i, x = points[j] - p[0], y = points[j + 1] - p[1], z = points[j + 2] - p[2]
    at[j] = x * along[0] + y * along[1] + z * along[2]; at[j + 1] = x * over[0] + y * over[1] + z * over[2]; at[j + 2] = x * up[0] + y * up[1] + z * up[2]
    if (!(lengths[floor(i / (n + 1))] > 0)) continue
    for (let c = 0; c < 3; c++) { if (at[j + c] < low[c]) low[c] = at[j + c]; if (at[j + c] > high[c]) high[c] = at[j + c] }
  }
  const open = new Float32Array(total).fill(1), wide = new Float32Array(heights + 1), dark = new Float32Array(heights + 1)
  if (!(low[0] < Infinity)) return {open, body: {wide, dark}}
  const space = high.map((x, c) => max(.5, x - low[c])), size = max(boxes.least, cbrt(space[0] * space[1] * space[2] / boxes.most)), N = space.map(x => ceil(x / size) + 1), [X, Y, Z] = N
  const rate = new Float32Array(X * Y * Z), sum = new Float32Array(X * Y * Z), way = new Float32Array(X * Y * Z)
  // Each short piece of hair is shared out among the eight boxes around its middle.
  const spot = (x, y, z, use) => {
    const a = min(X - 2, floor(x)), b = min(Y - 2, floor(y)), c = min(Z - 2, floor(z)), f = x - a, g = y - b, h = z - c, i = a + X * (b + Y * c)
    use(i, (1 - f) * (1 - g) * (1 - h)); use(i + 1, f * (1 - g) * (1 - h)); use(i + X, (1 - f) * g * (1 - h)); use(i + X + 1, f * g * (1 - h))
    const j = i + X * Y
    use(j, (1 - f) * (1 - g) * h); use(j + 1, f * (1 - g) * h); use(j + X, (1 - f) * g * h); use(j + X + 1, f * g * h)
  }
  for (let k = 0; k < count; k++) {
    if (!(lengths[k] > 0)) continue
    const cover = PI / 4 * widths[k] * lengths[k] / n / size ** 3
    for (let i = 0; i < n; i++) {
      const j = 3 * ((n + 1) * k + i)
      spot((.5 * (at[j] + at[j + 3]) - low[0]) / size, (.5 * (at[j + 1] + at[j + 4]) - low[1]) / size, max(0, (.5 * (at[j + 2] + at[j + 5]) - low[2]) / size), (q, part) => { rate[q] += cover * part })
    }
  }
  for (const {angle, turns, share} of rings) for (let t = 0; t < turns; t++) {
    const around = 2 * PI * (t + .25) / turns
    sweep(rate, N, size, [sin(angle) * cos(around), sin(angle) * sin(around), cos(angle)], way, share / turns, sum)
  }
  for (let i = 0; i < total; i++) {
    const j = 3 * i
    if (!(lengths[floor(i / (n + 1))] > 0)) continue
    let light = 0
    spot((at[j] - low[0]) / size, (at[j + 1] - low[1]) / size, max(0, (at[j + 2] - low[2]) / size), (q, part) => { light += part * sum[q] })
    open[i] = min(1, light)
  }
  // The same as a mean for each height, as if the hair had no gaps.
  const layer = new Float32Array(Z), above = new Float32Array(Z)
  for (let i = 0; i < rate.length; i++) layer[floor(i / (X * Y))] += rate[i] * size * size / (sideMm * sideMm)
  for (let z = Z - 2; z >= 0; z--) above[z] = above[z + 1] + .5 * (layer[z] + layer[z + 1]) * size
  for (let q = 0; q <= heights; q++) {
    const z = min(Z - 1.001, max(0, q / heights * tall - low[2]) / size), a = floor(z), f = z - a
    wide[q] = above[a] + f * (above[a + 1] - above[a]); dark[q] = layer[a] + f * (layer[a + 1] - layer[a])
  }
  return {open, body: {wide, dark}}
}

/** Follows the light from one direction through all boxes, layer by layer from the side where it comes in, and adds what is left of it to `sum`.
 * @param {Float32Array} rate - how fast light dies in each box [1/mm] @param {number[]} N - boxes along each axis @param {number} size - of a box [mm] @param {number[]} to - where the light comes from
 * @param {Float32Array} way - room for as many numbers as there are boxes @param {number} share - weight of this direction @param {Float32Array} sum
 */
function sweep(rate, N, size, to, way, share, sum) {
  const S = [1, N[0], N[0] * N[1]], a = abs(to[2]) >= max(abs(to[0]), abs(to[1])) ? 2 : abs(to[0]) >= abs(to[1]) ? 0 : 1, b = (a + 1) % 3, c = (a + 2) % 3
  const next = to[a] > 0 ? 1 : -1, half = .5 * size / abs(to[a]), x = to[b] / abs(to[a]), y = to[c] / abs(to[a]), xa = floor(x), ya = floor(y), f = x - xa, g = y - ya
  for (let i = next > 0 ? N[a] - 1 : 0, first = true; i >= 0 && i < N[a]; i -= next, first = false) for (let k = 0; k < N[c]; k++) for (let j = 0; j < N[b]; j++) {
    const at = i * S[a] + j * S[b] + k * S[c]
    let before = 0
    if (!first) {
      const from = at + next * S[a] + xa * S[b] + ya * S[c], j0 = j + xa, k0 = k + ya, l = j0 >= 0 && j0 < N[b], r = j0 + 1 >= 0 && j0 + 1 < N[b]
      if (k0 >= 0 && k0 < N[c]) before += (1 - g) * ((l ? (1 - f) * way[from] : 0) + (r ? f * way[from + S[b]] : 0))
      if (k0 + 1 >= 0 && k0 + 1 < N[c]) before += g * ((l ? (1 - f) * way[from + S[c]] : 0) + (r ? f * way[from + S[b] + S[c]] : 0))
    }
    const own = half * rate[at], here = before + own
    sum[at] += share * exp(-here)
    // With the second half of its own box, for the next layer.
    way[at] = here + own
  }
}
