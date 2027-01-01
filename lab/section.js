// The drawing of one loc at a chosen level of detail, as plain buffers.
//
//   draft  the shape of the loc without single hairs, for the first look and
//          while a setting is dragged
//   far    every hair from the scalp, with points left out where the line is
//          straight enough, and the wound surface of the loc as a picture on it
//   near   the wound and loose hairs one by one too, for a sharp screen
//   mid    the same with more points, for a loc that fills a larger part of the
//          view, in pieces that are drawn only when in view
//   full   every hair with every generated point, for close-ups and pictures
//   core   the packed inside of a full drawing alone
//
// All levels come from the same generator and random draws. A lighter level
// leaves points out, it never moves a hair. Only the draft leaves hairs out.
import {coreOf, looseHairs, openEnds, outline, rng, shaftOf} from './hair-geometry.js'
import {footprint} from './follicles.js'
import {rootedFibres} from './groom.js'
import {openingBuffers, openingsOf} from './scalp/openings.js'
import {woundCount, woundHairs, woundRadius, woundWidth} from './winding.js'
import {Hairs, loose, packHairs, root, wound} from './strands.js'
import {drawGrown, endsAt, sketchGrown} from './hair/drawing.js'
import {on as grown} from './hair/grown.js'
import {loadedInside} from './hair/inside.js'
import {valuesOf} from './hair/settings.js'
import {drawSquare} from './square-drawing.js'

const {abs, atan2, ceil, cos, exp, floor, max, min, round, sin, sqrt, PI} = Math

export const levels = {
  draft: {shape: true, sides: 14, rings: .66},
  far: {slack: .08, rows: .44, across: 128, sides: 14, rings: .66},
  near: {slack: .10, strands: true, wider: .05, sides: 21, rings: .44},
  mid: {slack: .02, strands: true, split: true, sides: 21, rings: .44},
  full: {slack: 0, strands: true, split: true, exact: true},
  core: {bare: true, exact: true},
}
// The length of a loc is cut into pieces for the levels with `split`.
export const pieces = 8
const looseWidth = .064
const hairs = new Hairs()

// ---- Hairs -------------------------------------------------------------------

function moveRoots(g, paths) {
  const p = g.attributes.position.array
  if (p.length !== 2 * paths.length) throw Error('This pose belongs to other hairs.')
  for (let i = 0; i < paths.length; i += 3) for (let k = 0; k < 3; k++) p[2 * i + k] = p[2 * i + 3 + k] = paths[i + k]
}
function addRoots(g) {
  const {N, hairs: count} = g.userData, p = g.attributes.position.array, flow = g.attributes.flow.array
  const tone = g.attributes.color.array, joint = g.attributes.labIndex.array
  for (let k = 0; k < count; k++) {
    hairs.reserve(N + 1)
    hairs.begin(root, 0, k)
    for (let i = 0; i <= N; i++) {
      // Both sides of the generated ribbon share a centre. Take one. It holds
      // half of the hair's thickness, everything here uses the whole.
      const v = 2 * (k * (N + 1) + i)
      hairs.add(p[3 * v], p[3 * v + 1], p[3 * v + 2], joint[2 * v], 2 * abs(flow[4 * v + 3]), tone[3 * v], tone[3 * v + 1], tone[3 * v + 2])
    }
    hairs.end()
  }
}

// Loose hairs keep one shade and one width over their length. `batchOf` puts
// them with the piece of the loc that they hang on. They are counted in the
// order in which they are made, like in surfaceOf of lab/scalp/surface.js.
function addLoose(shaft, batchOf) {
  const hi = shaft.h.radii.length - 1
  let r = 0, g = 0, b = 0, batch = -1, steps = 0, number = -1
  const path = {
    start(shade) {
      number++
      if (batch >= 0) hairs.end()
      r = min(255, round(shade * 255)); g = min(255, round(shade * .81 * 255)); b = min(255, round(shade * .7 * 255))
      batch = -1
      hairs.reserve(2 * (shaft.n + 70))
    },
    to(x, y, z, t) {
      const joint = min(hi - .0001, max(0, t * hi)), here = batchOf(joint)
      if (batch < 0) { batch = here; hairs.begin(loose, batch, number) }
      else if (here !== batch && ++steps > 80) {
        // A hair along the whole loc continues in the next piece.
        hairs.add(x, y, z, joint, looseWidth, r, g, b); hairs.end()
        batch = here; hairs.begin(loose, batch, number); steps = 0
      }
      hairs.add(x, y, z, joint, looseWidth, r, g, b)
    },
  }
  looseHairs(shaft, path)
  openEnds(shaft, path)
  if (batch >= 0) hairs.end()
}

