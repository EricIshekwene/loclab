// What a person meets first: the opening view, cards, help, old links, and what
// LocLab says when something is missing.
import {alone, expect, setting, test} from './app.mjs'

// What someone sees who opens LocLab for the first time.
test('start: first look', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/')
  await app.page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 60_000})
  await app.still(); await app.opening()
  expect(app.trouble).toEqual([])
  await app.context.close()
})

test('start: cards', async ({app}) => {
  const {page} = app, nav = page.getByRole('navigation', {name: 'Settings'}), panels = page.locator('#panel')
  // One card at a time. A second click, its cross and Esc all close it.
  for (const name of ['Hair', 'Head', 'Growth', 'Tools', 'Tests']) {
    await nav.getByRole('button', {name, exact: true}).click()
    await expect(panels).toHaveCount(1); await expect(panels).toHaveAttribute('aria-label', name)
    await app.landed()
    // The hair moves out of the way of the card.
    expect(await app.free(), `beside the ${name} card`).toBeGreaterThan(.97)
  }
  await nav.getByRole('button', {name: 'Tests', exact: true}).click(); await expect(panels).toHaveCount(0)
  await app.openCard('Hair'); await app.button('Close hair').click(); await expect(panels).toHaveCount(0)
  await app.openCard('Growth'); await page.keyboard.press('Escape'); await expect(panels).toHaveCount(0)
  await app.landed(); expect((await app.framed()).fills).toBeGreaterThan(.85)
})

test('start: help', async ({app}) => {
  const {page} = app
  for (const [entry, title, words] of [['How LocLab works', 'How LocLab works', app.phone ? 'Turn with one finger' : 'Drag to turn'], ['What the model can', 'What the model can and can’t tell you', 'not proof that something is safe on a person'], ['New head', 'New head', 'Mature']]) {
    await app.menu(new RegExp('^' + entry), entry)
    const box = page.getByRole('dialog', {name: title})
    await expect(box).toBeVisible(); await expect(box).toContainText(words)
    await page.keyboard.press('Escape'); await expect(box).toBeHidden()
  }
  // The title and the way out stay while the text runs, and all keys stand on one line below each other.
  await app.menu(/^How LocLab works/, 'How LocLab works')
  const help = page.getByRole('dialog', {name: 'How LocLab works'})
  await help.locator('.scroller').evaluate(e => { e.scrollTop = e.scrollHeight })
  await expect(help.getByRole('heading', {name: 'How LocLab works'})).toBeInViewport({ratio: 1}); await expect(help.getByRole('button', {name: 'Close'})).toBeInViewport({ratio: 1})
  if (!app.phone) { await expect(help.getByText('Redo', {exact: true})).toHaveCount(1); expect(new Set(await help.locator('dd').evaluateAll(list => list.map(e => Math.round(e.getBoundingClientRect().x))))).toHaveProperty('size', 1) }
  await page.keyboard.press('Escape'); await expect(help).toBeHidden()
  // The licences of everything that is built in.
  await app.menu(/^What the model can/, 'What the model can')
  const link = page.getByRole('dialog').getByRole('link', {name: 'the free work of others'})
  const text = await (await page.request.get(await link.evaluate(a => a.href))).text()
  for (const name of ['three', 'react', '@base-ui/react', 'Figtree']) expect(text.toLowerCase()).toContain(name.toLowerCase())
  // The menu itself: by keyboard, and with an answer when nothing fits.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  const field = page.getByPlaceholder('What do you want to do?')
  await app.awaits(field, !app.phone)
  // It starts with the few things that are needed often. All else comes by typing, and "?" is a word for help.
  const options = page.getByRole('option')
  expect(await options.count()).toBeLessThan(14)
  for (const name of [/^New head/, /^Open a file/, /^Save this case/, /^Locked settings/, /^How LocLab works/]) await expect(options.filter({hasText: name})).toHaveCount(1)
  await expect(page.getByText('Type to find any setting, loc, view or test.')).toBeVisible()
  await field.fill('?'); await expect(options.first()).toContainText('How LocLab works'); await expect(options).toHaveCount(2)
  await field.fill('zzzz'); await expect(page.getByText('Nothing with that name.')).toBeVisible()
  await field.fill('gravity'); await page.keyboard.press('Enter')
  await expect(app.card).toHaveAttribute('aria-label', 'Tools'); await expect(app.row('gravity')).toBeInViewport()
})

