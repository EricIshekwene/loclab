// While hair is made, the last picture stays and a card says what is being done. Hair that is only there in part is never shown.
import {alone, expect, test} from './app.mjs'

// Writes down, picture by picture, what somebody sees from here on.
const watch = app => app.look(() => {
  const w = window.watched = {texts: new Set(), steps: new Set(), shares: [], unfinished: 0, shown: 0, build: 0}, {viewer} = lab
  let veiled = viewer.veiled
  const look = () => {
    if (window.watched !== w) return
    const card = document.querySelector('[data-slot=loader]'), bar = card?.querySelector('[role=progressbar]')
    if (!viewer.veiled && !viewer.hair.complete) w.unfinished++
    if (veiled && !viewer.veiled) { w.shown++; w.build = viewer.strands.build }
    veiled = viewer.veiled
    if (bar) { w.texts.add(card.querySelector('[role=status]').textContent); w.steps.add(bar.getAttribute('aria-valuetext')); w.shares.push([card.querySelector('[role=status]').textContent, Number(bar.getAttribute('aria-valuenow'))]) }
    requestAnimationFrame(look)
  }
  look()
})
const watched = app => app.look(async () => {
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
  const w = window.watched; window.watched = null; return {texts: [...w.texts], steps: [...w.steps], shares: w.shares, unfinished: w.unfinished, shown: w.shown, build: w.build, now: lab.viewer.strands.build} })
// The bar never goes back as long as the same thing is made.
const forward = shares => shares.every(([text, share], i) => !i || shares[i - 1][0] !== text || share >= shares[i - 1][1])
const goTo = async (app, day) => {
  await app.time.getByRole('button', {name: /Type an exact time/}).click()
  const dialog = app.page.getByRole('dialog', {name: 'Go to an exact time'}), field = dialog.getByRole('spinbutton', {name: 'Time'})
  await field.fill(String(day)); await field.press('Enter'); await expect(dialog).toBeHidden()
}

test('loader: new hair comes once, and as a whole', async ({app}) => {
  const [id] = await app.look(() => lab.case.pair), label = app.page.getByRole('group', {name: 'Loc ' + id})
  await app.look(id => lab.choose(id), id); await expect(label).toBeVisible()
  await watch(app); await goTo(app, 200)
  await expect(app.loader).toContainText('Growing to day 200'); await expect(app.loader.getByRole('progressbar', {name: 'Growing to day 200'})).toBeVisible()
  // The names step aside, because the hair they point at is not there yet.
  await expect(label).toBeHidden()
  // It stands over the middle of the model.
  const card = await app.loader.locator('> div').boundingBox(), {centre, width, height} = await app.look(() => { const {centre, width, height} = lab.viewer.rig; return {centre, width, height} })
  expect(Math.abs(card.x + card.width / 2 - width / 2 - centre.x)).toBeLessThan(2); expect(Math.abs(card.y + card.height / 2 - height / 2 - centre.y)).toBeLessThan(2)
  await app.still(); await expect(app.loader).toHaveCount(0); await expect(label).toBeVisible()
  // Nothing changes after that: the hairs of both locs had met before they were drawn.
  await app.page.waitForTimeout(2500)
  const {texts, steps, shares, unfinished, shown, build, now} = await watched(app)
  expect(unfinished, 'pictures with a part of the hair').toBe(0); expect(shown, 'how often new hair came').toBe(1); expect(now, 'hair made again later').toBe(build)
  // The first steps can be over before the card is there.
  const known = ['Working out how the hair lies', 'Working out how 2 locs hang', 'Moving apart hairs that overlap', 'Drawing the hair of both locs', 'Adding light and shadow']
  expect(texts).toEqual(['Growing to day 200']); expect(steps.filter(step => step && !known.includes(step))).toEqual([]); expect(steps).toContain(known[3])
  expect(forward(shares), 'it never goes back').toBe(true)
})

