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
    if (bar) { w.texts.add(card.querySelector('[role=status]').textContent); w.steps.add(bar.getAttribute('aria-valuetext')); w.shares.push(Number(bar.getAttribute('aria-valuenow'))) }
    requestAnimationFrame(look)
  }
  look()
})
const watched = app => app.look(async () => {
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
  const w = window.watched; window.watched = null; return {texts: [...w.texts], steps: [...w.steps], shares: w.shares, unfinished: w.unfinished, shown: w.shown, build: w.build, now: lab.viewer.strands.build} })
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
  const known = ['Working out how the hair lies', 'Moving apart hairs that overlap', 'Drawing the hair of both locs', 'Adding light and shadow']
  expect(texts).toEqual(['Growing to day 200']); expect(steps.filter(step => step && !known.includes(step))).toEqual([]); expect(steps).toContain(known[2])
  expect(shares.every((share, i) => !i || share >= shares[i - 1]), 'it never goes back').toBe(true)
})

test('loader: a newer change takes the place of an older one', async ({app}) => {
  await watch(app)
  await goTo(app, 300); await expect(app.loader).toContainText('Growing to day 300')
  await app.look(() => { void lab.apply({ageDays: 20}) })
  await expect(app.loader).toContainText('Growing to day 20'); await app.still()
  const {unfinished, shown} = await watched(app)
  expect(unfinished).toBe(0); expect(shown, 'day 300 never came on screen').toBe(1); expect(await app.value('ageDays')).toBe(20)
  // Undo, a new head and another view work the same way.
  for (const [what, text] of [[() => app.page.getByRole('button', {name: 'Undo', exact: true}).click(), /./], [() => app.page.getByRole('button', {name: 'Randomize'}).click(), /./], [() => app.page.getByRole('tab', {name: 'Scalp'}).click(), /Opening the scalp/i]]) {
    await watch(app); await what(); await expect(app.loader).toContainText(text); await app.still()
    const {unfinished, shown} = await watched(app); expect(unfinished, String(text)).toBe(0); expect(shown, String(text)).toBe(1)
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
