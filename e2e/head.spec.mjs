// The Head card: its shape, the scalp, and where to look.
import {expect, setting, test} from './app.mjs'

test('head: shape', async ({app}) => {
  await app.page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await app.openCard('Head')
  for (const key of ['width', 'depth']) await app.use(key)
  const seed = await app.value('seed')
  await app.button('Copy the number').click()
  await expect.poll(() => app.page.evaluate(() => navigator.clipboard.readText())).toBe(String(seed))
})

// The number that was copied can be typed in again, in every view.
test('head: its number', async ({app}) => {
  const first = await app.value('seed')
  for (const [view, number] of [['Two locs', 4242], ['Scalp', 777]]) {
    await app.page.getByRole('tab', {name: view}).click(); await app.still(); await app.openCard('Head')
    const field = app.card.getByRole('spinbutton', {name: 'Number of the head'}), before = await app.values()
    await expect(field).toHaveValue(String(before.seed)); await field.fill(String(number)); await field.press('Enter')
    await expect.poll(() => app.value('seed')).toBe(number); await expect(field).toHaveValue(String(number))
    const after = await app.values(); expect(Object.keys(after).filter(key => after[key] !== before[key])).toEqual(['seed'])
    await app.told(`Head ${number} is on screen.`).getByRole('button', {name: 'Undo'}).click(); await expect.poll(() => app.value('seed')).toBe(before.seed); await app.still()
  }
  expect(await app.value('seed')).toBe(first)
})

test('head: where to look', async ({app}) => {
  const {page} = app, start = await app.look(() => lab.case.pair)
  await app.openCard('Head')
  const crown = app.button('Choose the two locs at the crown')
  await expect(crown).toBeDisabled()
  // Another neighbour first, then back to the usual two.
  await app.menu(start[0])
  await page.getByRole('group', {name: 'Loc ' + start[0]}).getByRole('button', {name: 'Details'}).click()
  await app.card.getByRole('combobox', {name: 'Neighbour'}).click()
  await page.getByRole('option').filter({hasNotText: start[1]}).first().click(); await app.still()
  expect(await app.look(() => lab.case.pair)).not.toEqual(start)
  await app.openCard('Head'); await crown.click()
  await expect.poll(() => app.look(() => lab.case.pair)).toEqual(start)
})

// One test for each fold of the scalp, so that they can run side by side.
for (const title of ['Skin and soft tissue', 'Hair roots', 'Single hairs', 'Look of the skin']) {
  test('head: ' + title.toLowerCase(), async ({app}) => {
    await app.openCard('Head')
    const keys = await app.keysIn(await app.unfold(title))
    expect(keys.length).toBeGreaterThan(3)
    for (const key of keys) await app.use(key)
  })
}

test('head: the skin changes while the hand moves', async ({app}) => {
  const {page} = app, key = 'scalp.skinTone'
  await app.openCard('Head'); await app.unfold('Look of the skin')
  await app.row(key).scrollIntoViewIfNeeded()
  await app.finished()
  const picture = () => page.locator('canvas').screenshot()
  const before = await picture(), now = await app.value(key)
  const thumb = await app.row(key).locator('[data-slot="slider-thumb"]').boundingBox(), track = await app.row(key).locator('[data-slot="slider-track"]').boundingBox(), y = track.y + track.height / 2
  await app.drag([thumb.x + thumb.width / 2, y], [track.x + track.width * .15, y], async () => {
    await expect.poll(async () => (await picture()).equals(before), 'the picture is the same while the slider is held').toBe(false)
    expect(await app.value(key)).toBe(now)
  })
  await expect.poll(() => app.value(key)).toBeLessThan(now)
  await page.getByRole('button', {name: 'Undo', exact: true}).first().click()
  await expect.poll(() => app.value(key)).toBe(now)
})

test('head: every setting says where it comes from', async ({app}) => {
  await app.openCard('Head'); await app.unfold('Skin and soft tissue')
  const [key] = await app.keysIn(app.card.getByRole('region', {name: 'Skin and soft tissue'})), {label, help, source} = setting[key]
  await app.row(key).getByRole('button', {name: label, exact: true}).click()
  const box = app.page.locator('[data-slot="popover-content"]')
  await expect(box).toContainText(help.slice(0, 30))
  // The first sentence stands alone. What follows it, and the source, wait behind “More”.
  await box.getByRole('button', {name: 'More about ' + label}).click()
  await expect(box).toContainText(source.slice(0, 20))
})

// Whoever makes the hair wet looks for it in the picture.
test('head: wet hair looks dry', async ({app}) => {
  await app.look(() => lab.showSetting('scalp.wetness', 'head')); const row = app.row('scalp.wetness'), note = app.card.getByText('Wet hair looks dry in the picture. Only its weight and its softness count.')
  await expect(row).toBeVisible(); await expect(note).toHaveCount(0)
  await app.slide('scalp.wetness', .6); await expect(note).toBeInViewport({ratio: .9}); await app.still()
  await row.getByRole('button', {name: /^Reset/}).click(); await app.still(); await expect(note).toHaveCount(0)
})

test('head: a setting is found by its name', async ({app}) => {
  // The search opens the card, unfolds the group and lights the setting up.
  const key = 'scalp.skinTension'
  await app.menu(setting[key].label)
  await expect(app.row(key)).toBeVisible()
  await expect(app.row(key)).toBeInViewport()
})
