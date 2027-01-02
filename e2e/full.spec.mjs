// The full head. A change here takes much longer than with two locs, so these
// tests only ask what is special about it.
import {readFile} from 'node:fs/promises'
import {expect, patterns, test} from './app.mjs'

test.use({workspace: 'head'})
test.describe.configure({timeout: 240_000})

const locs = app => app.look(() => lab.viewer.hair.locs.length)
const chosen = app => app.look(() => lab.case.selected)
const details = async (app, id) => {
  await app.tap(await app.on(id, .4)); await expect.poll(() => chosen(app)).toBe(id)
  await app.page.getByRole('group', {name: 'Loc ' + id}).getByRole('button', {name: 'Details'}).click()
  await expect(app.card).toHaveAttribute('aria-label', 'Loc ' + id)
}
// A loc in the middle of the picture that nothing hides.
const inFront = app => app.look(() => {
  const {viewer} = lab, {insets, width, height} = viewer.rig, x = (insets.left + width - insets.right) / 2, y = insets.top + .42 * (height - insets.top - insets.bottom)
  for (let r = 0; r < 160; r += 8) for (let a = 0; a < 6.28; a += .5) { const hit = viewer.pick(x + r * Math.cos(a), y + r * Math.sin(a), 0); if (hit?.kind === 'loc') return hit.id }
  return ''
})

test('full: first look', async ({app}) => {
  // The tests share this page, so there is a step to undo already, and Redo stands beside it.
  await app.opening(20)
  expect(await locs(app)).toBe(134)
  await expect(app.page.getByText('134 locs')).toBeVisible({visible: !app.phone})
})

// The head of today can have other locs than it has started with.
test('full: new parts change how many locs there are', async ({app}) => {
  await app.given({'hair.on': true, count: 30, ageDays: 24}); await app.openCard('Hair')
  const today = app.card.getByText('locs today')
  expect(await locs(app)).toBe(30); await expect(today).toHaveCount(0)
  await app.look(() => lab.addCare({kind: 'newpart', day: 12, count: 50, pattern: 0})); await app.still()
  expect(await app.look(() => lab.case.events.map(e => e.kind))).toEqual(['newpart'])
  expect(await locs(app)).toBe(50); await expect(today).toHaveText('50 locs today'); expect(await app.value('count')).toBe(30)
  await app.look(() => lab.undo()); await app.still()
  expect(await locs(app)).toBe(30); await expect(today).toHaveCount(0)
})

// Where clippers keep the hair short there is no loc: the card counts the others, and what is short says so.
test('full: locs on a part of the head only', async ({app}) => {
  await app.given({'hair.on': true, count: 30, ageDays: 24}); await app.openCard('Hair'); await app.unfold('Parting')
  const today = app.card.getByText('locs today'), rest = app.row('hair.restMm'), short = () => app.look(() => lab.case.short)
  await expect(rest).toHaveCount(0); expect(await short()).toBe(0)
  await app.row('hair.area').getByRole('combobox').click(); await app.page.getByRole('option', {name: 'Only on top'}).click(); await app.still()
  expect(await app.value('hair.area')).toBe(3); expect(await locs(app)).toBe(30)
  const kept = await short(); expect(kept).toBeGreaterThan(8); expect(kept).toBeLessThan(25)
  await expect(today).toHaveText(new RegExp(`^${30 - kept} locs today`)); await expect(rest).toBeVisible()
  await expect(app.page.getByText(new RegExp(`^${30 - kept} locs · about`))).toBeVisible({visible: !app.phone})
  // Every section of the head is drawn, some with a loc and some with short hair.
  const drawn = await app.look(() => lab.viewer.hair.locs.map(l => l.info.length)); expect(drawn.filter(mm => mm < 12).length).toBe(kept)
  // One step back there are locs all over again, and one step on the hair is short again. Then its length can be chosen.
  await app.look(() => lab.undo()); await app.still(); await expect(today).toHaveCount(0); await expect(rest).toHaveCount(0); expect(await short()).toBe(0)
  await app.look(() => lab.redo()); await app.still(); expect(await short()).toBe(kept); await app.use('hair.restMm')
})

