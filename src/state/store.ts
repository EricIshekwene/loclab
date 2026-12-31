// A small store. Components read a part of it and draw again only when that
// part changes.
import {useSyncExternalStore} from 'react'

export interface Store<T> {
  get(): T
  set(change: Partial<T> | ((now: T) => Partial<T>)): void
  subscribe(listener: () => void): () => void
}
export function makeStore<T extends object>(initial: T): Store<T> {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    set(change) {
      const next = typeof change === 'function' ? change(state) : change
      if ((Object.keys(next) as (keyof T)[]).every(key => Object.is(state[key], next[key]))) return
      state = {...state, ...next}
      for (const listener of listeners) listener()
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }
}
// `pick` must return a plain value or something that is already in the store.
export function useStore<T, R>(store: Store<T>, pick: (state: T) => R): R {
  return useSyncExternalStore(store.subscribe, () => pick(store.get()))
}
