// The simulator takes hold of a hair where it is drawn. The graphics card moves
// the drawn hairs with the shader of src/viewer/hair-materials.ts, the simulator
// with lab/scalp/drawn.js. This check pulls a loc until the skin has moved, sends
// every root hair through both and compares the places.
//
//   node --no-warnings e2e/drawn-law.mjs
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'
import {Simulation} from '../lab/simulation.js'
import {movement} from '../lab/scalp/drawn.js'

createRequire(import.meta.url)('../sim-engine.js')
const server = await createServer({server: {middlewareMode: true}, appType: 'custom', logLevel: 'error', optimizeDeps: {noDiscovery: true, include: []}})
const {ribbonMaterial, fatesAcross} = await server.ssrLoadModule('/src/viewer/hair-materials.ts'), {GuideTable} = await server.ssrLoadModule('/src/viewer/guides.ts')
const shader = ribbonMaterial(true).vertexShader
await server.close()

// A loc in the hand, pulled away from the head until its skin stands up.
const sim = new Simulation(globalThis.LabEngine, 'pair').open(), {id} = sim.owners()[0], start = sim.hold({kind: 'loc', id, index: 6})
sim.drag(start.map((x, k) => x + [14, -8, 34][k]))
// Time runs during a pull: a third of a second for the hand to arrive and the skin to follow.
for (let k = 0; k < 30; k++) sim.integrate()
const h = sim.find(id), shown = sim.drawnFrom.find(b => b.id === id), {scalp} = sim.living, g = sim.shapeOf(shown), {N, hairs, packed} = g.userData
const p = g.attributes.position.array, joint = g.attributes.labIndex.array, stride = packed ? 3 : 6, turn = packed ? 1 : 4, total = hairs * (N + 1)
assert.ok(scalp.moved, 'the skin must have moved')

// Whole hairs, stumps that stay with the skin, and hairs that hang in the loc without a root.
const kindOf = serial => serial % 7 === 3 ? 0 : serial % 11 === 5 ? 1 : -1
const place = new Float32Array(4 * total), want = new Float32Array(3 * total), fates = [], move = movement({from: shown.line, to: h.line, scalp}), out = [0, 0, 0]
for (let j = 0; j < total; j++) {
  const q = p.subarray(j * stride, j * stride + 3), at = joint[j * turn]
  place.set([q[0], q[1], q[2], at], 4 * j)
  want.set(move.place(q[0], q[1], q[2], at, out, kindOf(Math.floor(j / (N + 1)))), 3 * j)
}
for (let k = 0; k < hairs; k++) {
  const kind = kindOf(k), first = k * (N + 1)
  if (kind === 0) fates.push(first, first + N + 1, first + N + 1, 0)
  if (kind === 1) fates.push(first, first + N + 1, first - 1, 1)
}
const table = new GuideTable(); table.fit(1, h.line.length)
const moved = table.write(0, Float32Array.from(shown.line.flat()), Float32Array.from(h.line.flat()), null)

