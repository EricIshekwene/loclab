// Keys for everything that is done often. They rest while you type.
import {useEffect} from 'react'
import {tell} from './tell'
import type {Direction} from '@/viewer/camera'
import {lab} from './lab'
import {canPull, tied, viewOf} from './views'

const sides: Record<string, Direction> = {'1': 'front', '2': 'crown', '3': 'back', '4': 'left', '5': 'right', '0': 'threeQuarter'}
export const keys: [string, string][] = [
  ['Space', 'Let the hair grow, or stop'], ['1 2 3 4 5', 'Front, crown, back, left side, right side'], ['0', 'Three-quarter view'], ['F', 'Bring everything back into view'],
  ['P H', 'Pull a loc, pull a hair'], ['V', 'What to show'], ['M', 'Hide all panels, or bring them back'],
  ['+ −', 'Zoom'], ['Arrow keys', 'Turn the view'], ['R', 'Stand the head upright'], ['?', 'This help'], ['Esc', 'Close the skin, put the tool down, let go of the loc, close the card'],
]

// A control that was clicked keeps the focus. Space only belongs to it when the keyboard has brought it there.
const controls = 'button, a, [role=tab], [role=switch], [role=menuitem]'
let clicked: Element | null = null

export function useKeys() {
  useEffect(() => {
    const point = (e: PointerEvent) => { clicked = (e.target as Element).closest(controls) }
    const press = (e: KeyboardEvent) => {
      if (e.key === 'Tab') clicked = null
      const {state} = lab, at = e.target as HTMLElement, mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase()
      const typing = at.matches('input:not([type=range]), textarea, [contenteditable]') || !!at.closest('[role=listbox], [role=menu]'), back = !typing || at.dataset.slot === 'number-field' && at.dataset.typing === undefined
      if (mod && key === 'k') { e.preventDefault(); lab.store.set({menu: !state.menu}); return }
      if (mod && key === 'z' && back) { e.preventDefault(); if (e.shiftKey) lab.redo(); else lab.undo(); return }
      if (mod && key === 'y' && back) { e.preventDefault(); lab.redo(); return }
      if (typing || mod || e.altKey || document.querySelector('[role=dialog][data-open], [role=alertdialog][data-open]')) return
      if (key === 'escape') {
        if (state.alone) lab.hide(false); else if (state.growing || state.rising) lab.stopHere()
        else if (state.under !== null) lab.lookUnder(null)
        // The tool that a view starts with belongs to it. It stays in the hand.
        else if (state.tool !== 'look' && state.tool !== viewOf(state.workspace).first) lab.setTool('look')
        else if (lab.case?.selected) lab.leave(); else if (state.panel) lab.show(null)
        return
      }
      const control = at.closest<HTMLElement>(controls)
      if (key === ' ' && (!control || control === clicked)) { control?.blur(); if (state.growing || state.rising) lab.stopHere(); else void lab.grow() }
      else if (key === '?') lab.store.set({dialog: 'help'})
      else if (sides[key]) lab.face(sides[key])
      else if (key === 'p' || key === 'h') {
        const tool = key === 'p' ? 'pull' : 'hair'
        if (!viewOf(state.workspace).tools.includes(tool)) return
        if (canPull(tool, state.workspace, lab.case?.settings)) lab.setTool(state.tool === tool ? 'look' : tool); else tell(tied)
      } else if (key === 'v') { lab.hide(false); lab.show(state.panel === 'show' ? null : 'show') }
      else if (key === 'm') lab.hide()
      else if (key === 'f') lab.fit()
      else if (key === 'r') void lab.act('Standing the head upright', 'straighten')
      else if (key === '+' || key === '=') lab.viewer.zoom(.8)
      else if (key === '-') lab.viewer.zoom(1.25)
      else if (key.startsWith('arrow') && at === document.querySelector('canvas')) lab.viewer.nudge(key === 'arrowleft' ? -1 : key === 'arrowright' ? 1 : 0, key === 'arrowup' ? 1 : key === 'arrowdown' ? -1 : 0)
      else return
      e.preventDefault()
    }
    addEventListener('keydown', press)
    addEventListener('pointerdown', point, true)
    return () => { removeEventListener('keydown', press); removeEventListener('pointerdown', point, true) }
  }, [])
}
