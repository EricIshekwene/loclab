// The camera, around the real shape of the head: what turns, what stays where it is, and that nobody ends up inside.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import data from '../../lab/data.js'
import {CameraRig, directions} from './camera.ts'
import {Hull} from './hull.ts'

// The head as the page draws it, see lab/assets.mjs.
const bytes = i => { const b = Buffer.from(data.raw[i], 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
const raw = new Float32Array(bytes(0)), place = raw.map((_, i) => 155 * (i % 3 === 0 ? raw[i] : i % 3 === 1 ? -raw[i + 1] : raw[i - 1])), corners = new Uint32Array(bytes(3))
const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(place, 3)).setIndex(new THREE.BufferAttribute(corners, 1))
const hull = new Hull(0, 8, 30, 105).add(geometry)

// Every place where a ray goes through the skin, as distances.
const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), o = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3()
function crossings(from, way) {
  const out = []
  for (let i = 0; i < corners.length; i += 3) {
    const a = 3 * corners[i]
    o.fromArray(place, a); e1.fromArray(place, 3 * corners[i + 1]).sub(o); e2.fromArray(place, 3 * corners[i + 2]).sub(o)
    const det = e1.dot(p.crossVectors(way, e2))
    if (Math.abs(det) < 1e-9) continue
    const s = o.subVectors(from, o), u = s.dot(p) / det
    if (u < 0 || u > 1) continue
    const v = way.dot(q.crossVectors(s, e1)) / det
    if (v < 0 || u + v > 1) continue
    const t = e2.dot(q) / det
    if (t > 0) out.push(t)
  }
  return out.sort((a, b) => a - b)
}
// Every level cut through the head is closed, also where the neck ends. So a level ray from inside leaves it an odd number of times.
const inside = at => crossings(at, e1.set(at.x, at.y - 8, 0).normalize().clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), .013)).length % 2 === 1

