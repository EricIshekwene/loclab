// What is done to the hair on a certain day: the form, the list in the card and
// the marks on the time track.
import {createRequire} from 'node:module'
import {expect, test} from './app.mjs'
import {faults} from './faults.mjs'

const load = createRequire(import.meta.url), {eventKinds} = load('../lab/hair/events.js'), {daysOf} = load('../lab/hair/care.js')
const on = {'hair.on': true}, kinds = eventKinds.filter(k => k.ready), labelOf = kind => kinds.find(k => k.kind === kind).label
// What is needed most is a button of its own. Everything else lies in the fold of its group.
const usual = ['retwist', 'wash', 'separate', 'interlock', 'cut', 'product']
// How often it comes again is asked for apart from the other values.
// The values that the form asks for, with the usual choices: some count only for one of them.
const again = ['every', 'times'], counts = (options, o) => !o.only || Object.entries(o.only).every(([key, list]) => list.includes(options.find(x => x.key === key).value))
const valuesOf = ({options}) => options.filter(o => o.ready && !again.includes(o.key) && counts(options, o))
const time = app => app.page.getByRole('region', {name: 'Time', exact: true})
const mark = (app, name) => time(app).getByRole('button', {name, exact: true})
const list = app => app.look(() => lab.case.events)
const loc = (app, id) => app.look(id => lab.case.grown.find(g => !id || g.id === id), id)
const chooser = app => app.card.getByRole('group', {name: 'What is done'})
const form = app => app.card.getByRole('form')
const line = (app, name, day) => app.card.getByRole('button', {name: new RegExp(`^${name}.*Day ${day}$`)})
const choices = app => chooser(app).getByRole('button').evaluateAll(list => list.filter(b => b.textContent.trim() && !b.hasAttribute('aria-expanded')).map(b => b.textContent.trim()))
// A group whose usual kinds stand above is called "More care".
const fold = (app, group) => chooser(app).getByRole('button', {name: new RegExp(`^(More )?${group}`, 'i'), expanded: false})
async function choose(app, name) {
  const {kind, group} = kinds.find(k => k.label === name)
  await expect(chooser(app)).toBeVisible()
  if (!usual.includes(kind) && await fold(app, group).count()) await fold(app, group).click()
  await chooser(app).getByRole('button', {name, exact: true}).click()
}
// Up to the form of one kind, by the button in the card.
async function plan(app, name) {
  await app.button('Add care on a certain day').click()
  await choose(app, name)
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
  // Enter in a field only takes its value. The button adds the wash.
  await app.type('wash.minutes', 8); await expect(form(app)).toBeVisible(); expect(await list(app)).toEqual([]); await done(app)
  expect(await list(app)).toEqual([expect.objectContaining({kind: 'wash', day: 60, where: {region: 'crown'}, minutes: 8, pressure: 5, product: 1})])
  await expect(line(app, 'Wash', 60)).toContainText('Crown · Rubbing 8 min · Shampoo')
  await expect(app.told('Wash on day 60. The day is on the time track.')).toBeVisible()
  expect((await loc(app)).washes).toBe(before.washes + 1)
  await expect(mark(app, 'Wash on day 60')).toBeVisible()
  await app.look(() => lab.undo()); await app.still()
  expect(await list(app)).toEqual([]); expect(await loc(app)).toEqual(before)
  await expect(app.card).toContainText('Nothing besides the habits below.')
})

