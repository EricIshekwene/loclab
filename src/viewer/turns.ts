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
// `a` and `b` are their middle lines, `wide` what their radii add up to. Another side has to show clearly more, and the nearest one wins.
export function sideBySide(a: Float32Array, b: Float32Array, wide: number, usual: number, pitch: number) {
  const free = (yaw: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), up = Math.cos(pitch), lift = Math.sin(pitch)
    const flat = (line: Float32Array) => Array.from({length: Math.ceil(line.length / 9)}, (_, i) => { const [x, y, z] = line.subarray(9 * i); return [x * c + y * s, z * up - (x * s - y * c) * lift] })
    const p = flat(a), q = flat(b), seen = (at: number[], of: number[][]) => Math.min(1, Math.min(...of.map(o => Math.hypot(at[0] - o[0], at[1] - o[1]))) / (1.2 * wide))
    return [...p.map(at => seen(at, q)), ...q.map(at => seen(at, p))].reduce((sum, x) => sum + x, 0) / (p.length + q.length)
  }
  return [0, .4, -.4, .8, -.8, 1.2, -1.2, Math.PI / 2, -Math.PI / 2].map(turn => ({yaw: usual + turn, free: free(usual + turn) - .1 * Math.abs(turn)})).reduce((best, next) => next.free > best.free + .12 ? next : best).yaw
}
