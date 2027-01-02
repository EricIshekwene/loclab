import {useSyncExternalStore} from 'react'

// wide: cards at the side. phone: cards are sheets from the bottom. low: a phone
// on its side, with a narrow rail and all bars in one row.
export type Screen = 'wide' | 'phone' | 'low'
const narrow = matchMedia('(max-width: 767px)'), low = matchMedia('(max-height: 499px) and (min-width: 560px)')
const watch = (listener: () => void) => { for (const m of [narrow, low]) m.addEventListener('change', listener); return () => { for (const m of [narrow, low]) m.removeEventListener('change', listener) } }
// Whoever works with a finger has no right button, no keys and nothing to hover with.
export const byFinger = () => matchMedia('(pointer: coarse)').matches
export const screenNow = (): Screen => low.matches ? 'low' : narrow.matches ? 'phone' : 'wide'
export const useScreen = () => useSyncExternalStore(watch, screenNow)
