// Pictures and files, also those that earlier versions saved.
import {readFile} from 'node:fs/promises'
import {alone, expect, test} from './app.mjs'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')
const state = app => app.look(() => {
  const {settings, locks, edits, pair, day} = lab.case, {rig, model} = lab.viewer
  return {settings, locks: [...locks].sort(), edits, pair, day, camera: [rig.yaw, rig.pitch, rig.tall, ...rig.target.toArray()].map(v => Number(v.toFixed(2))), head: model.quaternion.toArray(), lines: lab.viewer.hair.locs.map(l => [...l.live])}
})
// Open a file through the menu.
async function choose(app, name, text) {
  const [chooser] = await Promise.all([app.page.waitForEvent('filechooser'), app.menu(/^Open a file/, 'Open a file')])
  await chooser.setFiles({name, mimeType: 'application/json', buffer: Buffer.from(text)})
}
// Drag a file from the desktop onto the page.
async function drop(app, name, text) {
  const data = await app.page.evaluateHandle(([name, text]) => { const data = new DataTransfer(); data.items.add(new File([text], name, {type: 'application/json'})); return data }, [name, text])
  await app.page.dispatchEvent('main', 'dragenter', {dataTransfer: data})
  await expect(app.page.getByText('Drop the file to open it')).toBeVisible()
  await app.page.dispatchEvent('main', 'drop', {dataTransfer: data})
  await expect(app.page.getByText('Drop the file to open it')).toBeHidden()
}
const opened = async (app, name) => { await expect(app.told(`${name} is open.`)).toBeVisible({timeout: 60_000}); await app.still(); await app.landed() }

test('files: picture', async ({app}) => {
  const {name, body} = await app.file(() => app.menu('Save a picture'))
  expect(name).toBe(`LocLab-${await app.value('seed')}-two-locs-day-0.png`)
  expect(body.subarray(1, 4).toString()).toBe('PNG')
  // As large as the view, less what the bars take on one side only, so that the hair is in its middle.
  const view = await app.look(() => { const {insets: {left, right, top, bottom}, width, height} = lab.viewer.rig, fine = lab.viewer.renderer.domElement.width / width; return {width: fine * (width - Math.abs(left - right)), height: fine * (height - Math.abs(top - bottom))} })
  expect(Math.abs(body.readUInt32BE(16) - view.width)).toBeLessThanOrEqual(2); expect(Math.abs(body.readUInt32BE(20) - view.height)).toBeLessThanOrEqual(2)
  // There is hair in it, and a light page around it.
  const tones = await app.look(async bytes => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))])), sheet = new OffscreenCanvas(image.width, image.height).getContext('2d')
    sheet.drawImage(image, 0, 0)
    const {data} = sheet.getImageData(0, 0, image.width, image.height)
    let dark = 0, light = 0
    for (let i = 0; i < data.length; i += 4) { const v = data[i] + data[i + 1] + data[i + 2]; if (v < 150) dark++; if (v > 690) light++ }
    return {dark: 4 * dark / data.length, light: 4 * light / data.length}
  }, body.toString('base64'))
  expect(tones.dark).toBeGreaterThan(.015); expect(tones.light).toBeGreaterThan(.5)
})

test('files: picture beside a card', async ({app}) => {
  // The card is not in the picture, so neither is the room that it takes. The hair stands in the middle.
  await app.openCard('Hair'); await app.finished()
  const {body} = await app.file(() => app.menu('Save a picture'))
  const {width, height, left, right, top, bottom} = await app.look(async bytes => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))])), sheet = new OffscreenCanvas(image.width, image.height).getContext('2d')
    sheet.drawImage(image, 0, 0)
    const {data} = sheet.getImageData(0, 0, image.width, image.height), box = {left: 1e9, right: 0, top: 1e9, bottom: 0}
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 180) {
      const x = i / 4 % image.width, y = Math.floor(i / 4 / image.width)
      box.left = Math.min(box.left, x); box.right = Math.max(box.right, x); box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y)
    }
    return {width: image.width, height: image.height, ...box}
  }, body.toString('base64'))
  expect(Math.abs((left + right) / 2 / width - .5), 'from side to side').toBeLessThan(.06)
  expect(Math.abs((top + bottom) / 2 / height - .5), 'from top to bottom').toBeLessThan(.08)
})

