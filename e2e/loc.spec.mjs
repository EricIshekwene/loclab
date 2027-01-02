// The card of one loc, and one hair of it.
import {expect, test} from './app.mjs'

const chosen = app => app.look(() => lab.case.selected)
const label = (app, id) => app.page.getByRole('group', {name: 'Loc ' + id})
// Click a loc and open its card.
async function details(app, which = 0) {
  const id = await app.look(which => lab.case.pair[which], which)
  await app.tap(await app.on(id, .4))
  await expect.poll(() => chosen(app)).toBe(id)
  await label(app, id).getByRole('button', {name: 'Details'}).click()
  await expect(app.card).toHaveAttribute('aria-label', 'Loc ' + id)
  return id
}

// A pointer exactly on the middle line of a loc once went through it: its distance came out a hair less than nothing.
test('loc: met right on its middle line', async ({app}) => {
  await app.landed()
  const {asked, missed} = await app.look(() => {
    const {viewer} = lab, missed = []; let asked = 0
    for (const id of lab.case.pair) {
      const {live} = viewer.hair.find(id)
      for (let i = 6; i < live.length - 6; i += 3) {
        const {x, y} = viewer.locate(live.subarray(i, i + 3)), near = viewer.pick(x + 1, y, 0)
        // Another part of the hair may lie in front.
        if (near?.id !== id || Math.abs(near.at - i / 3) > 1.5) continue
        for (const [a, b] of [[0, 0], [5e-4, 0], [-5e-4, 0], [0, 5e-4], [0, -5e-4]]) { asked++; if (viewer.pick(x + a, y + b, 0)?.id !== id) missed.push(`${id} ${i / 3} ${a} ${b}`) }
      }
    }
    return {asked, missed}
  })
  expect(asked).toBeGreaterThan(60); expect(missed).toEqual([])
})

test('loc: details', async ({app}) => {
  const {page} = app, id = await details(app), other = await app.look(() => lab.case.pair[1])
  const {length, hairs} = await app.look(() => lab.case.growth.find(g => g.id === lab.case.selected))
  await expect(app.card).toContainText(`Length${Math.round(length)}mm`)
  await expect(app.card).toContainText('Root hairs' + hairs)
  // Its neighbour, chosen from the list.
  const list = app.card.getByRole('combobox', {name: 'Neighbour'})
  await expect(list).toContainText(other)
  await list.click()
  const options = page.getByRole('option'), next = await options.filter({hasNotText: other}).first().innerText()
  await options.filter({hasText: next}).first().click(); await app.still()
  expect(await app.look(() => lab.case.pair)).toEqual([id, next])
  expect(await chosen(app)).toBe(id)
  // Put it down: on its label, with Esc, or by clicking beside it. Beside its own card the label is only a name.
  await app.card.getByRole('button', {name: `Close loc ${id}`}).click()
  await label(app, id).getByRole('button', {name: 'Let go of this loc'}).click()
  await expect.poll(() => chosen(app)).toBe('')
  await expect(app.card).toBeHidden()
  await app.tap(await app.on(id, .4)); await expect.poll(() => chosen(app)).toBe(id)
  await page.keyboard.press('Escape'); await expect.poll(() => chosen(app)).toBe('')
  await app.tap(await app.on(id, .4)); await expect.poll(() => chosen(app)).toBe(id)
  await app.tap(await app.beside()); await expect.poll(() => chosen(app)).toBe('')
  // Found by its name.
  await app.menu(next); await expect.poll(() => chosen(app)).toBe(next)
  await app.landed()
  await expect(label(app, next)).toBeVisible()
})

