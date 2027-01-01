// The optional test strand X01, a hair-width link laid from one loc of the
// selected pair to the other. It is a visual probe with fixed ends. It keeps
// its length, but it takes no part in the forces and never counts as resolved.
import {QuadraticBezierCurve3, Quaternion, Vector3} from 'three'

const {sin, min, PI} = Math
const vec = a => new Vector3(...a)
// The hand holds the strand in the middle.
const spans = 56, half = spans / 2
// How much longer than at rest it may get under a hand. Chosen by eye, less than what a hair gives before it stays longer.
const give = 1.02

const long = path => path.reduce((sum, p, i) => i ? sum + p.distanceTo(path[i - 1]) : 0, 0)
const outward = ([a, b]) => vec(a.n).add(vec(b.n)).normalize()

// The strand as it lies over the guides by itself.
function atRest([a, b], {slack}) {
  const start = vec(a.line[1]), end = vec(b.line[2])
  const middle = start.clone().lerp(end, .52).addScaledVector(outward([a, b]), slack)
  const path = new QuadraticBezierCurve3(start, middle, end).getPoints(spans)
  path.forEach((p, i) => {
    p.z += .44 * sin(i * .56) * sin(i * PI / spans)
    p.y += .65 * sin(i * .51) * sin(i * PI / spans)
  })
  return path
}

// The place nearest to `wanted` that the middle can get to: not further from an end than its half is long, and not into the skin between both locs.
function reach(wanted, rest, from, to, [a, b]) {
  const up = outward([a, b]), skin = vec(a.line[0]).lerp(vec(b.line[0]), .5)
  const balls = [[from, give * long(rest.slice(0, half + 1))], [to, give * long(rest.slice(half))]], at = wanted.clone(), away = new Vector3()
  for (let i = 0; i < 60; i++) {
    for (const [end, most] of balls) { away.copy(at).sub(end); if (away.length() > most) at.copy(end).add(away.setLength(most)) }
    const deep = .3 - away.copy(at).sub(skin).dot(up)
    if (deep > 0) at.addScaledVector(up, deep)
  }
  return at
}

// One half of the strand from its end in the skin to the middle. Nearer to each other they leave it a taller bow, further apart the bow goes, and at last it is a straight line.
function bow(rest, foot, top, other, up) {
  const last = rest.length - 1, want = long(rest), chord = top.clone().sub(foot), away = foot.clone().sub(other)
  // It bows away from the skin when it lies, and away from the other loc when it stands. Turned along with the line from foot to top, this side never flips.
  const out = away.addScaledVector(up, -away.dot(up)).normalize().applyQuaternion(new Quaternion().setFromUnitVectors(up, chord.normalize()))
  const aside = rest.map((p, i) => p.clone().sub(rest[0].clone().lerp(rest[last], i / last)))
  const shape = (keep, rise) => rest.map((_, i) => foot.clone().lerp(top, i / last).addScaledVector(aside[i], keep).addScaledVector(out, rise * sin(PI * i / last)))
  const taller = long(shape(1, 0)) < want
  let low = 0, high = taller ? want : 1
  for (let i = 0; i < 48; i++) { const mid = (low + high) / 2; if (long(taller ? shape(1, mid) : shape(mid, 0)) < want) low = mid; else high = mid }
  return taller ? shape(1, low) : shape(low, 0)
}

// The whole strand with its ends and its middle at new places.
function bend(rest, from, middle, to, pair) {
  const up = outward(pair), first = bow(rest.slice(0, half + 1), from, middle, to, up), second = bow(rest.slice(half).reverse(), to, middle, from, up)
  return [...first, ...second.reverse().slice(1)]
}

// Lay a fresh strand over the current guides. `shift` is how far its middle was pulled, times two: files of every version mean that by it.
export function layCrossing(pair, settings, shift = [0, 0, 0]) {
  const [a, b] = pair, lies = atRest(pair, settings), start = lies[0], end = lies[spans]
  const path = shift.some(x => x) ? bend(lies, start, reach(lies[half].clone().addScaledVector(vec(shift), .5), lies, start, end, pair), end, pair) : lies
  const line = path.map(p => p.toArray())
  return {
    lies, middle: path[half], ends: [start, end], rest: line,
    record: {id: 'X01', fromId: a.id, fromIndex: 1, toId: b.id, toIndex: 2, status: 'unresolved', line},
  }
}

// What `shift` has to be so that the middle comes as near to `target` as the strand allows.
export function pullCrossing(pair, settings, target) {
  const lies = atRest(pair, settings)
  return reach(vec(target), lies, lies[0], lies[spans], pair).sub(lies[half]).multiplyScalar(2).clampLength(0, 60).toArray()
}

// Carry the strand along while its two ends move with the guides. It doesn't hold them: once they are further apart than it is long, it is drawn as a straight line between them.
export function followCrossing(link, pair) {
  const [a, b] = pair, start = vec(a.line[1]), end = vec(b.line[2]), from = start.clone().sub(link.ends[0]), to = end.clone().sub(link.ends[1])
  if (!from.lengthSq() && !to.lengthSq()) { link.record.line = link.rest; return link.record }
  const middle = reach(link.middle.clone().addScaledVector(from, .5).addScaledVector(to, .5), link.lies, start, end, pair)
  link.record.line = bend(link.lies, start, middle, end, pair).map(p => p.toArray())
  return link.record
}
