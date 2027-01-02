// Where a label can stand without hiding what it is about. The picture is divided into small squares, and each of them gets
// the weight of what is drawn there: the face counts most, then hair, then the rest of the skin. A label goes where it hides
// least, not far from its spot, and stays there until another place is clearly better.

export interface Box { x: number; y: number; w: number; h: number }
export interface Spot { x: number; y: number }

const cell = 12, {ceil, floor, hypot, max, min} = Math

export class Room {
  private readonly columns: number
  private readonly rows: number
  private readonly weights: Float32Array
  // The sum of all weights above and to the left of each corner.
  private sums: Float32Array | null = null
  constructor(width: number, height: number) {
    this.columns = max(1, ceil(width / cell)); this.rows = max(1, ceil(height / cell))
    this.weights = new Float32Array(this.columns * this.rows)
  }
  // A round patch. What lies over each other counts once, with the larger weight.
  mark(x: number, y: number, radius: number, weight: number) {
    this.sums = null
    const left = max(0, floor((x - radius) / cell)), right = min(this.columns - 1, floor((x + radius) / cell)), top = max(0, floor((y - radius) / cell)), low = min(this.rows - 1, floor((y + radius) / cell))
    for (let j = top; j <= low; j++) for (let i = left; i <= right; i++) {
      const k = j * this.columns + i
      if (this.weights[k] < weight) this.weights[k] = weight
    }
  }
  // A band from one spot to another.
  band(a: Spot, b: Spot, radius: number, weight: number) {
    const n = max(1, ceil(hypot(b.x - a.x, b.y - a.y) / cell))
    for (let i = 0; i <= n; i++) this.mark(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, radius, weight)
  }
  // The mean weight of what a box would hide.
  under({x, y, w, h}: Box) {
    const {columns, rows} = this, wide = columns + 1
    if (!this.sums) {
      const sums = this.sums = new Float32Array(wide * (rows + 1))
      for (let j = 0; j < rows; j++) for (let i = 0, row = 0; i < columns; i++) { row += this.weights[j * columns + i]; sums[(j + 1) * wide + i + 1] = sums[j * wide + i + 1] + row }
    }
    const left = min(columns - 1, max(0, floor(x / cell))), right = min(columns, max(left + 1, ceil((x + w) / cell))), top = min(rows - 1, max(0, floor(y / cell))), low = min(rows, max(top + 1, ceil((y + h) / cell))), {sums} = this
    return (sums[low * wide + right] - sums[top * wide + right] - sums[low * wide + left] + sums[top * wide + left]) / ((right - left) * (low - top))
  }
}

// The place on a line that a label points to, counted in joints. Where that one is out of sight, it is the nearest joint that
// is seen. Close to a root little more than the first joints of a loc stand in the picture, and without this the label was gone.
export function nearestSeen(line: ArrayLike<number>, at: number, seen: (p: number[], wanted: boolean) => boolean) {
  const last = line.length / 3 - 1, place = (at: number) => {
    const k = min(last, floor(at)), m = min(last, k + 1), t = at - k
    return [0, 1, 2].map(i => line[3 * k + i] * (1 - t) + line[3 * m + i] * t)
  }
  const wanted = place(at)
  if (seen(wanted, true)) return wanted
  for (let d = 0; d <= last; d++) for (const k of [floor(at) - d, ceil(at) + d]) if (k >= 0 && k <= last) { const p = place(k); if (seen(p, false)) return p }
  return wanted
}

export const meets = (a: Box, b: Box, apart = 0) => a.x < b.x + b.w + apart && a.x + a.w > b.x - apart && a.y < b.y + b.h + apart && a.y + a.h > b.y - apart

interface Ask {
  w: number; h: number
  // What it belongs to, and the part of the picture that no card covers.
  spot: Spot; free: {left: number; right: number; top: number; bottom: number}
  // Other controls in that part. It never covers one.
  blocks?: Box[]
  // Where the pointer is. A label must not come to lie under it by itself, or the next press hits a button.
  hand?: Spot | null
  // Where it stands now.
  now?: Box | null
}

export function standAt(room: Room, {w, h, spot, free, blocks = [], hand = null, now = null}: Ask): Box {
  const most = {x: max(free.left, free.right - w), y: max(free.top, free.bottom - h)}, touched = (b: Box) => !!hand && meets(b, {...hand, w: 0, h: 0}, 6)
  const price = (b: Box) => {
    if (blocks.some(other => meets(b, other))) return Infinity
    const aside = max(b.x - spot.x, 0, spot.x - b.x - w), over = max(b.y - spot.y, 0, spot.y - b.y - h), far = hypot(aside, over)
    // A short line leads to it. Right beside the spot it reads best.
    return 2 * room.under(b) + far / 260 + (far < 24 ? .04 * (24 - far) : 0) + (aside ? 0 : .08)
  }
  let best: Box = {x: max(free.left, min(most.x, spot.x - w / 2)), y: max(free.top, min(most.y, spot.y - h / 2)), w, h}, least = Infinity
  for (let y = free.top; ; y = min(y + 8, most.y)) {
    for (let x = free.left; ; x = min(x + 8, most.x)) {
      const b = {x, y, w, h}, cost = price(b) + (touched(b) ? 3 : 0)
      if (cost < least) { least = cost; best = b }
      if (x >= most.x) break
    }
    if (y >= most.y) break
  }
  if (now) {
    // Another size keeps the edge that looks to the spot.
    const b = {x: max(free.left, min(most.x, now.x + now.w / 2 < spot.x ? now.x + now.w - w : now.x)), y: max(free.top, min(most.y, now.y + (now.h - h) / 2)), w, h}
    if (price(b) + (touched(b) && !touched(now) ? 3 : 0) < least + .3) return b
  }
  return best
}
