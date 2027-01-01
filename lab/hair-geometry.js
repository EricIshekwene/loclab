// Every hair of one loc, as numbers. The same code runs in the background
// workers, on the page and in Node. No renderer, no camera, and random draws
// that only depend on the case.
import * as T from 'three'
import {rootedFibres} from './groom.js'
import {winding} from './winding.js'

const {sin, cos, PI, max, min, abs, round, floor, ceil} = Math
const V = T.Vector3, vector = a => new V(...a)
const smooth = t => (t = min(1, max(0, t)), t * t * (3 - 2 * t))

export function rng(seed) {
  let x = seed | 0
  return () => {
    x = x + 0x6D2B79F5 | 0
    let t = Math.imul(x ^ x >>> 15, x | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

export function geometry(pos, idx, uv, colors) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  if (idx) { g.setIndex(idx); g.computeVertexNormals() }
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (colors) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g
}

// The centre line of one loc in fine steps, with the radius and a frame at
// each ring. Everything around the shaft hangs on these rings.
// A loc is thinner where it starts. Root hairs end at .38 to .73 of its radius
// (`finish` in groom.js), so the first ring has .58 of it, and five radii on it is full.
const waist = .42
export function shaftOf(h, s, {root = false, guide = false} = {}) {
  s = {...s, ...h.traits}
  const R = rng(h.seed ^ 0x2342), p = h.line.map(vector), curve = new T.CatmullRomCurve3(p)
  const stops = root ? min(1, (s.growth + 1.4) / h.L) : 1
  // A multi-metre extrapolation changes sampling distance, never the
  // requested length, root contours, number of windings or follicle IDs.
  const n = guide ? p.length - 1 : min(4095, max(6, ceil(h.L * stops / ((s.arealRoots || s.patch) ? .22 : .69))))
  const radii = h.radii, frames = []
  const tone = (s.arealRoots ? .77 : .68) + R() * .42, phase = R() * PI * 2
  const pitch = .19 + R() * .41, rate = .41 + R() * .32, tail = R(), delta = .34 + .94 * R(), alt = 6.283 * R()
  const gain = s.arealRoots ? (h.history?.added || 0) : 0
  const rootGain = max(0, gain - (h.history?.bound || 0) - (h.history?.natural || 0))
  const swirl = x => x * pitch + .67 * sin(.25 * x + phase) + .41 * cos(.13 * x + alt)
  const field = x => sin(.13 * x + phase) * .54 + sin(.46 * x + alt) * .34 + cos(.84 * x + phase) * .12
  let u
  for (let j = 0; j <= n; j++) {
    const t = j / n * stops, dist = t * h.L, x = dist - gain, f = t * (radii.length - 1), k = min(radii.length - 2, floor(f))
    const center = guide ? p[j].clone() : curve.getPoint(t), w = curve.getTangent(t)
    if (!u) u = new V().crossVectors(w, abs(w.y) < .9 ? new V(0, 1, 0) : new V(1, 0, 0)).normalize()
    else u = u.clone().addScaledVector(w, -w.dot(u)).normalize()
    const v = w.clone().cross(u).normalize()
    let r = guide ? .54 : (radii[k] + (radii[k + 1] - radii[k]) * (f - k)) * (.977 + .026 * sin(phase + x * .65) + s.texture * .085 * field(x))
    if (!guide) {
      // The dense core begins only where the loose hairs gather. The
      // transition width is local, so a long loose interval stays fibrous.
      const neck = min(s.growth * .56, max(3, h.r * 1.6))
      r *= smooth((dist - s.growth + neck) / max(2.1, neck * 1.22))
      // And it starts as thin as the bundle of root hairs that runs into it. The
      // fallen hairs that make a loc thicker than its roots gather further on.
      // A loc of the growth engine brings its own thickness.
      if (!h.inside) r *= 1 - waist * (1 - smooth((dist - s.growth * .6) / (5 * h.r)))
    }
    if (!guide && s.arealRoots && h.history?.bound > 0) {
      const tightening = smooth(h.history.bound / 5) * (1 - smooth((h.history.day - h.history.serviceDay) * h.history.rate / 15))
      const neck = smooth(dist / max(1, s.growth * .68)) * (1 - smooth((dist - s.growth * .86) / max(6, h.r * 2.7)))
      r *= 1 - .46 * tightening * neck
    }
    if (!guide && !root && t > .82) {
      const end = (1 - t) * h.L, blunt = .95 - s.tip * .54 + .23 * tail
      if (s.arealRoots) {
        const taper = 1.1 + h.r * (.63 + 1.45 * tail + 1.75 * s.tip + (.9 * (s.stage === 0)))
        const low = .19 + .45 * (1 - s.tip) + .18 * (1 - tail)
        r *= low + (1 - low) * smooth(end / taper)
        r = max(r, h.r * blunt * (.49 + .39 * tail) * smooth(end / max(1.4, taper * .56)))
      } else r = max(r, h.r * blunt * smooth(end / max(.75, h.r * (1.22 - blunt * .79))))
    }
    const angle = phase + x * rate + .91 * sin(.188 * x + alt)
    const coil = guide ? 0 : s.curl * (s.stage === 0 ? 1.45 : .66) * smooth(dist / 12) * delta * (1 + 1.65 * t * t) * (.8 + .34 * field(x))
    center.addScaledVector(u, coil * cos(angle)).addScaledVector(v, coil * sin(angle))
    if (!guide && s.arealRoots) {
      const uEnd = smooth(1 - (h.L - dist) / (h.r * (3 + 2 * tail)))
      const curlEnd = uEnd * (s.tip + .18) * (s.stage === 0 ? 1.6 : 1.04)
      center.addScaledVector(u, curlEnd * sin(phase + x * .65)).addScaledVector(v, curlEnd * cos(phase + x * .65))
    }
    frames.push({center, u, v, r, x: dist, w, material: x})
  }
  // `R` goes on with the colour of the core. `joint` places a ring on the guide.
  return {h, s, R, curve, n, frames, stops, tone, phase, alt, tail, rootGain, swirl,
    joint: j => min(j / n * stops * (radii.length - 1), radii.length - 1.0001)}
}

// The uneven outline of the packed core at one ring and angle, about 1.
export function outline({s, phase, alt, swirl}, x, a) {
  return 1 + .017 * sin(phase + x * 1.4) + .039 * sin(3 * a + .14 * x) + .033 * cos(a * 5 - .23 * x) + .022 * sin(7 * a + x * .7) +
    s.texture * (.044 * cos(2 * a - swirl(x)) + .022 * sin(7 * a + 1.2 * x + alt))
}

// Hairs that lie loosely on the shaft or stand away from it. `path` takes a
// shade for each new hair, and whether it runs along the whole loc ('long'), goes
// back into the loc ('loop') or ends in the open ('open'), then its points with
// their place along the loc.
export function looseHairs(shaft, path) {
  const {h, s, n, frames, tail, rootGain, alt} = shaft
  let R = rng(h.seed ^ 0x32ab6)
  for (let j = 0; j < 28; j++) {
    const theta = R() * PI * 2, wave = .3 + R() * .54, shade = .004 + R() ** 3 * .065
    path.start(shade, 'long')
    for (let f = 0; f <= n; f++) {
      const {center, u, v, r, x, material} = frames[f]
      const a = theta + material * wave + .28 * sin(theta + material * .65) + .07 * sin(theta + material * 2.34) + .16 * sin(alt + material * 1.25)
      const radius = r * (1.038 + .054 * sin(theta + x * .52) + .048 * cos(x * 1.2 + theta)), A = radius * cos(a), B = radius * sin(a)
      path.to(center.x + u.x * A + v.x * B, center.y + u.y * A + v.y * B, center.z + u.z * A + v.z * B, x / h.L, x / h.L - 1 / n)
    }
  }
  R = rng(h.seed ^ 0x331de62)
  const loops = round(min(900, h.L - rootGain) * 1.23 * (.35 + 1.1 * s.frizz) * [.83, 1.4, 1.3, 1, .94][s.stage])
  for (let j = 0; j < loops; j++) {
    const tip = j < loops * (.045 + s.tip * .19), theta = R() * 2 * PI, span = min(3 + R() * 11, h.L - rootGain) // a short loc has no room for a long loop
    const begin = tip ? h.L - span * (.99 - s.tip * .47 * tail) : rootGain + R() * (h.L - rootGain - span)
    const shade = .004 + R() ** 4 * .087, rate = R() * 2 - 1, height = (.28 + R() ** 2 * 4.1) * s.frizz, free = R() < .42, curls = 11 + R() * 18
    path.start(shade, free ? 'open' : 'loop')
    for (let l = 0, N = (s.arealRoots || s.patch) ? 67 : 29; l <= N; l++) {
      const t = l / N, dist = begin + t * span
      const pos = dist * n / h.L, lo = min(n - 1, floor(pos)), {center: p, u, v, w, r} = frames[lo], {center: q, r: next} = frames[lo + 1]
      const d = pos - lo, a = theta + rate * t * 2.84 + .18 * sin(curls * t + theta)
      const rr = (r + (next - r) * min(1, d)) * .95 + sin(t * (free ? 1.8 : 3.14)) * height + .35 * cos(curls * t + theta)
      const A = cos(a) * rr, B = sin(a) * rr, C = .44 * sin(curls * t + theta)
      path.to(p.x + (q.x - p.x) * d + u.x * A + v.x * B + w.x * C, p.y + (q.y - p.y) * d + u.y * A + v.y * B + w.y * C,
        p.z + (q.z - p.z) * d + u.z * A + v.z * B + w.z * C, dist / h.L, (dist - span / N) / h.L)
    }
  }
}

// Independent ends emerge in small families and finish at different
// distances. The guide and its contact radius remain the mechanical envelope.
export function openEnds(shaft, path) {
  const {h, s, n, frames} = shaft
  if (!s.arealRoots) return
  const family = rng(h.seed ^ 0x4736), groups = 4 + round(8 * s.tip)
  for (let j = 0; j < groups; j++) {
    const a = family() * 2 * PI, rise = (.35 + 2.7 * family()) * (.32 + s.tip) * (s.stage === 0 ? 1.45 : 1)
    const start = min(3 + family() * 4, h.L), twist = (family() - .5) * 3.1, lay = family()
    for (let l = 0; l < 7; l++) {
      const spread = family() * .31, tail = a + family() * .18, bright = .006 + .031 * family() ** 3
      const p = family(), len = rise * (.58 + .79 * family()), off = family() * 1.15
      path.start(bright, 'open')
      for (let i = 0; i <= 38; i++) {
        const t = i / 38, m = 1 - t, d = h.L - m * start, f = d / h.L * n, k = min(n - 1, floor(f)), e = f - k
        const {center: q, r} = frames[k], {center: o, u, v, w, r: next} = frames[k + 1]
        const theta = tail + twist * t + (11 + 5 * lay) * t * t + .4 * sin(9 * t + off)
        const radius = (r + (next - r) * e) * (.87 + spread) + t * t * (.29 + .47 * lay + .26 * sin(t * 13 + p))
        const A = cos(theta) * radius, B = sin(theta) * radius, C = t * t * len
        path.to(q.x + (o.x - q.x) * e + u.x * A + v.x * B + w.x * C, q.y + (o.y - q.y) * e + u.y * A + v.y * B + w.y * C,
          q.z + (o.z - q.z) * e + u.z * A + v.z * B + w.z * C, d / h.L, (d - start / 38) / h.L)
      }
    }
  }
}

// The packed core of the loc as a closed surface with an uneven outline.
export function coreOf(shaft, row, guide = false) {
  const {h, s, R, n, frames, stops, tone, phase, swirl} = shaft
  const m = guide ? 6 : 21, radii = h.radii, vs = [], ns = [], uv = [], idx = [], colors = []
  for (let j = 0; j <= n; j++) {
    const {center, u, v, r, x: dist, material: x} = frames[j], f = j / n * stops * (radii.length - 1)
    for (let i = 0; i <= m; i++) {
      const a = i / m * PI * 2 + .012 * x + phase
      const d = guide ? 1 : outline(shaft, x, a)
      const q = center.clone().addScaledVector(u, r * cos(a) * d).addScaledVector(v, r * sin(a) * d)
      vs.push(q.x, q.y, q.z); ns.push(min(f, radii.length - 1.0001), row); uv.push(i / m, x * .025)
      const col = tone * (.64 + R() * .72) * min(1, .55 + dist / 42) * (1 + .18 * sin(a * 3 + swirl(x)))
      colors.push(col, col, col)
      if (j && i) { const l = j * (m + 1) + i; idx.push(l - m - 2, l - m - 1, l, l - m - 2, l, l - 1) }
    }
  }
  const core = geometry(vs, idx, uv, colors), na = core.attributes.normal
  for (let j = 0; j <= n; j++) {
    const i = j * (m + 1), a = new V().fromBufferAttribute(na, i).add(new V().fromBufferAttribute(na, i + m)).normalize()
    na.setXYZ(i, a.x, a.y, a.z); na.setXYZ(i + m, a.x, a.y, a.z)
  }
  core.setAttribute('labIndex', new T.Float32BufferAttribute(ns, 2))
  return core
}

// The complete, unreduced geometry of one loc: core, root hairs, loose hairs,
// the same root hairs as lines, and the wound surface hairs.
export function makeHair(h, s, mode, hq, row, timing = null) {
  const started = performance.now(), root = mode === 'roots', guide = mode === 'guide'
  const shaft = shaftOf(h, s, {root, guide}), {frames, phase, swirl, curve} = shaft, {radii} = h
  s = shaft.s
  const core = coreOf(shaft, row, guide)
  if (guide || !hq) return [core]
  const beforeRoot = performance.now()
  const gather = rootedFibres(h, {...s, row}, curve, rng(h.seed ^ 0x6fd8ab))
  const afterRoot = performance.now()
  // Loose hairs as single segments, two points each.
  const flies = [], fc = [], fsi = [], hi = radii.length - 1
  let first = true, px = 0, py = 0, pz = 0, shade = 0
  const path = {
    start(value) { first = true; shade = value },
    to(x, y, z, t, before) {
      if (!first) {
        fsi.push(min(hi - .0001, max(0, before * hi)), row, min(hi - .0001, max(0, t * hi)), row)
        flies.push(px, py, pz, x, y, z)
        fc.push(shade, shade * .81, shade * .70, shade, shade * .81, shade * .70)
      }
      first = false; px = x; py = y; pz = z
    },
  }
  if (!root) { looseHairs(shaft, path); openEnds(shaft, path) }
  const result = [core, gather]
  if (flies.length) {
    result.push(geometry(flies, null, null, fc))
    result[2].setAttribute('labIndex', new T.Float32BufferAttribute(fsi, 2))
  }
  // Use the exact same curves to integrate coverage when every ribbon
  // projects to less than a pixel. Keep all segments of every hair.
  const stroke = new T.BufferGeometry()
  for (const attr of ['position', 'color', 'flow', 'labIndex']) stroke.setAttribute(attr, gather.attributes[attr])
  const si = new Uint32Array(2 * gather.userData.segments)
  for (let k = 0; k < si.length / 2; k++) { si[2 * k] = 2 * (k + floor(k / gather.userData.N)); si[2 * k + 1] = si[2 * k] + 2 }
  stroke.setIndex(new T.BufferAttribute(si, 1)); stroke.userData = {...gather.userData, stroke: true}
  result.push(stroke)
  const beforeWrap = performance.now()
  if (!root) result.push(winding(h, s, frames, row, phase, swirl, rng(h.seed ^ 0x7931)))
  if (timing) Object.assign(timing, {core: beforeRoot - started, roots: afterRoot - beforeRoot, ends: beforeWrap - afterRoot, winding: performance.now() - beforeWrap})
  return result
}
