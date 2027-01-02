// The Scalp view: a square of skin with single hairs. Here only single hairs can be pulled.
import {createRequire} from 'node:module'
import {faults} from './faults.mjs'
import {alone, expect, setting, test} from './app.mjs'

const {Square} = createRequire(import.meta.url)('../lab/scalp/square.js'), {regions, squareUses} = createRequire(import.meta.url)('../lab/scalp/square-settings.js')
test.use({workspace: 'scalp'})

const plot = app => app.look(() => lab.case.plot), out = app => app.look(() => lab.case.released.map(r => r.id))
const line = (app, text) => app.phone ? Promise.resolve() : expect(app.page.getByText(text)).toBeVisible()
// A place where a hair lies under the pointer, as near as possible to the middle of the square.
async function hair(app, not = []) {
  await app.landed()
  // A finger takes the nearest hair within a wider circle than the mouse.
  const spot = await app.look(async ([not, touch]) => {
    const {viewer} = lab, canvas = viewer.renderer.domElement, {info} = viewer.hair.locs[0], middle = viewer.locate(info.normal.map((n, i) => info.root[i] + 2 * n))
    for (let ring = 0; ring < 40; ring++) for (let i = 0; i < Math.max(1, 6 * ring); i++) {
      const turn = 2 * Math.PI * i / Math.max(1, 6 * ring), x = Math.round(middle.x + 4 * ring * Math.cos(turn)), y = Math.round(middle.y + 4 * ring * Math.sin(turn))
      if (document.elementFromPoint(x, y) !== canvas) continue
      const aim = viewer.aimAt(x, y, touch, viewer.pick(x, y)), found = await lab.ask('hairAt', aim.ray, aim.tolerance, aim.pixel, aim.skin)
      if (found && !found.free && !not.includes(found.serial)) return {x, y, id: found.id, serial: found.serial}
    }
    return null
  }, [not, app.phone])
  expect(spot, 'a hair that can be reached').not.toBeNull()
  return spot
}
// A place where the pointer takes just this hair, wherever it stands now.
async function over(app, serial) {
  const spot = await app.look(async ([serial, touch]) => {
    const {viewer} = lab, canvas = viewer.renderer.domElement, {line} = await lab.ask('showHair', serial)
    for (const place of line.slice(1).reverse()) {
      const at = viewer.locate(place), x = Math.round(at.x), y = Math.round(at.y)
      if (!at.inside || document.elementFromPoint(x, y) !== canvas) continue
      const aim = viewer.aimAt(x, y, touch, viewer.pick(x, y)), found = await lab.ask('hairAt', aim.ray, aim.tolerance, aim.pixel, aim.skin)
      if (found?.serial === serial) return {x, y, id: found.id, serial}
    }
    return null
  }, [serial, app.phone])
  expect(spot, `a place over hair ${serial + 1}`).not.toBeNull()
  return spot
}
const label = (app, serial) => app.page.getByRole('group', {name: `Hair ${serial + 1}`, exact: true})
// Real physics puts the tool of this view in the hand: a single hair.
const ready = async app => { await app.physics(true); expect(await app.look(() => lab.state.tool)).toBe('hair') }
// Time stands again: nothing moves by itself. The skin sinks back slowly, after a long pull for up to 40 s.
const rest = app => expect.poll(async () => { const a = await app.look(() => lab.case.ticks); await app.page.waitForTimeout(250); return await app.look(() => lab.case.ticks) - a }, {timeout: 60_000}).toBe(0)

// What someone sees who opens it for the first time, without the steps of other tests.
test('scalp: first look', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/scalp')
  await app.page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 60_000})
  await app.still()
  const {page} = app, {hairs, holes, sideMm, areaMm2} = await plot(app)
  await expect(page.getByRole('tab', {name: 'Scalp'})).toHaveAttribute('aria-selected', 'true')
  await app.opening()
  await line(app, `${sideMm} × ${sideMm} mm of the crown · ${hairs} hairs`)
  // As many hairs as a scalp has on this area, one in most of the holes.
  expect(hairs).toBeGreaterThan(1.2 * areaMm2); expect(hairs).toBeLessThan(holes)
  // Nothing here is about locs, and the hairs stand still until physics is on.
  expect(await page.getByRole('navigation', {name: 'Settings'}).getByRole('button').allInnerTexts()).toEqual(['Hair', 'Head', 'Growth', 'Tools'])
  expect(await app.look(() => [lab.state.tool, lab.state.physics])).toEqual(['look', false])
  await expect(page.getByRole('button', {name: /retwist on day/i})).toHaveCount(0)
  expect(app.trouble).toEqual([])
  await app.context.close()
})

