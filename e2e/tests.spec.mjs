// The five test pages of the Tests card.
import {alone, expect, lockable, test} from './app.mjs'

const marks = (app, set) => app.look(set => lab.viewer.extras.shows(set), set)
const plan = app => app.look(() => lab.case.plan)
const box = (app, name) => app.page.getByRole('alertdialog', {name})

test('tests: many heads', async ({app}) => {
  // Trials belong to the page. One that an earlier test has used can still have some.
  await app.open('/two-locs'); await app.fresh('pair')
  await app.openTest('Try many heads')
  const {card} = app, scope = name => card.getByRole('radio', {name}), locks = () => app.look(() => lab.case.locks.length)
  await scope(/^Only the growth/).click()
  await expect.poll(() => app.look(() => lab.case.scope)).toBe('growth')
  await expect(card).toContainText('On day 0 nothing has grown yet')
  await scope(/^Only the head/).click()
  await expect.poll(() => app.look(() => lab.case.scope)).toBe('seeds')
  await scope(/^Everything that is not locked/).click()
  await expect.poll(() => app.look(() => lab.case.scope)).toBe('unlocked')
  await card.getByRole('button', {name: 'Lock all', exact: true}).click(); await expect.poll(locks).toBe(lockable.length)
  await card.getByRole('button', {name: 'Unlock all'}).click(); await expect.poll(locks).toBe(0)

  // Twelve trials, six of them closed until the end.
  await app.press('Make twelve trials')
  const tune = card.getByRole('region', {name: 'To tune with'}), check = card.getByRole('region', {name: 'For the final check'})
  await expect(tune.getByRole('button')).toHaveCount(6); await expect(check.getByRole('button')).toHaveCount(6)
  const start = await app.values()
  await tune.getByRole('button').first().click()
  await expect.poll(() => app.value('seed')).not.toBe(start.seed); await app.still()
  await expect(tune.getByRole('button', {name: /on screen/})).toHaveCount(1)
  await check.getByRole('button').first().click()
  const ask = box(app, 'Open a trial of the final check?')
  await expect(ask).toContainText('it no longer counts as unseen')
  await ask.getByRole('button', {name: 'Cancel'}).click(); await expect(ask).toBeHidden()
  expect((await plan(app)).cases.filter(c => c.split === 'evaluation' && c.opened)).toHaveLength(0)
  await check.getByRole('button').first().click(); await ask.getByRole('button', {name: 'Open it'}).click(); await app.still()
  await expect(check).toContainText('1 of 6 opened so far')

  // A case that was changed says so before a trial replaces it.
  const changed = await app.value('length') === 180 ? 170 : 180
  await app.given({length: changed})
  await expect(card).toContainText('The case on screen is different now')
  await tune.getByRole('button').nth(1).click()
  await box(app, 'Open this trial?').getByRole('button', {name: 'Open it'}).click(); await app.still()
  const {name, json} = await app.file(() => app.button('Save these trials').click())
  expect(name).toMatch(/^LocLab-study-\d+-unlocked-R\d+-pair\.json$/); expect(json.version).toBe('LocLab.Study.1'); expect(json.cases).toHaveLength(12)

  // New ones replace them only after a question.
  const before = (await plan(app)).cases.map(c => c.name)
  await app.button('Make twelve new trials').click()
  await box(app, 'Replace the twelve trials?').getByRole('button', {name: 'Cancel'}).click()
  expect((await plan(app)).cases.map(c => c.name)).toEqual(before)
  await app.button('Make twelve new trials').click()
  const saved = await app.file(() => box(app, 'Replace the twelve trials?').getByRole('button', {name: 'Save, then replace'}).click())
  expect(saved.json.cases.map(c => String(c.name ?? c.seed))).toHaveLength(12)
  await app.still(); expect((await plan(app)).cases.map(c => c.name)).not.toEqual(before)
  const fold = await app.unfold('The case on screen')
  await expect(fold).toContainText('Locked settings')
})

