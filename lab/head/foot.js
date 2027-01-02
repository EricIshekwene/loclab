// The foot of the bust. The head came with a neck that is cut off slantwise: the cut lies 55 mm higher at the back
// than at the front. So it stood on one edge, and from behind one looked at the dark cut above a shadow. Here the
// neck is cut once more a little above that, along a clean plane, and goes on down to the floor from there.
// The locs feel it as well: after a change here, `node lab/skin.mjs` puts it into the distances of lab/skin.cjs.
const {PI, abs, ceil, cos, exp, hypot, max, min, round, sin} = Math

// The bust stands on this height [mm]. It never moves with the length of the hair.
export const floorAt = -146.6
// The neck is left as it came down to this far above the old cut [mm]. Closer to it, it bends towards the edge.
const spared = 11

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return a.map(x => x / l) }
const mix = (a, b, f) => a.map((x, k) => x + (b[k] - x) * f), ease = x => { x = min(1, max(0, x)); return x * x * (3 - 2 * x) }

// The head with its foot as one mesh: without the triangles below the new cut, and with the added ones.
export function joined(head, foot) {
  const both = (a, b) => { const out = new a.constructor(a.length + b.length); out.set(a); out.set(b, a.length); return out }, gone = new Set(foot.gone)
  return {place: both(head.place, foot.place), normal: both(head.normal, foot.normal), at: both(head.at, foot.at), index: both(head.index.filter((_, i) => !gone.has(i / 3 | 0)), foot.index)}
}

// The place on a triangle that is nearest to p, as the shares of its three corners.
export function nearest(p, a, b, c) {
  const ab = minus(b, a), ac = minus(c, a), ap = minus(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0]
  const bp = minus(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0]
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0] }
  const cp = minus(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1]
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w] }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - w, w] }
  const all = va + vb + vc
  return [va / all, vb / all, vc / all]
}

