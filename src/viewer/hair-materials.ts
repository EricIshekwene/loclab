import * as THREE from 'three'
import {fibreLight, guideTable} from './fibre.glsl'
import {lightUniforms} from './light'
import {scalpShader, scalpUniforms} from './scalp'

// Values that every hair material reads, set once per frame.
export const frameUniforms = {
  uGuides: {value: null as THREE.Texture | null},
  uSpan: {value: 1},
  uPixels: {value: 1},   // Picture height divided by the view's opening: pixels per mm at 1 mm.
  uSize: {value: new THREE.Vector2(1, 1)},
  uRootsOnly: {value: false},
  uGlow: {value: new THREE.Color(0xd97757)},
  // The felted surface between the simulated hairs, see lab/felt.js.
  uFelt: {value: null as THREE.Texture | null},
  uFelted: {value: false},
  // How much finer the surface is read than one pixel needs. Then every step of
  // a smooth picture catches other hairs, and the glints of single hairs stay.
  uFeltFine: {value: 1},
}
// Values of one loc. They are set right before it is drawn.
const locUniforms = () => ({
  uRow: {value: 0}, uJoints: {value: 1}, uMoved: {value: false}, uRadius: {value: 4}, uTint: {value: 0},
  uFeltAt: {value: new THREE.Vector4(2, 12, 0, 0)}, // Repeats around and along, and where the picture starts.
})
const shared = () => ({...lightUniforms, ...frameUniforms, ...scalpUniforms, ...locUniforms()})
// Hairs of this loc that are drawn apart from it or are no longer whole.
const changedUniforms = () => ({uFates: {value: null as THREE.Texture | null}, uFateCount: {value: 0}})
export const fatesAcross = 1024

// Finds the point of a hair in the current pose, its direction, the side of
// the loc that it lies on and how much of a pixel it fills.
const strandCommon = /* glsl */`
precision highp int;
${guideTable}
${scalpShader}
${fibreLight}
uniform float uPixels, uRadius, uTint, uGain;
uniform bool uRootsOnly;
uniform vec3 uGlow;

struct Point { vec3 p; vec3 t; vec3 n; float width; vec3 colour; int kind; bool last; float at; float lift; vec3 out_; vec3 axis; };

ivec4 split(uint w) { int i = int(w); return ivec4(i << 24, i << 16, i << 8, i) >> 24; }

// The share says how much a root hair follows its loc: 0 stays with the skin, 1
// goes with the loc, less than 0 passes from one to the other as usual.
Point look(vec3 p, float at, uvec2 rest, float share) {
  Point o;
  vec3 made = p;
  vec4 lay = vec4(split(rest.x)) / 127.;
  uvec4 tone = uvec4(rest.y, rest.y >> 8, rest.y >> 16, rest.y >> 24) & 255u;
  o.at = at;
  o.kind = int(tone.a & 127u);
  o.last = tone.a > 127u;
  o.width = max(0., lay.w) * .2;
  o.colour = vec3(tone.rgb) / 255.;
  vec3 t = normalize(lay.xyz + vec3(0., 0., 1e-4)), middle = along(0, at), away = p - middle;
  int i = int(at), last = int(uJoints);
  vec3 axis = normalize(joint(0, min(i + 1, last)) - joint(0, max(0, min(i, last - 1))));
  // A root hair stays in its pore. Further out it follows the loc.
  float k = o.kind != 0 ? 1. : share < 0. ? smoothstep(0., 1.75, at) : share;
  if (uMoved) {
    vec4 q = turn(at);
    vec3 bent = turned(q, away);
    away = mix(away, bent, k);
    t = normalize(mix(t, turned(q, t), k));
    axis = turned(q, axis);
    p = along(1, at) + away;
  }
  // The pore moves with the skin, and no hair goes through it.
  if (o.kind == 0) p = rootPlace(p, made, at, k);
  vec3 side = away - axis * dot(away, axis);
  float reach = length(side);
  o.lift = reach / uRadius;
  o.out_ = side; o.axis = axis;
  side /= max(reach, 1e-4);
  // On the scalp the hair faces away from the head, on the loc away from its middle.
  o.n = normalize(mix(axis + .25 * side, side, smoothstep(.2, 1.6, at)));
  o.p = p; o.t = t;
  return o;
}
vec3 colourOf(Point o, vec3 world, vec3 eye, mat3 room) {
  vec3 T = normalize(room * o.t), N = normalize(room * o.n), V = normalize(eye - world), c;
  float edge = pow(1. - abs(dot(N, V)), 2.);
  vec2 body = bodyAt(o.at);
  // A loc that is made of nothing but its own hairs.
  if (body.x > 0.) {
    c = amongHairs(world, T, N, V, room * o.out_, normalize(room * o.axis), body, o.colour * vec3(.40, .44, .485), openness(o.at));
    return mix(c, uGlow * (.25 + .9 * edge), uTint * (.10 + .55 * edge));
  }
  // Hair deep inside gets less light than hair on top.
  float open = openness(o.at) * mix(.42, 1., smoothstep(.45, 1.15, o.lift));
  open *= .55 + .45 * smoothstep(.0, 1.2, o.at);
  // Darker and less brown than the generator's shades, as in photos of 4C hair.
  vec3 albedo = o.colour * vec3(.40, .44, .485) * (o.kind == 0 ? 1.3 : 1.);
  c = fibre(T, N, V, albedo, open, lit(world, N));
  return mix(c, uGlow * (.25 + .9 * edge), uTint * (.10 + .55 * edge));
}
`

