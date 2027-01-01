// The drawing of a grown loc at a chosen level of detail, in the form of lab/section.js.
//
// Every line on screen is a hair of the simulation, at its place and with its
// thickness of today. Nothing is painted. The levels differ in what they leave
// out:
//
//   draft  only the outer shape of the loc, for the first moment
//   far    half of the hairs, each drawn twice as wide
//   near   all of them, as far in as an eye can see from there
//   mid    the same, further in
//   full   all of them down to the middle, with twice as many points and exact numbers
//   core   only the dark inside
//
// From afar a hair is a small part of a pixel wide, so half of them with twice
// the cover give nearly the same picture (stochastic simplification: Cook and
// others, "Stochastic simplification of aggregate detail", 2007). Fewer hairs
// that are wider still make a head look dark and grainy. Which ones are left is
// fixed by their place in the cross section, spread evenly.
//
// The hairs of the body are stored from the middle of the loc to its surface.
// Drawn in this order, the nearer hair lies on top. `body` tells the drawing
// how wide the loc is at every joint and how fast light dies between its hairs.
//
// `stats.hairs` counts what the loc has, `stats.shown` what is drawn, and
// `stats.metres` is the length of all its hairs in a row.
import {openingsOf} from '../scalp/openings.js'
import {scalpOf} from '../scalp/settings.js'
import {Hairs, packHairs, root, wound} from '../strands.js'
import {thickness} from './fibre.js'
import {grownTo, hairsAlong} from './grown.js'
import {angle, cos, rise, sin} from './mathx.js'
import {draw, purposes as P} from './random.js'
import {outline, pieceAt, reachOf} from './shape.js'
import {crossersOf} from './ties.js'
import {bent} from './way.js'

const {PI, ceil, floor, hypot, max, min, round, sqrt} = Math

// `every` = distance of the points along a hair [mm], `slack` = how far the
// drawn line may be from the hair [mm], `share` = part of the hairs, `seen` =
// how deep they are drawn, counted in times that light falls to 37 %, `crossing`
// = a hair that has grown into a loc beside it is drawn there. What
// lies deeper gives less than exp(-2 x seen) of the light of a hair on top,
// because the light has to go in and out again.
export const levels = {
  draft: {shape: true, sides: 14, rings: .8},
  far: {every: .6, slack: .09, share: .5, seen: 1.6, sides: 14, rings: .8},
  near: {every: .5, slack: .05, share: 1, seen: 2, crossing: true, sides: 21, rings: .6},
  mid: {every: .4, slack: .02, share: 1, seen: 3, crossing: true, split: true, sides: 21, rings: .5},
  full: {every: .25, slack: 0, share: 1, seen: Infinity, crossing: true, split: true, exact: true, sides: 28, rings: .4},
  core: {bare: true, sides: 28, rings: .4},
}
// A loc that is longer than this is seen from further away, so from afar even
// fewer hairs do. [mm]
const usualLength = 250
// Pieces of the loc that are drawn only when they are in view.
const pieces = 8
// In full detail each piece is stored in layers, so that the inner ones can be
// left out while the view moves.
const layers = 4
// The first stretch of every hair, over the scalp into the loc, is drawn apart:
// there no hair hides another. [mm along the loc above the place where it begins]
const foot = 3
// Out of a mat the closed body of a loc begins as a cone that gets so much wider on every mm.
const slender = .4
// Steps on the first millimetres of every hair, for the skin: openings and shade.
const first = {steps: 12, mm: 4.8}
// Order in which hairs join in, by their place in the honeycomb of the cross
// section: every quarter and every half is spread evenly.
const turns = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const hairs = new Hairs()

/** Colour of a hair as the drawing wants it: 0 to 255 for red, green, blue, before the drawing darkens them.
 * @source the range of the shades of lab/groom.js, which were matched to photos of 4C hair; a white hair is fifteen times as light
 */
export function ink(seed, who, generation, white) {
  if (white) return [255, 240, 218]
  const a = draw(seed, P.look, who, generation, 31), b = draw(seed, P.look, who, generation, 32), l = 2.8 + 5.4 * a * a + 4.8 * b * b * b
  return [1.04 * l, .84 * l, .73 * l]
}

