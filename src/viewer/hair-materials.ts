import * as THREE from 'three'
import {fibreLight, guideTable, hairShine} from './fibre.glsl'
import {lightUniforms} from './light'
import {scalpShader, scalpUniforms} from './scalp'
import {brightest, faceLight} from '../../lab/scalp/cut-face.js'

// Values that every hair material reads, set once per frame.
export const frameUniforms = {
  uGuides: {value: null as THREE.Texture | null},
  uSpan: {value: 1},
  uPixels: {value: 1},   // Picture height divided by the view's opening: pixels per mm at 1 mm.
  uRootsOnly: {value: false},
  uGlow: {value: new THREE.Color(0xd97757)},
  // The felted surface between the simulated hairs, see lab/felt.js.
  uFelt: {value: null as THREE.Texture | null},
  uFelted: {value: false},
  // How much finer the surface is read than one pixel needs. Then every step of
  // a smooth picture catches other hairs, and the glints of single hairs stay.
  uFeltFine: {value: 1},
  // The picture is the mean of several, and not one of a motion.
  uMean: {value: false},
}
// Values of one loc. They are set right before it is drawn.
const locUniforms = () => ({
  uRow: {value: 0}, uJoints: {value: 1}, uMoved: {value: false}, uSwell: {value: 1}, uRadius: {value: 4}, uTint: {value: 0},
  uCut: {value: new THREE.Vector2(-1e4, 1e5)}, // The first and the last joint that is there. A loc can end at a cut.
  uGrown: {value: false}, // Drawn from nothing but its own hairs, see lab/hair/drawing.js.
  uOval: {value: 1}, // Short side of a hair divided by its long side.
  uFeltAt: {value: new THREE.Vector4(2, 12, 0, 0)}, // Repeats around and along, and where the picture starts.
})
export const shared = () => ({...lightUniforms, ...frameUniforms, ...scalpUniforms, ...locUniforms()})
// Hairs of this loc that are drawn apart from it or are no longer whole.
export const changedUniforms = () => ({uFates: {value: null as THREE.Texture | null}, uFateCount: {value: 0}})
export const fatesAcross = 1024