test('loc: closer', async ({app}) => {
  const {page} = app, id = await details(app), start = await app.camera()
  await app.press('Zoom to its root'); await app.landed()
  const root = await app.camera()
  expect(root.tall).toBeLessThan(start.tall * .5)
  await app.press('Show the whole loc'); await app.landed()
  expect((await app.camera()).tall).toBeGreaterThan(root.tall * 1.5)
  // From the label as well, once the card is closed. On a phone the label is one short line without this button.
  if (app.phone) { await app.press('Zoom to its root'); await app.landed() }
  await app.card.getByRole('button', {name: `Close loc ${id}`}).click()
  if (!app.phone) await label(app, id).getByRole('button', {name: 'Zoom to the root'}).click()
  await app.landed()
  // About as near as before: it looks for the side from which the root is free, and without the card there is more room.
  const near = (await app.camera()).tall; expect(near).toBeLessThan(start.tall * .5); expect(near / root.tall).toBeGreaterThan(.5); expect(near / root.tall).toBeLessThan(2)
  // The way back: both locs whole, as large as the screen allows.
  expect((await app.framed()).inside).toBeLessThan(.9)
  await page.getByRole('button', {name: 'Fit', exact: true}).click()
  const {inside, fills} = await app.framed()
  expect(inside).toBe(1); expect(fills).toBeGreaterThan(.85)
})

// The label said again what stands on the card.
test('loc: only its name beside its own card', async ({app}) => {
  const id = await app.look(() => lab.case.pair[0]), words = async () => (await label(app, id).innerText()).replace(/\s+/g, ' ').trim()
  await app.look(id => lab.goToLoc(id), id); await app.landed(); if (!app.phone) expect(await words()).toMatch(/^Loc \S+ \d+ mm/)
  await details(app); expect(await words()).toBe('Loc ' + id)
  await app.card.getByRole('button', {name: `Close loc ${id}`}).click(); await expect(label(app, id).getByRole('button', {name: 'Let go of this loc'})).toBeVisible()
})

test('loc: own values', async ({app}) => {
  const id = await details(app), length = () => app.look(id => lab.viewer.hair.find(id).info.length, id), before = await length(), other = await app.look(() => lab.viewer.hair.find(lab.case.pair[1]).info.length)
  const fold = await app.unfold('Values of this loc only'), apply = fold.getByRole('button', {name: 'Apply to ' + id}), back = fold.getByRole('button', {name: 'As generated'})
  await expect(apply).toBeDisabled(); await expect(back).toBeDisabled(); await expect(apply).toHaveAttribute('data-hint', 'No value above has changed yet')
  const own = {'Length at the start': 120, Thickness: 6.5, 'Loose hair at the start': 3, 'Growth speed': .3}
  for (const [name, value] of Object.entries(own)) await fold.getByRole('spinbutton', {name}).fill(String(value))
  await apply.click(); await app.still()
  expect(await app.look(id => lab.case.edits[id], id)).toEqual({length: 120, diameter: 6.5, growth: 3, rate: .3})
  expect(await length()).toBeCloseTo(120, 0)
  expect(await app.look(() => lab.viewer.hair.find(lab.case.pair[1]).info.length)).toBeCloseTo(other, 1)
  // The root can be moved too.
  await fold.getByRole('spinbutton', {name: 'Root, sideways'}).fill('12'); await app.page.keyboard.press('Enter'); await app.still()
  expect((await app.look(id => lab.case.edits[id], id)).u).toBe(12)
  await back.click(); await app.still()
  expect(await app.look(id => lab.case.edits[id], id)).toBeUndefined()
  expect(await length()).toBeCloseTo(before, 1)
  // Randomize keeps the parting of a head whose locs have own values. Another parting takes them away, and the card says so before.
  await expect(fold).toContainText('Another parting takes them away.')
  await fold.getByRole('spinbutton', {name: 'Thickness'}).fill('6.5'); await apply.click(); await app.still()
  const pattern = await app.value('pattern'); await app.look(() => lab.randomize()); await app.still(); expect(await app.value('pattern')).toBe(pattern)
  expect(Object.keys(await app.look(() => lab.case.edits))).toHaveLength(1)
  await app.given({pattern: pattern ? 0 : 1}); expect(await app.look(() => lab.case.edits)).toEqual({})
})

