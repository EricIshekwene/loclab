// The camera, and what the view shows.
import {expect, test} from './app.mjs'

const show = async app => { await app.page.keyboard.press('v'); await expect(app.card).toHaveAttribute('aria-label', 'What to show') }

test('view: directions', async ({app}) => {
  const {page} = app, start = await app.camera(), ball = name => page.getByRole('group', {name: 'Look from'}).getByRole('button', {name, exact: true})
  const looksFrom = async side => { await app.landed(); expect(await app.look(() => lab.viewer.rig.facing())).toBe(side) }
  // The opposite side lies behind the ball in front: another click goes there.
  for (const [name, side, shown] of [['Front', 'front', 'Front'], ['Front', 'back', 'Back'], ['Left side', 'left', 'Left side'], ['Left side', 'right', 'Right side'], ['Crown', 'crown', 'Crown'], ['Back', 'back', 'Back']]) {
    await ball(name).click()
    await looksFrom(side)
    await expect(ball(shown)).toHaveAttribute('aria-pressed', 'true')
  }
  // A finger is wider than a ball. A press close to one means the nearest.
  await page.keyboard.press('1'); await looksFrom('front')
  const {x, y, width, height} = await ball('Crown').boundingBox(); await app.tap([x + width / 2 + 17, y + height / 2 - 6]); await looksFrom('crown')
  const keys = {1: 'front', 2: 'crown', 3: 'back', 4: 'left', 5: 'right'}
  for (const [key, side] of Object.entries(keys)) { await page.keyboard.press(key); await looksFrom(side) }
  await page.keyboard.press('0'); await app.landed()
  const again = await app.camera()
  expect([again.yaw, again.pitch, again.tall].map(v => v.toFixed(2))).toEqual([start.yaw, start.pitch, start.tall].map(v => v.toFixed(2)))
  await app.menu('Back'); await looksFrom('back')
  // Right is the head's own right, as a hairdresser would say it.
  await page.keyboard.press('4')
  await app.landed()
  expect(await app.look(() => lab.viewer.rig.camera.position.x)).toBeLessThan(0)
})

test('view: turning', async ({app}) => {
  const {page} = app, from = await app.beside(), before = await app.camera()
  await app.drag(from, [from[0] - 80, from[1] + 24])
  await app.landed()
  const turned = await app.camera()
  expect(Math.abs(turned.yaw - before.yaw)).toBeGreaterThan(.1)
  // Only the height one looks from can take a little more room.
  expect(Math.abs(turned.tall / before.tall - 1)).toBeLessThan(.03)

  // It never flips over, however far one drags.
  for (const dy of [260, -260]) for (let i = 0; i < 4; i++) await app.drag([from[0], 420 - dy / 2], [from[0], 420 + dy / 2], {steps: 6, wait: 5})
  const {pitch} = await app.camera()
  expect(Math.abs(pitch)).toBeLessThanOrEqual(Math.PI / 2)

  // Shift, the right button or two fingers move the picture without turning it.
  await page.keyboard.press('0'); await app.landed()
  const still = await app.camera(), moved = async () => {
    await app.landed()
    const now = await app.camera()
    expect(now.yaw).toBeCloseTo(still.yaw, 3); expect(now.pitch).toBeCloseTo(still.pitch, 3)
    expect(Math.hypot(...now.target.map((v, i) => v - still.target[i]))).toBeGreaterThan(2)
    await page.keyboard.press('0'); await app.landed()
  }
  if (app.phone) return
  await app.drag(from, [from[0] - 70, from[1] - 40], {button: 'right'}); await moved()
  await page.keyboard.down('Shift'); await app.drag(from, [from[0] - 70, from[1] - 40]); await page.keyboard.up('Shift'); await moved()
  // The arrow keys turn as well, once the picture is chosen.
  await page.locator('canvas').focus()
  await page.keyboard.press('ArrowLeft'); await app.landed()
  expect((await app.camera()).yaw).not.toBeCloseTo(still.yaw, 2)
})

// Where the middle of the model stands on the screen, and where the middle of the free part of the screen is.
const middle = app => app.look(() => { const {rig} = lab.viewer, {insets: {left, right, top, bottom}, width, height} = rig, {x, y} = rig.project(rig.subject.middle.clone()); return {x, y, free: [(left + width - right) / 2, (top + height - bottom) / 2], tall: rig.tall} })
const centred = async (app, where) => { await app.landed(); const {x, y, free} = await middle(app); expect(Math.hypot(x - free[0], y - free[1]), where).toBeLessThan(3) }

