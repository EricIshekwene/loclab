// The case stays with the person: over views, reloads, files and the browser's
// Back button.
import {readFile} from 'node:fs/promises'
import {alone, expect, test} from './app.mjs'

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))
const tab = (app, name) => app.page.getByRole('tab', {name}).click()
const view = app => app.look(() => lab.state.workspace)
const lines = app => app.look(() => lab.viewer.hair.locs.map(l => [...l.live]))
// A file is opened as if it had been chosen in the menu.
async function give(app, name, record) {
  const [chooser] = await Promise.all([app.page.waitForEvent('filechooser'), app.menu(/^Open a file/, 'Open a file')])
  await chooser.setFiles({name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(record))})
}
const begun = app => app.page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 60_000, polling: 60})

test('history: steps of all views', async ({app}) => {
  const {page} = app, usual = await app.value('diameter')
  await app.given({length: 120})
  await app.look(() => lab.takeHair(5)); await app.still()
  await tab(app, 'Scalp'); await app.still()
  await app.given({diameter: usual + 1})
  await tab(app, 'Two locs'); await app.still()
  const seen = () => app.look(() => [lab.state.workspace, lab.case.settings.length, lab.case.settings.diameter, lab.case.released.length])
  expect(await seen()).toEqual(['pair', 120, usual + 1, 0])
  // One press, one step. What an earlier step did with the hand comes back with it.
  await page.keyboard.press('Control+z'); await app.still(); expect(await seen()).toEqual(['pair', 120, usual, 1])
  await page.keyboard.press('Control+z'); await app.still(); expect(await seen()).toEqual(['pair', 120, usual, 0])
  await page.getByRole('button', {name: 'Redo'}).click(); await app.still(); expect(await seen()).toEqual(['pair', 120, usual, 1])
  // In the Scalp view nobody sees a hair of a loc. So the step is taken back where it was made.
  await tab(app, 'Scalp'); await app.still()
  await page.keyboard.press('Control+z'); await expect(app.told('That step was made in the view “Two locs”.')).toBeVisible()
  await app.still(); expect(await seen()).toEqual(['pair', 120, usual, 0])
  await expect(page.getByRole('tab', {name: 'Two locs'})).toHaveAttribute('aria-selected', 'true')
  expect(new URL(page.url()).pathname).toBe('/two-locs')
})

// A square of scalp shows nothing of a length. Without a word it looked as if undo had done nothing.
test('history: a step that only the locs show', async ({app}) => {
  const {page} = app, usual = await app.value('length'), wide = await app.value('width')
  await app.given({length: 120}); await app.given({width: wide + .05})
  await tab(app, 'Scalp'); await app.still()
  // The width of the head is seen here too, so nothing has to be said.
  await page.keyboard.press('Control+z'); await app.still(); expect(await app.value('width')).toBe(wide); await expect(page.locator('[data-sonner-toast]')).toHaveCount(0)
  await page.keyboard.press('Control+z'); await app.still(); expect(await app.value('length')).toBe(usual); expect(await view(app)).toBe('scalp')
  await expect(app.told(`is ${usual} mm again. The locs show it, this square of scalp doesn’t.`)).toBeVisible()
})

test('history: places of undo and redo', async ({app}) => {
  const undo = app.page.getByRole('button', {name: 'Undo'}), redo = app.page.getByRole('button', {name: 'Redo'})
  await app.given({length: 120}); await app.given({length: 110})
  const at = await undo.boundingBox()
  await expect(redo).toBeDisabled()
  await undo.click(); await app.still(); await expect(redo).toBeEnabled()
  expect(await undo.boundingBox()).toEqual(at)
  await undo.click(); await app.still(); expect(await undo.boundingBox()).toEqual(at)
})