test('files: save', async ({app}) => {
  const {page} = app
  // A case with a bit of everything: settings, a lock, a loc of its own, a pull and another view.
  await app.given({ageDays: 60, curlTurnMm: 6}); await app.look(() => lab.ask('toggleLock', 'length', true))
  const id = await app.look(() => lab.case.pair[0])
  await app.look(id => lab.ask('adjust', id, {length: 120}), id)
  await app.look(() => lab.face('back')); await app.landed()
  const before = await state(app)
  const {name, json} = await app.file(() => app.menu('Save this case'))
  expect(name).toBe(`LocLab-${before.settings.seed}-two-locs-day-60.json`)
  expect(json.version).toBe('LocLab.3'); expect(json.independentPair).toBe(true)
  // Something else in between.
  await app.look(() => lab.act('Making the head', 'loadPreset', 0, true)); await app.still(); await app.look(() => lab.face('crown')); await app.landed()
  expect(await state(app)).not.toEqual(before)
  await choose(app, name, JSON.stringify(json)); await opened(app, name)
  expect(await state(app)).toEqual(before)
  // The case from before is one undo away.
  await app.told(`${name} is open.`).getByRole('button', {name: 'Undo'}).click()
  await expect.poll(() => app.value('stage')).toBe(0)
  await page.keyboard.press('Escape')
})

// The day on screen was only looked at while time ran, and the file got the one before it.
test('files: save while the hair grows', async ({app}) => {
  await app.watchGrowth()
  await expect.poll(() => app.look(() => lab.state.draft.ageDays ?? 0), {timeout: 30_000}).toBeGreaterThan(8)
  const {name, json} = await app.file(() => app.menu('Save this case')), day = await app.look(() => lab.case.settings.ageDays)
  expect(day).toBeGreaterThan(8); expect(json.settings.ageDays).toBe(day); expect(name).toContain(`-day-${day}.json`)
  await expect(app.told('Time has stopped on that day.')).toBeVisible()
  expect(await app.look(() => lab.state.growing)).toBe(false)
})

// Physics is off after a file was opened. Locs that were on their way when it was saved used to hang in the air then.
test('files: hair that still moves', async ({app}) => {
  test.setTimeout(150_000)
  const [id] = await app.look(() => lab.case.pair), line = () => app.look(id => [...lab.viewer.hair.find(id).live], id), apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))
  const start = await line()
  await app.look(() => document.activeElement.blur()); await app.page.keyboard.press('p'); await expect(app.hand).toBeVisible()
  const from = await app.on(id, .7)
  await app.drag(from, [from[0] + (from[0] < await app.look(() => innerWidth / 2) ? -60 : 60), from[1] - 30], async () => { await expect.poll(async () => apart(await line(), start), {timeout: 30_000}).toBeGreaterThan(12) })
  const {json: record} = await app.file(() => app.menu('Save this case'))
  expect(record.moving).toBe(true)
  await app.physics(false); await app.still()
  await choose(app, 'swing.json', JSON.stringify(record)); await expect(app.told('swing.json is open.')).toBeVisible({timeout: 60_000})
  expect(await app.look(() => lab.state.physics)).toBe(false)
  await expect.poll(async () => apart(await line(), start), {timeout: 60_000}).toBeLessThan(1)
  await expect.poll(() => app.look(() => lab.case.playing)).toBe(false)

  // A file that is refused changes nothing, so physics stays on.
  await app.physics(true); await expect.poll(() => app.look(() => lab.case.playing)).toBe(true)
  await choose(app, 'torn.json', JSON.stringify({...record, strands: record.strands.map(s => ({...s, line: s.line.map(([x, y, z]) => [x + 3, y, z])}))}))
  await expect(app.page.locator('[data-sonner-toast][data-type="warning"]').first()).toContainText('Nothing was changed.')
  const ticks = await app.look(() => lab.case.ticks)
  expect(await app.look(() => lab.state.physics)).toBe(true); await expect(app.hand).toBeVisible()
  await app.look(() => lab.ask('hold', {kind: 'loc', id: lab.case.pair[0], index: 12})); await expect.poll(() => app.look(() => lab.case.ticks)).toBeGreaterThan(ticks)
  await app.look(() => lab.ask('letGo')); await app.physics(false); await app.still()
})