// Somebody who leaves the hair alone has no parts, and the locs are of very different size.
test('full: a head without parts', async ({app}) => {
  await app.given({'hair.on': true, count: 30, ageDays: 1}); await app.openCard('Hair'); await app.unfold('Parting')
  const none = app.card.getByRole('button', {name: 'None', exact: true})
  await expect(app.row('hair.partStray')).toBeVisible()
  await none.click(); await app.still()
  expect(await app.value('pattern')).toBe(4); expect(await locs(app)).toBe(30)
  // There is no part that could stray, and another head has other pieces.
  await expect(app.row('hair.partStray')).toHaveCount(0)
  // The older locs always stand in parts.
  await app.toggle('hair.on', false); expect(await app.value('pattern')).toBe(3); await expect(none).toHaveCount(0)
})

// More locs than the older kind can have, and fewer.
for (const count of [5, 300]) test(`full: ${count} locs`, async ({app}) => {
  await app.given({'hair.on': true, count, ageDays: 1}); expect(await locs(app)).toBe(count)
  await expect(app.page.getByText(new RegExp(`^${count} locs · about`))).toBeVisible({visible: !app.phone})
  await app.openCard('Hair'); await app.toggle('hair.on', false)
  expect(await app.value('count')).toBe(count < 24 ? 24 : 134); expect(await locs(app)).toBe(count < 24 ? 24 : 134)
})

// Full detail of 134 locs is 1,690 MB. From here nobody can see it.
test('full: as much hair as the picture can show', async ({app}) => {
  await app.finished()
  const {levels, bytes, locs: all} = await app.look(() => lab.viewer.stats())
  expect(all).toBe(134)
  expect(Object.keys(levels)).not.toContain('full')
  expect(bytes).toBeLessThan(450e6)
  // The page goes on while the picture is drawn once more.
  const longest = await app.look(async () => {
    const {viewer} = lab
    let last = performance.now(), most = 0, on = true
    const tick = () => { const now = performance.now(); most = Math.max(most, now - last); last = now; if (on) setTimeout(tick, 0) }
    tick(); viewer.invalidate(); await viewer.whenSettled(); on = false
    return most
  })
  expect(longest, 'ms that the page stood still').toBeLessThan(700)
})

// One loc is shorter afterwards. The head still has as many locs, and another view and the kept case know of the cut.
test('full: cut a loc', async ({app}) => {
  const id = 'L01.01', now = () => app.look(id => { const row = lab.viewer.strands.rows.find(r => r.id === id); return {locs: lab.state.shown.locs, cuts: lab.case.cuts.map(c => c.id), left: row?.cut ? Math.round(row.cut[1]) : null} }, id), {locs} = await now()
  await app.menu('Cut a loc'); expect(await app.look(() => lab.state.tool)).toBe('cut')
  await app.tap(await app.on(id, .7)); await expect(app.told(`${id} is cut`)).toBeVisible()
  const cut = await now(); expect(cut).toEqual({locs, cuts: [id], left: cut.left}); expect(cut.left).toBeGreaterThan(40)
  await app.page.getByRole('tab', {name: 'Two locs'}).click(); await app.still(); expect((await now()).cuts).toEqual([id])
  await app.page.getByRole('tab', {name: 'Full head'}).click(); await app.still(); expect(await now()).toEqual(cut)
})

