// The hairs of a square of scalp, drawn one by one: every line is a hair that
// the simulator made, see lab/square-drawing.js. Nothing lies between them, so
// the skin can be seen, and every hair throws a real shadow on the others and
// on the skin.
import * as THREE from 'three'
import {changedUniforms, fateCheck, hairPixel, outside, ribbonPixel, shared, strandBasics} from './hair-materials'
import type {Section} from './section'

export const poresAcross = 1536

const plotUniforms = () => ({
  uFirst: {value: 0},
  // Three places for each hair: its hole, the way the skin looks there, and one way across.
  uPores: {value: null as THREE.Texture | null},
  // The square as a flat place: its middle, the ways along, over and up, and half of its side and the height of its hair.
  uFlatAt: {value: new THREE.Vector3()}, uFlatAlong: {value: new THREE.Vector3(1, 0, 0)}, uFlatOver: {value: new THREE.Vector3(0, 1, 0)}, uFlatUp: {value: new THREE.Vector3(0, 0, 1)},
  uFlatSize: {value: new THREE.Vector2(10, 10)},
  uAcross: {value: 1}, // Points of the shadow picture for each millimetre.
})

export function poresOf({pores}: NonNullable<Section['plot']>) {
  const height = Math.max(1, Math.ceil(pores.length / 4 / poresAcross)), data = new Float32Array(4 * poresAcross * height)
  data.set(pores)
  const texture = new THREE.DataTexture(data, poresAcross, height, THREE.RGBAFormat, THREE.FloatType)
  texture.needsUpdate = true
  return texture
}
export function setPlot(u: Record<string, THREE.IUniform>, {p, along, over, up, tall, side}: NonNullable<Section['plot']>, pores: THREE.Texture) {
  u.uPores.value = pores
  u.uFlatAt.value.fromArray(p); u.uFlatAlong.value.fromArray(along); u.uFlatOver.value.fromArray(over); u.uFlatUp.value.fromArray(up)
  u.uFlatSize.value.set(side / 2, tall)
}

// A hair stands in its hole. When the skin there moves or tips over, the whole
// hair goes with it. The same law as `poreMove` in lab/scalp/square.js.
const standing = /* glsl */`
in vec2 corner;
in vec4 place0, place1;
in uvec2 pack0, pack1;
uniform int uFirst;
uniform highp sampler2D uPores;
uniform vec3 uFlatAt, uFlatAlong, uFlatOver, uFlatUp;
uniform vec2 uFlatSize;
vec3 poreAt(int k, int part) { int i = 3 * k + part; return texelFetch(uPores, ivec2(i % ${poresAcross}, i / ${poresAcross}), 0).xyz; }
// The fourth number of a place is the number of the hair, and after the point how
// much of the light from all sides gets there.
Point standing(vec4 place, uvec2 rest, out int who, out float open) {
  Point o;
  uvec4 tone = uvec4(rest.y, rest.y >> 8, rest.y >> 16, rest.y >> 24) & 255u;
  who = int(place.w); open = min(1., fract(place.w) / .998);
  o.kind = 0; o.last = tone.a > 127u; o.colour = vec3(tone.rgb) / 255.;
  o.width = max(0., float(split(rest.x).w) / 127.) * .2;
  o.p = place.xyz;
  lieOf(rest, o.t, o.face);
  if (uScalpBounds0.z > 0.) {
    vec3 hole = poreAt(who, 0), up = poreAt(who, 1), a = poreAt(who, 2), b = cross(up, a), d = scalpShift(scalpUV(scalpPlain(hole)));
    vec3 now = normalize(cross(a + scalpShift(scalpUV(scalpPlain(hole + a))) - d, b + scalpShift(scalpUV(scalpPlain(hole + b))) - d));
    vec4 q = normalize(vec4(cross(up, now), 1. + dot(up, now)));
    o.p = hole + d + turned(q, o.p - hole); o.t = turned(q, o.t); o.face = turned(q, o.face);
  }
  vec3 from = o.p - uFlatAt;
  o.out_ = vec3(dot(from, uFlatAlong), dot(from, uFlatOver), dot(from, uFlatUp));
  o.at = clamp(o.out_.z / uFlatSize.y, 0., 1.) * uJoints;
  o.n = o.axis = uFlatUp; o.lift = 0.;
  return o;
}
`

