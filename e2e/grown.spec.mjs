// Locs that are made of nothing but their own hairs, grown from day 0.
import {createRequire} from 'node:module'
import {expect, test} from './app.mjs'

const {hairSettings, switches} = createRequire(import.meta.url)('../lab/settings.js'), {Life} = createRequire(import.meta.url)('../lab/hair/life.js'), {valuesOf} = createRequire(import.meta.url)('../lab/hair/settings.js')
const on = {'hair.on': true}
// Where the settings of the hair are: on top of a card, or in one of its folds.
const cards = {
  Hair: ['Shape of the coils', 'Thickness and color', 'Before the locs', 'Grip and water', 'Parting'], Head: [],
  Growth: ['How long hairs grow and rest', 'What changes their speed', 'Washing and products', 'Retwists and roots', 'Sleep, sport and touch', 'Air, sun and dust'],
}
// The locs on screen: how long they are, and whether they are drawn from their hairs.
const locs = app => app.look(() => lab.viewer.hair.locs.map(({info, base}) => ({id: info.id, length: info.length, own: !!base?.section.body, hairs: base?.section.stats.hairs, shown: base?.section.stats.shown})))
const grown = app => app.look(() => lab.case.grown)
const retwists = async (app, until) => { const settings = await app.values(); return new Life({seed: settings.seed, values: valuesOf(settings)}).before(until).retwists }

test('grown: switch', async ({app}) => {
  await app.given({ageDays: 90})
  const before = await locs(app)
  expect(before.every(l => !l.own)).toBe(true)
  await app.openCard('Hair'); await app.toggle('hair.on', true)
  const now = await locs(app), [loc] = await grown(app)
  expect(now.every(l => l.own)).toBe(true)
  expect(now[0].length).toBeCloseTo(loc.length, 3)
  // Every hair that stands in the scalp or is held is drawn, and every end that broke off and lies in the loc.
  // Only a hair that came out of the skin a day ago has nothing to show yet.
  const all = loc.standing + loc.held + loc.parts
  expect(now[0].hairs).toBeGreaterThan(all - 6)
  expect(now[0].hairs).toBeLessThanOrEqual(all)
  // Settings of the older locs are gone from the card, those of the hair are there.
  await expect(app.row('diameter')).toHaveCount(0); await expect(app.row('hair.turnMm')).toBeVisible()
  if (!app.phone) await expect(app.page.getByText(`2 locs · about ${Math.round(now.reduce((sum, l) => sum + l.length, 0) / now.length)} mm long today`)).toBeVisible()
  // The older case comes back as it was, by the switch and by undo.
  await app.toggle('hair.on', false)
  expect(await locs(app)).toEqual(before)
  await app.look(() => lab.undo()); await app.still()
  expect((await locs(app))[0]).toMatchObject({own: true, length: now[0].length})
})

for (const [name, folds] of Object.entries({...cards, Hair: [...cards.Hair, 'How the locs lie']}))
  test(`grown: ${name.toLowerCase()} settings`, async ({app}) => {
    test.slow()
    // On day 0 nothing has to grow again after each change. How short clippers keep the rest is only asked for where locs stand on a part of the head.
    await app.given({...on, ageDays: 0, 'hair.area': 1})
    await app.openCard(name)
    for (const fold of folds) await app.unfold(fold)
    const own = key => key.startsWith('hair.') || ['variation', 'bend', 'part'].includes(key), keys = (await app.keysIn(app.card)).filter(own)
    // Each setting with a slider has one place.
    expect([...new Set(keys)]).toEqual(keys)
    for (const key of keys) await app.use(key)
    await app.still()
    test.info().annotations.push({type: 'settings', description: keys.join(' ')})
  })

// Half of a split loc, and some locs of a new parting, are unknown to the older kind. With one of them on screen the switch ended in an error, and on the full head nothing worked after it.
const offWithHalf = view => async ({app}) => {
  test.setTimeout(180_000)
  const now = () => app.look(() => ({pair: lab.case.pair, selected: lab.case.selected, real: lab.case.settings['hair.on'], locs: lab.viewer.hair.locs.length}))
  if (view === 'Full head') { await app.page.getByRole('tab', {name: view}).click(); await app.still() }
  await app.given({...on, count: 30, ageDays: 24}, 90_000)
  await app.look(() => lab.addCare({kind: 'split', day: 10, where: {locs: ['L01.06']}})); await app.still(90_000)
  await app.look(() => lab.call('choose', 'L01.06b')); await app.still(90_000)
  const half = await now(); expect(half).toMatchObject({selected: 'L01.06b', real: true}); expect(half.pair).toContain('L01.06b')
  await app.openCard('Hair'); await app.toggle('hair.on', false)
  expect(await now()).toEqual({pair: ['L01.06', 'R01.06'], selected: '', real: false, locs: view === 'Two locs' ? 2 : 30})
  await app.look(() => lab.undo()); await app.still(90_000); expect(await now()).toEqual(half)
}
test('grown: off with half of a split loc on screen', offWithHalf('Two locs'))
test('grown: off with half of a split loc on the full head', offWithHalf('Full head'))

