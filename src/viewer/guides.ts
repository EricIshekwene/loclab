// The table of guides on the graphics card, and what follows from the guides
// alone: how each joint has turned and how much light reaches it.
import * as THREE from 'three'

export class GuideTable {
  span = 0
  private rows = 0
  private data = new Float32Array(4)
  readonly texture = {value: new THREE.DataTexture(this.data, 1, 1, THREE.RGBAFormat, THREE.FloatType) as THREE.DataTexture}

  // Make room for `rows` guides of up to `joints` points.
  fit(rows: number, joints: number) {
    if (rows <= this.rows && joints <= this.span) return false
    this.rows = Math.max(this.rows, rows)
    this.span = Math.max(this.span, Math.ceil(joints / 32) * 32)
    this.data = new Float32Array(this.rows * this.span * 4 * 4)
    this.texture.value.dispose()
    this.texture.value = new THREE.DataTexture(this.data, 4 * this.span, this.rows, THREE.RGBAFormat, THREE.FloatType)
    this.texture.value.needsUpdate = true
    return true
  }

  // `rest` is the pose that the drawn hairs were generated in, `live` the pose
  // to show. `body` says how wide a loc of real hairs is at each joint, how fast
  // light dies between them, how far the end of the loc or of its mat is, and
  // whether there is hair on all sides. Where the loc was cut through, light gets in
  // too: `end` of its `length`, in mm. `swell`: so many times as thick it is shown.
  // Returns whether it is shown in another way than it was made.
  write(row: number, rest: Float32Array, live: Float32Array | null, open: Float32Array | null, body: {wide: Float32Array; dark: Float32Array; ahead?: Float32Array; full?: Float32Array} | null = null, end = Infinity, length = 0, swell = 1) {
    const {data, span} = this, n = rest.length / 3, base = row * span * 16, mid = base + 4 * span, turns = base + 8 * span, last = base + 12 * span
    let moved = swell !== 1
    const now = live && live.length === rest.length ? live : rest
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const a = rest[3 * i + k], b = now[3 * i + k]
        data[base + 4 * i + k] = a; data[mid + 4 * i + k] = b
        if (Math.abs(a - b) > 1e-5) moved = true
      }
      data[base + 4 * i + 3] = open ? open[Math.min(i, open.length - 1)] : 1
      const j = body ? Math.min(i, body.wide.length - 1) : 0
      data[last + 4 * i] = (body?.wide[j] ?? 0) * swell; data[last + 4 * i + 1] = (body?.dark[j] ?? 0) / swell; data[last + 4 * i + 2] = Math.min(body?.ahead?.[j] ?? 0, Math.max(0, end - i / (n - 1) * length)); data[last + 4 * i + 3] = body?.full?.[j] ?? 0
    }
    if (moved) this.twist(rest, now, n, turns)
    aside(now, n).forEach((v, k) => { data[mid + 4 * k + 3] = v })
    this.texture.value.needsUpdate = true
    return moved
  }

  // Carry one frame along both curves and note the turn between them, so rings
  // of hair around neighbouring joints still meet during a pull.
  private twist(rest: Float32Array, live: Float32Array, n: number, at: number) {
    const {data} = this
    const heading = (line: Float32Array, i: number, out: THREE.Vector3) => {
      const a = 3 * Math.max(i - 1, 0), b = 3 * Math.min(i + 1, n - 1)
      return out.set(line[b] - line[a], line[b + 1] - line[a + 1], line[b + 2] - line[a + 2]).normalize()
    }
    delta.identity()
    for (let i = 0; i < n; i++) {
      heading(rest, i, r); heading(live, i, l)
      if (i === 0) delta.setFromUnitVectors(r, l)
      else {
        stepA.setFromUnitVectors(r, r0); stepB.setFromUnitVectors(l0, l)
        delta.premultiply(stepB).multiply(stepA).normalize()
        if (delta.dot(last) < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w)
      }
      last.copy(delta); r0.copy(r); l0.copy(l)
      delta.toArray(data, at + 4 * i)
    }
  }
  dispose() { this.texture.value.dispose() }
}

