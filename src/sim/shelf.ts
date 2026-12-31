// Finished locs in the browser's own storage, so a case that was seen before
// opens faster. The least recently used ones make room for new ones.
import {generatorVersion} from '../../lab/section-key.js'
import type {Section} from '@/viewer/section'
import type {Level} from './protocol'

const name = 'loclab-hair', limit = 420e6

export interface Shelf {
  find(key: string, levels: Level[]): Promise<{level: Level; section: Section} | null>
  keep(key: string, level: Level, section: Section, bytes: number): void
}

const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

export async function openShelf(): Promise<Shelf | null> {
  if (!globalThis.indexedDB) return null
  const open = indexedDB.open(name, generatorVersion)
  open.onupgradeneeded = () => {
    const db = open.result
    for (const store of Array.from(db.objectStoreNames)) db.deleteObjectStore(store)
    db.createObjectStore('sections')
    db.createObjectStore('uses').createIndex('time', 'time')
  }
  const db = await done(open)
  db.onversionchange = () => db.close()
  let writing: Promise<unknown> = Promise.resolve(), kept = 0

  async function tidy() {
    const look = db.transaction('uses').objectStore('uses')
    const [names, uses] = await Promise.all([done(look.getAllKeys()), done(look.getAll())])
    const list = uses.map((use, i) => ({name: names[i], ...use})).sort((a, b) => a.time - b.time)
    let total = list.reduce((sum, use) => sum + use.bytes, 0)
    if (total <= limit) return
    const change = db.transaction(['sections', 'uses'], 'readwrite')
    for (const use of list) {
      if (total <= limit * .8) break
      change.objectStore('sections').delete(use.name); change.objectStore('uses').delete(use.name)
      total -= use.bytes
    }
  }

  return {
    async find(key, levels) {
      for (const level of levels) {
        const id = key + '/' + level
        const section = await done(db.transaction('sections').objectStore('sections').get(id)).catch(() => null)
        if (!section) continue
        writing = writing.then(async () => {
          const uses = db.transaction('uses', 'readwrite').objectStore('uses'), use = await done(uses.get(id))
          if (use) uses.put({...use, time: Date.now()}, id)
        }).catch(() => {})
        return {level, section}
      }
      return null
    },
    keep(key, level, section, bytes) {
      // The copy is made now, before the buffers move to the page.
      const id = key + '/' + level, change = db.transaction(['sections', 'uses'], 'readwrite', {durability: 'relaxed'})
      change.objectStore('sections').put(section, id)
      change.objectStore('uses').put({time: Date.now(), bytes}, id)
      change.onabort = () => {}
      if (++kept % 40 === 0) writing = writing.then(tidy).catch(() => {})
    },
  }
}