// As in a CAD program: wherever one zooms in and turns, the camera stays outside of the skin and the head in the picture.
test('full: the camera never gets into the head', async ({app}) => {
  const {page} = app, seen = () => app.look(() => {
    const {viewer} = lab, {rig} = viewer, p = rig.camera.position.clone().applyMatrix4(viewer.head.matrixWorld.clone().invert()), {x, y} = rig.project(rig.target)
    return {inside: viewer.headHull.inside(p.x, p.y, p.z), tall: rig.tall, middle: Math.hypot(x - rig.width / 2 - rig.offset.x, y - rig.height / 2 - rig.offset.y), hit: !!viewer.pick(rig.width / 2 + rig.offset.x, rig.height / 2 + rig.offset.y, 30)}
  })
  const [x, y, home] = await app.look(() => { const {rig} = lab.viewer; return [rig.width / 2 + rig.centre.x, rig.height / 2 + rig.centre.y, rig.tall] })
  for (const [dx, dy] of app.phone ? [[0, 0], [40, 60]] : [[0, 0], [-90, 70], [100, -60]]) {
    await app.look(() => lab.face('threeQuarter', true)); await app.landed()
    for (let i = 0; i < 4; i++) {
      if (app.phone) await app.pinch([x + dx, y + dy], 24, 118); else { await page.mouse.move(x + dx, y + dy); for (let k = 0; k < 6; k++) await page.mouse.wheel(0, -240) }
      await app.landed(); expect((await seen()).inside, `closer at ${dx}, ${dy}, step ${i}`).toBe(false)
    }
    const {tall} = await seen(); expect(tall).toBeLessThan(.2 * home); expect(tall, 'mm in the picture').toBeGreaterThan(3.9)
    for (const [a, b] of [[150, 20], [-120, 90]]) {
      await app.drag([x, y], [x + (app.phone ? a / 2 : a), y + b], {steps: 5}); await app.landed()
      const {inside, middle, hit, tall} = await seen()
      expect(inside, `turned by ${a}, ${b}`).toBe(false); expect(middle).toBeLessThan(2); expect(hit, 'the head is still in the middle of the picture').toBe(true)
      // Between the locs the camera can stand inside of one, and what it takes hold of must still lie before it.
      expect(tall, 'mm in the picture after a turn').toBeGreaterThan(3.9)
    }
  }
})

// Each step of a slider costs about a second here. Only the newest one counts. All hair of the new day takes about 45 s on the phone size.
test('full: the time slider does not fall behind', async ({app}) => {
  test.setTimeout(200_000)
  const [x, y, wide] = await app.time.getByRole('slider', {name: 'Time'}).evaluate(e => { const r = e.closest('[data-hint]').getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.width] })
  await app.look(() => { const {viewer} = lab, {lookAt} = viewer; window.looks = 0; viewer.lookAt = message => { window.looks++; lookAt.call(viewer, message) } })
  await app.drag([x + 1, y], [x + .5 * wide, y], {steps: 40, wait: 25})
  const start = Date.now()
  await expect(app.loader).toContainText(/Growing to day 1\d\d/)
  await expect.poll(() => app.look(() => lab.state.making?.step), {timeout: 40_000}).toBe('hair')
  expect(Date.now() - start, 'ms until the hairs are begun').toBeLessThan(15_000)
  expect(await app.look(() => { delete lab.viewer.lookAt; return window.looks })).toBeLessThan(10)
  await app.still(150_000); expect(Math.abs(await app.value('ageDays') - 183)).toBeLessThan(8)
})

test('full: only locs are pulled', async ({app}) => {
  const {page} = app
  await app.openCard('Tools')
  await expect(app.button('Pull a loc')).toBeVisible(); await expect(app.card.getByRole('button', {name: /single hair|pull a hair|put back/i})).toHaveCount(0)
  await page.keyboard.press('h'); expect(await app.look(() => lab.state.tool)).toBe('look')
  await app.button('Close tools').click()
  await page.getByRole('button', {name: /^LocLab/}).click()
  await page.getByPlaceholder('What do you want to do?').fill('Pull a')
  await expect(page.getByRole('option', {name: 'Pull a loc'})).toBeVisible(); await expect(page.getByRole('option', {name: 'Pull a hair'})).toHaveCount(0)
  await page.keyboard.press('Escape')
  await app.openTest('Hairs that cross over'); await expect(app.card).toContainText('works in Two locs')
  await page.keyboard.press('Escape'); await app.landed()

  // Pull one of them.
  const id = await inFront(app)
  await details(app, id)
  await expect(app.card.getByRole('button', {name: 'One single hair'})).toHaveCount(0)
  await app.button(`Close loc ${id}`, false).or(app.card.getByRole('button', {name: /^Close/})).first().click(); await app.landed()
  await page.keyboard.press('p'); expect(await app.look(() => lab.state.tool)).toBe('pull')
  const from = await app.on(id, .6), line = () => app.look(id => [...lab.viewer.hair.find(id).live], id), start = await line()
  await app.drag(from, [from[0] + 50, from[1] + 10], async () => {
    await expect.poll(async () => Math.max(...(await line()).map((v, i) => Math.abs(v - start[i])))).toBeGreaterThan(4)
  })
  await app.openCard('Tools'); await app.press('Undo all pulls')
  await expect.poll(async () => Math.max(...(await line()).map((v, i) => Math.abs(v - start[i])))).toBeLessThan(1)
})