test('start: messages', async ({app}) => {
  // They stand beside the hair and over no other control, also while a card is open. A small screen has no such place: there they lie over the row with the views for a moment.
  const {page} = app, note = app.told('Another head')
  for (const card of ['', 'Hair']) {
    if (card) await app.openCard(card)
    await app.look(() => void lab.apply({length: 120})); await app.still(); await app.landed()
    await page.getByRole('button', {name: 'Randomize'}).click(); await expect(note).toBeVisible(); await app.still(); await page.waitForTimeout(450)
    const box = await note.boundingBox(), {width, height} = page.viewportSize(), where = card ? 'beside a card' : 'alone'
    expect(box.x, where).toBeGreaterThanOrEqual(8); expect(box.x + box.width, where).toBeLessThanOrEqual(width - 8); expect(box.y + box.height, where).toBeLessThanOrEqual(height - 8)
    const hidden = await page.evaluate(() => {
      const note = document.querySelector('[data-sonner-toast]'), over = (x, y) => note.contains(document.elementFromPoint(x, y))
      return [...document.querySelectorAll('button, [role=tab], input')].filter(el => !note.contains(el) && el.checkVisibility({visibilityProperty: true})).filter(el => { const r = el.getBoundingClientRect(); return r.width && over(r.x + r.width / 2, r.y + r.height / 2) }).map(el => el.getAttribute('aria-label') ?? el.textContent)
    })
    expect(hidden.filter(name => !(app.phone && ['LocLab menu', 'Full head', 'Two locs', 'Scalp'].includes(name))), where).toEqual([])
    expect(await app.free(), `hair that stays in view, ${where}`).toBeGreaterThan(app.phone ? .9 : .97)
    await note.getByRole('button', {name: 'Undo'}).click(); await expect(note).toBeHidden(); await app.still()
  }
})

// On a slow line there is a word from the first moment on, and nothing stands on
// the ground before the head is there, not even a shadow.
test('start: the first moments', async ({browser}, {project}) => {
  let go
  const held = new Promise(open => { go = open })
  const app = await alone(browser, project, '/', async context => {
    await context.route(/\/assets\/index-[^/]*\.js$/, async route => { await held; await route.continue() })
  }, {until: 'commit'}), {page} = app
  // The mark and the word stand where the loader comes next, so the eye stays where it is.
  const middle = async what => { const {x, y, width, height} = await what.boundingBox(); return [x + width / 2, y + height / 2] }, word = page.getByText('Opening LocLab')
  await expect(word).toBeVisible(); await expect(word.locator('svg')).toBeVisible()
  const at = await middle(word)
  go()
  await expect(page.getByRole('status').filter({hasText: 'Opening the full head'})).toBeVisible(); await expect(app.loader).toContainText('Drawing the hair of')
  const then = await middle(app.loader)
  for (const i of [0, 1]) expect(Math.abs(at[i] - then[i]), `pixels from the word to the loader, ${'xy'[i]}`).toBeLessThan(12)
  await expect(page.getByText('Opening LocLab')).toHaveCount(0)
  await page.waitForFunction(() => window.lab?.viewer, null, {timeout: 30_000})
  const grounds = await app.look(async () => {
    const seen = new Set(), {viewer} = lab
    let bald = 0
    for (let i = 0; i < 400 && !(viewer.headLoaded && viewer.floor.group.visible); i++) { seen.add(`${!!viewer.head?.visible}:${viewer.floor.group.visible}`); if (viewer.headLoaded && viewer.head.visible && !viewer.hair.locs.length) bald++; await new Promise(r => setTimeout(r, 25)) }
    return {seen: [...seen], end: viewer.headLoaded && viewer.floor.group.visible, bald}
  })
  expect(grounds.seen).not.toContain('false:true'); expect(grounds.end).toBe(true); expect(grounds.bald, 'looks at a head whose locs are not known yet').toBe(0)
  await app.still(); expect(app.trouble).toEqual([])
  await app.context.close()
})