/** What is known about the look of one hair that `hairsAlong` hands out: who it is, its colour, both sides of it where it is full grown [um], and how far its growth has come.
 * @param {object} x - the hair @param {object} loc @param {object} rows - both as `grownTo` gives them
 */
export function lookOf({hole: k, generation, standing, guest}, loc, rows, {seed}, values) {
  // A hair of this head has the colour that its hole had when it grew, also when it came off and was put back. Hair that was bought has a colour of its own, and its rows know of no white.
  const from = guest?.loc ?? loc, hole = guest ? guest.hole : k, {born, stops, white} = from.clock, grew = from.grewIn(hole), who = grew < 0 ? from.who[hole] : grew
  const {wide, thin} = guest?.rows ?? rows, grown = standing && stops[hole] > born[hole] ? min(1, max(0, (loc.day - born[hole]) / (stops[hole] - born[hole]))) : .5
  return {who, colour: ink(seed, who, generation, generation >= white[hole]), wide: wide[hole], thin: thin[hole], grown}
}
/** Its thickness as a share, and its light, in the distance m from its root end [mm]. */
const thicknessOf = (values, m, grown) => m > values.newHairMm && !values.thinning ? 1 : thickness(values, m, grown)
const lightOf = (seed, who, m) => .86 + .28 * draw(seed, P.look, who, floor(m / 3), 33)

/** The openings of the skin with what is known about each hole: both widths of its hair, and whether that hair grows, rests or has fallen.
 * @param {object} openings - see lab/scalp/openings.js @param {object} records - the roots, see `holesAt` @param {Function} phaseOf - phase of the hair in a hole, as numbered in clock.js
 */
export function openedBy(openings, records, phaseOf) {
  openings.wide.set(records.wide); openings.thin.set(records.thin)
  for (let k = 0; k < openings.count; k++) openings.phase[k] = phaseOf(k)
  return openings
}

/** How fast light dies between the hairs of a loc [1/mm].
 * @equation projected hair per volume = share of hair x width x length / (pi/4 width^2 x length), times pi/4 for hair in all directions = share / width
 */
const dimming = (share, width) => share / width

/** The drawing of one grown loc.
 * @param {object} h - guide of the loc @param {object} s - settings of the case @param {string} level @param {object} o
 * @param {object} o.block - solved hair, see inside.js @param {number} o.count - holes of the section @param {Function} o.shade - `scalpShade` of lab/section.js
 */