test('view: the model stays in the middle', async ({app}) => {
  const {page} = app, tabs = await page.getByRole('tablist', {name: 'View'}).boundingBox(), {tall} = await middle(app)
  await centred(app, 'at first')
  // In line with the tabs above it and the time below it.
  if (!app.phone) expect((await middle(app)).x).toBeCloseTo(tabs.x + tabs.width / 2, 0)
  const from = await app.beside()
  for (const [dx, dy] of [[-120, 30], [90, -70], [-60, 60], [150, 10]]) {
    await app.drag(from, [from[0] + dx, from[1] + dy], {steps: 6, wait: 8}); await centred(app, `turned by ${dx}, ${dy}`)
    // It stays as large as it is. Only the height one looks from can take a little more room.
    expect(Math.abs((await middle(app)).tall / tall - 1)).toBeLessThan(.03)
  }
  // In to a spot and all the way out again leads back to the whole model in the middle.
  const [id] = await app.look(() => lab.case.pair), spot = await app.on(id, .6), zoom = async out => {
    if (app.phone) await app.pinch(spot, out ? 110 : 40, out ? 40 : 110); else { await page.mouse.move(...spot); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, out ? 120 : -120); await page.waitForTimeout(30) } }
    await app.landed()
  }
  await zoom(false); expect((await middle(app)).tall).toBeLessThan(.62 * tall)
  // So near one works on the surface, and the view turns around what is in the middle of the picture.
  const aim = () => app.look(() => { const {rig} = lab.viewer, {insets: {left, right, top, bottom}, width, height} = rig; return [(left + width - right) / 2, (top + height - bottom) / 2] })
  const held = await app.look(([x, y]) => lab.viewer.pick(x, y, 0)?.point.toArray() ?? null, await aim())
  if (held) {
    await app.drag(from, [from[0] - 50, from[1] + 16], {steps: 6, wait: 8}); await app.landed()
    const [x, y] = await app.look(p => { const s = lab.viewer.rig.project(new lab.viewer.rig.target.constructor(...p)); return [s.x, s.y] }, held), [a, b] = await aim()
    expect(Math.hypot(x - a, y - b), 'what was in the middle').toBeLessThan(12)
  }
  for (let i = 0; i < 4; i++) await zoom(true)
  await centred(app, 'all the way out')
  await page.keyboard.press('f'); await centred(app, 'after Fit')
  const {inside, fills} = await app.framed(); expect(inside).toBe(1); expect(fills).toBeGreaterThan(.85)
})

test('view: the axis figure turns the model', async ({app}) => {
  const figure = app.page.getByRole('group', {name: 'Look from'}), {x, y, width, height} = await figure.boundingBox(), start = await app.camera()
  // Anywhere on it, also on a letter: a drag turns, a click looks from there.
  const ball = await figure.getByRole('button', {name: 'Crown', exact: true}).boundingBox()
  for (const from of [[x + width / 2, y + .8 * height], [ball.x + ball.width / 2, ball.y + ball.height / 2]]) {
    const before = await app.camera()
    await app.drag(from, [from[0] - 40, from[1] + 12], {steps: 8, wait: 12}); await app.landed()
    const now = await app.camera()
    expect(Math.abs(now.yaw - before.yaw)).toBeGreaterThan(.15); expect(Math.abs(now.tall / start.tall - 1)).toBeLessThan(.03)
    await centred(app, 'turned by the figure')
  }
  await figure.getByRole('button', {name: 'Crown', exact: true}).click(); await app.landed()
  expect(await app.look(() => lab.viewer.rig.facing())).toBe('crown')
})

