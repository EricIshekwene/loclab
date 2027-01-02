// Which way the head is seen from. It turns with the camera, and a drag on it turns
// the camera. Each ball is a side of the head, and a click flies to that side. The
// ball of the opposite side then lies hidden behind it, so another click goes there.
// Left and right are named as the locs are: L05.03 grows on the left side, as seen
// from the front.
import {useEffect, useRef, useState, type MouseEvent, type PointerEvent as Press} from 'react'
import * as THREE from 'three'
import {cn} from 'cn'
import {lab, useLab} from '@/state/lab'
import type {Direction} from '@/viewer/camera'
import {Hint} from './hint'

const sides: [Direction, string, string, [number, number, number], string?][] = [
  ['front', 'F', 'Front', [0, -1, 0], '1'], ['back', 'B', 'Back', [0, 1, 0], '3'], ['left', 'L', 'Left side', [-1, 0, 0], '4'],
  ['right', 'R', 'Right side', [1, 0, 0], '5'], ['crown', 'C', 'Crown', [0, 0, 1], '2'],
]
const opposite: Partial<Record<Direction, Direction>> = {front: 'back', back: 'front', left: 'right', right: 'left'}
const nameOf = (side?: Direction) => sides.find(s => s[0] === side)?.[2]
const right = new THREE.Vector3(), up = new THREE.Vector3(), towards = new THREE.Vector3(), at = new THREE.Vector3()

// On a small screen it is smaller and has no plate, which would lie over the hair.
export function Gizmo({small = false}: {small?: boolean}) {
  const reach = small ? 25 : 35, half = small ? 40 : 56
  const facing = useLab(s => s.facing), [turning, setTurning] = useState(false), dragged = useRef(false), figure = useRef<HTMLDivElement>(null)
  const balls = useRef<Partial<Record<Direction, HTMLButtonElement | null>>>({}), lines = useRef<Partial<Record<Direction, SVGLineElement | null>>>({}), disc = useRef<SVGEllipseElement>(null)
  useEffect(() => {
    let last = ''
    const place = () => {
      const {camera} = lab.viewer.rig, turned = camera.quaternion.toArray().map(v => v.toFixed(3)).join()
      if (turned === last) return
      right.set(1, 0, 0).applyQuaternion(camera.quaternion); up.set(0, 1, 0).applyQuaternion(camera.quaternion); towards.set(0, 0, 1).applyQuaternion(camera.quaternion)
      const places = sides.map(([side, , , axis]) => { at.fromArray(axis); return {side, x: at.dot(right) * reach, y: -at.dot(up) * reach, depth: at.dot(towards)} }), open = Math.abs(towards.z) * reach
      return () => {
        last = turned
        disc.current?.setAttribute('ry', open.toFixed(1))
        for (const {side, x, y, depth} of places) {
          const ball = balls.current[side], line = lines.current[side]
          if (ball) {
            ball.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(.86 + .14 * depth).toFixed(3)})`
            ball.style.zIndex = String(Math.round(10 + 9 * depth))
            ball.dataset.behind = String(depth < -.15)
          }
          line?.setAttribute('x2', x.toFixed(1)); line?.setAttribute('y2', y.toFixed(1))
        }
      }
    }
    place()?.()
    return lab.onFrame(place)
  }, [reach])
  // The model turns as if the ball under the pointer was held. A press that does not move stays a click.
  const press = (e: Press<HTMLDivElement>) => {
    dragged.current = false
    if (e.button !== 0 || !e.isPrimary) return
    const plate = e.currentTarget, {pointerId} = e, {orbit} = lab.viewer, over = new AbortController(), {signal} = over
    let {clientX: x, clientY: y} = e
    addEventListener('pointermove', (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      if (!dragged.current) {
        if (Math.hypot(e.clientX - x, e.clientY - y) < 3) return
        dragged.current = true
        plate.setPointerCapture(pointerId)
        orbit.start()
        setTurning(true)
      }
      orbit.move(e.clientX - x, e.clientY - y, e.timeStamp)
      x = e.clientX; y = e.clientY
    }, {signal})
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      over.abort()
      if (dragged.current) { orbit.end(e.timeStamp); setTurning(false) }
    }
    addEventListener('pointerup', end, {signal}); addEventListener('pointercancel', end, {signal})
  }
  // The click that comes at the end of a drag is none. One from the keyboard always counts.
  const click = (e: MouseEvent) => { if (dragged.current && e.detail) e.stopPropagation() }
  // A finger is wider than a ball, so a press close to one means the nearest. The one in front counts first.
  const beside = (e: MouseEvent) => {
    const near = Object.values(balls.current).filter(ball => !!ball).map(ball => { const {left, top, width, height} = ball.getBoundingClientRect(); return {ball, far: Math.hypot(e.clientX - left - width / 2, e.clientY - top - height / 2)} }).sort((a, b) => a.far - b.far)[0]
    if (near && near.far < 24) near.ball.click()
  }
  // Left and right could also be those of the person. Here they never are, so the hint says it.
  const told = (side: Direction, name: string) => [side === 'left' || side === 'right' ? `${name}, as you see the face` : name, ...facing === side && opposite[side] ? [`Click again for ${nameOf(opposite[side])!.toLowerCase()}`] : []].join('. ')
  // The hints stand beside the whole figure. Right beside a ball they would cover the next one.
  return (
    <div
      ref={figure} role="group" aria-label="Look from" data-turns onPointerDown={press} onClickCapture={click} data-turning={turning}
      className={cn('pointer-events-auto relative cursor-grab touch-none rounded-full select-none data-[turning=true]:cursor-grabbing', small ? 'size-20' : 'size-28')}
    >
      <Hint text="Drag to turn the model. Click a letter to look from there" side="left" beside={figure} off={turning}>
        <div className={cn('absolute inset-0 rounded-full', !small && 'floating')} onClick={beside} />
      </Hint>
      <svg viewBox={`${-half} ${-half} ${2 * half} ${2 * half}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
        {/* The turntable that the model stands on, seen as the camera sees it. */}
        <ellipse ref={disc} rx={reach} fill="var(--tile)" fillOpacity=".7" stroke="var(--line)" />
        {sides.map(([side]) => <line key={side} ref={line => { lines.current[side] = line }} x1="0" y1="0" stroke="var(--edge)" strokeWidth="1.5" strokeOpacity=".55" />)}
      </svg>
      {sides.map(([side, letter, name, , key]) => (
        <Hint key={side} text={told(side, name)} keys={key} side="left" beside={figure} off={turning}>
          <button
            type="button" ref={ball => { balls.current[side] = ball }} aria-label={name} aria-pressed={facing === side}
            onClick={() => lab.face(facing === side && opposite[side] || side)}
            className={cn('absolute top-1/2 left-1/2 grid place-items-center rounded-full border border-edge bg-card text-[11px] font-semibold text-foreground outline-none', small ? 'size-6' : 'size-7',
              'transition-colors hover:border-primary hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50', turning && 'cursor-grabbing',
              'data-[behind=true]:bg-tile data-[behind=true]:text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground')}
          >{letter}</button>
        </Hint>
      ))}
    </div>
  )
}
