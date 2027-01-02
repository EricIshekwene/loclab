// The look under the skin: the camera flies to the cut face of the scalp, every layer down to
// the bone has its name beside it, and a line leads from each name to the layer itself.
import {alone, expect, test} from './app.mjs'
import {faults} from './faults.mjs'

test.use({workspace: 'head'})
test.describe.configure({timeout: 240_000})

const named = app => app.page.getByRole('region', {name: 'Under the skin'}), rows = app => named(app).locator('[data-layer]')
const wide = app => !app.phone
// The names are there, and the camera has arrived.
const open = async (app, place = null) => {
  await expect(named(app)).toBeVisible(); await expect.poll(() => rows(app).count(), {timeout: 40_000}).toBeGreaterThan(6)
  if (place !== null && wide(app)) await expect(named(app)).toContainText(place)
  // The names of another place stay until the new one is cut open.
  const id = place?.match(/loc (.*)/)?.[1]
  if (id) await expect.poll(() => app.look(id => { const {live} = lab.viewer.hair.find(id), [first] = lab.viewer.layerNames; return Math.hypot(...first.point.map((v, i) => v - live[i])) }, id), {timeout: 40_000, message: 'mm from the first name to the root'}).toBeLessThan(40)
  await app.landed()
}
const closed = async app => { await expect(named(app)).toHaveCount(0); expect(await app.look(() => [lab.state.under, !!lab.viewer.openedSkin])).toEqual([null, false]) }
const near = (a, b) => { expect(Math.abs(a.yaw - b.yaw)).toBeLessThan(.01); expect(Math.abs(a.pitch - b.pitch)).toBeLessThan(.01); expect(a.tall / b.tall).toBeCloseTo(1, 2); for (const i of [0, 1, 2]) expect(Math.abs(a.target[i] - b.target[i])).toBeLessThan(1) }
// What the lines lead from and to, in the order of the names. A name can stand there for a moment before its line has a place.
const lines = app => app.page.evaluate(() => {
  const card = document.querySelector('[aria-label="Under the skin"]'), svg = card.parentElement.previousElementSibling, {width, height} = lab.viewer.rig
  return [...card.querySelectorAll('[data-layer]')].map((row, i) => {
    const g = svg.children[i], box = row.getBoundingClientRect(), points = (g.querySelector('polyline').getAttribute('points') ?? '0,0 0,0').split(' ').map(p => p.split(',').map(Number)), {point} = lab.viewer.layerNames.find(l => l.layer === row.dataset.layer), at = lab.viewer.locate(point)
    return {layer: row.dataset.layer, text: row.innerText, seen: getComputedStyle(g).visibility === 'visible', from: points[0], to: points.at(-1), row: [card.getBoundingClientRect().left, box.top + box.height / 2], at: [at.x, at.y], inside: at.x > 0 && at.x < width && at.y > 0 && at.y < height}
  })
})
// A line for every name: it starts on the layer, ends at the name, and crosses no other.
async function leads(app) {
  await expect.poll(async () => (await lines(app)).every(l => l.seen), {timeout: 20_000, message: 'a line to every layer'}).toBe(true)
  // The lines belong to the picture on screen. The camera may already be further.
  await expect.poll(async () => Math.max(...(await lines(app)).map(l => Math.hypot(l.from[0] - l.at[0], l.from[1] - l.at[1]))), {timeout: 20_000, message: 'pixels from the start of a line to its layer'}).toBeLessThan(2)
  const list = await lines(app), card = await named(app).boundingBox()
  for (const {layer, text, from, to, row, at, inside} of list) {
    expect(text, layer).toMatch(/\d mm/)
    expect(inside, `${layer} is in the picture`).toBe(true); expect(from[0], `${layer} lies beside the names`).toBeLessThan(card.x)
    for (const i of [0, 1]) { expect(Math.abs(from[i] - at[i]), `${layer}: start of its line`).toBeLessThan(2); expect(Math.abs(to[i] - row[i]), `${layer}: end of its line`).toBeLessThan(2) }
  }
  // Two lines cross when their ends stand in another order than their starts.
  const heights = list.map(l => l.from[1]), fall = heights.at(-1) > heights[0] ? 1 : -1
  expect(fall * (heights.at(-1) - heights[0]), 'the layers lie below each other in the picture').toBeGreaterThan(4)
  expect(list.map(l => l.to[1])).toEqual(list.map(l => l.to[1]).toSorted((a, b) => a - b))
  for (let i = 1; i < heights.length; i++) expect(heights[i] - heights[i - 1], `${list[i].layer} beside ${list[i - 1].layer}`).toBeGreaterThan(-3)
  return list
}