// The days that the hair grew by itself went on from the file's day, so the case was another one a moment later.
test('files: opened while the hair grows', async ({app}) => {
  await app.given({ageDays: 90}); const {name, json} = await app.file(() => app.menu('Save this case')), before = await state(app)
  await app.given({ageDays: 0}); await app.watchGrowth(); await expect.poll(() => app.look(() => lab.state.draft.ageDays ?? 0), {timeout: 30_000}).toBeGreaterThan(4)
  await drop(app, name, JSON.stringify(json)); await opened(app, name)
  expect(await app.look(() => lab.state.growing)).toBe(false); expect(await state(app)).toEqual(before)
  await app.page.waitForTimeout(700); await app.still(); expect(await state(app)).toEqual(before)
})

// With physics off a head stands upright. A file with a turned one says so.
test('files: a turned head', async ({app}) => {
  await app.openCard('Tools'); await (await app.unfold('Turn or move the head')).getByRole('button', {name: 'Turn the head'}).click(); await app.still(); await app.landed()
  const turned = () => app.look(() => 1 - Math.abs(lab.viewer.model.quaternion.w)), from = await app.beside()
  await app.drag(from, [from[0] - 90, from[1] + 30]); await expect.poll(turned).toBeGreaterThan(.002)
  const {json} = await app.file(() => app.menu('Save this case'))
  await app.physics(false); await expect.poll(turned).toBeLessThan(1e-6)
  await choose(app, 'turned.json', JSON.stringify(json)); await expect(app.told('The head was turned when this case was saved. It stands upright while physics is off.')).toBeVisible({timeout: 60_000})
  await app.still(); expect(await turned()).toBeLessThan(1e-6)
})

test('files: grown locs', async ({app}) => {
  await app.given({'hair.on': true, 'hair.retwistEvery': 0, ageDays: 50}, 80_000)
  await app.look(() => lab.addCare({kind: 'wash', day: 20}))
  await app.still()
  const seen = () => app.look(async () => { const {settings, events} = lab.case, id = lab.case.pair[0], {length, width, hairs} = await lab.ask('growthOf', id); return {settings, events, length, width, hairs} }), before = await seen()
  expect(before.events).toMatchObject([{kind: 'wash', day: 20}])
  const {name, json} = await app.file(() => app.menu('Save this case'))
  // Another head in between.
  await app.look(() => lab.act('Making the head', 'loadPreset', 0, true)); await app.still()
  expect(await app.value('hair.on')).toBe(false)
  await choose(app, name, JSON.stringify(json)); await opened(app, name); await app.still(80_000)
  expect(await seen()).toEqual(before)
  await app.page.keyboard.press('Control+z'); await app.still()
  expect(await app.value('hair.on')).toBe(false)
})

