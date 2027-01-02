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
// `mark` names the state of the case. A file from before its last change doesn't fit the light part any more. `behind`: time has run on since the
// file was written, so it only lacks the last motion. `moving`: real physics was on.
export interface Kept { view: Workspace; time: number; mark: string; camera: object | null; look: Look; light: Light; file?: object | null; behind?: boolean; moving?: boolean }

const about = 'loclab-case', whole = 'loclab-file', trying = 'loclab-trying'
const stores = () => { try { return [sessionStorage, localStorage] } catch { return [] } }

export const lightOf = ({workspace, settings, locks, edits, pair, events, cuts}: CaseState): Light => ({version: lightFormat, view: workspace, settings, locks, edits, pair, events, ...(cuts.length && {cuts})})
// Every page counts its steps from the start, so its own name belongs to them.
const page = Math.round(performance.timeOrigin)
/** Names a state: which change it was, then how far its clock has run and whether physics was on. */
export const markOf = ({steps, workspace, pair, locks, ticks, playing}: CaseState) => JSON.stringify([[page, steps, workspace, pair, locks], ticks, playing])
/** The same change of the case, maybe at another time of its clock? */
export const sameStep = (a: string, b: string) => JSON.stringify(JSON.parse(a)[0]) === JSON.stringify(JSON.parse(b)[0])

function read(store: Storage): Kept | null {
  try {
    const kept = JSON.parse(store.getItem(about)!) as Kept, text = store.getItem(whole), cut = text?.indexOf('\n') ?? -1, mark = text?.slice(0, cut)
    if (!kept?.light) return null
    if (!mark || !sameStep(mark, kept.mark)) return {...kept, file: null}
    return {...kept, file: JSON.parse(text!.slice(cut + 1)), behind: mark !== kept.mark, moving: !!JSON.parse(mark)[2]}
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

// The last case is the one that was changed last. Another tab may have changed its own after this one, and leaving this one doesn't make it newer.
function laterElsewhere(time: number) {
  try { const other = JSON.parse(stores()[1]?.getItem(about) ?? 'null') as Kept | null; return !!other && other.time > time && JSON.parse(other.mark)[0][0] !== page } catch { return false }
}
/** Keeps the light part. It is small enough for the last moment of a page. `time` is when the case was changed last. False where the browser keeps nothing for a reload. */
export function keepLight(kept: Omit<Kept, 'file'>) {
  const text = JSON.stringify(kept), [own, last] = stores(), put = (store?: Storage) => { try { store!.setItem(about, text); return true } catch { return false } }
  if (!laterElsewhere(kept.time)) put(last)
  return put(own)
}
/** Keeps the whole case. Where it does not fit, the light part has to do. */
export function keepWhole(mark: string, file: object, time: number) {
  const text = mark + '\n' + JSON.stringify(file), [own, last] = stores()
  for (const store of laterElsewhere(time) ? [own] : [own, last]) try { store?.setItem(whole, text) } catch { try { store.removeItem(whole) } catch { /* as above */ } }
}