// The cut side of a piece of scalp lies open in the picture, and nobody could tell what its layers are.
test('under: a click on the cut side names its layers', async ({app}) => {
  const {page} = app, tip = page.locator('[data-slot=tooltip-content][data-open]')
  await app.look(() => lab.open('scalp')); await app.still(); await app.landed()
  const spot = await app.look(() => {
    const {viewer} = lab, {width, height} = viewer.rig
    for (let y = height * .25; y < height * .8; y += 5) for (let x = width * .25; x < width * .75; x += 5) if (viewer.pick(x, y)?.cut && viewer.pick(x, y + 8)?.cut && document.elementFromPoint(x, y)?.tagName === 'CANVAS') return [x, y + 4]
    return null
  })
  expect(spot, 'a place on the cut side').not.toBeNull()
  if (wide(app)) {
    await page.mouse.move(spot[0] - 2, spot[1]); await page.mouse.move(...spot); await expect(tip).toHaveText('Click to name these layers')
    // It is about this place only.
    await page.mouse.move(2, 300); await expect(tip).toHaveCount(0); await page.mouse.move(...spot); await expect(tip).toBeVisible()
  }
  await app.tap(spot); await open(app); await expect(tip).toHaveCount(0); await leads(app)
  await page.keyboard.press('Escape'); await closed(app)
})

test('under: every way in and out', async ({app}) => {
  const {page} = app, start = await app.camera(), back = async () => { await closed(app); await app.landed(); near(await app.camera(), start) }
  // By the switch among the things to show. A small screen needs the room of that card.
  await page.keyboard.press('v'); const flip = app.card.getByRole('switch', {name: 'Look under the skin'})
  await expect(flip).toHaveAttribute('aria-checked', 'false'); await flip.click(); await open(app, 'At the root of loc')
  if (wide(app)) await expect(flip).toHaveAttribute('aria-checked', 'true'); else await expect(app.card).toHaveCount(0)
  expect((await app.camera()).tall, 'the camera comes close').toBeLessThan(.5 * start.tall)
  if (wide(app)) await page.keyboard.press('v')
  // By its cross, and the camera goes back to where it was.
  await named(app).getByRole('button', {name: 'Close the look under the skin'}).click(); await back()
  // By the menu.
  await app.menu('Look under the skin'); await open(app, 'At the root of loc')
  await app.menu('Close the skin again'); await back()
  // At the root of a loc, by its label. Esc closes this look first and leaves the loc chosen.
  const id = 'R03.04'
  await app.tap(await app.on(id, .5)); const label = page.getByRole('group', {name: 'Loc ' + id}); await expect(label).toBeVisible()
  const under = id => app.look(id => { const {u, v} = lab.viewer.openedSkin, {box} = lab.viewer.hair.find(id).info; return [u - box[0], v - box[1]] }, id)
  // On a small screen the label is one short line without this button.
  if (wide(app)) {
    await label.getByRole('button', {name: 'Look under the skin'}).click()
    await open(app, `At the root of loc ${id}`); expect(await under(id)).toEqual([0, 0])
    await expect(label, 'the names stand where the label was').toHaveCount(0)
    await page.keyboard.press('Escape'); await closed(app); expect(await app.look(() => lab.case.selected)).toBe(id)
    await expect(label).toBeVisible()
  }
  // By the card of the loc, where the same button closes it again.
  await label.getByRole('button', {name: /details/i}).click()
  await app.button('Look under the skin').click(); await open(app, `At the root of loc ${id}`); expect(await under(id)).toEqual([0, 0])
  if (wide(app)) { await app.button('Close the skin again').click(); await closed(app) }
  else { await expect(app.card).toHaveCount(0); await page.keyboard.press('Escape'); await closed(app) }
  await app.landed(); near(await app.camera(), start)
})

