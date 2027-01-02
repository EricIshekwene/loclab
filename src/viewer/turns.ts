// Starts the job of a worker again when more has arrived for it, such as the
// shade that hair throws on the scalp. While a head fills up, these jobs share
// the processor with the workers that make the hair. So there is only one of
// them at a time, and it rests four times as long as the last one took. When
// nothing else is on its way, the last one begins at once.
export class Turns {
  private readonly start: () => boolean
  private timer: ReturnType<typeof setTimeout> | undefined
  private at = Infinity
  private begun = 0
  private free = 0
  private busy = false
  private more = false

  // `start` begins the job and says whether there was anything to do.
  constructor(start: () => boolean) { this.start = start }
  // Something has arrived. `last` when nothing else will.
  ask(last: boolean) {
    if (this.busy) { this.more = true; return }
    const now = performance.now(), at = last ? now + 30 : Math.max(now + 320, this.free)
    if (at >= this.at) return
    clearTimeout(this.timer)
    this.at = at
    this.timer = setTimeout(() => {
      this.timer = undefined; this.at = Infinity; this.more = false
      this.begun = performance.now()
      this.busy = this.start()
    }, at - now)
  }
  // The job has ended.
  done(last: boolean) {
    if (!this.busy) return
    const now = performance.now()
    this.busy = false
    this.free = now + 4 * (now - this.begun)
    if (this.more) this.ask(last)
  }
  get idle() { return !this.busy && !this.timer }
  stop() { clearTimeout(this.timer) }
}

// What can stand in front of a place are round pieces of hair in a row, each with its middle and its radius. Does piece `i` hide a
// point from the eye?
function hides(over: ArrayLike<number>, i: number, [px, py, pz]: number[], [ex, ey, ez]: number[], more = 0) {
  const tx = ex - px, ty = ey - py, tz = ez - pz, way = Math.hypot(tx, ty, tz), x = over[4 * i] - px, y = over[4 * i + 1] - py, z = over[4 * i + 2] - pz, along = (x * tx + y * ty + z * tz) / way
  return along > 0 && along < way && x * x + y * y + z * z - along * along < (over[4 * i + 3] + more) ** 2
}
// The pieces that hide any point of a place, or come closer to its sight than `more`.
export const inFront = (place: number[][], over: ArrayLike<number>, eye: number[], more = 0) =>
  Array.from({length: over.length / 4}, (_, i) => i).filter(i => place.some(p => hides(over, i, p, eye, more)))

// From where one sees a place on the head best, although hair hangs over it. `place` are points of it, and the eye stands `far`
// from the first one. Of sides that show as much the one counts that looks more straight at the skin, and then the one nearest
// to the usual side.
export function clearSide(place: number[][], normal: number[], over: ArrayLike<number>, far: number, usual: {yaw: number; pitch: number}, [lowest, highest]: [number, number]) {
  const towards = (yaw: number, pitch: number) => [Math.sin(yaw) * Math.cos(pitch), -Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)], first = towards(usual.yaw, usual.pitch), [middle] = place
  const seen = (d: number[]) => {
    const eye = d.map((x, k) => middle[k] + far * x)
    return place.filter(p => { for (let i = 0; i < over.length / 4; i++) if (hides(over, i, p, eye)) return false; return true }).length / place.length
  }
  let best = {...usual, seen: 0}, most = -Infinity
  const look = (yaw: number, pitch: number) => {
    const d = towards(yaw, pitch), straight = d[0] * normal[0] + d[1] * normal[1] + d[2] * normal[2]
    // Flatter than that the skin itself is hardly seen.
    if (straight < .22) return
    const free = seen(d), worth = free + .1 * straight + .05 * (d[0] * first[0] + d[1] * first[1] + d[2] * first[2])
    if (worth > most + 1e-9) { most = worth; best = {yaw, pitch, seen: free} }
  }
  look(usual.yaw, usual.pitch)
  for (let pitch = lowest; pitch <= highest; pitch += .12) {
    const steps = Math.max(1, Math.round(2 * Math.PI * Math.cos(pitch) / .16))
    for (let k = 0; k < steps; k++) look(usual.yaw + 2 * Math.PI * k / steps, pitch)
  }
  return best
}

// From where one sees two locs beside each other. Of two that stand one behind the other on the head, the usual side shows only one.
// `a` and `b` are their middle lines, `wide` what their radii add up to. What counts is the loc of which one sees less.
// Another side has to show clearly more of it, and the nearest one wins.
export function sideBySide(a: Float32Array, b: Float32Array, wide: number, usual: number, pitch: number) {
  const free = (yaw: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), up = Math.cos(pitch), lift = Math.sin(pitch)
    // Across the picture, up in it, and towards the eye.
    const from = (line: Float32Array) => Array.from({length: line.length / 3}, (_, i) => { const [x, y, z] = line.subarray(3 * i), front = x * s - y * c; return [x * c + y * s, z * up - front * lift, front * up + z * lift] })
    const p = from(a), q = from(b)
    // How much of a line is seen: each of its points as far as the other line, where that is nearer to the eye, leaves room for it.
    const shown = (line: number[][], other: number[][]) => line.reduce((sum, [x, y, near]) => {
      let room = 1
      for (let i = 1; i < other.length; i++) {
        const [ax, ay, an] = other[i - 1], dx = other[i][0] - ax, dy = other[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
        if (an + t * (other[i][2] - an) > near) room = Math.min(room, Math.hypot(x - ax - t * dx, y - ay - t * dy) / (1.2 * wide))
      }
      return sum + room
    }, 0) / line.length
    return Math.min(shown(p, q), shown(q, p))
  }
  return [0, .4, -.4, .8, -.8, 1.2, -1.2, Math.PI / 2, -Math.PI / 2].map(turn => ({yaw: usual + turn, free: free(usual + turn) - .1 * Math.abs(turn)})).reduce((best, next) => next.free > best.free + .12 ? next : best).yaw
}
