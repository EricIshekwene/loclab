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
}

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
    this.key.castShadow = true
    this.key.shadow.mapSize.set(shadowSize, shadowSize)
    this.key.shadow.bias = -.0006
    this.key.shadow.normalBias = .6
    this.key.shadow.radius = 3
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
    const camera = this.key.shadow.camera
    camera.left = camera.bottom = -radius; camera.right = camera.top = radius
    camera.near = 700 - radius * 1.6; camera.far = 700 + radius * 1.6
    camera.updateProjectionMatrix()
  }

  // The hair reads the same shadow map as the skin.
  share(renderer: THREE.WebGLRenderer) {
    const map = this.key.shadow.map
    lightUniforms.uShadow.value = map?.texture ?? null
    lightUniforms.uShadowMatrix.value.copy(this.key.shadow.matrix)
    lightUniforms.uShadowOn.value = map && renderer.shadowMap.enabled ? 1 : 0
  }
}