test('under: names, lines and words', async ({app}) => {
  const {page} = app
  // Beside the crown the bone lies below the skin in the picture, at the side of the head above it.
  const order = ['epidermis', 'dermis', 'fat', 'galea', 'loose', 'lining', 'skull'], falls = []
  for (const id of ['L01.06', 'L04.08']) {
    await app.look(id => lab.lookUnder(id), id); await open(app, `At the root of loc ${id}`)
    const list = (await leads(app)).map(l => l.layer), from = order.map(layer => list.indexOf(layer))
    expect(from.every(i => i >= 0), list.join()).toBe(true); falls.push(Math.sign(from.at(-1) - from[0]))
    // All of them in the order of their depth, whichever end is up.
    expect(from).toEqual(from.toSorted((a, b) => falls.at(-1) * (a - b)))
  }
  expect(falls.toSorted()).toEqual([-1, 1])
  await faults(app, 'under the skin')
  // What a layer does, and how deep it lies, comes with its name.
  const name = named(app).getByRole('button', {name: /^Fat/}), said = page.getByRole('dialog').filter({hasText: 'under the surface'})
  await name.click(); await expect(said).toBeVisible(); await expect(said).toContainText(/It starts [\d.]+ mm under the surface/)
  await faults(app, 'the words of a layer')
  // Esc takes only the words away.
  await page.keyboard.press('Escape'); await expect(said).toHaveCount(0); await expect(named(app)).toBeVisible()
  // By hand the view may go anywhere, the lines follow.
  const before = await lines(app)
  await page.locator('canvas').first().focus(); await page.keyboard.press('ArrowLeft'); await app.landed(); await expect.poll(async () => Math.abs((await lines(app))[0].at[0] - before[0].at[0])).toBeGreaterThan(1)
  await leads(app)
})

test('under: it stays while the hair changes, and goes with the view', async ({app}) => {
  await app.look(() => lab.lookUnder('L01.06')); await open(app)
  const close = await app.camera()
  await app.given({length: 90}); await open(app); await leads(app); near(await app.camera(), close)
  await app.page.getByRole('tab', {name: 'Two locs'}).click(); await app.still(); await closed(app)
  await app.page.getByRole('tab', {name: 'Full head'}).click(); await app.still(); await closed(app)
})

// Without a chosen loc the skin opens under the one in the middle of the picture. Where no loc stood, nothing was to be seen but skin.
test('under: the loc in front, and then another one', async ({app}) => {
  const {page} = app, at = () => app.look(() => lab.state.under), root = id => app.look(id => { const {u, v} = lab.viewer.openedSkin, {box} = lab.viewer.hair.find(id).info; return Math.hypot(u - box[0], v - box[1]) }, id)
  for (const side of ['front', 'back', 'crown']) {
    await app.look(side => lab.face(side), side); await app.landed()
    await app.look(() => lab.lookUnder('')); await open(app, 'At the root of loc')
    const id = await at(); expect(id, side).toMatch(/^[LR]\d\d\.\d\d/); expect(await root(id)).toBeLessThan(.01); await leads(app)
    await page.keyboard.press('Escape'); await closed(app); await app.landed()
  }
  // Another loc that is chosen takes the opening along.
  await app.look(() => lab.lookUnder('L01.06')); await open(app, 'At the root of loc L01.06')
  await app.menu('R03.04'); await open(app, 'At the root of loc R03.04'); expect(await root('R03.04')).toBeLessThan(.01); await leads(app)
  expect(await app.look(() => [lab.state.under, lab.case.selected])).toEqual(['R03.04', 'R03.04'])
})

