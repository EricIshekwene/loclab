// How fast LocLab is on this machine: opening it, opening it again, and turning
// the view. It can also measure the version from before the new interface, in
// the same way: that one is a page with `LocLab.ready()`.
//
//   node e2e/measure.mjs new=http://localhost:5301/ old=http://localhost:5302/LocLab.html
//
//   out=folder      where the pictures and numbers go (default: measured)
//   runs=3          how often each page is opened from scratch
//   channel=chrome  use the installed Chrome
//   window=1        show the browser window
//   size=1440x900   size of the page
//   scale=1         screen pixels per page pixel
//   cores=8         pretend that the machine has this many processor cores
import {chromium} from '@playwright/test'
import {mkdirSync, writeFileSync} from 'node:fs'
import path from 'node:path'

const options = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)] }))
const out = path.resolve(options.out ?? 'measured'), runs = Number(options.runs ?? 3), [width, height] = (options.size ?? '1440x900').split('x').map(Number)
mkdirSync(out, {recursive: true})

// Notes when a picture was put on the page. What is drawn beside the page first
// does not count.
function watch() {
  const frames = window.__frames = [], {prototype} = WebGL2RenderingContext, {bindFramebuffer} = prototype
  let calls = 0, beside = null
  prototype.bindFramebuffer = function (target, buffer) { if (target !== this.READ_FRAMEBUFFER) beside = buffer; return bindFramebuffer.call(this, target, buffer) }
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const own = prototype[name]
    prototype[name] = function (...a) { if (!beside) calls++; return own.apply(this, a) }
  }
  const tick = now => { if (calls) frames.push([now, calls]); calls = 0; if (window.__timing) requestAnimationFrame(tick) }
  // Waits until everything that was asked for is really drawn: only then can a pixel be read.
  const {getContext} = HTMLCanvasElement.prototype, drawings = []
  HTMLCanvasElement.prototype.getContext = function (kind, ...a) { const c = getContext.call(this, kind, ...a); if (kind === 'webgl2' && c && !drawings.includes(c)) drawings.push(c); return c }
  window.__drawn = () => {
    const gl = drawings.reduce((a, b) => b.canvas.width > a.canvas.width ? b : a), was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was)
    return performance.now()
  }
  window.__time = on => { window.__timing = on; if (on) { calls = 0; frames.length = 0; requestAnimationFrame(tick) } return performance.now() }
  // The times at which a new page is ready, in ms from the start of loading.
  const times = window.__times = {}
  const look = () => {
    const {lab} = window
    if (lab?.viewer) {
      // The shapes of all locs have arrived. They still lie behind the loader, out of focus.
      if (!times.shapes && lab.state.shapes === 1) times.shapes = performance.now()
      // What a person calls a first look: the loader is gone, and every loc stands there in focus.
      if (!times.clear && times.shapes && !lab.viewer.veiled && !lab.state.making && !document.querySelector('[data-slot=loader]')) times.clear = window.__drawn()
      if (!times.hairs && lab.viewer.hair.complete && lab.viewer.hair.locs.length) times.hairs = performance.now()
      if (times.hairs && !times.settled && lab.viewer.settled) times.settled = performance.now()
    }
    if (!times.settled || !times.clear) setTimeout(look, 16)
  }
  look()
}
const middle = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const round = x => Math.round(x * 10) / 10

const launch = (...args) => chromium.launch({headless: !options.window, ...(options.channel ? {channel: options.channel} : {}),
  args: [...args, '--disable-backgrounding-occluded-windows', ...(process.platform === 'linux' ? [] : ['--ignore-gpu-blocklist', '--enable-gpu'])]})
const browser = await launch()
const report = {machine: {platform: process.platform, arch: process.arch, browser: browser.version(), size: [width, height], scale: Number(options.scale ?? 1)}, pages: {}}

async function ready(page, old) {
  if (old) {
    await page.waitForFunction(() => window.LocLab, null, {timeout: 300000, polling: 50})
    return page.evaluate(async () => { await LocLab.ready(); const t = performance.now(); return {shapes: t, clear: t, hairs: t, settled: t} })
  }
  await page.waitForFunction(() => window.__times?.settled && window.__times.clear, null, {timeout: 300000, polling: 100})
  return page.evaluate(() => ({...window.__times}))
}