// A pointer knows no depth. The hand used to stay as deep as the loc had hung, so over the face it went into the head, and the loc stopped at the temple.
test('full: a loc from the side goes over the face', async ({app}) => {
  test.setTimeout(150_000)
  await app.look(() => lab.face('front', true)); await app.landed()
  await app.page.keyboard.press('p'); await expect.poll(() => app.look(() => lab.case.playing)).toBe(true); await app.landed()
  // A loc that hangs beside the face, and a place over the face beside the eye.
  const {id, from, to} = await app.look(() => {
    const {viewer} = lab, found = []
    for (const {info, live} of viewer.hair.locs) for (const share of [.7, .6, .65, .5, .8]) {
      const i = Math.round(share * (live.length / 3 - 1)), q = live.subarray(3 * i, 3 * i + 3), at = viewer.locate(q), hit = viewer.pick(at.x, at.y)
      if (q[0] < 62 || q[1] < -5 || q[1] > 60 || hit?.id !== info.id || hit.index < 10) continue
      const goal = viewer.locate([48, -70, q[2] + 22]); found.push({id: info.id, from: [at.x, at.y], to: [goal.x, goal.y], wide: q[0]}); break
    }
    return found.sort((a, b) => a.wide - b.wide)[0]
  })
  // How far its middle line lies beside the pointer, as a share of its own half width.
  const beside = () => app.look(([id, x, y]) => {
    const {viewer} = lab, {live, info} = viewer.hair.find(id)
    return Math.min(...Array.from({length: live.length / 3 - 1}, (_, i) => viewer.locate(live.subarray(3 * i + 3, 3 * i + 6))).map(at => Math.hypot(at.x - x, at.y - y) / (info.radius * viewer.rig.density(at.depth))))
  }, [id, ...to])
  await app.drag(from, to, async () => { await expect.poll(beside, {timeout: 40_000}).toBeLessThan(2) })
})

test('full: neighbours', async ({app}) => {
  const {page} = app, id = await inFront(app), lit = () => app.look(() => Object.fromEntries([...lab.viewer.hair.lit].filter(([, light]) => light > 0)))
  await details(app, id)
  // As long as the card is open the neighbour is lit up as well, more faintly. A name alone says nothing about its place.
  const first = await app.look(id => lab.case.pair.find(other => other !== id), id)
  await expect.poll(lit).toEqual({[id]: 1, [first]: .45})
  // Any of its neighbours.
  await app.card.getByRole('combobox', {name: 'Neighbour'}).click()
  await expect(page.getByRole('option').nth(2)).toBeVisible()
  const names = (await page.getByRole('option').allInnerTexts()).map(t => t.trim()); expect(names.length).toBeGreaterThan(2)
  const near = names.at(-1); await page.getByRole('option', {name: near}).click()
  await expect.poll(() => app.look(() => [...lab.case.pair].sort())).toEqual([id, near].sort())
  await expect.poll(lit).toEqual({[id]: 1, [near]: .45})
  await app.look(() => lab.show(null)); await expect.poll(lit).toEqual({[id]: 1})
  await app.look(() => lab.show('loc')); await expect.poll(lit).toEqual({[id]: 1, [near]: .45})
  // Only these two, then all again.
  await app.press(`Hide all locs but ${id} and ${near}`); await expect.poll(() => locs(app)).toBe(2)
  await app.press('Show all locs again'); await expect.poll(() => locs(app)).toBe(134)
  // The same two in Two locs, and back.
  await app.press(`Open ${id} and ${near} in Two locs`)
  await expect(page.getByRole('tab', {name: 'Two locs'})).toHaveAttribute('aria-selected', 'true')
  expect(await app.look(() => lab.viewer.hair.locs.map(l => l.info.id).sort())).toEqual([id, near].sort())
  await page.getByRole('tab', {name: 'Full head'}).click(); await app.still()
  expect(await locs(app)).toBe(134)
})