export function drawGrown(h, s, level, {block, count, shade}) {
  const plan = levels[level], started = performance.now(), time = {}, joints = h.radii.length - 1
  const {shape: S, loc, records, rows, axes} = grownTo(h, s, count), {values, clock} = loc, {seed} = s
  time.grow = performance.now() - started
  const joint = z => min(joints - .0001, max(0, z / h.L * joints)), deep = plan.exact ? layers : 1
  const pieceOf = plan.split ? z => min(pieces - 1, max(0, floor(z / h.L * pieces))) : () => 0
  const widths = new Float32Array(count), lengths = new Float32Array(count), {steps} = first, roots = new Float32Array(3 * (steps + 1) * count)
  let usual = 0, flat = 0
  for (let k = 0; k < count; k++) {
    for (let i = 0; i <= steps; i++) for (let q = 0; q < 3; q++) roots[3 * ((steps + 1) * k + i) + q] = records.position[3 * k + q]
    widths[k] = sqrt(records.wide[k] * records.thin[k]) / 1000; usual += widths[k] / count; flat += records.thin[k] / records.wide[k] / count
  }
  const body = {...bodyOf(h, S, joints, usual), flat}, way = bent(h.line, h.L, axes.side, axes.out)
  // The strands of a rope leave grooves between them, and a hair in a groove lies as near to the eye as one on a ridge.
  const roped = S.ord.some((o, i) => o > .02 && S.styleAt(i).strands > 1 && !S.styleAt(i).cross)

  hairs.clear()
  const guests = []
  let generated = 0, all = 0, shown = 0, longest = 0, freeEnds = 0, held = 0, length = 0
  const drawn = !plan.bare, share = drawn ? (plan.share < 1 ? plan.share * min(1, max(.12, usualLength / h.L)) : 1) : 0
  if (drawn) {
    const mark = performance.now(), low = S.height + foot, A = new Float64Array(12)
    let outs = new Float32Array(1024), deeps = new Float32Array(1024)
    // The hole decides whether its hairs are drawn from afar. Hairs that grew from it one after another lie behind one another in the
    // loc, so a share of the holes is the same share of the hairs at every height. Between two sixteenths a draw decides.
    const chosen = k => share >= 1 || turns[(S.site[k][0] & 3) * 4 + (S.site[k][1] & 3)] + draw(seed, P.look, loc.who[k], 34) < share * 16
    // A hair that stands in the skin has the number of its hole. One that came out has its number in the list of these hairs, at every level.
    const numbers = new Map()
    loc.fallen.forEach((f, q) => {
      if (!(f.root - f.tip > .5)) return
      numbers.set(q, held++)
      if (!chosen(f.k)) { all++; length += (f.root - f.tip) * (f.old ? 1 : f.speed) }
    })
    // Hairs that cross to a neighbour are drawn once, where they have grown to. A guest gets the next free number.
    const ties = plan.crossing ? crossersOf(h, s, count) : null, fallen = loc.fallen
    if (ties) {
      for (const [q, led] of ties.led) if (!led) { const f = fallen[q]; all++; length += (f.root - f.tip) * (f.old ? 1 : f.speed) }
      ties.guests.forEach((x, i) => { x.name = count + held + i; guests.push({name: x.name, id: x.id, hole: x.hole, generation: x.generation, part: x.part, standing: x.standing}) })
    }
    hairsAlong(h, s, count, {block, every: plan.every, want: chosen, stubs: first.mm, ties}, x => {
      const {hole: k, points, places, count: n, mm, cut, step, standing, generation, guest} = x, name = guest ? guest.name : standing ? k : numbers.get(x.q)
      generated += n - 1; longest = max(longest, mm)
      if (!guest) { all++; length += mm }
      if (standing && !guest) {
        lengths[k] = mm
        for (let i = 0; i <= steps; i++) {
          const at = min(n - 1.001, i * first.mm / steps / step), a = floor(at), f = at - a
          for (let q = 0; q < 3; q++) roots[3 * ((steps + 1) * k + i) + q] = points[3 * a + q] + f * (points[3 * a + 3 + q] - points[3 * a + q])
        }
      }
      if (x.height > .3) freeEnds++
      if (!x.whole) return
      const {who, colour: [r, g, b], wide, thin, grown} = lookOf(x, loc, rows, s, values), thick = !guest && k < count ? widths[k] : sqrt(wide * thin) / 1000
      const add = i => {
        const j = 3 * i, m = cut + (n - 1 - i) * step, w = thick * thicknessOf(values, m, grown), light = lightOf(seed, who, m)
        hairs.add(points[j], points[j + 1], points[j + 2], joint(places[i]), w, min(255, round(r * light)), min(255, round(g * light)), min(255, round(b * light)))
      }
      // The first stretch: from the skin to where the hair has joined the others.
      let at = 0
      if (standing) {
        while (at < n && places[at] < low) at++
        if (at > 1) {
          hairs.reserve(at + 1); hairs.begin(root, 0, name)
          for (let i = 0; i <= min(at, n - 1); i++) add(i)
          hairs.end(); shown++
        }
        if (at >= n - 1) return
      }
      // How far out every point lies: 1 at the surface. And how deep it is for the light.
      if (outs.length < n) { outs = new Float32Array(2 * n); deeps = new Float32Array(2 * n) }
      for (let i = at; i < n; i += 2) {
        const z = places[i], j = 3 * i; way.at(z, A)
        const u = points[j] - A[0], v = points[j + 1] - A[1], w = points[j + 2] - A[2], along = u * A[9] + v * A[10] + w * A[11], out = sqrt(max(0, u * u + v * v + w * w - along * along))
        const q = joint(z), a = floor(q), wide = body.wide[a] + (q - a) * (body.wide[a + 1] - body.wide[a])
        outs[i] = out / max(.2, wide); deeps[i] = wide - out
        if (roped) { const [b, f] = pieceAt(S, z); deeps[i] = wide * outline(S, b, f, angle(u * A[3] + v * A[4] + w * A[5], u * A[6] + v * A[7] + w * A[8])) - out }
        // One also looks into a mat from its end, and from there into the loc as far as its closed body.
        if (body.mat) deeps[i] = z < body.mat ? min(deeps[i], body.mat - z) : out < slender * (z - body.closed) ? deeps[i] : 0
        deeps[i] *= body.dark[a]
        if (i > at) { outs[i - 1] = .5 * (outs[i - 2] + outs[i]); deeps[i - 1] = .5 * (deeps[i - 2] + deeps[i]) }
      }
      if ((n - 1 - at) & 1) { outs[n - 1] = outs[n - 2]; deeps[n - 1] = deeps[n - 2] }
      // Every stretch that can be seen is drawn as a piece of its own, a little longer than it is seen.
      const kind = standing ? root : wound
      let some = false
      for (let from = at; from < n - 1;) {
        while (from < n && deeps[from] > plan.seen) from++
        if (from >= n) break
        let to = from, last = from
        while (++to < n && to - last < 5) if (deeps[to] <= plan.seen) last = to
        const begin = max(at, from - 1), end = min(n - 1, last + 1)
        let sum = 0
        for (let i = begin; i <= end; i++) sum += outs[i]
        const rank = min(255, round(sum / (end - begin + 1) * 170)), layer = 1 + (deep > 1 ? rank < 85 ? 0 : rank < 119 ? 1 : rank < 144 ? 2 : 3 : 0)
        hairs.reserve(end - begin + 2 * pieces + 2)
        let piece = pieceOf(places[begin])
        hairs.begin(kind, piece * deep + layer, name, rank)
        for (let i = begin; i <= end; i++) {
          const here = pieceOf(places[i])
          if (here !== piece) { add(i); hairs.end(); piece = here; hairs.begin(kind, piece * deep + layer, name, rank) }
          add(i)
        }
        hairs.end(); some = true
        from = last + 1
      }
      if (some && (!standing || at <= 1)) shown++
    })
    time.hairs = performance.now() - mark
  }
  if (drawn) body.spread = spreadOf(hairs, way, joints, h.L)
  let mark = performance.now()
  const strands = packHairs(hairs, joints, {slack: plan.slack, exact: plan.exact, batches: 1 + deep * (plan.split ? pieces : 1), flattened: true})
  strands.share = share || 1; strands.layers = deep
  time.pack = performance.now() - mark; mark = performance.now()
  const core = tube(h, S, way, plan, joint, body.closed)
  time.core = performance.now() - mark
  const {normal: normals} = records
  return {
    // Hairs of the locs beside it that are drawn here, with the number that they have in this drawing.
    id: h.id, level, strands, core, body, guests, picture: null,
    shade: drawn ? shade({points: roots, stride: 3, steps, count, normals, widths, lengths}, s) : null,
    // A first look at the shape of the loc has no hairs, so it cannot tell where they stand in the skin.
    openings: drawn ? openedBy(openingsOf({points: roots, stride: 3, steps, count, normals, widths, lengths, width: s.width, depth: s.depth}), records, k => clock.phase(k)) : null,
    stats: {time, ms: performance.now() - started, hairs: all, shown, metres: drawn ? length / 1000 : undefined, generated, drawn: strands.points - strands.hairs, freeEnds, longest, day: loc.day},
  }
}

