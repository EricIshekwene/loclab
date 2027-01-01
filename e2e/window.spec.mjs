// The scalp of the full head can be cut open under a loc: every layer down to the bone,
// with the roots in them. The locs that would hang in front are cut short in the picture.
import {expect, test} from './app.mjs'

test.use({workspace: 'head'})
test.describe.configure({timeout: 240_000})

const open = async (app, id) => {
  await app.look(id => { const {viewer} = lab; viewer.openSkin(viewer.placeUnder(id)); viewer.lookUnder() }, id)
  await expect.poll(() => app.look(() => !!lab.viewer.skinView), {timeout: 30_000}).toBe(true)
  await app.landed(); await app.finished()
}
const close = async app => { await app.look(() => lab.viewer.openSkin(null)); await app.finished() }
const state = app => app.look(() => {
  const {viewer} = lab, {hair} = viewer
  return {open: !!viewer.openedSkin, layers: viewer.skinLabels.map(l => l.layer), cuts: hair.cuts.size, hairs: hair.cutOut.reduce((n, {serials}) => n + serials.length, 0)}
})
// Places inside the window, on its floor and on the wall with the roots, as spots of the screen.
const inside = app => app.look(() => {
  const {viewer} = lab, corners = viewer.window.corners(), at = (x, y, z) => [0, 1, 2].map(k => {
    const [skinA, skinB, , , floorA, floorB, , farB] = corners, a = floorA[k] + x * (floorB[k] - floorA[k])
    return a + y * (farB[k] - floorB[k]) + z * (skinA[k] + x * (skinB[k] - skinA[k]) - a)
  })
  const spots = []
  for (const x of [.1, .3, .5, .7, .9]) { for (const y of [.15, .4, .65, .9]) spots.push(at(x, y, 0)); for (const z of [.2, .5, .8]) spots.push(at(x, 0, z)) }
  return spots.map(p => viewer.locate(p))
})
// At how many of these places a loc is in front. Stubs of 2 mm stay beside the window: a fan of short hairs that one sees through.
const hidden = (app, spots) => app.look(spots => spots.filter(({x, y}) => {
  const {viewer} = lab, hit = viewer.pick(x, y, 0), info = hit?.kind === 'loc' && viewer.hair.find(hit.id).info
  return info && hit.at * info.length / (info.joints - 1) > 3
}).length / spots.length, spots)
// How light the picture is around a spot, 0 to 255.
const light = async (app, {x, y}) => {
  const box = await app.page.locator('canvas').first().boundingBox(), half = 5
  const file = await app.page.screenshot({clip: {x: box.x + x - half, y: box.y + y - half, width: 2 * half, height: 2 * half}})
  return app.look(async bytes => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))])), sheet = new OffscreenCanvas(image.width, image.height).getContext('2d')
    sheet.drawImage(image, 0, 0)
    const {data} = sheet.getImageData(0, 0, image.width, image.height)
    return data.reduce((sum, v, i) => sum + (i % 4 < 3 ? v : 0), 0) / (.75 * data.length)
  }, file.toString('base64'))
}

test('window: cut open under a loc at the side', async ({app}) => {
  const id = 'L04.08'
  expect(await state(app)).toEqual({open: false, layers: [], cuts: 0, hairs: 0})
  await open(app, id)
  // Every layer from the skin to the bone, each deeper than the one before.
  const {layers, cuts, hairs} = await state(app)
  for (const layer of ['epidermis', 'dermis', 'fat', 'galea', 'loose', 'lining', 'skull']) expect(layers, 'the layers in the window').toContain(layer)
  expect(layers.at(-1)).toBe('skull')
  const depths = await app.look(() => lab.viewer.skinLabels.map(l => l.depthMm)); expect(depths).toEqual([...depths].sort((a, b) => a - b))
  // It lies under this loc, and all of it is in the picture.
  expect(await app.look(id => { const {u, v} = lab.viewer.openedSkin, {box} = lab.viewer.hair.find(id).info; return [u - box[0], v - box[1]] }, id)).toEqual([0, 0])
  const spots = await inside(app); for (const spot of spots) expect(spot.inside).toBe(true)
  // Nothing hangs in front. Locs are cut short for that, and the hairs whose skin is gone are not drawn.
  expect(await hidden(app, spots), 'share of the window behind a loc').toBeLessThan(.1)
  expect(cuts).toBeGreaterThan(2); expect(hairs).toBeGreaterThan(20)
  expect(await app.look(() => [...lab.viewer.hair.cuts].every(([id, [from, to]]) => from === 0 && to < lab.viewer.hair.find(id).info.length))).toBe(true)
  const bone = spots[9], open_ = await light(app, bone); expect(open_, 'bare bone').toBeGreaterThan(110)
  // Closed, everything is there again: the locs hang over the place, and it is dark.
  await close(app)
  expect(await state(app)).toEqual({open: false, layers: [], cuts: 0, hairs: 0})
  expect(await hidden(app, spots), 'share of the place behind a loc').toBeGreaterThan(.5)
  expect(await light(app, bone), 'hair and skin').toBeLessThan(open_ - 40)
})