// The first half of a double click closes a form or opens a card. The second half hit whatever lay under the pointer by then.
test('start: a double click means one thing', async ({app}) => {
  const {page} = app, twice = async what => {
    await what.scrollIntoViewIfNeeded()
    const {x, y, width, height} = await what.boundingBox(), at = [x + width / 2, y + height / 2]
    if (app.phone) { await app.tap(at); await page.waitForTimeout(70); await app.tap(at) } else await page.mouse.dblclick(...at)
  }
  const menu = page.getByRole('dialog', {name: 'LocLab menu'})
  await twice(page.getByRole('button', {name: 'LocLab menu'})); await page.waitForTimeout(400); await expect(menu).toBeVisible()
  await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0)
  await app.openCard('Growth'); const before = await app.look(() => lab.case.settings)
  const list = app.card.getByRole('group', {name: 'What is done'})
  await twice(app.button('Add care on a certain day')); await page.waitForTimeout(400); await expect(list).toBeVisible()
  await twice(list.getByRole('button', {name: 'Retwist', exact: true})); await page.waitForTimeout(400)
  const form = app.card.getByRole('form', {name: 'Add: retwist'}); await expect(form).toBeVisible(); expect(await app.look(() => lab.case.settings)).toEqual(before)
  await twice(form.getByRole('button', {name: 'Cancel', exact: true})); await page.waitForTimeout(400); await expect(form).toHaveCount(0); await expect(list).toHaveCount(0)
  expect(await app.look(() => lab.case.settings)).toEqual(before)
  // Two clicks on the same thing are two.
  await app.openCard('Hair'); const fold = app.card.getByRole('heading', {level: 3}).getByRole('button').first()
  await twice(fold); await page.waitForTimeout(400); await expect(fold).toHaveAttribute('aria-expanded', 'false'); await fold.click(); await expect(fold).toHaveAttribute('aria-expanded', 'true')
})

// The cards and the day told values of another head, or none, until the case had arrived.
test('start: a card before the case is there', async ({browser}, {project}) => {
  let go, held = Promise.resolve()
  const app = await alone(browser, project, '/two-locs', context => context.route(/\/assets\/sim\.worker-[^/]*\.js$/, async route => { await held; await route.continue() })), {page} = app
  await app.still(); await app.look(() => lab.apply({length: 90, ageDays: 20})); await app.still()
  await expect.poll(() => app.look(() => sessionStorage.getItem('loclab-case')?.includes('"length":90'))).toBe(true)
  for (const [address, long, day] of [[page.url(), 90, 20], [null, 151, 0]]) {
    held = new Promise(open => { go = open })
    // A tab that was never there has no case of its own.
    if (address) await page.reload({waitUntil: 'commit'}); else { await app.look(() => sessionStorage.clear()); await page.goto('about:blank'); await page.goto('/two-locs?test', {waitUntil: 'commit'}) }
    await page.waitForFunction(() => window.lab?.viewer, null, {timeout: 30_000})
    await expect(app.time.getByRole('button', {name: new RegExp(`^Day ${day}\\.`)})).toBeVisible()
    await app.openCard('Hair'); await expect(app.row('length').getByRole('spinbutton')).toHaveValue(String(long)); expect(await app.look(() => !!lab.case)).toBe(false)
    go(); await app.still(); await expect(app.row('length').getByRole('spinbutton')).toHaveValue(String(long)); expect(await app.look(() => lab.state.coming)).toBe(null)
  }
  expect(app.trouble).toEqual([]); await app.context.close()
})

