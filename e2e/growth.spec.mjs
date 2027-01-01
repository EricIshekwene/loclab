// Time, care, and how the hair grows.
import {expect, setting, test} from './app.mjs'

const day = app => app.value('ageDays')
const at = (app, wanted) => expect.poll(() => day(app)).toBe(wanted)
const card = app => app.page.getByRole('region', {name: 'Time', exact: true})
const track = async app => { const line = await card(app).locator('.touch-none > div').boundingBox(), thumb = await card(app).locator('.touch-none [data-index]').boundingBox(); return {thumb: [thumb.x + thumb.width / 2, thumb.y + thumb.height / 2], to: share => [line.x + share * line.width, line.y + line.height / 2]} }
const exactly = async (app, amount, unit) => {
  await card(app).getByRole('button', {name: /Type an exact time|^Day/}).click()
  const box = app.page.getByRole('dialog', {name: 'Go to an exact time'})
  if (unit) { await box.getByRole('combobox', {name: 'Unit'}).click(); await app.page.getByRole('option', {name: unit}).click() }
  await box.getByRole('spinbutton', {name: 'Time'}).fill(String(amount))
  return box
}

test('growth: time', async ({app}) => {
  const {page} = app, title = card(app).getByRole('button', {name: /^Day/})
  // Drag through time. The locs follow before the hand lets go.
  const line = await track(app), roots = () => app.look(() => lab.viewer.hair.locs[0].info.length), short = await roots(), half = await app.look(() => lab.state.span) / 2
  await app.drag(line.thumb, line.to(.5), async () => {
    await expect.poll(async () => Math.abs(Number((await title.getAttribute('aria-label')).match(/\d+/)[0]) - half)).toBeLessThan(5)
    await expect.poll(roots).toBeGreaterThan(short + 10)
    expect(await day(app)).toBe(0)
  })
  await expect.poll(async () => Math.abs(await day(app) - half)).toBeLessThan(5); await app.still()

  // Type a time.
  let box = await exactly(app, 90)
  await page.keyboard.press('Enter'); await at(app, 90); await app.still()
  box = await exactly(app, 10, 'weeks')
  await expect(box).toContainText('Day 70')
  await box.getByRole('button', {name: 'Go', exact: true}).click(); await at(app, 70); await expect(box).toBeHidden(); await app.still()
  box = await exactly(app, 2, 'years')
  await box.getByRole('button', {name: 'Go', exact: true}).click(); await expect.poll(() => day(app)).toBeGreaterThan(729); await app.still()
  // The track grew with it.
  expect(await app.look(() => lab.state.span)).toBeGreaterThan(730)
  box = await exactly(app, -3)
  await expect(box.getByRole('alert')).toBeVisible()
  await expect(box.getByRole('button', {name: 'Go', exact: true})).toBeDisabled()
  // The first click counts, although the field has something to say about its number when it is left.
  await box.getByRole('button', {name: 'Start', exact: true}).click(); await at(app, 0)
  await page.keyboard.press('Escape'); await expect(box).toBeHidden()
})

test('growth: the length of today', async ({app}) => {
  // The track has a name at both ends.
  const names = await card(app).locator('.touch-none').locator('xpath=ancestor::*[2]').locator('[aria-hidden] > span').allInnerTexts()
  expect(names[0]).toBe('0'); expect(names.at(-1)).toBe('1 y')
  test.skip(app.phone, 'a phone has no room for the line under the logo')
  const line = app.page.getByText(/^\d+ locs · about \d+ mm long today$/), read = async () => Number(/about (\d+) mm/.exec(await line.innerText())[1])
  const mean = () => app.look(() => { const {locs} = lab.viewer.hair; return Math.round(locs.reduce((sum, l) => sum + l.info.length, 0) / locs.length) })
  const start = await read(); expect(start).toBe(await mean()); await expect(line).toHaveText(/^2 locs/)
  // It counts along while time is dragged, and says the same when the hand lets go.
  const way = await track(app)
  await app.drag(way.thumb, way.to(.8), () => expect.poll(read).toBeGreaterThan(start + 20))
  await app.still(); expect(await read()).toBe(await mean()); expect(await read()).toBeGreaterThan(start + 20)
  // A shorter loc reads shorter at once.
  await app.openCard('Hair'); await app.type('length', 60); expect(await read()).toBe(await mean())
})