test('scalp: pull a hair', async ({app}) => {
  test.setTimeout(200_000)
  const {page} = app
  // A tap on a hair tells what has to be switched on, and switches it on.
  const idle = await hair(app); await app.tap([idle.x, idle.y])
  await expect(app.told('Switch real physics on to pull hairs.')).toBeVisible(); expect(await out(app)).toEqual([])
  await app.told('Switch real physics on to pull hairs.').getByRole('button', {name: 'Switch on'}).click(); await expect(app.hand).toBeVisible(); await ready(app)
  let spot = await hair(app)
  // So far in millimetres on every screen: twice as far, and many a hair comes out by its root.
  const up = 2.3 * await app.look(() => { const {viewer} = lab; return viewer.rig.density(viewer.locate(viewer.hair.locs[0].info.root).depth) })
  if (!app.phone) {
    await page.mouse.move(spot.x - 3, spot.y); await page.mouse.move(spot.x, spot.y)
    await expect.poll(() => app.look(() => lab.viewer.renderer.domElement.style.cursor)).toBe('grab')
  }
  let peak = 0
  for (const again of [false, true]) {
    await app.drag([spot.x, spot.y], [spot.x + up / 8, spot.y - up], {steps: 6, wait: 60}, async () => {
      await expect(label(app, spot.serial)).toContainText(/ g · [\d.]+ N.*Hair \d+ · skin rises \d+\.\d mm/)
      const {kind, pullN, coilMm} = await app.look(() => lab.case.readings)
      expect(kind).toBe('hair'); expect(pullN).toBeGreaterThan(0); expect(coilMm).toBeGreaterThanOrEqual(0); peak = Math.max(peak, pullN)
    })
    // The hair goes home by itself, and it can be pulled again.
    await expect.poll(() => app.look(() => lab.case.readings.pullN), {timeout: 60_000}).toBeLessThan(.001)
    expect(await out(app)).toEqual([spot.id])
    if (again) break
    await expect(label(app, spot.serial)).toContainText(/(highest pull|drag it)/)
    // While it still swings home, the pointer would find another hair at the place where this one was a moment ago.
    await rest(app); spot = await over(app, spot.serial)
  }
  expect(peak).toBeGreaterThan(0)
  await label(app, spot.serial).getByRole('button', {name: 'Put the hair back'}).click()
  await expect.poll(() => out(app)).toEqual([])
  // With the next hair the one before goes back among the others by itself.
  const first = await hair(app)
  await app.tap([first.x, first.y]); await expect.poll(async () => (await out(app)).length).toBe(1)
  const [one] = await out(app), next = await hair(app, [spot.serial, first.serial])
  // Two quick taps at one spot would go closer.
  await page.waitForTimeout(450); await app.tap([next.x, next.y])
  await expect.poll(async () => { const list = await out(app); return list.length === 1 && list[0] !== one }).toBe(true)
  await app.openCard('Tools'); await app.press('Undo all pulls')
  await expect.poll(() => out(app)).toEqual([])
  await app.button('Close tools').click(); await app.physics(false); await rest(app)
})

