// Keys for everything that is done often. They rest while you type.
import {useEffect} from 'react'
import {tell} from './tell'
import type {Direction} from '@/viewer/camera'
import {cancels, lab} from './lab'
import {canPull, tied, viewOf} from './views'

const sides: Record<string, Direction> = {'1': 'front', '2': 'crown', '3': 'back', '4': 'left', '5': 'right', '0': 'threeQuarter'}
export const keys: [string, string][] = [
  ['Space', 'Switch real physics on, or off'], ['1 2 3 4 5', 'Front, crown, back, left side, right side'], ['0', 'Three-quarter view'], ['F', 'Bring everything back into view'],
  ['P H', 'Pull a loc, pull a hair'], ['C', 'Cut a loc'], ['V', 'What to show'], ['M', 'Hide all panels, or bring them back'],
  ['+ −', 'Zoom'], ['Arrow keys', 'Turn the view'], ['R', 'Stand the head upright'], ['?', 'This help'], ['Esc', 'Stop what takes long, close the skin, switch physics off, let go of the loc, close the card'],
]

// A control that was clicked keeps the focus, and gets it back when its window closes. Space only belongs to it when the keyboard has brought it there.
const controls = 'button, a, [role=tab], [role=switch], [role=menuitem]'
let byKeys = false
// What only stands there because the pointer rests on something does not take the keys for itself: a name, and an explanation that does not hold the focus.
const passing = (e: Element) => e.matches('[data-slot=tooltip-content]') || e.matches('[data-slot=popover-content]') && !e.contains(document.activeElement)
const windows = '[role=dialog][data-open], [role=alertdialog][data-open]', notes = '[data-slot=tooltip-content][data-open], [data-slot=popover-content][data-open]'
const lists = '[role=listbox], [role=menu]'
const all = (what: string) => [...document.querySelectorAll(what)]

export function useKeys() {
  useEffect(() => {
    const point = () => { byKeys = false }
    let done: KeyboardEvent | null = null
    const press = (e: KeyboardEvent) => {
      if (e === done) return
      done = e
      // Without a picture there is nothing to work on.
      if (!lab.viewer) return
      const {state} = lab, at = e.target as HTMLElement, mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase()
      if (key === 'tab' || key.startsWith('arrow') && at.closest(controls)) byKeys = true
      const typing = at.matches('input:not([type=range]), textarea, [contenteditable]') || !!at.closest('[role=listbox], [role=menu]'), back = !typing || at.dataset.slot === 'number-field' && at.dataset.typing === undefined
      if (mod && key === 'k') { e.preventDefault(); lab.store.set({menu: !state.menu}); return }
      if (mod && key === 'z' && back) { e.preventDefault(); if (e.shiftKey) lab.redo(); else lab.undo(); return }
      if (mod && key === 'y' && back) { e.preventDefault(); lab.redo(); return }
      // A number field takes the first Esc for what was typed. The next one does what it does everywhere.
      const left = key === 'escape' && at.dataset.slot === 'number-field'
      if (typing && !left || mod || e.altKey || all(windows).some(e => !passing(e))) return
      if (key === 'escape') {
        if (state.alone) lab.hide(false); else if (lab.stoppable) lab.stopHere()
        else if (state.task?.stop) state.task.stop(); else if (cancels(state)) lab.cancel()
        else if (state.plan) lab.store.set({plan: null})
        else if (state.under !== null) lab.lookUnder(null)
        else if (state.physics) void lab.physics(false)
        else if (state.tool !== 'look') lab.setTool('look')
        else if (lab.case?.selected) lab.leave(); else if (state.panel) lab.show(null)
        return
      }
      const control = at.closest<HTMLElement>(controls)
      if (key === ' ' && !(control && byKeys)) { control?.blur(); if (lab.stoppable) lab.stopHere(); else void lab.physics() }
      else if (key === '?') lab.store.set({dialog: 'help'})
      else if (sides[key]) lab.face(sides[key])
      else if (key === 'p' || key === 'h' || key === 'c') {
        const tool = key === 'p' ? 'pull' : key === 'h' ? 'hair' : 'cut'
        if (!viewOf(state.workspace).tools.includes(tool)) return
        if (canPull(tool, state.workspace, lab.case?.settings)) lab.setTool(state.tool === tool ? 'look' : tool); else tell(tied)
      } else if (key === 'v') { lab.hide(false); lab.show(state.panel === 'show' ? null : 'show') }
      else if (key === 'm') lab.hide()
      else if (key === 'f') lab.fit()
      else if (key === 'r') void lab.upright()
      else if (key === '+' || key === '=') lab.viewer.zoom(.8)
      else if (key === '-') lab.viewer.zoom(1.25)
      else if (key.startsWith('arrow') && at.closest('canvas, [data-turns]')) lab.viewer.nudge(key === 'arrowleft' ? -1 : key === 'arrowright' ? 1 : 0, key === 'arrowup' ? 1 : key === 'arrowdown' ? -1 : 0)
      else return
      e.preventDefault()
    }
    // At Escape such a name goes, and nobody behind it would hear of the key. So a window below it gets one of its own,
    // unless this one took back what was being typed there, or closed a list that was open in it.
    const first = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e === done || !all(notes).some(passing)) return
      if (!all(windows).some(w => !passing(w))) { press(e); return }
      const at = e.target as HTMLElement, typing = at.dataset.typing
      if (all(lists).length) return
      requestAnimationFrame(() => {
        if (typing !== at.dataset.typing) return
        done = new KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', bubbles: true, cancelable: true})
        ;(document.activeElement ?? document.body).dispatchEvent(done)
      })
    }
    addEventListener('keydown', first, true)
    addEventListener('keydown', press)
    addEventListener('pointerdown', point, true)
    return () => { removeEventListener('keydown', first, true); removeEventListener('keydown', press); removeEventListener('pointerdown', point, true) }
  }, [])
}