// The holes in the scalp have numbers, a hair from the surface of a loc has none of them. The card once showed the numbers of hair 1 beside it.
test('loc: a hair from the surface', async ({app}) => {
  const {page} = app
  await page.keyboard.press('h'); await app.still()
  const spot = await app.look(async () => {
    const {viewer} = lab, canvas = viewer.renderer.domElement
    for (const {live, info} of viewer.hair.locs) for (let i = live.length / 3 - 4; i > live.length / 6; i--) for (const beside of [0, .4, -.4]) {
      const p = viewer.locate(live.subarray(3 * i, 3 * i + 3)), x = p.x + beside * info.radius * viewer.rig.density(p.depth), {y} = p
      if (!p.inside || document.elementFromPoint(x, y) !== canvas) continue
      const aim = viewer.aimAt(x, y, false, viewer.pick(x, y)), found = await lab.ask('hairAt', aim.ray, aim.tolerance, aim.pixel, aim.skin)
      if (/^S/.test(found?.id.split('/')[1])) return [x, y]
    }
    return null
  })
  expect(spot, 'a hair of the surface').not.toBeNull()
  await app.tap(spot); const label = page.getByRole('group', {name: /^(Surface|Loose) hair/}); await expect(label).toBeVisible()
  const name = await label.getAttribute('aria-label') + ' is out'
  await label.getByRole('button', {name: /details/i}).click()
  await expect(app.card.getByText(name)).toBeVisible(); await expect(app.card.getByText('Which hole it grows from isn’t known')).toBeVisible()
  await app.card.getByRole('button', {name: 'Put it back into the loc'}).click(); await expect(app.card.getByText(name)).toHaveCount(0)
  expect(await app.look(() => lab.case.released.length)).toBe(0)
})

test('loc: one hair', async ({app}) => {
  const {page} = app, id = await details(app), released = () => app.look(() => lab.case.released.map(r => r.serial))
  const fold = await app.unfold('One single hair'), number = fold.getByRole('spinbutton', {name: /^Hair number/})
  await expect(number).toHaveValue('1')
  // Also faster than the hairs are counted.
  await fold.getByRole('button', {name: 'Next hair'}).click(); await expect(number).toHaveValue('2')
  await expect(number).toHaveAttribute('aria-label', /^Hair number, 1 to \d+$/)
  await fold.getByRole('button', {name: 'Previous hair'}).click(); await fold.getByRole('button', {name: 'Previous hair'}).click()
  const total = Number((await number.getAttribute('aria-label')).split(' to ')[1])
  await expect(number).toHaveValue(total.toLocaleString('en'))
  await number.fill('12'); await number.press('Enter')
  await expect(fold).toContainText(`${id}/`)
  await fold.getByRole('button', {name: 'Show it'}).click(); await app.landed()
  await expect(page.getByRole('button', {name: 'Fit', exact: true})).toBeVisible()
  expect(await released()).toEqual([])

  // Taken out, held somewhere else, bent like something else, and dropped.
  await fold.getByRole('button', {name: 'Take it out and pull it'}).click(); await app.still()
  expect(await released()).toEqual([11])
  expect(await app.look(() => lab.state.tool)).toBe('hair')
  const grip = fold.getByRole('slider', {name: 'Place of the grip'})
  await grip.focus(); await page.keyboard.press('Home')
  await expect.poll(() => app.look(() => lab.case.gripPercent)).toBe(1)
  await page.keyboard.press('End')
  await expect.poll(() => app.look(() => lab.case.gripPercent)).toBe(100)
  // It may hang still already. Another kind of hair hangs in another way.
  const tip = () => app.look(() => lab.viewer.extras.along(lab.case.hair, 1, -1)), first = await tip()
  await app.choose('Bending model', 'A hair switch')
  await expect.poll(() => app.look(() => lab.case.material)).toBe('switchHair')
  await expect.poll(tip, 'a hair that is out hangs by itself').not.toEqual(first)
  // It is in the hand of somebody, so physics is on. From here it goes off and on again as well.
  const playing = () => app.look(() => lab.case.playing); await expect(app.hand).toBeVisible()
  await fold.getByRole('button', {name: 'Switch real physics off'}).click(); await expect.poll(playing).toBe(false)
  await fold.getByRole('button', {name: 'Switch real physics on'}).click(); await expect.poll(playing).toBe(true); expect(await app.look(() => lab.state.tool)).toBe('hair')
  await fold.getByRole('button', {name: 'Switch real physics off'}).click(); await expect.poll(playing).toBe(false)
  // The place of the grip belongs to the hair in the hand, not to the one whose number stands here.
  await fold.getByRole('button', {name: 'Next hair'}).click(); await expect(number).toHaveValue('13'); await expect(grip).toHaveCount(0)
  await fold.getByRole('button', {name: 'Previous hair'}).click(); await expect(number).toHaveValue('12'); await expect(grip).toHaveCount(1)
  const {name, json} = await app.file(() => fold.getByRole('button', {name: 'Save this hair'}).click())
  expect(name).toMatch(new RegExp(`^LocLab-${id}-.*\\.json$`)); expect(json.version).toBe('LocLab.Fibre.1')

  // Back into the loc. Then a second one by hand.
  await fold.getByRole('button', {name: 'Put it back'}).click(); await expect.poll(released).toEqual([])
  await fold.getByRole('button', {name: 'Pick by hand'}).click(); await app.landed()
  expect(await app.look(() => lab.state.tool)).toBe('hair')
})

