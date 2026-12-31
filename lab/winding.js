// The outer hairs that wind around the packed core of a loc, each with its
// own path, direction reversals and local gaps.
import * as T from 'three'
import {shaftVariation} from './shaft-variation.js'

const {sin, cos, PI, min, max, floor, round} = Math

export const woundCount = h => round(175 + 15 * h.r)

// Every wound hair of one loc. `each(l, hair)` gets its number, colour and
// width factors. `hair.angle(f)` is where it lies around ring f.
export function woundHairs(h, s, frames, phase, R) {
  const count = woundCount(h), places = frames.map(f => f.material ?? f.x)
  const variation = s.organicShaft === true ? shaftVariation(h, s, places) : null
  const hairs = []
  for (let l = 0; l < count; l++) {
    const group = floor(l / 6), offset = l * 2.399963 + .1 * R()
    const turn = (l % 9 === 0 ? -1 : 1) * (.37 + R() * .49 + (s.stage === 0 ? .2 : 0))
    const drift = 2 * PI * R(), start = R() * 4, shade = 1 + R() ** 2 * 6, rad = .026 + R() * .022
    const strand = variation?.(l, turn, offset)
    const lay = s.arealRoots ? (.61 + .31 * sin(group * 2.11 + phase)) * (s.stage === 0 ? 1.32 : 1) : 1
    hairs.push({
      group, drift, start, rad, shade: s.arealRoots ? shade * 1.28 + .62 : shade,
      // The pinned first sample keeps the plain path.
      angle(f) {
        if (strand && frames[f].x > 0) return strand.angle(f)
        const x = places[f]
        return offset + turn * x * lay + (s.arealRoots ? .57 * sin(x * .133 + phase + group * .63) + .14 * cos(x * .42 + drift) : 0) +
          .48 * sin(drift + x * .22) + .145 * sin(x * 2.27 + drift)
      },
      tone(f, a) {
        const x = places[f]
        return strand && frames[f].x > 0 ? strand.tone(f) : 1 + .23 * cos(4 * a - 2 * x) + .20 * sin(x * 1.82 + drift)
      },
    })
  }
  return {hairs, places}
}

// Distance of a wound hair from the centre line, following the outline of the core.
export function woundRadius({drift, group}, s, phase, turned, x, r, a) {
  const d = 1 + .017 * sin(phase + x * 1.4) + .039 * sin(3 * a + .14 * x) + .033 * cos(a * 5 - .23 * x) + .022 * sin(7 * a + x * .7) +
    s.texture * (.044 * cos(2 * a - turned) + .022 * sin(6 * a + 1.2 * x + drift))
  return max(0, r * (d + .048 + .024 * sin(a * .5 + group)) + .062 * sin(3.5 * x + drift))
}

// A hair joins the surface a little way after the loose hairs have gathered.
export const woundWidth = ({rad, start}, h, s, dist, r) =>
  rad * min(1, max(0, (dist - s.growth + min(s.growth * .55, max(3, h.r * 1.6)) - start) / 3.6), r / .77)

export function winding(h, s, frames, row, phase, swirl, R) {
  const n = frames.length - 1, {hairs, places} = woundHairs(h, s, frames, phase, R), count = hairs.length, size = count * (n + 1)
  const p = new Float32Array(size * 3), colors = new Uint8Array(size * 3), joint = new Float32Array(size * 2)
  const flow = new Float32Array(size * 4), indices = new (size > 65535 ? Uint32Array : Uint16Array)(n * count * 2)
  const turned = Float64Array.from(places, swirl)
  let k = 0, j = 0
  for (const hair of hairs) {
    for (let f = 0; f <= n; f++, k++) {
      const {center, u, v, r, x: dist} = frames[f], x = places[f], a = hair.angle(f)
      const radius = woundRadius(hair, s, phase, turned[f], x, r, a), A = radius * cos(a), B = radius * sin(a)
      p[k * 3] = center.x + A * u.x + B * v.x
      p[k * 3 + 1] = center.y + A * u.y + B * v.y
      p[k * 3 + 2] = center.z + A * u.z + B * v.z
      joint[2 * k] = min(f / n * (h.line.length - 1), h.line.length - 1.0001); joint[2 * k + 1] = row
      const tint = hair.shade * hair.tone(f, a)
      colors[k * 3] = round(tint); colors[k * 3 + 1] = round(tint * .86); colors[k * 3 + 2] = round(tint * .78)
      flow[k * 4 + 3] = woundWidth(hair, h, s, dist, r)
      if (f > 0) { indices[j++] = k - 1; indices[j++] = k }
    }
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.BufferAttribute(p, 3))
  geom.setAttribute('color', new T.BufferAttribute(colors, 3, true))
  geom.setAttribute('flow', new T.BufferAttribute(flow, 4))
  geom.setAttribute('labIndex', new T.BufferAttribute(joint, 2))
  geom.setIndex(new T.BufferAttribute(indices, 1))
  geom.userData = {wrap: true, count, n, segments: count * n}
  return geom
}
