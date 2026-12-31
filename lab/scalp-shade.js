// Ambient shade on the scalp near each pore, from the first few millimetres of
// every generated hair. No painted sections or loc outlines are used. It shows
// the hair at rest. Moving shadows come from the shadow map of the key light.
import {shadeSize as N} from './section.js'

const {exp, max, min, round} = Math

// A running average over 2r+1 samples along one axis, inside a box that grows
// by r on both sides.
function average(input, output, vertical, r, box) {
  const stride = vertical ? N : 1, range = 2 * r + 1
  const first = vertical ? box.left : box.top, last = vertical ? box.right : box.bottom
  const lo = max(0, (vertical ? box.top : box.left) - r), hi = min(N - 1, (vertical ? box.bottom : box.right) + r)
  for (let j = first; j <= last; j++) {
    let k = (vertical ? j : j * N) + lo * stride, sum = 0
    for (let m = 0; m <= r && lo + m < N; m++) sum += input[k + m * stride]
    for (let i = lo; i <= hi; i++, k += stride) {
      output[k] = sum / range
      if (i >= r) sum -= input[k - r * stride]
      if (i + r + 1 < N) sum += input[k + (r + 1) * stride]
    }
  }
  if (vertical) { box.top = lo; box.bottom = hi } else { box.left = lo; box.right = hi }
}

// Add up the maps of all sections. A narrow and a wide average together make
// the shade fall off softly.
export function softened(tiles) {
  let a = new Float32Array(N * N), b = new Float32Array(N * N)
  const data = new Uint8Array(N * N), box = {left: N, top: N, right: -1, bottom: -1}
  for (const {left, top, width, height, data: tile} of tiles) {
    box.left = min(box.left, left); box.right = max(box.right, left + width - 1)
    box.top = min(box.top, top); box.bottom = max(box.bottom, top + height - 1)
    for (let y = 0; y < height; y++) for (let x = 0, k = y * width, i = (top + y) * N + left; x < width; x++) a[i++] += tile[k++]
  }
  if (box.right < 0) return data
  const paint = (amount, rate) => {
    for (let y = box.top; y <= box.bottom; y++) for (let i = N * y + box.left, end = N * y + box.right; i <= end; i++) data[i] += round(amount * (1 - exp(-rate * a[i])))
  }
  average(a, b, false, 1, box); average(b, a, true, 1, box)
  paint(104, 2.5)
  for (let pass = 0; pass < 2; pass++) { average(a, b, false, 4, box); average(b, a, true, 4, box) }
  paint(151, 2.1)
  return data
}