// Scissors need no strength of the hand, and an end that is put back has no height. What counts for no choice is not asked.
test('care: a loc without a single hair', async ({app}) => {
  await app.given({...on, ageDays: 60})
  const id = await app.look(() => lab.case.pair[1])
  await app.ask('addEvent', {kind: 'shave', day: 60, where: {locs: [id]}, leftMm: 0}); await app.still()
  // Nothing can be measured on it. The cards say so in words.
  await app.look(async id => { await lab.goToLoc(id); lab.show('loc') }, id); await app.landed()
  await expect(app.card).toContainText('Length0mmno hair is left'); await app.unfold('All its numbers')
  await expect(app.card).toContainText('Locked–'); await expect(app.card).not.toContainText(/NaN|undefined|1000000/)
  await app.openCard('Growth'); await expect(app.card).toContainText('no hair is left'); await expect(app.card).not.toContainText(/NaN|undefined/)
  await expect(line(app, 'Clippers', 60)).toContainText('Left on the scalp 0 mm')
})
// Somebody who added a wash didn't know that the habits wash anyway.
test('care: what the habits do already', async ({app}) => {
  await app.given({...on, 'hair.washEvery': 14, 'hair.retwistEvery': 5, ageDays: 20}); await app.openCard('Growth')
  for (const [name, said] of [['Wash', 'A wash every 14 days is planned already. This one is extra.'], ['Retwist', 'A retwist every 5 weeks is planned already. This one is extra.'], ['Cut', null]]) {
    await plan(app, name)
    if (said) await expect(form(app)).toContainText(said); else await expect(form(app)).not.toContainText('planned already')
    await form(app).getByRole('button', {name: 'Cancel', exact: true}).click(); await expect(form(app)).toHaveCount(0)
  }
})
test('care: only the values that count', async ({app}) => {
  await app.given({...on, ageDays: 40}); await app.openCard('Growth')
  const some = kinds.filter(k => k.options.some(o => o.only)), asked = async kind => (await form(app).locator(`[data-setting^="${kind}."]`).evaluateAll(list => [...new Set(list.map(e => e.dataset.setting.split('.')[1]))])).sort()
  expect(some.map(k => k.kind)).toEqual(expect.arrayContaining(['separate', 'split', 'repair', 'colour']))
  for (const {kind, label, options} of some) {
    await plan(app, label)
    const [key] = Object.keys(options.find(o => o.only).only), chooser = options.find(o => o.key === key), counts = value => options.filter(o => !['every', 'times'].includes(o.key) && (!o.only || o.only[key].includes(value))).map(o => o.key).sort()
    for (const value of new Set([chooser.value, ...chooser.options.keys()])) {
      if (value !== chooser.value) await pick(app, form(app), chooser.label, chooser.options[value])
      await expect.poll(() => asked(kind), {message: `${label}: ${chooser.options[value]}`}).toEqual(counts(value))
    }
    await app.look(() => lab.store.set({plan: null}))
  }
  // The line in the list says only these as well.
  const name = labelOf('separate')
  await plan(app, name); await pick(app, form(app), 'With', 'Scissors'); await done(app)
  await expect(line(app, name, 40)).toContainText('Scissors'); await expect(line(app, name, 40)).not.toContainText(/\d N/)
})

// "Turn on" only led to the switch. And nobody knew that it puts other locs on the head.
test('care: a wash needs locs of real hairs', async ({app}) => {
  await app.openCard('Growth'); await app.button('Add care on a certain day').click()
  await expect(chooser(app)).toContainText('Those are new locs, which start short on day 0.')
  const change = chooser(app).getByRole('button', {name: 'Change to real hairs'})
  await change.click(); await expect(app.told('New locs, grown hair by hair. They start short on day 0.')).toBeVisible(); await app.still()
  expect(await app.value('hair.on')).toBe(true)
  // The list is still open, now with all that can be done to them.
  await expect(change).toHaveCount(0); await expect(chooser(app).getByRole('button', {name: 'Wash', exact: true})).toBeVisible()
  await app.look(() => lab.undo()); await app.still(); expect(await app.value('hair.on')).toBe(false)
})

