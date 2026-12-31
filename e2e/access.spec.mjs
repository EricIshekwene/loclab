// For people who use a keyboard or a screen reader. axe looks for everything
// that a program can find: names, roles, contrast, focus.
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {expect, test} from './app.mjs'

const source = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
async function faults(app, where) {
  await app.page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity))
  if (!await app.look(() => !!window.axe)) await app.page.evaluate(source)
  const found = await app.look(async () => {
    const {violations} = await axe.run(document, {resultTypes: ['violations'], iframes: false})
    return violations.map(v => ({impact: v.impact, what: `${v.id} (${v.help}): ${v.nodes.slice(0, 5).map(n => n.target.join(' ')).join(' | ')}`}))
  })
  expect.soft(found.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.what), where).toEqual([])
  return found
}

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
  await page.keyboard.press('Control+k'); await expect(page.getByPlaceholder('What do you want to do?')).toBeFocused({focused: !app.phone})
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

test('access: keyboard only', async ({app}) => {
  test.skip(app.phone, 'a phone has no keyboard')
  const {page} = app, focused = () => page.evaluate(() => { const e = document.activeElement; return e === document.body ? '' : e.getAttribute('aria-label') || e.textContent.trim() })
  // Tab reaches everything on screen, and one can see where it is.
  const seen = new Set()
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    const name = await focused(); if (!name || seen.has(name)) { if (seen.size > 5) break; continue }
    seen.add(name)
    const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.boxShadow !== 'none' || s.outlineStyle !== 'none' })
    expect.soft(ring, 'a mark around ' + name).toBe(true)
  }
  for (const name of ['Hair', 'Head', 'Growth', 'Tools', 'Tests', 'Front', 'Randomize', 'Grow']) expect.soft([...seen].some(n => n.startsWith(name)), name).toBe(true)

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