// A hair that is let go falls back and takes its label along. Once the buttons of the label came to lie under the hand that
// had just let go, and whoever wanted to take the same hair again pressed one of them.
test('scalp: the label keeps away from the hand', async ({app}) => {
  test.setTimeout(200_000)
  await app.physics(true); await ready(app)
  const first = await hair(app), {serial} = first, mm = await app.look(() => { const {viewer} = lab; return viewer.rig.density(viewer.locate(viewer.hair.locs[0].info.root).depth) })
  // How often a press would meet the label, from the moment of letting go until the hair is home.
  const under = (x, y) => app.look(async ([x, y]) => {
    const end = performance.now() + 1500
    let times = 0
    while (performance.now() < end) { await new Promise(requestAnimationFrame); if (document.elementFromPoint(x, y)?.closest('[role=group]')) times++ }
    return times
  }, [x, y])
  for (const [right, up] of [[1.6, .5], [-1.6, .5], [.1, 1.8], [.6, -.6]]) {
    const {x, y} = await over(app, serial), to = [x + right * mm, y - up * mm]
    await app.drag([x, y], to, {steps: 6, wait: 50})
    expect(await under(...to), `${right} mm to the right and ${up} mm up`).toBe(0)
    await expect(label(app, serial)).toBeVisible(); await rest(app)
  }
  // Whoever goes to the label finds it where it is.
  const box = await label(app, serial).boundingBox(), on = [box.x + box.width - 24, box.y + box.height / 2]
  if (!app.phone) { await app.page.mouse.move(...on, {steps: 6}); await app.page.waitForTimeout(300); expect(await under(...on)).toBeGreaterThan(0) }
  await label(app, serial).getByRole('button', {name: 'Put the hair back'}).click(); await expect.poll(() => out(app)).toEqual([])
  await app.physics(false); await rest(app)
})

test('scalp: pull it out', async ({app}) => {
  await ready(app)
  const {hairs, holes} = await plot(app), spot = await hair(app)
  // Three times as far as the hair is long: something has to give.
  const far = await app.look(() => 3 * lab.case.settings['square.hairMm'] * lab.viewer.rig.density())
  // The message comes when it happens, while the hand still moves.
  await Promise.all([
    expect(app.told(/came out by its root at|snapped .* mm above the skin at/)).toBeVisible({timeout: 60_000}),
    app.drag([spot.x, spot.y], [spot.x, Math.max(24, spot.y - far)], [app.phone ? spot.x + 60 : spot.x + far, 60], {steps: 8, wait: 60}),
  ])
  const lost = await app.look(() => lab.case.readings.lost)
  expect(lost.release + lost.break).toBe(1)
  // A hair that came out by its root leaves its hole empty. One that snapped leaves a stub.
  expect(await plot(app)).toMatchObject({hairs: hairs - lost.release, holes})
  await app.openCard('Tools')
  await expect(app.card.getByText(lost.release ? 'Hairs lost: 1 came out' : 'Hairs lost: 1 snapped')).toBeVisible()
  if (lost.release) {
    // Its hole is still empty after a month. The next hair of this hole comes later.
    await app.given({ageDays: 30})
    expect((await app.ask('hairReadings', spot.serial)).phase).toBe('empty')
    await expect(app.card.getByText('Hairs lost: 1 on earlier days')).toBeVisible()
  }
  await app.press('Put back')
  await expect.poll(() => app.look(() => { const {plot, readings: {lost}} = lab.case; return plot.earlier + lost.release + lost.break })).toBe(0)
  expect((await app.ask('hairReadings', spot.serial)).phase).not.toBe('empty')
  await expect(app.card.getByText(/^Hairs lost:/)).toHaveCount(0)
})

// With physics on and nothing in the hand the message asked for physics, and its button did nothing.
test('scalp: a click says what is missing', async ({app}) => {
  const {page} = app, tool = () => app.look(() => lab.state.tool)
  // On the phone the picture makes room for the bar of the hand first.
  const click = async () => app.tap(await app.landed().then(() => app.look(() => {
    const {viewer} = lab, {width, height} = viewer.rig
    for (let y = height * .3; y < height * .8; y += 5) for (let x = width * .3; x < width * .7; x += 5) { const hit = viewer.pick(x, y); if (hit?.kind === 'head' && !hit.cut && document.elementFromPoint(x, y)?.tagName === 'CANVAS') return [x, y] }
  })))
  await click(); await expect(app.told('Switch real physics on to pull hairs.')).toBeVisible()
  await page.locator('[data-sonner-toast]').getByRole('button', {name: 'Switch on'}).click()
  await expect(app.hand.getByRole('button', {name: 'Pull a hair'})).toHaveAttribute('aria-pressed', 'true')
  await app.hand.getByRole('button', {name: 'Pull a hair'}).click(); expect(await tool()).toBe('look')
  await click(); await expect(app.told('Choose “Pull a hair” first.')).toBeVisible()
  await page.locator('[data-sonner-toast]').getByRole('button', {name: 'Pull a hair'}).click()
  await expect.poll(tool).toBe('hair'); expect(await app.look(() => lab.state.physics)).toBe(true)
})

