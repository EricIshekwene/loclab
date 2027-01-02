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
  const line = await track(app), roots = () => app.look(() => { const {live} = lab.viewer.hair.locs[0]; let long = 0; for (let i = 3; i < live.length; i += 3) long += Math.hypot(live[i] - live[i - 3], live[i + 1] - live[i - 2], live[i + 2] - live[i - 1]); return long }), short = await roots(), half = await app.look(() => lab.state.span) / 2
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
  // The unit can be typed as well.
  box = await exactly(app, '4 weeks'); await expect(box).toContainText('Day 28'); await expect(box.getByRole('combobox', {name: 'Unit'})).toContainText('weeks')
  await page.keyboard.press('Enter'); await at(app, 28); await app.still()
  // The short ways name whole days as days.
  box = await exactly(app, 90); await expect(box.getByRole('button', {name: '52 days', exact: true})).toBeVisible()
  await box.getByRole('button', {name: '25 days', exact: true}).click(); await at(app, 25); await app.still()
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

test('growth: time while physics is on', async ({app}) => {
  // A loc is still swinging when somebody takes the slider. The look ahead stays until the hand lets go, and time waits for it.
  await app.physics(true)
  const [x, y] = await app.on('L01.06', .7), end = () => app.look(() => { const {live} = lab.viewer.hair.locs[0]; return [...live.slice(-3)] }), still = await end()
  await app.drag([x, y], [x - 120, y - 30], {wait: 30}, () => app.page.waitForTimeout(400))
  const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), swings = await end()
  expect(apart(swings, still)).toBeGreaterThan(5)
  const line = await track(app)
  await app.drag(line.thumb, line.to(.4), async () => {
    await expect.poll(() => app.look(() => lab.state.draft.ageDays > 100 && !lab.client.waiting.size)).toBe(true)
    const shown = await end()
    for (let i = 0; i < 6; i++) { await app.page.waitForTimeout(120); expect(apart(await end(), shown)).toBeLessThan(.01) }
  })
  await expect.poll(() => day(app)).toBeGreaterThan(100); await app.still()
  // Physics stays on with the new hair, and goes off when somebody switches it off.
  expect(await app.look(() => [lab.state.physics, lab.case.playing])).toEqual([true, true])
  await app.page.keyboard.press('Control+z'); await at(app, 0); await app.still()
  expect(await app.look(() => lab.state.physics)).toBe(true)
  await app.physics(false)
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
  await app.watchGrowth()
  await expect.poll(shown).toBeGreaterThan(20)
  await page.getByRole('status').getByRole('button', {name: 'Stop'}).click(); await app.still()
  const stopped = await day(app)
  expect(stopped).toBeGreaterThan(20); expect(stopped).toBeLessThan(365)
  // The round button is not for time: it stops the growth, and that is all it does then.
  await app.menu('Watch the hair grow')
  await expect.poll(shown).toBeGreaterThan(stopped + 10)
  await page.keyboard.press('Escape'); await app.still()
  expect(await day(app)).toBeGreaterThan(stopped + 5); expect(await app.look(() => [lab.state.growing, lab.state.physics])).toEqual([false, false])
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
// After a long way the hairs of both locs are laid around each other. That takes seconds, and it
// is done in short parts, so LocLab answers meanwhile, and a newer day does not wait for it. The
// hair of each loc itself is made in one piece before that, the first two tenths of the way.
// A day that was shown before is known at once, so this is one that no other test here goes to.
test('growth: hairs that meet', async ({app}) => {
  const {page} = app, grow = days => app.look(days => { void lab.apply({ageDays: days}) }, days), meeting = () => app.look(() => lab.state.meeting !== null && lab.state.making?.step === 'work')
  // The new day is there, and the hairs of both locs find their way around each other. They are shown when that is done.
  await grow(713); await page.waitForFunction(() => lab.state.meeting > .2 && Number(lab.case.settings.ageDays) === 713 && lab.state.making?.step === 'work', null, {polling: 20, timeout: 40_000})
  await expect(app.loader).toContainText('Growing to day 713'); await expect(app.loader).toContainText('Moving apart hairs that overlap')
  const waits = await app.look(async () => {
    const waits = []
    while (waits.length < 5) { const asked = performance.now(); await lab.ask('growthOf', lab.case.pair[0]); waits.push(performance.now() - asked) }
    return waits
  })
  expect(await meeting(), 'the hairs still meet').toBe(true); expect(Math.max(...waits), waits.map(Math.round).join(' ')).toBeLessThan(600)
  const asked = Date.now()
  await grow(30); await expect.poll(() => day(app)).toBe(30)
  expect(Date.now() - asked).toBeLessThan(4000)
  await app.still()
})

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
    // Enter only takes the day. The button adds the care.
    await form.getByRole('spinbutton', {name: 'On day'}).fill('30'); await page.keyboard.press('Enter'); expect(await app.value(key)).toBeLessThan(0)
    await form.getByRole('button', {name: 'Add', exact: true}).click()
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
  await expect(app.card.getByRole('group', {name: 'What is done'}).getByRole('button')).toHaveText(['', 'Separate roots', 'Change to real hairs'])
  await app.button('Add nothing').click()
  await app.told('Retwist on day 120. The day is on the time track.').getByRole('button', {name: 'Undo'}).click()
  await expect.poll(() => app.value('serviceDay')).toBeLessThan(0)
})

