// Packs the hairs of one loc for drawing. A hair is a line of points. Far
// away, points that lie on a straight stretch are left out: `slack` is how
// far, in mm, the drawn line may be from the generated one. With `slack` 0
// every generated point is kept with its full precision.
//
// Hairs are stored in shuffled order. The first part of the list is then an
// even sample of all hairs, which is what gets drawn while things move.

const {PI, abs, atan2, ceil, floor, max, min, round, sqrt} = Math

// Kinds of hair, stored with the colour. The drawing treats them differently.
// The last point of each hair also carries `tip`, so that neighbours in the
// buffer are never joined. `flat` says that the three bytes of the direction are
// two for the direction and one for how the flat side of the hair is turned.
export const root = 0, wound = 1, loose = 2, flat = 64, tip = 128
export const widest = .2, shares = 16

const grown = (old, size) => { const next = new old.constructor(size); next.set(old); return next }

// Points of many hairs, gathered before packing. One collector is reused for
// all sections, so nothing is allocated per hair.
export class Hairs {
  constructor() {
    this.room = 1 << 16
    this.point = new Float32Array(4 * this.room)  // x, y, z and place on the guide
    this.width = new Float32Array(this.room)
    this.tone = new Uint8Array(3 * this.room)
    this.from = new Uint32Array(4096)
    this.kind = new Uint8Array(4096)
    this.batch = new Uint8Array(4096)
    this.name = new Int32Array(4096)
    this.rank = new Uint8Array(4096)
    this.clear()
  }
  clear() { this.points = 0; this.count = 0; this.from[0] = 0; return this }
  reserve(points) {
    if (this.points + points <= this.room) return
    while (this.points + points > this.room) this.room *= 2
    this.point = grown(this.point, 4 * this.room)
    this.width = grown(this.width, this.room)
    this.tone = grown(this.tone, 3 * this.room)
  }
  // `name` is the number of the hair in its kind. The pieces of a hair that is
  // drawn in several batches share it. Hairs with a higher `rank` are drawn
  // later than others of their batch, so they lie on top.
  begin(kind, batch = 0, name = -1, rank = 0) {
    if (this.count + 2 > this.from.length) {
      const size = 2 * this.from.length
      this.from = grown(this.from, size); this.kind = grown(this.kind, size)
      this.batch = grown(this.batch, size); this.name = grown(this.name, size); this.rank = grown(this.rank, size)
    }
    this.kind[this.count] = kind; this.batch[this.count] = batch; this.name[this.count] = name; this.rank[this.count] = rank
  }
  add(x, y, z, joint, width, r, g, b) {
    const i = this.points++, p = 4 * i, c = 3 * i
    this.point[p] = x; this.point[p + 1] = y; this.point[p + 2] = z; this.point[p + 3] = joint
    this.width[i] = width
    this.tone[c] = r; this.tone[c + 1] = g; this.tone[c + 2] = b
  }
  // Hairs of a single point draw nothing and are dropped.
  end() {
    if (this.points - this.from[this.count] < 2) { this.points = this.from[this.count]; return }
    this.from[++this.count] = this.points
  }
}

let kept = new Uint32Array(1 << 16)

// Which points of hair `h` to draw. Walks along the hair and makes each
// straight step as long as all skipped points stay within `slack`.
function thin(hairs, h, slack, longest, out) {
  const {point} = hairs, first = hairs.from[h], last = hairs.from[h + 1] - 1, room = slack * slack
  kept[out++] = first
  let at = first
  while (at < last) {
    let next = at + 1
    const a = 4 * at, ax = point[a], ay = point[a + 1], az = point[a + 2]
    for (let to = at + 2; to <= last && to - at <= longest; to++) {
      const b = 4 * to, dx = point[b] - ax, dy = point[b + 1] - ay, dz = point[b + 2] - az, dd = dx * dx + dy * dy + dz * dz
      let fits = true
      for (let i = at + 1; i < to; i++) {
        const p = 4 * i, x = point[p] - ax, y = point[p + 1] - ay, z = point[p + 2] - az
        const t = dd ? min(1, max(0, (x * dx + y * dy + z * dz) / dd)) : 0, ex = x - t * dx, ey = y - t * dy, ez = z - t * dz
        if (ex * ex + ey * ey + ez * ez > room) { fits = false; break }
      }
      if (!fits) break
      next = to
    }
    kept[out++] = at = next
  }
  return out
}

const scatter = i => { i = Math.imul(i ^ i >>> 16, 0x7feb352d); i = Math.imul(i ^ i >>> 15, 0x846ca68b); return (i ^ i >>> 16) >>> 0 }