// What it takes to read the points of hairs and to shade them.
export const strandBasics = /* glsl */`
precision highp int;
${guideTable}
${scalpShader}
${fibreLight}
${hairShine}
uniform float uPixels, uRadius, uTint, uGain;
uniform bool uRootsOnly;
uniform vec3 uGlow;

// "face" looks out of the flat side of the hair. It is 0 where nothing is known about it.
struct Point { vec3 p; vec3 t; vec3 n; vec3 face; float width; vec3 colour; int kind; bool last; float at; float lift; vec3 out_; vec3 axis; };

ivec4 split(uint w) { int i = int(w); return ivec4(i << 24, i << 16, i << 8, i) >> 24; }
// Direction of a hair, and where its flat side looks. See packHairs in lab/strands.js.
void lieOf(uvec2 rest, out vec3 way, out vec3 face) {
  ivec4 b = split(rest.x);
  if ((rest.y >> 24 & 64u) == 0u) { way = normalize(vec3(b.xyz) / 127. + vec3(0., 0., 1e-4)); face = vec3(0.); return; }
  vec3 t = vec3(vec2(b.xy) / 127., 0.);
  t.z = 1. - abs(t.x) - abs(t.y);
  if (t.z < 0.) t.xy += t.z * mix(vec2(-1.), vec2(1.), greaterThanEqual(t.xy, vec2(0.)));
  t = normalize(t);
  float s = t.z >= 0. ? 1. : -1., a = -1. / (s + t.z), c = t.x * t.y * a, turn = float(b.z + 128) / 255. * 3.14159265;
  way = t;
  face = cos(turn) * vec3(1. + s * t.x * t.x * a, s * c, -s * t.x) + sin(turn) * vec3(c, s + t.y * t.y * a, -t.y);
}
// A place between two points of a hair, on the curve that runs through both in their directions (a cubic after
// Hermite). Straight pieces show their corners from near. "s" goes from 0 to 1.
Point bend(Point a, Point b, float s) {
  Point o = a;
  vec3 way = b.p - a.p;
  float l = length(way), r = s * s, q = r * s;
  vec3 u = a.t * (dot(a.t, way) < 0. ? -l : l), v = b.t * (dot(b.t, way) < 0. ? -l : l);
  o.p = a.p + (3. * r - 2. * q) * way + (q - 2. * r + s) * u + (q - r) * v;
  o.t = normalize(6. * (s - r) * way + (3. * r - 4. * s + 1.) * u + (3. * r - 2. * s) * v + vec3(0., 0., 1e-7));
  o.n = normalize(mix(a.n, b.n, s)); o.face = mix(a.face, dot(a.face, b.face) < 0. ? -b.face : b.face, s);
  o.width = mix(a.width, b.width, s); o.colour = mix(a.colour, b.colour, s); o.at = mix(a.at, b.at, s);
  o.lift = mix(a.lift, b.lift, s); o.out_ = mix(a.out_, b.out_, s); o.axis = mix(a.axis, b.axis, s);
  return o;
}
// How wide the oval of a hair looks from the eye, in widths of a round hair with
// the same cross section.
float breadthOf(Point o, vec3 world, vec3 eye, mat3 room) {
  if (dot(o.face, o.face) < .1) return 1.;
  vec3 T = normalize(room * o.t), V = normalize(eye - world), across = V - T * dot(V, T), F = room * o.face;
  float f = dot(across, F - T * dot(F, T));
  f = min(1., f * f / max(1e-6, dot(across, across)));
  return sqrt(f / uOval + (1. - f) * uOval);
}
// What the pixels of a hair need. "even" is its colour without the shine. The
// shine is added for every pixel, see hairShine: "gets" is how much of the key
// light and of the light from behind arrives here.
out vec3 vEven, vAlong, vFace, vEye;
out vec2 vGets;
out float vBreadth;
`
// Finds the point of a hair in the current pose, its direction, the side of
// the loc that it lies on and how much of a pixel it fills.
const strandCommon = /* glsl */`
${strandBasics}
// The share says how much a root hair follows its loc: 0 stays with the skin, 1
// goes with the loc, less than 0 passes from one to the other as usual.
Point look(vec3 p, float at, uvec2 rest, float share) {
  Point o;
  vec3 made = p;
  uvec4 tone = uvec4(rest.y, rest.y >> 8, rest.y >> 16, rest.y >> 24) & 255u;
  o.at = at;
  o.kind = int(tone.a & 63u);
  o.last = tone.a > 127u;
  o.width = max(0., float(split(rest.x).w) / 127.) * .2;
  o.colour = vec3(tone.rgb) / 255.;
  vec3 t, face, middle = along(0, at), away = p - middle;
  lieOf(rest, t, face);
  int i = int(at), last = int(uJoints);
  vec3 axis = normalize(joint(0, min(i + 1, last)) - joint(0, max(0, min(i, last - 1))));
  // A root hair stays in its pore. Further out it follows the loc.
  float k = o.kind != 0 ? 1. : share < 0. ? smoothstep(0., 1.75, at) : share;
  if (uMoved) {
    vec4 q = turn(at);
    away *= mix(1., uSwell, k);
    vec3 bent = turned(q, away);
    away = mix(away, bent, k);
    t = normalize(mix(t, turned(q, t), k));
    face = mix(face, turned(q, face), k);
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
  o.p = p; o.t = t; o.face = face;
  return o;
}
// "who" is the number of the point in its loc.
void colourIn(Point o, vec3 world, vec3 eye, mat3 room, float breadth, int who) {
  vec3 T = normalize(room * o.t), N = normalize(room * o.n), V = normalize(eye - world);
  float edge = pow(1. - abs(dot(N, V)), 2.), tint = uTint * (.10 + .55 * edge);
  vec4 body = bodyAt(o.at);
  vAlong = T; vEye = V; vBreadth = breadth;
  // A loc that is made of nothing but its own hairs.
  if (body.x > 0.) {
    vFace = room * o.face;
    vFace = normalize(vFace - T * dot(vFace, T) + 1e-5 * N);
    Lit l = amongHairs(world, T, N, V, room * o.out_, normalize(room * o.axis), body, o.colour * vec3(.40, .44, .485), openness(o.at), who);
    vec2 none;
    // The weak light from the front has no sharp shine of its own.
    if (uFill.x > 0.) l.even += uFill * l.gets.z * shine(T, vFace, V, uFillFrom, uLampSize.z, breadth, N, none);
    vGets = l.gets.xy * (1. - tint);
    vEven = mix(l.even, uGlow * (.25 + .9 * edge), tint);
    return;
  }
  vFace = N; vGets = vec2(0.);
  // Hair deep inside gets less light than hair on top.
  float open = openness(o.at) * mix(.42, 1., smoothstep(.45, 1.15, o.lift));
  open *= .55 + .45 * smoothstep(.0, 1.2, o.at);
  // Darker and less brown than the generator's shades, as in photos of 4C hair.
  vec3 albedo = o.colour * vec3(.40, .44, .485), even = fibre(T, N, V, albedo, open, lit(world, N), litBy(uRimShadow, uRimShadowMatrix, uRimFrom, world, N));
  // Between the skin and the loc hairs lie over each other, so many that a ray would cross D of them: 2 in a fresh head, 7 after
  // five months. Of the light, (1 + exp(-D)) / 2 then gets to those that one sees.
  if (o.kind == 0) even *= .55;
  vEven = mix(even, uGlow * (.25 + .9 * edge), tint);
}
`
// The same in the pixels of a line or a ribbon.
export const hairPixel = /* glsl */`
#define PIXEL
in vec3 vEven, vAlong, vFace, vEye;
in vec2 vGets;
in float vBreadth;
uniform vec3 uKeyFrom, uKey, uRimFrom, uRim, uLampSize;
uniform bool uGrown;
${hairShine}
`