test('loader: a newer change takes the place of an older one', async ({app}) => {
  await watch(app)
  // So far ahead that it can't be ready before the next one is asked for.
  await goTo(app, 1400); await expect(app.loader).toContainText('Growing to day 1,400')
  await app.look(() => { void lab.apply({ageDays: 20}) })
  // It waited for up to a minute until the hairs of day 1,400 had got out of each other's way. Its bar starts from the beginning.
  await expect(app.loader).toContainText('Growing to day 20', {timeout: 5000}); await app.still()
  const {unfinished, shown, shares} = await watched(app), started = shares.find(([text]) => text === 'Growing to day 20')[1]
  expect(forward(shares)).toBe(true); expect(started).toBeLessThan(61)
  expect(unfinished).toBe(0); expect(shown, 'day 1,400 never came on screen').toBe(1); expect(await app.value('ageDays')).toBe(20)
  // What never came on screen is no step either.
  await app.look(() => lab.undo()); await app.still(); expect(await app.value('ageDays')).toBe(0); await app.look(() => lab.redo()); await app.still(); expect(await app.value('ageDays')).toBe(20)
  // Undo, a new head and another view work the same way. Hair that is still at hand can be there before the loader.
  for (const [what, name, text] of [[() => app.page.getByRole('button', {name: 'Undo', exact: true}).click(), 'undo'], [() => app.page.getByRole('button', {name: 'Randomize'}).click(), 'another head', /./], [() => app.page.getByRole('tab', {name: 'Scalp'}).click(), 'another view', /Opening the scalp/i]]) {
    await watch(app); await what(); if (text) await expect(app.loader).toContainText(text); await app.still()
    const {unfinished, shown} = await watched(app); expect(unfinished, name).toBe(0); expect(shown, name).toBe(1)
  }
  await app.look(() => lab.open('pair')); await app.still()
})

// A long jump in time can take a while. After a few seconds the loader offers to take it back, by its button or by Esc.
test('loader: what takes long can be taken back', async ({app}) => {
  const cancel = app.loader.getByRole('button', {name: 'Cancel'}), long = () => app.look(() => lab.viewer.hair.locs.map(l => l.info.length)), before = await long()
  for (const way of [() => cancel.click(), () => app.page.keyboard.press('Escape')]) {
    await app.look(() => { void lab.apply({ageDays: 1400}) })
    await expect(app.loader).toBeVisible(); await expect(cancel).toHaveCount(0)
    await expect(cancel).toBeVisible(); await way()
    await expect.poll(() => app.value('ageDays')).toBe(0); await app.still()
    expect(await long()).toEqual(before)
  }
})

// After decades the locs are metres long. They look for their place at rest round by round, and everything else can have its turn between two rounds.
test('loader: a jump of decades', async ({app}) => {
  test.setTimeout(240_000)
  const {page} = app, cancel = app.loader.getByRole('button', {name: 'Cancel'}), hangs = 'Working out how 2 locs hang', long = () => app.look(() => lab.viewer.hair.locs.map(l => l.info.length)), before = await long()
  // Everything that was asked for is answered.
  const free = (ms = 6000) => page.waitForFunction(() => !lab.client.waiting.size && !lab.state.making && !lab.viewer.veiled, null, {timeout: ms})
  const jump = async () => { await watch(app); await app.look(() => { void lab.apply({ageDays: 18262}) }); await expect(app.loader).toContainText('Growing to day 18,262') }
  for (const [i, way] of [() => cancel.click(), () => page.keyboard.press('Escape')].entries()) {
    await jump(); await expect(cancel).toBeVisible(); await way(); await free()
    const {shares, steps, shown} = await watched(app); expect(forward(shares), 'it never goes back').toBe(true); expect(shown, 'pictures of other hair').toBeLessThan(2)
    // The second time they are known already.
    if (!i) expect(steps).toContain(hangs)
    expect(await app.value('ageDays')).toBe(0); await app.still(); expect(await long()).toEqual(before)
  }
  // Another day takes its place, and so does another view. What was asked for last counts.
  await jump(); await app.look(() => { void lab.apply({ageDays: 30}) }); await expect(app.loader).toContainText('Growing to day 30'); await free(15_000); expect(await app.value('ageDays')).toBe(30)
  await app.look(() => lab.undo()); await app.still(); expect(await long()).toEqual(before)
})
// Nothing is lost while a view is still closed: it can be given up, and the old one is there as before.
test('loader: a view that takes long can be given up', async ({app}) => {
  test.setTimeout(240_000)
  const {page} = app, cancel = app.loader.getByRole('button', {name: 'Cancel'}), view = name => page.getByRole('tab', {name}), steps = await app.look(() => lab.case.steps)
  await app.look(() => lab.apply({ageDays: 1500})); await app.still(90_000); const was = await app.look(() => lab.viewer.strands.rows.map(row => row.key))
  for (const way of [() => cancel.click(), () => page.keyboard.press('Escape')]) {
    await view('Full head').click(); await expect(app.loader).toContainText('Opening the full head'); await expect(app.loader).toContainText('Working out how 134 locs hang')
    await expect(cancel).toBeVisible(); await way(); await expect(app.loader).toContainText('Stopping'); await expect(app.told('Stopped. The view is as it was.')).toBeVisible({timeout: 15_000})
    await expect(view('Two locs')).toHaveAttribute('aria-selected', 'true'); await app.still(); expect(await app.look(() => [lab.state.workspace, lab.case.settings.ageDays, lab.viewer.hair.locs.length])).toEqual(['pair', 1500, 2])
  }
  expect(await app.look(() => lab.viewer.strands.rows.map(row => row.key))).toEqual(was)
  await app.look(() => lab.undo()); await app.still(); expect(await app.look(() => lab.case.steps)).toBeGreaterThanOrEqual(steps)
})
// What takes longest after years is that the hairs of both locs get out of each other's way. A view and a file can be given up then as well.
test('loader: a view or a file whose hairs still meet can be given up', async ({app}) => {
  const {page} = app, cancel = app.loader.getByRole('button', {name: 'Cancel'}), view = name => page.getByRole('tab', {name}), now = () => app.look(() => [lab.state.workspace, lab.case.workspace, lab.case.settings.ageDays, lab.case.settings.length, lab.viewer.hair.locs.length, lab.case.canUndo])
  const ways = [() => cancel.click(), () => page.keyboard.press('Escape')], meets = async what => { await expect(app.loader).toContainText(what); await expect(app.loader).toContainText('Moving apart hairs that overlap'); await expect(cancel).toBeVisible() }
  const before = await now()
  for (const way of ways) {
    await app.look(() => { const {workspace: view, settings, locks, edits, pair, events} = lab.case; void lab.run('Opening a test', () => lab.openRecord({version: 'LocLab.Light.1', view, settings: {...settings, ageDays: 1600, length: 90}, locks, edits, pair, events}), true) })
    await meets('Opening a test'); await way(); await expect(app.told('Stopped. The case is as it was.').last()).toBeVisible({timeout: 5000}); await app.still(); expect(await now()).toEqual(before)
  }
  await view('Scalp').click(); await app.still(); await app.given({ageDays: 1600}); const there = await now()
  for (const way of ways) {
    await view('Two locs').click(); await meets('Opening two locs'); await way(); await expect(app.told('Stopped. The view is as it was.').last()).toBeVisible({timeout: 5000})
    await expect(view('Scalp')).toHaveAttribute('aria-selected', 'true'); await app.still(); expect(await now()).toEqual(there)
  }
  // Nothing of it is left: both locs are there as before once the day is taken back.
  await app.look(() => lab.undo()); await app.still(); await view('Two locs').click(); await app.still(); expect((await now()).slice(0, 5)).toEqual(before.slice(0, 5))
})