test('growth: let it run', async ({app}) => {
  const {page} = app, shown = () => app.look(() => Number(lab.state.draft.ageDays ?? lab.case.settings.ageDays))
  await card(app).getByRole('button', {name: 'Grow'}).click()
  await expect.poll(shown).toBeGreaterThan(20)
  await card(app).getByRole('button', {name: 'Stop'}).click(); await app.still()
  const stopped = await day(app)
  expect(stopped).toBeGreaterThan(20); expect(stopped).toBeLessThan(365)
  await page.evaluate(() => document.activeElement.blur())
  await page.keyboard.press('Space')
  await expect.poll(shown).toBeGreaterThan(stopped + 10)
  await page.keyboard.press('Escape'); await app.still()
  expect(await day(app)).toBeGreaterThan(stopped + 5)
  await expect(card(app).getByRole('button', {name: 'Grow'})).toBeVisible()
  // By keyboard on the track, and a longer track.
  const now = await day(app)
  await card(app).getByRole('slider', {name: 'Time'}).focus()
  await page.keyboard.press('ArrowRight'); await at(app, now + 1)
  if (app.phone) return
  const span = await app.look(() => lab.state.span)
  await card(app).getByRole('button', {name: 'Longer track'}).click()
  expect(await app.look(() => lab.state.span)).toBeGreaterThan(span)
})

// Older locs know one retwist and one separation. Grown ones: care.spec.mjs.
test('growth: care', async ({app}) => {
  const {page} = app, plan = async name => {
    await app.button('Add care on a certain day').click()
    await app.card.getByRole('group', {name: 'What is done'}).getByRole('button', {name, exact: true}).click()
    return app.card.getByRole('form', {name: 'Add: ' + name.toLowerCase()})
  }
  await app.openCard('Growth')
  for (const [name, key] of [['Retwist', 'serviceDay'], ['Separate roots', 'separationDay']]) {
    await expect(app.card).toContainText('Nothing is done to the hair.')
    const form = await plan(name)
    // Nothing happens before it is added.
    expect(await app.value(key)).toBeLessThan(0)
    await form.getByRole('spinbutton', {name: 'On day'}).fill('30'); await page.keyboard.press('Enter')
    await expect.poll(() => app.value(key)).toBe(30)
    // In the list of the card.
    await app.card.getByRole('button', {name: new RegExp(`^${name}\\s*Day 30`)}).click()
    const field = app.card.getByRole('spinbutton', {name: 'On day'})
    await field.fill('45'); await field.press('Enter')
    await expect.poll(() => app.value(key)).toBe(45)
    await app.card.getByRole('button', {name: new RegExp(`^${name}\\s*Day 45`)}).click()
    // And as a mark on the track.
    await card(app).getByRole('button', {name: `${name} on day 45`}).click()
    const box = page.getByRole('dialog', {name})
    await box.getByRole('spinbutton', {name: 'On day'}).fill('60'); await page.keyboard.press('Enter')
    await expect.poll(() => app.value(key)).toBe(60)
    if (key === 'serviceDay') {
      await box.locator('[data-setting="capture"]').getByRole('spinbutton').fill('50'); await page.keyboard.press('Enter')
      await expect.poll(() => app.value('capture')).toBe(.5)
    }
    await box.getByRole('button', {name: `Remove ${name.toLowerCase()} on day 60`}).click()
    await expect.poll(() => app.value(key)).toBeLessThan(0)
    await expect(card(app).getByRole('button', {name: new RegExp(`^${name} on day`)})).toBeHidden()
  }
  // On the day on screen, from the menu. Each of the two can be there once.
  await exactly(app, 120); await page.keyboard.press('Enter'); await at(app, 120); await app.still()
  await app.menu('Retwist on a certain day…', 'retwist')
  await app.card.getByRole('form').getByRole('button', {name: 'Add', exact: true}).click()
  await expect.poll(() => app.value('serviceDay')).toBe(120)
  await app.button('Add care on a certain day').click()
  await expect(app.card.getByRole('group', {name: 'What is done'}).getByRole('button')).toHaveText(['', 'Separate roots', 'Turn on “Real hairs only”'])
  await app.button('Add nothing').click()
  await app.told('Retwist on day 120. The day is on the time track.').getByRole('button', {name: 'Undo'}).click()
  await expect.poll(() => app.value('serviceDay')).toBeLessThan(0)
})