test('scalp: only single hairs', async ({app}) => {
  const {page} = app
  // There is no loc to pull here.
  await page.keyboard.press('p'); expect(await app.look(() => [lab.state.tool, lab.state.physics])).toEqual(['look', false])
  await page.keyboard.press('h'); await expect.poll(() => app.look(() => [lab.state.tool, lab.state.physics])).toEqual(['hair', true])
  // On a small screen the bar has signs without words, but with the same names.
  await expect(app.hand.getByRole('button')).toHaveCount(2); await expect(app.hand.getByRole('button', {name: 'Pull a hair', exact: true})).toBeVisible()
  await app.openCard('Tools')
  await expect(app.card.getByRole('group', {name: 'Pull'}).getByRole('button')).toHaveText(['Pull a hair'])
  for (const name of ['Turn or move the head', 'Two locs against each other']) await expect(app.button(name)).toHaveCount(0)
  // Without the tool a drag turns the view, also over the hair.
  await app.button('Pull a hair').click(); expect(await app.look(() => lab.state.tool)).toBe('look')
  await expect(app.card.getByText('A drag turns the view now.')).toBeVisible()
  await page.keyboard.press('Escape')
  const {x, y} = await hair(app), before = await app.camera()
  await app.drag([x, y], [x + 60, y]); await app.landed()
  expect(Math.abs((await app.camera()).yaw - before.yaw)).toBeGreaterThan(.1); expect(await out(app)).toEqual([])
  await page.keyboard.press('h')
  expect(await app.look(() => lab.state.tool)).toBe('hair')
})

test('scalp: one hair by its number', async ({app}) => {
  await app.openCard('Tools'); await app.unfold('One single hair')
  const {hairs, holes} = await plot(app), field = app.card.getByRole('spinbutton', {name: `Hair number, 1 to ${holes}`}), named = serial => 'SQ/H' + String(serial + 1).padStart(4, '0')
  // The numbers belong to the holes. Some of them are empty.
  const phases = await app.look(async holes => Promise.all(Array.from({length: holes}, (_, k) => lab.ask('hairReadings', k).then(r => r.phase))), holes)
  expect(phases.filter(phase => phase !== 'empty')).toHaveLength(hairs)
  const serial = phases.findIndex((phase, k) => k > 200 && phase !== 'empty' && phases[k + 1] !== 'empty'), bare = phases.indexOf('empty', 100)
  await field.fill(String(bare + 1)); await field.press('Enter')
  await expect(app.card.getByText('No hair stands in this hole today.')).toBeVisible(); await expect(app.button('Take it out and pull it')).toBeDisabled()
  await field.fill(String(serial + 1)); await field.press('Enter')
  await expect(app.card.getByText(named(serial))).toBeVisible()
  await app.press('Next hair'); await expect(field).toHaveValue(String(serial + 2))
  await app.press('Take it out and pull it')
  await expect.poll(() => out(app)).toEqual([named(serial + 1)])
  await app.press('Pull it'); expect(await app.look(() => lab.state.tool)).toBe('hair')
  const {name, json} = await app.file(() => app.button('Save this hair').click())
  expect(name).toBe(`LocLab-${named(serial + 1).replace('/', '-')}.json`); expect(JSON.stringify(json)).toContain(named(serial + 1))
  await app.press('Put it back'); await expect.poll(() => out(app)).toEqual([])

  // Without a hand on it: cut to a length, then plucked.
  const length = app.card.getByRole('spinbutton', {name: 'Length that stays on the head, mm'})
  const long = () => app.look(async serial => { const {line} = await lab.ask('showHair', serial); return line.slice(1).reduce((sum, p, i) => sum + Math.hypot(...p.map((v, k) => v - line[i][k])), 0) }, serial + 1), before = await long()
  await length.fill('2.5'); await length.press('Enter'); await app.press('Cut it to')
  await expect(app.told(`Hair ${serial + 2} is cut. 2.5 mm of it stay on the head.`)).toBeVisible()
  expect(before).toBeGreaterThan(3); expect(await long()).toBeCloseTo(2.5, 1)
  await app.press('Previous hair'); await expect(field).toHaveValue(String(serial + 1)); await app.press('Pluck it')
  await expect(app.told(new RegExp(`^Hair ${serial + 1} (came out by its root|snapped .* mm above the skin) at `))).toBeVisible()
  const {lost} = await app.look(() => lab.case.readings)
  expect(lost.cut).toBe(1); expect(lost.release + lost.break).toBe(1)
  expect(await plot(app)).toMatchObject({hairs: hairs - lost.release, holes})
  // Lost is lost, until they are put back.
  await app.press('Put back')
  expect(await plot(app)).toMatchObject({hairs, holes}); expect(await long()).toBeCloseTo(before, 1)
})

