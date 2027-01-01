// Things that are shown on top of the case: released hairs, hairs that came
// off, test hairs, the optional X01 crossing, a hair that is pointed at, and
// markers.
import * as THREE from 'three'
import type {Pose, Row} from '@/sim/protocol'
import {layers} from './hair'

// A line with a width in millimetres that never gets thinner than some pixels.
class Strip {
  readonly mesh: THREE.Mesh
  private readonly uniforms = {uWidth: {value: .1}, uLeast: {value: 1.5}, uPixels: {value: 1}, uColour: {value: new THREE.Color()}, uGlowing: {value: 0}, uAlpha: {value: 1}, uNearer: {value: 0}}
  private count = 0
  // `nearer`: by how many mm it counts as closer to the viewer when it is compared with what lies in front of it.
  constructor(colour: number, {width = .1, least = 1.5, over = false, alpha = 1, glowing = 0, under = false, nearer = 0} = {}) {
    Object.assign(this.uniforms, {uWidth: {value: width}, uLeast: {value: least}, uColour: {value: new THREE.Color(colour)}, uAlpha: {value: alpha}, uGlowing: {value: glowing}, uNearer: {value: nearer}})
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.uniforms, transparent: true, depthTest: !over, depthWrite: !over && !under, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
in vec3 along; in float side;
uniform float uWidth, uLeast, uPixels, uNearer; out float vSide;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.);
  vec3 right = cross(normalMatrix * along, normalize(-view.xyz));
  float size = max(uWidth, uLeast * -view.z / uPixels);
  view.xyz += right / max(1e-5, length(right)) * side * size * .5;
  vSide = side;
  gl_Position = projectionMatrix * view;
  // Same place on the screen, other depth.
  vec4 front = projectionMatrix * vec4(view.xy, min(view.z + uNearer, -1.), 1.);
  gl_Position.z = front.z / front.w * gl_Position.w;
}`,
      fragmentShader: /* glsl */`