// Each entry tells of one hair: its first vertex, the vertex after its last, where
// its stump ends (with a fraction, less than the first for none), and whether the
// rest is still in the loc. They are sorted.
// For a hair on the surface of the loc it tells of a stretch that was pulled out:
// the first vertex in it, the one after the first vertex behind it, where the hair
// stops before it, and with a minus sign where it goes on. See lab/scalp/gaps.js.
const fateCheck = /* glsl */`
#if CHANGED
uniform highp sampler2D uFates;
uniform int uFateCount;
vec4 fateAt(int k) { return texelFetch(uFates, ivec2(k % ${fatesAcross}, k / ${fatesAcross}), 0); }
vec4 fateOf(int i) {
  int low = 0, high = uFateCount - 1;
  while (low < high) { int mid = (low + high + 1) / 2; if (int(fateAt(mid).x) <= i) low = mid; else high = mid - 1; }
  vec4 f = fateAt(low);
  return i >= int(f.x) && i < int(f.y) ? f : vec4(-1.);
}
#else
vec4 fateOf(int i) { return vec4(-1.); }
#endif
// For the piece from vertex i to the next: 0 is a stump, 1 what is still in the
// loc, 2 is gone, less than 0 is a whole hair.
float partOf(vec4 fate, float i) { return fate.x < 0. ? -1. : i <= fate.z ? 0. : fate.w > .5 || (fate.w < 0. && i + 1. > -fate.w) ? 1. : 2.; }
`

const outside = 'gl_Position = vec4(2., 2., 2., 1.);'

