// Puts the foot of the bust into the distance volume of the head, so that hair meets the whole bust that is drawn and
// not only the scanned head, whose neck is cut off slantwise. Run once, after a change of lab/head/foot.js: node lab/skin.mjs
//
// lab/skin.py made the volume from the scan, in Blender. Only the values that the foot changes are worked out anew here,
// all others stay as they are, bit for bit. Running it again changes nothing.
import {readFileSync, writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import data from './data.js'
import {floorAt, footOf, joined} from './head/foot.js'

const {abs, ceil, floor, max, min, round, sqrt} = Math
// Nothing is known beyond this distance [mm]. The box reaches so far around the bust that this also holds outside of it.
export const known = 127 / 8

// The head as the page draws it, without its foot, see lab/assets.mjs. Z is up, millimetres.
export function readHead() {
  const bytes = i => { const b = Buffer.from(data.raw[i], 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }, floats = i => new Float32Array(bytes(i))
  const upright = a => a.map((_, i) => i % 3 === 0 ? a[i] : i % 3 === 1 ? -a[i + 1] : a[i - 1])
  return {place: upright(floats(0)).map(x => x * 155), normal: upright(floats(1)), at: floats(2), index: Uint16Array.from(new Uint32Array(bytes(3)))}
}

// Corners of the triangles of a mesh that reach below a height, nine numbers each [mm].
export function trianglesBelow({place, index}, height, from = 0, to = index.length / 3, without = null) {
  const out = []
  for (let t = from; t < to; t++) {
    if (without?.has(t)) continue
    const c = [0, 1, 2].map(k => index[3 * t + k])
    if (min(...c.map(i => place[3 * i + 2])) < height) out.push(...c.flatMap(i => [place[3 * i], place[3 * i + 1], place[3 * i + 2]]))
  }
  return Float64Array.from(out)
}

// Square of the distance from a point to a triangle [mm2], after Ericson, Real-Time Collision Detection (2005), 5.1.5.
export function away(x, y, z, T, k) {
  const ax = T[k], ay = T[k + 1], az = T[k + 2], ux = T[k + 3] - ax, uy = T[k + 4] - ay, uz = T[k + 5] - az, vx = T[k + 6] - ax, vy = T[k + 7] - ay, vz = T[k + 8] - az
  const px = x - ax, py = y - ay, pz = z - az, d1 = ux * px + uy * py + uz * pz, d2 = vx * px + vy * py + vz * pz, uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz
  let s, t
  const d3 = d1 - uu, d4 = d2 - uv, d5 = d1 - uv, d6 = d2 - vv, c = d1 * d4 - d3 * d2, b = d5 * d2 - d1 * d6, a = d3 * d6 - d5 * d4
  if (d1 <= 0 && d2 <= 0) s = t = 0
  else if (d3 >= 0 && d4 <= d3) { s = 1; t = 0 }
  else if (c <= 0 && d1 >= 0 && d3 <= 0) { s = d1 / (d1 - d3); t = 0 }
  else if (d6 >= 0 && d5 <= d6) { s = 0; t = 1 }
  else if (b <= 0 && d2 >= 0 && d6 <= 0) { s = 0; t = d2 / (d2 - d6) }
  else if (a <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { t = (d4 - d3) / (d4 - d3 + d5 - d6); s = 1 - t }
  else { const all = 1 / (a + b + c); s = b * all; t = c * all }
  const ex = px - s * ux - t * vx, ey = py - s * uy - t * vy, ez = pz - s * uz - t * vz
  return ex * ex + ey * ey + ez * ez
}

// Smallest square of the distance to any of the triangles, for every place of a box that one of them comes near [mm2].
function nearestTo(T, {size: [nx, ny, nz], min: lo, step}) {
  const reach = known + step, best = new Float32Array(nx * ny * nz).fill(Infinity), span = (k, c, n) => {
    const a = min(T[k + c], T[k + c + 3], T[k + c + 6]), b = max(T[k + c], T[k + c + 3], T[k + c + 6])
    return [max(0, ceil((a - reach - lo[c]) / step)), min(n - 1, floor((b + reach - lo[c]) / step))]
  }
  for (let k = 0; k < T.length; k += 9) {
    const [i0, i1] = span(k, 0, nx), [j0, j1] = span(k, 1, ny), [l0, l1] = span(k, 2, nz)
    // How far a place is from the plane of the triangle is the least that it can be away.
    const ux = T[k + 3] - T[k], uy = T[k + 4] - T[k + 1], uz = T[k + 5] - T[k + 2], vx = T[k + 6] - T[k], vy = T[k + 7] - T[k + 1], vz = T[k + 8] - T[k + 2]
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    const l = sqrt(x * x + y * y + z * z) || 1
    x /= l; y /= l; z /= l
    const d = x * T[k] + y * T[k + 1] + z * T[k + 2]
    for (let n = l0; n <= l1; n++) for (let j = j0; j <= j1; j++) for (let i = i0, a = (n * ny + j) * nx + i0; i <= i1; i++, a++) {
      const px = lo[0] + step * i, py = lo[1] + step * j, pz = lo[2] + step * n, plane = x * px + y * py + z * pz - d
      if (plane * plane >= best[a]) continue
      const far = away(px, py, pz, T, k)
      if (far < best[a]) best[a] = far
    }
  }
  return best
}

// Which places of a box lie in a closed mesh: those with an odd number of its faces below them. The lines go a hair beside the places, so that none of them runs along an edge.
function insideOf(T, {size: [nx, ny, nz], min: lo, step}) {
  const through = Array.from({length: nx * ny}, () => []), inside = new Uint8Array(nx * ny * nz), [dx, dy] = [1.4142e-4, 1.7321e-4]
  for (let k = 0; k < T.length; k += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = T.subarray(k, k + 9), all = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (!all) continue
    const i0 = max(0, floor((min(ax, bx, cx) - lo[0]) / step)), i1 = min(nx - 1, ceil((max(ax, bx, cx) - lo[0]) / step)), j0 = max(0, floor((min(ay, by, cy) - lo[1]) / step)), j1 = min(ny - 1, ceil((max(ay, by, cy) - lo[1]) / step))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = lo[0] + step * i + dx, y = lo[1] + step * j + dy, b = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / all, c = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / all
      if (b >= 0 && c >= 0 && b + c <= 1) through[j * nx + i].push(az + b * (bz - az) + c * (cz - az))
    }
  }
  through.forEach((list, a) => {
    list.sort((p, q) => p - q)
    for (let n = 0, k = 0; n < nz; n++) { while (k < list.length && list[k] < lo[2] + step * n) k++; inside[n * nx * ny + a] = k & 1 }
  })
  return inside
}

// Signed distances in eighths of a millimetre, smoothed like those of lab/skin.py.
function values(squares, inside, [nx, ny, nz]) {
  let f = Float32Array.from(squares, (d, i) => (inside[i] ? -1 : 1) * min(127, round(8 * sqrt(d))))
  const even = x => { const r = round(x); return abs(x - floor(x) - .5) < 1e-6 && r % 2 ? r - 1 : r } // as np.rint
  for (const [by, n] of [[nx * ny, nz], [nx, ny], [1, nx]]) {
    const g = new Float32Array(f.length)
    for (let i = 0; i < f.length; i++) { const at = floor(i / by) % n; g[i] = even(.125 * f[at ? i - by : i] + .75 * f[i] + .125 * f[at < n - 1 ? i + by : i]) }
    f = g
  }
  return f
}

// The volume with the foot. `report` tells how well this way of measuring agrees with the values that were there.
export function withFoot(old, head, foot = footOf(head, floorAt)) {
  const {step} = old, bust = joined(head, foot), all = head.index.length / 3, kept = all - foot.gone.length, gone = new Set(foot.gone), ends = [[1e9, -1e9], [1e9, -1e9], [1e9, -1e9]]
  for (const i of new Set(bust.index)) for (let k = 0; k < 3; k++) { const x = bust.place[3 * i + k]; ends[k] = [min(ends[k][0], x), max(ends[k][1], x)] }
  // The box grows where the foot comes too near to its walls. At its last places nothing is asked any more, so there is one more.
  const before = old.min.map((lo, k) => max(0, ceil((lo - ends[k][0] + known) / step))), size = old.size.map((n, k) => max(n + before[k], before[k] + ceil((ends[k][1] + known - old.min[k]) / step) + 2)), lo = old.min.map((x, k) => x - step * before[k])
  const d = new Int8Array(size[0] * size[1] * size[2]).fill(127), [nx, ny] = size
  for (let n = 0; n < old.size[2]; n++) for (let j = 0; j < old.size[1]; j++) d.set(old.d.subarray((n * old.size[1] + j) * old.size[0], (n * old.size[1] + j + 1) * old.size[0]), ((n + before[2]) * ny + j + before[1]) * nx + before[0])
  // Only the part of the box that the foot or the old cut comes near.
  const top = max(...[...new Set(bust.index.slice(3 * kept))].map(i => bust.place[3 * i + 2]), ...[...gone].flatMap(t => [0, 1, 2].map(k => head.place[3 * head.index[3 * t + k] + 2]))), levels = min(size[2], ceil((top + known - lo[2]) / step) + 3), part = {size: [nx, ny, levels], min: lo, step}
  const limit = lo[2] + step * levels + known + step, same = nearestTo(trianglesBelow(head, limit, 0, all, gone), part), cut = nearestTo(trianglesBelow(head, limit, 0, all, new Set(Array.from({length: all}, (_, t) => t).filter(t => !gone.has(t)))), part), added = nearestTo(trianglesBelow(bust, limit, kept), part)
  const was = values(same.map((x, i) => min(x, cut[i])), insideOf(trianglesBelow(head, limit), part), part.size), is = values(same.map((x, i) => min(x, added[i])), insideOf(trianglesBelow(bust, limit), part), part.size)
  const report = {changed: 0, compared: 0, off: 0, far: 0}
  for (let i = 0; i < is.length; i++) {
    if (is[i] !== was[i]) { report.changed += d[i] !== is[i]; d[i] = is[i] }
    else if (abs(is[i]) < 120) { const far = abs(d[i] - is[i]); report.compared++; report.off += far; if (far > report.far) report.far = far }
  }
  report.off /= 8 * max(1, report.compared); report.far /= 8
  return {volume: {size, step, min: lo, d}, report}
}

// The file that the solver reads.
export const asText = ({size, step, min: lo, d}) => `// Generated by lab/skin.py from mint.glb and by lab/skin.mjs for the foot of the bust. Signed values in eighths of a mm.
;(function(global) {
 const data=${JSON.stringify({size, step, min: lo, d: Buffer.from(d.buffer, d.byteOffset, d.length).toString('base64')})}
 const bytes=new Int8Array(data.size[0]*data.size[1]*data.size[2])
 const raw=atob(data.d)
 for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i)
 global.LocLabSkin={...data,d:bytes}
})(globalThis)
`

if (process.argv[1]?.endsWith('lab/skin.mjs')) {
  createRequire(import.meta.url)('./skin.cjs')
  const {volume, report} = withFoot(globalThis.LocLabSkin, readHead()), file = new URL('./skin.cjs', import.meta.url), text = asText(volume), same = text === readFileSync(file, 'utf8')
  if (!same) writeFileSync(file, text)
  console.log(volume.size.join(' x '), 'from', volume.min.join(), '|', report.changed, 'values changed |', report.compared, 'others agree within', report.off.toFixed(3), 'mm on average and', report.far.toFixed(2), 'at most |', same ? 'nothing new' : 'written')
}
