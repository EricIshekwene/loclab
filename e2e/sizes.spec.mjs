// LocLab on other screens: small phones with the bars of the browser, phones on
// their side, tablets and laptops. Every button has to lie on the screen with
// nothing over it, and a card has to leave room for the hair.
import {expect, test} from './app.mjs'

const sizes = {phone: [[390, 664], [375, 553], [844, 390], [667, 375], [820, 1180]], desktop: [[1024, 700], [1280, 720], [1920, 1080]]}

test.beforeEach(async ({app}) => { await app.fine(.25) })
test.afterEach(async ({app}, {project}) => { await app.page.setViewportSize(project.use.viewport); await app.fine(.4); await app.landed() })

async function turn(app, [width, height]) {
  await app.page.setViewportSize({width, height})
  await app.page.waitForFunction(([width, height]) => { const {rig} = lab.viewer; return rig.width === width && rig.height === height }, [width, height])
  // The card, the bars and the view take their new places one after the other.
  await app.page.waitForTimeout(150); await app.landed()
}

// What is wrong with the places on the screen: buttons that can't be reached, and bars that lie on each other.
const wrong = app => app.look(() => {
  const faults = [], seen = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' }
  const name = e => e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40), panel = document.querySelector('#panel')
  // The sides of the head lie in front of each other, so only their corner of the screen counts.
  const sides = document.querySelector('[role=group][aria-label="Look from"]')
  const fixed = [...document.querySelectorAll('main button')].filter(b => seen(b) && !b.disabled && !sides.contains(b) && (!panel?.contains(b) || /^Close/.test(name(b))))
  for (const b of fixed) {
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) faults.push(`${name(b)} is off the screen`)
    else if (!b.contains(document.elementFromPoint(x, y))) faults.push(`${name(b)} is covered`)
    if (b.scrollWidth > b.clientWidth + 1) faults.push(`the words of ${name(b)} are cut off`)
  }
  const bars = [...document.querySelectorAll('.floating')].filter(seen).filter(e => !e.parentElement.closest('.floating') && !sides.contains(e)).concat(seen(sides) ? sides : []).map(e => [name(e), e.getBoundingClientRect()])
  bars.forEach(([a, r], i) => { for (const [b, q] of bars.slice(i + 1)) if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) faults.push(`"${a}" and "${b}" lie on each other`) })
  return faults
})
// How large the hair is on the screen: the larger of its shares of the width and of the height.
const share = app => app.look(() => {
  const {rig} = lab.viewer, points = lab.viewer.points(), v = rig.target.clone(), box = [1e9, 1e9, -1e9, -1e9]
  for (let i = 0; i < points.length; i += 3) { const {x, y} = rig.project(v.fromArray(points, i)); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y) }
  return Math.max((box[2] - box[0]) / innerWidth, (box[3] - box[1]) / innerHeight)
})

test('sizes: every button can be reached', async ({app}, {project}) => {
  test.setTimeout(150_000)
  for (const size of sizes[project.name]) {
    await turn(app, size)
    for (const card of ['', 'Hair', 'Head', 'Growth', 'Tools', 'Tests']) {
      const where = `${size.join(' × ')}, ${card || 'no'} card`
      if (card) await app.openCard(card); else await app.look(() => lab.show(null))
      await app.page.waitForTimeout(350); await app.landed()
      expect.soft(await wrong(app), where).toEqual([])
      const {inside, fills} = await app.framed()
      expect.soft(inside, `${where}: the hair is whole`).toBeGreaterThan(.97)
      expect.soft(fills, `${where}: the hair uses the room`).toBeGreaterThan(.8)
      // The model is as large as it can be without leaving the free part when it is turned. That takes more from a small phone.
      // Locs that hang by their own weight make a lower model than the drawn ones of before, with hair of the same size. On a low screen that shows.
      const least = size[0] < 400 && size[1] < 700 ? [.33, .16] : size[1] < 450 ? [.37, .2] : [.4, .2]
      expect.soft(await share(app), `${where}: the share of the screen for the hair`).toBeGreaterThan(least[card ? 1 : 0])
    }
  }
})

// On a phone on its side the last entries of the menu lay below the screen. Keys help nobody there either.
test('sizes: the menu', async ({app}, {project}) => {
  const {page} = app, box = page.getByRole('dialog', {name: 'LocLab menu'})
  for (const size of sizes[project.name]) {
    await turn(app, size); await app.look(() => lab.show(null))
    await page.getByRole('button', {name: 'LocLab menu'}).click(); await expect(box).toBeVisible()
    await box.evaluate(e => Promise.all(e.getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))))
    const at = await box.boundingBox(), where = size.join(' × ')
    expect.soft(at.y >= 0 && at.y + at.height <= size[1], `${where}: ${JSON.stringify(at)} lies on the screen`).toBe(true)
    await expect.soft(box.getByText('Type to find any setting'), where).toBeInViewport({ratio: .98})
    const last = box.getByRole('option').last(); await last.scrollIntoViewIfNeeded(); await expect.soft(last, where).toBeInViewport({ratio: .98})
    await expect.soft(box.locator('[data-slot=command-shortcut]:visible').filter({hasText: /^(Ctrl .|\?)$/}), where).toHaveCount(app.phone ? 0 : await box.locator('[data-slot=command-shortcut]').filter({hasText: /^(Ctrl .|\?)$/}).count())
    await page.keyboard.press('Escape'); await expect(box).toBeHidden()
  }
})