const lightHere = /* glsl */`
uniform vec4 uReach;
// How much of a lamp a point between single hairs sees. All hairs are in the shadow
// picture. The nearer the hair in front, the sharper its shadow: first the distance of
// what stands in the way, then five rays that go apart by as much as the lamp is wide.
float between(sampler2D map, mat4 place, vec3 from, vec3 world, float size, float turn) {
  if (uShadowOn == 0.) return 1.;
  vec4 s = place * vec4(world + .12 * from, 1.);
  vec3 p = s.xyz / s.w;
  if (p.x <= 0. || p.x >= 1. || p.y <= 0. || p.y >= 1. || p.z >= 1.) return 1.;
  float least = .6 * uShadowTexel, most = max(least, uReach.y * size / uShadowSize.x), near = 0., found = 0., sum = 0.;
  for (int i = 0; i < 4; i++) {
    float r = most * (float(i) + .5) / 4., a = turn + 2.3999632 * float(i), d = depthOf(map, p.xy + r * vec2(cos(a), sin(a)));
    if (d < p.z) { near += 1. / (p.z - d + 1e-5); found++; }
  }
  if (found == 0.) return 1.;
  float wide = clamp(found / near * uShadowSize.y * size / uShadowSize.x, least, most);
  for (int i = 0; i < 5; i++) {
    float r = wide * sqrt((float(i) + .5) / 5.), a = turn + 1.7 + 2.3999632 * float(i);
    sum += step(p.z, depthOf(map, p.xy + r * vec2(cos(a), sin(a))));
  }
  return sum / 5.;
}
// How much light is left after a way through the square: up to the ends of its hair or
// out at one of its sides. The table by height tells how much hair lies there on average.
float through(vec3 at, vec3 way) {
  if (way.z <= 0.) return 0.;
  vec2 side = max(vec2(0.), uFlatSize.x - at.xy * sign(way.xy)) / max(vec2(1e-4), abs(way.xy));
  float far = max(0., min((uFlatSize.y - at.z) / way.z, min(side.x, side.y)));
  vec2 here = bodyAt(clamp(at.z / uFlatSize.y, 0., 1.) * uJoints).xy, there = bodyAt(clamp((at.z + far * way.z) / uFlatSize.y, 0., 1.) * uJoints).xy;
  return exp(-(way.z > .05 ? (here.x - there.x) / way.z : here.y * far));
}
void lightOn(Point o, vec3 world, mat3 room, float breadth, float open, int point) {
  vec3 T = normalize(room * o.t), N = normalize(room * uFlatUp), V = normalize(cameraPosition - world), albedo = o.colour * vec3(.40, .44, .485), gets = vec3(0.);
  vec3 face = room * o.face;
  vFace = normalize(face - T * dot(face, T) + 1e-5 * N);
  vAlong = T; vEye = V; vBreadth = breadth;
  float turn = 6.2831853 * fract(hash(point, 1) + uSpin);
  gets.x = between(uShadow, uShadowMatrix, uKeyFrom, world, uLampSize.x, turn);
  if (uRim.x > 0.) gets.y = between(uRimShadow, uRimShadowMatrix, uRimFrom, world, uLampSize.y, turn);
  if (uFill.x > 0.) { vec3 f = uFillFrom * room; gets.z = through(o.out_, vec3(dot(f, uFlatAlong), dot(f, uFlatOver), dot(f, uFlatUp))); }
  vec3 along = vec3(dot(T, uKeyFrom), dot(T, uRimFrom), dot(T, uFillFrom)), across = sqrt(max(vec3(0.), 1. - along * along)) * gets;
  // Hairs that stand alone mirror more of the room than those of a loc, see sheen: 3 % from above, 5 % from the side.
  float edge = 1. - abs(dot(N, V));
  vEven = .45 * albedo * (uKey * across.x + uRim * across.y + uFill * across.z) + mix(uGround, uSky, .5 + .5 * N.z) * open * (.3 * albedo + .032 + .022 * edge * edge);
  vec2 none;
  // The weak light from the front has no sharp shine of its own.
  if (uFill.x > 0.) vEven += uFill * gets.z * shine(T, vFace, V, uFillFrom, uLampSize.z, breadth, N, none);
  vGets = gets.xy;
}
`
// One piece of a hair as a flat ribbon that faces the eye or the lamp. `finish` gets its
// point, and `wide` is its width in points of the picture.
const ribbon = (least: string, density: string, eye: string, finish: string) => /* glsl */`
out vec3 vRight;
out float vRidge, vCover, vWide;
flat out float vStart;
void main() {
  ${finish && 'vEven = vAlong = vFace = vEye = vec3(0.); vGets = vec2(0.); vBreadth = 1.;'}
  vRight = vec3(0.); vRidge = vCover = vWide = 0.; vStart = 0.;
  bool end = corner.y > .5;
  int first = uFirst + gl_InstanceID, who;
  vec4 fate = fateOf(first + 1);
  float part = partOf(fate, float(first)), open;
  if (pack0.y >> 24 > 127u || part > .5) { ${outside} return; }
  // A stump ends where the hair was cut, also between two points.
  float s = corner.y * (part == 0. && fate.z < float(first + 1) ? fate.z - float(first) : 1.);
  Point o;
  if (s <= 0.) o = standing(place0, pack0, who, open); else if (s >= 1.) o = standing(place1, pack1, who, open);
  else { float before; Point a = standing(place0, pack0, who, before); o = bend(a, standing(place1, pack1, who, open), s); open = mix(before, open, s); }
  if (uRootsOnly && o.out_.z > 2.) { ${outside} return; }
  mat3 room = mat3(modelMatrix);
  vec4 world = modelMatrix * vec4(o.p, 1.), view = viewMatrix * world;
  vec3 aim = isOrthographic ? vec3(0., 0., 1.) : normalize(-view.xyz), right = cross(mat3(viewMatrix) * room * o.t, aim);
  float turned_ = length(right);
  // A hair that points at the viewer has no side. Take the one across its step.
  if (turned_ < .05) { right = cross(mat3(viewMatrix) * room * (place1.xyz - place0.xyz) + vec3(1e-4, 0., 0.), aim); turned_ = max(length(right), 1e-5); }
  right /= turned_;
  float breadth = breadthOf(o, world.xyz, ${eye}, room), width = o.width * breadth, pixels = ${density}, wide = width * pixels;
  vCover = min(1., wide / max(wide, ${least}));
  view.xyz += right * corner.x * .5 * max(width, ${least} / pixels);
  gl_Position = projectionMatrix * view;
  vRidge = corner.x; vWide = wide; vRight = right * mat3(viewMatrix); vStart = hash(who, 5);
  ${finish}
}`
// Where a hair is narrower than a pixel, it takes only that share of the pixels it
// lies on, each time others. The mean of all pictures is right, whatever lies behind.
// `whole` = it is there or not all along instead, in so many of the pictures. In the mean
// of a few, single pixels would be a row of dots.
const byChance = (spin: string, whole: string) => /* glsl */`
flat in float vStart;
bool left_() { return vCover < 1. && fract((${whole} ? 0. : 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) + vStart + ${spin}) >= vCover; }
`