test('full: one head in every view', async ({app}) => {
  const {page} = app, tab = async name => { await page.getByRole('tab', {name}).click(); await app.still(); await expect(page.getByText('This part stopped working.')).toHaveCount(0) }
  await app.openCard('Hair'); await app.type('length', 90)
  const tall = await app.look(() => Object.fromEntries(lab.viewer.hair.locs.map(l => [l.info.id, l.info.length])))
  await tab('Two locs')
  expect(await app.value('length')).toBe(90)
  for (const [id, length] of await app.look(() => lab.viewer.hair.locs.map(l => [l.info.id, l.info.length]))) expect(length).toBeCloseTo(tall[id], 3)
  await app.openCard('Hair'); await app.type('length', 60)
  await tab('Full head')
  expect(await app.value('length')).toBe(60)
  // One step back undoes what came from the other view.
  await page.getByRole('button', {name: 'Undo', exact: true}).first().click(); await app.still()
  expect(await app.value('length')).toBe(90)
})

// Two locs of real hairs are drawn already on the head, so they could be shown at once. The piece of scalp under them still has to be cut.
test('full: two locs come together with their scalp', async ({app}) => {
  await app.given({'hair.on': true, count: 30, ageDays: 24})
  await app.look(() => {
    window.seen = {pair: 0, bare: 0}
    const one = () => {
      const {viewer} = lab
      if (viewer.hair.locs.length === 2 && !viewer.veiled) { seen.pair++; if (viewer.patch.waits || !viewer.patch.group.children.length) seen.bare++ }
      if (!seen.enough) requestAnimationFrame(one)
    }
    one()
  })
  await app.page.getByRole('tab', {name: 'Two locs'}).click(); await app.still()
  // The loader has just gone, so the next moment has to be seen as well.
  await expect.poll(() => app.look(() => seen.pair)).toBeGreaterThan(0)
  expect(await app.look(() => { seen.enough = true; return seen.bare }), 'moments with two locs without their scalp').toBe(0)
})

test('full: number of locs and parting', async ({app}) => {
  await app.openCard('Hair')
  const least = await app.look(() => lab.case.settings.count)
  await app.type('count', 60); expect(await locs(app)).toBe(60)
  await app.unfold('Parting')
  for (const name of [patterns[2], patterns[0]]) {
    const before = await app.look(() => lab.viewer.hair.locs.map(l => l.live[0]).join())
    await app.card.getByRole('radio', {name}).or(app.card.getByRole('button', {name, exact: true})).first().click(); await app.still()
    expect(await app.value('pattern')).toBe(patterns.indexOf(name))
    expect(await app.look(() => lab.viewer.hair.locs.map(l => l.live[0]).join())).not.toBe(before)
  }
  await app.page.keyboard.press('Control+z'); await app.still(); await app.page.keyboard.press('Control+z'); await app.still(); await app.page.keyboard.press('Control+z'); await app.still()
  expect(await locs(app)).toBe(least)
})

test('full: the floor stays put', async ({app}) => {
  // A whole head grows for a year here. On a busy computer that takes more than a minute.
  test.slow()
  // Where the floor is, and how strong it is drawn.
  const floor = () => app.look(async () => { await lab.viewer.whenSettled(); const {group} = lab.viewer.floor, [grid, shadow] = group.children; return {shown: group.visible, at: shadow.getWorldPosition(shadow.position.clone()).toArray(), grid: grid.visible} })
  const start = await floor()
  expect(start.shown).toBe(true)
  await app.given({ageDays: 365}, 150_000)
  expect(await floor()).toEqual(start)
  // From below there is no floor over the head.
  await app.look(() => { const {rig} = lab.viewer; rig.fly({pitch: -.35}, performance.now(), 1); lab.viewer.invalidate() }); await app.landed()
  expect((await floor()).shown).toBe(false)
  await app.page.keyboard.press('1'); await app.landed(); expect((await floor()).at).toEqual(start.at)
})