// Turn the view with the mouse for a few seconds and time every picture. On a
// slow machine pictures queue up, so the time runs until the last one is drawn.
async function turning(page, ms = 4000) {
  const x = width * .5, y = height * .5
  await page.mouse.move(x, y); await page.evaluate(() => window.__drawn()); await page.mouse.down()
  const begin = await page.evaluate(() => window.__time(true))
  const until = Date.now() + ms
  for (let i = 1; Date.now() < until; i++) await page.mouse.move(x + 160 * Math.sin(i * .05), y + 40 * Math.sin(i * .031))
  const {frames, end} = await page.evaluate(() => { window.__time(false); return {frames: window.__frames.map(f => f[0]), end: window.__drawn()} })
  await page.mouse.up()
  const steps = frames.slice(1).map((t, i) => t - frames[i]).filter(t => t > 0)
  return {pictures: frames.length, perSecond: Number((frames.length / ((end - begin) / 1000)).toPrecision(3)), msPerPicture: round((frames.at(-1) - frames[0]) / Math.max(1, frames.length - 1)), middleMs: round(middle(steps)), slowestMs: round(Math.max(...steps))}
}

// Finished hair is put into storage when nothing else is going on. Opening the
// page again is only a fair test when that is over.
async function storedAway(page) {
  await page.waitForTimeout(2500)
  return page.evaluate(async () => {
    const count = () => new Promise(resolve => {
      const open = indexedDB.open('loclab-hair')
      open.onerror = () => resolve(0)
      open.onsuccess = () => {
        const db = open.result
        if (!db.objectStoreNames.contains('uses')) { db.close(); resolve(0); return }
        const ask = db.transaction('uses').objectStore('uses').count()
        ask.onsuccess = ask.onerror = () => { db.close(); resolve(ask.result ?? 0) }
      }
    })
    let last = -1, same = 0, now = 0
    for (let i = 0; i < 240 && same < 4; i++) { now = await count(); same = now === last ? same + 1 : 0; last = now; await new Promise(r => setTimeout(r, 500)) }
    return now
  })
}

const whole = times => Object.fromEntries(Object.entries(times).map(([k, v]) => [k, Math.round(v)]))
async function open(browser, url, trouble) {
  const context = await browser.newContext({viewport: {width, height}, deviceScaleFactor: Number(options.scale ?? 1)}), page = await context.newPage()
  page.on('console', m => { if (m.type() === 'error') trouble.push(m.text().slice(0, 300)) })
  page.on('pageerror', e => trouble.push(String(e).slice(0, 300)))
  await page.addInitScript(watch)
  if (options.cores) await page.addInitScript(cores => Object.defineProperty(navigator, 'hardwareConcurrency', {get: () => cores}), Number(options.cores))
  await page.goto(url, {waitUntil: 'commit'})
  return page
}
// The page shows its insides to a test. What stands behind # stays at the end.
function asTest(address) { const url = new URL(address); url.searchParams.set('test', ''); return url.href }
const pages = Object.entries(options).filter(([, address]) => /^https?:/.test(address)).map(([name, address]) => {
  const old = name.startsWith('old')
  return {name, old, url: old ? address : asTest(address), result: report.pages[name] = {address, first: [], again: [], trouble: []}}
})
for (const {name, old, url, result} of pages) {
  for (let run = 0; run < runs; run++) {
    const page = await open(browser, url, result.trouble)
    result.first.push(whole(await ready(page, old)))
    if (run === runs - 1) {
      report.machine.graphics ??= await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'), i = gl.getExtension('WEBGL_debug_renderer_info'); return i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : 'unknown' })
      await page.screenshot({path: path.join(out, name + '.png'), timeout: 240000})
      if (!old) { result.drawn = await page.evaluate(() => lab.viewer.stats()); result.stored = await storedAway(page) }
      await page.reload({waitUntil: 'commit'})
      result.again.push(whole(await ready(page, old)))
      if (!old) result.restored = await page.evaluate(() => lab.client.restored)
    }
    await page.context().close()
  }
}
await browser.close()

// Turning is measured without waiting for the screen, whose refresh rate would
// hide how fast each picture is.
const free = await launch('--disable-gpu-vsync', '--disable-frame-rate-limit')
for (const {name, old, url, result} of pages) {
  const page = await open(free, url, result.trouble)
  await ready(page, old)
  if (!old) {
    await page.evaluate(() => { lab.viewer.steady = true })
    result.turningAllHairs = await turning(page)
    await page.evaluate(() => { lab.viewer.steady = false })
    await page.waitForTimeout(500)
  }
  result.turning = await turning(page)
  if (!old) result.whileTurning = await page.evaluate(() => { const {quality, scale} = lab.viewer.stats(); return {shareOfHairs: quality, scaleOfPicture: scale} })
  await page.context().close()
  const of = key => round(middle(result.first.map(r => r[key])) / 1000)
  console.log(name, 'behind the loader', of('shapes') + ' s, clear on screen', of('clear') + ' s, all hair', of('hairs') + ' s, finished', of('settled') + ' s, again', round(Math.max(result.again[0].clear, result.again[0].settled) / 1000) + ' s, turning', result.turning.perSecond, 'pictures a second' + (result.turningAllHairs ? ', with every hair ' + result.turningAllHairs.perSecond : ''))
}
await free.close()
writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1))
console.log(JSON.stringify(report))
