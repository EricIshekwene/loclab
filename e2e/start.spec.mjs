// What a person meets first: the opening view, cards, help, old links, and what
// LocLab says when something is missing.
import {expect, Studio, test} from './app.mjs'

// A page of its own, for what must not touch the page that the other tests share.
async function alone(browser, project, address, prepare = async () => {}, options = {}) {
  const {viewport, deviceScaleFactor, isMobile, hasTouch, userAgent, baseURL} = project.use
  const context = await browser.newContext({viewport, deviceScaleFactor, isMobile, hasTouch, userAgent, baseURL, acceptDownloads: true, ...options}), app = new Studio(context, project.name === 'phone')
  await prepare(context)
  app.page = await context.newPage()
  app.page.on('pageerror', e => app.trouble.push(e.message))
  const [path, hash = ''] = address.split('#')
  await app.page.goto(path + (path.includes('?') ? '&' : '?') + 'test' + (hash && '#' + hash))
  return app
}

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
  for (const [entry, title, words] of [['How LocLab works', 'How LocLab works', 'Drag to turn'], ['What the model can', 'What the model can and can’t tell you', 'not proof that something is safe on a person'], ['New head', 'New head', 'Mature']]) {
    await app.menu(new RegExp('^' + entry), entry)
    const box = page.getByRole('dialog', {name: title})
    await expect(box).toBeVisible(); await expect(box).toContainText(words)
    await page.keyboard.press('Escape'); await expect(box).toBeHidden()
  }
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
  await field.fill('zzzz'); await expect(page.getByText('Nothing with that name.')).toBeVisible()
  await field.fill('gravity'); await page.keyboard.press('Enter')
  await expect(app.card).toHaveAttribute('aria-label', 'Tools'); await expect(app.row('gravity')).toBeInViewport()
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
  await app.look(() => lab.viewer.renderer.forceContextLoss())
  said = app.page.getByRole('alert').filter({hasText: 'The case itself is still there'})
  await expect(said).toBeVisible()
  const {json} = await app.file(() => said.getByRole('button', {name: 'Save this case first'}).click())
  expect(json.version).toBe('LocLab.3')
  await app.context.close()
})

// Someone who asked for less motion gets none.
test('start: reduced motion', async ({browser}, {project}) => {
  const app = await alone(browser, project, '/two-locs', async () => {}, {reducedMotion: 'reduce'})
  await app.page.waitForFunction(() => window.lab?.case && !lab.state.task && lab.viewer.hair.first === undefined, null, {timeout: 60_000}).catch(() => {})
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