// On a small phone its title, its field and "Go" once lay above the screen.
test('sizes: the window for an exact time', async ({app}, {project}) => {
  const {page} = app, box = page.getByRole('dialog', {name: 'Go to an exact time'})
  await app.given({ageDays: 25})
  for (const size of sizes[project.name]) {
    await turn(app, size); await app.look(() => lab.show(null)); await app.landed()
    await app.time.getByRole('button', {name: /^Day 25/}).click(); await expect(box).toBeVisible()
    await box.evaluate(e => Promise.all(e.getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))))
    const at = await box.boundingBox()
    expect.soft(at.x >= 0 && at.y >= 0 && at.x + at.width <= size[0] && at.y + at.height <= size[1], `${size.join(' × ')}: ${JSON.stringify(at)} lies on the screen`).toBe(true)
    for (const part of [box.getByRole('spinbutton', {name: 'Time'}), ...await box.getByRole('button').all()]) { await part.scrollIntoViewIfNeeded(); await expect.soft(part, size.join(' × ')).toBeInViewport({ratio: .98}) }
    await page.keyboard.press('Escape'); await expect(box).toBeHidden()
  }
})

test('sizes: the label of a loc', async ({app}, {project}) => {
  test.setTimeout(120_000)
  const {page} = app, id = await app.look(() => lab.case.pair[0]), label = page.getByRole('group', {name: 'Loc ' + id, exact: true})
  // The label glides to its place, a little longer than the camera.
  const clear = what => expect.poll(() => wrong(app), {message: what, timeout: 6000}).toEqual([])
  for (const size of sizes[project.name]) {
    await turn(app, size)
    await app.look(id => { lab.choose(id); lab.show(null) }, id); await expect(label).toBeVisible(); await app.landed()
    await clear(`${size.join(' × ')}, a loc`)
    await label.getByRole('button', {name: 'Details'}).click(); await expect(app.card).toHaveAttribute('aria-label', 'Loc ' + id)
    await page.waitForTimeout(350); await app.landed()
    await clear(`${size.join(' × ')}, the card of a loc`)
    // Beside another card it still leads to the card of the loc.
    await app.openCard('Hair'); await page.waitForTimeout(350); await app.landed()
    await clear(`${size.join(' × ')}, a loc beside a card`)
    await label.getByRole('button', {name: /details/i}).click(); await expect(app.card).toHaveAttribute('aria-label', 'Loc ' + id)
  }
})

// On small screens the axis figure lay over hair, and over the button that turns physics off.
test('sizes: the axis figure leaves the hair free', async ({app}) => {
  test.skip(!app.phone, 'a large screen has room beside the hair')
  for (const view of ['pair', 'head']) {
    await app.look(view => lab.open(view), view); await app.still(); await app.fine(.25)
    for (const size of [[390, 664], [375, 553], [664, 390]]) {
      const where = `${view}, ${size.join(' × ')}`; await turn(app, size); await app.look(() => lab.show(null)); await app.landed()
      expect.soft(await app.look(() => {
        const r = document.querySelector('#axes [data-turns]').getBoundingClientRect(), hit = []
        for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const found = lab.viewer.pick(r.left + r.width * i / 8, r.top + r.height * j / 8, 0); if (found?.kind === 'loc') hit.push(found.id) }
        return hit
      }), `${where}: locs behind the figure`).toEqual([])
      await app.physics(true); await app.landed(); expect.soft(await wrong(app), `${where}, physics on`).toEqual([]); await app.physics(false)
    }
  }
})

// With the scissors the bar for the hand got wider. It lay over the card beside it, and on a tablet over the axis figure.
test('sizes: the bar for the hand has its own place', async ({app}) => {
  await app.look(() => lab.open('pair')); await app.still(); await app.physics(true)
  for (const size of app.phone ? [[390, 664], [375, 553], [360, 640], [740, 360]] : [[1280, 720], [1024, 700], [768, 900]]) for (const card of [null, 'tools']) {
    await turn(app, size); await app.look(card => lab.show(card), card); await app.page.waitForTimeout(350)
    await expect.poll(() => wrong(app), {message: `${size.join(' × ')}, ${card ?? 'no card'}`, timeout: 6000}).toEqual([])
  }
  await app.look(() => lab.show(null)); await app.physics(false)
})

