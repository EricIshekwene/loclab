// How skin looks: the head and the piece of scalp that carries two locs.
// Everything about the skin's appearance is in this file. It reads the same
// lights and the same shadow map as the hair, see light.ts.
import * as THREE from 'three'
import {lightUniforms, softShadow} from './light'
import {scalpShader, scalpUniforms} from './scalp'

// Darkening where hair lies close over the scalp, see scalp-shade.ts.
export const shadeUniforms = {
  uShade: {value: null as THREE.Texture | null},
  uShaded: {value: false},
}

// The mesh is the plain head at rest. The movement of the skin is in
// millimetres of the real head, which is wider or deeper by `mm`.
const moved = /* glsl */`
  vec3 mm = vec3(uUnitToMm, 1.);
  vec2 at = scalpUV(position);
  vec4 world = modelMatrix * vec4(position + scalpShift(at) / mm, 1.);`
const vertex = (extra = '', set = '') => /* glsl */`
${extra}
${scalpShader}
in float open;
out vec3 vPlace, vWorld, vNormal;
out vec2 vUv;
out float vOpen;
void main() {
  ${moved}
  vPlace = position; vUv = uv; vOpen = open; ${set}
  vWorld = world.xyz;
  vNormal = mat3(modelMatrix) * (scalpBent(normalize(normal / mm), position, at, mm) / mm);
  gl_Position = projectionMatrix * viewMatrix * world;
}`
// The same skin in the picture that the shadows come from.
export const skinShadowMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: scalpUniforms,
  side: THREE.DoubleSide,
  vertexShader: `${scalpShader}\nvoid main() {${moved}\n  gl_Position = projectionMatrix * viewMatrix * world;\n}`,
  fragmentShader: /* glsl */`
#include <packing>
layout(location = 0) out vec4 colour;
void main() { colour = packDepthToRGBA(gl_FragCoord.z); }`,
})

const common = /* glsl */`
uniform vec3 uKeyFrom, uKey, uRimFrom, uRim, uFillFrom, uFill, uSky, uGround;
uniform sampler2D uShade;
uniform bool uShaded;
in vec3 vPlace, vWorld, vNormal;
in vec2 vUv;
in float vOpen;
layout(location = 0) out vec4 colour;
${softShadow}

float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// Smooth noise in space, so a cut in a picture never shows.
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Tilt the surface by the slope of a height, in mm, that is only known per pixel.
vec3 tilted(vec3 N, float height, float amount) {
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld), a = cross(dy, N), b = cross(N, dx);
  float d = dot(dx, a);
  vec3 g = sign(d) * (dFdx(height) * a + dFdy(height) * b);
  return normalize(abs(d) * N - amount * g);
}
float grain(float size) { return 1. - smoothstep(.35, 1., length(fwidth(vPlace)) / size); } // Fades before it gets smaller than a pixel.
float sheen(vec3 N, vec3 V, vec3 L, float rough) {
  vec3 H = normalize(L + V);
  float a = rough * rough, a2 = a * a, nh = max(0., dot(N, H)), nl = max(0., dot(N, L)), nv = max(.05, dot(N, V)), vh = max(0., dot(V, H));
  float d = nh * nh * (a2 - 1.) + 1.;
  float k = .5 / mix(2. * nl * nv, nl + nv, a), f = .028 + .972 * pow(1. - vh, 5.);
  return a2 / (d * d) * min(k, 4.) * f * nl; // The lights are already divided by pi.
}
// Light goes into skin and comes out next to where it entered. Red travels
// furthest, so the edge of a shadow is soft and warm.
vec3 through(float nl) {
  const vec3 wrap = vec3(.30, .13, .09);
  vec3 t = clamp((nl + wrap) / (1. + wrap), 0., 1.);
  return t * t * (3. - 2. * t) * .5 + t * .5;
}
vec3 skin(vec3 albedo, vec3 N, vec3 V, float rough, float gloss, float open) {
  float shadow = keyShadow(vWorld, normalize(vNormal));
  vec3 c = albedo * uKey * through(dot(N, uKeyFrom)) * mix(vec3(shadow), sqrt(vec3(shadow)), vec3(.35, .1, .05));
  c += albedo * (uRim * through(dot(N, uRimFrom)) * open + uFill * through(dot(N, uFillFrom)) * (.4 + .6 * open));
  vec3 around = mix(uGround, uSky, .5 + .5 * N.z);
  c += albedo * around * mix(vec3(open), vec3(1.), albedo * .8);
  // A broad and a narrow sheen together, as on real skin.
  vec3 shine = uKey * shadow * (.72 * sheen(N, V, uKeyFrom, rough + .14) + .28 * sheen(N, V, uKeyFrom, rough * .74));
  shine += uRim * open * sheen(N, V, uRimFrom, rough + .12) + uFill * sheen(N, V, uFillFrom, rough + .16) * (.4 + .6 * open);
  float nv = max(0., dot(N, V));
  shine += mix(uGround, uSky, .5 + .5 * reflect(-V, N).z) * (.028 + .30 * pow(1. - nv, 5.)) * open * (1. - .5 * rough);
  return c + shine * gloss;
}
vec3 shaded(vec3 c, float amount) {
  if (!uShaded) return c;
  vec3 near = vPlace - vec3(0., 8., 53.);
  vec2 where = (vec2(atan(near.x, length(near.yz)), atan(near.y, near.z)) + vec2(1.5, 1.25)) / vec2(3., 3.6);
  // The angles jump below the head. Without its own slopes, the picture would
  // be read at its coarsest there and leave a dark line down the neck.
  vec2 dx = dFdx(where), dy = dFdy(where);
  if (abs(dx.y) + abs(dy.y) > .5) dx = dy = vec2(0.);
  return c * (1. - vec3(.83, .87, .90) * textureGrad(uShade, where, dx, dy).r * amount);
}
`

