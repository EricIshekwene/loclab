// The address names the view on screen, and the browser's Back and Forward
// lead to the view before or after it.
import type {Workspace} from '@/sim/protocol'
import {startFrom} from './links'
import {viewOf} from './views'

const here = () => startFrom(location, document.documentElement.dataset.view).workspace
function name(view: Workspace) { document.title = view === 'head' ? 'LocLab' : viewOf(view).name + ' · LocLab' }

/** `go` opens the view of the page in the browser's history that somebody goes to. */
export function followAddress(view: Workspace, go: (view: Workspace) => void) {
  name(view)
  history.replaceState({view}, '', addressOf(view))
  addEventListener('popstate', e => go((e as PopStateEvent).state?.view ?? here()))
}
/** A new page in the browser's history, or a new name for the present one. */
export function showAddress(view: Workspace, back = false) {
  name(view)
  if (!back && history.state?.view !== view) history.pushState({view}, '', addressOf(view))
}
// A file on a disk has only one address. An address that already leads to this view stays as it is.
function addressOf(view: Workspace) {
  if (location.protocol === 'file:' || here() === view) return undefined
  const search = new URLSearchParams(location.search)
  search.delete('w')
  return viewOf(view).path + (search.size ? '?' + search : '')
}
