// Typing a number into a card: what is understood, what the limits say, and
// fingers that only want to scroll.
import {expect, setting, test} from './app.mjs'

const field = (app, key) => app.row(key).getByRole('spinbutton'), said = (app, key) => app.row(key).getByRole('alert')
const type = async (app, key, text, end = 'Enter') => { await field(app, key).fill(text); await field(app, key).press(end) }

test('numbers: typing', async ({app}) => {
  await app.openCard('Hair')
  const is = async (key, value, why = '') => {
    await expect.poll(() => app.value(key)).toBe(value)
    await expect(field(app, key)).toHaveValue(String(value))
    if (why) await expect(said(app, key)).toHaveText(why); else await expect(said(app, key)).toHaveCount(0)
  }
  // A decimal comma, a unit behind the number, and spaces.
  for (const [key, typed, value] of [['length', '120', 120], ['length', '131,0', 131], ['length', ' 97 mm ', 97], ['length', '12 cm', 120], ['diameter', '6,5', 6.5], ['diameter', '7.25', 7.3]]) {
    await type(app, key, typed)
    await is(key, value, typed === '7.25' ? 'It goes in steps of 0.1 mm.' : '')
  }
  // Beyond the limits it takes the nearest number that it can have, and says which one that is.
  const {min, max} = setting.length
  await type(app, 'length', '900'); await is('length', max, `The most here is ${max} mm.`)
  await expect(said(app, 'length')).toBeInViewport()
  await type(app, 'length', '-3'); await is('length', min, `The least here is ${min} mm.`)
  // The next number that fits takes the words away again.
  await type(app, 'length', '140'); await is('length', 140)
  // What is no number changes nothing.
  await type(app, 'length', 'abc'); await is('length', 140, '“abc” is not a number.')
  await type(app, 'length', ''); await is('length', 140)
  // Esc gives the old number back, and only the next one closes the card.
  await field(app, 'length').fill('77'); await field(app, 'length').press('Escape'); await is('length', 140); await expect(app.card).toBeVisible()
  // The arrow keys go step by step, and a field that is left has been answered.
  await field(app, 'length').focus()
  for (const [key, value] of [['ArrowUp', 141], ['ArrowDown', 140], ['Shift+ArrowUp', 150], ['PageDown', 140]]) { await app.page.keyboard.press(key); await is('length', value) }
  await type(app, 'length', '155', 'Tab'); await is('length', 155)
  // In a field that nobody types in, Esc does what it does everywhere.
  await field(app, 'length').focus(); await app.page.keyboard.press('Escape'); await expect(app.card).toHaveCount(0); expect(await app.value('length')).toBe(155)
})

// After Enter the field has done its work. The 1 for the front view once stood in it, and the locs were 1 mm long.
test('numbers: a key after Enter', async ({app}) => {
  await app.openCard('Hair'); await app.look(() => lab.face('back', true))
  await type(app, 'length', '120'); await expect.poll(() => app.value('length')).toBe(120); await expect(field(app, 'length')).not.toBeFocused()
  await app.page.keyboard.press('1'); await app.landed(); await app.still()
  const {yaw, pitch} = await app.camera(), front = await app.look(async () => { lab.face('front', true); return [lab.viewer.rig.yaw, lab.viewer.rig.pitch] })
  expect(Math.hypot(yaw - front[0], pitch - front[1])).toBeLessThan(.01)
  expect(await app.value('length')).toBe(120); await expect(field(app, 'length')).toHaveValue('120')
})

test('numbers: the next click counts', async ({app}) => {
  // A number beyond its limit is answered with a line of its own. It must not push away what someone is just pressing.
  await app.openCard('Hair')
  const {page} = app, fold = app.card.getByRole('button', {name: 'How the locs differ'}), press = async target => {
    await target.scrollIntoViewIfNeeded(); const box = await target.boundingBox(), spot = [box.x + box.width / 2, box.y + 5]
    if (app.phone) await page.touchscreen.tap(...spot); else { await page.mouse.move(...spot); await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up() }
  }
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await field(app, 'length').fill('900'); await press(fold)
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  await expect(said(app, 'length')).toHaveText(`The most here is ${setting.length.max} mm.`); expect(await app.value('length')).toBe(setting.length.max)
  // The same for the slider of that line: it takes the number, and the words are gone.
  await field(app, 'length').fill('2'); await app.slide('length', .5); await app.still()
  await expect(said(app, 'length')).toHaveCount(0); expect(Math.abs(await app.value('length') - (setting.length.min + setting.length.max) / 2)).toBeLessThan(12)
})

test('numbers: one undo for each', async ({app}) => {
  await app.openCard('Hair'); await type(app, 'length', '120'); await app.still()
  const steps = () => app.look(() => lab.case.steps), before = await steps()
  // The same number once more is no step, and neither is a field that was only visited.
  await type(app, 'length', '120'); await field(app, 'diameter').focus(); await app.page.keyboard.press('Tab'); await app.still()
  expect(await steps()).toBe(before)
  await type(app, 'length', '133'); await app.still(); expect(await steps()).toBe(before + 1)
  // Ctrl Z in a field takes back the letters while someone types, and else the last step.
  const undo = async () => { await app.page.keyboard.press('Control+z'); await app.still() }, shows = async value => { await expect(field(app, 'length')).toHaveValue(String(value)); expect(await app.value('length')).toBe(value) }
  await field(app, 'length').fill('77'); await undo(); await shows(133); expect(await steps()).toBe(before + 1)
  // From there on every press is one step of the case, also while the field has the keyboard.
  await undo(); await shows(120); await undo(); await app.still(); expect(await app.value('length')).not.toBe(77); expect([120, 133]).not.toContain(await app.value('length'))
  await app.page.keyboard.press('Control+Shift+z'); await app.still(); await shows(120)
})

test('numbers: a finger that scrolls', async ({app}) => {
  test.skip(!app.phone, 'a mouse does not scroll by dragging')
  await app.openCard('Hair')
  const row = app.row('diameter'), before = await app.value('diameter'), top = () => app.card.evaluate(card => [card, ...card.querySelectorAll('*')].reduce((sum, el) => sum + el.scrollTop, 0))
  const track = row.locator('[data-slot="slider-track"]'), thumb = row.locator('[data-slot="slider-thumb"]')
  await row.scrollIntoViewIfNeeded()
  // It starts right on the slider, both on its knob and beside it.
  for (const of of [thumb, track]) {
    const start = await top(), box = await of.boundingBox(), x = box.x + box.width * (of === track ? .9 : .5), y = box.y + box.height / 2
    await app.drag([x, y], [x + 4, y - 120], {steps: 10})
    await expect.poll(async () => Math.abs(await top() - start), 'the card has scrolled').toBeGreaterThan(40)
    await app.page.waitForTimeout(150); expect(await app.value('diameter')).toBe(before)
    expect(await app.look(() => Object.keys(lab.state.draft))).toEqual([])
    await row.scrollIntoViewIfNeeded()
  }
  // Sideways it is the slider, and a tap sets it as well.
  await app.slide('diameter', .8); await app.still()
  const slid = await app.value('diameter'); expect(slid).toBeGreaterThan(before)
  const box = await track.boundingBox(); await app.tap([box.x + box.width * .25, box.y + box.height / 2]); await app.still()
  expect(await app.value('diameter')).toBeLessThan(slid - 2)
})