// The parts between older locs stay bare for ever. The card says so after a few months and leads to locs that fill them.
test('care: months without a retwist', async ({app}) => {
  const {card} = app, note = card.getByText('show more bare skin than real ones'), way = card.getByRole('button', {name: 'Change to real hairs', exact: true}), real = () => app.value('hair.on')
  await app.given({ageDays: 200}); await app.openCard('Growth'); await expect(note).toBeVisible(); await expect(way).toHaveCount(1)
  // Not long after one there is nothing to say.
  await app.given({serviceDay: 150}); await expect(note).toHaveCount(0); await app.given({serviceDay: -1}); await expect(note).toBeVisible()
  await way.click(); await app.still(); expect(await real()).toBe(true); await expect(way).toHaveCount(0)
  await app.look(() => lab.undo()); await app.still(); expect(await real()).toBe(false)
  // One retwist is all that an older loc takes. Its form leads on to a habit, and there is one way to it, not two.
  await plan(app, 'Retwist'); await expect(note).toHaveCount(0); await expect(way).toHaveCount(1); await expect(form(app)).toContainText('These older locs take one retwist.')
  await way.click(); await app.still(); expect(await real()).toBe(true); await expect(form(app)).toHaveCount(0); await expect(app.row('hair.retwistEvery')).toBeInViewport({ratio: .9})
  await app.look(() => lab.undo()); await app.still(); expect(await real()).toBe(false)
})

// Enter added the care at once, before anything else was said about it. And Esc closed the whole card.
test('care: the keys in its form', async ({app}) => {
  const {page} = app, day = form(app).getByRole('spinbutton', {name: 'On day'}), before = await app.value('serviceDay')
  await app.openCard('Growth'); await plan(app, 'Retwist')
  await day.fill('90'); await day.press('Enter'); await expect(day).toHaveValue('90'); await expect(form(app)).toBeVisible(); await app.still(); expect(await app.value('serviceDay')).toBe(before)
  await page.keyboard.press('Escape'); await expect(form(app)).toHaveCount(0); await expect(app.card).toHaveAttribute('aria-label', 'Growth')
  // The list of what can be done closes before the card as well.
  await app.button('Add care on a certain day').click(); await expect(chooser(app)).toBeVisible(); await page.keyboard.press('Escape'); await expect(chooser(app)).toHaveCount(0); await expect(app.card).toBeVisible()
  await page.keyboard.press('Escape'); await expect(app.card).toHaveCount(0)
})

// What a retwist does could only be seen by typing two days, one after the other.
test('care: the day before, and the day itself', async ({app}) => {
  const {page} = app, both = async (name, day, title = name) => {
    await mark(app, name).click(); const box = page.getByRole('dialog', {name: title, exact: true}), [before, after] = [box.getByRole('button', {name: `Before day ${day - 1}`}), box.getByRole('button', {name: `After day ${day}`})]
    await before.click(); await app.still(); expect(await app.value('ageDays')).toBe(day - 1); await expect(before).toHaveAttribute('aria-pressed', 'true')
    // On a small screen only the name and both buttons are left of the window, so that the roots can be seen.
    if (app.phone) expect((await box.boundingBox()).height).toBeLessThan(135)
    // The window stays, so that one can go back and forth.
    await after.click(); await app.still(); expect(await app.value('ageDays')).toBe(day); await expect(after).toHaveAttribute('aria-pressed', 'true'); await expect(before).toHaveAttribute('aria-pressed', 'false')
    await page.keyboard.press('Escape'); await expect(box).toHaveCount(0)
  }
  await app.given({serviceDay: 90}); await both('Retwist on day 90', 90, 'Retwist')
  // The habit of a grown head has its own marks.
  await app.given({...on, ageDays: 0, serviceDay: -1}); await app.look(() => lab.setSpan(91))
  const day = Number((await time(app).getByRole('button', {name: /^Usual retwist on day/}).first().getAttribute('aria-label')).match(/\d+/)[0])
  await both(`Usual retwist on day ${day}`, day)
})