test('window: it stays open while a loc is pulled and while the hair gets another length', async ({app}) => {
  const {page} = app, line = id => app.look(id => [...lab.viewer.hair.find(id).live], id), off = async (id, start) => Math.max(...(await line(id)).map((v, i) => Math.abs(v - start[i])))
  await open(app, 'L01.06')
  const before = await state(app), view = await app.look(() => lab.viewer.skinView.point)
  // From further away: a loc that is whole and that nothing hides.
  await app.look(() => lab.face('threeQuarter', true)); await app.landed()
  const near = await app.look(() => {
    const {viewer} = lab, {width, height, insets} = viewer.rig
    for (let y = insets.top + 30; y < height - insets.bottom - 30; y += 12) for (let x = insets.left + 40; x < width - insets.right - 90; x += 12) {
      const hit = viewer.pick(x, y, 0); if (hit?.kind === 'loc' && !viewer.hair.cuts.has(hit.id) && hit.id !== 'L01.06' && hit.index > 8) return {id: hit.id, x, y}
    }
    return null
  })
  expect(near).not.toBeNull()
  const canvas = await page.locator('canvas').first().boundingBox(), from = [canvas.x + near.x, canvas.y + near.y], start = await line(near.id)
  await page.keyboard.press('p'); expect(await app.look(() => lab.state.tool)).toBe('pull')
  await app.drag(from, [from[0] + 50, from[1] + 10], async () => {
    await expect.poll(() => off(near.id, start)).toBeGreaterThan(2)
    expect(await app.look(() => !!lab.viewer.skinView), 'the window while a loc is pulled').toBe(true)
  })
  await app.openCard('Tools'); await app.press('Undo all pulls')
  await expect.poll(() => off(near.id, start)).toBeLessThan(1)
  await app.finished()
  expect(await state(app)).toEqual(before); expect(await app.look(() => lab.viewer.skinView.point)).toEqual(view)
  // Shorter locs: the window is where it was, and fewer or as many of them have to be cut.
  await app.given({length: 60}); await app.finished()
  const after = await state(app); expect(after.open).toBe(true); expect(after.layers).toEqual(before.layers); expect(after.cuts).toBeLessThanOrEqual(before.cuts + 1)
  await close(app)
})

test('window: in the middle of the view, and only on the full head', async ({app}) => {
  const {page} = app, tab = async name => { await page.getByRole('tab', {name}).click(); await app.still() }
  await open(app, '')
  const {layers} = await state(app); expect(layers.at(-1)).toBe('skull'); expect(await hidden(app, await inside(app))).toBeLessThan(.1)
  // Two locs stand on cut pieces of scalp already.
  await tab('Two locs')
  await app.look(() => lab.viewer.openSkin({u: 0, v: 0})); await app.finished()
  expect(await state(app)).toEqual({open: false, layers: [], cuts: 0, hairs: 0})
  await tab('Full head')
  expect(await state(app)).toEqual({open: false, layers: [], cuts: 0, hairs: 0})
})

// The hairs whose skin was taken out are not drawn. Behind them one looked at the dark inside of a loc of real hairs, as at a black plate.
test('window: a loc of real hairs begins with its own hairs', async ({app}) => {
  await app.given({'hair.on': true, count: 30, ageDays: 24}, 80_000); await app.finished()
  const id = await app.look(() => lab.viewer.nearest?.() ?? lab.viewer.hair.locs[0].info.id)
  await open(app, typeof id === 'string' ? id : '')
  const rows = await app.look(() => lab.viewer.hair.cutOut.filter(c => c.serials.length).map(({id}) => { const loc = lab.viewer.hair.find(id), {level, faces, ends} = loc.detail ?? loc.base; return {id, level, faces: faces.length, hairs: Math.max(0, ...(ends?.lists ?? []).map(l => l.length)) / 12} }))
  expect(rows.length, 'locs with hairs taken out').toBeGreaterThan(0)
  for (const {id, level, faces, hairs} of rows) if (level !== 'draft') { expect(faces, `${id}: faces`).toBeGreaterThan(0); expect(hairs, `${id}: hairs in its face`).toBeGreaterThan(30) }
})