test('view: zoom', async ({app}) => {
  const {page} = app, [id] = await app.look(() => lab.case.pair), spot = await app.on(id, .3), before = await app.camera()
  const held = await app.look(([x, y]) => lab.viewer.pick(x, y, 0).point.toArray(), spot)
  // What is under the pointer, or between two fingers, stays there.
  if (app.phone) await app.pinch(spot, 40, 110)
  else { await page.mouse.move(...spot); for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(30) } }
  await app.landed()
  const closer = await app.camera(), now = await app.look(p => { const s = lab.viewer.rig.project(new lab.viewer.rig.target.constructor(...p)); return [s.x, s.y] }, held)
  expect(closer.tall).toBeLessThan(before.tall * .8)
  expect(Math.hypot(now[0] - spot[0], now[1] - spot[1])).toBeLessThan(6)
  await page.keyboard.press('0'); await app.landed()
  for (const [key, smaller] of [['+', true], ['-', false]]) {
    const {tall} = await app.camera()
    await page.keyboard.press(key); await app.landed()
    expect((await app.camera()).tall < tall).toBe(smaller)
  }
  const {tall} = await app.camera()
  await app.menu('Zoom in'); await app.landed()
  expect((await app.camera()).tall).toBeLessThan(tall)
  // Twice on a spot goes there.
  await page.keyboard.press('0'); await app.landed()
  const at = await app.on(id, .3), wide = await app.camera()
  if (app.phone) { await app.tap(at); await page.waitForTimeout(90); await app.tap(at) } else await page.mouse.dblclick(...at)
  await app.landed()
  expect((await app.camera()).tall).toBeLessThan(wide.tall * .6)
})

test('view: fit', async ({app}) => {
  const {page} = app, before = await app.camera(), fit = page.getByRole('button', {name: 'Fit', exact: true})
  await expect(fit).toBeHidden()
  for (const how of [() => fit.click(), () => page.keyboard.press('f'), () => app.menu('Everything in view')]) {
    const from = await app.beside()
    if (app.phone) await app.pinch([195, 330], 40, 110); else { await page.mouse.move(...from); for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120) }
    await expect(fit).toBeVisible()
    await how(); await app.landed()
    await expect(fit).toBeHidden()
    expect((await app.camera()).tall / before.tall).toBeCloseTo(1, 1)
  }
})

test('view: layers', async ({app}) => {
  await show(app)
  const seen = () => app.look(() => { const {hair} = lab.viewer; return {layer: lab.state.layer, guides: hair.guides.visible, cores: hair.locs.some(l => l.shown?.core.visible), hairs: hair.locs.some(l => l.shown?.parts.some(p => p.object.visible))} })
  const fit = async () => { await app.page.keyboard.press('f'); await app.landed(); return (await app.camera()).tall }, whole = await fit()
  await app.press('Roots'); await app.finished()
  expect(await seen()).toEqual({layer: 'roots', guides: false, cores: false, hairs: true})
  // Root hairs alone are much shorter than the locs, so the view comes closer.
  expect(await fit() / whole).toBeLessThan(.7)
  await app.press('Guides'); await app.finished()
  expect(await seen()).toEqual({layer: 'guides', guides: true, cores: false, hairs: false})
  await app.press('Hair'); await app.finished()
  expect(await seen()).toEqual({layer: 'hair', guides: false, cores: true, hairs: true})
  await app.menu('Show the guides')
  expect((await seen()).layer).toBe('guides')
  // Single hairs of a square have no guides, so the Scalp shows its hair. Back at the locs the guides are there again.
  const layer = () => app.look(() => lab.viewer.layer), view = name => app.page.getByRole('tab', {name}).click()
  await view('Scalp'); await app.finished(); expect(await layer()).toBe('hair')
  await expect(app.card.getByRole('group', {name: 'Layer'}).getByRole('button')).toHaveCount(2)
  await expect(app.button('Hair')).toHaveAttribute('aria-pressed', 'true')
  await view('Two locs'); await app.finished(); expect(await layer()).toBe('guides')
})

test('view: longer hair stays in the picture', async ({app}) => {
  const {page} = app, fit = page.getByRole('button', {name: 'Fit', exact: true}), middle = app.phone ? [195, 330] : await app.beside()
  const zoom = async out => {
    if (app.phone) await app.pinch(middle, out ? 70 : 30, out ? 56 : 90)
    else { await page.mouse.move(...middle); await page.mouse.wheel(0, out ? 130 : -420) }
    await app.landed()
  }
  await app.landed()
  // Further away, by hand: LocLab no longer chooses the view itself, but the locs are in it as a whole.
  for (let i = 0; i < 3; i++) await zoom(true)
  await expect(fit).toBeVisible(); expect((await app.framed()).inside).toBe(1)
  await app.given({ageDays: 365}); await app.landed()
  expect((await app.framed()).inside, 'after a year').toBe(1)
  // Someone who looks at one spot from near by stays there.
  await zoom(false); await zoom(false); await app.landed()
  const near = await app.camera(); expect((await app.framed()).inside).toBeLessThan(1)
  await app.given({ageDays: 400}); await app.landed()
  expect((await app.camera()).tall).toBeCloseTo(near.tall, 3); await expect(fit).toBeVisible()
})

