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