// Nobody saw that a repair had found nothing to do. It stood in the list and on the time track like everything else.
test('care: nothing came of it', async ({app}) => {
  await app.given({...on, ageDays: 40}); await app.openCard('Growth')
  await plan(app, 'Repair a loc')
  // Two quick presses add it once. The form is gone with the first, and the second changes nothing that lies there now.
  const before = await app.look(() => lab.case.settings), add = form(app).getByRole('button', {name: 'Add', exact: true})
  if (app.phone) { await add.scrollIntoViewIfNeeded(); const {x, y, width, height} = await add.boundingBox(), at = [x + width / 2, y + height / 2]; await app.tap(at); await app.page.waitForTimeout(70); await app.tap(at) } else await add.dblclick()
  // Read while it is there: the hair can take longer than a message stays.
  const said = app.told('Repair a loc on day 40 changed nothing. '); await expect(said).toBeVisible(); const text = await said.innerText()
  await app.still(); expect((await list(app)).map(e => e.kind)).toEqual(['repair']); expect(await app.look(() => lab.case.settings)).toEqual(before)
  const why = await app.look(() => lab.case.grown[0].worked[0].why); expect(why).toMatch(/^[A-Z].*\.$/); expect(text.replace(/\s+/g, ' ')).toContain(why)
  await expect(line(app, 'Repair a loc', 40)).toContainText('No effect. ' + why); await expect(line(app, 'Repair a loc', 40)).toBeInViewport()
})

test('care: added hair and both halves of a loc', async ({app}) => {
  await app.given({...on, ageDays: 40}); await app.openCard('Growth')
  await plan(app, 'Add hair'); await onDay(form(app), 30); await done(app)
  const {id, added} = await loc(app); expect(added).toBeGreaterThan(100)
  await expect(line(app, 'Add hair', 30)).not.toContainText('No effect')
  await app.look(async id => { await lab.goToLoc(id); lab.show('loc') }, id); await expect(app.card).toContainText(`Worked in by hand${added.toLocaleString('en')}hairs`)
  await app.look(() => lab.undo()); await app.still(); expect((await loc(app, id)).added).toBe(0)
  // Two locs has room for one half only. The message says where the other one is, and shows both.
  await app.openCard('Growth'); await plan(app, 'Split a loc'); await done(app)
  await app.told(`Split a loc on day 40. The other half of ${id} is ${id}b.`).getByRole('button', {name: 'Show both halves'}).click(); await app.still()
  expect(await app.look(() => lab.case.pair)).toEqual([id, id + 'b'])
  await app.look(() => lab.show('loc')); await expect(app.card).toContainText(`This loc was split. The other half is ${id}b.`)
})

test('care: new parts', async ({app}) => {
  await app.given({...on, count: 30, ageDays: 20}); await app.openCard('Growth')
  await plan(app, 'New parts')
  // As many as the head has now. A name that needs no explanation opens none, where there was an empty white bar.
  await expect(app.row('newpart.count').getByRole('spinbutton')).toHaveValue(String(await app.look(() => lab.case.sections.length)))
  await expect(form(app).getByText('Number of locs')).toBeVisible(); await expect(form(app).getByRole('button', {name: 'Number of locs', exact: true})).toHaveCount(0)
})

