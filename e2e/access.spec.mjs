// For people who use a keyboard or a screen reader. axe looks for everything
// that a program can find: names, roles, contrast, focus.
import {expect, test} from './app.mjs'
import {faults} from './faults.mjs'

test('access: cards', async ({app}) => {
  await faults(app, 'nothing open')
  for (const name of ['Hair', 'Head', 'Growth', 'Tools', 'Tests']) {
    await app.openCard(name)
    await faults(app, name)
    // Everything that is folded away as well.
    const folds = app.card.locator('button[aria-expanded="false"][aria-controls], [data-slot="collapsible-trigger"][aria-expanded="false"]')
    for (let i = 0; i < 12 && await folds.count(); i++) { await folds.first().click(); await app.page.waitForTimeout(120) }
    await faults(app, name + ', unfolded')
  }
  await app.page.keyboard.press('v'); await expect(app.card).toHaveAttribute('aria-label', 'What to show')
  await faults(app, 'What to show')
})

test('access: test pages', async ({app}) => {
  await app.given({ageDays: 30})
  for (const name of ['Try many heads', 'With and without care', 'Press two roots together', 'Hairs that touch over time', 'Hairs that cross over']) {
    await app.openTest(name)
    if (name === 'Try many heads') await app.press('Make twelve trials')
    if (name === 'Hairs that touch over time') await app.press('Scan this day')
    await app.still()
    await faults(app, name)
  }
})

test('access: a loc, tools and messages', async ({app}) => {
  const {page} = app, id = await app.look(() => lab.case.pair[0])
  await app.tap(await app.on(id, .4)); await expect.poll(() => app.look(() => lab.case.selected)).toBe(id)
  await faults(app, 'a chosen loc')
  await page.getByRole('group', {name: 'Loc ' + id}).getByRole('button', {name: 'Details'}).click()
  await app.unfold('Values of this loc only'); await app.unfold('One single hair')
  await faults(app, 'card of a loc')
  await page.keyboard.press('h'); await app.look(() => lab.setTool('hair'))
  await app.menu('Apply changes together')
  await app.menu('Randomize'); await app.still()
  await faults(app, 'tool, collected changes and a message')
})

test('access: dialogs', async ({app}) => {
  const {page} = app
  // On a phone the keyboard waits for a tap, because it would hide half of the list.
  await page.keyboard.press('Control+k'); await app.awaits(page.getByPlaceholder('What do you want to do?'), !app.phone)
  await faults(app, 'menu')
  await page.keyboard.press('Escape')
  for (const entry of ['How LocLab works', 'What the model can', 'New head']) {
    await app.menu(new RegExp('^' + entry), entry); await expect(page.getByRole('dialog')).toBeVisible()
    await faults(app, entry)
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toBeHidden()
  }
  await page.getByRole('region', {name: 'Time', exact: true}).getByRole('button', {name: /^Day|Type an exact time/}).click()
  await expect(page.getByRole('dialog', {name: 'Go to an exact time'})).toBeVisible()
  await faults(app, 'exact time')
})

// What a setting means: one short sentence, and "More" opens the rest right there, by mouse as well as by finger.
test('access: an explanation', async ({app}) => {
  const {page} = app, about = page.locator('[data-slot=popover-content][data-open]'), press = part => app.phone ? part.tap() : part.click()
  await app.openCard('Hair'); const name = app.row('length').getByRole('button', {name: 'Length', exact: true})
  await press(name); await expect(about.locator('[data-main]')).toHaveText('Usual length of a loc on day 0.'); await expect(about).not.toContainText('Length differences')
  await faults(app, 'an explanation')
  await press(about.getByRole('button', {name: 'More about length'})); await expect(about).toContainText('“Length differences” makes some longer and some shorter.')
  await faults(app, 'an explanation with all there is to know')
  // All of it lies on the screen.
  const {x, y, width, height} = await about.boundingBox(), screen = page.viewportSize()
  expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(0); expect(x + width).toBeLessThanOrEqual(screen.width); expect(y + height).toBeLessThanOrEqual(screen.height)
  await press(about.getByRole('button', {name: 'Less about length'})); await expect(about).not.toContainText('Length differences')
  await page.keyboard.press('Escape'); await expect(about).toHaveCount(0); await expect(app.card).toBeVisible()
  // A switch says it in its own row, and a kind of care in its form.
  await app.openCard('Growth'); await app.look(() => lab.plan('retwist')); const form = app.card.getByRole('form', {name: 'Add: retwist'})
  await press(form.getByRole('button', {name: 'More about retwist'})); await expect(form.getByRole('button', {name: 'Less about retwist'})).toBeVisible()
  await faults(app, 'a kind of care with all there is to know')
  await app.look(() => lab.store.set({plan: null}))
})

