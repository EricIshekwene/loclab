// What all browser tests share: a page with LocLab that stays open, ways to
// use it like a person does, and the rule that nothing fails in the background.
//
// Everything is done with the mouse, a finger or the keyboard. `lab` in the page
// is only used to look (which values the simulator has, where a loc is on
// screen) and to set up the case that a test starts from.
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {test as base, expect} from '@playwright/test'
import {reading} from '../src/state/reading.ts'
export {expect}
const load = createRequire(import.meta.url)
export const {setting, stock, lockable, stages, stageLengths, stageDiameters, patterns} = load('../lab/settings.js')
// Where a value lies on its slider.
const {placeOf, valueAt} = load('../lab/scale.js')
// Settings that can't be larger than another one.
const {relations} = load('../lab/scalp/evidence.js'), limitedBy = Object.fromEntries(relations.map(r => ['scalp.' + r.low, 'scalp.' + r.high]))

const quiet = () => {
  const {lab} = window
  return !!lab?.case && !lab.state.task && !lab.state.making && !lab.viewer.veiled && !lab.client.waiting.size && !lab.case.settling && !Object.keys(lab.state.together ? {} : lab.state.draft).length && lab.viewer.hair.complete
}

export class Studio {
  trouble = []
  constructor(context, phone) { this.context = context; this.phone = phone }

  // ---- The page ------------------------------------------------------------------