/** Every hair of a grown loc where a cut goes through it, also those that lie too deep to be drawn: twelve numbers for each place where a hair
 * runs through a cut. Its place and its way there in head axes, its long and its short side [mm], which way its long side looks, and its colour
 * from 0 to 255.
 * @param {object} h - guide of the loc @param {object} s - settings of the case @param {number[]} heights - places of the cuts along the loc [mm] @param {object} o - `block` and `count` as for `drawGrown`
 * @equation between two points of a hair, by the share of the way between their heights
 * @limits which way the long side looks is drawn by chance: nothing in the simulation holds it
 */
export function endsAt(h, s, heights, {block, count}) {
  const {loc, rows} = grownTo(h, s, count), {values} = loc, {seed} = s, out = heights.map(() => [])
  hairsAlong(h, s, count, {block, every: levels.full.every, want: () => true, stubs: first.mm, ties: crossersOf(h, s, count)}, x => {
    if (!x.whole) return
    const {points: p, places, count: n, cut, step, generation} = x
    let look = null
    heights.forEach((z, q) => {
      for (let i = 0; i < n - 1; i++) {
        if (places[i] < z === places[i + 1] < z) continue
        const f = (z - places[i]) / (places[i + 1] - places[i]), j = 3 * i, m = cut + (n - 1 - i - f) * step
        const {who, colour, wide, thin, grown} = look ??= lookOf(x, loc, rows, s, values), part = thicknessOf(values, m, grown), light = lightOf(seed, who, m), way = [0, 1, 2].map(c => p[j + 3 + c] - p[j + c]), long = hypot(...way) || 1
        out[q].push(...way.map((w, c) => p[j + c] + f * w), ...way.map(w => w / long), wide / 1000 * part, thin / 1000 * part, PI * draw(seed, P.look, who, generation, 35), ...colour.map(c => min(255, c * light)))
      }
    })
  })
  return out.map(list => Float32Array.from(list))
}