test('history: files of another view', async ({app}) => {
  const {page} = app, head = await read('fixtures/study-before-redesign.json'), crown = JSON.parse(await readFile(new URL('../examples/crown-730.json', import.meta.url), 'utf8'))
  await app.given({length: 120}); await app.look(() => lab.takeHair(5)); await app.still()
  // Save the square, then go on with the two locs.
  await tab(app, 'Scalp'); await app.still()
  const {json: square} = await app.file(() => app.menu('Save this case'))
  await tab(app, 'Two locs'); await app.still()
  const before = await lines(app), steps = await app.look(() => lab.case.steps)
  // A damaged file leaves everything as it is, also the view.
  for (const bad of [{...square, hairs: 3}, {...crown, independentPair: false, strands: []}]) {
    await give(app, 'bad.json', bad)
    const said = page.locator('[data-sonner-toast][data-type="warning"]').first()
    await expect(said).toBeVisible(); await app.still()
    expect(await view(app)).toBe('pair'); expect(await lines(app)).toEqual(before); expect(await app.look(() => lab.case.steps)).toBe(steps)
    await expect(said).toBeHidden()
  }
  await give(app, 'square.json', square)
  await expect(app.told('square.json is open.')).toBeVisible({timeout: 60_000}); await app.still()
  expect(await view(app)).toBe('scalp')
  await app.told('square.json is open.').getByRole('button', {name: 'Undo'}).click(); await app.still()
  expect(await view(app)).toBe('pair'); expect(await lines(app)).toEqual(before); expect(await app.look(() => lab.case.released.length)).toBe(1)
  // A trial plan of another view leaves the case as it is.
  const values = await app.values()
  await tab(app, 'Scalp'); await app.still()
  await give(app, 'study.json', head)
  await expect(app.told('The trial plan is open.')).toBeVisible({timeout: 60_000}); await app.still()
  expect(await view(app)).not.toBe('scalp')
  const {patch: _, ...now} = await app.values(), {patch: _was, ...was} = values
  for (const [key, value] of Object.entries(was)) expect(now[key], key).toEqual(value)
})

test('history: reload and the browser’s Back', async ({browser}, {project}) => {
  // It opens LocLab five times.
  test.setTimeout(240_000)
  const app = await alone(browser, project, '/two-locs'), {page} = app
  await begun(app); await app.fine(.4); await app.still()
  const path = () => new URL(page.url()).pathname
  await app.given({length: 120, ageDays: 30}); await app.look(() => lab.takeHair(5)); await app.still()
  const id = await app.look(() => lab.case.released[0].id)
  await tab(app, 'Scalp'); await app.still(); expect(path()).toBe('/scalp'); await expect(page).toHaveTitle('Scalp · LocLab')
  await page.goBack(); await app.still(); expect(path()).toBe('/two-locs'); expect(await view(app)).toBe('pair'); expect(await app.value('length')).toBe(120)
  await page.goForward(); await app.still(); expect(await view(app)).toBe('scalp')
  await page.goBack(); await app.still()
  await app.look(() => lab.setLayer('roots'))
  // The whole case is kept when nothing has happened for a second. Its first line names the state that it holds, as the light part does.
  // Two views can stand at the same step, so the view counts as well.
  await page.waitForFunction(() => { const {mark} = JSON.parse(sessionStorage.getItem('loclab-case') ?? '{}'); if (!mark) return false; const [[, steps, view]] = JSON.parse(mark); return steps === lab.case.steps && view === lab.case.workspace && sessionStorage.getItem('loclab-file')?.startsWith(mark + '\n') }, null, {timeout: 20_000})
  const before = await lines(app)
  await page.reload(); await expect(app.told('Your case is back.')).toBeVisible({timeout: 30_000}); await begun(app); await app.still()
  expect(await app.look(() => [lab.state.workspace, lab.state.layer, lab.case.settings.length, lab.case.settings.ageDays, lab.case.released[0]?.id])).toEqual(['pair', 'roots', 120, 30, id])
  expect(await lines(app)).toEqual(before)
  // One that LocLab kept before locs hung by their own weight comes back with locs that do, not with the high arches of that time.
  await app.look(() => { for (const key of ['loclab-case', 'loclab-file']) sessionStorage.setItem(key, sessionStorage.getItem(key).replace('"hangs":true,', '')) })
  await page.reload(); await expect(app.told('What you had pulled is at rest again.')).toBeVisible({timeout: 30_000}); await begun(app); await app.still()
  expect(await app.look(() => [lab.case.settings.hangs, lab.case.settings.length, lab.case.settings.ageDays, lab.case.released.length])).toEqual([true, 120, 30, 0])
  // Reloaded right after a change, the light part has to do.
  await app.look(() => { void lab.apply({length: 100}) }); await app.still(); await page.reload(); await begun(app); await app.still()
  expect(await app.value('length')).toBe(100)
  // A new visit starts anew. The last case waits in the menu.
  await page.goto('/?test'); await begun(app); await app.fine(.4); await app.still()
  expect(await app.look(() => [lab.state.workspace, lab.case.settings.length])).toEqual(['head', 151])
  await app.menu(/^Open your last case/, 'last case'); await expect(app.told('Your last case is open.')).toBeVisible({timeout: 60_000}); await app.still()
  expect(await app.look(() => [lab.state.workspace, lab.case.settings.length])).toEqual(['pair', 100])
  expect(app.trouble).toEqual([])
  await app.context.close()
})

