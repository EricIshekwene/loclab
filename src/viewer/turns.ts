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