for (const [name, folds] of [['Hair', ['Thickness and color']], ['Head', ['Exact place']], ['Growth', ['How long hairs grow and rest', 'What changes their speed']]]) {
  test(`scalp: ${name.toLowerCase()} settings`, async ({app}) => {
    test.slow()
    await app.openCard(name)
    for (const fold of folds) await app.unfold(fold)
    const keys = await app.keysIn(app.card)
    expect([...new Set(keys)], 'each setting has one place').toEqual(keys)
    // Everything on the card changes these hairs.
    expect(keys.filter(key => !squareUses.includes(key) && !key.startsWith('square.') && !key.startsWith('scalp.'))).toEqual([])
    for (const key of keys) await app.use(key)
    await app.still()
  })
}

test('scalp: every setting has a place', async ({app}) => {
  const seen = []
  for (const [name, folds] of [['Hair', ['Thickness and color']], ['Head', ['Exact place']], ['Growth', ['How long hairs grow and rest', 'What changes their speed']]]) {
    await app.openCard(name)
    for (const fold of folds) await app.unfold(fold)
    seen.push(...await app.keysIn(app.card))
  }
  expect([...seen].sort()).toEqual([...squareUses, 'square.hairMm', 'square.side', 'square.u', 'square.v'].sort())
})

test('scalp: places', async ({app}) => {
  await app.openCard('Head')
  for (const {id, label: name} of regions) {
    await app.card.getByRole('button', {name, exact: true}).click(); await app.still()
    const now = await plot(app)
    expect(now.place).toBe(id); expect(now.hairs).toBeGreaterThan(400)
    await line(app, `20 × 20 mm of the ${name.toLowerCase()} · ${now.hairs} hairs`)
    // The new place is looked at from outside, with its hair in view.
    const {inside, fills} = await app.framed()
    expect(inside).toBe(1); expect(fills).toBeGreaterThan(.6)
  }
  await app.type('square.side', 30)
  expect((await plot(app)).areaMm2).toBeGreaterThan(700)
  await app.unfold('Exact place'); await app.type('square.u', 12)
  expect((await plot(app)).place ?? '').toBe('')
  await line(app, /^30 × 30 mm of the scalp · /)
})

