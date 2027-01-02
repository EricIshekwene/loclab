// What a press is meant for.
import {useState, useSyncExternalStore} from 'react'

// The second press of a double click is meant for what the first one hit. When that closes a form or opens a card, something
// else lies under the pointer, which nobody has aimed at, and it would be changed by accident. So such a press counts for nothing.
interface Press {time: number; x: number; y: number; on: Element; name: string}
const quick = 350, controls = 'button, a[href], input, textarea, label, canvas, [role=option], [role=menuitem]'
let first: Press | null = null, last: Press | null = null, stray = false, finger = false
window.addEventListener('pointerdown', e => {
  if (!e.isTrusted || !e.isPrimary || !(e.target instanceof Element)) return
  const on = e.target.closest('[data-slot=slider]') ?? e.target.closest(controls) ?? e.target, now = {time: e.timeStamp, x: e.clientX, y: e.clientY, on, name: on.getAttribute('aria-label') ?? on.textContent ?? ''}
  finger = e.pointerType !== 'mouse'
  // A button that was made anew is still the same one.
  stray = !!first && !!last && now.time - last.time < quick && Math.hypot(now.x - last.x, now.y - last.y) < (finger ? 16 : 4) && on !== first.on && !(now.name && now.name === first.name)
  last = now
  if (!stray) first = now
}, true)
// The browser counts the clicks of a mouse as its owner has set it. Two that it takes for single ones are two. It only tells its
// count after the pointer was heard, and not at all when `preventDefault` was called there.
window.addEventListener('mousedown', e => { if (stray && !finger && e.detail < 2) { stray = false; first = last } }, true)
for (const name of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick']) window.addEventListener(name, e => { if (stray && e.isTrusted) { e.stopImmediatePropagation(); if (!name.startsWith('pointer')) e.preventDefault() } }, true)

// While a button or a finger is down, nothing may move on a card: what is
// pressed has to be under the pointer when it is let go, or the press is lost.

let down = false, end: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const turn = (to: boolean) => { clearTimeout(end); if (down !== to) { down = to; for (const tell of listeners) tell() } }
// A tap tells of its mouse button only after the finger has gone, and the click comes last.
const over = () => { clearTimeout(end); end = setTimeout(turn, 0, false) }
for (const name of ['pointerdown', 'mousedown']) window.addEventListener(name, () => turn(true), true)
for (const name of ['pointerup', 'pointercancel', 'mouseup', 'contextmenu']) window.addEventListener(name, over, true)
// Without `true` this is only heard when the whole page is left, not when a field is.
window.addEventListener('blur', over)

const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell) } }

// Words that come up during a press wait for its end. Words that go away go at once.
export function useCalm(text: string) {
  const pressed = useSyncExternalStore(subscribe, () => down), [shown, show] = useState(text)
  if (shown !== text && !(pressed && text)) show(text)
  return shown
}