// Hairs that are thinner than a pixel: lines that are as opaque as the part of
// the pixel that they cover.
export const lineMaterial = (changed = false) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  defines: {CHANGED: changed ? 1 : 0},
  uniforms: {...shared(), ...changedUniforms(), uLow: {value: new THREE.Vector3()}, uBox: {value: new THREE.Vector3()}, uGain: {value: 1}},
  transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  vertexShader: /* glsl */`
in uvec4 pack;
uniform vec3 uLow, uBox;
out vec4 vColour;
out float vPart;
#if CHANGED
flat out vec4 vGap;
out float vAt;
#endif
${strandCommon}
${fateCheck}
void main() {
  vec4 a = vec4(unpackSnorm2x16(pack.x), unpackSnorm2x16(pack.y)) * .5 + .5;
  vec4 fate = fateOf(gl_VertexID);
  bool gap = fate.x >= 0. && fate.w < 0.;
  float part = gap ? -1. : partOf(fate, float(gl_VertexID));
#if CHANGED
  vGap = gap ? fate : vec4(-1.); vAt = float(gl_VertexID);
#endif
  Point o = look(uLow + uBox * a.xyz, a.w * uJoints, pack.zw, part);
  vPart = part;
  if (uRootsOnly && o.kind != 0) { vColour = vec4(0.); ${outside} return; }
  vec4 world = modelMatrix * vec4(o.p, 1.), view = viewMatrix * world;
  gl_Position = projectionMatrix * view;
  float cover = min(1., o.width * uPixels / max(1e-3, isOrthographic ? 1. : -view.z) * uGain);
  vColour = vec4(colourOf(o, world.xyz, cameraPosition, mat3(modelMatrix)), 1.) * cover;
}`,
  fragmentShader: /* glsl */`
in vec4 vColour;
in float vPart;
#if CHANGED
flat in vec4 vGap;
in float vAt;
#endif
layout(location = 0) out vec4 colour;
void main() {
#if CHANGED
  // Between a stump and the rest of its hair is a gap. What was pulled out of the
  // surface of the loc is gone too. The end of each piece of line knows about it.
  if (vPart > 1.001 || abs(vPart - round(vPart)) > .001 || (vGap.x >= 0. && vAt > vGap.z && vAt < -vGap.w)) discard;
#endif
  colour = vColour;
}`,
})

// Hairs that are wider than a pixel: flat ribbons that face the viewer and are
// shaded as round fibres. `thin` is for the same hairs seen from afar: they
// cover only a part of each pixel, so they may not hide what lies behind them.
// `packed` reads points in the short form of the lighter levels.
export const ribbonMaterial = (changed = false, thin = false, packed = false) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  defines: {CHANGED: changed ? 1 : 0, PACKED: packed ? 1 : 0},
  uniforms: {...shared(), ...changedUniforms(), uLow: {value: new THREE.Vector3()}, uBox: {value: new THREE.Vector3()}, uGain: {value: 1}, uFirst: {value: 0}},
  transparent: true, depthWrite: !thin, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  vertexShader: /* glsl */`
in vec2 corner;
#if PACKED
in uvec4 pack0, pack1;
uniform vec3 uLow, uBox;
#else
in vec4 place0, place1;
in uvec2 pack0, pack1;
#endif
uniform vec2 uSize;
uniform int uFirst;
out vec3 vColour, vAcross, vWorld;
out float vRidge, vCover;
flat out vec3 vShine;
${strandCommon}
${fateCheck}
struct Made { vec3 p; float at; uvec2 rest; };
#if PACKED
Made made(uvec4 k) { vec4 a = vec4(unpackSnorm2x16(k.x), unpackSnorm2x16(k.y)) * .5 + .5; return Made(uLow + uBox * a.xyz, a.w * uJoints, k.zw); }
#define FROM made(pack0)
#define TO made(pack1)
#else
#define FROM Made(place0.xyz, place0.w, pack0)
#define TO Made(place1.xyz, place1.w, pack1)
#endif
Point now(Made m, float part) { return look(m.p, m.at, m.rest, part); }
void main() {
  vColour = vAcross = vWorld = vShine = vec3(0.); vRidge = vCover = 0.;
  bool end = corner.y > .5;
  Made a = FROM;
  int first = uFirst + gl_InstanceID;
  vec4 fate = fateOf(first + 1);
  float part = partOf(fate, float(first));
  uint what = a.rest.y >> 24;
  bool root = (what & 127u) == 0u;
  if (what > 127u || (uRootsOnly && !root) || part > 1.5) { ${outside} return; }
  Made b = TO, m = a;
  if (end) m = b;
  Point o = now(m, part);
  // Drawn out by a pull, a root hair no longer runs in the direction it was made in.
  if (root && (uMoved || uScalpBounds0.z > 0.)) {
    float rise = (b.at - a.at) / max(1e-4, distance(a.p, b.p));
    vec3 way = vec4(split(m.rest.x)).xyz, ahead = look(m.p + .05 * normalize(way + vec3(0., 0., 1e-4)), max(0., m.at + .05 * rise), m.rest, part).p - o.p;
    if (dot(ahead, ahead) > 1e-8) o.t = normalize(ahead);
  }
  // A stump ends where the hair was cut, also between two points.
  if (end && part == 0. && fate.z < float(first + 1)) o.p = mix(now(a, part).p, o.p, fate.z - float(first));
  // Behind a gap it goes on in the same way.
  if (!end && fate.w < 0. && part == 1. && float(first) < -fate.w) o.p = mix(o.p, now(b, part).p, -fate.w - float(first));
  vec4 world = modelMatrix * vec4(o.p, 1.), view = viewMatrix * world;
  vec3 dir = mat3(viewMatrix) * mat3(modelMatrix) * o.t, aim = isOrthographic ? vec3(0., 0., 1.) : normalize(-view.xyz);
  vec3 right = cross(dir, aim);
  float turned = length(right);
  // A hair that points at the viewer has no side. Take the one across its step.
  if (turned < .05) { right = cross(mat3(viewMatrix) * mat3(modelMatrix) * (now(b, part).p - now(a, part).p) + vec3(1e-4, 0., 0.), aim); turned = max(length(right), 1e-5); }
  right /= turned;
  float pixels = uPixels / max(1e-3, isOrthographic ? 1. : -view.z), wide = o.width * pixels;
  // The ribbon is never narrower than a pixel. Then it is as opaque as its share.
  vCover = min(1., wide / max(wide, 1.15) * uGain);
  view.xyz += right * corner.x * .5 * max(o.width, 1.15 / pixels) ;
  gl_Position = projectionMatrix * view;
  vRidge = corner.x;
  vColour = colourOf(o, world.xyz, cameraPosition, mat3(modelMatrix));
}`,
  fragmentShader: /* glsl */`
in vec3 vColour, vAcross, vWorld;
in float vRidge, vCover;
flat in vec3 vShine;
layout(location = 0) out vec4 colour;
void main() {
  if (vCover <= 0.) discard;
  float round_ = sqrt(max(0., 1. - vRidge * vRidge));
  float glint = exp(-7. * (vRidge + .22) * (vRidge + .22));
  // The narrower the hair on screen, the less of its roundness can be seen.
  float seen = smoothstep(.8, 2.6, vCover * 2.6);
  colour = vec4(vColour * mix(1., (.50 + .50 * round_) * (.80 + .55 * glint), seen), 1.) * vCover;
}`,
})

