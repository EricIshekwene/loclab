// The studio: which lights there are and how strong they are. Skin, scalp and
// hair all read this one description, so they always sit in the same light.
import * as THREE from 'three'

const colour = (hex: number, strength: number) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(strength) }

export const studio = {
  // A large soft source, high and to the left of the camera.
  key: {from: new THREE.Vector3(-.52, -.66, .62).normalize(), light: colour(0xfff1e2, 3.1)},
  // A second soft source from behind on the right, for the outline of the hair.
  rim: {from: new THREE.Vector3(.58, .62, .52).normalize(), light: colour(0xffe9d6, 2.3)},
  // Weak light from the viewer's side, so nothing turns black.
  fill: {from: new THREE.Vector3(.35, -.86, .1).normalize(), light: colour(0xf1f3ff, .75)},
  sky: colour(0xfdfaf6, 1.05),
  ground: colour(0xf1e3d3, .55),
}

// three.js spreads light over a surface by dividing by pi. The hair does the same.
const spread = (light: THREE.Vector3) => ({value: light.clone().divideScalar(Math.PI)})
export const lightUniforms = {
  uKeyFrom: {value: studio.key.from.clone()}, uKey: spread(studio.key.light),
  uRimFrom: {value: studio.rim.from.clone()}, uRim: spread(studio.rim.light),
  uFillFrom: {value: studio.fill.from.clone()}, uFill: spread(studio.fill.light),
  uSky: spread(studio.sky), uGround: spread(studio.ground),
  uShadow: {value: null as THREE.Texture | null}, uShadowMatrix: {value: new THREE.Matrix4()}, uShadowTexel: {value: 1 / 2048}, uShadowOn: {value: 0},
  // The same for the light from behind, or it would shine through the head.
  uRimShadow: {value: null as THREE.Texture | null}, uRimShadowMatrix: {value: new THREE.Matrix4()},
  // Size of the shadow picture in mm: across, and along the light.
  uShadowSize: {value: new THREE.Vector2(400, 600)},
  // Another turn of the sample pattern for every picture that is averaged.
  uSpin: {value: 0},
}

// How much of the key light, and of the light from behind, reaches a point on
// the skin. Both are large soft sources: the further away the hair, the softer
// its shadow.
export const softShadow = /* glsl */`
uniform sampler2D uShadow, uRimShadow;
uniform mat4 uShadowMatrix, uRimShadowMatrix;
uniform float uShadowTexel, uShadowOn, uSpin;
uniform vec2 uShadowSize;
float casterAt(sampler2D map, vec2 uv) { return dot(texture(map, uv), vec4(255. / 256., 255. / 65536., 255. / 16777216., 1. / 16777216.)); }
vec2 spread(int i, float n, float turn) { float r = sqrt((float(i) + .5) / n), a = float(i) * 2.3999632 + turn; return r * vec2(cos(a), sin(a)); }
float shadowOf(sampler2D map, mat4 place, vec3 from, vec3 world, vec3 normal) {
  if (uShadowOn == 0.) return 1.;
  vec4 s = place * vec4(world + normal * .7 + from * .5, 1.);
  vec3 p = s.xyz / s.w;
  if (p.x <= 0. || p.x >= 1. || p.y <= 0. || p.y >= 1. || p.z >= 1.) return 1.;
  float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uSpin);
  float gap = 0., found = 0.;
  for (int i = 0; i < 6; i++) {
    float d = casterAt(map, p.xy + spread(i, 6., turn) * 4.5 / uShadowSize.x);
    if (d < p.z) { gap += p.z - d; found++; }
  }
  if (found == 0.) return 1.;
  float wide = clamp(gap / found * uShadowSize.y * .16, .7, 6.) / uShadowSize.x, sum = 0.;
  for (int i = 0; i < 10; i++) sum += step(p.z, casterAt(map, p.xy + spread(i, 10., turn + 1.7) * wide));
  return sum / 10.;
}
float keyShadow(vec3 world, vec3 normal) { return shadowOf(uShadow, uShadowMatrix, uKeyFrom, world, normal); }
float rimShadow(vec3 world, vec3 normal) { return shadowOf(uRimShadow, uRimShadowMatrix, uRimFrom, world, normal); }
`

export class Lights {
  readonly group = new THREE.Group()
  readonly key: THREE.DirectionalLight
  private readonly rim: THREE.DirectionalLight
  private readonly fill: THREE.DirectionalLight
  private readonly sky: THREE.HemisphereLight

  constructor(shadowSize: number) {
    const lamp = ({from, light}: {from: THREE.Vector3; light: THREE.Vector3}) => {
      const l = new THREE.DirectionalLight(new THREE.Color(light.x, light.y, light.z), 1)
      l.position.copy(from).multiplyScalar(700)
      this.group.add(l, l.target)
      return l
    }
    this.key = lamp(studio.key); this.rim = lamp(studio.rim); this.fill = lamp(studio.fill)
    this.sky = new THREE.HemisphereLight()
    this.sky.color.setRGB(studio.sky.x, studio.sky.y, studio.sky.z)
    this.sky.groundColor.setRGB(studio.ground.x, studio.ground.y, studio.ground.z)
    this.sky.position.set(0, 0, 1)
    this.group.add(this.sky)
    for (const [lamp, size] of [[this.key, shadowSize], [this.rim, shadowSize / 2]] as const) {
      lamp.castShadow = true
      lamp.shadow.mapSize.set(size, size)
      lamp.shadow.bias = -.0006
      lamp.shadow.normalBias = .6
      lamp.shadow.radius = 3
    }
    lightUniforms.uShadowTexel.value = 1 / shadowSize
  }

  // The lights are fixed to the room, but turn a little with the viewer. The
  // side that you look at is then never in the dark.
  follow(yaw: number) {
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw)
    for (const [lamp, {from}, uniform] of [
      [this.key, studio.key, lightUniforms.uKeyFrom], [this.rim, studio.rim, lightUniforms.uRimFrom], [this.fill, studio.fill, lightUniforms.uFillFrom],
    ] as const) {
      uniform.value.copy(from).applyQuaternion(turn)
      lamp.position.copy(this.key.target.position).addScaledVector(uniform.value, 700)
    }
  }

  // Fit the shadow around what is shown.
  frame(centre: THREE.Vector3, radius: number) {
    for (const lamp of [this.key, this.rim, this.fill]) { lamp.target.position.copy(centre); lamp.target.updateMatrixWorld() }
    for (const {shadow: {camera}} of [this.key, this.rim]) {
      camera.left = camera.bottom = -radius; camera.right = camera.top = radius
      camera.near = 700 - radius * 1.6; camera.far = 700 + radius * 1.6
      camera.updateProjectionMatrix()
    }
    lightUniforms.uShadowSize.value.set(2 * radius, 3.2 * radius)
  }

  // The hair reads the same shadow map as the skin.
  share(renderer: THREE.WebGLRenderer) {
    const map = this.key.shadow.map
    lightUniforms.uShadow.value = map?.texture ?? null
    lightUniforms.uShadowMatrix.value.copy(this.key.shadow.matrix)
    lightUniforms.uRimShadow.value = this.rim.shadow.map?.texture ?? null
    lightUniforms.uRimShadowMatrix.value.copy(this.rim.shadow.matrix)
    lightUniforms.uShadowOn.value = map && renderer.shadowMap.enabled ? 1 : 0
  }
}
