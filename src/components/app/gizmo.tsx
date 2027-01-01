// Which way the head is seen from. Each ball is a side of the head. It turns
// with the camera, and a click flies to that side. The ball of the opposite side
// then lies hidden behind it, so another click goes there. Left and right are
// named as the locs are: L05.03 grows on the left side, as seen from the front.
import {useEffect, useRef} from 'react'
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

export function Gizmo() {
  const facing = useLab(s => s.facing)
  const balls = useRef<Partial<Record<Direction, HTMLButtonElement | null>>>({}), lines = useRef<Partial<Record<Direction, SVGLineElement | null>>>({})
  useEffect(() => {
    let last = ''
    const place = () => {
      const {camera} = lab.viewer.rig, turned = camera.quaternion.toArray().map(v => v.toFixed(3)).join()
      if (turned === last) return
      right.set(1, 0, 0).applyQuaternion(camera.quaternion); up.set(0, 1, 0).applyQuaternion(camera.quaternion); towards.set(0, 0, 1).applyQuaternion(camera.quaternion)
      const places = sides.map(([side, , , axis]) => { at.fromArray(axis); return {side, x: at.dot(right) * 35, y: -at.dot(up) * 35, depth: at.dot(towards)} })
      return () => {
        last = turned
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
  }, [])
  return (
    <div role="group" aria-label="Look from" className="relative size-28 select-none">
      <svg viewBox="-56 -56 112 112" className="absolute inset-0 size-full" aria-hidden>
        {sides.map(([side]) => <line key={side} ref={line => { lines.current[side] = line }} x1="0" y1="0" stroke="var(--edge)" strokeWidth="1.5" strokeOpacity=".55" />)}
      </svg>
      {sides.map(([side, letter, name, , key]) => (
        <Hint key={side} text={facing === side && opposite[side] ? `${name}. Click again for ${nameOf(opposite[side])!.toLowerCase()}` : name} keys={key} side="left">
          <button
            type="button" ref={ball => { balls.current[side] = ball }} aria-label={name} aria-pressed={facing === side}
            onClick={() => lab.face(facing === side && opposite[side] || side)}
            className={cn('pointer-events-auto absolute top-1/2 left-1/2 grid size-7 place-items-center rounded-full border border-edge bg-card text-[11px] font-semibold text-foreground outline-none',
              'transition-colors hover:border-primary hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
              'data-[behind=true]:bg-tile data-[behind=true]:text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground')}
          >{letter}</button>
        </Hint>
      ))}
    </div>
  )
}
