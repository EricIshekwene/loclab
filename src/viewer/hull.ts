// How far out the skin lies, in every direction from a point inside of it. The
// directions are the cells of a cube, 32 x 32 on each side and about 3 degrees
// wide, and each keeps the outermost point that lies in it. That is rough, but
// quick to ask. The camera does so for every picture, to stay outside.
import type * as THREE from 'three'

const size = 32, {abs, ceil, hypot, max, min, sqrt} = Math

export class Hull {
  private readonly reach = new Float32Array(6 * size * size)
  private readonly x: number; private readonly y: number; private readonly z: number
  // Its greatest reach. The samples on a triangle lie closer together than its cells are wide.
  private far = 0
  private readonly apart: number

  // `about`: how large it will roughly be, from its middle outwards.
  constructor(x: number, y: number, z: number, about: number) { this.x = x; this.y = y; this.z = z; this.apart = about / 65 }
  // How far off its answers can be, in mm.
  get rough() { return .025 * this.far }

  add({attributes: {position}, index}: THREE.BufferGeometry) {
    const corners = index?.count ?? position.count, at = (i: number, out: number[]) => {
      const k = index ? index.getX(i) : i
      out[0] = position.getX(k) - this.x; out[1] = position.getY(k) - this.y; out[2] = position.getZ(k) - this.z
    }
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0]
    for (let i = 0; i < corners; i += 3) {
      at(i, a); at(i + 1, b); at(i + 2, c)
      const long = max(hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]), hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])), n = max(1, ceil(long / this.apart))
      for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) {
        const u = j / n, v = k / n, w = 1 - u - v
        this.mark(u * a[0] + v * b[0] + w * c[0], u * a[1] + v * b[1] + w * c[1], u * a[2] + v * b[2] + w * c[2])
      }
    }
    return this
  }
  private mark(x: number, y: number, z: number) {
    const r = hypot(x, y, z), {side, u, v} = cell(x, y, z), i = size * (size * side + min(size - 1, v * size | 0)) + min(size - 1, u * size | 0)
    if (r > this.reach[i]) this.reach[i] = r
    if (r > this.far) this.far = r
  }
  // How far the skin reaches in the direction of x, y, z.
  along(x: number, y: number, z: number) {
    const {side, u, v} = cell(x, y, z), p = min(size - 1, max(0, u * size - .5)), q = min(size - 1, max(0, v * size - .5))
    const i = p | 0, j = q | 0, s = p - i, t = q - j, right = i < size - 1 ? 1 : 0, down = j < size - 1 ? size : 0, k = size * (size * side + j) + i, {reach} = this
    return (1 - t) * ((1 - s) * reach[k] + s * reach[k + right]) + t * ((1 - s) * reach[k + down] + s * reach[k + down + right])
  }
  inside(x: number, y: number, z: number) {
    const dx = x - this.x, dy = y - this.y, dz = z - this.z, square = dx * dx + dy * dy + dz * dz
    return square < this.far * this.far && sqrt(square) < this.along(dx, dy, dz)
  }
  // Where a ray leaves the skin for the last time, as a multiple of `way`. 0 when it lies outside all along.
  exit(from: THREE.Vector3, way: THREE.Vector3) {
    const long = way.length(), step = this.far / 60 / long, within = (t: number) => this.inside(from.x + t * way.x, from.y + t * way.y, from.z + t * way.z)
    for (let t = (hypot(from.x - this.x, from.y - this.y, from.z - this.z) + this.far) / long; t > 0; t -= step) if (within(t)) {
      let low = t, high = t + step
      for (let i = 0; i < 6; i++) { const half = (low + high) / 2; if (within(half)) low = half; else high = half }
      return high
    }
    return 0
  }
}

// The side of the cube that a direction goes through, and where on it, from 0 to 1.
const spot = {side: 0, u: 0, v: 0}
function cell(x: number, y: number, z: number) {
  const a = abs(x), b = abs(y), c = abs(z), top = max(a, b, c) || 1
  if (top === a) { spot.side = x > 0 ? 0 : 1; spot.u = y; spot.v = z } else if (top === b) { spot.side = y > 0 ? 2 : 3; spot.u = x; spot.v = z } else { spot.side = z > 0 ? 4 : 5; spot.u = x; spot.v = y }
  spot.u = (spot.u / top + 1) / 2; spot.v = (spot.v / top + 1) / 2
  return spot
}
