// The Hair card, another head by chance, and the way back.
import {alone, expect, patterns, stageDiameters, stageLengths, stages, test} from './app.mjs'

const lengths = app => app.look(() => lab.viewer.hair.locs.map(l => l.info.length))
const some = app => app.look(() => { const {stage, length, diameter, seed} = lab.case.settings; return {stage, length, diameter, seed} })

const shape = app => app.look(() => { const {stage, length, diameter} = lab.case.settings; return [stage, length, diameter] })
test('hair: stage', async ({app}) => {
  await app.openCard('Hair')
  const group = app.card.getByRole('group', {name: 'Stage of the locs'})
  for (const [i, name] of [...stages.entries()].reverse()) {
    await group.getByRole('button', {name}).click()
    await expect.poll(() => shape(app)).toEqual([i, stageLengths[i], stageDiameters[i]])
    await expect(group.getByRole('button', {name})).toHaveAttribute('aria-pressed', 'true')
  }
  // What is locked stays as it is, and the message says so.
  await app.button('Lock thickness').click(); await expect.poll(() => app.look(() => lab.case.locks)).toContain('diameter')
  await group.getByRole('button', {name: stages[2]}).click(); await expect(app.told(`Thickness is locked, so it stays at ${stageDiameters[0]} mm.`)).toBeVisible()
  await expect.poll(() => shape(app)).toEqual([2, stageLengths[2], stageDiameters[0]])
  await app.button('Lock thickness').click(); await group.getByRole('button', {name: stages[0]}).click(); await expect.poll(() => shape(app)).toEqual([0, stageLengths[0], stageDiameters[0]])
  const lock = app.button('Lock stage')
  await lock.click(); await expect(lock).toHaveAttribute('aria-pressed', 'true')
  await app.page.getByRole('button', {name: 'Randomize'}).click(); await app.still()
  expect(await app.value('stage')).toBe(0)
})

test('hair: sliders', async ({app}) => {
  await app.openCard('Hair')
  for (const key of ['length', 'diameter', 'growth']) await app.use(key)
  // While the slider moves, the hair on screen follows: the locs get longer and thicker. The setting changes at the end, and then the true hair comes.
  const seen = () => app.look(() => {
    const [{live, info, swell}] = lab.viewer.hair.locs
    let length = 0
    for (let i = 3; i < live.length; i += 3) length += Math.hypot(live[i] - live[i - 3], live[i + 1] - live[i - 2], live[i + 2] - live[i - 1])
    return {length, diameter: 2 * info.radius * swell}
  })
  for (const key of ['length', 'diameter']) {
    const before = await app.value(key), size = async () => (await seen())[key]
    const was = await size(), row = app.row(key), thumb = await row.locator('[data-slot="slider-thumb"]').boundingBox(), track = await row.locator('[data-slot="slider-track"]').boundingBox(), y = track.y + track.height / 2
    await app.drag([thumb.x + thumb.width / 2, y], [track.x + track.width * .9, y], async () => {
      await expect.poll(size).toBeGreaterThan(was * 1.3)
      expect(await app.value(key)).toBe(before)
      expect(await app.look(() => lab.viewer.veiled)).toBe(false)
    })
    await expect.poll(() => app.value(key)).toBeGreaterThan(before * 1.3)
    await app.still(); expect(await size()).toBeGreaterThan(was * 1.3)
  }
  // Nonsense changes nothing, and too much becomes the most that is possible.
  const now = await app.value('length')
  await app.type('length', 'abc'); expect(await app.value('length')).toBe(now)
  await app.type('length', 99999)
  await expect.poll(() => app.value('length')).toBe(await app.look(() => Number(document.querySelector('[data-setting="length"] input[type=range]').max)))
})

test('hair: how the locs differ', async ({app}) => {
  await app.openCard('Hair')
  const fold = await app.unfold('How the locs differ'), keys = await app.keysIn(fold)
  expect(keys.length).toBeGreaterThan(3)
  // It draws the hair in at the root and opens no part, so that is its name.
  await expect(app.row('part')).toContainText('Drawn in at the root')
  for (const key of keys) await app.use(key)
})