test('tests: change over to a kept case', async ({app}) => {
  await app.openTest('Try many heads')
  // Opening a trial keeps the case from before by itself, and the page may have seen one already.
  await expect(app.button('Change over')).toBeEnabled({enabled: await app.look(() => lab.case.baseline)})
  const first = await app.value('length')
  await app.button('Keep this case').click()
  await expect(app.button('Change over')).toBeEnabled()
  await app.given({length: 200})
  await app.press('Change over'); expect(await app.value('length')).toBe(first)
  await app.menu('Change over to the kept case'); await expect.poll(() => app.value('length')).toBe(200)
})

test('tests: with and without care', async ({app}) => {
  const {page} = app
  await app.given({ageDays: 90})
  await app.openTest('With and without care')
  const rows = app.card.getByRole('row'), number = app.card.getByRole('spinbutton')
  await expect(rows).toHaveCount(4)
  const loose = async i => Number(await rows.nth(i).getByRole('cell').first().innerText())
  // A retwist on this day leaves less loose hair than doing nothing.
  expect(await loose(3)).toBeLessThan(await loose(2))
  const before = await app.value('productionKey')
  await app.press('Another one'); await expect.poll(() => app.value('productionKey')).not.toBe(before)
  await number.fill('7'); await number.press('Enter'); await expect.poll(() => app.value('productionKey')).toBe(7)
  // Every fifth one is kept for the end.
  await number.fill('10'); await number.press('Enter')
  const ask = box(app, 'Look at a growth of the final check?')
  await ask.getByRole('button', {name: 'Cancel'}).click(); expect(await app.value('productionKey')).toBe(7)
  await number.fill('10'); await number.press('Enter'); await ask.getByRole('button', {name: 'Open it'}).click()
  await expect.poll(() => app.value('productionKey')).toBe(10); await app.still()
  const {name, body} = await app.file(() => app.button('Save this table for every loc').click())
  expect(name).toMatch(/^Growth-\d+-L\d+-S\d+-H10-D90\.csv$/)
  expect(String(body).trim().split('\n').length).toBeGreaterThan(6)
  void page
})

// Three tests count strands that only the older kind of locs has. They say so, and lead there.
test('tests: locs of real hairs', async ({app}) => {
  await app.given({'hair.on': true})
  for (const name of ['With and without care', 'Press two roots together', 'Hairs that touch over time']) {
    await app.openTest(name)
    await expect(app.card).toContainText('works with the older kind of locs only')
  }
  await app.press('Change to the older locs'); expect(await app.value('hair.on')).toBe(false)
  await expect(app.card).toHaveAttribute('aria-label', 'Hairs that touch over time'); await expect(app.card).not.toContainText('older kind of locs only')
  await app.look(() => lab.undo()); await app.still(); expect(await app.value('hair.on')).toBe(true)
  // The others take every kind.
  for (const name of ['Try many heads', 'Hairs that cross over']) { await app.openTest(name); await expect(app.card).not.toContainText('older kind of locs only') }
  expect(await app.page.locator('[data-sonner-toast][data-type="warning"]').count()).toBe(0)
})

