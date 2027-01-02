// Prepares the binary files that the app loads on its own instead of carrying
// them inside the scripts. Run before a build or before starting the dev server.
import assert from 'node:assert/strict'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {gunzipSync, gzipSync} from 'node:zlib'
import data from './data.js'
import fuzz from './fuzz.js'
import {guidesAsText} from './guides.js'
import {switchKey} from './hair/settings.js'
import {floorAt, footOf, joined} from './head/foot.js'
import {packSight, sightOf} from './scalp/sight.js'
import {pack, unpack} from './volume.js'

const out = new URL('../src/generated/', import.meta.url)
mkdirSync(out, {recursive: true})
const write = (name, bytes) => { writeFileSync(new URL(name, out), bytes); console.log(name, bytes.length, 'bytes') }
const floats = i => { const b = Buffer.from(data.raw[i], 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }

// The head: positions, normals, texture coordinates and triangles. Turned so
// that Z is up and scaled to millimetres. Behind it the foot that it stands on, in the same order, and the
// triangles of the head that go for it.
{
  const upright = a => a.map((_, i) => i % 3 === 0 ? a[i] : i % 3 === 1 ? -a[i + 1] : a[i - 1])
  const place = upright(floats(0)).map(x => x * 155), normal = upright(floats(1)), at = floats(2)
  const b = Buffer.from(data.raw[3], 'base64'), index = Uint16Array.from(new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))
  const head = {place, normal, at, index}, foot = footOf(head, floorAt), even = a => a.length % 2 ? Uint16Array.of(...a, 0) : a
  const parts = [head, foot].flatMap(m => [new Uint32Array([m.place.length / 3, m.index.length]), m.place, m.normal, m.at, even(m.index)])
  write('head.bin', Buffer.concat([...parts, Uint32Array.of(foot.gone.length), foot.gone].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))))
  // How much of the room each point sees past the head itself.
  const all = joined(head, foot)
  write('sight.bin', Buffer.from(packSight(sightOf({position: all.place, normal: all.normal, index: all.index})).buffer))
}

// The same head as it came, for the trial of root contact. It is only loaded
// when such a trial runs, and gives exactly the numbers it always gave.
{
  const points = floats(0), b = Buffer.from(data.raw[3], 'base64'), index = Uint16Array.from(new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))
  write('contact-head.bin', Buffer.concat([new Uint32Array([points.length / 3, index.length]), points, index].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))))
}

// Distances to the scalp for the contact solver. Each value is stored as the
// difference from what its neighbours predict, which compresses 2.4 times better.
{
  const source = readFileSync(new URL('./skin.cjs', import.meta.url), 'utf8').split('const data=')[1].split('\n')[0]
  const {d, ...shape} = JSON.parse(source), raw = new Int8Array(Buffer.from(d, 'base64'))
  assert.equal(raw.length, shape.size[0] * shape.size[1] * shape.size[2])
  const packed = gzipSync(pack(raw, shape.size), {level: 9})
  packed[9] = 255 // The same header on every platform.
  assert.deepEqual(unpack(new Uint8Array(gunzipSync(packed)), shape.size), raw)
  const text = Buffer.from(JSON.stringify(shape).padEnd(124))
  write('scalp.bin', Buffer.concat([Buffer.from(Uint32Array.of(text.length).buffer), text, packed]))
}

// Brows, lashes and fine facial hair.
write('face.bin', Buffer.from(fuzz.raw, 'base64'))

// One loc of the opening case. The hair workers practise on it while the
// simulator starts, so that the browser has its fast version of the code ready
// when the first real locs arrive.
{
  const {loadEngine} = await import('./engine.js'), {Simulation} = await import('./simulation.js'), {packShapes} = await import('./scalp/hang.js')
  const scalp = readFileSync(new URL('scalp.bin', out))
  const sim = new Simulation(await loadEngine(scalp.buffer.slice(scalp.byteOffset, scalp.byteOffset + scalp.length)), 'head', {})
  sim.open()
  // How its locs hang. To find that takes the longest part of the opening, so the page starts with it.
  write('hung.bin', packShapes())
  const {velocity, ...h} = sim.strands[60]
  write('sample.json', Buffer.from(JSON.stringify({h, settings: sim.settings})))

  // The same head with locs that are made of their own hairs: how long and how wide each of them is.
  // With that they can stand before they have grown in the browser.
  write('guides.json', Buffer.from(guidesAsText({...sim.settings, [switchKey]: true})))
}