const coreVertex = /* glsl */`
precision highp int;
in vec4 place;
in vec2 at;
in vec4 tone;
${guideTable}
uniform float uRadius;
out vec3 vWorld, vNormal, vAxis;
out vec2 vAt;
out float vTone, vFill, vOpen, vJoint, vShade;
`
const corePlace = /* glsl */`
  float j = clamp(place.w, 0., uJoints - .0001);
  vec3 p = place.xyz, n = normal;
  int i = int(j), last = int(uJoints);
  vec3 axis = normalize(joint(0, min(i + 1, last)) - joint(0, i));
  if (uMoved) {
    vec4 q = turn(j);
    p = along(1, j) + turned(q, p - along(0, j)); n = turned(q, n); axis = turned(q, axis);
  }
`
const coreMain = (lift: string) => /* glsl */`
${coreVertex}
${fibreLight}
void main() {
  ${corePlace}
  ${lift}
  mat3 room = mat3(modelMatrix);
  vec4 world = modelMatrix * vec4(p, 1.);
  vWorld = world.xyz; vNormal = room * n; vAxis = room * axis; vAt = at; vTone = tone.r; vFill = tone.a; vOpen = openness(j); vJoint = j;
  vShade = lit(vWorld, normalize(vNormal));
  gl_Position = projectionMatrix * viewMatrix * world;
}`
const coreCommon = /* glsl */`
in vec3 vWorld, vNormal, vAxis;
in vec2 vAt;
in float vTone, vFill, vOpen, vJoint, vShade;
uniform sampler2D uFelt;
uniform bool uFelted;
uniform float uFeltFine;
uniform vec4 uFeltAt;
uniform float uTint;
uniform vec3 uGlow;
${fibreLight}
layout(location = 0) out vec4 colour;

// Short curled hairs in every direction, lit one by one as far as they can be
// told apart. Further away they turn into a rough dull surface.
vec3 feltLight(vec4 f, vec3 N, vec3 V, vec3 A, vec3 B) {
  vec2 d = f.gb * 2. - 1.;
  float sure = min(1., length(d)), angle = .5 * atan(d.y, d.x + 1e-5);
  vec3 T = normalize(A * cos(angle) + B * sin(angle));
  // Tufts that stand out catch light on one side and shade the other.
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld), g1 = cross(dy, N), g2 = cross(N, dx);
  float det = dot(dx, g1);
  vec3 g = sign(det) * (dFdx(f.a) * g1 + dFdy(f.a) * g2);
  vec3 M = normalize(abs(det) * N - .34 * g);
  vec3 albedo = vec3(.0085, .0081, .0082);
  float open = vOpen * (.04 + .96 * f.a * f.a), tone = (f.r * 4. * 1.25 + .03) * vTone * 255. / 160.;
  vec3 one = fibre(T, M, V, albedo, open, vShade), other = fibre(normalize(cross(M, T)), M, V, albedo, open, vShade);
  return mix(.5 * (one + other), one, sure) * tone;
}
// The picture is 13 mm wide and would come back again and again along a loc. So
// the part of it that is shown changes from spot to spot. Where two parts meet,
// the tuft that stands out further lies on top.
vec4 feltHere() {
  vec2 p = vAt * uFeltAt.xy + uFeltAt.zw, dx = dFdx(p) * uFeltFine, dy = dFdy(p) * uFeltFine;
  float around = 6.2831853 * vAt.x, k = 2.1 * sin(around + 1.9 * p.y) + 1.6 * sin(2. * around - 1.31 * p.y + 3.) + 1.4 * sin(2.63 * p.y + 5.) + .7 * p.y, i = floor(k);
  const vec2 other = vec2(.7548777, .5698403);
  vec4 a = textureGrad(uFelt, p + i * other, dx, dy), b = textureGrad(uFelt, p + (i + 1.) * other, dx, dy);
  return mix(a, b, smoothstep(.35, .65, k - i + .5 * (b.a - a.a)));
}
vec3 glow(vec3 c, vec3 N, vec3 V) {
  float edge = pow(1. - abs(dot(N, V)), 2.);
  return mix(c, uGlow * (.25 + .9 * edge), uTint * (.10 + .55 * edge));
}
`
// The body of a loc. From afar its surface hairs are a picture on it, with
// their shade and direction, lit in the same way as the hairs themselves.
export const coreMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: {...shared(), uPicture: {value: null as THREE.Texture | null}, uPictured: {value: false}, uPictureEnd: {value: 1}, uInside: {value: false}},
  vertexShader: coreMain(''),
  fragmentShader: /* glsl */`
${coreCommon}
uniform sampler2D uPicture;
uniform bool uPictured;
uniform float uPictureEnd;
uniform bool uInside; // The dark inside of a loc of real hairs: hardly any light gets here.
void main() {
  vec3 N = normalize(vNormal), V = normalize(cameraPosition - vWorld), A = normalize(vAxis - N * dot(vAxis, N)), B = cross(N, A), c;
  // Where one sees through the hairs, there is no closed inside.
  if (uInside && vFill < .1) discard;
  if (uInside) { colour = vec4(glow(vec3(.0011, .00098, .0009) * vOpen, N, V), 1.); return; }
  vec4 f = vec4(0.);
  if (uFelted) { f = feltHere(); c = feltLight(f, N, V, A, B); }
  else c = fibre(normalize(A + .5 * B), N, V, vec3(.0125, .0108, .0098) * (vTone * 255. / 160.), vOpen * .55, vShade);
  if (uPictured) {
    vec4 s = texture(uPicture, vec2(vAt.x, vAt.y / uPictureEnd));
    float cover = s.b;
    if (cover > .004) {
      float lean = (s.g - .5 * cover) / cover * 3.14159265;
      // A round hair catches a little more light than one that is painted on.
      vec3 tint = vec3(.48, .454, .454) * (s.r / cover / 16.);
      vec3 over = fibre(normalize(A * cos(lean) + B * sin(lean)), N, V, tint, vOpen, vShade);
      // Tufts that stand out lie over the wound hairs.
      c = mix(c, over, cover * (1. - .95 * smoothstep(.26, .52, f.a)));
    }
  }
  colour = vec4(glow(c, N, V), 1.);
}`,
})
// Close up the wound hairs are drawn one by one. The tufts above them follow
// as a second, open surface.
export const tuftMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: shared(),
  transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  vertexShader: coreMain('p += n * (.11 * uRadius + .06);'),
  fragmentShader: /* glsl */`
${coreCommon}
void main() {
  vec4 f = feltHere();
  vec3 N = normalize(vNormal), V = normalize(cameraPosition - vWorld);
  // Seen from the side this surface would stand beside the loc as a thin veil.
  // There the hairs themselves make the outline.
  float cover = .95 * smoothstep(.26, .52, f.a) * smoothstep(.12, .42, dot(N, V));
  if (cover < .01) discard;
  vec3 A = normalize(vAxis - N * dot(vAxis, N)), B = cross(N, A);
  colour = vec4(glow(feltLight(f, N, V, A, B), N, V), 1.) * cover;
}`,
})