function addWound(shaft, batchOf) {
  const {h, s, n, frames, phase, swirl, joint} = shaft
  const {hairs: list, places} = woundHairs(h, s, frames, phase, rng(h.seed ^ 0x7931)), turned = Float64Array.from(places, swirl)
  const joints = frames.map((_, f) => min(f / n * (h.line.length - 1), h.line.length - 1.0001)), batches = joints.map(batchOf)
  list.forEach((hair, number) => {
    hairs.reserve(n + 1 + 2 * pieces)
    let batch = -1
    for (let f = 0; f <= n; f++) {
      const {center, u, v, r, x: dist} = frames[f], x = places[f], a = hair.angle(f)
      const radius = woundRadius(hair, s, phase, turned[f], x, r, a), A = radius * cos(a), B = radius * sin(a)
      const tint = hair.shade * hair.tone(f, a), width = 2 * woundWidth(hair, h, s, dist, r)
      const px = center.x + A * u.x + B * v.x, py = center.y + A * u.y + B * v.y, pz = center.z + A * u.z + B * v.z
      const cr = round(tint), cg = round(tint * .86), cb = round(tint * .78)
      if (batches[f] !== batch) {
        if (batch >= 0) { hairs.add(px, py, pz, joints[f], width, cr, cg, cb); hairs.end() }
        batch = batches[f]; hairs.begin(wound, batch, number)
      }
      hairs.add(px, py, pz, joints[f], width, cr, cg, cb)
    }
    hairs.end()
  })
}

// ---- The core ----------------------------------------------------------------

// The wound surface hairs as a picture that wraps around the core: how much of
// each spot they cover, their shade and the direction in which they lie.
let paint = new Float32Array(1 << 18)
function woundPicture(shaft, {rows: height, across}) {
  const {h, s, n, phase} = shaft, step = max(1, round(height * n / h.L), ceil(n / 2047)), rows = floor(n / step) + 1
  const frames = Array.from({length: rows}, (_, k) => shaft.frames[k * step])
  const {hairs: list} = woundHairs(h, s, frames, phase, rng(h.seed ^ 0x7931))
  const size = rows * across, last = across - 1, along = step * h.L / n
  if (paint.length < 3 * size) paint = new Float32Array(3 * size)
  const shade = paint.subarray(0, size).fill(0), lay = paint.subarray(size, 2 * size).fill(0), clear = paint.subarray(2 * size, 3 * size).fill(1)
  const angle = new Float64Array(rows), texels = across / (2 * PI)
  // The first hairs start where the loose ones have gathered.
  let first = 0
  const early = {rad: 1, start: 0}
  while (first < rows && !(woundWidth(early, h, s, frames[first].x, frames[first].r) > 0)) first++
  for (const hair of list) {
    for (let k = max(0, first - 1); k < rows; k++) angle[k] = hair.angle(k)
    for (let k = first; k < rows; k++) {
      const {r, x: dist} = frames[k], width = woundWidth(hair, h, s, dist, r)
      if (!(width > 0)) continue
      const up = k + 1 < rows ? k + 1 : k, down = k > 0 ? k - 1 : k, turn = (angle[up] - angle[down]) / (up - down || 1), side = r * turn
      const spread = max(1, abs(turn) * texels), cover = 2 * width * sqrt(along * along + side * side) * texels / (along * r * spread)
      const tint = hair.shade * hair.tone(k, angle[k]), lean = atan2(side, along)
      const from = angle[k] * texels - spread / 2, to = from + spread, row = k * across
      for (let c = floor(from); c < to; c++) {
        // The part of this texel that the hair crosses.
        const part = cover * ((c + 1 < to ? c + 1 : to) - (c > from ? c : from)), a = part < 1 ? part : 1, i = row + (c & last)
        shade[i] += (tint - shade[i]) * a; lay[i] += (lean - lay[i]) * a; clear[i] *= 1 - a
      }
    }
  }
  const data = new Uint8Array(4 * size)
  for (let i = 0, k = 0; i < size; i++, k += 4) {
    const cover = 1 - clear[i]
    // `shade` and `lay` already carry the coverage they were painted with.
    data[k] = min(255, shade[i] * 16 + .5)
    data[k + 1] = min(255, max(0, (lay[i] / PI + .5 * cover) * 255 + .5))
    data[k + 2] = cover * 255 + .5
    data[k + 3] = 255
  }
  return {data, width: across, height: rows, end: (rows - 1) * step / n}
}