const material = (options: THREE.ShaderMaterialParameters) => new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, ...options, uniforms: {...lightUniforms, ...shadeUniforms, ...scalpUniforms, ...options.uniforms}})

export const skinMaterial = (color: THREE.Texture, normal: THREE.Texture) => material({
  uniforms: {uColor: {value: color}, uNormal: {value: normal}},
  vertexShader: vertex(),
  fragmentShader: /* glsl */`
uniform sampler2D uColor, uNormal;
${common}
void main() {
  vec3 N = normalize(vNormal), V = normalize(cameraPosition - vWorld);
  // The hairy part of the head, by the angles around its middle.
  vec3 near = vPlace - vec3(0., 8., 53.);
  float turn_ = atan(near.y, near.z), side = atan(abs(near.x), length(near.yz));
  float scalp = smoothstep(-1.14, -1., turn_) * (1. - smoothstep(2.03, 2.28, turn_)) * (1. - smoothstep(1.23, 1.49, side));
  // Fine shape of eyes, nose, lips and ears, from the picture.
  vec3 fine = texture(uNormal, vUv).xyz * 2. - 1.;
  vec3 q0 = dFdx(vWorld), q1 = dFdy(vWorld);
  vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
  vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float m = max(dot(T, T), dot(B, B));
  if (m > 0.) N = normalize(mat3(T / sqrt(m), B / sqrt(m), N) * vec3(fine.xy * vec2(.45, -.45), fine.z));

  vec3 albedo = texture(uColor, vUv).rgb;
  bool eye = min(albedo.g, albedo.b) > .22;
  float broad = noise(vPlace * .055) - .5, patchy = noise(vPlace * .32 + 7.) - .5, small = noise(vPlace * 1.9 + 3.) - .5;
  // Pores and fine lines as height, and a little unevenness in colour.
  float fineOn = grain(.55), pores = noise(vPlace * 2.6) * .6 + noise(vPlace * 5.7 + 11.) * .4;
  if (eye) albedo *= .60; // Painted brighter than any real eye.
  else {
    N = tilted(N, pores, .075 * fineOn);
    albedo *= 1. + .10 * broad + .07 * patchy + .06 * small * grain(1.2) + .05 * (pores - .5) * fineOn;
    albedo *= mix(vec3(1.), vec3(1.05, .99, .95), clamp(patchy * 2., -1., 1.) * .5);
    albedo = mix(albedo, vec3(.198, .088, .058) * (1. + .16 * patchy + .10 * small), scalp * .8);
  }
  float rough = eye ? .16 : mix(.50 + .12 * patchy + .08 * small, .60, scalp), gloss = eye ? 1. : mix(1., .55, scalp);
  vec3 c = skin(albedo, N, V, rough, gloss, vOpen);
  colour = vec4(shaded(c, 1.), 1.);
}`,
})

// The crop has a skin side and a cut side.
export const patchMaterial = () => material({
  side: THREE.DoubleSide,
  vertexShader: vertex('in float upper;\nout float vUpper;', 'vUpper = upper;'),
  fragmentShader: /* glsl */`
in float vUpper;
${common}
void main() {
  vec3 N = normalize(vNormal), V = normalize(cameraPosition - vWorld);
  if (!gl_FrontFacing) N = -N;
  float broad = noise(vPlace * .16) - .5, patchy = noise(vPlace * .7 + 7.) - .5, small = noise(vPlace * 3.1 + 3.) - .5;
  float fineOn = grain(.4), pores = noise(vPlace * 4.4) * .55 + noise(vPlace * 9.7 + 11.) * .45;
  N = tilted(N, pores, .05 * fineOn * vUpper);
  vec3 albedo = vec3(.198, .088, .058) * (1. + .12 * broad + .14 * patchy + .12 * small + .10 * (pores - .5) * fineOn);
  // The cut shows paler deeper skin.
  albedo = mix(vec3(.30, .145, .105) * (1. + .10 * patchy + .10 * small), albedo, vUpper);
  vec3 c = skin(albedo, N, V, .58, mix(.35, .6, vUpper), 1.);
  colour = vec4(shaded(c, vUpper), 1.);
}`,
})
