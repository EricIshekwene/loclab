// The camera rig: a real lens on a turntable, as in CAD programs.
//
// It always stands upright. While the whole model is in the picture the view
// turns around the middle of the model, so the model keeps its place on the
// screen. Close up it turns around the surface in the middle of the picture, and
// keeps its distance to it. It zooms in towards the pointer, and out again back
// to the middle. The camera never gets into the skin, and the model can't be
// pushed out of the picture.
import * as THREE from 'three'

export interface View { yaw: number; pitch: number; target: THREE.Vector3; distance: number; lens: number }
export interface Insets { left: number; right: number; top: number; bottom: number }
// What the view is about, in the room: points around all of it, its middle and half of its size.
export interface Subject { points: Float32Array; middle: THREE.Vector3; half: THREE.Vector3 }
// How far the skin reaches from a point in a direction, in mm. 0 when it lies outside all along.
export type Skin = (from: THREE.Vector3, way: THREE.Vector3) => number

const {PI, abs, cos, exp, hypot, log, max, min, sin, sqrt, tan} = Math
export const steepest = PI / 2 - .012
const clamp = (v: number, low: number, high: number) => min(high, max(low, v))
const around = (a: number) => { a %= 2 * PI; return a > PI ? a - 2 * PI : a <= -PI ? a + 2 * PI : a }
const ease = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
export const lens = {normal: 21, flat: 1.6}

export const directions = {
  threeQuarter: {yaw: .5, pitch: .16}, front: {yaw: 0, pitch: .07}, back: {yaw: PI, pitch: .1},
  crown: {yaw: 0, pitch: steepest}, left: {yaw: -PI / 2, pitch: .08}, right: {yaw: PI / 2, pitch: .08},
}
export type Direction = keyof typeof directions

const orient = (yaw: number, pitch: number, out = new THREE.Quaternion()) =>
  out.setFromAxisAngle(zAxis, yaw).multiply(tilt.setFromAxisAngle(xAxis, PI / 2 - pitch))
const xAxis = new THREE.Vector3(1, 0, 0), zAxis = new THREE.Vector3(0, 0, 1), tilt = new THREE.Quaternion()