test('loader: nothing can be done to hair that is not there yet', async ({app}) => {
  const before = await app.camera(), from = await app.beside()
  await goTo(app, 250); await expect(app.loader).toBeVisible()
  // A drag and the wheel would move a picture that stands still.
  await app.drag(from, [from[0] - 80, from[1] + 20]); if (!app.phone) await app.page.mouse.wheel(0, -240)
  await app.still(); const now = await app.camera()
  expect(now.yaw).toBeCloseTo(before.yaw, 5); expect(now.pitch).toBeCloseTo(before.pitch, 5)
  await app.drag(from, [from[0] - 80, from[1] + 20]); await app.landed(); expect((await app.camera()).yaw).not.toBeCloseTo(before.yaw, 2)
})

// Each card works something out for the case on screen. It asked again with every word about the case, and the hairs never got their turn.
test('loader: an open card asks once', async ({app}) => {
  await app.look(() => { const {client} = lab, {ask} = client; window.asked = []; client.ask = make => { const message = make(0); window.asked.push(message.method ?? message.kind); return ask.call(client, make) } })
  for (const [card, day] of [['Growth', 150], ['Hair', 90], ['Head', 60]]) {
    await app.openCard(card); await app.look(() => { window.asked = [] })
    await goTo(app, day); await app.still(20_000)
    const asked = await app.look(() => window.asked)
    expect(asked.length, `${card}: ${asked.join(' ')}`).toBeLessThan(8)
  }
  await app.look(() => { delete lab.client.ask })
})