// A tall card hid what is being made, and the button that stops it.
test('sizes: a tall card leaves the loader in sight', async ({app}) => {
  test.skip(!app.phone, 'a large screen has room for both')
  const {loader} = app, day = await app.value('ageDays')
  await turn(app, [390, 664]); await app.openCard('Hair'); if (!await app.look(() => lab.state.tall)) await app.button('Tall card').click()
  await app.look(() => { void lab.apply({ageDays: 1500}) }); await expect(loader).toBeVisible(); const cancel = loader.getByRole('button', {name: 'Cancel'}); await expect(cancel).toBeVisible()
  const [box, card] = [await loader.boundingBox(), await app.card.boundingBox()]
  expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(card.y + 1); expect(await wrong(app)).toEqual([])
  await cancel.click(); await app.still(); expect(await app.value('ageDays')).toBe(day); await app.button('Tall card').click()
})

// The button that adds a care lay below the screen.
test('sizes: the form of a care', async ({app}) => {
  test.skip(!app.phone, 'a large screen has room for all of it')
  const {page} = app, form = app.card.getByRole('form')
  await turn(app, [390, 664]); await app.openCard('Growth'); await app.button('Add care on a certain day').click()
  await app.card.getByRole('group', {name: 'What is done'}).getByRole('button', {name: 'Retwist', exact: true}).click(); await expect(form).toBeVisible()
  await expect(form.getByRole('button', {name: 'Add', exact: true})).toBeInViewport({ratio: 1}); expect(await wrong(app)).toEqual([])
  await page.keyboard.press('Escape'); await expect(form).toHaveCount(0)
})

// The browser remembers where a finger was last. A message that comes to lie there took it for a mouse that rests on it, and stayed over the menu for good.
test('sizes: a message goes by itself', async ({app}) => {
  test.skip(!app.phone, 'under a mouse that rests on it a message stays')
  const {page} = app, message = app.told('Nothing was pulled.')
  await app.look(() => { lab.offerUndo('Nothing was pulled.') }); await expect(message).toBeVisible()
  const box = await message.boundingBox(); await page.mouse.move(box.x + 40, box.y + box.height / 2)
  await expect(message).toBeHidden({timeout: 8000})
  await page.mouse.move(2, 400)
})

// A finger can't hover. One that rests on a control learns what it does, and does not use it.
test('sizes: a finger that rests learns what a button does', async ({app}) => {
  test.skip(!app.phone, 'a mouse hovers')
  const {page} = app, button = page.getByRole('button', {name: 'Randomize', exact: true}), tip = page.locator('[data-slot=tooltip-content][data-open]'), before = await app.values()
  const {x, y, width, height} = await button.boundingBox(), at = [x + width / 2, y + height / 2]
  await app.drag(at, at, {steps: 1}, async () => { await expect(tip).toBeVisible({timeout: 2000}); await expect(tip).toContainText(await button.getAttribute('data-hint').then(text => text.split('. ')[0])) })
  await page.waitForTimeout(300); expect(await app.values()).toEqual(before)
  // The next touch is meant for what it hits, and takes the words away.
  await app.tap(at); await expect.poll(() => app.value('seed')).not.toBe(before.seed); await expect(tip).toHaveCount(0); await app.still()
})

test('sizes: words under the tools, and a taller card', async ({app}) => {
  test.skip(!app.phone, 'a large screen has room for both')
  const {page} = app, bar = page.getByRole('toolbar', {name: 'Real physics'})
  await app.physics(true); await expect(bar).toBeVisible()
  const words = (await bar.getByRole('button').allInnerTexts()).map(t => t.trim()); expect(words.length).toBeGreaterThan(2); for (const word of words) expect(word).toMatch(/^[A-Z][a-z]+( [a-z]+)?$/)
  await app.physics(false)
  await app.openCard('Hair'); await app.landed(); const tall = async () => (await app.card.boundingBox()).height, low = await tall(), switched = app.button('Tall card')
  await switched.click(); await expect.poll(tall).toBeGreaterThan(1.3 * low); await expect(switched).toHaveAttribute('aria-pressed', 'true')
  await switched.click(); await expect.poll(tall).toBeLessThan(low + 2); await app.landed()
})

test('sizes: turning a phone keeps the card', async ({app}) => {
  test.skip(!app.phone, 'a screen on a desk is not turned')
  const {page} = app, rail = page.getByRole('navigation', {name: 'Settings'}), track = page.getByRole('slider', {name: 'Time', exact: true})
  await turn(app, [390, 664]); await expect(track).toBeVisible()
  await app.openCard('Head'); await expect(track).toBeHidden()
  await turn(app, [844, 390]); await expect(app.card).toHaveAttribute('aria-label', 'Head')
  // On its side the buttons have no words, but they keep their names.
  await rail.getByRole('button', {name: 'Growth', exact: true}).click(); await expect(app.card).toHaveAttribute('aria-label', 'Growth')
  await turn(app, [390, 844]); await expect(app.card).toHaveAttribute('aria-label', 'Growth'); await expect(track).toBeVisible()
  await app.button('Close growth').click(); await expect(track).toBeVisible()
})