// Locs of real hairs stand as soon as the head is there, because LocLab brings along how long and
// how wide they are. Their hairs follow, and only what has to know the hairs waits for them.
test('start: locs of real hairs', async ({browser}, {project}) => {
  test.slow()
  const heads = []
  for (const brought of [true, false]) {
    const asked = []
    let go
    const held = new Promise(open => { go = open })
    const app = await alone(browser, project, '/', async context => {
      // As long as they are not the standard, the page has to ask for them.
      await context.addInitScript(() => {
        const {postMessage} = Worker.prototype
        Worker.prototype.postMessage = function (message, ...rest) { return postMessage.call(this, message?.kind === 'open' ? {...message, change: {...message.change, 'hair.on': true}} : message, ...rest) }
      })
      await context.route(/\/assets\/guides-/, r => { asked.push('guides'); return brought ? r.continue() : r.abort() })
      await context.route(/\/assets\/4c-[^/]*\.bin$/, async r => { asked.push('hairs'); if (brought) await held; await r.continue() })
    }, {until: 'commit'}), {page} = app
    await page.waitForFunction(() => window.lab?.state.shapes === 1, null, {timeout: 60_000})
    expect(asked[0]).toBe('guides')
    heads.push(await app.look(() => lab.viewer.hair.locs.map(({info, rest}) => ({...info, rest: [...rest]}))))
    if (brought) {
      await app.look(() => { lab.ask('growthOf', 'L01.01').then(growth => { window.known = growth.id }) })
      await page.waitForTimeout(500)
      expect(await app.look(() => window.known)).toBeUndefined(); expect(await app.look(() => lab.viewer.hair.complete)).toBe(false)
      go()
      await expect.poll(() => app.look(() => window.known)).toBe('L01.01')
    }
    await app.still(60_000)
    // The two chosen locs have been counted hair by hair.
    expect(await app.look(() => lab.case.grown.map(loc => loc.id))).toEqual(await app.look(() => lab.case.pair))
    expect(app.trouble).toEqual([])
    await app.context.close()
  }
  // Without the file the locs grow here, and are the same. The sine and the logarithm of this browser and of Node, which
  // made the file, can differ in their last digit, so the numbers agree to a hundredth of a micrometre and the keys do not.
  const words = ({key, ...loc}) => JSON.parse(JSON.stringify(loc, (_, x) => typeof x === 'number' ? 0 : x)), numbers = ({key, ...loc}) => JSON.stringify(loc).match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number)
  expect(heads[0]).toHaveLength(134); expect(heads[1].map(words)).toEqual(heads[0].map(words))
  const [a, b] = heads.map(head => head.flatMap(numbers))
  expect(a.length).toBe(b.length); expect(Math.max(...a.map((x, i) => Math.abs(x - b[i])))).toBeLessThan(1e-5)
})

// Every entry leads to what it names, and one that can't be used says why.
test('start: what the menu finds', async ({app}) => {
  const {page} = app, field = page.getByPlaceholder('What do you want to do?'), options = page.getByRole('option'), search = async typed => { if (!await field.isVisible()) await page.keyboard.press('Control+k'); await field.fill(typed) }, close = async () => { await page.keyboard.press('Escape'); await expect(field).toBeHidden() }
  // A slip of the finger is no reason to find nothing.
  for (const [typed, name] of [['lenght', 'Length'], ['gravty', 'Gravity'], ['thicknes', /hick/], ['randomise', 'Randomize']]) { await search(typed); await expect(options.first(), typed).toContainText(name) }
  // Nothing to take back: it is found, and says so.
  while (await app.look(() => lab.case.canUndo)) { await app.look(() => lab.undo()); await app.still() }
  await search('undo'); await expect(options.first()).toHaveText(/Undo\s*nothing to take back/); await expect(options.first()).toHaveAttribute('aria-disabled', 'true')
  // What can't be used may be pale, but the reason has to be read. The checker of the access tests leaves both out.
  expect(await options.first().locator('[data-slot=command-shortcut]').evaluate(el => {
    const brush = document.createElement('canvas').getContext('2d', {willReadFrequently: true}), light = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
    const over = [], alpha = []; for (let at = el; at; at = at.parentElement) { const {backgroundColor, opacity} = getComputedStyle(at); over.unshift([backgroundColor, +opacity]); alpha.push(+opacity) }
    brush.canvas.width = brush.canvas.height = 1; brush.fillStyle = '#fff'; brush.fillRect(0, 0, 1, 1)
    for (const [colour] of over) { brush.fillStyle = colour; brush.fillRect(0, 0, 1, 1) }
    const ground = light(brush.getImageData(0, 0, 1, 1).data); brush.globalAlpha = alpha.reduce((a, b) => a * b, 1); brush.fillStyle = getComputedStyle(el).color; brush.fillRect(0, 0, 1, 1)
    const text = light(brush.getImageData(0, 0, 1, 1).data); return (Math.max(text, ground) + .05) / (Math.min(text, ground) + .05)
  }), 'contrast of the reason').toBeGreaterThanOrEqual(4.5)
  await close(); await app.given({length: 120})
  await search('undo'); await expect(options.first()).toContainText('Undo'); await expect(options.first()).not.toHaveAttribute('aria-disabled', 'true'); await options.first().click(); await app.still(); expect(await app.value('length')).not.toBe(120)
  await search('redo'); await expect(options.first()).not.toHaveAttribute('aria-disabled', 'true'); await close()
  // Two locs are always two.
  await search('number of locs'); await expect(options.filter({hasText: 'Number of locs'})).toHaveCount(0)
  // The day of a retwist is set in the form for it, and on the list as soon as it is planned.
  await search(setting.serviceDay.label); await options.filter({hasText: setting.serviceDay.label}).first().click()
  const form = page.getByRole('form', {name: /^Add: retwist/i})
  await expect(app.card).toHaveAttribute('aria-label', 'Growth'); await expect(form).toBeVisible()
  await app.given({serviceDay: 30})
  await search(setting.capture.label); await options.filter({hasText: setting.capture.label}).first().click(); await expect(app.row('capture')).toBeInViewport()
})