// A tube with fewer rings and sides. It is as wide as the wound hairs when their
// picture is painted on it, and stays under them when they are drawn. `wider`, in
// mm, makes up for lines with few points, which cut the corners of a round loc.
// In a draft it also fills the space where the root hairs gather.
function lightCore(shaft, {sides, rings: spacing, strands, shape, wider = 0}) {
  const {h, n, frames, tone, joint} = shaft, radius = shape ? gathering(shaft) : f => frames[f].r, step = max(1, round(spacing * n / h.L)), rings = ceil(n / step) + 1, total = rings * (sides + 1)
  const place = new Float32Array(4 * total), normal = new Int8Array(4 * total), at = new Float32Array(2 * total), colour = new Uint8Array(4 * total)
  const index = new (total > 65535 ? Uint32Array : Uint16Array)(6 * sides * (rings - 1)), [lift, hair] = strands ? [0, wider] : [.06, .2]
  // A circle with few corners looks narrower than it is.
  const full = strands ? 1 : PI / sides / sin(PI / sides)
  let v = 0, e = 0
  for (let k = 0; k < rings; k++) {
    const f = min(n, k * step), {center, u, v: w, x: dist, material: x} = frames[f], r = radius(f), up = min(n, f + step), down = max(0, f - step)
    const slope = (radius(up) - radius(down)) / max(1e-3, frames[up].x - frames[down].x)
    const level = min(255, round(tone * min(1, .55 + dist / 42) * 160))
    for (let i = 0; i <= sides; i++, v++) {
      const a = i / sides * 2 * PI, c = cos(a), d = sin(a), q = (r * (outline(shaft, x, a) + lift) + hair * min(1, r / .77)) * full
      place[4 * v] = center.x + q * (c * u.x + d * w.x); place[4 * v + 1] = center.y + q * (c * u.y + d * w.y)
      place[4 * v + 2] = center.z + q * (c * u.z + d * w.z); place[4 * v + 3] = joint(f)
      const t = frames[f].w, nx = c * u.x + d * w.x - slope * t.x, ny = c * u.y + d * w.y - slope * t.y, nz = c * u.z + d * w.z - slope * t.z
      const m = 127 / (sqrt(nx * nx + ny * ny + nz * nz) || 1)
      normal[4 * v] = round(nx * m); normal[4 * v + 1] = round(ny * m); normal[4 * v + 2] = round(nz * m)
      at[2 * v] = i / sides; at[2 * v + 1] = f / n
      colour[4 * v] = colour[4 * v + 1] = colour[4 * v + 2] = level; colour[4 * v + 3] = 255
      if (k && i) {
        const z = sides + 1
        index[e++] = v - z - 1; index[e++] = v - z; index[e++] = v
        index[e++] = v - z - 1; index[e++] = v; index[e++] = v - 1
      }
    }
  }
  return {place, normal, at, colour, index}
}

// Radius of the bundle from the pores, over the neck, to the packed core.
function gathering({h, s, frames}) {
  const {area} = footprint(h, s), foot = .62 * sqrt(area / PI), length = max(4, s.growth)
  return f => {
    const {r, x} = frames[f], t = min(1, x / length), fan = (1 - t) * (1 - t)
    return max(r, .80 * h.r + max(0, foot - .80 * h.r) * fan) * (t < 1 || r > .5 * h.r ? 1 : r / (.5 * h.r))
  }
}