test('scalp: growth', async ({app}) => {
  const {page} = app, start = await plot(app)
  await app.openCard('Growth')
  await page.getByRole('button', {name: /^Day 0\b/}).click()
  const field = page.getByRole('dialog', {name: 'Go to an exact time'}).getByRole('spinbutton').first()
  await field.fill('90'); await field.press('Enter'); await app.still()
  if (await app.look(() => lab.state.dialog)) await page.keyboard.press('Escape')
  const later = await plot(app)
  expect(await app.value('ageDays')).toBe(90)
  // About 23 mm in three months, as measured on African hair (256 µm a day).
  expect(later.meanMm - start.meanMm).toBeGreaterThan(12); expect(later.meanMm - start.meanMm).toBeLessThan(40)
  await expect(app.card.getByText(`longest ${later.longestMm.toFixed(0)}`)).toBeVisible()
  // Growing on by itself, until it is stopped.
  if (app.phone) await app.button('Close growth').click()
  await app.watchGrowth()
  await expect.poll(() => app.look(() => Number(lab.state.draft.ageDays ?? lab.case.settings.ageDays))).toBeGreaterThan(95)
  await page.getByRole('status').getByRole('button', {name: 'Stop'}).click(); await app.still()
  expect(await app.value('ageDays')).toBeLessThan(365); expect((await plot(app)).meanMm).toBeGreaterThan(later.meanMm)
})

test('scalp: one head in every view', async ({app}) => {
  const {page} = app
  await app.openCard('Head'); await app.type('hair.age', 61); await app.type('width', 1.05)
  await app.openCard('Hair'); await app.type('hair.turnMm', 8)
  const {seed} = await app.values()
  await page.getByRole('tab', {name: 'Two locs'}).click(); await expect.poll(() => app.look(() => lab.state.workspace)).toBe('pair'); await app.still()
  expect(await app.values()).toMatchObject({seed, 'hair.age': 61, width: 1.05, 'hair.turnMm': 8})
  await page.getByRole('tab', {name: 'Scalp'}).click(); await expect.poll(() => app.look(() => lab.state.workspace)).toBe('scalp'); await app.still()
  expect(await app.values()).toMatchObject({seed, 'hair.age': 61, width: 1.05, 'hair.turnMm': 8, 'square.side': 20})
})

test('scalp: undo, lock and randomize', async ({app}) => {
  const {page} = app, before = await app.values()
  await app.openCard('Hair'); await app.type('square.hairMm', 14); await app.type('hair.turnMm', 9)
  await page.keyboard.press('Control+z'); await app.still(); expect(await app.value('hair.turnMm')).toBe(before['hair.turnMm'])
  await page.keyboard.press('Control+z'); await app.still(); expect(await app.value('square.hairMm')).toBe(before['square.hairMm'])
  await app.row('hair.turnMm').getByRole('button', {name: /^Lock/}).click()
  await page.getByRole('button', {name: 'Randomize'}).click(); await app.still()
  const now = await app.values()
  expect(now.seed).not.toBe(before.seed); expect(now['hair.turnMm']).toBe(before['hair.turnMm']); expect(now['hair.age']).not.toBe(before['hair.age'])
  // Another head, but the square itself stays as it is.
  for (const key of ['square.hairMm', 'square.side', 'square.u', 'square.v']) expect(now[key], key).toBe(before[key])
  await page.keyboard.press('Control+z'); await app.still(); expect(await app.values()).toEqual(before)
})

test('scalp: files', async ({app}) => {
  const {page} = app, spot = await hair(app)
  await app.given({ageDays: 20, 'hair.turnMm': 7})
  // On a small screen the bar of the hand takes some room, and the picture moves a little.
  await app.physics(true); const from = await hair(app)
  await app.drag([from.x, from.y], [from.x + 10, from.y - 50], {steps: 10, wait: 30}); await rest(app)
  const kept = await app.look(() => ({settings: lab.case.settings, plot: lab.case.plot, out: lab.case.released.map(r => r.id)}))
  expect(spot.id).toBeTruthy(); expect(kept.out).toEqual([from.id])
  const {name, json} = await app.file(() => app.menu('Save this case'))
  expect(name).toBe(`LocLab-${kept.settings.seed}-scalp-day-20.json`); expect(json.version).toBe('LocLab.Square.1')
  // What was pulled is kept, for a replay.
  await app.openCard('Tools'); await app.unfold('Recording')
  const motion = await app.file(() => app.button('Save the last motion').click())
  expect(motion.json.format).toBe('LocLab.Square.Motion.1'); expect(motion.json.frames.length).toBeGreaterThan(5)
  const picture = await app.file(() => app.menu('Save a picture'))
  expect(picture.name).toBe(`LocLab-${kept.settings.seed}-scalp-day-20.png`); expect(picture.body.subarray(1, 4).toString()).toBe('PNG')
  // Opened again from another view, it comes back as it was.
  await page.getByRole('tab', {name: 'Two locs'}).click(); await expect.poll(() => app.look(() => lab.state.workspace)).toBe('pair'); await app.still()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), app.menu(/^Open a file/, 'Open a file')])
  await chooser.setFiles({name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json))})
  await expect(app.told(`${name} is open.`)).toBeVisible({timeout: 60_000}); await app.still()
  expect(await app.look(() => lab.state.workspace)).toBe('scalp')
  expect(await app.look(() => ({settings: lab.case.settings, plot: lab.case.plot, out: lab.case.released.map(r => r.id)}))).toEqual(kept)
})

