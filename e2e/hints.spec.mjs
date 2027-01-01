// Whatever one hovers says what it does, or why it can't be used right now.
import {expect, test} from './app.mjs'

test.skip(({isMobile}) => !!isMobile, 'a finger does not hover')

// Controls on screen without a word about them. Those that have their explanation beside them are marked as well.
const silent = app => app.look(() => {
  const shown = e => { const {width, height} = (e.matches('input[type=range]') ? e.parentElement : e).getBoundingClientRect(); return width > 2 && height > 2 && e.checkVisibility({visibilityProperty: true}) && !e.closest('[inert]') && e.getAttribute('aria-hidden') !== 'true' }
  return [...new Set([...document.querySelectorAll('button, a[href], input, [role=tab], [role=switch], [role=slider], [role=radio], [role=combobox]')].filter(e => shown(e) && !e.closest('[data-hint], [data-sonner-toaster], [role=dialog][aria-modal=true], [cmdk-root]'))
    .map(e => `${e.getAttribute('role') ?? e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') || e.textContent || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 60)}"`))]
})
// What lies in closed folds is not in the page, and a closed fold names nothing that it opens.
const unfold = async app => {
  const folds = app.card.locator('h3 > button[aria-expanded="false"], button[aria-expanded="false"][aria-controls]:not([role=combobox])')
  for (let i = 0; i < 24 && await folds.count(); i++) { await folds.first().click(); await app.page.waitForTimeout(60) }
  await expect(folds).toHaveCount(0); await app.page.waitForTimeout(260)
}

for (const [view, cards] of [['pair', ['Hair', 'Head', 'Growth', 'Tools', 'Tests']], ['scalp', ['Hair', 'Head', 'Growth', 'Tools']]]) test(`hints: every control of ${view === 'pair' ? 'Two locs' : 'the Scalp'}`, async ({app}) => {
  await app.look(view => lab.open(view), view); await app.still()
  expect.soft(await silent(app), 'nothing open').toEqual([])
  for (const name of cards) { await app.openCard(name); await unfold(app); expect.soft(await silent(app), name).toEqual([]) }
  await app.page.keyboard.press('Escape'); await app.page.keyboard.press('v'); await expect(app.card).toHaveAttribute('aria-label', 'What to show'); expect.soft(await silent(app), 'What to show').toEqual([])
})

test('hints: what opens on demand', async ({app}) => {
  const {page} = app, [id] = await app.look(() => lab.case.pair)
  await app.physics(true); expect.soft(await silent(app), 'real physics').toEqual([]); await app.physics(false)
  await app.time.getByRole('button', {name: /Type an exact time/}).click(); await expect(page.getByRole('dialog', {name: 'Go to an exact time'})).toBeVisible(); expect.soft(await silent(app), 'exact time').toEqual([])
  await page.keyboard.press('Escape')
  await app.look(id => lab.choose(id), id); await expect.poll(() => app.look(() => lab.case.selected)).toBe(id); await app.look(() => lab.show('loc')); await expect(app.card).toHaveAttribute('aria-label', 'Loc ' + id); await unfold(app); expect.soft(await silent(app), 'a loc').toEqual([])
  for (const name of ['Try many heads', 'With and without care', 'Press two roots together', 'Hairs that touch over time', 'Hairs that cross over']) { await app.openTest(name); await unfold(app); expect.soft(await silent(app), name).toEqual([]) }
  // Locs of real hairs have cards of their own.
  await app.given({'hair.on': true, ageDays: 40}); await app.openCard('Growth'); await unfold(app); expect.soft(await silent(app), 'growth of real hairs').toEqual([])
  await app.button('Add care on a certain day', false).click().catch(() => {}); expect.soft(await silent(app), 'care').toEqual([])
})

// What stands there only because the pointer rests on something may not stop the keys.
test('hints: keys do their work beside them', async ({app}) => {
  const {page} = app, tip = page.locator('[data-slot=tooltip-content][data-open]'), about = page.locator('[data-slot=popover-content][data-open]'), physics = () => app.look(() => lab.state.physics)
  await page.getByRole('tab', {name: 'Scalp'}).hover(); await expect(tip).toBeVisible()
  await page.keyboard.press('Space'); await expect.poll(physics).toBe(true)
  await page.mouse.move(700, 420); await page.getByRole('tab', {name: 'Scalp'}).hover(); await expect(tip).toBeVisible()
  await page.keyboard.press('Escape'); await expect.poll(physics).toBe(false); await expect(tip).toHaveCount(0)
  await app.openCard('Hair')
  const slider = await app.row('length').locator('[data-slot="slider-track"]').boundingBox(), rest = async () => { await page.mouse.move(700, 420); await page.mouse.move(slider.x + .2 * slider.width, slider.y + 2); await expect(about).toBeVisible() }
  await rest(); await page.keyboard.press('3'); await expect.poll(() => app.look(() => lab.state.facing)).toBe('back')
  await rest(); await page.keyboard.press('Escape'); await expect(app.card).toHaveCount(0); await expect(about).toHaveCount(0)
})

