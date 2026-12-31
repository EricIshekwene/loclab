// Shared shader code for hair and for the wound surface of a loc.

// Reads the table of guides and carries a point of the generated hair along
// with its guide. Each guide has one row with four parts: where its joints
// were when the hair was generated, where they are now, how far each joint has
// turned since, and for locs of real hairs how wide they are there and how fast
// light dies between the hairs. The fourth number of the first part is how open
// the place is to the light around it.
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
// Half width of a loc of real hairs [mm], and how fast light dies in it [1/mm].
vec2 bodyAt(float at) {
  int i = int(floor(at)), last = int(uJoints);
  return mix(texelFetch(uGuides, ivec2(3 * uSpan + i, uRow), 0).xy, texelFetch(uGuides, ivec2(3 * uSpan + min(i + 1, last), uRow), 0).xy, fract(at));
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
uniform vec2 uShadowSize;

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
// The share of the key light that gets through the hair in front of a point. The
// shadow picture holds the outer shape of every loc, so its distance from the
// point is the way of the light through the hair. "dark" = how fast it dies [1/mm].
float through(vec3 world, float dark) {
  if (uShadowOn == 0.) return 1.;
  vec4 s = uShadowMatrix * vec4(world, 1.);
  vec3 p = s.xyz / s.w;
  if (p.x <= 0. || p.x >= 1. || p.y <= 0. || p.y >= 1. || p.z >= 1.) return 1.;
  float r = 1.6 * uShadowTexel, k = -dark * uShadowSize.y;
  return .25 * (exp(k * max(0., p.z - depthOf(p.xy + vec2(-r, -.4 * r)))) + exp(k * max(0., p.z - depthOf(p.xy + vec2(.4 * r, -r))))
              + exp(k * max(0., p.z - depthOf(p.xy + vec2(r, .4 * r)))) + exp(k * max(0., p.z - depthOf(p.xy + vec2(-.4 * r, r)))));
}
// The way of light through a round loc [mm]: from a point to where the light
// comes from. O leads from the middle line to the point, A runs along the loc.
float wayOut(vec3 O, vec3 A, vec3 L, float wide) {
  vec3 l = L - A * dot(L, A);
  float s = length(l);
  l /= max(s, 1e-4);
  float b = dot(O, l), h = wide * wide - (dot(O, O) - b * b);
  if (h <= 0.) return 0.;
  h = sqrt(h);
  return max(0., max(0., h - b) - max(0., -h - b)) / max(s, .25);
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
// Light that one of many hairs sends to the eye. No surface turns towards the
// light or away from it, the light only gets weaker on its way through the hair.
// Black hair lets hardly any light through, so what one sees is its surface: a
// mirror for each side that a round hair has, a little blurred by its scales.
// This is the first lobe of Marschner and others, "Light scattering from human
// hair fibers" (2003): index 1.55, blurred by 5 degrees (5 to 10 were measured).
// "seen" is the angle between the eye and the plane across the hair.
vec3 glint(vec3 T, vec3 V, float seen, vec3 L, vec3 light, vec3 albedo) {
  float tl = clamp(dot(T, L), -1., 1.), tv = sin(seen), across = sqrt(1. - tl * tl), from = asin(tl), lean = .5 * (from + seen), apart = cos(.5 * (from - seen));
  float around = clamp((dot(L, V) - tl * tv) / max(1e-3, across * cos(seen)), -1., 1.), half_ = sqrt(.5 + .5 * around);
  // Share of light that a surface sends back, for light in all directions of swing (Fresnel).
  float c = apart * half_, g = sqrt(1.55 * 1.55 - 1. + c * c), r = (g - c) / (g + c), q = (c * (g + c) - 1.) / (c * (g - c) + 1.), back = .5 * r * r * (1. + q * q);
  const float blur = .0873;
  float mirror = exp(-.5 * lean * lean / (blur * blur)) / (blur * 2.5066) * .25 * half_ * back / (apart * apart);
  return light * across * (.45 * albedo + 3.14159 * mirror);
}
// O leads from the middle line of the loc to the hair, A runs along the loc,
// body = half width of the loc and how fast light dies in it.
vec3 amongHairs(vec3 world, vec3 T, vec3 N, vec3 V, vec3 O, vec3 A, vec2 body, vec3 albedo, float open) {
  float dark = body.y, begun = clamp(dark, 0., 1.), seen = asin(clamp(dot(T, V), -.9999, .9999));
  // Over the scalp, before the loc begins, the skin below decides what a hair gets.
  vec3 facing = mix(clamp((vec3(dot(N, uKeyFrom), dot(N, uRimFrom), dot(N, uFillFrom)) + .25) / 1.25, 0., 1.), vec3(1.), begun);
  vec3 c = glint(T, V, seen, uKeyFrom, uKey, albedo) * facing.x * through(world, max(dark, .6));
  c += glint(T, V, seen, uRimFrom, uRim, albedo) * facing.y * open * exp(-dark * wayOut(O, A, uRimFrom, body.x));
  c += glint(T, V, seen, uFillFrom, uFill, albedo) * facing.z * (.35 + .65 * open) * exp(-dark * wayOut(O, A, uFillFrom, body.x));
  // Light from all sides falls about twice as fast as a single ray.
  vec3 around = mix(uGround, uSky, .5 + .5 * N.z);
  c += around * open * exp(-1.9 * dark * max(0., body.x - length(O))) * (.3 * albedo + .006);
  return c;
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
