// What a person just did with mouse, finger and keys. An explanation is for somebody who asks: by resting the mouse on
// something, by going there with the keyboard, or by holding a finger on it. A page that moves under a mouse that rests,
// a tap, and a closed window that gives the focus back ask for nothing.
const at = {x: NaN, y: NaN}
let moved = -Infinity, walked = -Infinity, finger = false

if (typeof window !== 'undefined') {
  const always = {capture: true, passive: true}, touched = (e: PointerEvent) => { finger = e.pointerType === 'touch' }
  window.addEventListener('pointerdown', e => { touched(e); at.x = e.clientX; at.y = e.clientY }, always)
  window.addEventListener('pointermove', e => {
    touched(e)
    if (e.clientX === at.x && e.clientY === at.y) return
    at.x = e.clientX; at.y = e.clientY; moved = performance.now()
  }, always)
  window.addEventListener('keydown', e => { walked = /^(Tab|Arrow|Home|End|Page)/.test(e.key) ? performance.now() : -Infinity }, always)
}
/** Where the mouse is, or where the finger was last. Not a number before the first move. */
export const hand: Readonly<{x: number; y: number}> = at
const lately = (time: number, ms: number) => performance.now() - time < ms

/** Whether the mouse came here by hand, when something opens after it has rested for `wait` ms. */
export const pointed = (wait: number) => !finger && lately(moved, wait + 300)
/** Whether an explanation that wants to open was asked for. */
export const asked = (reason: string, wait: number) => reason === 'trigger-hover' ? pointed(wait) : reason === 'trigger-focus' ? lately(walked, 300) : true