test('growth: speed', async ({app}) => {
  await app.openCard('Growth')
  await app.choose('Speed from a study', /South Africa/)
  await expect.poll(() => app.value('rate')).not.toBe(await app.usual('rate'))
  for (const key of ['rate', 'idlePct', 'fibreDensity']) await app.use(key)
})

// Whatever Randomize changes on this card can be locked here, under the same name and with the same lock in every view.
test('growth: locks', async ({app}) => {
  const {page} = app, lock = key => app.row(key).getByRole('button', {name: /^Lock/}), before = await app.values()
  await app.openCard('Growth')
  await expect(app.row('rate')).toContainText('Growth speed')
  await lock('rate').click(); await expect(lock('rate')).toHaveAttribute('aria-pressed', 'true')
  await app.look(() => { lab.anyHead = () => 11 }); await page.getByRole('button', {name: 'Randomize'}).click(); await app.still()
  const other = await app.values()
  expect(other.rate).toBe(before.rate); expect(other.fibreDensity).not.toBe(before.fibreDensity)
  // Without the lock it changes too, and nothing else on the card does.
  await page.keyboard.press('Control+z'); await app.still(); await lock('rate').click()
  await page.getByRole('button', {name: 'Randomize'}).click(); await app.still()
  const free = await app.values(); expect(free.rate).not.toBe(before.rate)
  for (const key of await app.keysIn(app.card)) if (!['rate', 'fibreDensity'].includes(key)) { expect(free[key], key).toBe(before[key]); await expect(lock(key), key).toHaveCount(0) }
  await page.keyboard.press('Control+z'); await app.still()
})

// The Growth card says how many hairs rest. Another number in the Head card once said something else about the same hairs.
test('growth: one number for resting hairs', async ({app}) => {
  const {page} = app, roots = async () => { await app.openCard('Head'); return app.unfold('Hair roots') }, row = name => app.card.locator(`[data-setting="${name}"]`)
  const part = await roots()
  await expect(row('scalp.readyShare')).toHaveCount(1); await expect(row('scalp.restingShare')).toHaveCount(0)
  await part.getByRole('button', {name: 'Show it'}).click()
  await expect(app.card).toHaveAttribute('aria-label', 'Growth'); await expect(row('idlePct')).toBeInViewport()
  // Without a clock for every hair the scalp decides, and shows its number.
  await app.given({cycling: false}); await roots(); await expect(row('scalp.restingShare')).toHaveCount(1)
  // The menu knows only what is there.
  const entries = async () => { await page.getByRole('button', {name: /^LocLab/}).click(); await page.getByPlaceholder('What do you want to do?').fill('Resting hairs'); await expect(page.getByRole('option', {name: /^Resting hairs/}).first()).toBeVisible(); const n = await page.getByRole('option', {name: /^Resting hairs/}).count(); await page.keyboard.press('Escape'); await expect(page.getByPlaceholder('What do you want to do?')).toBeHidden(); return n }
  expect(await entries()).toBe(2)
  await app.given({cycling: true}); expect(await entries()).toBe(1)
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
  await expect(fold).toContainText('Root hairs in both locs'); await expect(fold).toContainText('New hair, along the hair')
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
