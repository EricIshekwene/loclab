// How skin looks: the head and the piece of scalp that carries two locs.
// Everything about the skin's appearance is in this file.
import * as THREE from 'three'

// Darkening where hair lies close over the scalp, see scalp-shade.ts.
export const shadeUniforms = {
  uShade: {value: null as THREE.Texture | null},
  uShaded: {value: false},
}

function withShade(shader: THREE.WebGLProgramParametersWithUniforms, top: string) {
  Object.assign(shader.uniforms, shadeUniforms)
  shader.fragmentShader = 'uniform sampler2D uShade;\nuniform bool uShaded;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
    if (uShaded) {
      vec3 near = vPlace - vec3(0., 8., 53.);
      vec2 where = (vec2(atan(near.x, length(near.yz)), atan(near.y, near.z)) + vec2(1.5, 1.25)) / vec2(3., 3.6);
      outgoingLight *= 1. - vec3(.83, .87, .90) * texture2D(uShade, where).r * (${top});
    }
    #include <opaque_fragment>`)
}
const placed = (shader: THREE.WebGLProgramParametersWithUniforms, extra = '', set = '') => {
  shader.vertexShader = `varying vec3 vPlace;\n${extra}` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vPlace = position;${set}`)
}

export function skinMaterial(color: THREE.Texture, normal: THREE.Texture) {
  const m = new THREE.MeshPhysicalMaterial({map: color, normalMap: normal, normalScale: new THREE.Vector2(.45, .45), roughness: .56, specularIntensity: .62})
  m.onBeforeCompile = shader => {
    placed(shader)
    shader.fragmentShader = 'varying vec3 vPlace;\n' + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      vec3 P = vPlace - vec3(0., 8., 53.);
      float a = atan(P.y, P.z), w = atan(abs(P.x), length(P.yz));
      float scalp = smoothstep(-1.14, -1., a) * (1. - smoothstep(2.03, 2.28, a)) * (1. - smoothstep(1.23, 1.49, w));
      float x = abs(vPlace.x), z = vPlace.z;
      vec3 q = vPlace * 5.;
      float grain = fract(sin(dot(floor(q), vec3(71.2, 29.61, 11.73))) * 4321.26);
      float pore = sin(q.y * 2. + sin(q.x * 4.32)) * cos(q.x * 1.23 + 2. * sin(q.y));
      grain = .48 + .20 * pore + .56 * (grain - .5) + .21 * cos(vPlace.x * 1.9 + vPlace.y * 2.6 + sin(vPlace.z * 1.5));
      // The model wears a cap and a collar in its picture. Both become skin.
      float sides = max(smoothstep(36., 60., x) * (1. - smoothstep(34., 63., z)), 1. - smoothstep(-90., -55., z));
      vec3 face = diffuseColor.rgb;
      float white = smoothstep(.35, .8, face.b / (face.r + .004));
      diffuseColor.rgb = mix(face, vec3(.15, .055, .029), sides * mix(.33, .94, white));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.155, .058, .033), scalp);
      diffuseColor.rgb *= .99 + (grain - .48) * (.09 + .27 * scalp) + .045 * sin(vPlace.y * 1.21) * cos(vPlace.x * 1.1);
    `)
    withShade(shader, '1.')
  }
  return m
}

// The crop has a skin side and a cut side.
export function patchMaterial() {
  const m = new THREE.MeshPhysicalMaterial({color: 0x724435, roughness: .62, specularIntensity: .5, side: THREE.DoubleSide})
  m.onBeforeCompile = shader => {
    placed(shader, 'attribute float upper;\nvarying float vUpper;\n', ' vUpper = upper;')
    shader.fragmentShader = 'varying vec3 vPlace;\nvarying float vUpper;\n' + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      vec3 u = vPlace;
      float broad = sin(u.x * 1.93 + sin(u.y * 1.68)) * sin(u.y * 2.31 + sin(u.x * 1.98));
      float fine = cos(u.x * 13.32 + cos(u.y * 23.)) * sin(19. * u.y + cos(12. * u.x));
      vec2 P = u.xy * 4.61 + .13 * sin(u.xy * 22.), cell = floor(P);
      vec2 offset = .20 * sin(vec2(dot(cell, vec2(1.62, 3.11)), dot(cell, vec2(6.2, 9.51))));
      float pore = 1. - smoothstep(.01, .32, length(fract(P) - .5 - offset));
      float mottling = sin(.62 * u.x + .28 * sin(u.y * 1.92)) * cos(.83 * u.y + .43 * sin(1.67 * u.x));
      diffuseColor.rgb *= 1.04 + .084 * broad + .10 * fine - .18 * pore;
      diffuseColor.rgb *= vec3(.88, .98, 1.04) * (1. + .074 * mottling);
      diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.71, .58, .56), diffuseColor.rgb, vUpper);
    `)
    withShade(shader, 'vUpper')
  }
  return m
}
