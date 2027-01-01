// Finished locs in the browser's own storage, so a case that was seen before
// opens faster. The least recently used ones make room for new ones.
//
// Reading is quick, but writing a whole head takes longer than building it.
// So nothing is written before all hair is on screen, and then piece by piece.
import {generatorVersion} from '../../lab/section-key.js'
import type {Section} from '@/viewer/section'
import type {Level} from './protocol'

const name = 'loclab-hair', limit = 420e6

export interface Shelf {
  has(key: string, level: Level): boolean
  find(key: string, level: Level): Promise<Section | null>
  // Resolves when it is stored.
  keep(key: string, level: Level, section: Section, bytes: number): Promise<void>
  // Note what was used and throw out the oldest beyond the limit.
  tidy(): Promise<void>
}
interface Use { time: number; bytes: number }

const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
const finished = (change: IDBTransaction) => new Promise<void>((resolve, reject) => {
  change.oncomplete = () => resolve()
  change.onabort = change.onerror = () => reject(change.error)
})

export async function openShelf(): Promise<Shelf | null> {
  if (!globalThis.indexedDB) return null
  const open = indexedDB.open(name, generatorVersion)
  open.onupgradeneeded = () => {
    const db = open.result
    for (const store of Array.from(db.objectStoreNames)) db.deleteObjectStore(store)
    db.createObjectStore('sections')
    db.createObjectStore('uses')
  }
  const db = await done(open)
  const known = new Set((await done(db.transaction('uses').objectStore('uses').getAllKeys())) as string[])
  const used = new Set<string>()
  // A newer LocLab in another tab, or somebody who clears the storage: this one goes on without it.
  const lost = () => { known.clear(); used.clear() }
  db.onversionchange = () => { db.close(); lost() }
  db.onclose = lost

  return {
    has: (key, level) => known.has(key + '/' + level),
    async find(key, level) {
      const id = key + '/' + level
      let section: Section | null = null
      // A storage that is closed by now says so at once.
      try { section = await done(db.transaction('sections').objectStore('sections').get(id)) ?? null } catch { /* It is made again. */ }
      if (section) used.add(id); else known.delete(id)
      return section
    },
    async keep(key, level, section, bytes) {
      const id = key + '/' + level, change = db.transaction(['sections', 'uses'], 'readwrite', {durability: 'relaxed'})
      change.objectStore('sections').put(section, id)
      change.objectStore('uses').put({time: Date.now(), bytes}, id)
      await finished(change)
      known.add(id)
    },
    async tidy() {
      const change = db.transaction(['sections', 'uses'], 'readwrite', {durability: 'relaxed'}), uses = change.objectStore('uses')
      const [names, all] = await Promise.all([done(uses.getAllKeys()), done(uses.getAll())]) as [string[], Use[]]
      const list = all.map((use, i) => ({...use, id: names[i]}))
      for (const use of list) if (used.has(use.id)) { use.time = Date.now(); uses.put({time: use.time, bytes: use.bytes}, use.id) }
      used.clear()
      list.sort((a, b) => a.time - b.time)
      let total = list.reduce((sum, use) => sum + use.bytes, 0)
      if (total > limit) for (const use of list) {
        if (total <= limit * .8) break
        change.objectStore('sections').delete(use.id); uses.delete(use.id); known.delete(use.id)
        total -= use.bytes
      }
      await finished(change)
    },
  }
}
