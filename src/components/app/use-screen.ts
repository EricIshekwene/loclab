import {useSyncExternalStore} from 'react'

const narrow = matchMedia('(max-width: 767px)')
const watch = (listener: () => void) => { narrow.addEventListener('change', listener); return () => narrow.removeEventListener('change', listener) }
// Phones get sheets from the bottom instead of cards at the side.
export const usePhone = () => useSyncExternalStore(watch, () => narrow.matches)