// With less than this share of the model in the height of the picture, the view is a close-up.
const closeUp = .62
// Directions around the one to the camera, in which the skin is looked for as well. What lies to the
// side counts less, by 2.3 times the size of the model for each radian. So the camera gives way early
// and smoothly before an ear or the chin comes between, and never jumps.
const ring = [.045, .09, .17, .28].flatMap(r => Array.from({length: 8}, (_, i) => [r * cos(i * PI / 4), r * sin(i * PI / 4), r * 2.3]))

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(lens.normal, 1, 1, 4000)
  yaw = directions.threeQuarter.yaw
  pitch = directions.threeQuarter.pitch
  readonly target = new THREE.Vector3(0, 8, 0)
  distance = 900
  width = 1; height = 1
  insets: Insets = {left: 0, right: 0, top: 0, bottom: 0}
  subject: Subject = {points: new Float32Array([-90, -105, -147, 90, 120, 160]), middle: new THREE.Vector3(0, 8, 0), half: new THREE.Vector3(90, 112, 154)}
  skin: Skin | null = null
  // How far down one can look from below.
  lowest = -steepest
  // Millimetres of the world that fit in the height of the picture.
  readonly closest = 4
  // Room around the subject, for the clipping planes.
  room = 420
  jitter = {x: 0, y: 0}
  reducedMotion = false

  // The distance that was chosen. The camera is further away while skin is in between.
  private rest = 900
  // How far it stays from skin that lies before the target.
  private clear = 0
  // How far the model reaches from its upright axis.
  private round = 140
  private readonly pivot = new THREE.Vector3(0, 8, 0)
  private fitted = false
  private shift = {x: 0, y: 0}
  private flight: {from: View; to: View; start: number; time: number; hop: number} | null = null
  private wheel = {left: 0, at: null as THREE.Vector3 | null}
  private glide = {yaw: 0, pitch: 0}
  private pointer = {time: 0, yaw: 0, pitch: 0}

  get tall() { return 2 * this.distance * tan(this.opening / 2) }
  private get opening() { return this.camera.fov / 180 * PI }
  // Pixels per millimetre at a distance in front of the camera.
  density(distance = this.distance) { return this.height / (2 * distance * tan(this.opening / 2)) }
  get busy() { return !!this.flight || this.coasts || this.shifting }
  // Does a turn or a zoom by hand still run out?
  get coasts() { return abs(this.wheel.left) > 1e-3 || abs(this.glide.yaw) + abs(this.glide.pitch) > 1e-4 }
  // How far the middle of the view lies from the middle of the canvas, in pixels of the page.
  get offset() { return this.shift }
  // Where the middle of the model comes to rest.
  get centre() { return this.goal }
  private get shifting() { const g = this.goal; return abs(g.x - this.shift.x) + abs(g.y - this.shift.y) > .5 }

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

  // ---- The model in the picture -------------------------------------------------

  resize(width: number, height: number) { this.width = max(1, width); this.height = max(1, height); this.place(); this.apply() }
  setInsets(insets: Insets, now = false) { this.insets = insets; this.place(); if (now) { this.shift = {...this.goal}; this.apply() } }
  about(subject: Subject) {
    const {points, middle} = this.subject = subject
    this.round = 0
    for (let i = 0; i < points.length; i += 3) this.round = max(this.round, hypot(points[i] - middle.x, points[i + 1] - middle.y))
    this.place()
  }

  // The part of the picture that no card covers, as half angles of the lens. Where little is lost by it, it is
  // as wide on both sides of the middle, so that the model can stand in the middle of the screen.
  private free(margin: number) {
    const {insets: {left, right, top, bottom}, width, height} = this, half = tan(this.opening / 2) / height / margin, all = width - left - right, even = width - 2 * max(left, right)
    return {across: half * max(80, even > .8 * all ? even : all), up: half * max(80, height - top - bottom)}
  }
  // The distance from which the whole model is in the free part, however it is turned around its upright
  // axis. Each point runs in a circle around that axis, and where it gets furthest out follows from that.
  private roomFor(pitch: number) {
    const {known, camera: {fov}} = this
    if (known.pitch === pitch && known.fov === fov) return known.far
    const {points, middle} = this.subject, {across, up} = this.free(1.08), c = cos(pitch), s = sin(pitch), wide = hypot(c, 1 / across)
    let far = 20
    for (let i = 0; i < points.length; i += 3) {
      const r = hypot(points[i] - middle.x, points[i + 1] - middle.y), h = points[i + 2] - middle.z
      far = max(far, h * s + r * wide, h * s + r * c + abs(h * c - r * s) / up, h * s - r * c + abs(h * c + r * s) / up)
    }
    this.known = {pitch, fov, far: min(far, 60000)}
    return this.known.far
  }
  // It is asked for every picture, and changes only with the direction, the lens, the model and the screen.
  private known = {pitch: NaN, fov: 0, far: 0}
  // All of the model from a direction, with its middle in the middle.
  whole(yaw = this.yaw, pitch = this.pitch): View { return {yaw, pitch, target: this.subject.middle.clone(), distance: this.roomFor(pitch), lens: this.camera.fov} }
  // Has somebody zoomed or moved the picture, so that it is no longer the whole model in the middle?
  get moved() { return this.strays(.94, 1.3, .025) }
  strays(near: number, far: number, aside: number) {
    const {to} = this.destination, fit = this.roomFor(to.pitch) * tan(this.opening / 2) / tan(to.lens / 360 * PI), size = to.distance / fit
    return size < near || size > far || to.target.distanceTo(this.subject.middle) > aside * to.tall
  }
  private get home() { return 2 * this.roomFor(this.pitch) * tan(this.opening / 2) }

  // Where the middle of the view lies on the canvas: in the middle of the screen, and only as far to
  // the side as a card would otherwise cover the model. From above to below it lies in the middle of what is free.
  private goal = {x: 0, y: 0}
  private place() { this.known.pitch = NaN; this.goal = this.middleAt(this.destination.to.pitch) }
  private middleAt(pitch: number) {
    const {insets: {left, right, top, bottom}, width, height} = this, {points, middle} = this.subject, far = this.roomFor(pitch), c = cos(pitch), s = sin(pitch)
    let wide = 0
    for (let i = 0; i < points.length; i += 3) {
      const r = hypot(points[i] - middle.x, points[i + 1] - middle.y), h = points[i + 2] - middle.z
      wide = max(wide, r / sqrt(max(1, (far - h * s) ** 2 - (r * c) ** 2)))
    }
    const half = min(wide * 1.08 * height / (2 * tan(this.opening / 2)), max(80, width - left - right) / 2)
    return {x: clamp(width / 2, left + half, max(left + half, width - right - half)) - width / 2, y: (top - bottom) / 2}
  }

  // ---- The camera in the room -------------------------------------------------

  // How far the skin reaches from the target towards the camera.
  private before() {
    const {skin, target, camera, rest} = this, size = this.subject.half.length()
    if (!skin) return 0
    outward.set(0, 0, 1).applyQuaternion(camera.quaternion)
    let out = skin(target, outward)
    // From far away nothing can come in between.
    if (rest > 3 * size) return out
    for (const [x, y, less] of ring) out = max(out, skin(target, spot.set(x, y, 1).normalize().applyQuaternion(camera.quaternion)) - less * size)
    return out
  }
  // The least distance to skin that lies in front of the target.
  private get least() { return clamp(.02 * this.home, 1, 8) }

  // Set the camera from the numbers above.
  apply() {
    const {camera, width, height, jitter, shift} = this
    camera.aspect = width / height
    orient(this.yaw, this.pitch, camera.quaternion)
    const before = this.before()
    this.distance = before ? max(this.rest, before + max(this.clear, this.least)) : this.rest
    camera.position.set(0, 0, 1).applyQuaternion(camera.quaternion).multiplyScalar(this.distance).add(this.target)
    camera.near = max(this.distance * .02, this.distance - this.room - 260); camera.far = this.distance + this.room * 1.6 + 200
    camera.setViewOffset(width, height, -shift.x + jitter.x, -shift.y + jitter.y, width, height)
    camera.updateMatrixWorld()
  }

  // Advance animations. Returns true while something still moves.
  tick(now: number, dt: number) {
    let moving = false
    if (this.flight) {
      const {from, to, start, time, hop} = this.flight, t = clamp((now - start) / time, 0, 1), k = ease(t)
      this.yaw = from.yaw + around(to.yaw - from.yaw) * k
      this.pitch = from.pitch + (to.pitch - from.pitch) * k
      this.target.lerpVectors(from.target, to.target, k)
      this.camera.fov = from.lens + (to.lens - from.lens) * k
      // Keep the size on screen steady while the lens changes.
      const size = (v: View) => log(v.distance * tan(v.lens / 360 * PI))
      this.rest = exp(size(from) + (size(to) - size(from)) * k + hop * 4 * k * (1 - k)) / tan(this.camera.fov / 360 * PI)
      if (t >= 1) { this.flight = null; this.yaw = around(this.yaw); this.place() }
      moving = true
    }
    if (abs(this.wheel.left) > 1e-3) {
      const part = this.reducedMotion ? 1 : 1 - exp(-dt / .055), step = this.wheel.left * part
      this.wheel.left -= step
      this.approach(exp(step), this.wheel.at)
      moving = true
    }
    if (abs(this.glide.yaw) + abs(this.glide.pitch) > 1e-4) {
      // As far as it gets in this time while it slows down, however long that is.
      const fade = exp(-dt / .09), way = .09 * (1 - fade)
      this.turn(this.glide.yaw * way, this.glide.pitch * way)
      this.glide.yaw *= fade; this.glide.pitch *= fade
      if (abs(this.glide.yaw) + abs(this.glide.pitch) < .02) this.glide.yaw = this.glide.pitch = 0
      moving = true
    }
    if (this.shifting) {
      const g = this.goal, part = this.reducedMotion ? 1 : 1 - exp(-dt / .09)
      this.shift.x += (g.x - this.shift.x) * part; this.shift.y += (g.y - this.shift.y) * part
      if (!this.shifting) this.shift = {...g}
      moving = true
    }
    this.apply()
    return moving
  }

  // ---- Turning, moving, zooming ---------------------------------------------------

  get close() { return this.tall < closeUp * this.home }
  // Takes hold of what the view turns around from here on. `front` is the surface in the middle of the
  // picture. The picture stays as it is.
  hold(front: () => THREE.Vector3 | null) {
    this.stop()
    this.rest = this.distance
    this.fitted = !this.moved
    if (this.close) {
      const found = front()
      if (found) {
        // Hair can hang right before the camera. It never gets closer than zooming in would bring it.
        const depth = max(this.project(found).depth, this.closest / (2 * tan(this.opening / 2)))
        this.target.copy(this.camera.position).addScaledVector(outward.set(0, 0, -1).applyQuaternion(this.camera.quaternion), depth)
        this.rest = this.distance = depth
      }
      this.pivot.copy(this.target)
      // What lies in front stays as large as it is, also when the view comes around to another side.
      this.clear = min(.36 * this.home, max(0, this.distance - this.before()))
    } else { this.pivot.copy(this.subject.middle); this.clear = 0 }
  }
  // Turns around what is held. That keeps its place on the screen.
  turn(yaw: number, pitch: number) {
    const before = orient(this.yaw, this.pitch), {pivot} = this
    this.tied(() => {
      this.yaw = around(this.yaw + yaw); this.pitch = clamp(this.pitch + pitch, min(this.lowest, this.pitch), steepest)
      this.target.sub(pivot).applyQuaternion(orient(this.yaw, this.pitch).multiply(before.invert())).add(pivot)
    })
    // Long hair needs more room from the front than from above. The camera steps back for it.
    if (this.fitted && pitch) this.rest = max(this.rest, this.roomFor(this.pitch))
    this.apply()
  }
  // The middle of the picture stays on the model, seen from wherever. Where it was beside it already it gets no further.
  private tied(move: () => void) {
    const beside = () => {
      const turned = orient(this.yaw, this.pitch), v = spot.copy(this.target).sub(this.subject.middle).applyQuaternion(tilt.copy(turned).invert())
      return {turned, x: v.x, y: v.y, across: this.round, up: this.subject.half.z * cos(this.pitch) + this.round * abs(sin(this.pitch))}
    }
    const was = beside()
    move()
    const now = beside(), {turned} = now, across = abs(was.x) > was.across + .01 ? abs(was.x) : now.across, up = abs(was.y) > was.up + .01 ? abs(was.y) : now.up
    this.target.add(spot.set(clamp(now.x, -across, across) - now.x, clamp(now.y, -up, up) - now.y, 0).applyQuaternion(turned))
  }
  // How far one pixel of a drag turns the view: a little more than the front of the model would follow the pointer.
  get grain() { const {half} = this.subject; return clamp(1.6 / (max(half.x, half.y) * this.density()), .003, .0075) }
  // Pointer steps in pixels while turning.
  drag(dx: number, dy: number, now: number, grain = this.grain) {
    const yaw = -dx * grain, pitch = dy * grain
    this.glide.yaw = this.glide.pitch = 0
    this.turn(yaw, pitch)
    const dt = max(.004, (now - this.pointer.time) / 1000), mix = min(1, dt / .05)
    this.pointer.yaw += (yaw / dt - this.pointer.yaw) * mix; this.pointer.pitch += (pitch / dt - this.pointer.pitch) * mix
    this.pointer.time = now
  }
  // Let go of the pointer: a short glide in the same direction.
  release(now: number) {
    if (!this.reducedMotion && now - this.pointer.time < 50) this.glide = {yaw: clamp(this.pointer.yaw, -4, 4), pitch: clamp(this.pointer.pitch, -3, 3)}
    this.pointer.yaw = this.pointer.pitch = 0
  }
  // Slides the picture so that the spot that is held follows the pointer, as far as the model reaches.
  pan(dx: number, dy: number, depth: number) {
    const mm = 1 / this.density(depth)
    this.tied(() => this.target.add(spot.set(-dx * mm, dy * mm, 0).applyQuaternion(this.camera.quaternion)))
    this.apply()
  }
  // Closer: towards a spot, which stays where it is in the picture. Away again: back to where the whole model is in the middle.
  approach(factor: number, at: THREE.Vector3 | null) {
    const {home, tall, target} = this, {middle} = this.subject, next = clamp(tall * factor, this.closest, max(tall, 2 * home)), by = next / tall
    this.rest = this.distance; this.clear = 0
    if (by < 1) { const to = at ?? middle; target.sub(to).multiplyScalar(by).add(to) }
    else target.sub(middle).multiplyScalar(tall < .95 * home ? max(0, home - next) / (home - tall) : by ** -4).add(middle)
    this.rest *= by
    this.apply()
  }
  scroll(amount: number, at: THREE.Vector3 | null) {
    this.flight = null; this.glide.yaw = this.glide.pitch = 0
    this.wheel.left = clamp(this.wheel.left + amount, -1.6, 1.6); this.wheel.at = at?.clone() ?? null
  }

  fly(to: Partial<View>, now: number, time = 420) {
    const from = this.view(), goal = {...from, ...to}
    this.stop()
    this.clear = 0
    // The size of the subject should not change with the lens alone.
    if (to.lens && !to.distance) goal.distance = from.distance * tan(from.lens / 360 * PI) / tan(goal.lens / 360 * PI)
    // From one close-up to another it goes over the whole, and not through the head.
    const tall = (v: View) => 2 * v.distance * tan(v.lens / 360 * PI), hop = max(0, log(1.3 * from.target.distanceTo(goal.target) / max(tall(from), tall(goal))))
    this.flight = {from, to: {...goal, target: goal.target.clone()}, start: now, time: this.reducedMotion ? 1 : time * (1 + .5 * hop), hop}
    this.place()
  }

  // A close-up: the tightest view in a given direction that shows a few points in the part that no card covers. Like the whole
  // model they lie in the middle of the screen, and only as far to the side as a card would otherwise cover them.
  frame(points: Float32Array, yaw: number, pitch: number, margin = 1.08): View {
    const back = orient(yaw, pitch).invert(), {insets: {left, right, top, bottom}, width, height} = this, at = this.middleAt(pitch), unit = 2 * tan(this.opening / 2) / height
    // The edges of that part, a little further in, as slopes from the middle of the view.
    const edges = (from: number, to: number) => [(from + to) / 2 - max(80, to - from) / 2 / margin, (from + to) / 2 + max(80, to - from) / 2 / margin].map(v => v * unit)
    const [l, r] = edges(left - width / 2 - at.x, width / 2 - right - at.x), [d, u] = edges(at.y + bottom - height / 2, at.y + height / 2 - top)
    const all = Array.from({length: points.length / 3}, (_, i) => spot.fromArray(points, 3 * i).applyQuaternion(back).clone())
    let a = -Infinity, b = Infinity, c = -Infinity, e = Infinity, near = Infinity, deep = -Infinity
    for (const p of all) { a = max(a, p.x + r * p.z); b = min(b, p.x + l * p.z); c = max(c, p.y + u * p.z); e = min(e, p.y + d * p.z); near = min(near, p.z); deep = max(deep, p.z) }
    // How far away the camera has to be for both directions. A hair that points at the camera would fit with its end right at the lens, so it stays
    // further away than that. The turning point lies in the middle of the subject, not at its front.
    const middle = (near + deep) / 2, far = max((a - b) / (r - l), (c - e) / (u - d), deep + .5 * (deep - near), middle + 20), y = (c - u * far + e - d * far) / 2
    // From the middle of what is free it goes towards the middle of the screen, as far as there is room. What is nearer moves more, so that takes a few steps.
    let x = (a - r * far + b - l * far) / 2
    for (let step = 0; step < 4; step++) {
      let west = Infinity, east = -Infinity
      for (const p of all) { const slope = (p.x - x) / (far - p.z); west = min(west, slope); east = max(east, slope) }
      x = clamp(x + ((west + east) / 2 + at.x * unit) * (far - middle), a - r * far, b - l * far)
    }
    return {yaw, pitch, target: new THREE.Vector3(x, y, middle).applyQuaternion(orient(yaw, pitch)), distance: min(far - middle, 60000), lens: this.camera.fov}
  }

  // Does the whole model lie in the free area, from where the camera is or is on its way to?
  sees(room = 4) {
    const {insets, width, height, goal} = this, {points} = this.subject, {to} = this.destination, back = orient(to.yaw, to.pitch).invert(), zoom = height / to.tall * to.distance
    for (let i = 0; i < points.length; i += 3) {
      const p = spot.set(points[i], points[i + 1], points[i + 2]).sub(to.target).applyQuaternion(back), depth = to.distance - p.z
      const x = width / 2 + goal.x + zoom * p.x / depth, y = height / 2 + goal.y - zoom * p.y / depth
      if (depth <= 0 || x < insets.left - room || x > width - insets.right + room || y < insets.top - room || y > height - insets.bottom + room) return false
    }
    return true
  }

  // ---- Between the room and the screen -----------------------------------------------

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
const spot = new THREE.Vector3(), outward = new THREE.Vector3()