// Whoever went back before the first locs of a view were grown waited for ever, and nothing could be done any more.
test('grown: a view that is left while it opens', async ({app}) => {
  test.setTimeout(180_000)
  await app.given({...on, ageDays: 60}, 90_000)
  const view = name => app.page.getByRole('tab', {name}), now = () => app.look(() => [lab.state.workspace, lab.case?.workspace, lab.case?.settings.ageDays, lab.viewer.hair.locs.length]), before = await now()
  await view('Full head').click(); await expect(app.loader).toContainText('Growing'); await view('Two locs').click()
  await app.still(20_000); expect(await now()).toEqual(before)
  await view('Full head').click(); await expect(app.loader).toContainText('Growing'); await view('Scalp').click()
  await app.still(30_000); expect((await now()).slice(0, 3)).toEqual(['scalp', 'scalp', 60])
  // What was begun goes on when somebody comes back to it.
  await view('Two locs').click(); await app.still(30_000); expect(await now()).toEqual(before)
  await app.given({ageDays: 64}); expect((await now())[2]).toBe(64)
})

test('grown: every setting has a place', async ({app}) => {
  await app.given({...on, ageDays: 0, 'hair.area': 1})
  const seen = []
  for (const [name, folds] of Object.entries(cards)) {
    await app.openCard(name)
    for (const fold of folds) await app.unfold(fold)
    seen.push(...await app.card.locator('[data-setting^="hair."]').evaluateAll(rows => rows.map(row => row.dataset.setting)))
  }
  expect([...new Set(seen)].filter(key => key !== 'hair.on').sort()).toEqual(hairSettings.map(s => s.key).sort())
  // Only the switch and the rhythm of the retwists are asked for in more than one place.
  expect(seen.filter((key, i) => seen.indexOf(key) !== i)).toEqual([])
})

test('grown: choices', async ({app}) => {
  await app.given(on)
  await app.openCard('Hair')
  // More than three ways to start are a list, up to three are buttons.
  const start = hairSettings.find(s => s.key === 'hair.start')
  await app.row('hair.start').getByRole('combobox').click()
  await app.page.getByRole('option', {name: start.options[1].label ?? start.options[1]}).click(); await app.still()
  expect(await app.value('hair.start')).toBe(1)
  await app.openCard('Growth')
  await app.row('hair.retwistBy').getByRole('button', {name: 'Interlock'}).click(); await app.still()
  expect(await app.value('hair.retwistBy')).toBe(2)
  await app.row('hair.nightCover').getByRole('button', {name: 'Cotton'}).click(); await app.still()
  expect(await app.value('hair.nightCover')).toBe(0)
  await app.openCard('Head')
  await app.row('hair.sex').getByRole('button', {name: 'Man', exact: true}).click(); await app.still()
  expect(await app.value('hair.sex')).toBe(1)
  // A rate from a study.
  await app.openCard('Growth'); await app.choose('Speed from a study', '38 adults, 2001'); await app.still()
  expect(await app.value('hair.growthSpeed')).toBe(256)
})

