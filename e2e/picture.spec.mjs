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
