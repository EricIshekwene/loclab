// While a button or a finger is down, nothing may move on a card: what is
// pressed has to be under the pointer when it is let go, or the press is lost.
import {useState, useSyncExternalStore} from 'react'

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