test('grown: what a loc says about itself', async ({app}) => {
  await app.given({...on, ageDays: 123})
  await app.openCard('Growth')
  const [loc] = await grown(app), tile = name => app.card.locator('div').filter({has: app.page.getByText(name, {exact: true})}).last()
  await expect(tile('New growth')).toContainText(loc.since.toFixed(1))
  await expect(tile('Length')).toContainText(loc.length.toFixed(0))
  await expect(tile('Locked')).toContainText(Math.round(100 * loc.locked) + '%')
  const counts = await app.unfold('What has grown')
  await expect(counts.locator('dl')).toContainText(`Hairs in the scalp${loc.standing.toLocaleString('en')}`)
  // When its root was last drawn apart from the others, and what wear took.
  const ago = loc.day - loc.opening.day, {left} = loc.opening
  await expect(counts.locator('dl')).toContainText(`Last time${ago === 0 ? 'today' : ago === 1 ? 'yesterday' : `${ago} days ago`}${left ? `${left} ${left === 1 ? 'hair crosses' : 'hairs cross'} still` : 'no hair crosses'}`)
  await expect(counts.locator('dl')).toContainText(`Broke in a comb or brush${loc.wear.combed.toLocaleString('en')} hairs`)
  await expect(counts.locator('dl')).toContainText(`Worn through${loc.wear.wornOff.toLocaleString('en')} hairs`)
  expect(loc.loose + loc.half + loc.locked).toBeCloseTo(1, 6)
  // Without a retwist today, the new growth is what grew since the last one.
  const last = (await retwists(app, 123)).at(-1)
  expect(loc.sinceRetwist).toBe(123 - 1 - last)
  // The label on the loc and its card tell the same.
  await app.look(id => { lab.choose(id); lab.show('loc') }, loc.id)
  await expect(app.card).toContainText(`${loc.held.toLocaleString('en')}`)
  await app.unfold('Values of this loc only')
  await expect(app.card.getByRole('spinbutton')).toHaveCount(2)
  await expect(app.button('One single hair')).toHaveCount(0)
  // The label of a phone only has room for the length.
  await app.look(() => lab.show(null))
  await expect(app.page.getByRole('group', {name: `Loc ${loc.id}`})).toContainText(`${Math.round(loc.length)} mm${app.phone ? '' : ` · ${loc.root.loose.toFixed(1)} mm loose`}`)
})

test('grown: locs that grow together', async ({app}) => {
  // A year without a hand that separates them, and then the same year with care.
  await app.given({...on, ageDays: 365, 'hair.retwistEvery': 0, 'hair.separateBy': 0})
  const id = await app.look(() => lab.case.pair[0]), ties = (await app.ask('growthOf', id)).neighbours, {page} = app
  expect(ties.length).toBeGreaterThan(1); expect(ties[0].hairs).toBeGreaterThan(10)
  await app.look(id => { lab.choose(id); lab.show('loc') }, id)
  const rows = app.card.getByRole('listitem').getByRole('button')
  await expect(rows).toHaveCount(ties.length)
  // The one that holds most comes first, with what was counted and the pull that parts them.
  for (const [i, {id: name, hairs, joinedMm, holds}] of ties.entries()) {
    if (i) expect(holds).toBeLessThanOrEqual(ties[i - 1].holds)
    await expect(rows.nth(i)).toContainText(name); await expect(rows.nth(i)).toContainText(hairs === 1 ? '1 hair' : `${hairs} hairs`)
    if (joinedMm >= .5) await expect(rows.nth(i)).toContainText(`joined up to ${joinedMm.toFixed(0)} mm`)
    await expect(rows.nth(i)).toContainText(`${holds.toFixed(holds < .1 ? 3 : 2)} N`)
  }
  // A press on one of them shows the two together.
  const shown = await app.look(() => lab.case.pair[1]), next = ties.find(t => t.id !== shown)
  await expect(rows.filter({hasText: shown})).toHaveAttribute('aria-pressed', 'true')
  await rows.filter({hasText: next.id}).click(); await app.still()
  expect(await app.look(() => lab.case.pair)).toEqual(expect.arrayContaining([id, next.id]))
  await expect(rows.filter({hasText: next.id})).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+z'); await app.still()
  // On the first day nothing has grown from one loc into another.
  await app.given({ageDays: 0}); await expect(app.card).toContainText('It shares no hair with the locs beside it.')
})

test('grown: retwists on the time track', async ({app}) => {
  await app.given({...on, ageDays: 60})
  const marks = app.page.getByRole('region', {name: 'Time'}).getByRole('button', {name: /^Usual retwist on day/}), days = await retwists(app, 366)
  if (app.phone) return expect(await marks.count()).toBeLessThanOrEqual(days.length)
  await expect(marks).toHaveCount(days.length)
  await expect(marks.first()).toHaveAccessibleName(`Usual retwist on day ${days[0]}`)
  await marks.first().click()
  const about = app.page.getByRole('dialog', {name: `Usual retwist on day ${days[0]}`}), field = about.locator('[data-setting="hair.retwistEvery"]').getByRole('spinbutton')
  await field.fill('8'); await field.press('Enter'); await app.still()
  expect(await app.value('hair.retwistEvery')).toBe(8)
  const later = await retwists(app, 366)
  expect(later.length).toBeLessThan(days.length)
  await app.page.keyboard.press('Escape')
  await expect(marks).toHaveCount(later.length)
  // Never retwisted.
  await app.openCard('Growth'); await app.type('hair.retwistEvery', 0)
  await expect(marks).toHaveCount(0)
})