in float vSide; uniform vec3 uColour; uniform float uGlowing, uAlpha; layout(location = 0) out vec4 colour;
void main() {
  float bend = sqrt(max(0., 1. - vSide * vSide));
  colour = vec4(uColour * mix(.45 + .55 * bend, 1., uGlowing), 1.) * uAlpha;
}`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.layers.set(layers.marks)
    this.mesh.renderOrder = over ? 400 : under ? 299 : 300
  }
  set(lines: number[][][]) {
    const total = lines.reduce((n, l) => n + l.length, 0), g = this.mesh.geometry
    this.mesh.visible = total > 1
    if (total < 2) return
    if (total !== this.count) {
      this.count = total
      g.dispose()
      const next = this.mesh.geometry = new THREE.BufferGeometry()
      next.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * total), 3))
      next.setAttribute('along', new THREE.BufferAttribute(new Float32Array(6 * total), 3))
      next.setAttribute('side', new THREE.BufferAttribute(Float32Array.from({length: 2 * total}, (_, i) => i % 2 * 2 - 1), 1))
      const index: number[] = []
      let v = 0
      for (const l of lines) { for (let i = 1; i < l.length; i++) { const k = 2 * (v + i); index.push(k - 2, k - 1, k, k - 1, k + 1, k) } v += l.length }
      next.setIndex(index)
    }
    const p = this.mesh.geometry.attributes.position as THREE.BufferAttribute, t = this.mesh.geometry.attributes.along as THREE.BufferAttribute
    let v = 0
    for (const l of lines) l.forEach((q, i) => {
      const before = l[Math.max(0, i - 1)], after = l[Math.min(l.length - 1, i + 1)]
      for (let k = 0; k < 2; k++, v++) { p.setXYZ(v, q[0], q[1], q[2]); t.setXYZ(v, after[0] - before[0], after[1] - before[1], after[2] - before[2]) }
    })
    p.needsUpdate = t.needsUpdate = true
  }
  scale(pixels: number) { this.uniforms.uPixels.value = pixels }
  color(colour: number) { this.uniforms.uColour.value.set(colour) }
}

const accent = 0xe0662f, dark = 0x241410

export class Extras {
  readonly group = new THREE.Group()
  private readonly released = new Strip(0x3a2118, {width: .085, least: 1.6})
  // The hair in the hand, with a light edge so that it stands out from the rest.
  // The fuzz of its loc does not hide it, the loc itself does.
  private readonly halo = new Strip(0xfff4ea, {width: .18, least: 5.5, glowing: 1, alpha: .85, under: true, nearer: .6})
  private readonly current = new Strip(accent, {width: .1, least: 2.6, glowing: .7, nearer: .7})
  private readonly found = new Strip(accent, {width: .1, least: 2.4, over: true, glowing: 1})
  private readonly probes = [new Strip(0x4d79c7, {width: .16, least: 2.2, glowing: .4}), new Strip(0xb9762a, {width: .16, least: 2.2, glowing: .4})]
  private readonly crossing = new Strip(dark, {width: .2, least: 1.4})
  private readonly traced = new Strip(accent, {width: .5, least: 3, over: true, glowing: 1})
  readonly custom = new Map<string, Strip>()
  private readonly balls = new Map<string, {mesh: THREE.Mesh; size: number; least: number}>()
  showProbes = false
  trace = false
  chosenHair = ''
  private pose: Pose | null = null
  private bulbs = 0

  constructor() {
    for (const s of this.strips) { s.mesh.visible = false; this.group.add(s.mesh) }
  }
  private get strips() { return [this.released, this.halo, this.current, this.found, ...this.probes, this.crossing, this.traced] }

  set(pose: Pose, _rows: Row[]) {
    this.pose = pose
    this.released.set([...pose.hairs.filter(h => h.id !== this.chosenHair).map(h => h.line), ...pose.pieces.filter(p => p.kind === 'hair').map(p => p.line)])
    // A hair that came out by its root has the pale bulb at its lower end.
    const bulbs = pose.pieces.filter(p => p.bulb)
    for (let i = 0; i < Math.max(this.bulbs, bulbs.length); i++) this.ball('bulb ' + i, bulbs[i]?.line[0] ?? null, 0xf1e6d8, .14, 1.6, 305)
    this.bulbs = bulbs.length
    const held = pose.hairs.filter(h => h.id === this.chosenHair).map(h => h.line)
    this.halo.set(held); this.current.set(held)
    this.probes.forEach((s, i) => s.set(this.showProbes && pose.probes[i] ? [pose.probes[i].line] : []))
    this.crossing.set(pose.crossing && !this.trace ? [pose.crossing] : [])
    this.traced.set(pose.crossing && this.trace ? [pose.crossing] : [])
  }
  refresh() { if (this.pose) this.set(this.pose, []) }
  // Where a free hair is: at one of its points, or at a share of its length.
  along(id: string, share: number, index = -1) {
    const line = this.pose?.hairs.find(h => h.id === id)?.line
    if (!line) return null
    if (index >= 0) return line[Math.min(index, line.length - 1)]
    const steps = line.map((a, i) => i ? Math.hypot(a[0] - line[i - 1][0], a[1] - line[i - 1][1], a[2] - line[i - 1][2]) : 0)
    let left = share * steps.reduce((a, b) => a + b, 0)
    for (let i = 1; i < line.length; i++) {
      if (left <= steps[i] || i === line.length - 1) { const t = steps[i] ? Math.min(1, left / steps[i]) : 1; return line[i].map((v, k) => line[i - 1][k] + (v - line[i - 1][k]) * t) }
      left -= steps[i]
    }
    return line[0]
  }
  // Root and tip of a free hair.
  ends(id: string) { const line = this.pose?.hairs.find(h => h.id === id)?.line; return line ? [line[0], line[line.length - 1]] : [] }
  // One of the two loose test hairs, F01 or F02.
  probe(id: string) { return this.pose?.probes.find(p => p.id === id)?.line ?? null }
  // Show where a hair runs, without releasing it.
  find(line: number[][] | null) { this.found.set(line ? [line] : []) }

  // Named lines for the contact tests.
  lines(name: string, lines: number[][][], colour = accent, options: {width?: number; least?: number; over?: boolean; alpha?: number} = {}) {
    let s = this.custom.get(name)
    if (!lines.length) { if (s) s.set([]); return }
    if (!s) { s = new Strip(colour, {glowing: .6, ...options}); this.custom.set(name, s); this.group.add(s.mesh) }
    s.color(colour); s.set(lines)
  }
  // A dot. It has a size in mm and never gets smaller than `least` pixels.
  ball(name: string, at: number[] | null, colour = accent, size = .5, least = 0, order = 410) {
    let ball = this.balls.get(name)
    if (!at) { if (ball) ball.mesh.visible = false; return }
    if (!ball) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({transparent: true, depthTest: false, depthWrite: false}))
      mesh.layers.set(layers.marks)
      ball = {mesh, size, least}
      this.balls.set(name, ball); this.group.add(mesh)
    }
    ball.size = size; ball.least = least
    ball.mesh.renderOrder = order
    ;(ball.mesh.material as THREE.MeshBasicMaterial).color.set(colour)
    ball.mesh.position.set(at[0], at[1], at[2]); ball.mesh.scale.setScalar(size); ball.mesh.visible = true
  }
  // Whether lines with such a name are on screen.
  shows(prefix: string) { return [...this.custom].some(([name, s]) => name.startsWith(prefix) && s.mesh.visible) }
  clear(prefix: string) {
    for (const [name, s] of this.custom) if (name.startsWith(prefix)) s.set([])
    for (const [name, {mesh}] of this.balls) if (name.startsWith(prefix)) mesh.visible = false
  }
  update(camera: THREE.PerspectiveCamera, height: number) {
    const pixels = height / (2 * Math.tan(camera.fov / 360 * Math.PI))
    for (const s of this.strips) s.scale(pixels)
    for (const s of this.custom.values()) s.scale(pixels)
    for (const {mesh, size, least} of this.balls.values()) if (least) mesh.scale.setScalar(Math.max(size, least * mesh.position.distanceTo(camera.position) / pixels))
  }
}