test('tests: root contact', async ({app}) => {
  test.setTimeout(240_000)
  const {card, page} = app
  await app.given({ageDays: 30})
  await app.openTest('Press two roots together')
  const press = card.getByRole('spinbutton', {name: 'Press from each side, µm'})
  await press.fill('100'); await press.press('Enter')
  const hard = await app.unfold('How hard and how long'), friction = hard.getByRole('spinbutton', {name: 'Friction'})
  await friction.fill('.4'); await friction.press('Enter')
  await hard.getByRole('group', {name: 'Time of each phase'}).getByRole('button', {name: '3.2 ms'}).click()
  await hard.getByRole('group', {name: 'Time of each phase'}).getByRole('button', {name: '1.6 ms'}).click()
  await app.unfold('What this test assumes')
  // It can be stopped.
  await app.button('Press the two roots').click()
  await expect(card.getByRole('progressbar')).toBeVisible()
  await app.button('Cancel').click()
  await expect(app.button('Press the two roots')).toBeVisible()
  await app.button('Press the two roots').click()
  await expect(card.getByRole('group', {name: 'Moment to show'})).toBeVisible({timeout: 180_000})
  const moment = name => card.getByRole('group', {name: 'Moment to show'}).getByRole('button', {name}), pose = () => app.look(() => lab.viewer.hair.locs[0].key.split('#')[1] ?? 'start')
  for (const [name, wanted] of [['Pressed', 'held'], ['No press', 'control'], ['Start', 'start'], ['Let go', 'released']]) { await moment(name).click(); await expect.poll(pose).toBe(wanted) }
  await expect(card).toContainText('Without the press it is')
  const all = await app.unfold('All measurements')
  await expect(all.locator('dt')).toHaveCount(11)
  // Two hairs that touch, one pair after the other, and one found by name.
  const pairs = await app.unfold('Hairs that touch')
  await pairs.getByRole('button', {name: 'Show both hairs'}).click()
  await expect.poll(() => marks(app, 'touch')).toBe(true)
  await expect(pairs).toContainText(/overlap by|apart|touch/)
  const number = pairs.getByRole('spinbutton', {name: /^Pair, 1 to/})
  if (Number((await number.getAttribute('aria-label')).split(' to ')[1]) > 1) { await pairs.getByRole('button', {name: 'Next pair'}).click(); await expect(number).toHaveValue('2'); await pairs.getByRole('button', {name: 'Previous pair'}).click() }
  await pairs.getByRole('button', {name: 'Hide them'}).click()
  await expect.poll(() => marks(app, 'touch')).toBe(false)
  const hair = await app.look(() => /** a hair of the list */ document.querySelector('#panel p .rounded-full')?.parentElement.textContent.match(/L\d+\.\d+\/H\d+|R\d+\.\d+\/H\d+/)[0])
  await pairs.getByRole('searchbox').fill(hair)
  await expect(pairs.getByRole('status')).toContainText(/\d+ match/)
  await pairs.getByRole('searchbox').fill('Q99')
  await expect(pairs.getByRole('status')).toContainText('No hair with this name')
  const {name, json} = await app.file(() => app.button('Save this test').click())
  expect(name).toMatch(/^LocLab-Contact-\d+-day30\.json$/); expect(json.version).toBe('LocLab.Field.1')
  expect(json.config).toMatchObject({amplitudeMm: .1, friction: .4, steps: 4, compare: true})
  await app.button('Close the test').click()
  await expect(app.button('Press the two roots')).toBeVisible()
  expect(await pose()).toBe('start')
  void page
})

// A press of a full head takes minutes here, so its list of neighbours is put together from rows that nobody has measured.
test('tests: neighbours in groups', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs', context => context.addInitScript(() => {
    const own = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage'), rows = ['L01.05 + L01.06', 'L01.07 + R01.06', 'L02.01 + L02.02', 'L03.04 + L03.05'].map((sections, n) => ({sections, hairPairs: n + 1, edges: n + 1, maxOverlapMm: 0}))
    const add = part => { if (part?.matrix) part.matrix.push(...rows); else if (part && typeof part === 'object' && !ArrayBuffer.isView(part)) Object.values(part).forEach(add) }
    Object.defineProperty(Worker.prototype, 'onmessage', {...own, set(hear) { own.set.call(this, hear && (e => { if (e.data.type === 'done') { add(e.data.result.loaded); add(e.data.result.control) } return hear.call(this, e) })) }})
  })), {page} = app
  await app.still(); await app.openTest('Press two roots together'); await app.button('Press the two roots').click()
  await expect(app.card.getByRole('group', {name: 'Moment to show'})).toBeVisible({timeout: 60_000})
  const pairs = await app.unfold('Hairs that touch'), which = pairs.getByRole('combobox', {name: 'Between which locs'})
  await expect(which).toContainText('L01.06 and R01.06'); await which.click()
  const groups = await page.locator('[data-slot=select-group]').evaluateAll(list => list.map(g => [g.querySelector('[data-slot=select-label]').textContent, ...[...g.querySelectorAll('[role=option]')].map(o => o.textContent)]))
  expect(groups.map(([title, ...of]) => [title, ...of.map(text => text.replace(/, .*$/, ''))])).toEqual([['The two pressed locs', 'L01.06 and R01.06'], ['One of them with a neighbour', 'L01.05 and L01.06', 'L01.07 and R01.06'], ['Other neighbours', 'L02.01 and L02.02', 'L03.04 and L03.05']])
  await page.getByRole('option', {name: 'L01.07 and R01.06, 2 pairs'}).click(); await expect(which).toContainText('L01.07 and R01.06, 2 pairs')
  expect(app.trouble).toEqual([]); await app.context.close()
})