test('loc: pluck or cut one hair', async ({app}) => {
  await details(app)
  const {page} = app, fold = await app.unfold('One single hair'), number = fold.getByRole('spinbutton', {name: /^Hair number/}), lost = () => app.look(() => lab.case.readings.lost)
  const marked = () => app.look(() => lab.viewer.extras.found.mesh.visible)
  const long = serial => app.look(async serial => { const {line} = await lab.ask('showHair', serial); return line.slice(1).reduce((sum, p, i) => sum + Math.hypot(...p.map((v, k) => v - line[i][k])), 0) }, serial)
  await number.fill('30'); await number.press('Enter')
  const before = await long(29), stays = fold.getByRole('spinbutton', {name: 'Length that stays on the head, mm'})
  expect(before).toBeGreaterThan(20)
  await stays.fill('12'); await stays.press('Enter'); await fold.getByRole('button', {name: 'Cut it to'}).click()
  await expect(app.told('Hair 30 is cut. 12.0 mm of it stay on the head.')).toBeVisible(); await app.still()
  expect(await long(29)).toBeCloseTo(12, 0)
  // More than there is can not stay.
  await stays.fill('900'); await stays.press('Enter'); await fold.getByRole('button', {name: 'Cut it to'}).click()
  await expect(app.told(/This hair is [\d.]+ mm long/)).toBeVisible()
  await fold.getByRole('button', {name: 'Next hair'}).click(); await expect(number).toHaveValue('31')
  // The mark of "Show it" goes along with the number, and away with the hair.
  await fold.getByRole('button', {name: 'Show it'}).click(); await expect.poll(marked).toBe(true); await app.landed()
  await fold.getByRole('button', {name: 'Pluck it'}).click()
  await expect(app.told(/ (came out by its root|snapped .* mm above the skin) at /)).toBeVisible(); await app.still()
  const {release, break: snapped, cut} = await lost()
  expect(cut).toBe(1); expect(release + snapped).toBe(1)
  await expect(number, 'the card stays at this hair').toHaveValue('31'); await expect.poll(marked).toBe(false)
  // Each of the two is one step back and one forward.
  const undo = async () => { await page.keyboard.press('Control+z'); await app.still() }, redo = async () => { await page.keyboard.press('Control+Shift+z'); await app.still() }
  await undo(); expect(await lost()).toMatchObject({release: 0, break: 0, cut: 1}); await expect(number).toHaveValue('31')
  await undo(); expect(await lost()).toMatchObject({release: 0, break: 0, cut: 0}); expect(await long(29)).toBeCloseTo(before, 0)
  await redo(); expect(await lost()).toMatchObject({release: 0, break: 0, cut: 1}); await redo(); expect(await lost()).toMatchObject({release, break: snapped, cut: 1})
  await app.openCard('Tools'); await app.press('Put back'); await app.still()
  expect(await lost()).toMatchObject({release: 0, break: 0, cut: 0}); expect(await long(29)).toBeCloseTo(before, 0)
})