/** A first look at the shape of a grown loc, from its guide alone. The loc itself doesn't have to be grown here for it, so a whole head can stand at once.
 * It is round and as wide as all its hair drawn in. The next level has its true outline.
 * @param {object} h - guide of the loc @param {object} s - settings of the case
 */
export function sketchGrown(h, s) {
  const started = performance.now(), plan = levels.draft, joints = h.radii.length - 1, n = max(3, ceil(h.L / plan.rings)), heights = new Float64Array(n + 1), wide = new Float64Array(n), even = new Float64Array(n + 1)
  for (let i = 0; i <= n; i++) heights[i] = h.L * (1 - i / n)
  for (let i = 0; i < n; i++) {
    // Up to its first joint the guide is thin, because it turns there. The hair that comes together there is not.
    const q = max(1, (n - i - .5) / n * joints), a = min(joints - 1, floor(q))
    wide[i] = 2 * (h.radii[a] + (q - a) * (h.radii[a + 1] - h.radii[a]))
  }
  const S = {n, s: heights, wide, ord: even, height: 0, styleAt: () => plan}, {hairWide, hairThin} = scalpOf(s), dark = Float32Array.from({length: joints + 1}, (_, q) => dimming(h.inside?.packing[q] ?? .3, sqrt(hairWide * hairThin) / 1000))
  const body = {wide: Float32Array.from(h.radii), dark, ahead: Float32Array.from(h.radii, (_, q) => h.L * (1 - q / joints)), full: dark.map(x => min(1, x)), mat: 0, closed: 0, flat: hairThin / hairWide}
  const [x, y, z] = h.n, across = Math.abs(z) < .9 ? [y, -x, 0] : [0, z, -y], l = hypot(...across)
  const core = tube(h, S, bent(h.line, h.L, across.map(a => a / l), h.n), plan, at => min(joints - .0001, max(0, at / h.L * joints)), 0)
  hairs.clear()
  return {
    id: h.id, level: 'draft', strands: {...packHairs(hairs, joints, {batches: 1, flattened: true}), share: 1, layers: 1}, core, body, guests: [], picture: null, shade: null, openings: null,
    stats: {time: {}, ms: performance.now() - started, hairs: 0, shown: 0, metres: undefined, generated: 0, drawn: 0, freeEnds: 0, longest: 0, day: s.ageDays ?? 0},
  }
}

/** Where the drawn hairs lie around every joint of the guide, for a view that holds all of them: roots that nobody separates spread far to the sides.
 * Six numbers for each joint [mm], along x, y and z: from the joint to their middle, and how far they reach from there on both sides.
 * @equation reach = 2.2 standard deviations, which is 1.1 times the radius of an evenly filled round loc. Single hairs that stand off hardly count.
 */
function spreadOf({points, point}, way, joints, L) {
  const sums = new Float64Array(7 * (joints + 1)), out = new Float32Array(6 * (joints + 1)), A = new Float64Array(12)
  for (let i = 0; i < points; i += 3) {
    const p = 4 * i, q = 7 * min(joints, round(point[p + 3]))
    sums[q]++
    for (let c = 0; c < 3; c++) { sums[q + 1 + c] += point[p + c]; sums[q + 4 + c] += point[p + c] ** 2 }
  }
  for (let j = 0; j <= joints; j++) {
    const n = sums[7 * j]
    if (!n) continue
    way.at(j / joints * L, A)
    for (let c = 0; c < 3; c++) { const mean = sums[7 * j + 1 + c] / n; out[6 * j + c] = mean - A[c]; out[6 * j + 3 + c] = 2.2 * sqrt(max(0, sums[7 * j + 4 + c] / n - mean * mean)) }
  }
  return out
}