test('tests: parting', async ({app}) => {
  test.setTimeout(180_000)
  const {card, page} = app
  await app.given({ageDays: 60})
  await app.openTest('Hairs that touch over time')
  await app.press('Scan this day')
  await expect(app.button('Scan again')).toBeVisible()
  await expect(card).toContainText(/Pairs of hairs that touch\d+/)
  // Pull one hair of a pair.
  const two = await app.unfold('Pull two hairs that touch'), moment = two.getByRole('group', {name: 'Moment to show'})
  for (const [name, value] of [['Pull', '.08'], ['The grip holds up to', '.02']]) { const field = two.getByRole('spinbutton', {name, exact: true}); await field.fill(value); await field.press('Enter') }
  await two.getByRole('group', {name: 'Hair to pull'}).getByRole('button').nth(1).click()
  await two.getByRole('button', {name: 'Pull', exact: true}).click(); await app.still()
  await expect(two.getByRole('status')).toContainText(/The grip slipped|The grip held/)
  await expect(two.getByRole('row')).toHaveCount(3)
  for (const button of await moment.getByRole('button').all()) { await button.click(); await expect(button).toHaveAttribute('aria-pressed', 'true') }
  await two.getByRole('button', {name: 'Next pair'}).click()
  await expect(two.getByRole('status')).toBeHidden()
  await two.getByRole('button', {name: 'Show them'}).click(); await expect.poll(() => marks(app, 'part')).toBe(true)
  // The same places on a later day.
  await app.given({ageDays: 75})
  await app.press('Scan this day'); await expect(card).toContainText('Since day 60')
  const places = await app.unfold('Places over time')
  await places.getByRole('button', {name: 'Next place'}).click()
  await expect(places).toContainText(/On day 75/)
  await places.getByRole('combobox', {name: 'Which places'}).click()
  await page.getByRole('option').filter({hasNot: page.locator('[data-disabled]')}).nth(1).click()
  // The whole bundle.
  const bundle = await app.unfold('Pull a whole bundle'), holding = async () => Number((await bundle.getByRole('status').innerText()).match(/^[\d,]+/)[0].replace(',', ''))
  await bundle.getByRole('button', {name: /^Stick all/}).click(); await app.still()
  const all = await holding()
  await bundle.getByRole('button', {name: 'Pull this hair'}).click(); await app.still()
  await bundle.getByRole('button', {name: 'Take the load off'}).click(); await app.still()
  const left = await holding()
  if (await bundle.getByRole('button', {name: 'Release this grip'}).isVisible()) { await bundle.getByRole('button', {name: 'Release this grip'}).click(); await expect.poll(holding).toBe(left - 1) }
  expect(left).toBeLessThanOrEqual(all)
  const shown = bundle.getByRole('button', {name: 'Show the bundle'})
  if (await shown.isEnabled()) await shown.click()
  await bundle.getByRole('button', {name: 'Remove all grips'}).click()
  await expect(bundle.getByRole('button', {name: /^Stick all/})).toBeVisible()
  await app.unfold('What this test assumes')
  const {name, json} = await app.file(() => app.button('Save this test').click())
  expect(name).toMatch(/^LocLab-Parting-\d+-day75\.json$/); expect(json.version).toBe('LocLab.Parting.1')
  await app.button('Start over').click(); await expect(app.button('Scan this day')).toBeVisible()
})