// A tip that stood open over a window took the key for itself.
test('access: one Esc for a window under a tip', async ({app}) => {
  if (app.phone) return
  const {page} = app, box = page.getByRole('dialog', {name: 'Go to an exact time'}), tip = page.locator('[data-slot=tooltip-content][data-open]')
  const open = async () => { await app.time.getByRole('button', {name: /Type an exact time/}).click(); await expect(box).toBeVisible() }
  await open(); await box.getByRole('button', {name: 'Watch the hair grow'}).hover(); await expect(tip).toBeVisible()
  await page.keyboard.press('Escape'); await expect(box).toBeHidden(); await expect(tip).toHaveCount(0)
  // What can't be taken as it was typed goes first, and the window stays.
  const field = box.getByRole('spinbutton', {name: 'Time'})
  await open(); await field.fill('abc'); await box.getByRole('button', {name: 'Watch the hair grow'}).hover(); await expect(tip).toBeVisible()
  await page.keyboard.press('Escape'); await expect(field).toHaveValue('0'); await page.waitForTimeout(300); await expect(box).toBeVisible()
  await page.keyboard.press('Escape'); await expect(box).toBeHidden()
})

test('access: keyboard only', async ({app}) => {
  test.skip(app.phone, 'a phone has no keyboard')
  const {page} = app, focused = () => page.evaluate(() => { const e = document.activeElement; return e === document.body ? '' : e.getAttribute('aria-label') || e.textContent.trim() })
  // Tab reaches everything on screen, and one can see where it is.
  // The way starts where an earlier test left off, so it is over when the first control comes again.
  const seen = new Set()
  for (let i = 0, first; i < 60; i++) {
    await page.keyboard.press('Tab')
    const name = await focused(); if (!name) continue
    if (name === first && seen.size > 5) break
    first ??= name
    if (seen.has(name)) continue
    seen.add(name)
    const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.boxShadow !== 'none' || s.outlineStyle !== 'none' })
    expect.soft(ring, 'a mark around ' + name).toBe(true)
  }
  for (const name of ['Hair', 'Head', 'Growth', 'Tools', 'Tests', 'Front', 'Randomize', 'Real physics', 'Time']) expect.soft([...seen].some(n => n.startsWith(name)), name).toBe(true)

  // Open a card, change a setting with the arrow keys and close it again.
  await page.getByRole('navigation', {name: 'Settings'}).getByRole('button', {name: 'Hair', exact: true}).focus()
  await page.keyboard.press('Enter'); await expect(app.card).toHaveAttribute('aria-label', 'Hair')
  const thumb = app.row('length').getByRole('slider'), before = await app.value('length')
  for (let i = 0; i < 30 && !await thumb.evaluate(e => e === document.activeElement); i++) await page.keyboard.press('Tab')
  await expect(thumb).toBeFocused()
  await page.keyboard.press('ArrowRight'); await app.still(); expect(await app.value('length')).toBeGreaterThan(before)
  await page.keyboard.press('Escape'); await expect(app.card).toHaveCount(0)
  expect(await focused()).toBe('Hair')

  // The head itself: turn, zoom, and everything back in view.
  await page.locator('canvas').focus()
  const start = await app.camera()
  await page.keyboard.press('ArrowLeft'); await app.landed(); expect((await app.camera()).yaw).not.toBeCloseTo(start.yaw, 2)
  await page.keyboard.press('+'); await app.landed(); expect((await app.camera()).tall).toBeLessThan(start.tall * .95)
  await page.keyboard.press('f'); await app.landed(); expect((await app.framed()).inside).toBe(1)
})
