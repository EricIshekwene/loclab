// The studio: which lights there are and how strong they are. Skin, scalp and
// hair all read this one description, so they always sit in the same light.
import * as THREE from 'three'

const colour = (hex: number, strength: number) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(strength) }

// A lamp: where it stands, how strong it is, and half of the angle that it fills
// seen from the head, in radians. A small lamp makes hard shadows and short glints.
interface Lamp { from: THREE.Vector3; light: THREE.Vector3; size: number }
interface Room { key: Lamp; rim: Lamp; fill: Lamp; sky: THREE.Vector3; ground: THREE.Vector3; held?: boolean }
export type LightName = 'studio' | 'window' | 'sun' | 'flash'
const lamp = (x: number, y: number, z: number, hex: number, strength: number, size: number): Lamp => ({from: new THREE.Vector3(x, y, z).normalize(), light: colour(hex, strength), size})
const none = lamp(0, 0, 1, 0, 0, .16)

// x to the right of the viewer, y away from the viewer, z up. All four are about
// equally bright on skin that faces the lamp, as if a camera had set its exposure.
export const rooms: Record<LightName, Room> = {
  studio: {
    // A large soft source, high and to the left of the camera.
    key: lamp(-.52, -.66, .62, 0xfff1e2, 3.1, .16),
    // A second soft source from behind on the right, for the outline of the hair.
    rim: lamp(.58, .62, .52, 0xffe9d6, 2.3, .16),
    // Weak light from the viewer's side, so nothing turns black.
    fill: lamp(.35, -.86, .1, 0xf1f3ff, .75, .16),
    sky: colour(0xfdfaf6, 1.05), ground: colour(0xf1e3d3, .55),
  },
  // A window of 1.2 by 1.5 m on the left, 1.7 m away. The walls send a quarter back.
  window: {
    key: lamp(-.82, -.5, .3, 0xf6f8ff, 3.6, .38), rim: none, fill: lamp(.8, -.55, .1, 0xfff3e4, .5, .5),
    sky: colour(0xfbf7f1, .7), ground: colour(0xefe2d2, .45),
  },
  // The sun, 50 degrees high, half a degree wide. The clear sky gives a fifth of its light and is blue.
  sun: {
    key: lamp(-.42, -.49, .77, 0xfff3e0, 5.4, .00465), rim: none, fill: none,
    sky: colour(0xcfe0ff, 1.1), ground: colour(0xf0dcc2, .75),
  },
  // The lamp of a camera, a hand's breadth above the lens, in a dim room.
  flash: {
    key: lamp(-.02, -1, .1, 0xf8faff, 4.6, .02), rim: none, fill: none,
    sky: colour(0xffefdc, .6), ground: colour(0xf0dcc2, .35), held: true,
  },
}

// three.js spreads light over a surface by dividing by pi. The hair does the same.
const spread = (light: THREE.Vector3) => ({value: light.clone().divideScalar(Math.PI)})
const {studio} = rooms
export const lightUniforms = {
  uKeyFrom: {value: studio.key.from.clone()}, uKey: spread(studio.key.light),
  uRimFrom: {value: studio.rim.from.clone()}, uRim: spread(studio.rim.light),
  uFillFrom: {value: studio.fill.from.clone()}, uFill: spread(studio.fill.light),
  uSky: spread(studio.sky), uGround: spread(studio.ground),
  // Sizes of the three lamps.
  uLampSize: {value: new THREE.Vector3(studio.key.size, studio.rim.size, studio.fill.size)},
  uShadow: {value: null as THREE.Texture | null}, uShadowMatrix: {value: new THREE.Matrix4()}, uShadowTexel: {value: 1 / 2048}, uShadowOn: {value: 0},
  // The same for the light from behind, or it would shine through the head.
  uRimShadow: {value: null as THREE.Texture | null}, uRimShadowMatrix: {value: new THREE.Matrix4()},
  // Size of the shadow picture in mm: across, and along the light.
  uShadowSize: {value: new THREE.Vector2(400, 600)},
  // Another turn of the sample pattern for every picture that is averaged.
  uSpin: {value: 0},
  // For shadows on the skin, in mm: the sharpest edge, the longest way from a hair to its
  // shadow, and how far off the skin the light is measured, along its normal and towards the lamp.
  uReach: {value: new THREE.Vector4(.7, 28, .7, .5)},
  // Hairs stand one by one, so what lies close above a point counts more than what lies far away.
  uSingle: {value: false},
}