// How much of the marked hair, as far as the place where it crosses, and of the roots of both locs lies in the part that no card covers.
const crossingSeen = app => app.look(async () => {
  const {viewer} = lab, {rig} = viewer, {insets, width, height} = rig, marked = document.querySelector('[aria-label="Hairs that cross over"] [aria-pressed=true]').textContent
  const entry = (await lab.ask('crossings')).find(e => marked.startsWith(e.id)), {line} = await lab.ask('showHair', entry.serial), far = line.map((p, i) => i ? Math.hypot(...p.map((v, k) => v - line[i - 1][k])) : 0)
  let run = 0
  const places = [...line.filter((_, i) => (run += far[i]) <= entry.mm), ...lab.case.pair.map(id => [...viewer.hair.find(id).live.subarray(0, 3)])].map(p => viewer.locate(p))
  return places.filter(({x, y}) => x > insets.left && x < width - insets.right && y > insets.top && y < height - insets.bottom).length / places.length
})
// Press a button that leads to another view, and wait until the view is there. It begins to fly only when the hair is found.
const goes = async (app, name) => { const from = (await app.camera()).target.join(); await app.button(name).click(); await expect.poll(async () => (await app.camera()).target.join()).not.toBe(from); await app.landed() }
test('tests: a hair that crosses over lies beside the card', async ({app}) => {
  // Between these two the way is long, and one of them leans over the other.
  await app.ask('choose', 'L03.04', 'L02.04'); await app.still()
  await app.openTest('Hairs that cross over'); await goes(app, 'Show the first one'); expect(await crossingSeen(app)).toBe(1)
  await goes(app, 'Show the next one'); expect(await crossingSeen(app)).toBe(1)
})
test('tests: crossings', async ({app}) => {
  const {card} = app, tip = id => app.look(id => lab.viewer.extras.probe(id)?.at(-1), id), tool = () => app.look(() => lab.state.tool)
  await app.given({ageDays: 90})
  await app.openTest('Hairs that cross over')
  await expect(card).toContainText(/\d+ hairs? reach(es)? over the part/)
  await goes(app, 'Show the first one'); await expect(app.button('Show the next one')).toBeVisible(); expect(await crossingSeen(app)).toBe(1)
  const list = card.getByRole('list', {name: 'Hairs that cross over'}), first = list.getByRole('button', {pressed: true})
  await expect(first).toHaveCount(1); const one = await first.innerText()
  await goes(app, 'Show the next one'); await expect(first).not.toHaveText(one); expect(await crossingSeen(app)).toBe(1)
  // The list stays until the next one is there.
  const gone = app.look(() => new Promise(done => {
    let times = 0
    const watch = setInterval(() => { if (!document.querySelector('[aria-label="Hairs that cross over"]')) times++ }, 16)
    setTimeout(() => { clearInterval(watch); done(times) }, 3000)
  }))
  await app.given({ageDays: 95}); expect(await gone).toBe(0); await app.given({ageDays: 90})
  const {name, json} = await app.file(() => app.button('Save the list').click())
  expect(name).toMatch(/^LocLab-crossings-\d+-day-90\.json$/); expect(json.pair ?? json.input?.pair).toBeTruthy()
  // Two hairs to pull past each other.
  await card.getByRole('switch', {name: /^Show two loose hairs/}).click()
  await app.button('Pull F01').click(); expect(await tool()).toBe('probe')
  await app.page.keyboard.press('0'); await app.landed()
  const from = await app.beside(), before = await tip('F01')
  await app.drag(from, [from[0] - 50, from[1] - 30], () => expect.poll(() => tip('F01')).not.toEqual(before))
  await card.getByRole('button', {name: /F01/}).click(); expect(await tool()).toBe('look')
  // A strand that belongs to both locs.
  await card.getByRole('switch', {name: /^Tie one strand over the part/}).click()
  await expect.poll(() => app.value('cross')).toBeTruthy()
  await app.type('slack', 12); await expect.poll(() => app.value('slack')).toBe(12)
  await card.getByRole('switch', {name: 'Show it through the hair'}).click()
  expect(await app.look(() => lab.state.trace)).toBe(true)
  await app.button('Pull the strand').click(); expect(await tool()).toBe('crossing')
  await app.drag(from, [from[0] - 50, from[1] - 30])
  await card.getByRole('switch', {name: /^Tie one strand over the part/}).click()
  await expect.poll(() => app.value('cross')).toBeFalsy()
  expect(await tool()).toBe('look')
})