// A card that opens moves the model aside. Hair that changed in that moment was fitted to the old place.
test('view: a change right after a card was opened', async ({app}) => {
  const {page} = app
  for (const open of [true, false]) {
    if (open) await app.openCard('Hair'); else await page.keyboard.press('Escape')
    await app.look(() => lab.randomize()); await app.still(); await app.landed()
    const {inside, fills} = await app.framed(); expect(inside, open ? 'with the card' : 'without it').toBe(1); expect(fills).toBeGreaterThan(.8)
  }
  await page.getByRole('tab', {name: 'Scalp'}).click(); await app.still(); await app.landed()
  await app.openCard('Head'); await app.given({'square.side': 40}); await app.landed()
  const {inside, fills} = await app.framed(); expect(inside, 'a larger square').toBe(1); expect(fills).toBeGreaterThan(.8)
})

// On the head two neighbours can stand one behind the other. Here one looks at both of them.
test('view: two locs beside each other', async ({app}) => {
  const seen = () => app.look(() => lab.case.pair.map(id => {
    const {live} = lab.viewer.hair.find(id)
    let n = 0, all = 0
    for (let i = Math.round(live.length / 3 * .25); i < live.length / 3 * .9; i++) { const {x, y} = lab.viewer.locate(live.subarray(3 * i, 3 * i + 3)); all++; if (lab.viewer.pick(x, y, 0)?.id === id) n++ }
    return n / all
  }))
  for (const id of ['L01.01', 'L01.02', 'R03.02', 'L04.05']) {
    await app.look(id => lab.goToLoc(id), id); await app.still(); await app.landed()
    expect(await app.look(() => [lab.case.selected, lab.case.pair.includes(lab.case.selected)])).toEqual([id, true])
    for (const share of await seen()) expect(share, `how much of each is seen after "Go to ${id}"`).toBeGreaterThan(.8)
    expect((await app.framed()).inside, id).toBe(1)
  }
})

// In a staggered parting the columns stand half a row apart. Cut along the edges of both root areas, the scalp looked broken in two.
test('view: two locs on one piece of scalp', async ({app}) => {
  for (const pattern of [0, 1, 2]) {
    await app.given({pattern, count: 40})
    for (const id of ['L01.03', 'R02.02']) {
      await app.look(id => lab.goToLoc(id), id); await app.still(); await app.finished()
      const found = await app.look(() => {
        const {patch, strands} = lab.viewer, skins = patch.group.children.filter(o => o.name === 'Skin'), at = skins[0].geometry.getAttribute('uv'), ends = values => [Math.min(...values), Math.max(...values)]
        const off = [0, 1].flatMap(k => { const piece = ends(Array.from({length: at.count}, (_, i) => at.getComponent(i, k))), areas = ends(strands.rows.flatMap(({box}) => [-1, 1].map(side => box[k] + side * Math.abs(box[k + 2]) / 2))); return piece.map((v, i) => Math.abs(v - areas[i])) })
        return {pieces: skins.length, names: patch.labels.length, off: Math.max(...off)}
      })
      expect(found.pieces, `${id}, parting ${pattern}`).toBe(1); expect(found.names).toBe(1)
      expect(found.off, 'the piece ends where the root areas end').toBeLessThan(1e-4)
    }
  }
})

// Roots that nobody separates grow into a mat beside the locs. How wide it is shows only when
// its hairs are drawn, and then the view makes room for it.
test('view: a mat is in the picture too', async ({app}) => {
  test.slow()
  await app.given({'hair.on': true, ageDays: 365}); await app.landed()
  const wide = () => app.look(() => { const points = lab.viewer.points('roots'), x = [], y = []; for (let i = 0; i < points.length; i += 3) { x.push(points[i]); y.push(points[i + 1]) } return Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) })
  const kept = await wide()
  await app.given({'hair.retwistEvery': 0, 'hair.separateBy': 0}, 80_000)
  expect(await wide(), 'wider than with retwists').toBeGreaterThan(kept * 1.05)
  const {inside, fills} = await app.framed()
  expect(inside).toBe(1); expect(fills).toBeGreaterThan(.7)
})