test('care: every kind', async ({app}) => {
  test.slow()
  await app.given({...on, ageDays: 40}); await app.openCard('Growth')
  await app.button('Add care on a certain day').click()
  const first = await choices(app), all = [...first], groups = [...new Set(kinds.filter(k => !usual.includes(k.kind)).map(k => k.group))]
  expect(first).toEqual(usual.map(labelOf))
  for (const group of groups) {
    const here = kinds.filter(k => k.group === group && !usual.includes(k.kind)).map(k => k.label)
    // Closed it says in small print what it holds. Only one is open at a time.
    await expect(fold(app, group)).toContainText(here.join(', ')); await fold(app, group).click()
    await expect(chooser(app).getByRole('button', {expanded: true})).toHaveCount(1)
    await expect.poll(async () => (await choices(app)).slice(first.length)).toEqual(here)
    all.push(...here)
  }
  expect(all.sort()).toEqual(kinds.map(k => k.label).sort())
  await chooser(app).getByRole('button', {name: 'Add nothing'}).click(); await expect(chooser(app)).toHaveCount(0)
  for (const [i, k] of kinds.entries()) {
    const {kind, label, where, options} = k, shown = valuesOf(k)
    await plan(app, label)
    expect(await form(app).locator('[data-setting]').evaluateAll(rows => rows.map(r => r.dataset.setting)), label).toEqual(shown.map(o => `${kind}.${o.key}`))
    await expect(form(app).getByRole('combobox', {name: 'Where'})).toHaveCount((where === 'head' || kind === 'combine' ? 0 : 1) + shown.filter(o => o.label === 'Where' && o.options.length > 3).length)
    await expect(form(app).getByRole('switch', {name: 'Repeat'})).toHaveCount(options.some(o => o.key === 'every') ? 1 : 0)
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

test('care: again and again', async ({app}) => {
  await app.given({...on, ageDays: 120, 'hair.separateBy': 0}); await app.openCard('Growth')
  const before = await loc(app), last = async () => (await loc(app)).opening?.day ?? null, rings = () => time(app).locator('[data-again]').evaluateAll(list => list.map(el => +el.dataset.again))
  expect(before.opening).toBeNull()
  await plan(app, 'Separate roots'); await onDay(form(app), 10)
  // Nothing about it is asked for before somebody wants it to come again.
  await expect(app.row('separate.every')).toHaveCount(0)
  await form(app).getByRole('switch', {name: 'Repeat'}).click()
  await expect(app.row('separate.every').getByRole('spinbutton')).toHaveValue('14')
  // No end, unless a number is given.
  await expect(app.row('separate.times')).toContainText('for ever')
  const times = app.row('separate.times').getByRole('spinbutton'); await times.fill('3'); await times.press('Tab')
  await app.type('separate.every', 30); await done(app)
  const [event] = await list(app); expect(event).toMatchObject({kind: 'separate', day: 10, every: 30, times: 3})
  await expect(line(app, 'Separate roots', 10)).toContainText('every 30 days · 3 times')
  // The engine counts the same days as the rings on the time track.
  expect(daysOf(event, 365)).toEqual([10, 40, 70]); expect(await rings()).toEqual([40, 70]); expect(await last()).toBe(70)
  // Without an end it goes on as long as time does.
  await line(app, 'Separate roots', 10).click()
  await app.type('separate.times', 0); await expect.poll(async () => (await list(app))[0].times).toBe(0); await app.still()
  expect(await last()).toBe(100); expect(await rings()).toEqual(daysOf({...event, times: 0}, 365).slice(1))
  // So close together they are a line instead of rings.
  await app.type('separate.every', 2); await expect.poll(async () => (await list(app))[0].every).toBe(2); await app.still()
  expect(await rings()).toEqual([]); expect(await last()).toBe(120)
  // Once again only once.
  await app.card.getByRole('listitem').getByRole('switch', {name: 'Repeat'}).click(); await expect.poll(async () => (await list(app))[0].every).toBe(0); await app.still()
  expect(await last()).toBe(10)
})

test('care: what is known about it', async ({app}) => {
  const words = {measured: 'Measured', established: 'Established knowledge', derived: 'Worked out, not measured', professional: 'From practice, not measured', assumption: 'Nobody has measured this'}
  await app.given({...on, ageDays: 30}); await app.openCard('Growth')
  for (const kind of ['retwist', 'heat', 'shed', 'closetip']) {
    const {label, fact} = kinds.find(k => k.kind === kind)
    await plan(app, label); await expect(form(app)).not.toContainText(fact.text)
    await form(app).getByRole('button', {name: /^More about/}).click()
    await expect(form(app)).toContainText(words[fact.evidence] + '.'); await expect(form(app)).toContainText(fact.text)
    if (fact.url) await expect(form(app).getByRole('link', {name: fact.source})).toHaveAttribute('href', fact.url)
    if (kind === 'retwist') await faults(app, 'what is known')
    // The same button folds it up again.
    await form(app).getByRole('button', {name: /^Less about/}).click(); await expect(form(app)).not.toContainText(fact.text)
    await form(app).getByRole('button', {name: 'Cancel'}).click()
  }
})

test('care: two locs become one', async ({app}) => {
  await app.given({...on, ageDays: 40}); await app.openCard('Growth')
  const pair = await app.look(() => lab.case.pair), tie = async () => (await app.ask('growthOf', pair[0])).neighbours.find(n => n.id === pair[1])
  expect((await tie())?.joinedMm ?? 0).toBeLessThan(1)
  await plan(app, labelOf('combine')); await onDay(form(app), 20)
  const others = form(app).getByRole('group', {name: `Loc ${pair[0]} with`})
  await expect(others.getByRole('button')).toHaveText([pair[1]]); await expect(others.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  await done(app)
  expect(await list(app)).toEqual([expect.objectContaining({kind: 'combine', day: 20, where: {locs: pair}})])
  await expect(line(app, labelOf('combine'), 20)).toContainText(pair.join(' and '))
  // Both are still there and keep their names. They are one body now, up to where they ended on that day.
  expect(await app.look(() => lab.case.pair)).toEqual(pair)
  const {hairs, joinedMm} = await tie(); expect(hairs).toBeGreaterThan(300); expect(joinedMm).toBeGreaterThan(20)
  await app.page.keyboard.press('Control+z'); await expect.poll(async () => (await list(app)).length).toBe(0); await app.still()
  expect((await tie())?.joinedMm ?? 0).toBeLessThan(1)
})

test('care: a zero that has a word', async ({app}) => {
  await app.given({...on, ageDays: 30}); await app.openCard('Growth')
  await plan(app, labelOf('dry'))
  const row = app.row('dry.minutes'), field = row.getByRole('spinbutton')
  await field.fill('0'); await field.press('Tab')
  await expect(row).toContainText('until dry'); await expect(field).toHaveAttribute('aria-valuetext', 'until dry')
  await field.fill('25'); await field.press('Tab')
  await expect(row).not.toContainText('until dry'); await expect(row).toContainText('min')
  await done(app); expect((await list(app))[0]).toMatchObject({kind: 'dry', minutes: 25})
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
  await choose(app, 'Interlock')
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
    expect((await choices(app)).sort()).toEqual(['cutloose', 'shed', 'childbirth'].map(labelOf).sort())
    await choose(app, labelOf('cutloose'))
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
  // Through the usual six to the fold of things that happen in life, and into it.
  const tabTo = async start => { for (let i = 0; i < 14 && !(await focused()).startsWith(start); i++) await page.keyboard.press('Tab'); expect(await focused()).toContain(start) }
  await tabTo('Life'); await page.keyboard.press('Enter'); await expect(chooser(app).getByRole('button', {name: 'Night', exact: true})).toBeVisible(); await faults(app, 'an open fold')
  await tabTo('Night'); await page.keyboard.press('Enter')
  await expect(form(app)).toBeFocused(); await faults(app, 'the form')
  await page.keyboard.press('Tab'); await expect(form(app).getByRole('button', {name: /^More about/})).toBeFocused()
  await page.keyboard.press('Tab'); await expect(form(app).getByRole('spinbutton', {name: 'On day'})).toBeFocused()
  // The first night ends on day 1. A day that was changed is said first, and the button adds the night.
  await page.keyboard.type('0'); await page.keyboard.press('Enter')
  await expect(form(app).getByRole('alert')).toHaveText('The least here is 1.'); await faults(app, 'the form with a word about its day')
  expect(await list(app)).toEqual([]); await tabTo('Add'); await page.keyboard.press('Enter'); await app.still()
  expect(await list(app)).toEqual([expect.objectContaining({kind: 'sleep', day: 1})])
  expect(await focused()).toBe('Add care on a certain day')
  await line(app, 'Night', 1).focus(); await page.keyboard.press('Enter')
  const remove = app.button('Remove night on day 1'); await expect(remove).toBeVisible(); await faults(app, 'the list')
  await remove.focus(); await page.keyboard.press('Enter'); await app.still()
  expect(await list(app)).toEqual([]); expect(await focused()).toBe('Add care on a certain day')
})