// The shadow under the bust was drawn over the hair. Locs that hang lower than its foot had a dark line across them.
test('full: the floor lies behind the hair', async ({app}) => {
  await app.given({length: 250}, 120_000); await app.look(() => lab.face('back', true)); await app.landed()
  const spots = await app.look(() => {
    const {viewer} = lab, {floor: {group}, renderer: {domElement: canvas}} = viewer, low = group.children[1].getWorldPosition(group.position.clone()).z, found = []
    for (const {id, live} of viewer.hair.locs) for (let i = 0; i < live.length; i += 6) {
      if (live[i + 2] > low + 3 || live[i + 2] < low - 40) continue
      const {x, y} = viewer.locate(live.subarray(i, i + 3)), hit = viewer.pick(x, y, 0)
      if (hit?.id === id && document.elementFromPoint(x, y) === canvas) found.push([Math.round(x), Math.round(y)])
    }
    return found
  })
  expect(spots.length).toBeGreaterThan(40)
  const colors = async shown => {
    await app.look(shown => { const {viewer} = lab; viewer.floor.group.children.forEach(part => { part.userData.was ??= part.visible; part.visible = shown && part.userData.was }); viewer.invalidate() }, shown); await app.finished()
    return app.page.evaluate(async ([bytes, spots]) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))])), sheet = new OffscreenCanvas(image.width, image.height).getContext('2d'), share = image.width / innerWidth
      sheet.drawImage(image, 0, 0); return spots.map(([x, y]) => [...sheet.getImageData(Math.round(x * share), Math.round(y * share), 1, 1).data.slice(0, 3)])
    }, [(await app.page.screenshot()).toString('base64'), spots])
  }
  const [bare, whole] = [await colors(false), await colors(true)], darker = bare.map((color, i) => Math.max(...color.map((v, k) => Math.abs(v - whole[i][k]))))
  expect(Math.max(...darker), 'levels of 255 that the floor changes on a loc').toBeLessThan(9)
})

// From straight above its root the other locs hung in front of it.
test('full: the root of a loc lies free', async ({app}) => {
  for (const id of ['L03.10', 'R03.04', 'L06.03']) {
    await app.look(id => { lab.goToLoc(id); lab.viewer.focus(id, true); lab.away() }, id); await app.landed()
    const {free, cut} = await app.look(id => {
      const {viewer} = lab, {live, info} = viewer.hair.find(id), n = info.normal, one = Math.abs(n[2]) < .9 ? [n[1], -n[0], 0] : [0, n[2], -n[1]], size = Math.hypot(...one), a = one.map(v => v / size), b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]
      let free = 0
      for (let k = 0; k < 9; k++) {
        const [c, s] = k ? [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)] : [0, 0], p = viewer.locate([0, 1, 2].map(i => live[i] + .8 * n[i] + 1.1 * info.radius * (c * a[i] + s * b[i]))), hit = viewer.pick(p.x, p.y, 0)
        if (!hit || hit.kind === 'head' || hit.id === id) free++
      }
      return {free, cut: viewer.hair.cuts.size}
    }, id)
    expect(free, `of 9 places around the root of ${id}`).toBeGreaterThan(7)
    // What is left out of the picture is told.
    if (cut) await expect(app.page.getByRole('group', {name: 'Loc ' + id})).toContainText(`${cut} in front cut away`)
    await app.page.keyboard.press('f'); await app.landed(); expect(await app.look(() => lab.viewer.hair.cuts.size), 'every loc is whole again').toBe(0)
  }
})