test('scalp: menu', async ({app}) => {
  const {page} = app, field = page.getByPlaceholder('What do you want to do?')
  await page.getByRole('button', {name: /^LocLab/}).click()
  // Settings and actions of locs have no effect here, so they are not offered.
  for (const [typed, none] of [['Retwist', /Retwist/], ['parting', /Parting|Part pattern/]]) {
    await field.fill(typed); await expect(page.getByRole('option', {name: none})).toHaveCount(0)
  }
  // Somebody who looks for a loc is told where the locs are.
  await field.fill('L01.06'); await expect(page.getByText('Locs and what belongs to them are in the views Full head and Two locs.')).toBeVisible()
  await field.fill(setting['square.hairMm'].label); await page.getByRole('option', {name: setting['square.hairMm'].label}).first().click()
  await expect(app.card).toHaveAttribute('aria-label', 'Hair'); await expect(app.row('square.hairMm')).toBeVisible()
  // The tests are about two locs, and lead there.
  await app.menu(/^Try many heads.*Tests of two locs/, 'many heads')
  await expect.poll(() => app.look(() => lab.state.workspace)).toBe('pair'); await expect(app.card).toHaveAttribute('aria-label', 'Try many heads')
})

test('scalp: what is left out', async ({app}) => {
  await app.openCard('Hair')
  const part = await app.unfold('What is left out here')
  // The list in plain words. A test in lab/scalp/square.test.mjs checks that it covers all limits of this view.
  const told = Square.prototype.leftOut()
  await expect(part.getByRole('listitem')).toHaveCount(told.length)
  for (const {what} of told) await expect(part.getByText(what)).toBeVisible()
})

test('scalp: layers and light', async ({app}) => {
  const {page} = app
  await page.keyboard.press('v'); await expect(app.card).toHaveAttribute('aria-label', 'What to show')
  await expect(app.card.getByRole('group', {name: 'Layer'}).getByRole('button')).toHaveText(['Hair', 'Roots'])
  for (const name of ['Window', 'Sun', 'Flash', 'Studio']) { await app.card.getByRole('button', {name, exact: true}).click(); await app.finished(); expect(await app.look(() => lab.state.light)).toBe(name.toLowerCase()) }
  await app.card.getByRole('switch', {name: 'Shadows'}).click(); await app.finished(); expect(await app.look(() => lab.state.shadows)).toBe(true)
  await app.card.getByRole('button', {name: 'Roots', exact: true}).click(); await app.finished()
  await app.card.getByRole('button', {name: 'Hair', exact: true}).click(); await app.finished()
})

test('scalp: access', async ({app}) => {
  await faults(app, 'nothing open')
  for (const name of ['Hair', 'Head', 'Growth', 'Tools']) {
    await app.openCard(name)
    const folds = app.card.locator('button[aria-expanded="false"][aria-controls]')
    for (let i = 0; i < 12 && await folds.count(); i++) { await folds.first().click(); await app.page.waitForTimeout(120) }
    await faults(app, name)
  }
  // Without the card the square moves to the middle.
  await app.page.keyboard.press('Escape'); await expect(app.card).toHaveCount(0)
  await ready(app)
  const {x, y, serial} = await hair(app)
  await app.tap([x, y]); await expect(label(app, serial)).toBeVisible()
  await faults(app, 'a hair in the hand')
})