test('hints: they come and go', async ({app}) => {
  const {page} = app, tip = page.locator('[data-slot=tooltip-content][data-open]'), about = page.locator('[data-slot=popover-content][data-open]')
  const away = async () => { await page.mouse.move(700, 420); await expect(tip).toHaveCount(0); await expect(about).toHaveCount(0) }
  // A tool, and what can't be used: that says why.
  await page.getByRole('tab', {name: 'Scalp'}).hover(); await expect(tip).toContainText('A small square cut out of the scalp'); await away()
  await app.openCard('Tools')
  const undo = app.button('Undo all pulls'); await expect(undo).toBeDisabled(); await undo.hover(); await expect(tip).toContainText('Nothing has been pulled yet'); await away()
  // The day under the pointer, which goes along with it.
  const track = await app.time.getByRole('slider', {name: 'Time'}).evaluate(e => { const r = e.closest('[data-hint]').getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.width] })
  await page.mouse.move(track[0] + .25 * track[2], track[1]); await expect(tip).toContainText('Day 91'); await page.mouse.move(track[0] + .5 * track[2], track[1]); await expect(tip).toContainText(/Day 18[23]/); await away()
  // What a setting means stands beside the card, so that it hides neither the number nor the slider. It is gone at the first press.
  await app.openCard('Hair')
  const row = app.row('length'), slider = await row.locator('[data-slot="slider-track"]').boundingBox(), card = await app.card.boundingBox()
  await page.mouse.move(slider.x + .2 * slider.width, slider.y + 2); await expect(about).toContainText('Length of each loc on day 0')
  const box = await about.boundingBox(); expect(box.x).toBeGreaterThanOrEqual(card.x + card.width - 1)
  expect(await app.look(() => document.activeElement.closest('[data-slot=popover-content]'))).toBeNull()
  await page.mouse.down(); await expect(about).toHaveCount(0); await page.mouse.up(); await app.still(); await away()
  // A press on the name keeps it open, until the next press beside it.
  await row.getByRole('button', {name: 'Length', exact: true}).click(); await page.mouse.move(900, 420); await page.waitForTimeout(500); await expect(about).toBeVisible()
  await page.keyboard.press('Escape'); await expect(about).toHaveCount(0); await expect(app.card).toBeVisible()
  // What is in the hand of somebody with a keyboard says the same.
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab')
  await app.look(() => document.querySelector('[role=tab][aria-selected=true]').focus()); await page.keyboard.press('ArrowRight'); await expect(tip).toBeVisible()
})

// A tooltip stays while the pointer is on it, so that it can be read at leisure. What lies under it still has to be reached.
test('hints: none is in the way', async ({app}) => {
  const {page} = app, tip = page.locator('[data-slot=tooltip-content][data-open]')
  // What a closed part holds stands beside the card, not over the next part.
  for (const name of ['Hair', 'Growth', 'Tools']) {
    await app.openCard(name); await app.landed(); const card = await app.card.boundingBox(), folds = app.card.locator('h3 > button')
    for (let i = 0; i < await folds.count(); i++) {
      await page.mouse.move(700, 420); await folds.nth(i).scrollIntoViewIfNeeded(); await folds.nth(i).hover()
      await page.waitForTimeout(700); if (!await tip.count()) continue
      const box = await tip.boundingBox(); expect(box.x, `${name}: ${await folds.nth(i).textContent()}`).toBeGreaterThanOrEqual(card.x + card.width - 1)
    }
  }
  // Where a tooltip still lies over another control, a press there reaches that control.
  await app.openCard('Hair'); await app.landed()
  const teen = app.button('Teen'); await expect(teen).toHaveAttribute('aria-pressed', 'false')
  await page.mouse.move(700, 420); await app.button('Lock length').hover(); await expect(tip).toBeVisible()
  const a = await tip.boundingBox(), b = await teen.boundingBox(), left = Math.max(a.x, b.x), right = Math.min(a.x + a.width, b.x + b.width), top = Math.max(a.y, b.y), bottom = Math.min(a.y + a.height, b.y + b.height)
  expect(Math.min(right - left, bottom - top), 'the tooltip lies over the button below').toBeGreaterThan(3)
  await page.mouse.move((left + right) / 2, (top + bottom) / 2, {steps: 4}); await expect(tip).toBeVisible(); await page.mouse.down(); await page.mouse.up()
  await expect(teen).toHaveAttribute('aria-pressed', 'true'); await app.still()
})