const uniforms = () => ({...shared(), ...changedUniforms(), ...plotUniforms()})
export const plotMaterial = (changed = false) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, defines: {CHANGED: changed ? 1 : 0}, uniforms: uniforms(), side: THREE.DoubleSide,
  vertexShader: `${strandBasics}${fateCheck}${standing}${lightHere}
${ribbon('1.15', 'uPixels / max(1e-3, isOrthographic ? 1. : -view.z)', 'cameraPosition', 'lightOn(o, world.xyz, room, breadth, open, end ? first + 1 : first);')}`,
  fragmentShader: /* glsl */`
${hairPixel}
${ribbonPixel}
uniform float uSpin;
uniform bool uMean;
${byChance('uSpin', 'uMean')}
layout(location = 0) out vec4 colour;
void main() { if (left_()) discard; colour = vec4(ofRealHair(), 1.); }`,
})
// The same hairs seen from a lamp, for the shadow picture.
export const plotShadowMaterial = (changed = false) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, defines: {CHANGED: changed ? 1 : 0}, uniforms: uniforms(), side: THREE.DoubleSide,
  vertexShader: `${strandBasics}${fateCheck}${standing}
uniform float uAcross;
${ribbon('1.', 'uAcross', 'world.xyz + 1e3 * vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])', '')}`,
  fragmentShader: /* glsl */`
#include <packing>
in float vCover;
${byChance('0.', 'false')}
layout(location = 0) out vec4 colour;
void main() { if (left_()) discard; colour = packDepthToRGBA(gl_FragCoord.z); }`,
})