// In a plait every strand comes to the surface again and again, so light reaches nearly all of its hairs.
const open = .85
/** Share of the hairs that lie in a flat plait at a piece of the loc, see `acrossIn` in shape.js. */
const wovenAt = (S, j) => { const o = max(0, min(1, S.ord[j])); return S.styleAt(j).cross ? o * o * (3 - 2 * o) : 0 }

/** Half width of the loc at every joint of its guide [mm], how fast light dies in it [1/mm], and how far it is from there along the loc to the
 * end of the mat or of the loc [mm]. Over the scalp, where the hairs only come together, light does not die. `full` = 1 where a hair has others
 * on all sides, 0 on the bare skin. `mat` = end of the mat over the skin, `closed` = from where on nobody looks into the loc from there [mm].
 */
function bodyOf(h, S, joints, width) {
  const wide = new Float32Array(joints + 1), dark = new Float32Array(joints + 1), ahead = new Float32Array(joints + 1), full = new Float32Array(joints + 1), [mat, closed] = matOf(S, width), reach = reachOf(h)
  let i = S.n
  for (let q = 0; q <= joints; q++) {
    const z = q / joints * h.L
    while (i > 0 && S.s[i - 1] < z) i--
    // In a mat the hair stands over its own holes, as close at the skin as further up.
    const j = max(0, min(S.n - 1, i - 1)), begun = z < mat ? 1 : min(1, z / max(.5, S.height))
    wide[q] = (z < S.height ? S.base : S.wide[j] / 2) * reach(z)
    dark[q] = dimming(S.pack[z < S.height ? S.held : j], width) * begun * begun * (1 - open * wovenAt(S, j))
    ahead[q] = (z < mat ? mat : h.L) - z; full[q] = z < mat ? 1 : min(1, dark[q])
  }
  return {wide, dark, ahead, full, mat, closed}
}

/** Where a loc comes out of the mat that it forms with its neighbours, as heights over the skin [mm]: [end of the mat, place from which on no light
 * from there gets any further], zeros without a mat. Its end: see `matOf` in shape.js.
 */
function matOf(S, width) {
  if (!S.mat) return [0, 0]
  // e^-3: one twentieth is left.
  let lost = 0, dark = S.mat
  for (let i = pieceAt(S, S.mat)[0]; i >= 0 && lost < 3; i--) { lost += dimming(S.pack[i], width) * (S.s[i] - dark); dark = S.s[i] }
  return [S.mat, dark]
}

/** Half width of what fills the inside of a loc [mm], ring by ring from the skin on, before the loc begins and ends. It reaches as far as no eye gets, and
 * where few hairs or loose hairs lie one sees through them, so nothing closed may stand there. Beside such an open place, and where the loc comes out
 * of a mat (`start`), it grows only as a slender cone, because one looks in from there too. The strands of a plait pass through its middle, so there is
 * nothing to fill.
 */
export function fillOf(S, rings, L, start) {
  const fill = new Float64Array(rings), step = L / (rings - 1)
  for (let r = 0, i = S.n; r < rings; r++) {
    const z = r * step
    while (i > 0 && S.s[i - 1] < z) i--
    const j = max(0, min(S.n - 1, i - 1)), o = max(0, min(1, S.ord[j])), wide = z < S.height ? S.base * 2 : S.wide[j]
    fill[r] = wide / 2 * ((1 - o) * .68 + o * (S.styleAt(j).strands > 1 ? .35 : .5)) * rise(S.loc.hairs[j], 40, 250) * rise(S.pack[j], .03, .1) * (1 - wovenAt(S, j))
    if (start) fill[r] = min(fill[r], max(0, slender * (z - start)))
    if (r) fill[r] = min(fill[r], fill[r - 1] + slender * step)
  }
  for (let r = rings - 2; r >= 0; r--) fill[r] = min(fill[r], fill[r + 1] + slender * step)
  return fill
}

/** The closed body under the hairs. In a draft it is as wide as the loc. Under drawn hairs it only fills what no eye reaches, and the
 * fourth number of its colour says how much narrower it is, so that the shadow of the loc keeps its full width.
 */