test('grown: single hairs stay in their loc', async ({app}) => {
  await app.openCard('Tools'); await app.card.getByRole('button', {name: 'Pull a hair'}).click()
  expect(await app.look(() => lab.state.tool)).toBe('hair')
  await app.given(on)
  expect(await app.look(() => lab.state.tool)).toBe('look')
  // On a phone the card has made room for the hair when the tool was taken.
  if (app.phone) await app.openCard('Tools')
  await expect(app.card.getByRole('button', {name: 'Pull a hair'})).toBeDisabled()
  await expect(app.card).toContainText('Single hairs of grown locs can’t be pulled yet.')
  await app.look(() => lab.show(null))
  if (!app.phone) { await app.page.keyboard.press('h'); await expect(app.told('Single hairs of grown locs')).toBeVisible() }
  expect(await app.look(() => lab.state.tool)).toBe('look')
})

test('grown: found by its name', async ({app}) => {
  await app.menu(/^Real hairs only: turn on/, 'real hairs'); await app.still()
  expect(await app.value('hair.on')).toBe(true)
  for (const [key, card] of [['hair.coilRise', 'Hair'], ['hair.age', 'Head'], ['hair.washEvery', 'Growth']]) {
    await app.menu(hairSettings.find(s => s.key === key).label)
    await expect(app.card).toHaveAttribute('aria-label', card); await expect(app.row(key)).toBeInViewport()
  }
  // What changes nothing in a grown loc is found all the same, and says so.
  await app.page.getByRole('button', {name: /^LocLab/}).click()
  const field = app.page.getByPlaceholder('What do you want to do?')
  for (const older of ['Flyaways', 'Stage', ...switches.map(s => s.label)]) {
    await field.fill(older)
    const entry = app.page.getByRole('option', {name: new RegExp(`^${older}\\s*not for real hairs$`)})
    await expect(entry, older).toBeVisible(); await expect(entry).toHaveAttribute('aria-disabled', 'true')
  }
  await app.page.keyboard.press('Escape'); await app.page.keyboard.press('Escape')
})

test('grown: a long time shows how far it is, and can be stopped', async ({app}) => {
  const {page} = app, day = () => app.value('ageDays'), card = app.loader, line = card.getByRole('progressbar', {name: 'Growing to day 36,500'})
  const years = async () => { await app.look(() => void lab.apply({ageDays: 36500})); await expect(line).toBeVisible() }
  await app.given({...on, ageDays: 0})
  // A hundred years for two locs. Everything stays usable meanwhile.
  await years()
  await expect(card).toContainText(/Growing every hair: day [\d,]+ of 36,500/)
  const before = Number(await line.getAttribute('aria-valuenow'))
  await expect.poll(async () => Number(await line.getAttribute('aria-valuenow'))).toBeGreaterThan(before)
  await card.getByRole('button', {name: 'Stop'}).click()
  await expect(app.told(/^Growing was stopped on day [\d,]+\.$/)).toBeVisible(); await app.still()
  const reached = await day()
  expect(reached).toBeGreaterThanOrEqual(30); expect(reached).toBeLessThan(36500)
  await expect(card).toHaveCount(0)
  // The locs on screen are those of this day.
  expect((await locs(app))[0].length).toBeCloseTo((await grown(app))[0].length, 3)
  await app.look(() => lab.undo()); await app.still(); expect(await day()).toBe(0)
  // By keyboard.
  await years(); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Escape'); await app.still()
  expect(await day()).toBeLessThan(36500); await app.look(() => lab.undo()); await app.still(); expect(await day()).toBe(0)
  // A newer change does not wait for the older one, and nothing of it is lost. Both are one step.
  await years(); await app.look(() => void lab.apply({'hair.turnMm': 8})); await app.look(() => void lab.apply({ageDays: 120})); await app.still()
  expect(await app.values()).toMatchObject({ageDays: 120, 'hair.turnMm': 8}); expect((await locs(app))[0].length).toBeCloseTo((await grown(app))[0].length, 3)
  await app.look(() => lab.undo()); await app.still(); expect(await day()).toBe(0)
  // Taken back while it grows.
  await years(); await app.look(() => lab.undo()); await app.still(); expect(await day()).toBe(0)
})
