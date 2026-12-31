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
    this.data = new Float32Array(this.rows * this.span * 3 * 4)
    this.texture.value.dispose()
    this.texture.value = new THREE.DataTexture(this.data, 3 * this.span, this.rows, THREE.RGBAFormat, THREE.FloatType)
    this.texture.value.needsUpdate = true
    return true
  }

  // `rest` is the pose that the drawn hairs were generated in, `live` the pose
  // to show. Returns whether the two differ.
  write(row: number, rest: Float32Array, live: Float32Array | null, open: Float32Array | null) {
    const {data, span} = this, n = rest.length / 3, base = row * span * 12, mid = base + 4 * span, end = base + 8 * span
    let moved = false
    const now = live && live.length === rest.length ? live : rest
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const a = rest[3 * i + k], b = now[3 * i + k]
        data[base + 4 * i + k] = a; data[mid + 4 * i + k] = b
        if (Math.abs(a - b) > 1e-5) moved = true
      }
      data[base + 4 * i + 3] = open ? open[Math.min(i, open.length - 1)] : 1
    }
    if (moved) this.twist(rest, now, n, end)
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
const r = new THREE.Vector3(), l = new THREE.Vector3(), r0 = new THREE.Vector3(), l0 = new THREE.Vector3()
const delta = new THREE.Quaternion(), last = new THREE.Quaternion(), stepA = new THREE.Quaternion(), stepB = new THREE.Quaternion()

// How open each joint is to the light around it. Every other piece of a loc
// nearby takes away part of its surroundings, and so does the head below it.
export function openness(lines: Float32Array[], radii: number[]) {
  const reach = 26, cell = 13, cells = new Map<number, number[]>()
  const key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512)
  const spots: number[] = []
  lines.forEach((line, id) => {
    const n = line.length / 3
    let since = Infinity
    for (let i = 0; i < n; i++) {
      const x = line[3 * i], y = line[3 * i + 1], z = line[3 * i + 2]
      const gap = i ? Math.hypot(x - line[3 * i - 3], y - line[3 * i - 2], z - line[3 * i - 1]) : 0
      since += gap
      // One sample about every 5 mm is enough.
      if (since < 5) continue
      since = 0
      const k = key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)), at = spots.length / 5
      spots.push(x, y, z, radii[id], id)
      const list = cells.get(k)
      if (list) list.push(at); else cells.set(k, [at])
    }
  })
  return lines.map((line, id) => {
    const n = line.length / 3, out = new Float32Array(n), steps = Math.ceil(reach / cell)
    for (let i = 0; i < n; i++) {
      const x = line[3 * i], y = line[3 * i + 1], z = line[3 * i + 2]
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell)
      let taken = 0
      for (let a = -steps; a <= steps; a++) for (let b = -steps; b <= steps; b++) for (let c = -steps; c <= steps; c++) {
        const list = cells.get(key(cx + a, cy + b, cz + c))
        if (!list) continue
        for (const s of list) {
          if (spots[5 * s + 4] === id) continue
          const dx = spots[5 * s] - x, dy = spots[5 * s + 1] - y, dz = spots[5 * s + 2] - z, d2 = dx * dx + dy * dy + dz * dz
          if (d2 > reach * reach) continue
          const w = 1 - d2 / (reach * reach), radius = spots[5 * s + 3]
          taken += w * radius * 5 / (4 * Math.PI * Math.max(d2, 9))
        }
      }
      out[i] = Math.exp(-2.6 * taken)
    }
    return out
  })
}
