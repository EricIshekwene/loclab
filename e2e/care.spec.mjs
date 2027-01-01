// What is done to the hair on a certain day: the form, the list in the card and
// the marks on the time track.
import {createRequire} from 'node:module'
import {expect, test} from './app.mjs'
import {faults} from './faults.mjs'

const {eventKinds} = createRequire(import.meta.url)('../lab/hair/events.js')
const on = {'hair.on': true}, kinds = eventKinds.filter(k => k.ready), labelOf = kind => kinds.find(k => k.kind === kind).label
const time = app => app.page.getByRole('region', {name: 'Time', exact: true})
const mark = (app, name) => time(app).getByRole('button', {name, exact: true})
const list = app => app.look(() => lab.case.events)
const loc = (app, id) => app.look(id => lab.case.grown.find(g => !id || g.id === id), id)
const chooser = app => app.card.getByRole('group', {name: 'What is done'})
const form = app => app.card.getByRole('form')
const line = (app, name, day) => app.card.getByRole('button', {name: new RegExp(`^${name}.*Day ${day}$`)})
// Up to the form of one kind, by the button in the card.
async function plan(app, name) {
  await app.button('Add care on a certain day').click()
  await chooser(app).getByRole('button', {name, exact: true}).click()
  await expect(form(app)).toHaveAccessibleName('Add: ' + name.toLowerCase())
}
const onDay = async (place, day) => { const field = place.getByRole('spinbutton', {name: 'On day'}); await field.fill(String(day)); await field.press('Tab') }
const pick = async (app, place, name, option) => { await place.getByRole('combobox', {name}).click(); await app.page.getByRole('option', {name: option, exact: true}).click() }
const done = async app => { await form(app).getByRole('button', {name: 'Add', exact: true}).click(); await expect(form(app)).toHaveCount(0); await app.still() }

test('care: a day, a place and its values', async ({app}) => {
  await app.given({...on, ageDays: 120}); await app.openCard('Growth')
  const before = await loc(app)
  await plan(app, 'Wash')
  // It starts on the day on screen, with the usual values.
  await expect(form(app).getByRole('spinbutton', {name: 'On day'})).toHaveValue('120'); await expect(form(app)).toContainText('· today')
  await onDay(form(app), 60); await expect(form(app)).toContainText('About 2 months · 60 days ago')
  await pick(app, form(app), 'Where', 'Crown')
  // Enter in a field takes its value and adds the wash.
  await app.type('wash.minutes', 8); await expect(form(app)).toHaveCount(0)
  expect(await list(app)).toEqual([expect.objectContaining({kind: 'wash', day: 60, where: {region: 'crown'}, minutes: 8, pressure: 5, product: 1})])
  await expect(line(app, 'Wash', 60)).toContainText('Crown · 8 min · 5 N · Shampoo')
  await expect(app.told('Wash on day 60. The day is on the time track.')).toBeVisible()
  expect((await loc(app)).washes).toBe(before.washes + 1)
  await expect(mark(app, 'Wash on day 60')).toBeVisible()
  await app.look(() => lab.undo()); await app.still()
  expect(await list(app)).toEqual([]); expect(await loc(app)).toEqual(before)
  await expect(app.card).toContainText('Nothing besides the habits below.')
})

test('care: every kind', async ({app}) => {
  test.slow()
  await app.given({...on, ageDays: 40}); await app.openCard('Growth')
  await app.button('Add care on a certain day').click()
  expect((await chooser(app).getByRole('button').allInnerTexts()).filter(Boolean).sort()).toEqual(kinds.map(k => k.label).sort())
  await chooser(app).getByRole('button', {name: 'Add nothing'}).click(); await expect(chooser(app)).toHaveCount(0)
  for (const [i, {kind, label, where, options}] of kinds.entries()) {
    await plan(app, label)
    const shown = options.filter(o => o.ready)
    expect(await form(app).locator('[data-setting]').evaluateAll(rows => rows.map(r => r.dataset.setting)), label).toEqual(shown.map(o => `${kind}.${o.key}`))
    await expect(form(app).getByRole('combobox', {name: 'Where'})).toHaveCount(where === 'head' ? 0 : 1)
    await onDay(form(app), 3 * i + 2)
    await done(app)
    const added = (await list(app)).find(e => e.kind === kind)
    // New habits start from those that the head has now.
    expect(added, label).toMatchObject({day: 3 * i + 2, ...(kind !== 'habits' && Object.fromEntries(shown.map(o => [o.key, o.value])))})
    await expect(line(app, label, 3 * i + 2)).toBeVisible()
  }
  expect(await list(app)).toHaveLength(kinds.length)
  // Close days share one mark. It lists them all.
  const many = time(app).getByRole('button', {name: /^\d+ things from day/})
  await many.first().click()
  const box = app.page.getByRole('dialog', {name: /^Day \d+ to \d+$/})
  await expect(box.getByRole('listitem')).toHaveCount(Number((await many.first().getAttribute('aria-label')).match(/\d+/)[0]))
  await app.page.keyboard.press('Escape'); await expect(box).toHaveCount(0)
})