  async open(address, {whole = true} = {}) {
    if (!this.page) {
      const page = this.page = await this.context.newPage()
      page.on('pageerror', e => this.trouble.push(e.message))
      page.on('console', m => { if (m.type() === 'error') this.trouble.push(m.text()) })
    }
    const [path, hash = ''] = address.split('#')
    // Only an address with another path or search opens the page anew.
    await this.page.goto('about:blank')
    await this.page.goto(path + (path.includes('?') ? '&' : '?') + 'test' + (hash && '#' + hash))
    if (whole) await this.still(); else await this.page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 60_000, polling: 60})
    await this.fine(.4)
  }
  // These tests ask whether things work, not how they look. Software graphics
  // draw a coarser picture several times faster.
  async fine(share) { await this.page.evaluate(share => { const {viewer} = lab; viewer.fineness = share; viewer.resize() }, share) }
  // The usual case in the usual view, with nothing open.
  async fresh(workspace) {
    this.trouble.length = 0
    if (!this.page) await this.open({pair: '/two-locs', scalp: '/scalp'}[workspace] ?? '/')
    await this.page.mouse.move(2, 2)
    // Close what a test left open.
    await this.page.keyboard.press('Escape'); await this.page.keyboard.press('Escape')
    await this.page.evaluate(async workspace => {
      const {lab} = window
      lab.stopGrowing(); lab.store.set({menu: false, dialog: ''}); lab.collect(false); lab.show(null)
      // Randomize picks any head by chance. Here every run gets the same one.
      lab.anyHead = () => lab.case.settings.seed
      await lab.open(workspace)
      await lab.physics(false)
      lab.setLayer('hair'); lab.leave(); lab.setTool('look')
      // Without a graphics card the shadows of single hairs cost most of the time of a picture.
      lab.hide(false); lab.setView({light: 'studio', felt: true, shadows: workspace !== 'scalp', grid: false, flat: false, finest: false, probes: false, trace: false})
      await lab.ask('lockAll', false); await lab.ask('releasePulls')
      await lab.ask('loadPreset', 3, true)
      lab.setSpan(365)
      lab.face('threeQuarter', true)
      document.activeElement?.blur()
    }, workspace)
    await this.still()
    await expect(this.page.locator('[data-sonner-toast]')).toHaveCount(0)
  }
  // Nothing is being worked out, and everything in view has its hairs.
  async still(timeout = 60_000) {
    await this.page.waitForFunction(quiet, null, {timeout, polling: 60}).catch(async error => {
      throw Error(`${error.message.split('\n')[0]} What it still waits for: ` + await this.page.evaluate(() => {
        const {state, viewer, client} = lab, {settling, settings} = lab.case ?? {}, {build, preview, settings: drawn} = viewer.strands ?? {}
        return JSON.stringify({task: state.task?.text, making: state.making, veiled: viewer.veiled, waiting: client.waiting.size, settling, draft: state.draft, complete: viewer.hair.complete, day: settings?.ageDays, drawn: drawn?.ageDays, build, preview})
      }))
    })
  }
  // The picture is finished and smooth as well.
  async finished() { await this.still(); await this.page.evaluate(() => Promise.race([lab.viewer.whenSettled(), new Promise(r => setTimeout(r, 30000))])) }

  // The case that a test starts from.
  async given(change, timeout) { await this.page.evaluate(change => lab.apply(change), change); await this.still(timeout) }

  // ---- Reading -------------------------------------------------------------------

  // What the simulator has. `read` runs in the page.
  look(read, argument) { return this.page.evaluate(read, argument) }
  // Asks the simulator of the view on screen.
  ask(method, ...args) { return this.look(([method, args]) => lab.ask(method, ...args), [method, args]) }
  value(key) { return this.page.evaluate(key => lab.case.settings[key], key) }
  values() { return this.page.evaluate(() => ({...lab.case.settings})) }

  // ---- Time -------------------------------------------------------------------------

  get time() { return this.page.getByRole('region', {name: 'Time', exact: true}) }
  // Real physics on or off with the round button beside the time track. What the hand can do stands in a bar then.
  async physics(on) {
    const round = this.time.getByRole('button', {name: 'Real physics', exact: true})
    if (await round.getAttribute('aria-pressed') !== String(on)) await round.click()
    await expect(round).toHaveAttribute('aria-pressed', String(on))
    await expect(this.hand).toHaveCount(on ? 1 : 0); await this.still()
  }
  get hand() { return this.page.getByRole('toolbar', {name: 'Real physics', exact: true}) }
  // The card over the blurred picture, as long as other hair is made.
  get loader() { return this.page.locator('[data-slot=loader]') }
  // The hair grows on by itself, a day after the other.
  async watchGrowth() {
    await this.time.getByRole('button', {name: /Type an exact time/}).click()
    await this.page.getByRole('dialog', {name: 'Go to an exact time'}).getByRole('button', {name: 'Watch the hair grow'}).click()
  }

  // ---- Cards and menus ---------------------------------------------------------------

  get card() { return this.page.locator('#panel') }
  async openCard(name) {
    const tab = this.page.getByRole('navigation', {name: 'Settings'}).getByRole('button', {name, exact: true})
    if (await tab.getAttribute('aria-expanded') !== 'true') await tab.click()
    await expect(this.page.locator(`#panel[aria-label="${name}"]`)).toBeVisible()
    return this.card
  }
  // Open a part of the card that is folded away.
  async unfold(title) {
    const part = this.card.getByRole('button', {name: title, exact: true})
    if (await part.getAttribute('aria-expanded') !== 'true') await part.click()
    await expect(part).toHaveAttribute('aria-expanded', 'true')
    return this.card.getByRole('region', {name: title, exact: true})
  }
  async openTest(name) {
    // From one test page to another leads over the list of all five.
    if (await this.look(() => lab.state.panel === 'tests' && !!lab.state.page)) await this.button('Back').click()
    await this.openCard('Tests'); await this.card.getByRole('button', {name}).click(); await expect(this.card).toHaveAttribute('aria-label', name)
  }
  button(name, exact = true) { return this.card.getByRole('button', {name, exact}) }
  async press(name, exact = true) { await this.button(name, exact).click(); await this.still() }
  // Choose something from the LocLab menu, found by what it is called.
  async menu(name, typed = name) {
    await this.page.getByRole('button', {name: /^LocLab/}).click()
    const field = this.page.getByPlaceholder('What do you want to do?')
    await field.fill(typed)
    await this.page.getByRole('option', {name}).first().click()
    await expect(field).toBeHidden()
  }
  // Choose from a list that opens.
  async choose(label, option) {
    await this.page.getByRole('combobox', {name: label}).click()
    await this.page.getByRole('option', {name: option}).first().click()
  }

  // ---- One setting --------------------------------------------------------------------

  row(key) { return this.card.locator(`[data-setting="${key}"]`) }
  async type(key, text) {
    const field = this.row(key).getByRole('spinbutton')
    await field.fill(String(text)); await field.press('Enter')
    await this.still()
  }
  // Drag its slider to a share of the way.
  async slide(key, share) {
    const slider = this.row(key).locator('[data-slot="slider-track"]')
    await this.row(key).scrollIntoViewIfNeeded()
    // Playwright's clicks leave a mouse on the phone. Where it rests on a setting, an explanation opens, and a finger would meet that instead.
    if (this.phone) { await this.page.mouse.move(2, 2); await expect(this.page.locator('[data-slot="popover-content"][data-open]')).toHaveCount(0) }
    const thumb = await this.row(key).locator('[data-slot="slider-thumb"]').boundingBox(), track = await slider.boundingBox()
    const y = track.y + track.height / 2
    await this.drag([thumb.x + thumb.width / 2, y], [track.x + share * track.width, y], {steps: 5, wait: 8})
  }
  // A message at the top of the screen, and what it offers.
  told(text) { return this.page.locator('[data-sonner-toast]').filter({hasText: text}).first() }
  async toggle(key, on) {
    const flip = this.row(key).getByRole('switch')
    if (await flip.getAttribute('aria-checked') !== String(on)) await flip.click()
    await expect(flip).toHaveAttribute('aria-checked', String(on))
    await this.still()
  }

  // The value that a setting has when nobody changed it, at the present stage.
  async usual(key) { return stock(Number(await this.value('stage')))[key] ?? setting[key].value }
  // What a person sees in the field of a setting: shares as a percentage, growth in mm a day.
  shown(key, value) { return reading(setting[key]).show(value) }
  // Use everything that one setting has: type, slide, go back and lock.
  async use(key) {
    const {min, max, step, label} = setting[key], row = this.row(key), reads = () => this.value(key), grid = share => Number((min + Math.round((max - min) * share / step) * step).toFixed(6))
    await row.scrollIntoViewIfNeeded()
    const usual = await this.usual(key), top = limitedBy[key] ? await this.value(limitedBy[key]) : max, field = row.getByRole('spinbutton')
    const typed = [.3, .45, .6, .2, .1].map(grid).find(v => Math.abs(v - usual) > step && v <= top)
    // Not to where it was: there is nothing to reset then.
    const place = value => placeOf(setting[key], value), share = Math.abs(place(usual) - .8) < .1 ? .5 : .8, far = Math.min(valueAt(setting[key], share), top)
    await field.fill(String(this.shown(key, typed))); await field.press('Enter')
    await expect.poll(reads, `${key} typed`).toBeCloseTo(typed, 5)
    await this.slide(key, share)
    await expect.poll(async () => Math.abs(place(await reads()) - place(far)), `${key} slid to ${100 * share} %`).toBeLessThan(.04 + place(far) - place(far - step))
    await row.getByRole('button', {name: 'Reset ' + label.toLowerCase(), exact: true}).click()
    await expect.poll(reads, `${key} back to usual`).toBeCloseTo(usual, 5)
    if (!lockable.includes(key)) return
    // A new case locks some of its settings by itself.
    const lock = row.getByRole('button', {name: 'Lock ' + label.toLowerCase(), exact: true}), was = await lock.getAttribute('aria-pressed') === 'true'
    for (const on of [!was, was]) { await lock.click(); await expect(lock).toHaveAttribute('aria-pressed', String(on)) }
  }
  // Every setting with a slider in a part of the card.
  keysIn(area) { return area.locator('[data-setting]:has([data-slot="slider-track"])').evaluateAll(rows => rows.map(row => row.dataset.setting)) }

  // ---- The hand -----------------------------------------------------------------------

  // Press at one place, move to the others and let go. With `during`, look at the
  // page before letting go. A phone gets a real finger.
  async drag(from, ...rest) {
    const during = typeof rest.at(-1) === 'function' ? rest.pop() : null, options = Array.isArray(rest.at(-1)) ? {} : rest.pop(), {steps = 10, wait = 16, button = 'left'} = options
    const touch = this.phone && button === 'left', session = touch ? await (this.session ??= this.context.newCDPSession(this.page)) : null
    const send = (type, p) => session.send('Input.dispatchTouchEvent', {type, touchPoints: p ? [{x: p[0], y: p[1], id: 1}] : []})
    if (touch) await send('touchStart', from); else { await this.page.mouse.move(...from); await this.page.mouse.down({button}) }
    let at = from
    for (const to of rest) {
      for (let i = 1; i <= steps; i++) {
        const p = [at[0] + (to[0] - at[0]) * i / steps, at[1] + (to[1] - at[1]) * i / steps]
        if (touch) await send('touchMove', p); else await this.page.mouse.move(...p)
        if (wait) await this.page.waitForTimeout(wait)
      }
      at = to
    }
    const seen = during && await during()
    if (touch) await send('touchEnd'); else await this.page.mouse.up({button})
    return seen
  }
  async pinch(centre, from, to) {
    const session = await (this.session ??= this.context.newCDPSession(this.page)), [x, y] = centre
    // Near the edge of the glass the fingers lie one above the other, because one beside it would not count.
    const most = Math.max(from, to) + 2, [a, b] = x > most && x < this.page.viewportSize().width - most ? [1, 0] : [0, 1]
    const send = (type, half) => session.send('Input.dispatchTouchEvent', {type, touchPoints: half ? [{x: x - a * half, y: y - b * half, id: 1}, {x: x + a * half, y: y + b * half, id: 2}] : []})
    await send('touchStart', from)
    for (let i = 1; i <= 12; i++) { await send('touchMove', from + (to - from) * i / 12); await this.page.waitForTimeout(16) }
    await send('touchEnd')
  }
  async tap([x, y]) { if (this.phone) await this.page.touchscreen.tap(x, y); else await this.page.mouse.click(x, y) }

  // ---- Where things are on screen ------------------------------------------------------

  // A place on a loc that is really that loc under the pointer: not hidden by a
  // card or by another loc. `share` is how far along the loc it should be.
  async on(id, share = .5) {
    await this.landed()
    const spot = await this.page.evaluate(([id, share]) => {
      const {viewer} = lab, loc = viewer.hair.find(id), n = loc.live.length / 3, canvas = viewer.renderer.domElement
      const order = Array.from({length: n}, (_, i) => i).sort((a, b) => Math.abs(a / n - share) - Math.abs(b / n - share))
      for (const i of order) {
        const p = viewer.locate(loc.live.subarray(3 * i, 3 * i + 3))
        if (!p.inside || document.elementFromPoint(p.x, p.y) !== canvas) continue
        const hit = viewer.pick(p.x, p.y, 0)
        if (hit?.kind === 'loc' && hit.id === id && Math.abs(hit.at - i) < 1.5) return [p.x, p.y]
      }
      return null
    }, [id, share])
    expect(spot, `a place on ${id} that can be seen`).not.toBeNull()
    return spot
  }
  // A place where nothing but background is.
  async beside() {
    await this.landed()
    const spot = await this.page.evaluate(() => {
      const {viewer} = lab, canvas = viewer.renderer.domElement
      for (let y = innerHeight * .3; y < innerHeight * .75; y += 14) for (let x = innerWidth - 24; x > innerWidth * .5; x -= 14) {
        if (document.elementFromPoint(x, y) === canvas && !viewer.pick(x, y, 30) && document.elementFromPoint(x - 80, y) === canvas) return [x, y]
      }
      return null
    })
    expect(spot, 'a free place beside the hair').not.toBeNull()
    return spot
  }
  camera() { return this.page.evaluate(() => { const {rig} = lab.viewer; return {yaw: rig.yaw, pitch: rig.pitch, tall: rig.tall, target: rig.target.toArray(), flying: rig.flying} }) }
  // How well the picture shows everything: the share of points that lie in the
  // part of the screen left free by cards, and how much of it they fill.
  async framed() {
    await this.landed()
    return this.page.evaluate(() => {
      const {rig} = lab.viewer, {insets, width, height} = rig, points = lab.viewer.points(), v = rig.target.clone(), {middle} = rig.subject
      const free = [insets.left, insets.top, width - insets.right, height - insets.bottom]
      let n = 0, fills = 0
      // Its middle stays where it is and it stays as large while it turns. So it is as large as it can be when its farthest point just fits in from one of all sides.
      const at = rig.project(middle.clone()), heart = [at.x, at.y]
      for (let side = 0; side < 36; side++) {
        const c = Math.cos(side * Math.PI / 18), s = Math.sin(side * Math.PI / 18)
        for (let i = 0; i < points.length; i += 3) {
          v.fromArray(points, i).sub(middle); v.set(c * v.x - s * v.y, s * v.x + c * v.y, v.z).add(middle)
          const {x, y} = rig.project(v)
          if (!side && x > free[0] - 1 && x < free[2] + 1 && y > free[1] - 1 && y < free[3] + 1) n++
          fills = Math.max(fills, 2 * Math.abs(x - heart[0]) / (free[2] - free[0]), 2 * Math.abs(y - heart[1]) / (free[3] - free[1]))
        }
      }
      return {inside: n / (points.length / 3), fills}
    })
  }
  // The share of all points of the hair and the head that no card or button hides.
  free() {
    return this.look(() => {
      const {viewer} = lab, points = viewer.points(), canvas = viewer.renderer.domElement, p = viewer.rig.target.clone()
      let n = 0
      for (let i = 0; i < points.length; i += 3) { const {x, y} = viewer.rig.project(p.fromArray(points, i)); if (document.elementFromPoint(x, y) === canvas) n++ }
      return n / (points.length / 3)
    })
  }
  // Everything that can be pressed, typed in or dragged and is on screen now.
  controls() {
    return this.look(() => {
      const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && r.top < innerHeight && r.bottom > 0 }
      return [...document.querySelectorAll('button, input, select, summary, [role=slider], a')].filter(seen).map(e => (e.getAttribute('aria-label') || e.textContent || '').trim())
    })
  }
  // The view as it opens: the subject whole and large, nothing over it, few controls.
  async opening(most = 18) {
    const {inside, fills} = await this.framed(), list = await this.controls()
    expect(inside, 'all of it is on screen').toBe(1)
    expect(fills, 'as large as the free part of the screen').toBeGreaterThan(.85)
    expect(await this.free(), 'nothing lies over it').toBe(1)
    expect(list.length, list.join(' · ')).toBeLessThanOrEqual(most)
  }
  // A field that is open: does it wait for the keyboard, or for a tap first?
  async awaits(field, ready) { await expect(field).toBeVisible(); if (ready) await expect(field).toBeFocused(); else await expect(field).not.toBeFocused() }
  async landed() { await this.page.waitForFunction(() => !lab.viewer.rig.busy, null, {timeout: 15000, polling: 40}) }

  // ---- Files ------------------------------------------------------------------------------

  // The file that an action hands over, by name and content.
  async file(action) {
    const [download] = await Promise.all([this.page.waitForEvent('download', {timeout: 60_000}), action()]), body = await readFile(await download.path()), name = download.suggestedFilename()
    return {name, body, json: name.endsWith('.json') ? JSON.parse(body) : null}
  }
}

