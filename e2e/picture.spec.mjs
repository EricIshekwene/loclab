// How the picture comes about: always the same one, without standing still for
// it, and with the view on all of the hair.
import {expect, test} from './app.mjs'

// Draws the still picture anew and compares it with the one before. `aside` =
// drawn beside the page and piece by piece, as on a slow machine.
const drawn = (app, aside) => app.look(async aside => {
  const {viewer} = lab, {paint} = viewer
  let paints = 0
  viewer.paint = function (...a) { paints++; return paint.apply(this, a) }
  // The viewer decides by how long a picture takes. Here it is told.
  for (const name of ['patient', 'long']) Object.defineProperty(viewer, name, {get: () => aside, set() {}, configurable: true})
  viewer.bite = 3e4; viewer.invalidate(); await viewer.whenSettled()
  for (const name of ['patient', 'long']) Object.defineProperty(viewer, name, {value: aside, writable: true, configurable: true, enumerable: true})
  delete viewer.paint
  const {sumTarget: {width, height}, sumTarget} = viewer, now = new Float32Array(4 * width * height), before = window.before
  viewer.renderer.readRenderTargetPixels(sumTarget, 0, 0, width, height, now)
  window.before = now
  let furthest = 0, ink = 0
  for (let i = 0; i < now.length; i++) { if (before) furthest = Math.max(furthest, Math.abs(now[i] - before[i])); if (now[i] !== now[i % 4]) ink++ }
  return {paints, furthest, ink: ink / now.length, same: before?.length === now.length}
}, aside)

test('picture: piece by piece or at once, it is the same', async ({app}) => {
  await app.finished()
  const once = await drawn(app, false), pieces = await drawn(app, true)
  expect(once.ink, 'something is in the picture').toBeGreaterThan(.02)
  expect(pieces.paints, 'it came in pieces').toBeGreaterThan(1.5 * once.paints)
  expect(pieces.same).toBe(true)
  expect(pieces.furthest).toBeLessThan(.002)
  await app.look(() => { delete window.before })
})

test('picture: the view follows the hair when it gets longer or shorter', async ({app}) => {
  const look = async () => { await app.finished(); return app.framed() }
  for (const length of [320, 90]) {
    await app.given({length})
    const {inside, fills} = await look()
    expect(inside, `${length} mm: all of it is on screen`).toBeGreaterThan(.99)
    expect(fills, `${length} mm: it is not small`).toBeGreaterThan(.7)
  }
  // Who has chosen a place keeps it.
  await app.look(() => lab.viewer.zoom(.5)); await app.landed()
  const before = await app.camera()
  await app.given({length: 200}); await app.finished()
  const after = await app.camera()
  expect(after.tall / before.tall).toBeCloseTo(1, 2)
})

test('picture: the hair of grown locs is made once', async ({app}) => {
  // Notes every stretch of hair that comes from the workers.
  await app.look(() => { const {viewer} = lab, {add} = viewer; window.came = []; viewer.add = function (key, level, section) { window.came.push(level + ' ' + key); return add.call(this, key, level, section) } })
  await app.given({'hair.on': true, ageDays: 40}, 80_000); await app.finished()
  const came = await app.look(() => { delete lab.viewer.add; return window.came })
  expect(came.length).toBeGreaterThan(1)
  expect(came.filter((name, i) => came.indexOf(name) !== i)).toEqual([])
})

// The eye stands `away` mm from the middle of a loc. Without `away` it stands inside, on the middle line of the loc, and looks along it.
const close = async (app, away) => {
  await app.look(away => {
    const {viewer} = lab, {live, info} = viewer.hair.locs[1], i = Math.round((live.length / 3 - 1) / 2), at = i => viewer.model.localToWorld(viewer.rig.target.clone().fromArray(live, 3 * i)), target = at(i)
    if (away) return viewer.fly({yaw: .3, pitch: .1, distance: away + info.radius, target}, true)
    const way = target.clone().sub(at(i + 1)), distance = way.length(); way.normalize()
    viewer.fly({yaw: Math.atan2(-way.x, way.y), pitch: -Math.asin(Math.max(-1, Math.min(1, way.z))), distance, target}, true)
  }, away)
  await app.finished()
}

// The simulator gives points along a hair. From near it is drawn round through them, and not in straight pieces with corners.
test('picture: hairs bend round from near', async ({app}) => {
  // Hairs too deep inside the loc to be seen are not drawn, so they have no say.
  const steps = () => app.look(() => lab.viewer.hair.locs[1].detail?.parts.filter(p => p.object.visible).map(p => p.steps) ?? [])
  await close(app, 6); const near = await steps()
  expect(near.length).toBeGreaterThan(0); expect(Math.min(...near), 'pieces between two points of a hair').toBeGreaterThan(1)
  // Further away a straight piece is shorter than one sees.
  await close(app, 90); for (const n of await steps()) expect(n).toBe(1)
})

// A loc that comes very near to the eye is cut by the picture. It was an empty pipe there, with the light page shining through its walls.
// Until the first picture of the new size is ready, the old one fills the window. Stretched to it, both locs looked thin or fat for a moment.
test('picture: in proportion while the window changes', async ({app}) => {
  test.skip(app.phone, 'a phone is turned, and then everything is laid out anew')
  const {page} = app, size = page.viewportSize()
  // How wide the dark hair is for its height, in the part of the window that no card covers.
  const shape = async () => {
    const file = await page.screenshot({clip: {x: 0, y: 60, width: page.viewportSize().width, height: size.height - 320}})
    return page.evaluate(async bytes => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))])), sheet = new OffscreenCanvas(image.width, image.height).getContext('2d')
      sheet.drawImage(image, 0, 0); const {data} = sheet.getImageData(0, 0, image.width, image.height), {centre} = lab.viewer.rig, box = [1e9, 0, 1e9, 0]
      for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) if (Math.abs(x - innerWidth / 2 - centre.x) < 260 && data[4 * (y * image.width + x)] < 70) { box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], y); box[3] = Math.max(box[3], y) }
      return (box[1] - box[0]) / (box[3] - box[2])
    }, file.toString('base64'))
  }
  await app.finished(); const before = await shape()
  await app.look(() => { lab.viewer.taking = true })
  try { await page.setViewportSize({width: 1000, height: size.height}); expect(await shape() / before).toBeCloseTo(1, 1) }
  finally { await app.look(() => { lab.viewer.taking = false }); await page.setViewportSize(size); await app.landed(); await app.still() }
})

test('picture: a loc that the picture cuts through is full of hair', async ({app}) => {
  await close(app)
  const canvas = app.page.locator('canvas').first(), box = await canvas.boundingBox(), half = Math.min(box.width, box.height) / 8
  const file = await app.page.screenshot({clip: {x: box.x + box.width / 2 - half, y: box.y + box.height / 2 - half, width: 2 * half, height: 2 * half}})
  const light = await app.look(async bytes => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))])), sheet = new OffscreenCanvas(image.width, image.height).getContext('2d')
    sheet.drawImage(image, 0, 0); const {data} = sheet.getImageData(0, 0, image.width, image.height); let n = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 540) n++
    return 4 * n / data.length
  }, file.toString('base64'))
  expect(light, 'share of the light page in the middle of the loc').toBeLessThan(.01)
})