test('growth: speed', async ({app}) => {
  await app.openCard('Growth')
  await app.choose('Rate from a study', /South Africa/)
  await expect.poll(() => app.value('rate')).not.toBe(await app.usual('rate'))
  for (const key of ['rate', 'idlePct', 'fibreDensity']) await app.use(key)
})

test('growth: switches', async ({app}) => {
  await app.openCard('Growth')
  const fold = await app.unfold('Locking and loosening'), keys = await fold.locator('[data-setting]:has([role=switch])').evaluateAll(rows => rows.map(r => r.dataset.setting))
  expect(keys.length).toBeGreaterThan(4)
  for (const key of keys) {
    const flip = app.row(key).getByRole('switch'), before = await flip.getAttribute('aria-checked') === 'true'
    if (await flip.isDisabled()) continue
    for (const on of [!before, before]) { await app.toggle(key, on); await expect.poll(() => app.value(key)).toBe(on) }
  }
  for (const key of await app.keysIn(fold)) await app.use(key)
})

test('growth: differences', async ({app}) => {
  await app.openCard('Growth')
  const fold = await app.unfold('Differences between hairs and locs')
  for (const key of await app.keysIn(fold)) await app.use(key)
  const before = await app.values()
  await app.press('Let the same head grow differently')
  const after = await app.values()
  expect(Object.keys(after).filter(key => after[key] !== before[key])).toEqual(['productionKey'])
  await app.told('The same head').getByRole('button', {name: 'Undo'}).click()
  await expect.poll(() => app.value('productionKey')).toBe(before.productionKey)
})

test('growth: what has grown', async ({app}) => {
  const {page} = app
  await exactly(app, 365); await page.keyboard.press('Enter'); await at(app, 365); await app.still()
  await app.openCard('Growth')
  await expect(app.card).toContainText('on day 365')
  const fold = await app.unfold('What has grown')
  await expect(fold.getByRole('img')).toBeVisible()
  await expect(fold).toContainText('Root hairs in both locs')
  // The numbers are those of the simulator.
  const row = await app.look(() => lab.case.growth.find(g => g.id === lab.case.pair[0]))
  await expect(fold).toContainText(row.length.toFixed(1)); await expect(fold).toContainText(row.loose.toFixed(1))
  const {name, json} = await app.file(() => app.button('Save the growth of every hair').click())
  expect(name).toBe(`LocLab-growth-${await app.value('seed')}-day-365.json`)
  expect(json.version).toBe('LocLab.Growth.1')
  const studies = await app.unfold('Compare with studies')
  await expect(studies.getByRole('row')).toHaveCount(await studies.getByRole('rowheader').count() + 1)
  expect(await studies.getByRole('rowheader').count()).toBeGreaterThan(2)
  // Pairs that hold each other at the root.
  const locking = await app.unfold('Locking and loosening'), pairs = locking.getByRole('combobox', {name: 'Pairs that hold each other'})
  if (await pairs.isVisible()) { await locking.getByRole('button', {name: 'Look at it'}).click(); await app.landed(); expect(await app.look(() => lab.case.selected)).not.toBe('') }
  // Another loc, another row.
  const other = await app.look(() => lab.case.pair[1])
  await app.menu(other)
  await expect(app.card).toContainText(`Loc ${other} on day 365`)
})
