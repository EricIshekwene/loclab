// The case outlives a reload and a closed tab.
//
// Whenever nothing has happened for a moment the whole case is kept as a file in
// the browser, with everything that hands did. Its light part (settings, locks,
// own values, care, the two locs) is always at hand, so that is kept in the
// moment in which the page goes away. This tab keeps its own case for a reload.
// The newest one of all tabs waits in the menu as the last case.
import {lightFormat, type CaseState, type Light, type Workspace} from '@/sim/protocol'
import type {AppState} from './lab'

// What the screen shows besides the case.
export type Look = Pick<AppState, 'layer' | 'light' | 'felt' | 'shadows' | 'grid' | 'flat'>
// `mark` names the state of the case. A file with another mark is older than the light part.
export interface Kept { view: Workspace; time: number; mark: string; camera: object | null; look: Look; light: Light; file?: object | null }

const about = 'loclab-case', whole = 'loclab-file', trying = 'loclab-trying'
const stores = () => { try { return [sessionStorage, localStorage] } catch { return [] } }

export const lightOf = ({workspace, settings, locks, edits, pair, events}: CaseState): Light => ({version: lightFormat, view: workspace, settings, locks, edits, pair, events})
export const markOf = (state: CaseState) => JSON.stringify([state.steps, state.ticks, state.locks, state.pair, state.workspace])

function read(store: Storage): Kept | null {
  try {
    const kept = JSON.parse(store.getItem(about)!) as Kept, text = store.getItem(whole), cut = text?.indexOf('\n') ?? -1
    if (!kept?.light) return null
    return {...kept, file: cut > 0 && text!.slice(0, cut) === kept.mark ? JSON.parse(text!.slice(cut + 1)) : null}
  } catch { return null }
}
/** The case that this tab had before it was loaded again. A new visit has none. A case that LocLab has broken on does not come back with every reload. */
export function readOwn(): Kept | 'broke' | null {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[], [own] = stores()
  if (!own || entry?.type !== 'reload' && entry?.type !== 'back_forward') return null
  if (!own.getItem(trying)) return read(own)
  own.removeItem(trying)
  return 'broke'
}
/** Leaves a mark while a kept case is being opened. A page that finds the mark of the one before knows that it never got there. */
export function markTrying(on: boolean) { const [own] = stores(); try { if (on) own?.setItem(trying, '1'); else own?.removeItem(trying) } catch { /* as below */ } }
/** The last case of an earlier visit. */
export function readLast(): Kept | null { const last = stores()[1]; return last ? read(last) : null }

/** Keeps the light part. It is small enough for the last moment of a page. */
export function keepLight(kept: Omit<Kept, 'file'>) {
  const text = JSON.stringify(kept)
  for (const store of stores()) try { store.setItem(about, text) } catch { /* A full or forbidden storage: then a reload starts anew. */ }
}
/** Keeps the whole case. Where it does not fit, the light part has to do. */
export function keepWhole(mark: string, file: object) {
  const text = mark + '\n' + JSON.stringify(file)
  for (const store of stores()) try { store.setItem(whole, text) } catch { try { store.removeItem(whole) } catch { /* as above */ } }
}
