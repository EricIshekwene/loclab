// Things go wrong: a gap in the connection, a helper program that stops, a newer
// LocLab in another tab, a damaged file. The work goes on, or one plain sentence
// says what to do.
import {readFile} from 'node:fs/promises'
import {alone, expect, test} from './app.mjs'

const builder = /\/assets\/builder\.worker-/, skin = /\/assets\/scalp\.worker-/
const begun = app => app.page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 60_000, polling: 60})
const whole = app => app.look(() => lab.viewer.hair.complete && lab.viewer.hair.locs.every(l => l.shown && !l.failed.size))
const warning = app => app.page.locator('[data-sonner-toast][data-type="warning"]').first()
// Programs of LocLab that failed by themselves. A file that the test has kept away is no fault.
const faults = app => app.trouble.filter(text => !/Failed to load resource|ERR_FAILED/.test(text))

test('faults: a worker that does not arrive', async ({browser}, {project}) => {
  let asked = 0
  const app = await alone(browser, project, '/two-locs', context => context.route(builder, r => ++asked === 1 ? r.abort() : r.continue()))
  await begun(app); await app.still()
  expect(await whole(app)).toBe(true); expect(asked).toBeGreaterThan(2)
  // It can also stop while locs grow. They start again with a new one.
  await app.look(() => lab.apply({'hair.on': true})); await app.still(90_000)
  const growing = app.look(() => lab.apply({ageDays: 200}))
  await app.page.waitForFunction(() => lab.state.rising || lab.case.settings.ageDays === 200, null, {polling: 10})
  await app.look(() => { const {worker} = lab.client.builders[0]; worker.terminate(); worker.dispatchEvent(new Event('error')) })
  await growing; await app.still(90_000)
  expect(await app.look(() => lab.case.settings.ageDays)).toBe(200); expect(await whole(app)).toBe(true)
  await app.page.keyboard.press('Control+z'); await app.still(90_000); expect(await app.look(() => lab.case.settings.ageDays)).toBe(0)
  expect(faults(app)).toEqual([])
  await app.context.close()
})

test('faults: nobody makes the hair', async ({browser}, {project}) => {
  let app = await alone(browser, project, '/two-locs', context => context.route(builder, r => r.abort()))
  await expect(app.page.getByRole('alert').filter({hasText: 'A part of LocLab could not be loaded. Check the connection'})).toBeVisible({timeout: 40_000})
  await app.context.close()
  // Without its fine pattern and its layers the skin is plain, and everything else works.
  app = await alone(browser, project, '/two-locs', context => context.route(skin, r => r.abort()))
  await begun(app); await app.still()
  await expect(warning(app)).toContainText('so the picture is not complete. Reload the page to try again. Your case comes back.', {timeout: 30_000})
  await app.fine(.4); await app.finished(); expect(await app.look(() => lab.viewer.settled)).toBe(true)
  await app.look(() => lab.apply({length: 120})); await app.still(); expect(await whole(app)).toBe(true)
  expect(faults(app)).toEqual([])
  await app.context.close()
})

test('faults: a newer version in another tab', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs')
  await begun(app); await app.still()
  // The hair of this case is kept in the browser. Then another tab opens the same storage in a newer form.
  const kept = () => app.look(() => new Promise(resolve => { const open = indexedDB.open('loclab-hair'); open.onsuccess = () => { const db = open.result, all = db.transaction('uses').objectStore('uses').count(); all.onsuccess = () => { db.close(); resolve(all.result) } } }))
  await expect.poll(kept, {timeout: 30_000}).toBeGreaterThan(0)
  const other = await app.context.newPage()
  await other.goto('/licences.txt').catch(() => {})
  const closed = await other.evaluate(() => new Promise(resolve => { const open = indexedDB.open('loclab-hair', 9999); open.onsuccess = () => { open.result.close(); resolve(true) }; open.onblocked = () => setTimeout(() => resolve(false), 5000) }))
  expect(closed, 'this tab lets the other one have the storage').toBe(true)
  await app.page.bringToFront()
  for (const length of [120, 151]) { await app.look(length => lab.apply({length}), length); await app.still(); expect(await whole(app)).toBe(true) }
  await app.look(() => lab.open('head')); await app.look(() => lab.open('pair')); await app.still(); expect(await whole(app)).toBe(true)
  await expect(warning(app)).toHaveCount(0); expect(faults(app)).toEqual([])
  await app.context.close()
})

test('faults: one head', async ({browser}, {project}) => {
  let heads = 0
  const app = await alone(browser, project, '/two-locs', context => context.route(/\/assets\/head-/, async r => { heads++; await new Promise(go => setTimeout(go, 1500)); await r.continue() }))
  await begun(app); await app.fine(.4)
  for (const name of ['Full head', 'Two locs', 'Full head', 'Two locs']) await app.page.getByRole('tab', {name}).click()
  await app.page.waitForFunction(() => lab.viewer.headLoaded, null, {timeout: 60_000}); await app.still()
  // It was loaded once, and it does not stand behind the two locs.
  expect(heads).toBe(1)
  expect(await app.look(() => lab.viewer.shape.children.map(c => c.visible))).toEqual([false])
  // Who does not want to wait for a picture of the full head stops it at once.
  await app.page.getByRole('tab', {name: 'Full head'}).click(); await begun(app)
  await app.menu('Save a picture')
  const stop = app.page.getByRole('button', {name: 'Stop', exact: true}).or(app.page.getByRole('button', {name: 'Cancel', exact: true})).first()
  await stop.click()
  await expect.poll(() => app.look(() => lab.state.task?.text ?? '')).not.toContain('Drawing every hair')
  expect(faults(app)).toEqual([])
  await app.context.close()
})