// Takes the mesh of the head (Z is up, mm) and the height of the floor. Returns the points and triangles that have
// to be added to it, where the numbers of the points count on from those of the head, and the triangles that go.
export function footOf({place, normal, at, index}, floor) {
  const points = place.length / 3, triangles = index.length / 3, P = i => [place[3 * i], place[3 * i + 1], place[3 * i + 2]], N = i => [normal[3 * i], normal[3 * i + 1], normal[3 * i + 2]]
  const corners = t => [index[3 * t], index[3 * t + 1], index[3 * t + 2]], middle = t => corners(t).map(P).reduce((sum, p) => sum.map((x, k) => x + p[k] / 3), [0, 0, 0])
  const face = Array.from({length: triangles}, (_, t) => { const [a, b, c] = corners(t).map(P); return cross(minus(b, a), minus(c, a)) })

  // The old cut: its direction is that of the large even part of everything low that looks down.
  let way = [0, 0, -1]
  for (const even of [.7, .9, .97, .97]) {
    const sum = [0, 0, 0]
    for (let t = 0; t < triangles; t++) if (middle(t)[2] < floor + 80 && dot(unit(face[t]), way) > even) face[t].forEach((x, k) => { sum[k] += x })
    way = unit(sum)
  }
  const deep = Float64Array.from({length: points}, (_, i) => dot(P(i), way)), top = deep.reduce((a, b) => max(a, b)), below = i => deep[i] > top - spared

  // The new one. Every triangle that it goes through keeps its upper part.
  const place2 = [], normal2 = [], at2 = [], index2 = [], gone = [], add = (p, n, uv) => { place2.push(...p); normal2.push(...n); at2.push(...uv); return points + place2.length / 3 - 1 }
  const cuts = new Map(), next = new Map(), key = id => [0, 1, 2].map(k => place2[3 * (id - points) + k].toFixed(3)).join()
  const cut = (a, b) => {
    const name = min(a, b) * points + max(a, b)
    if (a > b) [a, b] = [b, a]
    if (!cuts.has(name)) { const f = (top - spared - deep[a]) / (deep[b] - deep[a]); cuts.set(name, add(mix(P(a), P(b), f), unit(mix(N(a), N(b), f)), [0, 1].map(k => at[2 * a + k] + f * (at[2 * b + k] - at[2 * a + k])))) }
    return cuts.get(name)
  }
  for (let t = 0; t < triangles; t++) {
    const own = corners(t), low = own.map(below)
    if (!low.includes(true)) continue
    gone.push(t)
    if (!low.includes(false)) continue
    const rest = []
    let from, to
    for (let k = 0; k < 3; k++) {
      const a = own[k], b = own[(k + 1) % 3]
      if (!low[k]) rest.push(a)
      if (low[k] !== low[(k + 1) % 3]) { const x = cut(a, b); rest.push(x); if (low[k]) to = x; else from = x }
    }
    for (let k = 2; k < rest.length; k++) index2.push(rest[0], rest[k - 1], rest[k])
    if (key(from) !== key(to)) next.set(key(from), [key(to), from])
  }
  // The edge that it leaves, once around. Seen from above it runs against the clock.
  let edge = []
  const walked = new Set()
  for (const start of next.keys()) {
    const way = []
    for (let k = start; next.has(k) && !walked.has(k); k = next.get(k)[0]) { walked.add(k); way.push(next.get(k)[1]) }
    if (way.length > edge.length) edge = way
  }
  const E = edge.map(id => [0, 1, 2].map(k => place2[3 * (id - points) + k])), M = edge.map(id => [0, 1, 2].map(k => normal2[3 * (id - points) + k])), m = E.length, far = [0]
  for (let j = 0; j < m; j++) far.push(far[j] + hypot(...minus(E[(j + 1) % m], E[j])))

  // Lines go down from it every 4 mm.
  const n = round(far[m] / 4), around = (list, i) => list[(i % n + n) % n], smooth = (list, times) => { for (; times > 0; times--) list = list.map((x, i) => mix(x, mix(around(list, i - 1), around(list, i + 1), .5), .5)); return list }
  // Only the slow part of a closed line, up to about so many waves around. Unlike a line that is smoothed point by point it does not shrink.
  const slow = (list, waves) => {
    const out = list.map(() => [0, 0, 0])
    for (let w = 0; w < 3 * waves; w++) {
      const share = (w ? 2 : 1) / n * exp(-((w / waves) ** 4)), sum = [[0, 0, 0], [0, 0, 0]]
      list.forEach((p, i) => p.forEach((x, k) => { sum[0][k] += x * cos(2 * PI * w * i / n); sum[1][k] += x * sin(2 * PI * w * i / n) }))
      out.forEach((p, i) => { for (let k = 0; k < 3; k++) p[k] += share * (sum[0][k] * cos(2 * PI * w * i / n) + sum[1][k] * sin(2 * PI * w * i / n)) })
    }
    return out
  }
  const exact = [], faces = []
  for (let i = 0, j = 0; i < n; i++) {
    const s = i * far[m] / n
    while (far[j + 1] <= s) j++
    const f = (s - far[j]) / (far[j + 1] - far[j])
    exact.push(mix(E[j], E[(j + 1) % m], f)); faces.push(unit(mix(M[j], M[(j + 1) % m], f)))
  }
  // Each leaves as the neck arrives and stands upright on the floor. The more the neck widens, the further out it ends. Small bumps of the neck are lost on the way, the smaller the sooner.
  const calm = slow(exact, 14), bent = smooth(faces, 12).map(unit), high = calm.map(p => p[2] - floor)
  const downs = smooth(calm.map((_, i) => unit(cross(unit(minus(around(calm, i + 1), around(calm, i - 1))), bent[i]))), 12).map(d => unit(d[2] < 0 ? d : d.map(x => -x)))
  const ends = slow(calm.map((p, i) => [p[0] + .42 * high[i] * downs[i][0], p[1] + .42 * high[i] * downs[i][1], 0]), 5)
  const shares = [0, .04, .09, .15, .22, .3, .39, .49, .6, .71, .82, .91, 1], rows = shares.length + 1, grid = shares.map(() => [])
  let bumps = exact.map((p, i) => minus(p, calm[i]))
  for (const [r, t] of shares.entries()) {
    bumps = smooth(bumps, r ? ceil(160 * (t * t - shares[r - 1] ** 2)) : 0)
    for (let i = 0; i < n; i++) {
      const tall = high[i] - 1.6, strong = 1.2 * tall, leave = t * (1 - t) ** 2 * strong, arrive = t * t * (t - 1) * strong, share = ease(t)
      grid[r].push([0, 1, 2].map(k => calm[i][k] + (1 - share) * bumps[i][k] + leave * downs[i][k] + (k < 2 ? share * (ends[i][k] - calm[i][k]) : -arrive - share * tall)))
    }
  }
  const last = grid[rows - 2]
  grid.push(last.map((p, i) => { const along = minus(around(last, i + 1), around(last, i - 1)), l = hypot(along[0], along[1]); return [p[0] - 1.6 * along[1] / l, p[1] + 1.6 * along[0] / l, floor] }))
  const long = [exact.map(() => 0)]
  for (let r = 1; r < rows; r++) long.push(grid[r].map((p, i) => long[r - 1][i] + hypot(...minus(p, grid[r - 1][i]))))
  const facing = (r, i) => {
    const out = unit(cross(minus(around(grid[r], i + 1), around(grid[r], i - 1)), minus(grid[max(0, r - 1)][i], grid[min(rows - 1, r + 1)][i])))
    return unit(mix(faces[i], out, ease(long[r][i] / 9)))
  }

  // Its skin is that of the neck above, as in a mirror that lies along the edge, back and forth over 24 mm.
  const fold = d => 24 - abs(d % 48 - 24), lowest = min(...E.map(p => p[2])) - 5, highest = max(...E.map(p => p[2])) + 45, whole = new Set(gone), near = [], linked = new Map()
  for (let t = 0; t < triangles; t++) { const q = middle(t); if ((!whole.has(t) || corners(t).some(i => !below(i))) && q[2] > lowest && q[2] < highest) near.push([t, q]) }
  for (const [t] of near) for (const i of corners(t)) linked.has(i) ? linked.get(i).push(t) : linked.set(i, [t])
  const closest = (p, list) => {
    let best = [Infinity]
    for (const t of list) { const [a, b, c] = corners(t).map(P), w = nearest(p, a, b, c), d = hypot(...minus(p, [0, 1, 2].map(k => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]))); if (d < best[0]) best = [d, w, t] }
    return best
  }
  const spot = (p, list) => { const [, w, t] = closest(p, list), c = corners(t); return [0, 1].map(k => at[2 * c[0] + k] * w[0] + at[2 * c[1] + k] * w[1] + at[2 * c[2] + k] * w[2]) }
  // All corners of a triangle have to lie in one piece of the texture.
  const patchAt = centre => {
    const about = near.filter(([, q]) => hypot(...minus(q, centre)) < 16), patch = new Set([closest(centre, (about.length ? about : near).map(([t]) => t))[2]])
    for (const t of patch) for (const k of corners(t)) for (const o of linked.get(k)) if (!patch.has(o) && hypot(...minus(middle(o), centre)) < 11) patch.add(o)
    return patch
  }
  const mirrored = grid.map((row, r) => row.map((_, i) => exact[i].map((x, k) => x - fold(long[r][i]) * downs[i][k]))), known = new Map()
  const corner = (name, p, n, uv) => {
    const twins = known.get(name) ?? known.set(name, []).get(name), twin = twins.find(({at}) => hypot(at[0] - uv[0], at[1] - uv[1]) < .004)
    if (twin) return twin.id
    const id = add(p, n, uv)
    twins.push({at: uv, id})
    return id
  }
  const onGrid = (r, i) => ({name: r * n + i, p: grid[r][i], n: () => facing(r, i), skin: mirrored[r][i]}), onEdge = j => ({name: -1 - j, p: E[j], n: () => M[j], skin: E[j]})
  const surface = (...list) => {
    const patch = patchAt([0, 1, 2].map(k => list.reduce((sum, {skin}) => sum + skin[k], 0) / list.length)), ids = list.map(({name, p, n, skin}) => corner(name, p, n(), spot(skin, patch)))
    for (let k = 2; k < ids.length; k++) index2.push(ids[0], ids[k - 1], ids[k])
  }
  // First from the points of the edge to the even ones of the first row, then row by row.
  for (let i = 0, j = 0; i < n || j < m;) {
    if (i < n && (j === m || (i + .5) * far[m] / n < (far[j] + far[j + 1]) / 2)) { surface(onEdge(j % m), onGrid(1, i), onGrid(1, (i + 1) % n)); i++ }
    else { surface(onEdge((j + 1) % m), onEdge(j), onGrid(1, i % n)); j++ }
  }
  for (let r = 1; r < rows - 1; r++) for (let i = 0; i < n; i++) { const o = (i + 1) % n; surface(onGrid(r, i), onGrid(r + 1, i), onGrid(r + 1, o), onGrid(r, o)) }
  // And what it stands on.
  const under = grid[rows - 1], plain = spot(mirrored[1][0], near.map(([t]) => t)), centre = add([...[0, 1].map(k => under.reduce((sum, p) => sum + p[k], 0) / n), floor], [0, 0, -1], plain), rim = under.map(p => add(p, [0, 0, -1], plain))
  for (let i = 0; i < n; i++) index2.push(centre, rim[(i + 1) % n], rim[i])
  return {place: Float32Array.from(place2), normal: Float32Array.from(normal2), at: Float32Array.from(at2), index: Uint16Array.from(index2), gone: Uint16Array.from(gone), edge: E}
}