// Each entry tells of one hair: its first vertex, the vertex after its last, where
// its stump ends (with a fraction, less than the first for none), and whether the
// rest is still in the loc. They are sorted.
// For a hair on the surface of the loc it tells of a stretch that was pulled out:
// the first vertex in it, the one after the first vertex behind it, where the hair
// stops before it, and with a minus sign where it goes on. See lab/scalp/gaps.js.
export const fateCheck = /* glsl */`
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

export const outside = 'gl_Position = vec4(2., 2., 2., 1.);'
// A loc that ends at a cut is drawn only up to there. Every pixel knows its joint.
const beyond = (joint: string) => `if (${joint} < uCut.x || ${joint} > uCut.y) discard;`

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
out float vPart, vCover;
#if CHANGED
flat out vec4 vGap;
out float vAt, vJoint;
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
#if CHANGED
  vJoint = o.at;
#endif
  if (uRootsOnly && o.kind != 0) { vCover = 0.; vEven = vAlong = vFace = vEye = vec3(0.); vGets = vec2(0.); vBreadth = 1.; ${outside} return; }
  vec4 world = modelMatrix * vec4(o.p, 1.), view = viewMatrix * world;
  gl_Position = projectionMatrix * view;
  mat3 room = mat3(modelMatrix);
  float breadth = breadthOf(o, world.xyz, cameraPosition, room);
  vCover = min(1., o.width * breadth * uPixels / max(1e-3, isOrthographic ? 1. : -view.z) * uGain);
  colourIn(o, world.xyz, cameraPosition, room, breadth, gl_VertexID);
}`,
  fragmentShader: /* glsl */`
${hairPixel}
in float vPart, vCover;
#if CHANGED
flat in vec4 vGap;
in float vAt, vJoint;
uniform vec2 uCut;
#endif
layout(location = 0) out vec4 colour;
void main() {
#if CHANGED
  ${beyond('vJoint')}
  // Between a stump and the rest of its hair is a gap. What was pulled out of the
  // surface of the loc is gone too. The end of each piece of line knows about it.
  if (vPart > 1.001 || abs(vPart - round(vPart)) > .001 || (vGap.x >= 0. && vAt > vGap.z && vAt < -vGap.w)) discard;
#endif
  vec3 c = vEven;
  if (uGrown) {
    vec3 T = normalize(vAlong), V = normalize(vEye), F = normalize(vFace - T * dot(vFace, T));
    vec2 none;
    c += uKey * vGets.x * shine(T, F, V, uKeyFrom, uLampSize.x, vBreadth, V, none);
    if (uRim.x > 0.) c += uRim * vGets.y * shine(T, F, V, uRimFrom, uLampSize.y, vBreadth, V, none);
  }
  colour = vec4(c, 1.) * vCover;
}`,
})

