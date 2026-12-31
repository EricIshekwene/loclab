// Shared shader code for hair and for the wound surface of a loc.

// Reads the table of guides and carries a point of the generated hair along
// with its guide. Each guide has one row with three parts: where its joints
// were when the hair was generated, where they are now, and how far each joint
// has turned since. The fourth number of the first part is how open the place
// is to the light around it.
export const guideTable = /* glsl */`
uniform highp sampler2D uGuides;
uniform int uSpan;    // Columns per part.
uniform int uRow;
uniform float uJoints; // The last joint of this row.
uniform bool uMoved;

vec3 turned(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
vec3 joint(int part, int i) { return texelFetch(uGuides, ivec2(part * uSpan + i, uRow), 0).xyz; }
vec3 along(int part, float at) {
  int i = int(floor(at)), last = int(uJoints);
  float t = at - float(i), u = t * t;
  vec3 a = joint(part, i), b = joint(part, min(i + 1, last));
  if (t == 0.) return a;
  vec3 before = i > 0 ? joint(part, i - 1) : a, after = i + 2 <= last ? joint(part, i + 2) : b;
  vec3 f = i > 0 ? .5 * (b - before) : b - a, g = i + 2 <= last ? .5 * (after - a) : b - a;
  return mix(a, b, u * (3. - 2. * t)) + t * (1. - t) * ((1. - t) * f - t * g);
}
float openness(float at) {
  int i = int(floor(at)), last = int(uJoints);
  return mix(texelFetch(uGuides, ivec2(i, uRow), 0).w, texelFetch(uGuides, ivec2(min(i + 1, last), uRow), 0).w, fract(at));
}
vec4 turn(float at) {
  int i = int(floor(at)), last = int(uJoints);
  return normalize(mix(texelFetch(uGuides, ivec2(2 * uSpan + i, uRow), 0), texelFetch(uGuides, ivec2(2 * uSpan + min(i + 1, last), uRow), 0), fract(at)));
}
`

export const fibreLight = /* glsl */`
uniform vec3 uKeyFrom, uKey, uRimFrom, uRim, uFillFrom, uFill, uSky, uGround;
uniform sampler2D uShadow;
uniform mat4 uShadowMatrix;
uniform float uShadowTexel, uShadowOn;

float depthOf(vec2 uv) { return dot(texture2D(uShadow, uv), vec4(255. / 256., 255. / 65536., 255. / 16777216., 1. / 16777216.)); }
// How much of the key light reaches a point.
float lit(vec3 world, vec3 normal) {
  if (uShadowOn == 0.) return 1.;
  vec4 s = uShadowMatrix * vec4(world + normal * 1.1 + uKeyFrom * .5, 1.);
  vec3 p = s.xyz / s.w;
  if (p.x <= 0. || p.x >= 1. || p.y <= 0. || p.y >= 1. || p.z >= 1.) return 1.;
  float r = 1.6 * uShadowTexel, z = p.z;
  return .25 * (step(z, depthOf(p.xy + vec2(-r, -.4 * r))) + step(z, depthOf(p.xy + vec2(.4 * r, -r)))
              + step(z, depthOf(p.xy + vec2(r, .4 * r))) + step(z, depthOf(p.xy + vec2(-.4 * r, r))));
}
// Light that a thin fibre with direction T sends to the eye. N is the side of
// the loc that it lies on. Hair shines in a band across its direction: once
// from its surface and once, with the colour of the hair, from inside.
vec3 lobe(vec3 T, vec3 N, vec3 V, vec3 L, vec3 light, vec3 albedo, float wrap) {
  float tl = dot(T, L), across = sqrt(max(0., 1. - tl * tl));
  float facing = clamp((dot(N, L) + wrap) / (1. + wrap), 0., 1.);
  vec3 H = normalize(L + V);
  vec3 T1 = normalize(T - .06 * N), T2 = normalize(T + .10 * N);
  float h1 = dot(T1, H), h2 = dot(T2, H);
  float surface = pow(max(0., 1. - h1 * h1), 42.), inside = pow(max(0., 1. - h2 * h2), 11.);
  return light * facing * (albedo * across + vec3(.070, .0685, .0675) * surface + (.012 + .45 * albedo) * .55 * inside);
}
vec3 fibre(vec3 T, vec3 N, vec3 V, vec3 albedo, float open, float shade) {
  vec3 around = mix(uGround, uSky, .5 + .5 * N.z);
  vec3 c = lobe(T, N, V, uKeyFrom, uKey, albedo, .25) * shade;
  c += lobe(T, N, V, uRimFrom, uRim, albedo, .15) * open;
  c += lobe(T, N, V, uFillFrom, uFill, albedo, .5) * (.35 + .65 * open);
  // Hairs next to it take most of the light from the room away.
  c += around * open * (.42 * albedo + .0012);
  return c;
}
`