// Two directions across a hair that runs along x, y, z. The drawing finds the
// same two (Duff and others, "Building an orthonormal basis, revisited", 2017).
const across = (x, y, z, out) => {
  const sign = z >= 0 ? 1 : -1, a = -1 / (sign + z), b = x * y * a
  out[0] = 1 + sign * x * x * a; out[1] = sign * b; out[2] = -sign * x; out[3] = b; out[4] = sign + y * y * a; out[5] = -y
}
const basis = new Float64Array(6)
// The unit direction in two bytes: the octahedron laid flat (Cigolla and others,
// "A survey of efficient representations for independent unit vectors", 2014).
function folded(x, y, z, bytes, t) {
  const n = 1 / (abs(x) + abs(y) + abs(z))
  let u = x * n, v = y * n
  if (z < 0) { const w = u; u = (1 - abs(v)) * (w >= 0 ? 1 : -1); v = (1 - abs(w)) * (v >= 0 ? 1 : -1) }
  u = round(u * 127); v = round(v * 127)
  bytes[t] = u; bytes[t + 1] = v
  // What the drawing will read.
  u /= 127; v /= 127
  let zz = 1 - abs(u) - abs(v)
  if (zz < 0) { const k = -zz; u += u >= 0 ? -k : k; v += v >= 0 ? -k : k }
  const l = 1 / sqrt(u * u + v * v + zz * zz)
  across(u * l, v * l, zz * l, basis)
}