// Reset stood only in a card that nobody opens for that.
test('start: back to the very first head', async ({app}) => {
  const first = await app.values(); await app.given({length: 200})
  await app.menu('Reset everything'); const said = app.told('Everything is back to the start.'); await expect(said).toBeVisible(); expect(await app.value('length')).toBe(first.length)
  await said.getByRole('button', {name: 'Undo'}).click(); await app.still(); expect(await app.value('length')).toBe(200)
})

// "Day 0" did not look like a button, and nobody found how to let time run.
test('start: the day leads to growth', async ({app}) => {
  const {page} = app, day = app.time.getByRole('button', {name: /Type an exact time/}), plate = await day.evaluate(e => getComputedStyle(e).backgroundColor), card = await app.time.evaluate(e => getComputedStyle(e.closest('.floating') ?? e.querySelector('.floating') ?? e).backgroundColor)
  expect(plate).not.toBe(card); expect(plate).not.toMatch(/, 0\)$|transparent/)
  // The round button says what it is on every screen.
  await expect(app.time.getByText('Physics', {exact: true})).toBeVisible()
  await day.click(); const box = page.getByRole('dialog', {name: 'Go to an exact time'}), names = await box.getByRole('button').evaluateAll(list => list.map(b => b.textContent.trim()))
  expect(names[0]).toBe('Watch the hair grow'); await page.keyboard.press('Escape'); await expect(box).toBeHidden()
})

test('start: a mistyped address', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/fullhead')
  await app.page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 60_000})
  await expect(app.page.getByRole('tab', {name: 'Full head'})).toHaveAttribute('aria-selected', 'true'); expect(app.trouble).toEqual([])
  await app.context.close()
})

// Addresses from earlier versions still open the same case.
for (const [address, settings, panel] of [
  ['/two-locs', {ageDays: 0}, ''], ['/TwoLocs.html', {ageDays: 0}, ''], ['/?w=pair', {ageDays: 0}, ''],
  ['/two-locs#growth-30', {ageDays: 30}, 'Growth'], ['/two-locs#growth', {ageDays: 0}, 'Growth'],
  ['/#pair', {ageDays: 0}, ''], ['/#pair-growth', {ageDays: 0}, 'Growth'], ['/#growth90', {ageDays: 90}, 'Growth'],
  ['/#week', {ageDays: 7}, 'With and without care'], ['/#series', {ageDays: 90}, 'With and without care'],
  ['/#contact', {ageDays: 90}, 'Press two roots together'], ['/#trials', {ageDays: 90, scope: 'growth'}, 'Try many heads'],
]) test('start: ' + address, async ({browser}, {project}) => {
  const app = await alone(browser, project, address)
  await app.page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 60_000})
  const {ageDays, patch} = await app.values()
  expect(ageDays).toBe(settings.ageDays); expect(patch).toBe(true)
  if (panel) await expect(app.card).toHaveAttribute('aria-label', panel); else await expect(app.card).toHaveCount(0)
  if (settings.scope) { await expect.poll(() => app.look(() => lab.case.scope)).toBe(settings.scope); await expect.poll(() => app.look(() => lab.case.plan?.cases.length ?? 0)).toBeGreaterThan(0) }
  expect(app.trouble).toEqual([])
  await app.context.close()
})