// Across a ribbon: "vRidge" runs from -1 to 1, "vWide" is its width in pixels.
export const ribbonPixel = /* glsl */`
in vec3 vRight;
in float vRidge, vCover, vWide;
float roundness() { return sqrt(max(0., 1. - vRidge * vRidge)); }
// The narrower the hair on screen, the less of its roundness can be seen.
float seen() { return smoothstep(.8, 2.6, vCover * 2.6); }
// The light of a lamp is a thin line along the hair. From afar only its average is seen.
float lineAt(vec2 bright) {
  float s = max(bright.y, 1.2 / vWide), x = (vRidge - bright.x) / s;
  return mix(1., 2. * exp(-.5 * x * x) / (s * 2.5066), smoothstep(2., 5., vWide));
}
vec3 ofRealHair() {
  vec3 c = vEven * mix(1., .56 + .56 * roundness(), seen()), T = normalize(vAlong), V = normalize(vEye), F = normalize(vFace - T * dot(vFace, T)), right = normalize(vRight);
  vec2 bright;
  float key = shine(T, F, V, uKeyFrom, uLampSize.x, vBreadth, right, bright);
  c += uKey * vGets.x * key * lineAt(bright);
  if (uRim.x > 0.) { float rim = shine(T, F, V, uRimFrom, uLampSize.y, vBreadth, right, bright); c += uRim * vGets.y * rim * lineAt(bright); }
  return c;
}
`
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
uniform int uFirst;
out vec3 vRight;
out float vRidge, vCover, vWide;
#if CHANGED
out float vJoint;
uniform vec2 uCut;
#endif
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
// The same with the direction that the hair has now. Drawn out by a pull, a root hair no longer runs in the one it was
// made in. "rise" = joints that one mm of it goes up, 0 for other hairs.
Point lying(Made m, float part, float rise) {
  Point o = now(m, part);
  if (rise != 0. && (uMoved || uScalpBounds0.z > 0.)) {
    vec3 way, face;
    lieOf(m.rest, way, face);
    vec3 ahead = look(m.p + .05 * way, max(0., m.at + .05 * rise), m.rest, part).p - o.p;
    if (dot(ahead, ahead) > 1e-8) o.t = normalize(ahead);
  }
  return o;
}
void main() {
  vEven = vAlong = vFace = vEye = vRight = vec3(0.); vGets = vec2(0.); vBreadth = 1.; vRidge = vCover = vWide = 0.;
  bool end = corner.y > .5;
  Made a = FROM;
  int first = uFirst + gl_InstanceID;
  vec4 fate = fateOf(first + 1);
  float part = partOf(fate, float(first));
  uint what = a.rest.y >> 24;
  bool root = (what & 63u) == 0u;
  if (what > 127u || (uRootsOnly && !root) || part > 1.5) { ${outside} return; }
  Made b = TO;
  // Where on the piece this corner lies. A stump ends where the hair was cut, also between two points. Behind a gap it goes on in the same way.
  float from = fate.w < 0. && part == 1. && float(first) < -fate.w ? -fate.w - float(first) : 0., till = part == 0. && fate.z < float(first + 1) ? fate.z - float(first) : 1., s = mix(from, till, corner.y);
#if CHANGED
  vJoint = mix(a.at, b.at, s);
  if (max(a.at, b.at) < uCut.x || min(a.at, b.at) > uCut.y) { ${outside} return; }
#endif
  float rise = root ? (b.at - a.at) / max(1e-4, distance(a.p, b.p)) + 1e-9 : 0.;
  Point o;
  if (s <= 0.) o = lying(a, part, rise); else if (s >= 1.) o = lying(b, part, rise); else o = bend(lying(a, part, rise), lying(b, part, rise), s);
  vec4 world = modelMatrix * vec4(o.p, 1.), view = viewMatrix * world;
  vec3 dir = mat3(viewMatrix) * mat3(modelMatrix) * o.t, aim = isOrthographic ? vec3(0., 0., 1.) : normalize(-view.xyz);
  vec3 right = cross(dir, aim);
  float turned = length(right);
  // A hair that points at the viewer has no side. Take the one across its step.
  if (turned < .05) { right = cross(mat3(viewMatrix) * mat3(modelMatrix) * (now(b, part).p - now(a, part).p) + vec3(1e-4, 0., 0.), aim); turned = max(length(right), 1e-5); }
  right /= turned;
  mat3 room = mat3(modelMatrix);
  float breadth = breadthOf(o, world.xyz, cameraPosition, room), width = o.width * breadth;
  float pixels = uPixels / max(1e-3, isOrthographic ? 1. : -view.z), wide = width * pixels;
  // The ribbon is never narrower than a pixel. Then it is as opaque as its share.
  vCover = min(1., wide / max(wide, 1.15) * uGain);
  view.xyz += right * corner.x * .5 * max(width, 1.15 / pixels);
  gl_Position = projectionMatrix * view;
  vRidge = corner.x; vWide = wide; vRight = right * mat3(viewMatrix);
  colourIn(o, world.xyz, cameraPosition, room, breadth, end ? first + 1 : first);
}`,
  fragmentShader: /* glsl */`