// A page of its own, for what must not touch the page that the other tests share.
export async function alone(browser, project, address, prepare = async () => {}, {until = 'load', ...options} = {}) {
  const {viewport, deviceScaleFactor, isMobile, hasTouch, userAgent, baseURL} = project.use
  const context = await browser.newContext({viewport, deviceScaleFactor, isMobile, hasTouch, userAgent, baseURL, acceptDownloads: true, ...options}), app = new Studio(context, project.name === 'phone')
  await prepare(context)
  app.page = await context.newPage()
  app.page.on('pageerror', e => app.trouble.push(e.message))
  const [path, hash = ''] = address.split('#')
  await app.page.goto(path + (path.includes('?') ? '&' : '?') + 'test' + (hash && '#' + hash), {waitUntil: until})
  return app
}

export const test = base.extend({
  // The view that the tests of a file work in.
  workspace: ['pair', {option: true, scope: 'worker'}],
  studio: [async ({browser, workspace}, use, {project}) => {
    const {viewport, deviceScaleFactor, isMobile, hasTouch, userAgent, baseURL} = project.use
    const context = await browser.newContext({viewport, deviceScaleFactor, isMobile, hasTouch, userAgent, baseURL, acceptDownloads: true, reducedMotion: 'no-preference'})
    const studio = new Studio(context, project.name === 'phone')
    await use(studio)
    await context.close()
  }, {scope: 'worker'}],
  app: async ({studio, workspace}, use) => {
    await studio.fresh(workspace)
    await use(studio)
    expect(studio.trouble, 'errors in the page').toEqual([])
  },
})