export const coreShadowMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: {...frameUniforms, ...locUniforms()},
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
precision highp int;
in vec4 place, tone;
${guideTable}
void main() {
  ${corePlace}
  // Under real hairs the core is narrower than the loc. The shadow is not.
  vec3 middle = along(uMoved ? 1 : 0, j);
  p = middle + (p - middle) / max(.1, tone.a);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.);
}`,
  fragmentShader: /* glsl */`
#include <packing>
layout(location = 0) out vec4 colour;
void main() { colour = packDepthToRGBA(gl_FragCoord.z); }`,
})

// The plain guides: one tube per loc along its centre line.
export const guideMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: {...shared(), uChosen: {value: -1}, uLast: {value: null as THREE.Texture | null}, uLight: {value: new THREE.Color(0xc6613f)}},
  vertexShader: /* glsl */`
precision highp int;
in vec2 ring;    // Place along the guide from 0 to 1, and around it.
in vec4 loc;     // Row, last joint, radius, unused.
uniform highp sampler2D uGuides;
uniform int uSpan;
out vec3 vNormal, vWorld;
flat out float vRow;
vec3 now(int row, int i, int last) { return texelFetch(uGuides, ivec2(uSpan + clamp(i, 0, last), row), 0).xyz; }
void main() {
  int row = int(loc.x), last = int(loc.y);
  float at = ring.x * loc.y;
  int i = min(int(at), last - 1);
  vec3 a = now(row, i, last), b = now(row, i + 1, last), p = mix(a, b, at - float(i));
  vec3 t = normalize(now(row, i + 2, last) - now(row, i - 1, last)), u = normalize(cross(t, abs(t.z) < .9 ? vec3(0., 0., 1.) : vec3(1., 0., 0.))), v = cross(t, u);
  vec3 n = cos(ring.y) * u + sin(ring.y) * v;
  vec4 world = modelMatrix * vec4(p + n * loc.z, 1.);
  vNormal = mat3(modelMatrix) * n; vWorld = world.xyz; vRow = loc.x;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
  fragmentShader: /* glsl */`
in vec3 vNormal, vWorld;
flat in float vRow;
uniform float uChosen;
uniform vec3 uLight, uSky, uGround, uKeyFrom, uKey;
layout(location = 0) out vec4 colour;
void main() {
  vec3 N = normalize(vNormal);
  vec3 base = abs(vRow - uChosen) < .5 ? uLight : vec3(.36, .33, .30);
  vec3 c = base * (mix(uGround, uSky, .5 + .5 * N.z) * 1.4 + uKey * .8 * max(0., dot(N, uKeyFrom)));
  colour = vec4(c, 1.);
}`,
})