${hairPixel}
${ribbonPixel}
#if CHANGED
in float vJoint;
uniform vec2 uCut;
#endif
layout(location = 0) out vec4 colour;
void main() {
  if (vCover <= 0.) discard;
#if CHANGED
  ${beyond('vJoint')}
#endif
  if (!uGrown) {
    float glint = exp(-7. * (vRidge + .22) * (vRidge + .22));
    colour = vec4(vEven * mix(1., (.50 + .50 * roundness()) * (.80 + .55 * glint), seen()), 1.) * vCover;
    return;
  }
  colour = vec4(ofRealHair(), 1.) * vCover;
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
out float vTone, vFill, vOpen, vJoint, vShade, vBehind;
`
const corePlace = /* glsl */`
  float j = clamp(place.w, 0., uJoints - .0001);
  vec3 p = place.xyz, n = normal;
  int i = int(j), last = int(uJoints);
  vec3 axis = normalize(joint(0, min(i + 1, last)) - joint(0, i));
  if (uMoved) {
    vec4 q = turn(j);
    p = along(1, j) + uSwell * turned(q, p - along(0, j)); n = turned(q, n); axis = turned(q, axis);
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
  vShade = lit(vWorld, normalize(vNormal)); vBehind = litBy(uRimShadow, uRimShadowMatrix, uRimFrom, vWorld, normalize(vNormal));
  gl_Position = projectionMatrix * viewMatrix * world;
}`
const coreCommon = /* glsl */`
in vec3 vWorld, vNormal, vAxis;
in vec2 vAt;
in float vTone, vFill, vOpen, vJoint, vShade, vBehind;
uniform sampler2D uFelt;
uniform bool uFelted;
uniform float uFeltFine;
uniform vec4 uFeltAt;
uniform float uTint;
uniform vec3 uGlow;
uniform vec2 uCut;
${fibreLight}
layout(location = 0) out vec4 colour;

// Short curled hairs in every direction, lit one by one as far as they can be
// told apart. Further away they turn into a rough dull surface. How light the hair
// is stands in dye, 160 of 255 for black hair.
vec3 feltLight(vec4 f, float dye, vec3 N, vec3 V, vec3 A, vec3 B) {
  vec2 d = f.gb * 2. - 1.;
  float sure = min(1., length(d)), angle = .5 * atan(d.y, d.x + 1e-5);
  vec3 T = normalize(A * cos(angle) + B * sin(angle));
  // Tufts that stand out catch light on one side and shade the other.
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld), g1 = cross(dy, N), g2 = cross(N, dx);
  float det = dot(dx, g1);
  vec3 g = sign(det) * (dFdx(f.a) * g1 + dFdy(f.a) * g2);
  vec3 M = normalize(abs(det) * N - .34 * g);
  vec3 albedo = vec3(.0085, .0081, .0082);
  float open = vOpen * (.04 + .96 * f.a * f.a), tone = (f.r * 4. * 1.25 + .03) * dye * 255. / 160.;
  vec3 one = fibre(T, M, V, albedo, open, vShade, vBehind), other = fibre(normalize(cross(M, T)), M, V, albedo, open, vShade, vBehind);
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
// A loc that comes so near to the camera that the picture cuts through it is full of hair, as where it was cut: an even
// dark face. Without its back wall one would look into an empty pipe. The shadow still comes from the back wall alone:
// from the front one it would fall on the hairs right under it.
export const coreMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  side: THREE.DoubleSide, shadowSide: THREE.BackSide,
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
  ${beyond('vJoint')}
  // Where one sees through the hairs, there is no closed inside.
  if (uInside && vFill < .1) discard;
  if (!gl_FrontFacing) { colour = vec4(glow(vec3(.0065, .006, .0056), V, V), 1.); return; }
  if (uInside) { colour = vec4(glow(vec3(.0011, .00098, .0009) * vOpen, N, V), 1.); return; }
  vec4 f = vec4(0.);
  if (uFelted) { f = feltHere(); c = feltLight(f, vTone, N, V, A, B); }
  else c = fibre(normalize(A + .5 * B), N, V, vec3(.0125, .0108, .0098) * (vTone * 255. / 160.), vOpen * .55, vShade, vBehind);
  if (uPictured) {
    vec4 s = texture(uPicture, vec2(vAt.x, vAt.y / uPictureEnd));
    float cover = s.b;
    if (cover > .004) {
      float lean = (s.g - .5 * cover) / cover * 3.14159265;
      // A round hair catches a little more light than one that is painted on.
      vec3 tint = vec3(.48, .454, .454) * (s.r / cover / 16.);
      vec3 over = fibre(normalize(A * cos(lean) + B * sin(lean)), N, V, tint, vOpen, vShade, vBehind);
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
  ${beyond('vJoint')}
  vec4 f = feltHere();
  vec3 N = normalize(vNormal), V = normalize(cameraPosition - vWorld);
  // Seen from the side this surface would stand beside the loc as a thin veil.
  // There the hairs themselves make the outline.
  float cover = .95 * smoothstep(.26, .52, f.a) * smoothstep(.12, .42, dot(N, V));
  if (cover < .01) discard;
  vec3 A = normalize(vAxis - N * dot(vAxis, N)), B = cross(N, A);
  colour = vec4(glow(feltLight(f, vTone, N, V, A, B), N, V), 1.) * cover;
}`,
})

// Where a loc was cut through: the ends of its hairs, and between them the hairs that
// lie a little deeper. Its shape comes from lab/scalp/cut-face.js, `at` are mm on it.
export const faceMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: {...shared(), uInside: {value: false}},
  vertexShader: `out vec3 vInk;\n${coreMain('vInk = tone.rgb;')}`,
  fragmentShader: /* glsl */`
in vec3 vInk;
uniform bool uInside;
${coreCommon}
${faceLight}
void main() {
  vec3 N = normalize(vNormal), V = normalize(cameraPosition - vWorld), c;
  if (vInk.r > 0.) c = vInk * ${brightest.toFixed(3)} * mattLight(N, vOpen, vShade, vBehind);
  // Between the cut ends of real hairs one looks at the sides of the same hairs, a little further in. Until the picture
  // of curled hairs is painted they are one tone: about half of what the outside of a loc sends back, 2 to 3 % of the light.
  else if (!uFelted) c = uInside ? vec3(.0135, .0125, .0115) * mattLight(N, vOpen, vShade, vBehind) : vec3(.0011, .00098, .0009) * vOpen;
  else {
    // The same curled hairs as on the surface, a little further in, where less light gets.
    vec3 A = normalize(dFdx(vWorld) * dFdy(vAt.y) - dFdy(vWorld) * dFdx(vAt.y) + 1e-9), B = cross(N, A);
    vec2 p = (vAt - .15 * vec2(dot(V, A), dot(V, B)) / max(.35, dot(V, N))) / 13.;
    c = .4 * feltLight(textureGrad(uFelt, p, dFdx(p) * uFeltFine, dFdy(p) * uFeltFine), 160. / 255., N, V, A, B);
  }
  colour = vec4(glow(c, N, V), 1.);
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
in vec4 loc;     // Row, last joint, radius, last joint that is there.
uniform highp sampler2D uGuides;
uniform int uSpan;
out vec3 vNormal, vWorld;
flat out float vRow;
vec3 now(int row, int i, int last) { return texelFetch(uGuides, ivec2(uSpan + clamp(i, 0, last), row), 0).xyz; }
// A direction that this guide never runs along.
float aside(int row, int i) { return texelFetch(uGuides, ivec2(uSpan + i, row), 0).w; }
void main() {
  int row = int(loc.x), last = int(loc.y);
  float at = ring.x * loc.w;
  int i = min(int(at), last - 1);
  vec3 a = now(row, i, last), b = now(row, i + 1, last), p = mix(a, b, at - float(i));
  vec3 t = normalize(now(row, i + 2, last) - now(row, i - 1, last)), u = normalize(cross(t, vec3(aside(row, 0), aside(row, 1), aside(row, 2)))), v = cross(t, u);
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