// The tab that was left last used to become the last case, even if nobody had touched it since.
test('history: the last case of two tabs', async ({browser}, {project}) => {
  test.setTimeout(200_000)
  const app = await alone(browser, project, '/two-locs'), first = app.page
  const kept = length => app.page.waitForFunction(length => JSON.parse(localStorage.getItem('loclab-case') ?? '{}').light?.settings.length === length, length, {timeout: 20_000})
  await begun(app); await app.fine(.4); await app.still(); await app.given({length: 90}); await kept(90)
  const second = app.page = await app.context.newPage()
  await second.goto('/two-locs?test'); await begun(app); await app.fine(.4); await app.still(); await app.given({length: 60}); await kept(60)
  await second.goto('about:blank'); await first.goto('about:blank')
  await second.goto('/?test'); await begun(app); await app.fine(.4); await app.still()
  await app.menu(/^Open your last case/, 'last case'); await expect(app.told('Your last case is open.')).toBeVisible({timeout: 60_000}); await app.still()
  expect(await app.look(() => [lab.state.workspace, lab.case.settings.length])).toEqual(['pair', 60])
  await app.context.close()
})

test('history: a view chosen before the first one is there', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/')
  await app.page.getByRole('tab', {name: 'Two locs'}).click()
  await begun(app); await app.still()
  // What is on screen is what the tab says.
  expect(await app.look(() => [lab.state.workspace, lab.case.workspace, lab.viewer.hair.locs.length])).toEqual(['pair', 'pair', 2])
  await expect(app.page.getByRole('tab', {name: 'Two locs'})).toHaveAttribute('aria-selected', 'true')
  await tab(app, 'Scalp'); await tab(app, 'Two locs'); await tab(app, 'Scalp'); await app.still()
  expect(await app.look(() => [lab.state.workspace, lab.case.workspace, !!lab.case.plot])).toEqual(['scalp', 'scalp', true])
  expect(app.trouble).toEqual([])
  await app.context.close()
})

test('history: a view that can’t be opened', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs', context => context.route(/\/assets\/4c-.*\.bin/, r => r.abort()))
  await begun(app); await app.fine(.4); await app.still()
  await tab(app, 'Scalp')
  const said = app.page.locator('[data-sonner-toast][data-type="warning"]').first()
  await expect(said).toBeVisible({timeout: 30_000}); await expect(said).toContainText('The hairs of the scalp could not be loaded. Check the connection, then try again.'); await app.still()
  expect(await app.look(() => [lab.state.workspace, lab.case.workspace])).toEqual(['pair', 'pair'])
  await expect(app.page.getByRole('tab', {name: 'Two locs'})).toHaveAttribute('aria-selected', 'true')
  // With the connection back it opens.
  await app.context.unroute(/\/assets\/4c-.*\.bin/)
  await tab(app, 'Scalp'); await expect.poll(() => app.look(() => !!lab.case?.plot), {timeout: 30_000}).toBe(true); await app.still()
  await app.context.close()
})