// More than fifty words about the progress can arrive in one heap. Each of them once left a change behind, and the page broke.
test('loader: many steps at once', async ({app}) => {
  await app.look(() => lab.store.set({making: {text: 'A test', step: 'hair', grown: false}, hairs: 0})); await expect(app.loader).toBeVisible()
  const bar = app.loader.getByRole('progressbar')
  await app.look(() => new Promise(done => {
    const {port1, port2} = new MessageChannel(); let n = 0
    port1.onmessage = ({data}) => { lab.store.set({hairs: data / 200}); if (++n === 200) done() }
    for (let i = 1; i <= 200; i++) port2.postMessage(i)
  }))
  await expect.poll(async () => Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(80)
  await app.look(() => lab.store.set({making: null})); await expect(app.loader).toHaveCount(0)
})

// The bar stood at 0% for seconds and then at 97%, as if it had got stuck. Where nothing can be counted no number stands beside it, and a band of light runs over the bar.
test('loader: a part whose end nobody knows', async ({app}) => {
  const band = app.loader.locator('[data-slot=progress-band]'), bar = app.loader.getByRole('progressbar'), at = async () => Number(await bar.getAttribute('aria-valuenow'))
  const show = (step, hairs = 0) => app.look(([step, hairs]) => lab.store.set({making: {text: 'A test', step, grown: false}, hairs}), [step, hairs])
  await show('work'); await expect(app.loader).toBeVisible(); await expect(band).toHaveCount(1); await expect(app.loader).not.toContainText('%')
  // It moves: after a moment it is somewhere else.
  const place = () => band.evaluate(e => e.getBoundingClientRect().x), before = await place(); await expect.poll(async () => Math.abs(await place() - before)).toBeGreaterThan(20)
  await show('hair', .5); await expect(band).toHaveCount(0); await expect(app.loader).toContainText(/\d+%/); const half = await at(); expect(half).toBeGreaterThan(20)
  await show('light', 1); await expect(band).toHaveCount(1); await expect(app.loader).not.toContainText('%'); expect(await at()).toBeGreaterThan(half)
  await app.look(() => lab.store.set({making: null})); await expect(app.loader).toHaveCount(0)
})

// A long name without a space made the line wider than the card, and the bar with its number lay outside of it.
test('loader: a file with a long name', async ({app}) => {
  const {json} = await app.file(() => app.menu('Save this case')), name = `LocLab-${'0123456789'.repeat(9)}.json`
  json.settings['hair.on'] = true; json.settings.ageDays = 1e15
  await app.look(([name, text]) => { const data = new DataTransfer(); data.items.add(new File([text], name, {type: 'application/json'})); document.querySelector('main').dispatchEvent(new DragEvent('drop', {dataTransfer: data, bubbles: true, cancelable: true})) }, [name, JSON.stringify(json)])
  await expect(app.loader).toContainText('Opening LocLab-0123'); await expect(app.loader).toContainText('of 1,000,000,000,000,000')
  const wrong = await app.loader.evaluate(card => {
    const box = card.getBoundingClientRect(), out = [...card.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !e.classList.contains('sr-only') && e.dataset.slot !== 'progress-band' && (r.left < box.left - 1 || r.right > box.right + 1) })
    return {out: out.map(e => `${e.tagName} ${e.dataset.slot ?? ''} ${(e.textContent ?? '').slice(0, 30)}`), page: box.left >= 0 && box.right <= innerWidth}
  })
  expect(wrong).toEqual({out: [], page: true})
  await app.page.keyboard.press('Escape'); await expect(app.told('Stopped. The case is as it was.')).toBeVisible({timeout: 30_000}); await app.still()
})

// The locs once hung in the air for seconds, without the scalp under them.
test('loader: a page that is loaded again', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs'), {page} = app
  await app.still(); await app.fine(.4); await app.given({length: 120}); await app.landed()
  // The case is kept a moment after the last change.
  await page.waitForTimeout(1500)
  await page.addInitScript(() => {
    const seen = window.seen = {bare: 0, covered: 0, shown: 0, texts: []}
    const look = () => {
      const {viewer, state} = window.lab ?? {}
      if (viewer?.hair.locs.length) {
        if (viewer.veiled) { seen.covered++; if (seen.now === false) seen.shown++; seen.now = true } else { if (!viewer.hair.complete || viewer.hair.waits || !viewer.patch.hull) seen.bare++; seen.now = false }
        if (state.making && !seen.texts.includes(state.making.text)) seen.texts.push(state.making.text)
      }
      requestAnimationFrame(look)
    }
    look()
  })
  await page.reload(); await page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 60_000}); await app.still(); await page.waitForTimeout(1500)
  const seen = await app.look(() => window.seen)
  expect(await app.value('length')).toBe(120)
  expect(seen.covered).toBeGreaterThan(0); expect(seen.bare, 'pictures of locs without their scalp or their hairs').toBe(0); expect(seen.shown, 'how often the loader came back').toBe(0); expect(seen.texts).toEqual(['Opening two locs'])
  expect(app.trouble).toEqual([])
  await app.context.close()
})