test('files: open', async ({app}) => {
  const before = await state(app)
  for (const [name, text, words] of [
    ['notes.json', 'these are not the hairs you are looking for', 'This file can’t be read.'],
    ['other.json', '{"version": "Something.1", "hairs": 4}', 'This is not a LocLab case or study. Nothing was changed.'],
    ['broken.json', JSON.stringify({...JSON.parse(await read('../examples/crown-730.json')), pair: ['L01.06', 'L01.06']}), ''],
    // One without settings got past the first look once and failed inside the simulator.
    ['bare.json', JSON.stringify({...JSON.parse(await read('../examples/crown-730.json')), settings: undefined}), ''],
    ['empty.json', '{"version": "LocLab.3"}', ''],
  ]) {
    await drop(app, name, text)
    const said = app.page.locator('[data-sonner-toast][data-type="warning"]').first()
    await expect(said).toBeVisible(); await expect(said).toContainText(`Can’t open ${name}. ${words}`); await expect(said).toContainText('Nothing was changed.')
    await app.still()
    expect(await state(app), name).toEqual(before)
    await expect(said).toBeHidden()
  }
  await drop(app, 'crown-730.json', await read('../examples/crown-730.json')); await opened(app, 'crown-730.json')
  expect(await app.value('ageDays')).toBe(730)
})

// One damaged number once kept the simulator busy for good, and nothing on the screen could end that.
test('files: a day that nobody reaches', async ({app}) => {
  const before = await state(app), {json} = await app.file(() => app.menu('Save this case')), {page} = app
  json.settings['hair.on'] = true; json.settings.ageDays = 1e15
  const stop = app.loader.getByRole('button', {name: 'Stop'}), said = app.told('Stopped. The case is as it was.')
  for (const way of [() => stop.click(), () => page.keyboard.press('Escape')]) {
    await drop(app, 'damaged.json', JSON.stringify(json)); await expect(app.loader).toContainText('Opening damaged.json'); await expect(app.loader).toContainText('of 1,000,000,000,000,000')
    await expect(stop).toHaveAttribute('data-hint', 'Everything stays as it was before'); await way(); await expect(said).toBeVisible({timeout: 30_000})
    await app.still(); expect(await state(app)).toEqual(before); await expect(said).toBeHidden()
  }
})

test('files: motion', async ({app, browser}, {project}) => {
  // On a page of its own. In the one that all tests share something may have moved before.
  const still = await alone(browser, project, '/two-locs'); await still.still()
  await still.menu('Save the last motion')
  await expect(still.told('Nothing has moved yet')).toBeVisible()
  expect(still.trouble).toEqual([]); await still.context.close()
  await app.menu('Real physics: turn on')
  await app.page.waitForTimeout(600)
  await app.menu('Real physics: turn off'); await app.still()
  const {name, json} = await app.file(() => app.menu('Save the last motion'))
  expect(name).toBe(`LocLab-${await app.value('seed')}-two-locs-day-0-motion.json`)
  expect(json.format).toBe('LocLab.Motion.5')
})

// Saved by the version of 1 January 2027. Its locs grew by the laws of that time.
test('files: real hairs from an earlier version', async ({app}) => {
  const old = JSON.parse(await read('fixtures/grown-before.json'))
  await choose(app, 'grown.json', JSON.stringify(old))
  await expect(app.told('This case is from an older version.')).toBeVisible({timeout: 60_000})
  await app.still()
  const now = await app.look(() => { const {settings, pair, events, edits} = lab.case; return {day: settings.ageDays, pair, real: settings['hair.on'], events: events.map(e => [e.kind, e.day]), edits, locs: lab.viewer.hair.locs.length} })
  expect(now).toEqual({day: old.settings.ageDays, pair: old.pair, real: true, events: old.events.map(e => [e.kind, e.day]), edits: old.edits, locs: 2})
  // Saved again, it opens as it is.
  const saved = await app.file(() => app.menu('Save this case')), lines = await app.look(() => lab.viewer.hair.locs.map(l => [...l.live]))
  await choose(app, 'again.json', saved.body.toString()); await opened(app, 'again.json')
  expect(await app.look(() => lab.viewer.hair.locs.map(l => [...l.live]))).toEqual(lines)
})