// Other locs hung in front of the opening, and the names stood in the air before anything was cut open. What one looks at lies free
// from the first name on, and the camera stays there.
test('under: the opening lies free when its names come', async ({app}) => {
  for (const id of ['L04.08', 'L06.05']) {
    const seen = await app.look(id => new Promise(done => {
      const watch = new MutationObserver(() => {
        if (!document.querySelector('[aria-label="Under the skin"] [data-layer]')) return
        watch.disconnect()
        // Places on the cut side, from one edge to the other and down to the bone.
        const {viewer} = lab, {skinView, skinLabels} = viewer, {point, normal: n, toward: t, halfWidth} = skinView ?? {}, {flying} = viewer.rig, hidden = []
        if (!point) return done({flying, hidden: ['no cut side yet']})
        const across = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], deep = skinLabels.reduce((sum, l) => sum + (l.layer === 'skull' ? 0 : l.thicknessMm), 0)
        for (let i = -3; i <= 3; i++) for (let j = 0; j < 5; j++) {
          const {x, y} = viewer.locate(point.map((v, k) => v + across[k] * i / 3.4 * halfWidth - n[k] * (j + .4) / 5 * deep)), hit = viewer.pick(x, y, 0)
          if (hit?.kind === 'loc' && hit.id !== id) hidden.push(hit.id)
        }
        done({flying, hidden})
      })
      watch.observe(document.body, {childList: true, subtree: true}); lab.lookUnder(id)
    }), id)
    expect(seen, id).toEqual({flying: false, hidden: []})
    await open(app, 'At the root of loc ' + id); const {tall, yaw, pitch} = await app.camera(); await app.finished()
    expect(await app.camera(), 'nothing takes the camera away').toMatchObject({tall, yaw, pitch}); expect(tall).toBeLessThan(150); await leads(app)
    await app.page.keyboard.press('Escape'); await closed(app); await app.landed()
    await expect.poll(() => app.look(() => lab.viewer.hair.cuts.size), {message: 'every loc is whole again'}).toBe(0)
  }
})

// The names follow the layers when the piece of scalp moves, and when a pull moves the skin.
test('under: what moves takes its names along', async ({app}) => {
  const {page} = app
  await page.getByRole('tab', {name: 'Scalp'}).click(); await app.still(); await app.landed()
  await app.look(() => lab.lookUnder('')); await open(app); await leads(app)
  await app.given({'square.side': 34}); await app.landed(); await leads(app)
  await app.given({'square.u': (await app.value('square.u')) + .2}); expect(await app.value('square.u')).toBeGreaterThan(.1); await app.landed(); await leads(app)
})

for (const [view, tab] of [['pair', 'Two locs'], ['scalp', 'Scalp']])
  test(`under: the cut side in ${tab}`, async ({app}) => {
    const {page} = app
    await page.getByRole('tab', {name: tab}).click(); await app.still(); await app.landed()
    expect(await app.look(() => lab.state.workspace)).toBe(view)
    const start = await app.camera()
    await page.keyboard.press('v'); await app.card.getByRole('switch', {name: 'Look under the skin'}).click()
    await open(app, 'The cut side of the scalp'); await leads(app)
    if (wide(app)) await page.keyboard.press('v')
    await page.keyboard.press('Escape'); await closed(app); await app.landed(); near(await app.camera(), start)
  })

// Somebody who is quick: the skin is opened while hairs, roots and skin are still on their way.
test('under: right after the start', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/', undefined, {until: 'commit'})
  await app.page.waitForFunction(() => window.lab?.case && lab.viewer.hair.find('R03.05'), null, {timeout: 60_000, polling: 30})
  await app.fine(.4); await app.look(() => lab.lookUnder('R03.05'))
  await open(app, 'At the root of loc R03.05'); await app.still(); await leads(app)
  expect(app.trouble).toEqual([])
  await app.context.close()
})