// Turn collected hairs into buffers for the graphics card.
//   exact false: `pack` with 16 bytes a point, coordinates to about 1/65000 of
//                the section
//   exact true:  `place` with 16 bytes a point, as generated, and `pack` with 8
// `slots` tells where each root hair is: its first point and how many it has.
// `parts` does the same for the wound and loose hairs, and for what a root hair
// has in later batches, three numbers for each piece: 4 x number of the hair +
// kind, first point, how many.
// `flattened` also stores how the flat side of every hair is turned: a hair is an
// oval in cross section and bends most easily over its flat side, so in a curl
// that side looks to the middle of the curl and away from it.
export function packHairs(hairs, joints, {slack = 0, longest = 24, exact = false, batches = 1, flattened = false} = {}) {
  const {count, from, point, width, tone, kind, batch, name, rank} = hairs
  if (kept.length < hairs.points + 1) kept = new Uint32Array(2 * hairs.points)
  const starts = new Uint32Array(count + 1)
  let total = 0
  for (let h = 0; h < count; h++) {
    starts[h] = total
    if (slack) total = thin(hairs, h, slack, longest, total)
    else for (let i = from[h]; i < from[h + 1]; i++) kept[total++] = i
  }
  starts[count] = total
  const order = Array.from({length: count}, (_, i) => i)
  const keys = Float64Array.from(order, i => (batch[i] * 256 + rank[i]) * 4294967296 + scatter(i + 1))
  order.sort((a, b) => keys[a] - keys[b])

  // The box around the kept points, for coordinates in 16 bits.
  let lx = Infinity, ly = Infinity, lz = Infinity, hx = -Infinity, hy = -Infinity, hz = -Infinity
  for (let k = 0; k < total; k++) {
    const p = 4 * kept[k], x = point[p], y = point[p + 1], z = point[p + 2]
    if (x < lx) lx = x; if (x > hx) hx = x
    if (y < ly) ly = y; if (y > hy) hy = y
    if (z < lz) lz = z; if (z > hz) hz = z
  }
  if (!total) lx = ly = lz = hx = hy = hz = 0
  const sx = max(hx - lx, 1e-3), sy = max(hy - ly, 1e-3), sz = max(hz - lz, 1e-3)

  const stride = exact ? 8 : 16, tail = exact ? 0 : 8, data = new ArrayBuffer(total * stride)
  const place = exact ? new Float32Array(4 * total) : null, shorts = exact ? null : new Int16Array(data)
  const bytes = new Int8Array(data), colour = new Uint8Array(data)
  const wide = total + count > 65535, stop = wide ? 0xffffffff : 0xffff
  const index = new (wide ? Uint32Array : Uint16Array)(total + count)
  let names = 0, others = 0
  const rooted = h => kind[h] === root && batch[h] === 0
  for (let h = 0; h < count; h++) if (rooted(h)) names = max(names, name[h] + 1); else if (name[h] >= 0) others++
  const slots = new Uint32Array(2 * names), parts = new Uint32Array(3 * others), ends = new Uint32Array(count + 1)
  let v = 0, e = 0, q = 0
  for (let o = 0; o < count; o++) {
    const h = order[o], a = starts[h], z = starts[h + 1], first = from[h], last = from[h + 1] - 1
    if (name[h] >= 0) {
      if (rooted(h)) { slots[2 * name[h]] = v; slots[2 * name[h] + 1] = z - a }
      else { parts[q++] = 4 * name[h] + kind[h]; parts[q++] = v; parts[q++] = z - a }
    }
    let nx = 0, ny = 0, nz = 0
    for (let k = a; k < z; k++) {
      const i = kept[k], p = 4 * i, c = 3 * i
      // Direction along the generated hair, not along the shortened one.
      const m = 4 * max(first, i - 1), n = 4 * min(last, i + 1)
      const dx = point[n] - point[m], dy = point[n + 1] - point[m + 1], dz = point[n + 2] - point[m + 2]
      const d = sqrt(dx * dx + dy * dy + dz * dz) || 1, at = v * stride
      if (exact) {
        const f = 4 * v
        place[f] = point[p]; place[f + 1] = point[p + 1]; place[f + 2] = point[p + 2]; place[f + 3] = point[p + 3]
      } else {
        const s = at >> 1
        shorts[s] = round((point[p] - lx) / sx * 65534 - 32767)
        shorts[s + 1] = round((point[p + 1] - ly) / sy * 65534 - 32767)
        shorts[s + 2] = round((point[p + 2] - lz) / sz * 65534 - 32767)
        shorts[s + 3] = round(point[p + 3] / joints * 65534 - 32767)
      }
      const t = at + tail
      if (flattened) {
        // Towards the middle of the curl. Where the hair runs straight, the side stays as it was.
        const b = 4 * max(first, i - 2), e = 4 * min(last, i + 2), x = dx / d, y = dy / d, w = dz / d
        let bx = point[b] + point[e] - 2 * point[p], by = point[b + 1] + point[e + 1] - 2 * point[p + 1], bz = point[b + 2] + point[e + 2] - 2 * point[p + 2]
        if (i - first < 2 || last - i < 2 || bx * bx + by * by + bz * bz < 1e-8) { bx = 0; by = 0; bz = 0 }
        const along = bx * x + by * y + bz * w, l = sqrt(max(0, bx * bx + by * by + bz * bz - along * along))
        if (l > 1e-4) { nx = (bx - along * x) / l; ny = (by - along * y) / l; nz = (bz - along * w) / l }
        folded(x, y, w, bytes, t)
        const turn = atan2(nx * basis[3] + ny * basis[4] + nz * basis[5], nx * basis[0] + ny * basis[1] + nz * basis[2]) / PI
        // Both flat sides are alike, so half a turn is all there is.
        bytes[t + 2] = round((turn - floor(turn)) * 255) - 128
      } else { bytes[t] = round(dx / d * 127); bytes[t + 1] = round(dy / d * 127); bytes[t + 2] = round(dz / d * 127) }
      const w = width[i]
      bytes[t + 3] = w > 0 ? max(1, min(127, round(w / widest * 127))) : 0
      colour[t + 4] = tone[c]; colour[t + 5] = tone[c + 1]; colour[t + 6] = tone[c + 2]; colour[t + 7] = kind[h] | (k === z - 1 ? tip : 0) | (flattened ? flat : 0)
      index[e++] = v++
    }
    index[e++] = stop
    ends[o + 1] = v
  }
  // Where each sixteenth of the hairs of a batch ends, as [point, index] pairs.
  const cuts = new Uint32Array(2 * batches * (shares + 1))
  for (let b = 0, o = 0, c = 0; b < batches; b++) {
    const begin = o
    while (o < count && batch[order[o]] === b) o++
    for (let k = 0; k <= shares; k++) {
      const at = begin + round(k * (o - begin) / shares)
      cuts[c++] = ends[at]; cuts[c++] = ends[at] + at
    }
  }
  return {pack: new Uint32Array(data), place, exact, index, cuts, batches, slots, parts, points: total, hairs: count, joints, low: [lx, ly, lz], size: [sx, sy, sz]}
}

// How far apart, at most, the drawn lines are from the generated ones. For tests.
export function furthest(hairs, slack, longest = 24) {
  let worst = 0, total = 0
  const {point, from, count} = hairs
  if (kept.length < hairs.points + 1) kept = new Uint32Array(2 * hairs.points)
  for (let h = 0; h < count; h++) {
    const n = thin(hairs, h, slack, longest, 0)
    total += n
    for (let k = 1; k < n; k++) for (let i = kept[k - 1] + 1; i < kept[k]; i++) {
      const a = 4 * kept[k - 1], b = 4 * kept[k], p = 4 * i
      const dx = point[b] - point[a], dy = point[b + 1] - point[a + 1], dz = point[b + 2] - point[a + 2], dd = dx * dx + dy * dy + dz * dz
      const x = point[p] - point[a], y = point[p + 1] - point[a + 1], z = point[p + 2] - point[a + 2]
      const t = dd ? min(1, max(0, (x * dx + y * dy + z * dz) / dd)) : 0
      worst = max(worst, sqrt((x - t * dx) ** 2 + (y - t * dy) ** 2 + (z - t * dz) ** 2))
    }
  }
  return {worst, points: total}
}