// Nobody knows yet what a later LocLab will write. A file that doesn't fit here says at least where it does.
test('files: from a newer LocLab', async ({app}) => {
  const {json} = await app.file(() => app.menu('Save this case')), before = await state(app)
  await choose(app, 'later.json', JSON.stringify({...json, grownBy: json.grownBy + 1, settings: {...json.settings, length: 9000}}))
  await expect(app.told('Can’t open later.json. A newer LocLab has saved this file.')).toBeVisible({timeout: 60_000})
  await app.still(); expect(await state(app)).toEqual(before)
  // What fits is opened, and real hairs grow as they do here.
  await choose(app, 'grown-later.json', JSON.stringify({...JSON.parse(await read('fixtures/grown-before.json')), grownBy: json.grownBy + 1}))
  await expect(app.told('This case is from a newer version. Its locs were grown anew and can look different.')).toBeVisible({timeout: 60_000})
  await opened(app, 'grown-later.json')
})

// These four were saved with the interface from before the redesign.
test('files: from earlier versions', async ({app}) => {
  const old = JSON.parse(await read('fixtures/pair-before-redesign.json'))
  await choose(app, 'pair.json', JSON.stringify(old)); await opened(app, 'pair.json')
  expect(await app.look(() => lab.case.pair)).toEqual(old.pair)
  for (const [key, value] of Object.entries(old.settings)) expect(await app.value(key), key).toEqual(value)
  // Every loc lies exactly where it lay.
  const lines = await app.look(() => Object.fromEntries(lab.viewer.hair.locs.map(l => [l.info.id, [...l.live]])))
  for (const h of old.strands) h.line.flat().forEach((v, i) => expect(lines[h.id][i]).toBeCloseTo(v, 3))
  // They stand in the arches of that time until somebody lets them hang. The loader then says that, and no longer that a file is opened.
  expect(await app.value('hangs')).not.toBe(true)
  await app.look(() => { window.said = []; window.unhear = lab.store.subscribe(() => { const text = lab.state.making?.text; if (text && !said.includes(text)) said.push(text) }) })
  await app.openCard('Tools'); await app.unfold('Other ways back'); await app.press('Let the hair hang')
  expect(await app.look(() => { unhear(); return said })).toEqual(['Letting the locs hang'])
  expect(await app.value('hangs')).toBe(true); await expect.poll(() => app.look(() => lab.state.physics)).toBe(true)
  await app.physics(false); await app.still()

  // The first format did not keep how a loc came about.
  const {generatedAt, probes, archive, peaks, scalp, ...first} = old
  const plain = {...first, version: 'LocLab.2', strands: old.strands.map(({rest, velocity, history, links, offset, traits, ...h}) => h)}
  await choose(app, 'first.json', JSON.stringify(plain)); await opened(app, 'first.json')
  expect(await app.value('seed')).toBe(old.settings.seed)

  // A trial plan opens its page.
  const study = JSON.parse(await read('fixtures/study-before-redesign.json'))
  await choose(app, 'study.json', JSON.stringify(study))
  await expect(app.told('The trial plan is open.')).toBeVisible({timeout: 60_000}); await app.still()
  await expect(app.card).toHaveAttribute('aria-label', 'Try many heads')
  expect(await app.look(() => lab.case.plan?.cases.length ?? lab.case.study?.cases.length)).toBe(study.cases.length)

  // A root contact test can be run again with the same press.
  const contact = JSON.parse(await read('fixtures/contact-before-redesign.json'))
  await choose(app, 'contact.json', JSON.stringify(contact)); await opened(app, 'contact.json')
  await expect(app.card).toHaveAttribute('aria-label', 'Press two roots together')
  expect(await app.look(() => { const {amplitudeMm, friction, steps, compare} = lab.state.trial; return {amplitudeMm, friction, steps, compare} }))
    .toEqual({amplitudeMm: contact.config.amplitudeMm, friction: contact.config.friction, steps: contact.config.steps, compare: contact.config.compare})
})
