// Everything around the subject: the soft shadow that it stands on, an
// optional ruler grid, and the last step that puts the picture on screen.
import * as THREE from 'three'
import {floorAt} from '#lab/head/foot.js'

// Half the width of the part of the floor that can lie in the shadow.
const reach = 300
// The outermost of some points, once around against the clock.
function around(points: number[][]) {
  const list = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (from: number[][]) => {
    const out: number[][] = []
    for (const p of from) {
      while (out.length > 1) { const [a, b] = out.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop() }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(list), ...half(list.reverse())]
}
// How far a point lies outside of them, 0 inside.
function beyond(line: number[][], x: number, y: number) {
  let least = Infinity, outside = false
  line.forEach(([ax, ay], i) => {
    const [bx, by] = line[(i + 1) % line.length], ux = bx - ax, uy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)))
    least = Math.min(least, Math.hypot(x - ax - t * ux, y - ay - t * uy))
    if (ux * (y - ay) - uy * (x - ax) < 0) outside = true
  })
  return outside ? least : 0
}

export class Floor {
  readonly group = new THREE.Group()
  private readonly shadow: THREE.Mesh
  private readonly grid: THREE.Mesh
  gridOn = false
  private readonly look = {uAway: {value: null as THREE.DataTexture | null}, uFade: {value: 1}}
  private readonly lines = {uFade: {value: 0}, uEye: {value: new THREE.Vector3()}, uStep: {value: 10}}

  constructor() {
    // Both lie on the picture before anything else, and the bust and the hair are drawn over them. Laid over hair that hangs lower
    // than the foot they would draw a line across every long loc.
    const plane = new THREE.PlaneGeometry(1, 1), first = {transparent: false, depthTest: false, depthWrite: false}
    this.shadow = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.look, ...first,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'out vec2 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`
in vec2 vAt; uniform sampler2D uAway; uniform float uFade; layout(location = 0) out vec4 colour;
void main() {
  // How far it is from the foot of the bust, in mm. Dark where the two touch, then a wide soft falloff away from the key light.
  float away = texture(uAway, vAt / ${2 * reach}. + .5).r, wide = texture(uAway, (vAt - vec2(12., 16.)) / ${2 * reach}. + .5).r;
  float a = .30 * exp(-away / 4.) + .20 * exp(-away / 16.) + .17 * exp(-wide * wide / 2400.);
  a *= uFade * (1. - smoothstep(120., 170., wide));
  colour = vec4(vec3(.10, .062, .04) * a, a);
}`,
    }))
    this.shadow.scale.setScalar(900); this.shadow.position.set(0, 8, floorAt); this.shadow.renderOrder = -1
    this.grid = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.lines, ...first, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'out vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`
in vec3 vAt; uniform vec3 uEye; uniform float uFade, uStep; layout(location = 0) out vec4 colour;
// Lines of one spacing that fade before they get closer than a few pixels.
float lines(vec2 p, float step_, float width) {
  vec2 q = p / step_, d = fwidth(q), g = abs(fract(q - .5) - .5) / max(d, vec2(1e-6));
  vec2 l = clamp(width - g + .5, 0., 1.) * (1. - smoothstep(.15, .45, d));
  return max(l.x, l.y);
}
void main() {
  vec2 p = vAt.xy;
  float a = max(max(lines(p, uStep, .5) * .16, lines(p, uStep * 5., .5) * .22), lines(p, uStep * 10., .75) * .34);
  a *= uFade * (1. - smoothstep(180., 420., length(p - vec2(0., 8.))));
  colour = vec4(vec3(.42, .33, .27) * a, a);
}`,
    }))
    this.grid.scale.setScalar(1000); this.grid.position.set(0, 8, floorAt - .05); this.grid.renderOrder = -2
    this.group.add(this.grid, this.shadow)
  }
  // Lay it around the foot of the bust: the distance to its outline, once every few millimetres.
  under(head: THREE.Mesh) {
    const p = head.geometry.attributes.position, size = 128, feet: number[][] = [], away = new Float32Array(size * size)
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < floorAt + .05) feet.push([p.getX(i), p.getY(i)])
    const line = around(feet)
    for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k++) away[k] = beyond(line, ((i + .5) / size * 2 - 1) * reach, ((j + .5) / size * 2 - 1) * reach)
    // Half numbers can be smoothed on every device.
    const map = new THREE.DataTexture(Uint16Array.from(away, mm => THREE.DataUtils.toHalfFloat(mm)), size, size, THREE.RedFormat, THREE.HalfFloatType)
    map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true
    this.look.uAway.value?.dispose(); this.look.uAway.value = map
  }
  // Millimetres between two lines of the grid, so that a cell never gets smaller
  // than a fingertip on the screen.
  spacing(density: number) { return density > 9 ? 1 : 10 }
  // Seen from low angles the floor turns into a line, and from below it would
  // hide the head. It fades out before either happens.
  update(pitch: number, density: number, visible: boolean) {
    const fade = THREE.MathUtils.smoothstep(pitch, .005, .14)
    this.group.visible = visible && fade > .001
    this.look.uFade.value = fade
    this.lines.uFade.value = fade
    this.grid.visible = this.gridOn
    this.lines.uStep.value = this.spacing(density)
  }
}

// Collects several slightly shifted pictures into one smooth picture and puts
// it over the background.
export class Finish {
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly quad = new THREE.Mesh(new THREE.BufferGeometry())
  private readonly add = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: {uPicture: {value: null as THREE.Texture | null}, uPart: {value: 1}}, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor,
    vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'in vec2 vUv; uniform sampler2D uPicture; layout(location = 0) out vec4 colour; void main() { colour = texture(uPicture, vUv); }',
  })
  // The picture without its details, as it lies behind the veil: small, and then smoothed along each side. The
  // page could blur the canvas as well, but without a graphics card that takes all of the processor's time.
  private readonly blur = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: {uPicture: {value: null as THREE.Texture | null}, uStep: {value: new THREE.Vector2()}, uLess: {value: true}}, depthTest: false, depthWrite: false,
    vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
in vec2 vUv; uniform sampler2D uPicture; uniform vec2 uStep; uniform bool uLess; layout(location = 0) out vec4 colour;
void main() {
  vec4 sum = vec4(0.); float all = 0.;
  if (uLess) { for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) sum += texture(uPicture, vUv + (vec2(i, j) / 4. - .375) * uStep); all = 16.; }
  else for (int i = -6; i <= 6; i++) { float w = exp(-.5 * float(i * i) / 5.); sum += w * texture(uPicture, vUv + float(i) * uStep); all += w; }
  colour = sum / all;
}`,
  })
  private readonly soft = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false}))
  readonly show = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: {uPicture: {value: null as THREE.Texture | null}, uSoft: {value: null as THREE.Texture | null}, uVeil: {value: 0}, uTop: {value: new THREE.Color(0xffffff)}, uBottom: {value: new THREE.Color(0xf3ece3)}, uGlow: {value: new THREE.Color(0xffffff)},
      uAspect: {value: 1}, uCentre: {value: new THREE.Vector2(.5, .56)}, uClear: {value: false}, uExposure: {value: 1}},
    vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