test('hair: lengths', async ({app}) => {
  await app.openCard('Hair'); await app.unfold('How the locs differ')
  const before = await lengths(app), settings = await some(app)
  await app.press('Draw new lengths')
  expect(await lengths(app)).not.toEqual(before)
  expect(await some(app)).toEqual(settings)
})

test('hair: parting', async ({app}) => {
  await app.openCard('Hair')
  const fold = await app.unfold('Parting'), group = fold.getByRole('group', {name: 'Parting pattern'})
  for (const i of [1, 2, 0]) {
    await group.getByRole('button', {name: patterns[i]}).click()
    await expect.poll(() => app.value('pattern')).toBe(i)
  }
  const lock = fold.getByRole('button', {name: 'Lock pattern'}), locks = () => app.look(() => lab.case.locks), before = await locks()
  await lock.click(); await expect(lock).toHaveAttribute('aria-pressed', 'true')
  expect(await locks()).toEqual([...before, 'pattern'])
})

test('hair: surface', async ({app}) => {
  await app.openCard('Hair'); await app.unfold('Roots and surface')
  for (const [key, on] of [['coherentRoots', false], ['organicShaft', false], ['coherentRoots', true], ['organicShaft', true]]) {
    await app.toggle(key, on)
    expect(!!await app.value(key)).toBe(on)
  }
})

test('hair: together', async ({app}) => {
  await app.openCard('Hair')
  const collect = app.card.getByRole('switch', {name: /^Apply changes together/}), pill = app.page.getByRole('group', {name: 'Collected changes'}), start = await some(app)
  await collect.click()
  await expect(pill).toContainText('Change what you like')
  const change = async () => {
    await app.type('length', 200); await app.type('diameter', 9)
    await expect(pill).toContainText('2 changes collected')
    expect(await some(app)).toEqual(start)
  }
  await change()
  await pill.getByRole('button', {name: 'Drop them'}).click()
  await expect(pill).toContainText('Change what you like')
  await expect(app.row('length').getByRole('spinbutton')).toHaveValue(String(start.length))
  await change()
  // The pill stays when the card is closed.
  await app.button('Close hair').click()
  await pill.getByRole('button', {name: 'Apply'}).click()
  await expect.poll(() => some(app)).toEqual({...start, length: 200, diameter: 9})
  await app.still()
  // Both are one step back.
  await app.page.getByRole('button', {name: 'Undo', exact: true}).first().click()
  await expect.poll(() => some(app)).toEqual(start)
  await pill.getByRole('button', {name: 'Stop collecting'}).click()
  await expect(pill).toBeHidden()
})

test('hair: start again', async ({app}) => {
  const start = await some(app)
  await app.openCard('Hair')
  await app.type('length', 210); await app.type('diameter', 10)
  await app.press('Reset everything')
  expect(await some(app)).toEqual(start)
  await app.told('Everything is back to the start').getByRole('button', {name: 'Undo'}).click()
  await expect.poll(async () => (await some(app)).length).toBe(210)
})

test('hair: new head', async ({app}) => {
  const {page} = app, box = page.getByRole('dialog', {name: 'New head'}), start = await some(app)
  await app.menu('New head…')
  await expect(box.getByRole('button', {name: /mm/})).toHaveCount(stages.length)
  await box.getByRole('button', {name: /^Starter/}).click()
  await expect(box).toBeHidden(); await app.still()
  expect(await some(app)).toMatchObject({stage: 0, length: stageLengths[0], diameter: stageDiameters[0]})
  await app.menu('New head…')
  await box.getByRole('button', {name: 'Back to the very first case'}).click(); await app.still()
  expect(await some(app)).toEqual(start)
  await app.menu('New head…')
  await page.keyboard.press('Escape')
  await expect(box).toBeHidden()
})