// Some browsers take nothing into their storage. A promise that the case comes back would be wrong there.
// The computer can take the graphics card away from a page and give it back later. By then the shapes are no longer in the memory of the page.
test('faults: the graphics card stops', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs')
  await begun(app); await app.still()
  await app.look(() => { window.card = lab.viewer.canvas.getContext('webgl2').getExtension('WEBGL_lose_context'); card.loseContext() })
  await expect(app.page.getByRole('alert').filter({hasText: 'The graphics card of this device stopped'})).toBeVisible()
  await app.look(() => card.restoreContext()); await app.page.waitForTimeout(800)
  await app.look(() => { lab.viewer.invalidate(); void lab.apply({length: 90}) }); await app.page.waitForTimeout(1500)
  expect(app.trouble).toEqual([])
  // The case is kept, and there again on the page that is loaded anew.
  await app.page.reload(); await begun(app); await app.still(); expect(await app.look(() => lab.state.broken)).toBe('')
  await app.context.close()
})

test('faults: a browser that keeps nothing', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs', context => context.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError') } }))
  await begun(app); await app.fine(.4); await app.still()
  await expect(app.told('This browser keeps nothing.')).toHaveCount(0)
  await app.given({length: 90}); await expect(app.told('This browser keeps nothing. Save your case before you leave.')).toBeVisible({timeout: 20_000})
  await app.look(() => lab.store.set({broken: 'Something went wrong.'}))
  await expect(app.page.getByRole('alert').filter({hasText: 'Something went wrong.'})).toContainText('This browser can’t keep your case. Save it before you reload.')
  await app.context.close()
})

test('faults: damaged files', async ({app}) => {
  const good = JSON.parse(await readFile(new URL('fixtures/pair-before-redesign.json', import.meta.url), 'utf8'))
  const broken = [{...good, settings: null}, {...good, settings: []}, {...good, pair: 7}, {...good, edits: [null]}, {...good, strands: {}}, {...good, strands: [null, null]}, {...good, rotation: 'x'}, {...good, position: {}}, {...good, released: [{}]},
    {...good, settings: {...good.settings, length: 'long'}}, {...good, settings: {...good.settings, count: 1e9}}, {...good, events: 5}, {...good, locks: 'all'}, {version: 'LocLab.3'}, {version: 'LocLab.Study.9', workspace: 'pair'}, {version: 'LocLab.Square.1'}]
  // What is refused changes nothing. A few of them can be read all the same.
  const said = await app.look(async list => {
    const now = () => JSON.stringify([lab.case.settings, lab.case.steps, lab.case.pair, lab.case.events]), out = []
    for (const record of list) { const before = now(), text = await lab.openRecord(record).then(() => 'opened', e => e.message); out.push([text, text === 'opened' || now() === before]) }
    return out
  }, broken)
  for (const [i, [text, same]] of said.entries()) {
    const name = JSON.stringify(Object.entries(broken[i]).find(([key, value]) => JSON.stringify(value) !== JSON.stringify(good[key])) ?? broken[i]).slice(0, 90)
    expect(same, name).toBe(true)
    if (text === 'opened') continue
    // A sentence for people: no words of the browser.
    expect(text, name).toMatch(/^\p{Lu}[^]*[.!?]$/u)
    expect(text, name).not.toMatch(/undefined|null|is not (a function|iterable)|Cannot read|NaN|\[object/)
  }
  expect(said.filter(([text]) => text !== 'opened').length, JSON.stringify(said)).toBeGreaterThan(9)
  await app.still()
  // The cause of a mistake goes to the console, so that it can be found.
  app.trouble.length = 0
})

test('faults: a case that LocLab breaks on', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs')
  await begun(app); await app.still()
  await app.look(() => lab.apply({length: 120})); await app.still()
  await app.page.waitForFunction(() => sessionStorage.getItem('loclab-file'), null, {timeout: 20_000})
  // The page before never got to the end of opening it.
  await app.look(() => addEventListener('pagehide', () => sessionStorage.setItem('loclab-trying', '1')))
  await app.page.reload()
  await expect(warning(app)).toContainText('Your case could not be opened again, so this is a new one. The old one waits in the menu.', {timeout: 60_000})
  await begun(app); await app.still()
  expect(await app.look(() => lab.case.settings.length)).toBe(151)
  await app.menu(/^Open your last case/, 'last case'); await expect(app.told('Your last case is open.')).toBeVisible({timeout: 60_000}); await app.still()
  expect(await app.look(() => lab.case.settings.length)).toBe(120)
  // The next reload is a usual one again.
  await app.page.waitForFunction(() => sessionStorage.getItem('loclab-trying') === null); await app.page.reload(); await begun(app); await app.still()
  expect(await app.look(() => lab.case.settings.length)).toBe(120)
  await app.context.close()
})
