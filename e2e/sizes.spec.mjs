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
  const bars = [...document.querySelectorAll('.floating')].filter(seen).filter(e => !e.parentElement.closest('.floating') && !sides.contains(e)).concat(sides).map(e => [name(e), e.getBoundingClientRect()])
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

test('sizes: the label of a loc', async ({app}, {project}) => {
  test.setTimeout(120_000)
  const {page} = app, id = await app.look(() => lab.case.pair[0]), label = page.getByRole('group', {name: 'Loc ' + id, exact: true})
  for (const size of sizes[project.name]) {
    await turn(app, size)
    await app.look(id => { lab.choose(id); lab.show(null) }, id); await expect(label).toBeVisible(); await app.landed()
    expect.soft(await wrong(app), `${size.join(' × ')}, a loc`).toEqual([])
    await label.getByRole('button', {name: 'Details'}).click(); await expect(app.card).toHaveAttribute('aria-label', 'Loc ' + id)
    await page.waitForTimeout(350); await app.landed()
    expect.soft(await wrong(app), `${size.join(' × ')}, the card of a loc`).toEqual([])
    // Beside another card it still leads to the card of the loc.
    await app.openCard('Hair'); await page.waitForTimeout(350); await app.landed()
    expect.soft(await wrong(app), `${size.join(' × ')}, a loc beside a card`).toEqual([])
    await label.getByRole('button', {name: /details/i}).click(); await expect(app.card).toHaveAttribute('aria-label', 'Loc ' + id)
  }
})

// The browser remembers where a finger was last. A message that comes to lie there took it for a mouse that rests on it, and stayed over the menu for good.
test('sizes: a message goes by itself', async ({app}) => {
  const {page} = app, message = app.told('Nothing was pulled.')
  await app.look(() => { lab.offerUndo('Nothing was pulled.') }); await expect(message).toBeVisible()
  const box = await message.boundingBox(); await page.mouse.move(box.x + 40, box.y + box.height / 2)
  await expect(message).toBeHidden({timeout: 8000})
  await page.mouse.move(2, 400)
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
