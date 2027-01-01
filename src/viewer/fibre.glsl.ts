// Shared shader code for hair and for the wound surface of a loc.

// Reads the table of guides and carries a point of the generated hair along
// with its guide. Each guide has one row with four parts: where its joints
// were when the hair was generated, where they are now, how far each joint has
// turned since, and for locs of real hairs how wide they are there, how fast
// light dies between the hairs, how far the end of the loc is and whether a hair
// has others on all sides. The fourth number of the first part is how open
// the place is to the light around it.
export const guideTable = /* glsl */`
uniform highp sampler2D uGuides;
uniform int uSpan;    // Columns per part.
uniform int uRow;
uniform float uJoints; // The last joint of this row.
uniform bool uMoved;
uniform float uSwell;  // How many times as thick as its hairs were made the loc is shown.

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
// Half width of a loc of real hairs [mm], how fast light dies in it [1/mm], the way
// along it to its end, or to the end of the mat that it is still part of [mm], and
// whether a hair has others on all sides there (1) or lies on the skin (0).
vec4 bodyAt(float at) {
  int i = int(floor(at)), last = int(uJoints);
  return mix(texelFetch(uGuides, ivec2(3 * uSpan + i, uRow), 0), texelFetch(uGuides, ivec2(3 * uSpan + min(i + 1, last), uRow), 0), fract(at));
}
vec4 turn(float at) {
  int i = int(floor(at)), last = int(uJoints);
  return normalize(mix(texelFetch(uGuides, ivec2(2 * uSpan + i, uRow), 0), texelFetch(uGuides, ivec2(2 * uSpan + min(i + 1, last), uRow), 0), fract(at)));
}
`