test('hair: randomize', async ({app}) => {
  const {page} = app, before = await app.values()
  await app.openCard('Hair')
  await app.button('Lock length').click()
  await expect.poll(() => app.look(() => lab.case.locks)).toContain('length')
  await page.getByRole('button', {name: 'Randomize'}).click(); await app.still()
  const after = await app.values(), changed = Object.keys(after).filter(key => after[key] !== before[key])
  // What is locked stays, also what a new case locks by itself.
  for (const key of await app.look(() => lab.case.locks)) expect(after[key], key).toEqual(before[key])
  expect(after.seed).not.toBe(before.seed)
  expect(changed.length).toBeGreaterThan(10)
  // The thickness goes with the stage. Chance once made locs that were 42 mm long and 11 mm thick.
  expect(Math.abs(after.diameter / stageDiameters[after.stage] - 1)).toBeLessThan(.17)
  // The message says how many that were, and leads to the list of them.
  const locks = await app.look(() => lab.case.locks.length), box = page.getByRole('dialog', {name: 'Locked settings'})
  await app.told(`Another head. ${locks} locked settings stayed the same.`).getByRole('button', {name: 'Which?'}).click()
  await expect(box).toContainText('Length'); await expect(box).toContainText('Gravity')
  await expect(box.getByRole('button', {name: /^Lock /, pressed: true})).toHaveCount(locks)
  // One of them can be unlocked right there. It stays in the list until that is closed.
  await box.getByRole('button', {name: 'Lock length', exact: true}).click()
  await expect.poll(() => app.look(() => lab.case.locks)).not.toContain('length')
  await expect(box.getByRole('button', {name: 'Lock length', exact: true})).toHaveAttribute('aria-pressed', 'false')
  await box.getByRole('button', {name: 'Unlock all'}).click(); await expect.poll(() => app.look(() => lab.case.locks)).toEqual([])
  await page.keyboard.press('Escape'); await expect(box).toBeHidden()
  await page.keyboard.press('Control+z')
  await expect.poll(() => app.values()).toEqual(before)
  await app.menu('Randomize'); await app.still()
  expect((await app.values()).seed).not.toBe(before.seed)
})

// Chance begins anew with every start. It once went on from the number of the head on screen, so the first new head was always the same one.
test('hair: another head after every start', async ({browser}, {project}) => {
  const seen = []
  for (let i = 0; i < 2; i++) {
    const app = await alone(browser, project, '/two-locs')
    await app.page.getByRole('button', {name: 'Randomize'}).click(); await expect(app.told(/^Another head/)).toBeVisible({timeout: 30_000})
    seen.push(await app.value('seed')); expect(app.trouble).toEqual([])
    await app.context.close()
  }
  expect(seen[0]).not.toBe(seen[1]); for (const seed of seen) expect(seed).toBeGreaterThan(0)
})

test('hair: undo and redo', async ({app}) => {
  const {page} = app, start = await app.value('length'), reads = value => expect.poll(() => app.value('length')).toBe(value)
  const undo = page.getByRole('button', {name: 'Undo', exact: true}).first(), redo = page.getByRole('button', {name: 'Redo', exact: true})
  await app.openCard('Hair')
  await app.type('length', 190); await app.type('length', 205)
  await undo.click(); await reads(190)
  await redo.click(); await reads(205)
  // With nothing to take forward it keeps its place, so that Randomize does not move.
  await expect(redo).toBeDisabled()
  await page.evaluate(() => document.activeElement.blur())
  await page.keyboard.press('Control+z'); await reads(190)
  await app.still(); await page.keyboard.press('Control+z'); await reads(start)
  await app.still(); await page.keyboard.press('Control+Shift+z'); await reads(190)
  await app.still(); await page.keyboard.press('Control+y'); await reads(205)
  await app.still(); await app.menu('Undo'); await reads(190)
  await app.still(); await app.menu('Redo'); await reads(205)
})