in vec2 vUv;
uniform sampler2D uPicture, uSoft; uniform vec3 uTop, uBottom, uGlow; uniform float uAspect, uExposure, uVeil; uniform vec2 uCentre; uniform bool uClear;
layout(location = 0) out vec4 colour;
// Keeps the colours of skin and hair as they are. Only the brightest parts are
// compressed, as in the Khronos neutral tone mapping, without its darkening of
// low values: that one is meant for scenes with a mirrored room.
vec3 neutral(vec3 c) {
  const float start = .76, fade = .15;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  float d = 1. - start, next = 1. - d * d / (peak + d - start);
  c *= next / peak;
  return mix(c, vec3(next), 1. - 1. / (fade * (peak - next) + 1.));
}
vec3 encode(vec3 c) { return mix(1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308)))); }
void main() {
  vec4 s = uVeil < 1. ? texture(uPicture, vUv) : vec4(0.);
  if (uVeil > 0.) s = mix(s, texture(uSoft, vUv) * .8, uVeil);
  float a = clamp(s.a, 0., 1.);
  vec3 c = a > 1e-4 ? neutral(s.rgb / s.a * uExposure) : vec3(0.);
  if (uClear) { colour = vec4(encode(c) * a, a); return; }
  vec2 p = (vUv - uCentre) * vec2(uAspect, 1.);
  vec3 back = mix(mix(uBottom, uTop, smoothstep(0., .9, vUv.y)), uGlow, .85 * exp(-3.2 * dot(p, p)));
  c = encode(mix(back, c, a));
  // A trace of noise hides the steps in the soft background.
  float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  colour = vec4(c + noise / 255., 1.);
}`,
  })
  constructor() {
    const g = this.quad.geometry
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }
  // Blend one more picture into the average. `part` is its share.
  gather(renderer: THREE.WebGLRenderer, from: THREE.Texture, into: THREE.WebGLRenderTarget, part: number) {
    this.add.uniforms.uPicture.value = from; this.add.blendAlpha = part
    this.quad.material = this.add
    renderer.setRenderTarget(into); renderer.render(this.scene, this.camera)
  }
  // Keeps the blurred copy of a picture of this size on the page, for `present` with a veil.
  soften(renderer: THREE.WebGLRenderer, from: THREE.Texture, width: number, height: number) {
    const [a, b] = this.soft, {blur} = this, w = Math.max(8, Math.round(width / 6)), h = Math.max(8, Math.round(height / 6))
    this.quad.material = blur
    for (const [source, into, x, y, less] of [[from, a, 1 / w, 1 / h, true], [a.texture, b, 1 / w, 0, false], [b.texture, a, 0, 1 / h, false]] as const) {
      into.setSize(w, h)
      blur.uniforms.uPicture.value = source; blur.uniforms.uStep.value.set(x, y); blur.uniforms.uLess.value = less
      renderer.setRenderTarget(into); renderer.render(this.scene, this.camera)
    }
  }
  // `veil`: how far only the blurred copy is shown, from 0 to 1.
  present(renderer: THREE.WebGLRenderer, from: THREE.Texture, into: THREE.WebGLRenderTarget | null, aspect: number, veil = 0) {
    this.show.uniforms.uPicture.value = from; this.show.uniforms.uAspect.value = aspect
    this.show.uniforms.uSoft.value = this.soft[0].texture; this.show.uniforms.uVeil.value = veil
    this.quad.material = this.show
    renderer.setRenderTarget(into); renderer.render(this.scene, this.camera)
  }
  dispose() { for (const target of this.soft) target.dispose() }
}