// The direction that a guide comes least close to. Seen from there its tube can be
// wrapped in rings without a pinch, wherever the guide bends to.
const ways = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1], [1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]].map(w => w.map(v => v / Math.hypot(...w)))
function aside(line: Float32Array, n: number) {
  let best = ways[0], least = Infinity
  for (const way of ways) {
    let close = 0
    for (let i = 1; i < n && close < least; i++) {
      const x = line[3 * i] - line[3 * i - 3], y = line[3 * i + 1] - line[3 * i - 2], z = line[3 * i + 2] - line[3 * i - 1]
      close = Math.max(close, Math.abs(x * way[0] + y * way[1] + z * way[2]) / (Math.hypot(x, y, z) || 1))
    }
    if (close < least) { least = close; best = way }
  }
  return best
}
const r = new THREE.Vector3(), l = new THREE.Vector3(), r0 = new THREE.Vector3(), l0 = new THREE.Vector3()
const delta = new THREE.Quaternion(), last = new THREE.Quaternion(), stepA = new THREE.Quaternion(), stepB = new THREE.Quaternion()

// Everything that takes light away from its surroundings: about every 5 mm of
// each loc is one ball.
class Crowd {
  private readonly cells = new Map<number, number[]>()
  private readonly spots: number[] = []
  private readonly cell: number
  constructor(lines: Float32Array[], radii: number[], cell: number) {
    this.cell = cell
    lines.forEach((line, id) => {
      let since = Infinity
      for (let i = 0; i < line.length; i += 3) {
        const x = line[i], y = line[i + 1], z = line[i + 2]
        since += i ? Math.hypot(x - line[i - 3], y - line[i - 2], z - line[i - 1]) : 0
        if (since < 5) continue
        since = 0
        const k = this.key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)), at = this.spots.length
        this.spots.push(x, y, z, radii[id], id)
        const list = this.cells.get(k)
        if (list) list.push(at); else this.cells.set(k, [at])
      }
    })
  }
  private key(x: number, y: number, z: number) { return (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512) }
  // The share of all directions that is taken, up to `reach` mm away. With a
  // normal only what lies in front of the surface counts.
  taken(x: number, y: number, z: number, reach: number, without = -1, nx = 0, ny = 0, nz = 0) {
    const {cell, spots} = this, steps = Math.ceil(reach / cell), flat = nx !== 0 || ny !== 0 || nz !== 0
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell)
    let sum = 0
    for (let a = -steps; a <= steps; a++) for (let b = -steps; b <= steps; b++) for (let c = -steps; c <= steps; c++) {
      const list = this.cells.get(this.key(cx + a, cy + b, cz + c))
      if (!list) continue
      for (const s of list) {
        if (spots[s + 4] === without) continue
        const dx = spots[s] - x, dy = spots[s + 1] - y, dz = spots[s + 2] - z, d2 = dx * dx + dy * dy + dz * dz
        if (d2 > reach * reach) continue
        const facing = flat ? (dx * nx + dy * ny + dz * nz) / Math.sqrt(d2 || 1) : 1
        if (facing > 0) sum += facing * (1 - d2 / (reach * reach)) * spots[s + 3] * 5 / (4 * Math.PI * Math.max(d2, 9))
      }
    }
    return sum
  }
}

// How open each joint is to the light around it, from 0 to 1. `bodies` are the same locs as far as they are there.
export function openness(lines: Float32Array[], radii: number[], bodies = lines) {
  const crowd = new Crowd(bodies, radii, 13)
  return lines.map((line, id) => {
    const out = new Float32Array(line.length / 3)
    for (let i = 0; i < out.length; i++) out[i] = Math.exp(-2.6 * crowd.taken(line[3 * i], line[3 * i + 1], line[3 * i + 2], 26, id))
    return out
  })
}
// The same for the points of the head, for the soft shade of hair on the skin.
export function shelter(place: ArrayLike<number>, normal: ArrayLike<number>, lines: Float32Array[], radii: number[], out: Uint8Array) {
  const crowd = new Crowd(lines, radii, 34)
  for (let i = 0; i < out.length; i++) {
    const k = 3 * i
    out[i] = Math.round(255 * Math.exp(-3.4 * crowd.taken(place[k], place[k + 1], place[k + 2], 34, -1, normal[k], normal[k + 1], normal[k + 2])))
  }
}
