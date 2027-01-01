// A worker whose program does not arrive, as in a gap of the connection, or that
// stops in the middle of something, is replaced after a moment.
export interface Post {
  make(): Worker
  // Tells a worker what to do. One that comes later also hears what is still open.
  brief(worker: Worker, again: boolean): void
  // Nobody could do it.
  gone(): void
}
// How often in a row, the first wait, and how long one has to work until the count starts anew [ms].
const most = 4, wait = 250, calm = 60_000

export class Hired {
  worker: Worker
  private readonly post: Post
  private tries = 0
  private since = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private ended = false
  // Nobody works here any more.
  get over() { return this.ended }

  constructor(post: Post) { this.post = post; this.worker = this.begin(false) }
  private begin(again: boolean) {
    const worker = this.worker = this.post.make()
    this.since = performance.now()
    worker.onerror = e => this.lost(worker, e)
    this.post.brief(worker, again)
    return worker
  }
  private lost(worker: Worker, e: Event) {
    if (this.ended || worker !== this.worker) return
    console.warn('A worker stopped and is replaced.', (e as ErrorEvent).message ?? '')
    worker.terminate()
    if (performance.now() - this.since > calm) this.tries = 0
    if (++this.tries > most) { this.ended = true; this.post.gone() }
    else this.timer = setTimeout(() => this.begin(true), wait * 2 ** (this.tries - 1))
  }
  end() { this.ended = true; clearTimeout(this.timer); this.worker.terminate() }
}