const browser = await chromium.launch(existsSync(chromium.executablePath()) ? {} : {executablePath: '/opt/pw-browsers/chromium'}), page = await browser.newPage()
const pack = a => ({type: a.constructor.name, data: Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')})
const got = await page.evaluate(({shader, place, guides, span, joints, moved, levels, fates, rows, across}) => {
  const open = ({type, data}) => new globalThis[type](Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer), gl = document.createElement('canvas').getContext('webgl2'), program = gl.createProgram()
  const add = (kind, text) => { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(program, s) }
  add(gl.VERTEX_SHADER, `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define CHANGED 1
#define PACKED 0
#define texture2D texture
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; in vec3 position, normal; in vec2 uv;
` + shader)
  add(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; out vec4 c; void main() { c = vec4(1.); }')
  gl.transformFeedbackVaryings(program, ['gl_Position'], gl.SEPARATE_ATTRIBS); gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const u = name => gl.getUniformLocation(program, name)
  let unit = 0
  const picture = (name, data, w, h) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.uniform1i(u(name), unit++)
  }
  const points = open(place), count = points.length / 4, one = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  for (const name of ['modelMatrix', 'viewMatrix', 'projectionMatrix']) gl.uniformMatrix4fv(u(name), false, one)
  gl.uniform1i(u('isOrthographic'), 1); gl.uniform1f(u('uPixels'), 10); gl.uniform1f(u('uRadius'), 4); gl.uniform1f(u('uSwell'), 1); gl.uniform2f(u('uCut'), -1e4, 1e5); gl.uniform1f(u('uGain'), 1); gl.uniform1i(u('uRow'), 0); gl.uniform1f(u('uJoints'), joints - 1); gl.uniform1i(u('uSpan'), span); gl.uniform1i(u('uMoved'), moved)
  gl.uniform2f(u('uUnitToMm'), 1, 1); gl.uniform1i(u('uFateCount'), rows)
  picture('uGuides', open(guides), 3 * span, open(guides).length / 12 / span); picture('uFates', open(fates), across, open(fates).length / 4 / across); picture('uShadow', new Float32Array(4), 1, 1)
  levels.forEach((g, k) => { picture('uScalpField' + k, g ? open(g.data) : new Float32Array(16), g?.n ?? 2, g?.n ?? 2) })
  gl.uniform2f(u('uScalpHalf'), levels[0]?.half ?? 0, levels[1]?.half ?? 0); gl.uniformMatrix3fv(u('uScalpFrame'), true, levels[1]?.frame ?? levels[0].frame)
  // A piece of hair goes from each point to the next one.
  const feed = (name, data, size, whole) => { const at = gl.getAttribLocation(program, name); if (at < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(at); if (whole) gl.vertexAttribIPointer(at, size, gl.UNSIGNED_INT, 0, 0); else gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(at, 1) }
  const next = points.slice(); next.copyWithin(0, 4)
  feed('place0', points, 4); feed('place1', next, 4); feed('pack0', new Uint32Array(2 * count).map((_, i) => i % 2 ? 0 : 0x7f00007f), 2, true); feed('pack1', new Uint32Array(2 * count).map((_, i) => i % 2 ? 0 : 0x7f00007f), 2, true)
  gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.enable(gl.RASTERIZER_DISCARD)
  // Both ends of the piece, one after the other.
  return [0, 1].map(end => {
    const result = gl.createBuffer(); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, result); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, 16 * count, gl.STREAM_READ)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, gl.createTransformFeedback()); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, result)
    gl.vertexAttrib2f(gl.getAttribLocation(program, 'corner'), 0, end)
    gl.beginTransformFeedback(gl.POINTS); gl.drawArraysInstanced(gl.POINTS, 0, 1, count); gl.endTransformFeedback()
    const read = new Float32Array(4 * count); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, read)
    if (gl.getError()) throw Error('The graphics card reports an error.')
    let text = ''
    const bytes = new Uint8Array(read.buffer)
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  })
}, {shader, place: pack(place), guides: pack(table.texture.value.image.data), span: table.span, joints: h.line.length, moved, rows: fates.length / 4, across: fatesAcross,
  fates: pack(Float32Array.from({length: 4 * fatesAcross * Math.ceil(fates.length / 4 / fatesAcross)}, (_, i) => fates[i] ?? 0)), levels: scalp.levels.map(g => g && {...g, data: pack(g.data)})})
await browser.close()

const seen = got.map(text => new Float32Array(Uint8Array.from(Buffer.from(text, 'base64')).buffer)), worst = {}, went = {}
for (let j = 0; j < total; j++) {
  // The last point of a hair starts no piece.
  if (j % (N + 1) === N) continue
  const kind = ['whole hairs', 'stumps', 'without a root'][{'-1': 0, 0: 1, 1: 2}[kindOf(Math.floor(j / (N + 1)))]]
  for (const end of [0, 1]) {
    const i = j + end, off = Math.hypot(...[0, 1, 2].map(k => seen[end][4 * j + k] - want[3 * i + k])), way = Math.hypot(...[0, 1, 2].map(k => want[3 * i + k] - place[4 * i + k]))
    worst[kind] = Math.max(worst[kind] ?? 0, off); went[kind] = Math.max(went[kind] ?? 0, way)
  }
}
for (const kind in worst) { console.log(`${kind}: moved by up to ${went[kind].toFixed(1)} mm, screen and simulator differ by at most ${worst[kind].toFixed(4)} mm`); assert.ok(worst[kind] < .02, kind) }
console.log(`drawn-law: ${total} points of ${hairs} root hairs lie where the simulator takes them to be`)