test('view: switches', async ({app}) => {
  await show(app)
  const {page} = app, flip = name => app.card.getByRole('switch', {name}), scale = page.getByRole('img', {name: /^Scale: the line is \d+ mm long/})
  const picture = async () => { await app.finished(); return page.screenshot({clip: app.phone ? {x: 60, y: 130, width: 270, height: 180} : {x: 560, y: 180, width: 560, height: 480}}) }
  await expect(scale).toBeHidden()
  // Each of them changes the picture, and changes it back.
  for (const [name, state, on] of [['Only simulated hairs', 'felt', false], ['Shadows', 'shadows', false], ['No perspective', 'flat', true]]) {
    const before = await picture()
    await flip(name).click()
    expect(await app.look(key => lab.state[key], state)).toBe(on)
    expect((await picture()).equals(before), name).toBe(false)
    if (name === 'No perspective') { await expect(scale).toBeVisible(); expect(await app.look(() => lab.viewer.rig.camera.fov)).toBeLessThan(5) }
    await flip(name).click()
  }
  // There is no floor under two locs, so nothing promises lines on it.
  await expect(flip('Scale and floor grid')).toHaveCount(0)
  await flip('Scale').click()
  await expect(scale).toBeVisible()
  await flip('Scale').click()
  await expect(scale).toBeHidden()
  await app.menu('Shadows: turn off')
  expect(await app.look(() => lab.state.shadows)).toBe(false)
})

test('view: light', async ({app}) => {
  await show(app)
  const {page} = app, light = name => app.card.getByRole('group', {name: 'Light'}).getByRole('button', {name, exact: true})
  const picture = async () => { await app.finished(); return page.screenshot({clip: app.phone ? {x: 60, y: 130, width: 270, height: 180} : {x: 560, y: 180, width: 560, height: 480}}) }
  const lamp = () => app.look(() => { const {position, target} = lab.viewer.lights.key; return position.clone().sub(target.position).normalize().toArray() })
  const all = [await picture()]
  for (const [name, id] of [['Window', 'window'], ['Sun', 'sun'], ['Flash', 'flash']]) {
    await light(name).click()
    await expect(light(name)).toHaveAttribute('aria-pressed', 'true')
    expect(await app.look(() => lab.state.light)).toBe(id)
    const now = await picture()
    expect(all.some(p => p.equals(now)), `${name} looks like another light`).toBe(false)
    all.push(now)
  }
  // Back in the studio nothing is left of the others.
  await light('Studio').click()
  expect((await picture()).equals(all[0])).toBe(true)
  // The lamp of the camera goes up with it, the sun stays where it is.
  await app.menu('Light: flash', 'flash'); await page.keyboard.press('2'); await app.finished()
  expect((await lamp())[2]).toBeGreaterThan(.95)
  await app.menu('Light: sun', 'sun'); await app.finished()
  const above = await lamp()
  await page.keyboard.press('0'); await app.finished()
  expect((await lamp())[2]).toBeCloseTo(above[2], 3)
})

test('view: only the picture', async ({app}) => {
  await app.openCard('Hair')
  const {page} = app, rail = page.getByRole('navigation', {name: 'Settings'})
  if (app.phone) { await show(app); await app.button('Hide all panels', false).click() } else await page.keyboard.press('m')
  await expect(rail).toBeHidden(); await expect(app.card).toBeHidden()
  // Nothing lies over the picture, and what it shows is whole and in the middle. The pressed button takes a moment to fade.
  await expect.poll(() => app.controls()).toEqual([])
  const {inside, fills} = await app.framed()
  expect(inside).toBe(1); expect(fills).toBeGreaterThan(.85)
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, {timeout: 8000})
  expect(await app.free()).toBe(1)
  // It can still be turned. A tap brings everything back and does nothing else.
  const before = await app.camera(), from = await app.beside()
  await app.drag(from, [from[0] - 80, from[1] + 24]); await app.landed()
  expect(Math.abs((await app.camera()).yaw - before.yaw)).toBeGreaterThan(.1)
  await expect(rail).toBeHidden()
  const [id] = await app.look(() => lab.case.pair)
  await app.tap(await app.on(id, .5))
  await expect(rail).toBeVisible(); await expect(app.card).toBeVisible()
  expect(await app.look(() => lab.case.selected ?? '')).toBe('')
  if (app.phone) return
  await page.keyboard.press('m'); await expect(rail).toBeHidden()
  await page.keyboard.press('Escape'); await expect(rail).toBeVisible()
  await expect(app.card).toHaveAttribute('aria-label', 'Hair')
})