export const fibreLight = /* glsl */`
uniform vec3 uKeyFrom, uKey, uRimFrom, uRim, uFillFrom, uFill, uSky, uGround;
uniform sampler2D uShadow, uRimShadow;
uniform mat4 uShadowMatrix, uRimShadowMatrix;
uniform float uShadowTexel, uShadowOn, uSpin;
uniform vec2 uShadowSize;
uniform vec3 uLampSize; // Half of the angle that each light fills, seen from the head.

// Black hair lets hardly any light in, but its surface is a mirror for the whole
// room. In an even white room a single hair sends 8 % of that light to the eye
// (Fresnel, index 1.55). On the outside of a loc most of what it would mirror is
// other black hair. 2 % are left there, and 3 % at the edge, where light grazes.
float sheen(vec3 N, vec3 V) { float edge = 1. - abs(dot(N, V)); return .02 + .01 * edge * edge; }
float depthOf(sampler2D map, vec2 uv) { return dot(texture(map, uv), vec4(255. / 256., 255. / 65536., 255. / 16777216., 1. / 16777216.)); }
// How much of a light reaches a point.
float litBy(sampler2D map, mat4 place, vec3 from, vec3 world, vec3 normal) {
  if (uShadowOn == 0.) return 1.;
  vec4 s = place * vec4(world + normal * 1.1 + from * .5, 1.);
  vec3 p = s.xyz / s.w;
  if (p.x <= 0. || p.x >= 1. || p.y <= 0. || p.y >= 1. || p.z >= 1.) return 1.;
  float r = 1.6 * uShadowTexel, z = p.z;
  return .25 * (step(z, depthOf(map, p.xy + vec2(-r, -.4 * r))) + step(z, depthOf(map, p.xy + vec2(.4 * r, -r)))
              + step(z, depthOf(map, p.xy + vec2(r, .4 * r))) + step(z, depthOf(map, p.xy + vec2(-.4 * r, r))));
}
float lit(vec3 world, vec3 normal) { return litBy(uShadow, uShadowMatrix, uKeyFrom, world, normal); }
// The way of light through the hair in front of a point [mm], at four places
// around it. The shadow picture holds the outer shape of every loc, so its
// distance from the point is that way. The larger the light, the wider apart
// its rays come in.
vec4 wayIn(sampler2D map, mat4 place, vec3 world, float size) {
  if (uShadowOn == 0.) return vec4(0.);
  vec4 s = place * vec4(world, 1.);
  vec3 p = s.xyz / s.w;
  if (p.x <= 0. || p.x >= 1. || p.y <= 0. || p.y >= 1. || p.z >= 1.) return vec4(0.);
  float first = max(0., p.z - depthOf(map, p.xy)), r = max(1.6 * uShadowTexel, min(8., first * uShadowSize.y * size) / uShadowSize.x), a = 6.2831853 * uSpin;
  vec2 u = r * vec2(cos(a), sin(a)), v = vec2(-.5 * u.x - .866 * u.y, .866 * u.x - .5 * u.y);
  return uShadowSize.y * vec4(first, max(vec3(0.), p.z - vec3(depthOf(map, p.xy + u), depthOf(map, p.xy + v), depthOf(map, p.xy - u - v))));
}
// The way of light through a round loc [mm]: from a point to where the light
// comes from. O leads from the middle line to the point, A runs along the loc.
// body = half width and the way along the loc to its end, where light gets in too.
float wayOut(vec3 O, vec3 A, vec3 L, vec4 body) {
  float up = dot(L, A), wide = body.x;
  vec3 l = L - A * up;
  float s = length(l);
  l /= max(s, 1e-4);
  float b = dot(O, l), h = wide * wide - (dot(O, O) - b * b);
  if (h <= 0.) return 0.;
  h = sqrt(h);
  float way = max(0., max(0., h - b) - max(0., -h - b)) / max(s, .25);
  return up > 0. ? min(way, body.z / up) : way;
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
// Light that one of many hairs sends to the eye, without its shine. No surface
// turns towards the light or away from it, the light only gets weaker on its way
// through the hair. The shine changes within a third of a millimetre along a
// coil, so it is worked out for every pixel, see hairShine. "gets" tells how much
// of the three lamps arrives here.
struct Lit { vec3 even; vec3 gets; };

// A small lamp throws the sharp shadow of one hair on the next, so a stretch of
// hair is in the light or in the dark. "share" = how much light gets that deep
// on average: by chance that share of all stretches is lit. Large lamps blur the
// shadows until only the average is left. Half a millimetre behind a hair, its
// shadow is as wide as the gap to the next one, .16 mm, for a lamp of 9 degrees.
float dappled(float share, float chance, float size) { return mix(share, step(chance, share), exp(-6.25 * size)); }
float hash(int n, int k) { uint h = uint(n) * 747796405u + uint(k) * 2891336453u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; return float((h >> 22u) ^ h) / 4294967296.; }
// O leads from the middle line of the loc to the hair, A runs along the loc,
// body = see bodyAt, "who" = number of the point, for the chance.
Lit amongHairs(vec3 world, vec3 T, vec3 N, vec3 V, vec3 O, vec3 A, vec4 body, vec3 albedo, float open, int who) {
  // On the skin the loc beside it still throws its whole shadow.
  float dark = body.y, begun = body.w, denser = begun < 1. ? max(dark, .6) : dark;
  Lit l;
  // Over the scalp, before the loc begins, the skin below decides what a hair gets.
  l.gets = mix(clamp((vec3(dot(N, uKeyFrom), dot(N, uRimFrom), dot(N, uFillFrom)) + .25) / 1.25, 0., 1.), vec3(1.), begun);
  float own = wayOut(O, A, uKeyFrom, body);
  vec4 way = uShadowOn == 0. ? vec4(own) : wayIn(uShadow, uShadowMatrix, world, uLampSize.x);
  l.gets.x *= dappled(dot(exp(-denser * way), vec4(.25)), hash(who, 1), uLampSize.x);
  if (uRim.x > 0.) {
    // The loc itself is known exactly. The shadow picture tells what else stands in front, such as the head.
    own = wayOut(O, A, uRimFrom, body);
    float past = dot(exp(-denser * max(vec4(0.), wayIn(uRimShadow, uRimShadowMatrix, world, uLampSize.y) - own - 1.)), vec4(.25));
    l.gets.y *= open * dappled(past * exp(-dark * own), hash(who, 2), uLampSize.y);
  }
  l.gets.z *= (.35 + .65 * open) * exp(-dark * wayOut(O, A, uFillFrom, body));
  vec3 along = vec3(dot(T, uKeyFrom), dot(T, uRimFrom), dot(T, uFillFrom)), across = sqrt(max(vec3(0.), 1. - along * along)) * l.gets;
  l.even = .45 * albedo * (uKey * across.x + uRim * across.y + uFill * across.z);
  // Light from all sides falls about twice as fast as a single ray.
  l.even += mix(uGround, uSky, .5 + .5 * N.z) * open * exp(-1.9 * dark * max(0., min(body.x - length(O), body.z))) * (.3 * albedo + sheen(N, V));
  return l;
}
// "shade" and "behind" = how much of the two lights with a shadow gets here.
vec3 fibre(vec3 T, vec3 N, vec3 V, vec3 albedo, float open, float shade, float behind) {
  vec3 around = mix(uGround, uSky, .5 + .5 * N.z);
  vec3 c = lobe(T, N, V, uKeyFrom, uKey, albedo, .25) * shade;
  if (uRim.x > 0.) c += lobe(T, N, V, uRimFrom, uRim, albedo, .15) * open * behind;
  c += lobe(T, N, V, uFillFrom, uFill, albedo, .5) * (.35 + .65 * open);
  // Brightness as on four photos of 4C locs: their median is 31 to 57 of 255, and without this it was 16.
  c *= 2.5;
  // Hairs next to it take most of the light from the room away.
  c += around * open * (.42 * albedo + sheen(N, V));
  return c;
}
`

