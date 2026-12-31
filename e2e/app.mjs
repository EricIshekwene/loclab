// What all browser tests share: a page with LocLab that stays open, ways to
// use it like a person does, and the rule that nothing fails in the background.
//
// Everything is done with the mouse, a finger or the keyboard. `lab` in the page
// is only used to look: which values the simulator has, and where a loc is on
// screen.
import {readFile} from 'node:fs/promises'
import {test as base, expect} from '@playwright/test'
export {expect}

const quiet = () => {
  const {lab} = window
  return !!lab?.case && !lab.state.task && !lab.case.settling && !Object.keys(lab.state.together ? {} : lab.state.draft).length && lab.viewer.hair.complete
}

export class Studio {
  trouble = []
  constructor(context, phone) { this.context = context; this.phone = phone }

  // ---- The page ------------------------------------------------------------------

  async open(address) {
    if (!this.page) {
      const page = this.page = await this.context.newPage()
      page.on('pageerror', e => this.trouble.push(e.message))
      page.on('console', m => { if (m.type() === 'error') this.trouble.push(m.text()) })
    }
    const [path, hash = ''] = address.split('#')
    // Only an address with another path or search opens the page anew.
    await this.page.goto('about:blank')
    await this.page.goto(path + (path.includes('?') ? '&' : '?') + 'test' + (hash && '#' + hash))
    await this.still()
    await this.fine(.4)
  }
  // These tests ask whether things work, not how they look. Software graphics
  // draw a coarser picture several times faster.
  async fine(share) { await this.page.evaluate(share => { const {viewer} = lab; viewer.fineness = share; viewer.resize() }, share) }
  // The usual case in the usual view, with nothing open.
  async fresh(workspace) {
    this.trouble.length = 0
    if (!this.page) await this.open(workspace === 'pair' ? '/two-locs' : '/')
    await this.page.mouse.move(2, 2)
    await this.page.evaluate(async workspace => {
      const {lab} = window
      lab.stopGrowing(); lab.store.set({menu: false, dialog: ''}); lab.collect(false); lab.show(null)
      await lab.open(workspace)
      lab.setTool('look'); lab.setLayer('hair'); lab.leave()
      lab.setView({felt: true, shadows: true, grid: false, flat: false, finest: false, probes: false, trace: false})
      await lab.ask('lockAll', false); await lab.ask('releasePulls')
      await lab.ask('loadPreset', 3, true)
      lab.setSpan(365)
      lab.face('threeQuarter', true)
      document.querySelectorAll('[data-sonner-toast] button[data-close-button]').forEach(b => b.click())
      document.activeElement?.blur()
    }, workspace)
    await this.still()
  }
  // Nothing is being worked out, and everything in view has its hairs.
  async still(timeout = 60_000) { await this.page.waitForFunction(quiet, null, {timeout, polling: 60}) }
  // The picture is finished and smooth as well.
  async finished() { await this.still(); await this.page.evaluate(() => Promise.race([lab.viewer.whenSettled(), new Promise(r => setTimeout(r, 30000))])) }

  // ---- Reading -------------------------------------------------------------------

  // What the simulator has. `read` runs in the page.
  look(read, argument) { return this.page.evaluate(read, argument) }
  value(key) { return this.page.evaluate(key => lab.case.settings[key], key) }
  values() { return this.page.evaluate(() => ({...lab.case.settings})) }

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
  async openTest(name) { await this.openCard('Tests'); await this.card.getByRole('button', {name}).click(); await expect(this.card).toHaveAttribute('aria-label', name) }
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
    const field = this.row(key).getByRole('textbox')
    await field.fill(String(text)); await field.press('Enter')
    await this.still()
  }
  // Drag its slider to a share of the way.
  async slide(key, share) {
    const slider = this.row(key).locator('[data-slot="slider-track"]')
    await slider.scrollIntoViewIfNeeded()
    const thumb = await this.row(key).locator('[data-slot="slider-thumb"]').boundingBox(), track = await slider.boundingBox()
    const y = track.y + track.height / 2
    await this.drag([thumb.x + thumb.width / 2, y], [track.x + share * track.width, y])
    await this.still()
  }
  async toggle(key, on) {
    const flip = this.row(key).getByRole('switch')
    if (await flip.getAttribute('aria-checked') !== String(on)) await flip.click()
    await expect(flip).toHaveAttribute('aria-checked', String(on))
    await this.still()
  }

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
    const send = (type, half) => session.send('Input.dispatchTouchEvent', {type, touchPoints: half ? [{x: x - half, y, id: 1}, {x: x + half, y, id: 2}] : []})
    await send('touchStart', from)
    for (let i = 1; i <= 12; i++) { await send('touchMove', from + (to - from) * i / 12); await this.page.waitForTimeout(16) }
    await send('touchEnd')
  }
  async tap([x, y]) { if (this.phone) await this.page.touchscreen.tap(x, y); else await this.page.mouse.click(x, y) }

  // ---- Where things are on screen ------------------------------------------------------

  // A place on a loc that is really that loc under the pointer: not hidden by a
  // card or by another loc. `share` is how far along the loc it should be.
  async on(id, share = .5) {
    const spot = await this.page.evaluate(([id, share]) => {
      const {viewer} = lab, loc = viewer.hair.find(id), n = loc.live.length / 3, canvas = viewer.renderer.domElement
      const order = Array.from({length: n}, (_, i) => i).sort((a, b) => Math.abs(a / n - share) - Math.abs(b / n - share))
      for (const i of order) {
        const p = viewer.locate(loc.live.subarray(3 * i, 3 * i + 3))
        if (!p.inside || document.elementFromPoint(p.x, p.y) !== canvas) continue
        const hit = viewer.pick(p.x, p.y)
        if (hit?.kind === 'loc' && hit.id === id) return [p.x, p.y]
      }
      return null
    }, [id, share])
    expect(spot, `a place on ${id} that can be seen`).not.toBeNull()
    return spot
  }
  // A place where nothing but background is.
  async beside() {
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
  async landed() { await this.page.waitForFunction(() => !lab.viewer.rig.busy, null, {timeout: 15000, polling: 40}) }

  // ---- Files ------------------------------------------------------------------------------

  // The file that an action hands over, by name and content.
  async file(action) {
    const [download] = await Promise.all([this.page.waitForEvent('download', {timeout: 60_000}), action()]), body = await readFile(await download.path()), name = download.suggestedFilename()
    return {name, body, json: name.endsWith('.json') ? JSON.parse(body) : null}
  }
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