// The label lay over the face, or over the locs that one wanted to see.
test('full: the label of a loc leaves the face free', async ({app}) => {
  for (const side of ['front', 'threeQuarter']) for (const id of ['L01.01', 'L04.01', 'R03.04']) {
    await app.look(([id, side]) => { lab.face(side, true); return lab.call('choose', id) }, [id, side]); await app.landed()
    const label = app.page.getByRole('group', {name: 'Loc ' + id}); await expect(label).toBeVisible(); await app.page.waitForTimeout(400)
    const {x, y, width, height} = await label.boundingBox(), hidden = await app.look(([x, y, w, h]) => {
      const {viewer} = lab, face = []
      // The face looks to -y: skin in front, between the chin and the hairline.
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 4; j++) { const hit = viewer.pick(x + w * i / 12, y + h * j / 4, 0); if (hit?.kind === 'head') face.push([i, j]) }
      return face.length / 65
    }, [x, y, width, height])
    expect(hidden, `${id} from ${side}: share of the label over bare skin`).toBeLessThan(.12)
  }
})

test('full: a newer change replaces an unfinished one', async ({app}) => {
  const {page} = app
  await app.openCard('Hair')
  const field = app.row('length').getByRole('spinbutton'), slow = []
  for (const length of [120, 80, 100]) { await field.fill(String(length)); await field.press('Enter'); await page.waitForTimeout(400) }
  // The interface answers while the head is being made.
  for (const name of ['Growth', 'Head', 'Hair']) { const t = Date.now(); await app.openCard(name); slow.push(Date.now() - t) }
  expect(await app.look(() => !!lab.state.task || !lab.viewer.hair.complete), 'the head is still being made').toBe(true)
  expect(Math.max(...slow), 'ms until a card is open').toBeLessThan(2500)
  await app.still()
  expect(await app.value('length')).toBe(100)
  const longest = await app.look(() => Math.max(...lab.viewer.hair.locs.map(l => l.info.length)))
  expect(longest).toBeGreaterThan(95); expect(longest).toBeLessThan(150)
})

test('full: a picture can be stopped', async ({app}) => {
  const {page} = app, before = await app.camera(), saved = []
  page.on('download', d => saved.push(d.suggestedFilename()))
  const line = page.getByRole('status').filter({hasText: 'Drawing every hair in full detail'}), said = app.told('Stopped. No picture was saved.')
  await app.look(() => { window.heard = []; lab.store.subscribe(() => { const text = lab.state.task?.text; if (text && text !== heard.at(-1)) heard.push(text) }) })
  // By its button, and by Esc. The piece that is being drawn has to be finished first, so it says at once that it was heard.
  for (const stop of [() => line.getByRole('button', {name: 'Cancel'}).click(), () => page.keyboard.press('Escape')]) {
    await app.look(() => { heard.length = 0 }); await app.menu('Save a picture')
    await expect(line).toBeVisible({timeout: 60_000}); await expect(line).toContainText('%')
    await stop(); await expect(said).toBeVisible({timeout: 60_000}); expect(await app.look(() => heard.at(-1))).toBe('Stopping')
    await app.still(); expect(saved).toEqual([]); expect(await app.camera()).toEqual(before); expect(await app.look(() => lab.viewer.hair.complete)).toBe(true)
    await expect(said).toBeHidden({timeout: 15_000})
  }
})

test('full: a case from an earlier version', async ({app}) => {
  const text = await readFile(new URL('../examples/crown90.json', import.meta.url), 'utf8'), old = JSON.parse(text)
  const data = await app.page.evaluateHandle(text => { const data = new DataTransfer(); data.items.add(new File([text], 'crown90.json')); return data }, text)
  await app.page.dispatchEvent('main', 'drop', {dataTransfer: data})
  await expect(app.told('crown90.json is open.')).toBeVisible({timeout: 120_000}); await app.still()
  expect(await app.value('ageDays')).toBe(90); expect(await locs(app)).toBe(old.strands.length)
  const lines = await app.look(() => Object.fromEntries(lab.viewer.hair.locs.map(l => [l.info.id, [...l.live]])))
  for (const h of old.strands) for (const [i, v] of h.line.flat().entries()) if (Math.abs(lines[h.id][i] - v) > 1e-3) throw Error(`${h.id} lies elsewhere: ${lines[h.id][i]} and ${v}`)
})