test('history: time and collected changes go along', async ({app}) => {
  const {page} = app
  // Time that is running reaches the next view.
  await app.watchGrowth()
  await page.waitForFunction(() => Number(lab.state.draft.ageDays) > 20, null, {polling: 30})
  await tab(app, 'Scalp'); await app.still()
  expect(await app.value('ageDays')).toBeGreaterThan(20)
  await page.keyboard.press('Control+z'); await app.still(); expect(await app.value('ageDays')).toBe(0)
  await tab(app, 'Two locs'); await app.still()
  // Collected changes wait through a change of view and through growing.
  await app.look(() => { lab.collect(true); void lab.apply({length: 120}) })
  await tab(app, 'Scalp'); await app.page.waitForFunction(() => !lab.state.task)
  await app.watchGrowth(); await page.waitForFunction(() => Number(lab.state.draft.ageDays) > 5, null, {polling: 30}); await page.keyboard.press('Space')
  await page.waitForFunction(() => !lab.state.growing)
  expect(await app.look(() => [lab.state.draft.length, lab.state.draft.ageDays > 5, lab.case.settings.length])).toEqual([120, true, 151])
  await page.getByRole('button', {name: 'Apply'}).click()
  await expect.poll(() => app.value('length')).toBe(120); expect(await app.value('ageDays')).toBeGreaterThan(5)
  await app.look(() => lab.collect(false)); await app.still()
})

test('history: undo while changes wait', async ({app}) => {
  // Three changes at once: the first is on its way, the others wait. Undo takes the newest.
  const seen = await app.look(async () => {
    void lab.apply({length: 140}); await new Promise(r => setTimeout(r)); void lab.apply({length: 130}); const last = lab.apply({length: 120})
    lab.undo(); lab.undo()
    await last
    return lab.case.settings.length
  })
  await app.still(); expect(seen).toBe(140); expect(await app.value('length')).toBe(140)
  await app.page.getByRole('button', {name: 'Redo'}).click(); await app.still(); expect(await app.value('length')).toBe(130)
  await app.page.getByRole('button', {name: 'Redo'}).click(); await app.still(); expect(await app.value('length')).toBe(120)
  await app.page.keyboard.press('Control+z'); await app.still(); expect(await app.value('length')).toBe(130)
})

// A step forward was lost when the step back before it had not been answered yet.
test('history: back and forth without a pause', async ({app}) => {
  await app.given({length: 140}); await app.given({length: 120})
  for (const [keys, long] of [['zy', 120], ['zzyy', 120], ['zyz', 140], ['y', 120]]) {
    for (const key of keys) await app.page.keyboard.press('Control+' + key)
    await app.still(); expect(await app.value('length'), `Ctrl and ${[...keys].join(', ')}`).toBe(long)
  }
})

// Time was stopped and taken back before the picture of its last day was there.
test('history: undo right after time was stopped', async ({app}) => {
  const {page} = app, day = () => app.value('ageDays')
  await app.watchGrowth(); await page.waitForFunction(() => Number(lab.state.draft.ageDays) > 5, null, {polling: 30})
  await page.keyboard.press('Space'); await page.keyboard.press('Control+z')
  await app.still(); expect(await day()).toBe(0)
  // Nothing of it comes back later by itself.
  await page.waitForTimeout(2600); await app.still(); expect(await day()).toBe(0)
  await page.getByRole('button', {name: 'Redo'}).click(); await app.still(); expect(await day()).toBeGreaterThan(5)
  await page.keyboard.press('Control+z'); await app.still(); expect(await day()).toBe(0)
})
