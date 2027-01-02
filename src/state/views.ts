// The three views of a head: all of it, two of its locs, or a square of its
// scalp. This table says what each of them is for and what it offers.
import type {Settings, Workspace} from '@/sim/protocol'
import type {Layer} from '@/viewer/hair'
import type {Tool} from '@/viewer/viewer'
import type {PanelName} from './lab'

export type View = Workspace
export interface ViewInfo {
  view: View
  name: string
  about: string
  // What one sees and can do there, for a tooltip.
  hint: string
  words: string
  // Shown while it opens.
  opening: string
  // The address that opens it.
  path: string
  // What the hand can do here. A loc is pulled and cut where there are locs, a single hair where it is large
  // enough to be seen. The first one is in the hand as soon as physics goes on.
  tools: Tool[]
  panels: PanelName[]
}
const panels: PanelName[] = ['hair', 'head', 'growth', 'tools', 'tests']
export const views: ViewInfo[] = [
  {view: 'head', name: 'Full head', about: 'Every loc on the head', hint: 'The whole head with all its locs', words: 'whole all locs', opening: 'Opening the full head', path: '/', tools: ['pull', 'cut', 'turn', 'move'], panels},
  {view: 'pair', name: 'Two locs', about: 'Two neighbours with all their hairs', hint: 'Two locs side by side, down to single hairs', words: 'pair close strand crop', opening: 'Opening two locs', path: '/two-locs', tools: ['pull', 'hair', 'cut', 'turn', 'move'], panels},
  {view: 'scalp', name: 'Scalp', about: 'A square of skin with single hairs', hint: 'A small square of scalp with every single hair', words: 'square skin root follicle single hair strand close', opening: 'Opening the scalp', path: '/scalp', tools: ['hair'], panels: ['hair', 'head', 'growth', 'tools']},
]
export const viewOf = (view: View) => views.find(v => v.view === view)!
// On a square of scalp there are no guides. Who looks at them in another view sees the hairs there.
// These move the hair or the head, so they need time that runs.
export const moves = (tool: Tool) => tool === 'pull' || tool === 'hair' || tool === 'turn' || tool === 'move'
export const layerIn = (view: View, layer: Layer): Layer => view === 'scalp' && layer === 'guides' ? 'hair' : layer
// The hairs of a loc that grows hair by hair can't be taken out of it yet.
export const tied = 'Single hairs of grown locs can’t be pulled yet.'
export const canPull = (tool: Tool, view: View, settings?: Settings) => tool !== 'hair' || view === 'scalp' || settings?.['hair.on'] !== true