// Hair of a length: points that hang around the head, as the page gives them.
function subject(hang = 120) {
  const points = []
  for (let i = 0; i < place.length; i += 30) points.push(place[i], place[i + 1], place[i + 2])
  for (let a = 0; a < 6.28; a += .2) points.push(104 * Math.cos(a), 8 + 118 * Math.sin(a), 120 - hang)
  const box = new THREE.Box3().setFromArray(points), middle = box.getCenter(new THREE.Vector3())
  return {points: new Float32Array(points), middle, half: box.getSize(new THREE.Vector3()).multiplyScalar(.5)}
}
function setUp({width = 1512, height = 740, insets = {left: 96, right: 96, top: 64, bottom: 116}, hang} = {}) {
  const rig = new CameraRig()
  rig.lowest = -.4
  rig.skin = (from, way) => Math.max(0, hull.exit(from, way) - hull.rough)
  rig.about(subject(hang)); rig.resize(width, height); rig.setInsets(insets, true)
  const to = (view, t = 0) => { rig.fly(view, t, 1); rig.tick(t + 1000, .016); for (let i = 0; rig.tick(t + 1001 + i, .016) && i < 200; i++); }
  to(rig.whole(directions.threeQuarter.yaw, directions.threeQuarter.pitch))
  const calm = () => { for (let i = 0; rig.tick(1e7 + i, .016) && i < 2000; i++); }
  const hit = (x, y) => { const {ray} = rig.ray(x, y), t = crossings(ray.origin, ray.direction)[0]; return t ? ray.at(t, new THREE.Vector3()) : null }
  const front = () => hit(rig.width / 2 + rig.offset.x, rig.height / 2 + rig.offset.y)
  return {rig, to, calm, hit, front}
}
function dice(seed) { return () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const near = (a, b, most, what) => assert.ok(Math.abs(a - b) <= most, `${what}: ${a} instead of ${b}`)

test('the model stands in the middle of the screen, and turning leaves it there', () => {
  for (const [width, height, insets] of [[1512, 740], [1440, 900], [390, 664, {left: 0, right: 0, top: 64, bottom: 150}], [820, 1180, {left: 96, right: 24, top: 64, bottom: 116}]]) {
    const {rig, front, calm} = setUp({width, height, ...insets && {insets}}), {middle} = rig.subject, chance = dice(width)
    const free = rig.insets, y = free.top + (height - free.top - free.bottom) / 2, at = rig.project(middle)
    near(at.x, width / 2, .5, 'across'); near(at.y, y, .5, 'up')
    for (let i = 0; i < 60; i++) {
      rig.hold(front)
      for (let j = 0; j < 5; j++) rig.drag((chance() - .5) * 200, (chance() - .5) * 200, 16 * j)
      rig.release(80); calm()
      const now = rig.project(middle)
      near(now.x, width / 2, .5, 'across after a turn'); near(now.y, y, .5, 'up after a turn')
      assert.ok(rig.sees(6), 'all of it is still in the picture')
      assert.equal(rig.moved, false, 'and nothing asks to bring it back')
    }
  }
})

test('a card moves the model only as far as it has to', () => {
  const {rig, calm} = setUp(), at = () => rig.project(rig.subject.middle).x, before = at()
  rig.setInsets({left: 456, right: 96, top: 64, bottom: 116}); calm()
  near(at(), before, .5, 'there is room beside the card')
  const narrow = setUp({width: 1024, height: 768}), was = narrow.rig.project(narrow.rig.subject.middle).x
  narrow.rig.setInsets({left: 456, right: 24, top: 64, bottom: 116}); narrow.calm()
  const {rig: small} = narrow, x = small.project(small.subject.middle).x
  assert.ok(x > was + 40, 'here there is none')
  let left = Infinity
  for (let i = 0; i < small.subject.points.length; i += 3) left = Math.min(left, small.project(new THREE.Vector3().fromArray(small.subject.points, i)).x)
  assert.ok(left > 440, `the hair begins beside the card: ${left}`)
})

test('close up it turns around the surface in the middle of the picture, which keeps its place and its size', () => {
  const {rig, to, front, calm} = setUp()
  for (const [x, y, z] of [[0, -100, 20], [80, 20, 40], [-60, -40, 130], [0, 120, 30]]) {
    const way = new THREE.Vector3(x, y - 8, z - 30).normalize(), from = new THREE.Vector3(0, 8, 30), skin = from.clone().addScaledVector(way, crossings(from, way).at(-1))
    to({target: skin, distance: 90, yaw: Math.atan2(way.x, -way.y), pitch: .2})
    const spot = front(), at = rig.project(spot)
    rig.hold(front)
    near(rig.project(rig.target).depth, at.depth, .5, 'it takes hold of the surface')
    for (const [dx, dy] of [[12, 0], [-25, 9], [4, -14]]) {
      rig.drag(dx, dy, 0)
      const now = rig.project(spot)
      near(now.x, at.x, .6, 'across'); near(now.y, at.y, .6, 'up')
      assert.ok(now.depth > at.depth - .5, 'never closer than it was')
    }
    calm()
  }
})

test('a motion ends at the same place on every screen, however few pictures a second it draws', () => {
  const ends = [.008, .016, .1, .7, 2].map(dt => {
    const {rig, hit, front} = setUp()
    let pictures = 0
    const rest = () => { for (let i = 1; rig.tick(1e7 + 1000 * dt * i, dt) && i < 2000; i++) pictures++ }
    rig.scroll(-.5, hit(790, 320)); rig.scroll(-.5, hit(790, 320)); rest()
    rig.hold(front); for (let j = 0; j < 4; j++) rig.drag(20, 6, 16 * j); rig.release(60); rest()
    rig.setInsets({left: 456, right: 96, top: 64, bottom: 200}); rest()
    return {dt, pictures, end: [rig.yaw, rig.pitch, rig.distance, rig.offset.x, rig.offset.y]}
  })
  for (const {dt, end} of ends) end.forEach((v, i) => near(v, ends[0].end[i], [.006, .006, 4, .6, .6][i], `number ${i} at ${Math.round(1 / dt)} pictures a second`))
  assert.ok(ends.at(-1).pictures < 12, `with two seconds for each picture it takes ${ends.at(-1).pictures}`)
})

test('it zooms towards the pointer, and out again back to the middle', () => {
  const {rig, hit, front, calm} = setUp(), chance = dice(7)
  for (let i = 0; i < 12; i++) {
    const x = 756 + (chance() - .5) * 160, y = 300 + (chance() - .5) * 200, on = hit(x, y), spot = on ?? front()
    for (let j = 0; j < 16; j++) { rig.scroll(-.28, spot); calm() }
    assert.ok(rig.tall < 20, `close: ${rig.tall}`)
    if (on) { const now = rig.project(on); near(now.x, x, 1, 'the spot under the pointer, across'); near(now.y, y, 1, 'and up') }
    assert.equal(rig.moved, true)
    while (rig.tall < 2 * 500) { const was = rig.tall; rig.scroll(.3, hit(x, y)); calm(); if (rig.tall <= was * 1.001) break }
    near(rig.target.distanceTo(rig.subject.middle), 0, .5, 'the middle of the model is the middle of the view again')
  }
})

test('whatever is done, the camera stays outside of the head and the head in the picture', () => {
  let looked = 0
  for (const seed of [1, 2, 3]) {
    const {rig, hit, front, calm, to} = setUp({hang: seed === 3 ? 420 : 120}), chance = dice(seed), {points, middle, half} = rig.subject
    let reach = 0
    for (let i = 0; i < points.length; i += 3) reach = Math.max(reach, Math.hypot(points[i] - middle.x, points[i + 1] - middle.y))
    for (let i = 0; i < 260; i++) {
      const x = 756 + (chance() - .5) * 700, y = 344 + (chance() - .5) * 500, kind = chance()
      if (kind < .4) { rig.hold(front); for (let j = 0; j < 3; j++) rig.drag((chance() - .5) * 360, (chance() - .5) * 260, 16 * j); rig.release(chance() < .5 ? 60 : 900) }
      else if (kind < .72) for (let j = 0; j < 4; j++) rig.scroll((chance() - .62) * .8, hit(x, y) ?? front())
      else if (kind < .88) { const spot = hit(x, y); rig.hold(front); for (let j = 0; j < 3; j++) rig.pan((chance() - .5) * 300, (chance() - .5) * 300, spot ? rig.project(spot).depth : rig.distance) }
      else if (kind < .94) { const d = Object.values(directions)[chance() * 6 | 0]; to(rig.whole(d.yaw, d.pitch), 1e6) }
      else { const spot = hit(x, y); if (spot) to({target: spot, distance: Math.max(rig.distance * .36, 32)}, 1e6) }
      // While something still moves every picture counts.
      for (let j = 0, goes = true; goes && j < 40; j++) {
        goes = rig.tick(1e7 + 16 * j, .016)
        if (j % 5) continue
        looked++
        assert.ok(!inside(rig.camera.position), `inside the head after step ${i} of ${seed}: ${rig.camera.position.toArray().map(v => v.toFixed(1))}, pitch ${rig.pitch.toFixed(2)}, tall ${rig.tall.toFixed(1)}`)
      }
      calm()
      const aside = rig.target.clone().sub(middle).applyQuaternion(rig.camera.quaternion.clone().invert()), up = half.z * Math.cos(rig.pitch) + reach * Math.abs(Math.sin(rig.pitch))
      assert.ok(Math.abs(aside.x) < reach + .1 && Math.abs(aside.y) < up + .1, `the picture has left the model after step ${i} of ${seed}: ${aside.x}, ${aside.y}`)
      assert.ok(rig.pitch >= -.4001, 'it never looks up into the neck')
    }
  }
  assert.ok(looked > 1000, `${looked} pictures were looked at`)
})

// Close up the camera stands between the locs, so what it takes hold of can lie right before it, and even behind it when it is inside of one.
test('hair right before the camera does not turn the view inside out', () => {
  const {rig, hit, front, calm, to} = setUp(), chance = dice(11), least = rig.closest / (2 * Math.tan(rig.camera.fov / 360 * Math.PI))
  const numbers = () => [rig.yaw, rig.pitch, rig.distance, rig.tall, ...rig.target.toArray(), ...rig.camera.position.toArray(), ...rig.camera.quaternion.toArray()]
  for (let i = 0; i < 120; i++) {
    for (let j = 0; j < 4; j++) { const x = 756 + (chance() - .5) * 200, y = 344 + (chance() - .5) * 200; rig.scroll(-.45, hit(x, y) ?? front()); calm() }
    const {origin, direction} = rig.ray(756, 344).ray, loc = origin.clone().addScaledVector(direction, (chance() - .6) * 12)
    rig.hold(() => loc); for (let j = 0; j < 3; j++) rig.drag((chance() - .5) * 360, (chance() - .5) * 260, 16 * j)
    rig.release(40); calm()
    assert.ok(numbers().every(Number.isFinite), `a number is missing after step ${i}: ${numbers()}`)
    assert.ok(rig.distance > least - .01, `too close after step ${i}: ${rig.distance} mm`)
    to(rig.whole(.5, .16), 1e6)
    near(rig.target.distanceTo(rig.subject.middle), 0, .01, 'the whole model again'); assert.equal(rig.busy, false)
  }
})

test('a close-up lies in the part that no card covers, and in the middle of the screen where that is possible', () => {
  const roll = dice(11), card = {left: 456, right: 96, top: 64, bottom: 116}
  for (const [width, height, insets] of [[1440, 900], [1440, 900, card], [1512, 740, card], [390, 844, {left: 0, right: 160, top: 124, bottom: 208}], [844, 390, {left: 404, right: 108, top: 60, bottom: 90}]]) {
    const {rig, to} = setUp({width, height, insets}), {left, right, top, bottom} = rig.insets
    // Without the skin in front of what runs into the head, which keeps the camera further away.
    rig.skin = null
    for (let i = 0; i < 40; i++) {
      // A hair of 5 to 60 mm that begins somewhere on the head.
      const from = new THREE.Vector3(2 * roll() - 1, 2 * roll() - 1, roll()).normalize().multiplyScalar(95).add(new THREE.Vector3(0, 8, 53)), way = new THREE.Vector3(roll() - .5, roll() - .5, roll() - .5).normalize().multiplyScalar(5 + 55 * roll())
      const points = Float32Array.from({length: 60}, (_, k) => from.getComponent(k % 3) + way.getComponent(k % 3) * Math.floor(k / 3) / 19), margin = 1.1 + .15 * roll()
      const view = rig.frame(points, 6.28 * roll(), .1 + roll(), margin)
      to(view, 1e5 * i)
      const at = Array.from({length: 20}, (_, k) => rig.project(new THREE.Vector3().fromArray(points, 3 * k))), xs = at.map(p => p.x), ys = at.map(p => p.y), free = [width - left - right, height - top - bottom]
      const edge = (1 - 1 / margin) / 2, [least, most, high, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      assert.ok(least > left + edge * free[0] - 2 && most < width - right - edge * free[0] + 2, `from ${least} to ${most} of ${left} to ${width - right}`)
      assert.ok(high > top + edge * free[1] - 2 && low < height - bottom - edge * free[1] + 2, `from ${high} to ${low} of ${top} to ${height - bottom}`)
      // As large as it can be, as long as no end comes too close to the lens, and no further to the side than it has to be.
      const part = Math.max((most - least) / free[0], (low - high) / free[1]) * margin, depths = at.map(p => p.depth), front = Math.min(...depths)
      assert.ok(view.distance < 20.1 || part > .97 || front < .51 * (Math.max(...depths) - front), `it takes ${part} of what it could, from ${view.distance} mm`)
      assert.ok(front > .49 * (Math.max(...depths) - front), 'an end lies right at the lens')
      const middle = (least + most) / 2, room = [left + edge * free[0] + (most - least) / 2, width - right - edge * free[0] - (most - least) / 2]
      near(middle, Math.max(room[0], Math.min(room[1], width / 2)), .02 * width, 'middle of the close-up')
    }
  }
})
