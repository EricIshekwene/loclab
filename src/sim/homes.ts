// Which worker has the guides of which loc. Only that one can draw it finer, so a
// loc that is on screen must never be forgotten, however many heads came before it.
export class Homes {
  private readonly of = new Map<string, number>()
  private readonly workers: () => number
  private readonly most: number
  constructor(workers: () => number, most = 4000) { this.workers = workers; this.most = most }
  /** Row i goes to worker i modulo the number of workers. Names that are known already become the newest again. */
  learn(keys: readonly string[]) {
    const n = this.workers()
    keys.forEach((key, i) => { this.of.delete(key); this.of.set(key, i % n) })
    const spare = this.of.size - Math.max(this.most, keys.length)
    if (spare > 0) for (const key of [...this.of.keys()].slice(0, Math.min(spare + this.most / 2, this.of.size - keys.length))) this.of.delete(key)
  }
  find(key: string) { return this.of.get(key) }
}
