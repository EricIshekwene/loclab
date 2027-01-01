// The camera rig: a real lens on a turntable. It always stays upright, turns
// around the spot that you grab and zooms towards the pointer.
import * as THREE from 'three'

export interface View { yaw: number; pitch: number; target: THREE.Vector3; distance: number; lens: number }
export interface Insets { left: number; right: number; top: number; bottom: number }

const {PI, abs, exp, log, max, min, tan} = Math
export const steepest = PI / 2 - .012
const clamp = (v: number, low: number, high: number) => min(high, max(low, v))
const around = (a: number) => { a %= 2 * PI; return a > PI ? a - 2 * PI : a <= -PI ? a + 2 * PI : a }
const ease = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
export const lens = {normal: 21, flat: 1.6}

export const directions = {
  threeQuarter: {yaw: .5, pitch: .16}, front: {yaw: 0, pitch: .07}, back: {yaw: PI, pitch: .1},
  crown: {yaw: 0, pitch: steepest}, left: {yaw: -PI / 2, pitch: .08}, right: {yaw: PI / 2, pitch: .08}, below: {yaw: 0, pitch: -steepest},
}
export type Direction = keyof typeof directions

const orient = (yaw: number, pitch: number, out = new THREE.Quaternion()) =>
  out.setFromAxisAngle(zAxis, yaw).multiply(tilt.setFromAxisAngle(xAxis, PI / 2 - pitch))