// The shine of a hair. Black hair lets hardly any light through, so what one sees
// is its surface: a mirror for each side that the hair has, a little blurred by
// its scales and by the size of the lamp. This is the first lobe of Marschner and
// others, "Light scattering from human hair fibers" (2003): index 1.55, blurred
// by 5 degrees (5 to 10 were measured).
// Coiled hair is an oval in cross section, uOval = its short side divided by its
// long one. A flat side is a wide mirror and an edge a narrow one: the light that
// a side sends back goes with the radius of its curve. F looks out of the flat
// side. So a hair flashes where its flat side faces between the light and the eye.
// "breadth" = how wide the oval looks from here, in widths of a round hair.
// Close by, "bright.x" is where across the hair the light is seen, from -1 to 1
// along "right", and "bright.y" how wide that line is.
export const hairShine = /* glsl */`
uniform float uOval;
float shine(vec3 T, vec3 F, vec3 V, vec3 L, float size, float breadth, vec3 right, out vec2 bright) {
  float tl = clamp(dot(T, L), -1., 1.), tv = clamp(dot(T, V), -1., 1.), al = sqrt(max(1e-6, 1. - tl * tl)), av = sqrt(max(1e-6, 1. - tv * tv));
  float from = asin(tl), seen = asin(tv), lean = .5 * (from + seen), apart = cos(.5 * (from - seen));
  vec3 l = (L - T * tl) / al, v = (V - T * tv) / av, side = l + v;
  float wide = length(side), half_ = .5 * wide;
  side /= max(1e-4, wide);
  // Share of light that a surface sends back, for light in all directions of swing (Fresnel).
  float c = apart * half_, g = sqrt(1.55 * 1.55 - 1. + c * c), r = (g - c) / (g + c), q = (c * (g + c) - 1.) / (c * (g - c) + 1.), back = .5 * r * r * (1. + q * q);
  // Within one pixel the hair turns, too.
#ifdef PIXEL
  float turns = .29 * fwidth(lean);
#else
  float turns = 0.;
#endif
  float rough = .0076 + .0625 * size * size, blur = sqrt(rough + turns * turns);
  float mirror = exp(-.5 * lean * lean / (blur * blur)) / (blur * 2.5066) * .25 * half_ * back / (apart * apart);
  float f = dot(side, F), curve = 1. / (uOval * f * f + (1. - f * f) / uOval);
  curve *= sqrt(curve);
  // The point of the oval that has this side as its surface.
  vec3 flat_ = cross(T, F);
  float e = dot(side, flat_), s = 1. / sqrt(e * e / uOval + f * f * uOval);
  bright = vec2(s * (e / uOval * dot(flat_, right) + f * uOval * dot(F, right)) / breadth, sqrt(rough) * curve * max(.05, dot(side, v)) / breadth);
  return 3.14159 * al * mirror * curve / breadth;
}
`