// How much of the key light, and of the light from behind, reaches a point on
// the skin. The larger the lamp and the further away the hair, the softer its
// shadow.
export const softShadow = /* glsl */`
uniform sampler2D uShadow, uRimShadow;
uniform mat4 uShadowMatrix, uRimShadowMatrix;
uniform float uShadowTexel, uShadowOn, uSpin;
uniform vec2 uShadowSize;
uniform vec3 uLampSize;
uniform vec4 uReach;
uniform bool uSingle;
float casterAt(sampler2D map, vec2 uv) { return dot(texture(map, uv), vec4(255. / 256., 255. / 65536., 255. / 16777216., 1. / 16777216.)); }
vec2 spread(int i, float n, float turn) { float r = sqrt((float(i) + .5) / n), a = float(i) * 2.3999632 + turn; return r * vec2(cos(a), sin(a)); }
// The same with more places in the middle.
vec2 inward(int i, float n, float turn) { float r = (float(i) + .5) / n, a = float(i) * 2.3999632 + turn; return r * vec2(cos(a), sin(a)); }
float shadowOf(sampler2D map, mat4 place, vec3 from, vec3 world, vec3 normal, float size) {
  if (uShadowOn == 0.) return 1.;
  vec4 s = place * vec4(world + normal * uReach.z + from * uReach.w, 1.);
  vec3 p = s.xyz / s.w;
  if (p.x <= 0. || p.x >= 1. || p.y <= 0. || p.y >= 1. || p.z >= 1.) return 1.;
  float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uSpin);
  // No edge is sharper than the shadow picture.
  float gap = 0., found = 0., least = min(uReach.x, max(uReach.y * size, 1.5 * uShadowTexel * uShadowSize.x));
  for (int i = 0; i < 6; i++) {
    float d = casterAt(map, p.xy + (uSingle ? inward(i, 6., turn) : spread(i, 6., turn)) * max(uReach.y * size, least) / uShadowSize.x);
    if (d < p.z) { gap += uSingle ? 1. / (p.z - d + 1e-5) : p.z - d; found++; }
  }
  if (found == 0.) return 1.;
  float wide = clamp((uSingle ? found / gap : gap / found) * uShadowSize.y * size, least, 1.32142857 * uReach.y * size + least) / uShadowSize.x, sum = 0.;
  for (int i = 0; i < 10; i++) sum += step(p.z, casterAt(map, p.xy + spread(i, 10., turn + 1.7) * wide));
  return sum / 10.;
}
float keyShadow(vec3 world, vec3 normal) { return shadowOf(uShadow, uShadowMatrix, uKeyFrom, world, normal, uLampSize.x); }
float rimShadow(vec3 world, vec3 normal) { return shadowOf(uRimShadow, uRimShadowMatrix, uRimFrom, world, normal, uLampSize.y); }
`

export class Lights {
  readonly group = new THREE.Group()
  readonly key = new THREE.DirectionalLight()
  private readonly rim = new THREE.DirectionalLight()
  // The weak light comes from a large pale surface, such as a wall. A wide area leaves
  // no streak on the skin, so the skin gets this light evenly spread over its own side.
  private readonly fill = new THREE.LightProbe()
  private readonly sky = new THREE.HemisphereLight()
  private room = rooms.studio

  constructor(shadowSize: number) {
    this.sky.position.set(0, 0, 1)
    this.group.add(this.key, this.key.target, this.rim, this.rim.target, this.fill, this.sky)
    for (const [lamp, size] of [[this.key, shadowSize], [this.rim, shadowSize / 2]] as const) {
      lamp.castShadow = true
      lamp.shadow.mapSize.set(size, size)
      lamp.shadow.camera.userData.across = size
      lamp.shadow.bias = -.0006
      lamp.shadow.normalBias = .6
      lamp.shadow.radius = 3
    }
    lightUniforms.uShadowTexel.value = 1 / shadowSize
    this.use('studio')
  }