// The core with every generated vertex.
function fullCore(shaft) {
  const g = coreOf(shaft, 0), p = g.attributes.position.array, na = g.attributes.normal.array, joint = g.attributes.labIndex.array
  const uv = g.attributes.uv.array, c = g.attributes.color.array, total = p.length / 3, {n, phase, frames} = shaft, sides = total / (n + 1) - 1
  const place = new Float32Array(4 * total), normal = new Int8Array(4 * total), at = new Float32Array(2 * total), colour = new Uint8Array(4 * total)
  for (let i = 0; i < total; i++) {
    const ring = floor(i / (sides + 1))
    for (let k = 0; k < 3; k++) { place[4 * i + k] = p[3 * i + k]; normal[4 * i + k] = round(na[3 * i + k] * 127) }
    place[4 * i + 3] = joint[2 * i]
    at[2 * i] = uv[2 * i] + (.012 * frames[ring].material + phase) / (2 * PI); at[2 * i + 1] = ring / n
    colour[4 * i] = colour[4 * i + 1] = colour[4 * i + 2] = min(255, round(c[3 * i] * 160)); colour[4 * i + 3] = 255
  }
  const index = g.index.array
  return {place, normal, at, colour, index: total > 65535 ? Uint32Array.from(index) : Uint16Array.from(index)}
}

// ---- Shade on the scalp ----------------------------------------------------

// How much hair lies close over each spot of the scalp, in the head's own
// angular coordinates. The first few millimetres of every hair count.
export const shadeSize = 2048
let spots = new Float64Array(1 << 16)
function scalpShade({points: p, stride, steps: N, count, normals: follicles, widths: diameters, lengths = null}, s) {
  const size = shadeSize
  const wx = 1 / s.width, wy = 1 / s.depth
  let left = size, top = size, right = -1, bottom = -1, found = 0
  for (let k = 0; k < count; k++) {
    if (lengths && !(lengths[k] > 0)) continue
    const offset = stride * k * (N + 1), x0 = p[offset], y0 = p[offset + 1], z0 = p[offset + 2]
    const nx = follicles[3 * k], ny = follicles[3 * k + 1], nz = follicles[3 * k + 2]
    let arc = 0
    if (spots.length < found + 5 * N) { const more = new Float64Array(2 * spots.length + 5 * N); more.set(spots); spots = more }
    for (let i = 1; i <= N && arc < 4.4; i++) {
      const j = offset + stride * i, dx = p[j] - p[j - stride], dy = p[j + 1] - p[j + 1 - stride], dz = p[j + 2] - p[j + 2 - stride]
      const length = sqrt(dx * dx + dy * dy + dz * dz), px = p[j] - .5 * dx, py = p[j + 1] - .5 * dy, pz = p[j + 2] - .5 * dz
      const height = max(0, (px - x0) * nx + (py - y0) * ny + (pz - z0) * nz)
      const x = px * wx, y = (py - 8) * wy, z = pz - 53, R = sqrt(y * y + z * z)
      const u = (atan2(x, R) + 1.5) * (size / 3) - .5, v = (atan2(y, z) + 1.25) * (size / 3.6) - .5, x1 = floor(u), y1 = floor(v)
      if (x1 < 0 || x1 >= size - 1 || y1 < 0 || y1 >= size - 1) break
      left = min(left, x1); right = max(right, x1 + 1); top = min(top, y1); bottom = max(bottom, y1 + 1)
      const area = 10.8 / (size * size) * R * sqrt(x * x + R * R) / (wx * wy)
      spots[found++] = u - x1; spots[found++] = v - y1; spots[found++] = x1; spots[found++] = y1
      spots[found++] = diameters[k] * min(length, 4.4 - arc) * exp(-height / 1.23) * max(0, 1 - arc / 4.4) / max(.003, area)
      arc += length
    }
  }
  if (right < 0) return null
  const width = right - left + 1, height = bottom - top + 1, data = new Float32Array(width * height)
  for (let i = 0; i < found; i += 5) {
    const f = spots[i], t = spots[i + 1], j = (spots[i + 3] - top) * width + spots[i + 2] - left, value = spots[i + 4]
    data[j] += value * (1 - f) * (1 - t); data[j + 1] += value * f * (1 - t)
    data[j + width] += value * (1 - f) * t; data[j + width + 1] += value * f * t
  }
  return {left, top, width, height, data}
}

// ---- All together --------------------------------------------------------------

