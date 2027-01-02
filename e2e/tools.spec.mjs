// What the hand can do, and the forces on the hair.
import {expect, setting, test} from './app.mjs'

const line = (app, id) => app.look(id => [...lab.viewer.hair.find(id).live], id)
const apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))
const pair = app => app.look(() => lab.case.pair)
const tool = app => app.look(() => lab.state.tool)
// Time stands: nothing moves, and nothing is worked out. After a hard pull the skin takes up to 40 s to sink back.
const still = app => expect.poll(async () => { const now = () => app.look(() => lab.case.ticks), before = await now(); await app.page.waitForTimeout(400); return await now() - before }, {timeout: 60_000}).toBe(0)
// How far the middle line of a loc runs past a place on the screen, as a share of its own radius there.
const beside = (app, id, [x, y]) => app.look(([id, x, y]) => {
  const {viewer} = lab, {live, info} = viewer.hair.find(id), at = Array.from({length: live.length / 3}, (_, i) => viewer.locate(live.subarray(3 * i, 3 * i + 3)))
  return Math.min(...at.slice(1).map((b, i) => {
    const a = at[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(a.x + t * dx - x, a.y + t * dy - y) / (info.radius * viewer.rig.density(a.depth))
  }))
}, [id, x, y])
// Grab a loc at a share of its length and draw it so far to the side that it is
// tight: `more` times as far from its root as it is long up to the hand, on the
// side where the screen has more room. Where a narrow screen ends before that,
// it is grabbed nearer to its root.
async function tight(app, id, share, more = 1.04) {
  const from = await app.on(id, share)
  const [to, fits] = await app.look(([id, [x, y], more]) => {
    const {viewer} = lab, {live} = viewer.hair.find(id), hit = viewer.pick(x, y), at = 3 * Math.round(hit.index), root = viewer.locate(live.subarray(0, 3)), held = viewer.locate(live.subarray(at, at + 3))
    let long = 0
    for (let i = 3; i <= 3 * hit.index; i += 3) long += Math.hypot(live[i] - live[i - 3], live[i + 1] - live[i - 2], live[i + 2] - live[i - 1])
    // 15 mm lower than the root, and as deep in the picture as the place that is held.
    const wide = Math.sqrt(Math.max(0, (long * more) ** 2 - 15 ** 2 - (held.depth - root.depth) ** 2)), across = root.x + wide * viewer.rig.density(held.depth) * (root.x < innerWidth / 2 ? 1 : -1)
    return [[Math.max(16, Math.min(innerWidth - 16, across)), root.y + 15 * viewer.rig.density(held.depth)], across >= 16 && across <= innerWidth - 16]
  }, [id, from, more])
  if (!fits && share > .2) return tight(app, id, share - .05, more)
  expect(fits, 'the screen has room for a tight loc').toBe(true)
  return [from, to]
}

// The simulator can be in the middle of a long step. Until it was done, the label told a force although nobody pulled any more.
test('tools: letting go is heard at once', async ({app}) => {
  const {page} = app, [id] = await pair(app), label = page.getByRole('group', {name: 'Loc ' + id})
  await page.keyboard.press('p'); await expect(app.hand).toBeVisible()
  const [from, to] = await tight(app, id, .55)
  await app.drag(from, to, async () => {
    // A hair that was ready to fall can come out. Then the label counts it in the place of the skin.
    await expect(label).toContainText(/skin rises \d|\d hairs? lost/)
    await app.look(() => { const {sim} = lab.client; window.late = []; window.hear = sim.onmessage; sim.onmessage = e => { window.late.push(e) } })
  })
  await expect(label).toContainText(/highest pull \d/); await expect(label).not.toContainText('skin rises')
  await app.look(() => { const {sim} = lab.client; sim.onmessage = window.hear; for (const e of window.late) window.hear(e) })
  await expect(label).toContainText(/highest pull \d/)
})

// The first answer can take a second or two, and until then nothing told that the loc was in the hand.
test('tools: a loc is taken at once', async ({app}) => {
  const {page} = app, [a, b] = await pair(app), label = page.getByRole('group', {name: 'Loc ' + b}), cursor = () => app.look(() => lab.viewer.renderer.domElement.style.cursor)
  await app.look(id => lab.call('choose', id), a)
  await page.keyboard.press('p'); await app.hand.evaluate(e => Promise.all(e.getAnimations().map(a => a.finished))); await app.landed()
  await app.look(() => { const {call} = lab; lab.call = (method, ...args) => method === 'hold' ? new Promise(go => setTimeout(go, 1800)).then(() => call.call(lab, method, ...args)) : call.call(lab, method, ...args) })
  const at = await app.on(b, .5)
  await app.drag(at, [at[0] + 30, at[1] - 12], async () => {
    await expect(label).toContainText('taking hold…', {timeout: 1500}); expect(await app.look(() => [lab.viewer.chosen, lab.case.selected])).toEqual([b, a])
    if (!app.phone) expect(await cursor()).toBe('grabbing')
    await expect(label).toContainText(/ g · [\d.]+ N/); await expect(label).not.toContainText('taking hold')
  })
  expect(await app.look(() => { delete lab.call; return [lab.viewer.chosen, lab.case.selected, lab.state.taking] })).toEqual([b, b, ''])
})

// A line shows where the scissors go through, a tap cuts, and one step back makes the loc whole again.
test('tools: cut a loc', async ({app}) => {
  const {page} = app, [id] = await pair(app), mark = page.locator('[data-slot=cut-line]')
  const now = () => app.look(id => { const {rows} = lab.viewer.strands; return {cuts: lab.case.cuts.map(c => c.id), rows: rows.filter(r => r.of).length, left: rows.find(r => r.id === id).cut?.map(Math.round) ?? null, physics: lab.state.physics} }, id)
  await app.openCard('Tools'); await app.button('Cut a loc').click(); await expect.poll(() => tool(app)).toBe('cut')
  // On a phone the card makes room for the hair by itself.
  if (!app.phone) { await expect(app.button('Cut a loc')).toHaveAttribute('aria-pressed', 'true'); await app.button('Close tools').click() }
  await expect(app.page.getByRole('toolbar', {name: 'The tool in the hand'})).toBeVisible(); await app.landed()
  // A drag turns the view, on a loc as well. That cuts nothing.
  const from = await app.on(id, .6), view = await app.camera()
  await app.drag(from, [from[0] + 50, from[1] + 10]); await app.landed()
  expect(await app.camera()).not.toEqual(view); expect(await now()).toEqual({cuts: [], rows: 0, left: null, physics: false})
  const [x, y] = await app.on(id, .6)
  if (!app.phone) {
    await page.mouse.move(x - 5, y - 5); await page.mouse.move(x, y); await expect(mark).toHaveText(/^\d+ mm$/)
    // It lies across the loc, right where the pointer is, and is wider than the loc.
    const {turn, half, off} = await app.look(([x, y]) => { const {cut} = lab.state, at = lab.viewer.across(cut.id, cut.at); return {turn: at.turn, half: at.half, off: Math.hypot(at.x - x, at.y - y)} }, [x, y])
    expect(off).toBeLessThan(half); const box = await mark.locator('div').first().boundingBox(); expect(Math.abs(Math.hypot(box.width, box.height) - 2 * half)).toBeLessThan(6 + Math.abs(Math.sin(2 * turn)) * 6)
  }
  await app.tap([x, y])
  const told = app.told(new RegExp(`^${id} is cut \\d+ mm from the skin\\. Estimated force at the scissors: [\\d.]+ k?g · [\\d.]+ N`))
  await expect(told).toBeVisible(); await expect(told.getByRole('button', {name: 'Undo'})).toBeVisible(); await expect(mark).toHaveCount(0)
  const {cuts, left, physics} = await now(), long = Number((await told.textContent()).match(/cut (\d+) mm/)[1])
  expect(cuts).toEqual([id]); expect(Math.abs(left[1] - long)).toBeLessThan(2); expect(left[0]).toBe(0); expect(physics).toBe(false)
  // What came off falls out of the picture, and then time stands still again.
  await expect.poll(async () => [(await now()).rows, await app.look(() => lab.case.playing)], {timeout: 40_000}).toEqual([0, false])
  await page.keyboard.press('Control+z'); await app.still(); expect(await now()).toEqual({cuts: [], rows: 0, left: null, physics: false})
  await page.keyboard.press('Control+Shift+Z'); await app.still(); expect((await now()).cuts).toEqual([id])
  // Esc puts the scissors down. Then a tap chooses a loc, as always.
  await page.keyboard.press('Escape'); expect(await tool(app)).toBe('look')
  await app.tap(await app.on(id, .3)); await expect.poll(() => app.look(() => lab.case.selected)).toBe(id); expect((await now()).cuts).toEqual([id])
})

test('tools: scissors while physics is on', async ({app}) => {
  const {page} = app, [id] = await pair(app), now = () => app.look(() => [lab.state.tool, lab.state.physics, lab.case.cuts.length])
  await page.keyboard.press('p'); await expect(app.hand).toBeVisible(); await app.hand.evaluate(e => Promise.all(e.getAnimations().map(a => a.finished)))
  await app.hand.getByRole('button', {name: 'Cut a loc'}).click(); expect(await now()).toEqual(['cut', true, 0])
  await app.tap(await app.on(id, .6)); await expect.poll(now).toEqual(['cut', true, 1])
  // Real physics can be switched off and on with the scissors in the hand.
  await app.physics(false); await still(app); expect(await now()).toEqual(['cut', false, 1])
  await app.physics(true); expect(await now()).toEqual(['cut', true, 1]); await app.physics(false)
})

// The label lay over the locs, which are small on a phone.
test('tools: on a small screen the bar tells the force', async ({app}) => {
  if (!app.phone) return
  const [id] = await pair(app), label = app.page.getByRole('group', {name: 'Loc ' + id})
  await app.page.keyboard.press('p'); await app.hand.evaluate(e => Promise.all(e.getAnimations().map(a => a.finished)))
  const bar = await app.hand.boundingBox(), [from, to] = await tight(app, id, .55)
  await app.drag(from, to, async () => {
    await expect(label).toContainText(/ g · [\d.]+ N/); await expect(label).toHaveCount(1); const box = await label.boundingBox()
    expect(Math.abs(box.y - bar.y)).toBeLessThan(3); expect(box.height).toBeCloseTo(bar.height, 0)
  })
  await expect(app.hand).toBeVisible()
})

test('tools: pull a loc', async ({app}) => {
  // After a hard pull the skin takes up to 40 s to sink back.
  test.setTimeout(150_000)
  const {page} = app, [id] = await pair(app), start = await line(app, id), label = page.getByRole('group', {name: 'Loc ' + id}), view = await app.camera()
  await app.openCard('Tools')
  await app.button('Pull a loc').click()
  // Hair that hangs still can't be pulled, so real physics goes on with the tool.
  await expect.poll(() => app.look(() => [lab.state.physics, lab.case.playing])).toEqual([true, true])
  // On a phone the card makes room for the hair by itself.
  if (!app.phone) { await expect(app.button('Pull a loc')).toHaveAttribute('aria-pressed', 'true'); await app.button('Close tools').click() }
  await expect(app.hand.getByRole('button', {name: 'Pull a loc'})).toHaveAttribute('aria-pressed', 'true')
  // It follows the hand, and its label tells the force.
  const away = async () => apart(await line(app, id), start)
  // A loc that has lost a hair rests about 2 mm beside its old place.
  const near = async mm => expect.poll(away).toBeLessThan(await app.look(() => { const {lost} = lab.case.readings ?? {}; return !!lost && lost.release + lost.break > 0 }) ? 3 : mm)
  // The view makes room for the bar of tools when physics goes on, so each pull looks anew where the loc is.
  const pull = async () => {
    const [from, to] = await tight(app, id, .55)
    await app.drag(from, to, async () => {
      await expect(label).toContainText(/^(?!0 g)[\d.]+ k?g · [\d.]+ N/)
      // A hair that was ready to fall can come out. Then the label counts it in the place of the skin.
      await expect(label).toContainText(/skin rises \d|\d hairs? lost/)
      await expect.poll(away).toBeGreaterThan(8)
      // Tight over its neighbour it does not reach the hand any more and slips through the fingers, but it points at the hand.
      await expect.poll(() => beside(app, id, to)).toBeLessThan(4)
    })
  }
  await pull()
  // Nothing holds it any more, so it falls and swings. Without physics time stands still, and the picture glides home.
  await expect(label).toContainText(/highest pull \d/)
  await app.physics(false); await still(app); await near(1)
  // The view goes back to where it was before the bar came.
  await app.landed(); expect(await app.camera()).toEqual(view)
  // Or it is put back at once, in the middle of its swing.
  await app.look(() => document.activeElement.blur()); await page.keyboard.press('p'); await expect(app.hand).toBeVisible()
  await expect.poll(() => app.look(() => [lab.state.physics, lab.case.playing])).toEqual([true, true])
  await pull()
  await app.openCard('Tools')
  await app.press('Undo all pulls')
  await near(2)
  await app.button('Pull a loc').click()
  expect(await tool(app)).toBe('look')

  // With nothing in the hand every drag turns the view, also one on the loc that was clicked.
  await app.button('Close tools').click(); await app.physics(false); await still(app)
  await app.tap(await app.on(id, .55)); await expect(label).toBeVisible()
  // The label glides to its place, and a finger that lands on it doesn't reach the picture.
  const place = async () => JSON.stringify(await label.boundingBox())
  await expect.poll(async () => { const was = await place(); await page.waitForTimeout(250); return await place() === was }).toBe(true)
  const spot = await app.on(id, .55), {yaw} = await app.camera()
  await app.drag(spot, [spot[0] + 40, spot[1]]); await app.landed()
  expect((await app.camera()).yaw).not.toBe(yaw); await near(1)
  // Its label puts it into the hand.
  if (app.phone) return
  await label.getByRole('button', {name: 'Pull this loc'}).click(); await expect(app.hand).toBeVisible(); expect(await tool(app)).toBe('pull')
  const at = await app.on(id, .55), by = [at[0] + 40, at[1] - 20], held = await app.camera()
  await app.drag(at, by, async () => {
    await expect.poll(away).toBeGreaterThan(5)
    // As long as it is not tight, the loc stays under the hand.
    await expect.poll(() => beside(app, id, by)).toBeLessThan(1)
  })
  expect((await app.camera()).yaw).toBe(held.yaw)
  // Beside the hair a drag turns the view as before.
  const empty = await app.beside(); await app.drag(empty, [empty[0] - 40, empty[1]]); await app.landed()
  expect((await app.camera()).yaw).not.toBe(held.yaw)
})

test('tools: the highest pull', async ({app}) => {
  // It belongs to what was pulled, and lasts until the next step.
  const [id, other] = await pair(app), {page} = app, about = name => page.getByRole('group', {name: 'Loc ' + name, exact: true})
  await page.keyboard.press('p')
  const [from, to] = await tight(app, id, .5)
  await app.drag(from, to, () => expect(about(id)).toContainText(/\d g · /))
  await expect(about(id)).toContainText(/highest pull [\d.]+ k?g/)
  await app.openCard('Tools'); const told = await app.unfold('What the pull does')
  await expect(told).toContainText(new RegExp(`Highest pull[\\d.]+ k?g · [\\d.]+ N${id}`))
  await app.look(id => { lab.choose(id) }, other)
  await expect(about(other)).toBeVisible(); await expect(about(other)).not.toContainText('highest pull')
  await expect(told).toContainText(new RegExp(`Highest pull[\\d.]+ k?g · [\\d.]+ N${id}`))
  await app.given({ageDays: 20})
  await expect(told).toContainText('Nothing is pulled.'); await expect(told).not.toContainText('Highest pull'); await app.look(id => { lab.choose(id) }, id)
  await expect(about(id)).toBeVisible(); await expect(about(id)).not.toContainText('highest pull')
})

test('tools: hairs lost', async ({app}) => {
  // A hard pull takes hairs with it. They stay away until they are put back.
  const [id] = await pair(app), lost = () => app.look(() => { const l = lab.case.readings?.lost; return l ? l.release + l.break + l.cut : 0 })
  await app.page.keyboard.press('p')
  const [from, to] = await tight(app, id, .5, 1.3)
  await app.drag(from, to, {steps: 14, wait: 40}, async () => {
    await expect.poll(lost).toBeGreaterThan(0)
    // The hand hears of it while it pulls, not only afterwards.
    await expect(app.page.getByRole('group', {name: 'Loc ' + id})).toContainText(/\d hairs? lost/)
  })
  // In the order of every other place: the weight first, then newtons.
  await expect(app.told(/lost \d+ hairs?.*Highest pull [\d.]+ k?g \([\d.]+ N\)\.$/)).toBeVisible()
  await app.openCard('Tools')
  await expect(app.card).toContainText(/Hairs lost: [\d,]+/)
  // At rest again they are still gone. More may have come out while the loc fell back.
  const gone = await lost()
  await app.unfold('Other ways back'); await app.press('Back to rest'); expect(await lost()).toBeGreaterThanOrEqual(gone); await expect(app.card).toContainText(/Hairs lost: [\d,]+/)
  await app.press('Put back')
  expect(await lost()).toBe(0)
  await expect(app.card).not.toContainText('Hairs lost')
})

// Who looks for a tool by its name finds it in the menu too, with the reason when there is nothing to do for it.
test('tools: by name', async ({app}) => {
  const {page} = app, [id] = await pair(app), field = page.getByPlaceholder('What do you want to do?')
  const option = async name => { if (!await field.isVisible()) await page.getByRole('button', {name: /^LocLab/}).click(); await field.fill(name); return page.getByRole('option', {name: new RegExp('^' + name)}) }
  const run = async name => { const entry = await option(name); await expect(entry).not.toHaveAttribute('aria-disabled', 'true'); await entry.click(); await expect(field).toBeHidden() }
  for (const [name, why] of [['Undo all pulls', 'nothing was pulled'], ['Back to rest', 'hangs at rest already'], ['Put lost hairs back', 'no hair is missing']]) {
    const entry = await option(name); await expect(entry).toContainText(why); await expect(entry).toHaveAttribute('aria-disabled', 'true')
  }
  await page.keyboard.press('Escape'); await expect(field).toBeHidden()
  const start = await line(app, id)
  await page.keyboard.press('p'); await expect(app.hand).toBeVisible(); await app.landed()
  const [from, to] = await tight(app, id, .5, .8)
  await app.drag(from, to, {steps: 10, wait: 30})
  await run('Undo all pulls'); await app.still()
  expect(apart(await line(app, id), start)).toBeLessThan(2)
  // A hair that was plucked is missing until it is put back.
  const lost = () => app.look(() => { const l = lab.case.readings?.lost; return l ? l.release + l.break + l.cut : 0 })
  await app.ask('pluck', 12); await app.still(); expect(await lost()).toBe(1)
  await run('Put lost hairs back'); await app.still(); expect(await lost()).toBe(0)
  await run('Let the hair hang'); await expect.poll(() => app.look(() => lab.state.physics)).toBe(true)
  await run('Push locs apart where they overlap'); await app.still()
})

test('tools: pull a hair', async ({app}) => {
  const {page} = app, [id] = await pair(app)
  await page.keyboard.press('h')
  expect(await tool(app)).toBe('hair')
  await expect(app.hand.getByRole('button', {name: 'Pull a hair'})).toHaveAttribute('aria-pressed', 'true')
  await app.look(id => { lab.goToLoc(id); lab.viewer.focus(id, true) }, id); await app.landed()
  // A place where a hair lies under the pointer.
  const spot = await app.look(async id => {
    const {viewer} = lab, loc = viewer.hair.find(id), canvas = viewer.renderer.domElement
    for (let i = 1; i < 24; i++) {
      const p = viewer.locate(loc.live.subarray(3 * i, 3 * i + 3))
      for (let dx = -40; dx <= 40; dx += 5) {
        const x = p.x + dx, y = p.y
        if (!p.inside || y < 150 || y > innerHeight * .7 || document.elementFromPoint(x, y) !== canvas) continue
        const aim = viewer.aimAt(x, y, false, viewer.pick(x, y)), found = await lab.ask('hairAt', aim.ray, aim.tolerance / 4, aim.pixel, aim.skin)
        if (found && !found.free) return {x, y, id: found.id, serial: found.serial, owner: found.owner}
      }
    }
    return null
  }, id)
  expect(spot, 'a hair that can be reached').not.toBeNull()
  if (!app.phone) {
    await page.mouse.move(spot.x - 3, spot.y); await page.mouse.move(spot.x, spot.y)
    await expect.poll(() => app.look(() => lab.viewer.renderer.domElement.style.cursor)).toBe('grab')
  }
  // A hair from the scalp, or one of the short ones on the surface of the loc.
  const label = page.getByRole('group', {name: /^(Hair|Surface hair|Loose hair) [\d,]+$/})
  await app.drag([spot.x, spot.y], [spot.x + 34, spot.y - 26], {steps: 16, wait: 30}, async () => {
    await expect(label).toBeVisible()
    await expect(label).toContainText(/ g · [\d.]+ N/)
  })
  const out = await app.look(() => lab.case.released.map(r => r.id))
  expect(out).toHaveLength(1)
  await expect(label).toContainText(app.phone ? /highest pull|drag it/ : /of loc/)
  await label.getByRole('button', {name: 'Put the hair back'}).click()
  await expect.poll(() => app.look(() => lab.case.released.length)).toBe(0)
  // A click takes it out without pulling.
  await app.tap([spot.x, spot.y])
  await expect.poll(() => app.look(() => lab.case.released.length)).toBe(1)
  // It is bright while it is the one that counts, and no longer when another loc is taken.
  const bright = () => app.look(() => lab.viewer.extras.chosenHair), other = (await pair(app)).find(name => name !== spot.owner)
  expect(await bright()).toBe(await app.look(() => lab.case.hair))
  await app.look(id => { lab.setTool('pull'); return lab.call('choose', id) }, other); await expect.poll(bright).toBe('')
  await app.look(id => lab.call('choose', id), spot.owner); await expect.poll(bright).not.toBe('')
  await app.look(id => { lab.setTool('hair'); return lab.call('choose', id) }, other); await expect.poll(bright).not.toBe('')
  await app.hand.getByRole('button', {name: 'Switch real physics off'}).click()
  expect(await tool(app)).toBe('look'); await expect(app.hand).toHaveCount(0)
})

// A short hair from the surface of a loc, drawn until it breaks. It was missing in the list of lost hairs, and its label still asked to drag it.
test('tools: a hair that snaps', async ({app}) => {
  const {page} = app
  await page.keyboard.press('h'); await app.still()
  const spot = await app.look(async () => {
    const {viewer} = lab, canvas = viewer.renderer.domElement
    for (const {live, info} of viewer.hair.locs) for (let i = live.length / 3 - 4; i > live.length / 6; i--) for (const beside of [0, .4, -.4]) {
      const p = viewer.locate(live.subarray(3 * i, 3 * i + 3)), x = p.x + beside * info.radius * viewer.rig.density(p.depth), {y} = p
      if (!p.inside || document.elementFromPoint(x, y) !== canvas) continue
      const aim = viewer.aimAt(x, y, false, viewer.pick(x, y)), found = await lab.ask('hairAt', aim.ray, aim.tolerance, aim.pixel, aim.skin)
      if (/^S/.test(found?.id.split('/')[1])) { const root = viewer.locate(live.subarray(0, 3)); return [x, y, root.x, root.y] }
    }
    return null
  })
  expect(spot, 'a hair of the surface').not.toBeNull()
  const label = page.getByRole('group', {name: /^(Surface|Loose) hair/}), lost = () => app.look(() => lab.case.readings?.lost.break ?? 0), {width, height} = page.viewportSize()
  // As far from the root of its loc as the screen allows.
  const far = ([x, y]) => Math.hypot(x - spot[2], y - spot[3]), to = [[20, 20], [width - 20, 20], [20, height - 20], [width - 20, height - 20]].sort((a, b) => far(b) - far(a))[0]
  await app.drag(spot, to, {steps: 24, wait: 40}, async () => { await expect.poll(lost, {timeout: 40_000}).toBeGreaterThan(0); await expect(label).toContainText('snapped'); await expect(label).not.toContainText('drag it') })
  await app.openCard('Tools'); await expect(app.card).toContainText(/Hairs lost: [\d, a-z]*\d+ snapped/)
  await app.press('Put back'); expect(await lost()).toBe(0)
})

// A loc that is drawn into the upper right corner takes its label along, but not under the axis figure.
test('tools: a label beside the axis figure', async ({app}) => {
  const {page} = app, [, id] = await pair(app), figure = await page.locator('[data-turns]').first().boundingBox()
  await page.keyboard.press('p')
  const from = await app.on(id, .5), label = page.getByRole('group', {name: 'Loc ' + id})
  await app.drag(from, [figure.x - 60, figure.y + figure.height * .6], {steps: 12, wait: 40}, async () => {
    await expect(label).toBeVisible(); await app.landed()
    const {x, y, width, height} = await label.boundingBox()
    expect(x + width <= figure.x || y >= figure.y + figure.height || y + height <= figure.y || x >= figure.x + figure.width, JSON.stringify([x, y, width, height, figure])).toBe(true)
  })
})

test('tools: hairs everywhere on a loc', async ({app}) => {
  // Wherever one sees a loc there is a hair to take, also where it hangs behind the head: this view draws only two pieces of the scalp.
  let hidden = null
  const from = side => app.look(side => { if (side === 'below') { const {viewer} = lab; viewer.fly(viewer.rig.whole(.9, -.3), true); viewer.invalidate() } else lab.face(side, true) }, side)
  for (const side of ['threeQuarter', 'front', 'left', 'back', 'right', 'below']) {
    await from(side); await app.still()
    const {asked, none, behind} = await app.look(async () => {
      const {viewer} = lab, canvas = viewer.renderer.domElement, none = [], dot = (a, b) => a.reduce((sum, v, k) => sum + v * b[k], 0)
      // Does the way from the eye to a place lead through the middle of the head, which this view leaves out?
      const passes = ({origin, direction}, place) => { const size = Math.hypot(...direction), way = direction.map(v => v / size), to = [0, 8, 53].map((v, k) => v - origin[k]), along = dot(to, way); return Math.hypot(...to.map((v, k) => v - along * way[k])) < 60 && along < dot([...place].map((v, k) => v - origin[k]), way) }
      let asked = 0, behind = null
      for (const {live, info} of viewer.hair.locs) for (let i = 4; i < live.length / 3 - 2; i += 3) for (const beside of [-.6, 0, .6]) {
        const p = viewer.locate(live.subarray(3 * i, 3 * i + 3)), x = p.x + beside * info.radius * viewer.rig.density(p.depth), {y} = p
        if (!p.inside || document.elementFromPoint(x, y) !== canvas) continue
        const hit = viewer.pick(x, y, 0), aim = viewer.aimAt(x, y, false, hit)
        if (hit?.kind !== 'loc') continue
        asked++
        if (!await lab.ask('hairAt', aim.ray, aim.tolerance, aim.pixel, aim.skin)) none.push([info.id, i, beside])
        else if (!behind && passes(aim.ray, live.subarray(3 * i, 3 * i + 3))) behind = [x, y]
      }
      return {asked, none, behind}
    })
    expect(asked, side).toBeGreaterThan(20); expect(none, side).toEqual([])
    if (behind) hidden ??= [side, behind]
  }
  // One of those that hang behind the head, in the hand.
  expect(hidden).not.toBeNull()
  const [side, [x, y]] = hidden
  await from(side); await app.still(); await app.page.keyboard.press('h')
  await app.drag([x, y], [x + 30, y - 20], {steps: 10, wait: 30}, () => expect(app.page.getByRole('group', {name: /^(Hair|Surface hair|Loose hair) [\d,]+$/})).toContainText(/ g · [\d.]+ N/))
})

// The hair hangs still until somebody switches real physics on: with the round button, a key, in the menu or on the card.
test('tools: real physics', async ({app}) => {
  const {page} = app, [id] = await pair(app), start = await line(app, id), on = () => app.look(() => lab.case.playing), away = async () => apart(await line(app, id), start)
  await still(app); expect(await on()).toBe(false)
  await app.physics(true); expect(await on()).toBe(true); await expect(app.time).toContainText(app.phone ? 'Day 0' : 'On')
  // The first thing that this view is for is in the hand at once.
  expect(await tool(app)).toBe('pull')
  // While all hair sleeps no picture is drawn.
  await still(app).catch(() => {}); const drawn = await app.look(async () => { const {viewer} = lab, n = () => viewer.renderer.info.render.frame; await viewer.whenSettled(); const before = n(); await new Promise(r => setTimeout(r, 900)); return n() - before })
  expect(drawn).toBe(0)
  await app.look(() => document.activeElement.blur())
  await page.keyboard.press('Space'); await expect.poll(on).toBe(false); await expect(app.hand).toHaveCount(0); expect(await tool(app)).toBe('look')
  await page.keyboard.press('Space'); await expect.poll(on).toBe(true)
  await page.keyboard.press('Escape'); await expect.poll(on).toBe(false)
  await app.menu('Real physics: turn on'); await expect.poll(on).toBe(true)
  await app.menu('Real physics: turn off'); await expect.poll(on).toBe(false)
  // On the card it stands beside gravity. Another gravity moves the hair, so physics goes on with it.
  await app.openCard('Tools'); await app.use('gravity')
  const flip = app.card.getByRole('switch', {name: 'Real physics'})
  await app.type('gravity', 3); await expect.poll(on).toBe(true); await expect(flip).toBeChecked()
  await expect.poll(away).toBeGreaterThan(1); await expect(app.card).toContainText(/The hair moves|of real speed/)
  await flip.click(); await expect.poll(on).toBe(false)
  // What was said about a number that was too large has nothing to say about the next one, whoever sets it.
  const most = app.row('gravity').getByText(/^The most here is/)
  await app.type('gravity', 20); await expect(most).toBeVisible()
  await app.unfold('Other ways back'); await app.press('Let the hair hang')
  await expect.poll(() => app.value('gravity')).toBeCloseTo(9.81, 1); await expect.poll(on).toBe(true); await expect(most).toHaveCount(0)
  // Switched off, the hair hangs at rest under the gravity of now, so nothing is left to bring back. While physics is on there can be, and it stays on.
  await flip.click(); await expect.poll(on).toBe(false); await expect(app.card.getByRole('button', {name: 'Back to rest'})).toBeDisabled(); expect(await away()).toBeLessThan(.01)
  await flip.click(); await expect.poll(on).toBe(true); await app.press('Back to rest'); expect(await away()).toBeLessThan(.01); expect(await on()).toBe(true)
  await flip.click(); await expect.poll(on).toBe(false)
  // It stays on through a change of the hair, and another view starts with hair that hangs still.
  await flip.click(); await expect.poll(on).toBe(true)
  await app.given({ageDays: 30}); expect(await on()).toBe(true); await expect(flip).toBeChecked()
  await page.getByRole('tab', {name: 'Scalp'}).click(); await app.still(); expect(await app.look(() => [lab.state.physics, lab.case.playing])).toEqual([false, false])
})

// Physics off means that the hair hangs still. A loc that had been pulled swung on for more than ten seconds.
test('tools: physics off means still', async ({app}) => {
  const [id] = await pair(app), start = await line(app, id)
  await app.physics(true)
  const [from, to] = await tight(app, id, .55)
  await app.drag(from, to, () => expect.poll(async () => apart(await line(app, id), start)).toBeGreaterThan(20))
  // How long it takes until the picture shows it at rest, and whether it stays there.
  const took = await app.look(async ([id, start]) => {
    const began = performance.now(), away = () => Math.max(...start.map((v, i) => Math.abs(v - lab.viewer.hair.find(id).live[i])))
    let since = 0
    void lab.physics(false)
    const word = lab.state.physics
    while (performance.now() - began < 12_000) { const now = performance.now(); if (away() > .1) since = 0; else if (!since) since = now; if (since && now - since > 1500) return {word, ms: since - began}; await new Promise(r => setTimeout(r, 30)) }
    return {word, ms: 12_000, away: away()}
  }, [id, start])
  expect(took.word).toBe(false); expect(took.ms, JSON.stringify(took)).toBeLessThan(6000)
  await expect(app.hand).toHaveCount(0); await still(app)
})

// The label hid the loc that fell back, and jumped along with it.
test('tools: the label waits where the loc will hang', async ({app}) => {
  const [id] = await pair(app), label = app.page.getByRole('group', {name: 'Loc ' + id})
  await app.physics(true)
  const [from, to] = await tight(app, id, .55), moved = await app.drag(from, to, () => line(app, id))
  await expect(label).toBeVisible(); await app.page.waitForTimeout(600)
  const places = [], seen = []
  for (let i = 0; i < 8; i++) { const {x, y} = await label.boundingBox(); places.push([x, y]); seen.push(await line(app, id)); await app.page.waitForTimeout(150) }
  for (const [x, y] of places) { expect(Math.abs(x - places[0][0])).toBeLessThan(1.5); expect(Math.abs(y - places[0][1])).toBeLessThan(1.5) }
  expect(Math.max(...seen.map(now => apart(now, moved))), 'the loc has left the hand').toBeGreaterThan(5)
})

// On a small screen the card hid what the tool is for.
test('tools: the card makes room for the hand', async ({app}) => {
  await app.openCard('Tools'); await app.card.getByRole('button', {name: 'Pull a loc', exact: true}).click(); await expect(app.hand).toBeVisible()
  await expect(app.card).toHaveCount(app.phone ? 0 : 1)
})

test('tools: the head', async ({app}) => {
  const {page} = app, pose = () => app.look(() => { const {model} = lab.viewer; return {turn: model.quaternion.toArray(), place: lab.viewer.offsetOf().toArray()} })
  await app.openCard('Tools')
  const fold = await app.unfold('Turn or move the head'), turned = async () => 1 - Math.abs((await pose()).turn[3]), moved = async () => Math.hypot(...(await pose()).place)
  // Where the two locs grow on the screen.
  const roots = () => app.look(() => lab.viewer.hair.locs.map(({live}) => { const p = lab.viewer.locate(live.subarray(0, 3)); return [p.x, p.y] }))
  // How many degrees the last joints of each loc hang beside straight down.
  const slant = () => app.look(() => lab.viewer.hair.locs.map(({live}) => { const a = live.length - 39, [x, y, z] = [0, 1, 2].map(k => live[live.length - 3 + k] - live[a + k]); return Math.atan2(Math.hypot(x, y), -z) * 180 / Math.PI })), hung = await slant()
  // On a phone the card makes room for the hair whenever a tool is taken.
  const again = async () => { if (app.phone) { await app.openCard('Tools'); await app.unfold('Turn or move the head') } await app.still(); await app.landed() }
  await fold.getByRole('button', {name: 'Turn the head'}).click(); await again()
  const stood = await roots()
  await expect(app.card).toContainText('A drag turns the head now.'); await expect(app.card.getByText('Real physics', {exact: true})).toHaveCount(1)
  const from = await app.beside(), camera = await app.camera()
  await app.drag(from, [from[0] - 70, from[1] + 30])
  await expect.poll(turned).toBeGreaterThan(.002)
  expect((await app.camera()).yaw).toBe(camera.yaw)
  await fold.getByRole('button', {name: 'Head upright'}).click(); await expect.poll(turned).toBeLessThan(1e-6)
  // They come back to the same place. They once stood 116 pixels beside it.
  // The skin under a loc that swings takes a moment to come to rest.
  const beside = async () => { const stand = await roots(); return Math.max(...stood.map(([x, y], i) => Math.hypot(stand[i][0] - x, stand[i][1] - y))) }
  await app.still(); await expect.poll(beside, {message: 'roots on the screen'}).toBeLessThan(2)
  await fold.getByRole('button', {name: 'Move the head'}).click(); await again(); await expect(app.card).toContainText('A drag moves the head now.')
  await app.drag(from, [from[0] - 60, from[1] + 20])
  await expect.poll(moved).toBeGreaterThan(5)
  await fold.getByRole('button', {name: 'Head to the middle'}).click(); await expect.poll(moved).toBeLessThan(.01)
  // Upright with one key. Esc puts the tool down.
  await fold.getByRole('button', {name: 'Turn the head'}).click()
  await app.drag(from, [from[0] - 70, from[1] + 30]); await expect.poll(turned).toBeGreaterThan(.002)
  await page.evaluate(() => document.activeElement.blur())
  await page.keyboard.press('r'); await expect.poll(turned).toBeLessThan(1e-6)
  await page.keyboard.press('Escape'); expect(await tool(app)).toBe('look')
  // The locs hang straight down again, with physics and after it. They once stayed in the slant of the turned head.
  await app.physics(false)
  await expect.poll(async () => Math.max(...(await slant()).map((angle, i) => Math.abs(angle - hung[i]))), {message: 'degrees from where the end of a loc hung'}).toBeLessThan(.5)
})

test('tools: two locs', async ({app}) => {
  const [a, b] = await pair(app), gap = async () => { const p = await line(app, a), q = await line(app, b); return Math.hypot(...[0, 1, 2].map(i => p.at(i - 3) - q.at(i - 3))) }
  await app.openCard('Tools'); await app.unfold('Two locs against each other')
  const before = await gap()
  await app.press('Push locs apart where they overlap'); await expect(app.told('No two locs lie inside each other, so nothing had to move.')).toBeVisible()
  await app.press(`Draw ${a} and ${b} apart`)
  await expect.poll(gap).toBeGreaterThan(before + 5)
  await app.press('Push locs apart where they overlap')
  await app.press('Undo all pulls')
  await expect.poll(gap).toBeLessThan(before + 1)
})

test('tools: material', async ({app}) => {
  await app.openCard('Tools')
  const fold = await app.unfold('Material of the locs'), keys = await app.keysIn(fold)
  expect(keys).toEqual(expect.arrayContaining(['stiffness', 'damping', 'density']))
  for (const key of keys) await app.use(key)
})

test('tools: fingers and blades', async ({app}) => {
  await app.openCard('Tools')
  const keys = await app.keysIn(await app.unfold('Fingers and blades'))
  expect(keys.length).toBeGreaterThan(3)
  for (const key of keys) { expect(setting[key].source ?? setting[key].help).toBeTruthy(); await app.use(key) }
  // A sliding finger can't hold more than a resting one. The value stops there, and a message says why.
  await app.type('scalp.skinFriction', app.shown('scalp.skinFriction', .9))
  await expect(app.told('a sliding finger cannot grip more than a resting one')).toBeVisible()
  expect(await app.value('scalp.skinFriction')).toBe(await app.value('scalp.skinFrictionStart'))
})

test('tools: readings', async ({app}) => {
  const [id] = await pair(app)
  await app.openCard('Tools')
  const pull = await app.unfold('What the pull does'), all = await app.unfold('Readings')
  await expect(all.locator('dt')).toHaveCount(7)
  // It can be saved as soon as anything has moved, also before this test.
  await expect(all.getByRole('button', {name: 'Save the last motion'})).toBeEnabled({enabled: await app.look(() => lab.case.recorded > 0)})
  await expect(pull).toContainText('they do not tell what is safe')
  // Without a hand there is nothing to read, and no column of dashes says so.
  await expect(pull.locator('dt')).toHaveCount(0); await expect(pull).toContainText('Nothing is pulled. While you pull a loc, its numbers stand here.')
  await app.page.keyboard.press('p')
  const [from, to] = await tight(app, id, .5)
  await app.drag(from, to, async () => { await expect(pull).toContainText(/Pull now(?!0 g)[\d.]+ k?g · [\d.]+ N/); await expect(pull.locator('dt')).toHaveCount(10) })
  await expect(pull).toContainText(/Highest pull.*[\d.]+ g · [\d.]+ N/)
  await expect(pull.locator('dt')).toHaveText(['Highest pull']); await expect(pull).toContainText('The other numbers stand here while you pull.')
  await expect.poll(() => app.look(() => lab.case.recorded)).toBeGreaterThan(20)
  await app.card.getByRole('switch', {name: 'Real physics'}).click(); await expect.poll(() => app.look(() => lab.case.playing)).toBe(false)
  const {name, json} = await app.file(() => all.getByRole('button', {name: 'Save the last motion'}).click())
  expect(name).toBe(`LocLab-${await app.value('seed')}-two-locs-day-0-motion.json`)
  expect(json.format).toBe('LocLab.Motion.5')
})
