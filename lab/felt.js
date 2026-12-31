// The felted surface of a loc: short curled hairs that lie in every direction
// between the hairs that the simulator follows one by one. It is a picture that
// repeats, only for the look. No measurement and no contact uses it.
//
// For every spot: how light its hair is, in which direction it lies (as twice
// the angle, so that averages stay right) and how high it lies.
import {rng} from './hair-geometry.js'

const {cos, floor, max, min, round, sin, sqrt, PI} = Math
export const feltSize = 512, feltMm = 13

export function felt(size = feltSize, mm = feltMm) {
  const R = rng(4021), scale = size / mm, wrap = size - 1
  const shade = new Float32Array(size * size), across = new Float32Array(size * size), along = new Float32Array(size * size), height = new Float32Array(size * size)
  // The surface has knobs and hollows of a few millimetres. Hair on a knob
  // stands out further and catches more light.
  const waves = Array.from({length: 7}, () => ({a: (R() < .5 ? -1 : 1) * (1 + floor(R() * 4)), b: 1 + floor(R() * 4), at: R() * 2 * PI}))
  const knob = (x, y) => .5 + .5 * Math.tanh(.55 * waves.reduce((sum, w) => sum + cos(2 * PI * (w.a * x + w.b * y) / mm + w.at), 0))
  // Hairs lie in small tufts that share their place, curl and height. Some
  // single hairs are much lighter than the ones around them.
  const tufts = Array.from({length: 1000}, () => {
    const x = R() * mm, y = R() * mm, high = knob(x, y)
    return {
      x, y, heading: R() * 2 * PI, bend: (R() < .5 ? -1 : 1) * (.8 + 2.2 * R() * R()), wave: 1.2 + 2.2 * R(), phase: R() * 2 * PI,
      z: .55 * R() + .45 * high, light: (.5 + .5 * R()) * (.6 + .6 * high), length: 1 + 2.4 * R(), count: 3 + floor(R() * 5),
    }
  }).sort((a, b) => a.z - b.z)
  for (const t of tufts) for (let k = 0; k < t.count; k++) {
    let x = t.x + .7 * (R() - .5), y = t.y + .7 * (R() - .5), angle = t.heading + 1.1 * (R() - .5)
    const bend = t.bend * (.7 + .6 * R()), phase = t.phase + R(), z = max(0, min(1, t.z + .3 * (R() - .5))), light = t.light * (.45 + 1.7 * R() ** 3)
    const step = .7 / scale, steps = floor(t.length * (.7 + .6 * R()) / step), wide = .030 * scale * (.8 + .4 * R())
    for (let i = 0; i <= steps; i++) {
      angle += step * (bend + 1.1 * bend * cos(phase + t.wave * i * step))
      x += cos(angle) * step; y += sin(angle) * step
      const end = min(1, 5 * min(i, steps - i) / steps), px = x * scale, py = y * scale, nx = -sin(angle), ny = cos(angle)
      for (let o = -2; o <= 2; o++) {
        const cover = max(0, min(1, wide - Math.abs(o * .8) + .5)) * end
        if (cover <= 0) continue
        const at = (round(py + ny * o * .8) & wrap) * size + (round(px + nx * o * .8) & wrap)
        // Round hairs are lighter along their middle.
        const v = light * (.72 + .28 * sqrt(max(0, 1 - (o * .8 / (wide + .5)) ** 2)))
        shade[at] += (v - shade[at]) * cover; height[at] += (z - height[at]) * cover
        across[at] += (cos(2 * angle) - across[at]) * cover; along[at] += (sin(2 * angle) - along[at]) * cover
      }
    }
  }
  // Hair that lies lower than what is around it gets less light.
  const wide = blurred(height, size, 9), near = blurred(height, size, 3), out = new Uint8Array(size * size * 4)
  for (let i = 0; i < shade.length; i++) {
    const dark = max(.12, 1 - 1.5 * max(0, wide[i] - height[i]) - 1.1 * max(0, near[i] - height[i]))
    const tone = shade[i] * dark * (.35 + .65 * height[i])
    // Squared, so that averages from afar keep the light of the few bright hairs.
    out[4 * i] = min(255, round(tone * tone * 64))
    out[4 * i + 1] = round((across[i] * .5 + .5) * 255); out[4 * i + 2] = round((along[i] * .5 + .5) * 255)
    out[4 * i + 3] = round(height[i] * 255)
  }
  return out
}

function blurred(from, size, r) {
  let a = from
  for (const [step, line] of [[1, size], [size, 1]]) {
    const b = new Float32Array(a.length), n = 2 * r + 1
    for (let j = 0; j < size; j++) {
      let sum = 0
      const at = i => ((i + size) % size) * step + j * line
      for (let i = -r; i <= r; i++) sum += a[at(i)]
      for (let i = 0; i < size; i++) { b[at(i)] = sum / n; sum += a[at(i + r + 1)] - a[at(i - r)] }
    }
    a = b
  }
  return a
}