/** All hairs of a loc of the growth engine where it is cut through, see `endsAt` in lab/hair/drawing.js. Its solved blocks have to be loaded before.
 * @param {any} h @param {any} s @param {number[]} heights */
export const endsOf = (h, s, heights) => endsAt(h, s, heights, {block: loadedInside(valuesOf(s)), count: footprint(h, s).hairs})

/** `paths` puts the root hairs somewhere else, for a pose that another solver
 * worked out: the centre line of every hair, three numbers for each point.
 * @param {any} h @param {any} s @param {import('../src/sim/protocol').Level} level @param {Float32Array | null} paths */
export function buildSection(h, s, level, paths = null) {
  // A square of scalp with single hairs has one drawing for all distances.
  if (h.plot) return drawSquare(h, s, scalpShade)
  // Locs of the growth engine are drawn from their own hairs. Their solved blocks have to be loaded before, see lab/hair/inside.js.
  if (grown(s)) return level === 'draft' ? sketchGrown(h, s) : drawGrown(h, s, level, {block: loadedInside(valuesOf(s)), count: footprint(h, s).hairs, shade: scalpShade})
  const plan = levels[level], started = performance.now(), time = {}
  let mark = started
  const lap = name => { const now = performance.now(); time[name] = now - mark; mark = now }
  const shaft = shaftOf(h, s), joints = h.radii.length - 1
  lap('shaft')
  hairs.clear()
  const g = plan.shape || plan.bare ? null : rootedFibres(h, {...shaft.s, row: 0}, shaft.curve, rng(h.seed ^ 0x6fd8ab))
  if (g && paths) moveRoots(g, paths)
  lap('roots')
  const split = plan.split ? 1 + pieces : 1, batchOf = plan.split ? joint => 1 + min(pieces - 1, floor(joint / joints * pieces)) : () => 0
  if (g) {
    addRoots(g)
    if (plan.strands) addWound(shaft, batchOf)
    addLoose(shaft, batchOf)
  }
  lap('hairs')
  // The points of full detail, also those of wound hairs that are only painted.
  const generated = hairs.points - hairs.count + (g && !plan.strands ? woundCount(h) * shaft.n : 0)
  const strands = packHairs(hairs, joints, {slack: plan.slack, exact: plan.exact, batches: split})
  lap('pack')
  const core = plan.exact ? fullCore(shaft) : lightCore(shaft, plan), picture = plan.rows ? woundPicture(shaft, plan) : null
  lap('core')
  const shade = g && s.coherentRoots && s.arealRoots
    ? scalpShade({points: g.attributes.position.array, stride: 6, steps: g.userData.N, count: g.userData.hairs, normals: g.userData.follicles, widths: g.userData.diameters}, s) : null
  lap('shade')
  const {hairs: count = 0, lengths, freeEnds = 0} = g?.userData ?? {}
  // Where every root hair comes out of the skin. Without real roots the drawing starts a little under it.
  const openings = g ? openingsOf({points: g.attributes.position.array, stride: 6, steps: g.userData.N, count, normals: g.userData.follicles, widths: g.userData.diameters,
    lengths: s.arealRoots ? lengths : null, sunk: s.arealRoots ? 0 : .16, width: s.width, depth: s.depth}) : null
  return {
    id: h.id, level, strands, core, picture, shade, openings,
    stats: {time, ms: performance.now() - started, hairs: count, generated, drawn: strands.points - strands.hairs, freeEnds,
      longest: g && s.arealRoots ? lengths.reduce((a, b) => max(a, b), 0) : 0},
  }
}

// Every buffer of a finished section, to hand it over without a copy.
export function buffersOf(section) {
  const {strands, core, picture, shade, openings, body, plot} = section
  return [strands.pack.buffer, ...(strands.place ? [strands.place.buffer] : []), strands.index.buffer, strands.cuts.buffer, strands.slots.buffer, strands.parts.buffer, ...Object.values(core).map(a => a.buffer),
    ...(body ? [body.wide.buffer, body.dark.buffer] : []), ...(plot ? [plot.pores.buffer] : []), ...(picture ? [picture.data.buffer] : []), ...(shade ? [shade.data.buffer] : []), ...(openings ? openingBuffers(openings) : [])]
}
export const bytesOf = section => buffersOf(section).reduce((sum, b) => sum + b.byteLength, 0)
