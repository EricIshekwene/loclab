// The optional test strand X01, a hair-width link laid from one loc of the
// selected pair to the other. It is a visual probe with fixed ends. It takes
// no part in the forces and never counts as resolved.
import {QuadraticBezierCurve3, Vector3} from 'three'

const {sin, PI} = Math
const vec = a => new Vector3(...a)
const spans = 56

// Lay a fresh strand over the current guides. `shift` is how far it was pulled.
export function layCrossing([a, b], settings, shift = [0, 0, 0]) {
  const start = vec(a.line[1]), end = vec(b.line[2])
  const middle = start.clone().lerp(end, .52)
    .addScaledVector(vec(a.n).add(vec(b.n)).normalize(), settings.slack).add(vec(shift))
  const path = new QuadraticBezierCurve3(start, middle, end).getPoints(spans)
  path.forEach((p, i) => {
    p.z += .44 * sin(i * .56) * sin(i * PI / spans)
    p.y += .65 * sin(i * .51) * sin(i * PI / spans)
  })
  const line = path.map(p => p.toArray())
  return {
    ends: [start, end], rest: line,
    record: {id: 'X01', fromId: a.id, fromIndex: 1, toId: b.id, toIndex: 2, status: 'unresolved', line},
  }
}

// Carry the strand along while its two ends move with the guides.
export function followCrossing(link, [a, b]) {
  const from = vec(a.line[1]).sub(link.ends[0]), to = vec(b.line[2]).sub(link.ends[1])
  link.record.line = link.rest.map((p, i) =>
    vec(p).addScaledVector(from, 1 - i / spans).addScaledVector(to, i / spans).toArray())
  return link.record
}