test('start: failure', async ({browser}, {project}) => {
  // The head does not arrive.
  let app = await alone(browser, project, '/', context => context.route(/\/assets\/head-/, r => r.abort()))
  let said = app.page.getByRole('alert').filter({hasText: 'The head could not be loaded'})
  await expect(said).toBeVisible({timeout: 40_000})
  await app.context.unroute(/\/assets\/head-/)
  await said.getByRole('button', {name: 'Reload the page'}).click()
  await app.page.waitForFunction(() => window.lab?.viewer?.headLoaded, null, {timeout: 40_000})
  await expect(app.page.getByRole('alert')).toHaveCount(0)
  expect(app.trouble).toEqual([])
  await app.context.close()

  // The browser can't draw in 3D.
  app = await alone(browser, project, '/two-locs', context => context.addInitScript(() => {
    const plain = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : plain.call(this, kind, ...rest) }
  }))
  await expect(app.page.getByRole('alert')).toContainText('LocLab needs WebGL 2')
  expect(app.trouble).toEqual([])
  await app.context.close()

  // The graphics card gives up while someone works. The case can still be saved.
  app = await alone(browser, project, '/two-locs#growth-30')
  await app.page.waitForFunction(() => window.lab?.case && !lab.state.task && lab.viewer.hair.complete, null, {timeout: 60_000})
  await app.look(async () => { await lab.apply({length: 120}); await lab.takeHair(5); lab.viewer.renderer.forceContextLoss() })
  said = app.page.getByRole('alert').filter({hasText: 'Your case is kept'})
  await expect(said).toBeVisible()
  const {json} = await app.file(() => said.getByRole('button', {name: 'Save this case first'}).click())
  expect(json.version).toBe('LocLab.3')
  // The page can be loaded again. The case comes back, also what hands did.
  await app.page.waitForFunction(() => sessionStorage.getItem('loclab-file'), null, {timeout: 20_000})
  await said.getByRole('button', {name: 'Reload the page'}).click()
  await app.page.waitForFunction(() => window.lab?.case && !lab.state.task && lab.viewer.hair.complete, null, {timeout: 60_000})
  expect(await app.look(() => [lab.case.settings.ageDays, lab.case.settings.length, lab.case.released.length])).toEqual([30, 120, 1])
  await expect(app.page.getByRole('alert')).toHaveCount(0)
  await app.context.close()
})

// Someone who asked for less motion gets none.
test('start: reduced motion', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs', async () => {}, {reducedMotion: 'reduce'})
  await app.page.waitForFunction(() => window.lab?.case && !lab.state.task && lab.viewer.hair.complete, null, {timeout: 60_000})
  await app.still()
  const steps = await app.look(async () => {
    const {rig} = lab.viewer, seen = new Set()
    lab.face('back')
    for (let i = 0; i < 12; i++) { await new Promise(requestAnimationFrame); seen.add(rig.yaw.toFixed(3)) }
    return seen.size
  })
  expect(steps, 'places on the way to the back').toBeLessThanOrEqual(2)
  await app.page.getByRole('navigation', {name: 'Settings'}).getByRole('button', {name: 'Hair', exact: true}).click()
  const slow = await app.look(() => document.getAnimations().filter(a => (a.effect?.getComputedTiming().duration ?? 0) > 20 && a.playState === 'running').length)
  expect(slow, 'moving parts of the page').toBe(0)
  await app.context.close()
})