test('care: change it and take it off', async ({app}) => {
  const {page} = app, lengths = async () => [(await loc(app, 'L01.06')).length, (await loc(app, 'R01.06')).length]
  await app.given({...on, ageDays: 150}); await app.openCard('Growth')
  const before = await lengths()
  await plan(app, labelOf('cut')); await onDay(form(app), 90); await done(app)
  const cut = await lengths()
  for (const i of [0, 1]) expect(cut[i]).toBeLessThan(before[i] - 8)
  // In the list of the card.
  await line(app, 'Cut', 90).click()
  const entry = app.card.getByRole('listitem')
  await app.type('cut.fromTipMm', 20)
  await expect.poll(async () => (await list(app))[0].fromTipMm).toBe(20); await app.still()
  const more = await lengths()
  for (const i of [0, 1]) expect(more[i]).toBeLessThan(cut[i] - 6)
  await onDay(entry, 100); await expect.poll(async () => (await list(app))[0].day).toBe(100); await app.still()
  await expect(line(app, 'Cut', 100)).toHaveAttribute('aria-expanded', 'true')
  // At its mark on the time track: only one of the two locs.
  await mark(app, 'Cut on day 100').click()
  const box = page.getByRole('dialog', {name: 'Cut'})
  await pick(app, box, 'Where', 'Loc L01.06')
  await expect.poll(async () => (await list(app))[0].where).toEqual({locs: ['L01.06']}); await app.still()
  const one = await lengths()
  expect(one[0]).toBeLessThan(before[0] - 15); expect(one[1]).toBeCloseTo(before[1], 6)
  // Off the list, and back.
  await box.getByRole('button', {name: 'Remove cut on day 100'}).click()
  await expect(box).toHaveCount(0); await expect(mark(app, 'Cut on day 100')).toHaveCount(0); await app.still()
  expect(await list(app)).toEqual([]); expect(await lengths()).toEqual(before)
  await app.told('Cut on day 100 is taken off').getByRole('button', {name: 'Undo'}).click(); await app.still()
  expect(await lengths()).toEqual(one); await expect(mark(app, 'Cut on day 100')).toBeVisible()
})

test('care: still to come', async ({app}) => {
  await app.given({...on, ageDays: 60}); await app.openCard('Growth')
  const today = await loc(app)
  await plan(app, labelOf('cut')); await onDay(form(app), 100); await expect(form(app)).toContainText('· still to come'); await done(app)
  await expect(app.told('Cut on day 100. It happens when time gets there.')).toBeVisible()
  expect((await loc(app)).length).toBe(today.length)
  await app.given({ageDays: 99}); const eve = await loc(app)
  await app.given({ageDays: 101}); expect((await loc(app)).length).toBeLessThan(eve.length - 8)
})

test('care: new habits', async ({app}) => {
  await app.given({...on, ageDays: 200, 'hair.washEvery': 7}); await app.openCard('Growth')
  const before = await loc(app)
  await plan(app, labelOf('habits'))
  // It starts from what the head is used to.
  await expect(app.row('habits.washEvery').first().getByRole('spinbutton')).toHaveValue('7')
  await onDay(form(app), 50)
  const field = form(app).locator('[data-setting="habits.washEvery"]').getByRole('spinbutton')
  await field.fill('50'); await field.press('Tab'); await done(app)
  expect((await list(app))[0]).toMatchObject({kind: 'habits', day: 50, washEvery: 50})
  expect((await loc(app)).washes).toBeLessThan(before.washes / 1.5)
})