function tube(h, S, way, plan, joint, start) {
  const rings = max(3, ceil(h.L / plan.rings) + 1), {sides} = plan, total = rings * (sides + 1)
  const place = new Float32Array(4 * total), normal = new Int8Array(4 * total), at = new Float32Array(2 * total), colour = new Uint8Array(4 * total)
  const index = new (total > 65535 ? Uint32Array : Uint16Array)(6 * sides * (rings - 1)), flat = new Float32Array(3 * total), A = new Float64Array(12), reach = reachOf(h)
  const fill = plan.shape ? null : fillOf(S, rings, h.L, start)
  let i = S.n, e = 0, t = 0
  for (let r = 0; r < rings; r++) {
    const z = min(h.L, r * h.L / (rings - 1))
    while (i > 0 && S.s[i - 1] < z) i--
    const j = max(0, min(S.n - 1, i - 1)), span = S.s[j] - S.s[j + 1], f = span > 1e-9 ? 1 - (z - S.s[j + 1]) / span : 0
    const wide = z < S.height ? S.base * 2 : S.wide[j]
    // Below the place where the loc begins, only a thin stem: the hairs that come together there are drawn one by one.
    const stem = plan.shape ? 1 : z < S.height ? .35 * z / max(.01, S.height) : 1, tip = min(1, (plan.shape ? .25 : 0) + (h.L - z) / max(.5, wide))
    // Kept in the same steps as in the colour below. What is under a tenth is not drawn, but its direction is still known to the shadow.
    const inside = plan.shape ? 1 : max(4, round(255 * fill[r] / max(.01, wide / 2))) / 255, R = wide / 2 * inside * stem * tip * reach(z)
    way.at(z, A)
    for (let q = 0; q <= sides; q++, t++) {
      const a = 2 * PI * q / sides, ca = cos(a), sa = sin(a), rr = R * outline(S, j, f, a)
      for (let c = 0; c < 3; c++) { place[4 * t + c] = A[c] + rr * (ca * A[3 + c] + sa * A[6 + c]); flat[3 * t + c] = ca * A[3 + c] + sa * A[6 + c] }
      place[4 * t + 3] = joint(z); at[2 * t] = q / sides; at[2 * t + 1] = z / h.L
      colour[4 * t] = colour[4 * t + 1] = colour[4 * t + 2] = plan.shape ? 110 : 80; colour[4 * t + 3] = round(255 * inside)
      if (r && q) { const w = sides + 1; index[e++] = t - w - 1; index[e++] = t - w; index[e++] = t; index[e++] = t - w - 1; index[e++] = t; index[e++] = t - 1 }
    }
  }
  // Normals from the real surface, so that the ridges of a rope show in the light.
  const n = new Float32Array(3 * total)
  for (let q = 0; q < e; q += 3) {
    const a = 4 * index[q], b = 4 * index[q + 1], c = 4 * index[q + 2]
    const ux = place[b] - place[a], uy = place[b + 1] - place[a + 1], uz = place[b + 2] - place[a + 2], wx = place[c] - place[a], wy = place[c + 1] - place[a + 1], wz = place[c + 2] - place[a + 2]
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx
    for (let k = q; k < q + 3; k++) { const p = 3 * index[k]; n[p] += x; n[p + 1] += y; n[p + 2] += z }
  }
  for (let r = 0; r < rings; r++) { const a = 3 * r * (sides + 1), b = a + 3 * sides; for (let c = 0; c < 3; c++) n[a + c] = n[b + c] = n[a + c] + n[b + c] }
  for (let k = 0; k < total; k++) {
    let x = n[3 * k], y = n[3 * k + 1], z = n[3 * k + 2], l = hypot(x, y, z)
    if (!(l > 1e-9)) { x = flat[3 * k]; y = flat[3 * k + 1]; z = flat[3 * k + 2]; l = 1 }
    const side = x * flat[3 * k] + y * flat[3 * k + 1] + z * flat[3 * k + 2] < 0 ? -127 : 127
    normal[4 * k] = round(side * x / l); normal[4 * k + 1] = round(side * y / l); normal[4 * k + 2] = round(side * z / l)
  }
  return {place, normal, at, colour, index}
}