const xAxis = new THREE.Vector3(1, 0, 0), zAxis = new THREE.Vector3(0, 0, 1), tilt = new THREE.Quaternion()

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(lens.normal, 1, 1, 4000)
  yaw = directions.threeQuarter.yaw
  pitch = directions.threeQuarter.pitch
  readonly target = new THREE.Vector3(0, 8, 0)
  distance = 900
  width = 1; height = 1
  insets: Insets = {left: 0, right: 0, top: 0, bottom: 0}
  // Millimetres of the world that fit in the height of the picture.
  readonly closest = 4; readonly widest = 1400
  // Room around the subject, for the clipping planes.
  room = 420
  jitter = {x: 0, y: 0}
  reducedMotion = false

  private shift = {x: 0, y: 0}
  private flight: {from: View; to: View; start: number; time: number} | null = null
  private wheel = {left: 0, at: null as THREE.Vector3 | null}
  private glide = {yaw: 0, pitch: 0, pivot: null as THREE.Vector3 | null}
  private pointer = {time: 0, yaw: 0, pitch: 0}

  get tall() { return 2 * this.distance * tan(this.opening / 2) }
  private get opening() { return this.camera.fov / 180 * PI }
  // Pixels per millimetre at a distance in front of the camera.
  density(distance = this.distance) { return this.height / (2 * distance * tan(this.opening / 2)) }
  get busy() { return !!this.flight || abs(this.wheel.left) > 1e-3 || abs(this.glide.yaw) + abs(this.glide.pitch) > 1e-4 || this.shifting }
  // How far the middle of what is free lies from the middle of the canvas, in pixels of the page.
  get offset() { return this.shift }
  private get shifting() { const g = this.goal(); return abs(g.x - this.shift.x) + abs(g.y - this.shift.y) > .5 }
  private goal() { const {left, right, top, bottom} = this.insets; return {x: (left - right) / 2, y: (top - bottom) / 2} }

  get flying() { return !!this.flight }
  // Where the camera is, or where it is on its way to.
  get destination() {
    const to = this.flight?.to ?? this.view()
    return {to: {...to, tall: 2 * to.distance * tan(to.lens / 360 * PI)}}
  }
  // The name of the direction it looks from, when it is one with a name.
  facing(): Direction | '' {
    for (const [name, d] of Object.entries(directions) as [Direction, {yaw: number; pitch: number}][])
      if (abs(this.pitch - d.pitch) < .05 && (abs(d.pitch) > 1.5 || abs(around(this.yaw - d.yaw)) < .05)) return name
    return ''
  }

  view(): View { return {yaw: this.yaw, pitch: this.pitch, target: this.target.clone(), distance: this.distance, lens: this.camera.fov} }
  stop() { this.flight = null; this.wheel.left = 0; this.glide.yaw = this.glide.pitch = 0 }

  resize(width: number, height: number) { this.width = max(1, width); this.height = max(1, height); this.apply() }
  setInsets(insets: Insets, now = false) { this.insets = insets; if (now) { this.shift = this.goal(); this.apply() } }

  // Set the camera from the numbers above.
  apply() {
    const {camera, width, height, jitter, shift} = this
    camera.aspect = width / height
    orient(this.yaw, this.pitch, camera.quaternion)
    camera.position.set(0, 0, 1).applyQuaternion(camera.quaternion).multiplyScalar(this.distance).add(this.target)
    camera.near = max(this.distance * .02, this.distance - this.room - 260); camera.far = this.distance + this.room * 1.6 + 200
    camera.setViewOffset(width, height, -shift.x + jitter.x, -shift.y + jitter.y, width, height)
    camera.updateMatrixWorld()
  }

  // Advance animations. Returns true while something still moves.
  tick(now: number, dt: number) {
    let moving = false
    if (this.flight) {
      const {from, to, start, time} = this.flight, t = clamp((now - start) / time, 0, 1), k = ease(t)
      this.yaw = from.yaw + around(to.yaw - from.yaw) * k
      this.pitch = from.pitch + (to.pitch - from.pitch) * k
      this.target.lerpVectors(from.target, to.target, k)
      this.camera.fov = from.lens + (to.lens - from.lens) * k
      // Keep the size on screen steady while the lens changes.
      const size = (v: View) => log(v.distance * tan(v.lens / 360 * PI))
      this.distance = exp(size(from) + (size(to) - size(from)) * k) / tan(this.camera.fov / 360 * PI)
      if (t >= 1) { this.flight = null; this.yaw = around(this.yaw) }
      moving = true
    }
    if (abs(this.wheel.left) > 1e-3) {
      const part = this.reducedMotion ? 1 : 1 - exp(-dt / .055), step = this.wheel.left * part
      this.wheel.left -= step
      this.approach(exp(step), this.wheel.at!)
      moving = true
    }
    if (abs(this.glide.yaw) + abs(this.glide.pitch) > 1e-4) {
      this.turn(this.glide.yaw * dt, this.glide.pitch * dt, this.glide.pivot!)
      const fade = exp(-dt / .11)
      this.glide.yaw *= fade; this.glide.pitch *= fade
      if (abs(this.glide.yaw) + abs(this.glide.pitch) < .02) this.glide.yaw = this.glide.pitch = 0
      moving = true
    }
    if (this.shifting) {
      const g = this.goal(), part = this.reducedMotion ? 1 : 1 - exp(-dt / .09)
      this.shift.x += (g.x - this.shift.x) * part; this.shift.y += (g.y - this.shift.y) * part
      if (!this.shifting) this.shift = g
      moving = true
    }
    this.apply()
    return moving
  }

  // Turn around a fixed spot. That spot stays under the pointer.
  turn(yaw: number, pitch: number, pivot: THREE.Vector3) {
    const before = orient(this.yaw, this.pitch), next = clamp(this.pitch + pitch, -steepest, steepest)
    this.yaw = around(this.yaw + yaw); this.pitch = next
    const move = orient(this.yaw, this.pitch).multiply(before.invert())
    this.target.sub(pivot).applyQuaternion(move).add(pivot)
    this.apply()
  }
  // Pointer steps in pixels while turning.
  drag(dx: number, dy: number, pivot: THREE.Vector3, now: number) {
    // The front of a head follows the pointer one to one.
    const k = clamp(1 / (105 * this.density()), .0026, .0066), yaw = -dx * k, pitch = dy * k
    this.stop()
    this.turn(yaw, pitch, pivot)
    const dt = max(.004, (now - this.pointer.time) / 1000), mix = min(1, dt / .05)
    this.pointer.yaw += (yaw / dt - this.pointer.yaw) * mix; this.pointer.pitch += (pitch / dt - this.pointer.pitch) * mix
    this.pointer.time = now
  }
  // Let go of the pointer: a short glide in the same direction.
  release(pivot: THREE.Vector3, now: number) {
    if (!this.reducedMotion && now - this.pointer.time < 50) {
      this.glide = {yaw: clamp(this.pointer.yaw, -5, 5), pitch: clamp(this.pointer.pitch, -4, 4), pivot: pivot.clone()}
    }
    this.pointer.yaw = this.pointer.pitch = 0
  }
  // Slide the picture so that the grabbed spot follows the pointer.
  pan(dx: number, dy: number, depth: number) {
    const mm = 1 / this.density(depth)
    this.stop()
    this.target.addScaledVector(right.set(1, 0, 0).applyQuaternion(this.camera.quaternion), -dx * mm)
      .addScaledVector(right.set(0, 1, 0).applyQuaternion(this.camera.quaternion), dy * mm).clampLength(0, 700)
    this.apply()
  }
  // Move towards a spot. It stays where it is in the picture.
  approach(factor: number, spot: THREE.Vector3) {
    const limit = clamp(factor, this.closest / this.tall, this.widest / this.tall)
    this.target.sub(spot).multiplyScalar(limit).add(spot)
    this.distance *= limit
    this.apply()
  }
  scroll(amount: number, spot: THREE.Vector3) {
    this.flight = null; this.glide.yaw = this.glide.pitch = 0
    this.wheel.left = clamp(this.wheel.left + amount, -1.6, 1.6); this.wheel.at = spot.clone()
  }

  fly(to: Partial<View>, now: number, time = 420) {
    const from = this.view(), goal = {...from, ...to}
    this.stop()
    // The size of the subject should not change with the lens alone.
    if (to.lens && !to.distance) goal.distance = from.distance * tan(from.lens / 360 * PI) / tan(goal.lens / 360 * PI)
    this.flight = {from, to: {...goal, target: goal.target.clone()}, start: now, time: this.reducedMotion ? 1 : time}
  }

  // The view in a given direction that shows all points inside the free area.
  frame(points: Float32Array, yaw: number, pitch: number, margin = 1.08): View {
    const {insets, width, height} = this, back = orient(yaw, pitch).invert(), half = tan(this.opening / 2)
    const free = {w: max(80, width - insets.left - insets.right), h: max(80, height - insets.top - insets.bottom)}
    const ty = half * free.h / height / margin, tx = half * free.w / height / margin
    let a = -Infinity, b = -Infinity, c = -Infinity, d = -Infinity
    for (let i = 0; i < points.length; i += 3) {
      const p = spot.set(points[i], points[i + 1], points[i + 2]).applyQuaternion(back)
      a = max(a, p.z + p.x / tx); b = max(b, p.z - p.x / tx); c = max(c, p.z + p.y / ty); d = max(d, p.z - p.y / ty)
    }
    // The tightest distance for each direction, and the middle that goes with it.
    const x = (a - b) / 2 * tx, y = (c - d) / 2 * ty, far = max((a + b) / 2, (c + d) / 2)
    // The turning point lies in the middle of the subject, not at its front.
    let near = Infinity, deep = -Infinity
    for (let i = 0; i < points.length; i += 3) { const z = spot.set(points[i], points[i + 1], points[i + 2]).applyQuaternion(back).z; near = min(near, z); deep = max(deep, z) }
    const middle = (near + deep) / 2
    return {yaw, pitch, target: new THREE.Vector3(x, y, middle).applyQuaternion(orient(yaw, pitch)), distance: clamp(far - middle, 20, 60000), lens: this.camera.fov}
  }

  // Do all points lie in the free area, from where the camera is or is on its way to?
  sees(points: Float32Array, room = 4) {
    const {insets, width, height} = this, {to} = this.destination, back = orient(to.yaw, to.pitch).invert(), zoom = height / to.tall * to.distance, middle = this.goal()
    for (let i = 0; i < points.length; i += 3) {
      const p = spot.set(points[i], points[i + 1], points[i + 2]).sub(to.target).applyQuaternion(back), depth = to.distance - p.z
      const x = width / 2 + middle.x + zoom * p.x / depth, y = height / 2 + middle.y - zoom * p.y / depth
      if (depth <= 0 || x < insets.left - room || x > width - insets.right + room || y < insets.top - room || y > height - insets.bottom + room) return false
    }
    return true
  }

  // The ray under a point of the canvas, in pixels. The small shifts of a smooth
  // picture cancel out in what is seen, so they don't count for the pointer.
  ray(x: number, y: number, out = new THREE.Raycaster()) {
    const {jitter} = this
    out.setFromCamera(new THREE.Vector2((x - jitter.x) / this.width * 2 - 1, 1 - (y - jitter.y) / this.height * 2), this.camera)
    return out
  }
  // Where a point of the world is on the canvas, in pixels. `z` is its depth.
  project(p: THREE.Vector3) {
    const v = spot.copy(p).applyMatrix4(this.camera.matrixWorldInverse), depth = -v.z
    v.applyMatrix4(this.camera.projectionMatrix)
    return {x: (v.x + 1) / 2 * this.width + this.jitter.x, y: (1 - v.y) / 2 * this.height + this.jitter.y, depth}
  }

  // Saved cases describe the camera by its height in mm, as earlier versions did.
  record() { return {yaw: this.yaw, pitch: this.pitch, height: this.tall, center: this.target.toArray(), lens: this.camera.fov} }
  fromRecord(r: {yaw: number; pitch: number; height: number; center: number[]; lens?: number}): View {
    const open = r.lens ?? this.camera.fov
    return {yaw: r.yaw, pitch: clamp(r.pitch, -steepest, steepest), target: new THREE.Vector3(...r.center as [number, number, number]), distance: r.height / (2 * tan(open / 360 * PI)), lens: open}
  }
}
const right = new THREE.Vector3(), spot = new THREE.Vector3()