  // Which lamps there are.
  use(name: LightName) {
    const room = this.room = rooms[name], u = lightUniforms
    for (const [light, {light: c}] of [[this.key, room.key], [this.rim, room.rim]] as const) light.color.setRGB(c.x, c.y, c.z)
    for (const [{light: c}, uniform] of [[room.key, u.uKey], [room.rim, u.uRim], [room.fill, u.uFill]] as const) uniform.value.copy(c).divideScalar(Math.PI)
    this.sky.color.setRGB(room.sky.x, room.sky.y, room.sky.z); this.sky.groundColor.setRGB(room.ground.x, room.ground.y, room.ground.z)
    u.uSky.value.copy(room.sky).divideScalar(Math.PI); u.uGround.value.copy(room.ground).divideScalar(Math.PI)
    u.uLampSize.value.set(room.key.size, room.rim.size, room.fill.size)
    // A lamp that is off needs no shadow.
    this.rim.shadow.autoUpdate = room.rim.light.x > 0
    this.turned = ''
  }
  private turned = ''

  // The lights are fixed to the room, but turn with the viewer. The side that you
  // look at is then never in the dark. A lamp on the camera also goes up and down
  // with it. Says whether anything moved.
  follow(yaw: number, pitch: number) {
    const {room} = this, up = room.held ? pitch : 0, now = `${yaw} ${up}`
    if (now === this.turned) return false
    this.turned = now
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -up))
    for (const [light, {from}, uniform] of [[this.key, room.key, lightUniforms.uKeyFrom], [this.rim, room.rim, lightUniforms.uRimFrom]] as const) {
      uniform.value.copy(from).applyQuaternion(turn)
      light.position.copy(this.key.target.position).addScaledVector(uniform.value, 700)
    }
    const from = lightUniforms.uFillFrom.value.copy(room.fill.from).applyQuaternion(turn), share: number[] = []
    THREE.SphericalHarmonics3.getBasisAt(from, share)
    this.fill.sh.coefficients.forEach((c, i) => c.copy(room.fill.light).multiplyScalar(share[i]))
    return true
  }

  // Fit the shadow around what is shown. `hair` is the height of hairs that stand
  // one by one: then even the shadow of a single hair right beside its hole counts.
  frame(centre: THREE.Vector3, radius: number, hair = 0) {
    this.turned = ''
    lightUniforms.uSingle.value = hair > 0
    if (hair) lightUniforms.uReach.value.set(Math.max(.03, 3 * radius * lightUniforms.uShadowTexel.value), 1.4 * hair + 1, .06, .04)
    else lightUniforms.uReach.value.set(.7, 28, .7, .5)
    for (const lamp of [this.key, this.rim]) { lamp.target.position.copy(centre); lamp.target.updateMatrixWorld() }
    for (const {shadow: {camera}} of [this.key, this.rim]) {
      camera.left = camera.bottom = -radius; camera.right = camera.top = radius
      camera.near = 700 - radius * 1.6; camera.far = 700 + radius * 1.6
      camera.updateProjectionMatrix()
    }
    lightUniforms.uShadowSize.value.set(2 * radius, 3.2 * radius)
  }

  // The hair reads the same shadow pictures as the skin. They are drawn anew right
  // before the scene, so their place is worked out here. Says whether there are any
  // yet: three.js makes each of them when it is drawn for the first time.
  share(renderer: THREE.WebGLRenderer) {
    const {key, rim} = this, on = renderer.shadowMap.enabled
    for (const lamp of [key, rim]) { lamp.updateMatrixWorld(); lamp.shadow.updateMatrices(lamp) }
    lightUniforms.uShadow.value = key.shadow.map?.texture ?? null
    lightUniforms.uShadowMatrix.value.copy(key.shadow.matrix)
    lightUniforms.uRimShadow.value = rim.shadow.map?.texture ?? null
    lightUniforms.uRimShadowMatrix.value.copy(rim.shadow.matrix)
    lightUniforms.uShadowOn.value = key.shadow.map && on ? 1 : 0
    return !on || (!!key.shadow.map && (!rim.shadow.autoUpdate || !!rim.shadow.map))
  }
}
