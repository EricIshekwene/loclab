// The hairs of a loc of real hairs on the face where it was cut through.
import {brightest, mirrored} from '../../lab/scalp/cut-face.js'

const {PI, abs, atan2, cos, hypot, max, min, sin, sqrt} = Math
// How much of its colour comes out of a hair again, as in `colourIn` of hair-materials.ts.
const comesOut = [.40, .44, .485]

interface Frame { middle: number[]; axis: number[]; right: number[]; up: number[] }
export interface End { x: number; y: number; z: number; a: number; b: number; turn: number; tone: number[] }

// The ends that a face shows. As far out as the loc holds its hairs (`hold`, in mm from its middle) they come from the list of
// all hairs, also of those too deep to be drawn. Further out a hair ends here only when it is drawn: a piece that nothing
// holds is gone (see `looseAt` in lab/scalp/cut-face.js), and its end would stand in the air.
export const endsFor = (all: End[], drawn: End[], hold: number) => [...all.filter(({x, y}) => hypot(x, y) <= hold), ...drawn.filter(({x, y}) => hypot(x, y) > hold)]

// One list of `endsAt` in lab/hair/drawing.js as ovals on a face of `faceAt`, in the form that `cutFace` takes.
// A hair is an oval tube. A cut that runs askew to it makes the oval longer by 1 / cos(lean), in the direction
// that the hair leans to: the half axes are the roots of the eigenvalues of M M^T, with M = stretch x oval. A lean
// of more than 76 degrees counts as 76, as for the hairs of other locs. For the light see face-light in cut-face.js.
export function endsOn(list: Float32Array, {middle, axis, right, up}: Frame): End[] {
  const out: End[] = [], dot = (v: ArrayLike<number>, d: number[]) => v[0] * d[0] + v[1] * d[1] + v[2] * d[2]
  for (let k = 0; k < list.length; k += 12) {
    const from = [0, 1, 2].map(c => list[k + c] - middle[c]), way = list.subarray(k + 3, k + 6), lean = max(.25, abs(dot(way, axis))), A = list[k + 6] / 2, B = list[k + 7] / 2
    // The long side as it lies square to the hair, then stretched to where the hair leans.
    const to = atan2(dot(way, up), dot(way, right)), c = cos(list[k + 8] - to), t = sin(list[k + 8] - to)
    const p = (A * A * c * c + B * B * t * t) / lean / lean, q = (A * A - B * B) * c * t / lean, r = A * A * t * t + B * B * c * c
    const mean = (p + r) / 2, off = hypot((p - r) / 2, q), light = mirrored * (.75 + .5 * list[k + 8] / PI)
    out.push({x: dot(from, right), y: dot(from, up), z: dot(from, axis), a: sqrt(mean + off), b: sqrt(max(0, mean - off)), turn: to + .5 * atan2(2 * q, p - r),
      tone: comesOut.map((share, i) => min(255, 255 * (light + list[k + 9 + i] / 255 * share) / brightest))})
  }
  return out
}