test('care: from the menu and from a typed time', async ({app}) => {
  const {page} = app
  await app.given({...on, ageDays: 80})
  await app.menu('Add care on a certain day…', 'care'); await expect(chooser(app)).toBeVisible()
  await app.openCard('Hair'); await app.openCard('Growth'); await expect(chooser(app)).toHaveCount(0)
  await app.menu('Rain on a certain day…', 'rain'); await expect(form(app)).toHaveAccessibleName('Add: rain')
  await form(app).getByRole('button', {name: 'Cancel'}).click(); await expect(form(app)).toHaveCount(0)
  // A day that was typed, without going there.
  await time(app).getByRole('button', {name: /^Day/}).click()
  const box = page.getByRole('dialog', {name: 'Go to an exact time'})
  await box.getByRole('spinbutton', {name: 'Time'}).fill('33')
  await box.getByRole('button', {name: 'Add care on this day…'}).click(); await expect(box).toBeHidden()
  await chooser(app).getByRole('button', {name: 'Interlock', exact: true}).click()
  await expect(form(app).getByRole('spinbutton', {name: 'On day'})).toHaveValue('33')
  await done(app)
  expect(await list(app)).toEqual([expect.objectContaining({kind: 'interlock', day: 33})]); expect(await app.value('ageDays')).toBe(80)
})

test('care: on a square of scalp', async ({app}) => {
  await app.given({...on, ageDays: 120})
  await app.look(() => lab.open('scalp')); await app.still(); await app.openCard('Growth')
  const plot = () => app.look(() => lab.case.plot)
  // These hairs are single ones on every head, whatever its locs are made of.
  for (const single of [true, false]) {
    await app.given({'hair.on': single})
    const before = await plot()
    // Locs are cared for, this hair is loose.
    await app.button('Add care on a certain day').click()
    expect((await chooser(app).getByRole('button').allInnerTexts()).filter(Boolean).sort()).toEqual(['cutloose', 'shed', 'childbirth'].map(labelOf).sort())
    await chooser(app).getByRole('button', {name: labelOf('cutloose'), exact: true}).click()
    await onDay(form(app), 90); await done(app)
    const cut = await plot()
    expect(cut.meanMm).toBeLessThan(before.meanMm - 5); expect(cut.hairs).toBe(before.hairs)
    await expect(mark(app, 'Cut loose hair on day 90')).toBeVisible()
    await app.look(() => lab.undo()); await app.still(); expect(await plot()).toEqual(before)
  }
  await app.look(() => lab.open('pair')); await app.still()
})

test('care: by keyboard, and what a screen reader meets', async ({app}) => {
  const {page} = app, focused = () => page.evaluate(() => { const el = document.activeElement; return el.getAttribute('aria-label') ?? el.textContent })
  await app.given({...on, ageDays: 120}); await app.openCard('Growth')
  await app.button('Add care on a certain day').focus(); await page.keyboard.press('Enter')
  await expect(chooser(app)).toBeFocused(); await faults(app, 'what is done')
  for (let i = 0; i < 12 && await focused() !== 'Night'; i++) await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(form(app)).toBeFocused(); await faults(app, 'the form')
  await page.keyboard.press('Tab'); await expect(form(app).getByRole('spinbutton', {name: 'On day'})).toBeFocused()
  // The first night ends on day 1. A day that was changed is only said first, and the next Enter adds it.
  await page.keyboard.type('0'); await page.keyboard.press('Enter')
  await expect(form(app).getByRole('alert')).toHaveText('The least here is 1.'); await faults(app, 'the form with a word about its day')
  expect(await list(app)).toEqual([]); await page.keyboard.press('Enter'); await app.still()
  expect(await list(app)).toEqual([expect.objectContaining({kind: 'sleep', day: 1})])
  expect(await focused()).toBe('Add care on a certain day')
  await line(app, 'Night', 1).focus(); await page.keyboard.press('Enter')
  const remove = app.button('Remove night on day 1'); await expect(remove).toBeVisible(); await faults(app, 'the list')
  await remove.focus(); await page.keyboard.press('Enter'); await app.still()
  expect(await list(app)).toEqual([]); expect(await focused()).toBe('Add care on a certain day')
})
