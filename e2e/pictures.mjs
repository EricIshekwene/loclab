// The pictures of the README, taken from the built app and put into media/.
//
//   npm run build && node e2e/pictures.mjs            all of them
//   node e2e/pictures.mjs full-head view-scalp        only these
//
// Without a graphics card a whole head of real hairs takes a minute or two.
import {chromium} from '@playwright/test'
import {once} from 'node:events'
import {mkdirSync, writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root = new URL('..', import.meta.url), media = new URL('media/', root), port = +(process.env.PORT ?? 5390), hairs = {'hair.on': true}, without = {'hair.retwistEvery': 0, 'hair.separateBy': 0}
mkdirSync(media, {recursive: true})
const server = spawn(process.execPath, [fileURLToPath(new URL('e2e/serve.mjs', root)), String(port), 'dist'], {cwd: fileURLToPath(root), stdio: ['ignore', 'pipe', 'inherit']})
await once(server.stdout, 'data')
const browser = await chromium.launch()

// `alone`: without the panels, as after the key M.
async function open(route, {size = [1000, 1000], scale = 2, settings = null, set = '', alone = true} = {}) {
  const page = await browser.newPage({viewport: {width: size[0], height: size[1]}, deviceScaleFactor: scale})
  page.on('pageerror', e => { throw e })
  await page.goto(`http://localhost:${port}${route}?test`); await page.waitForFunction(() => window.lab?.case && !lab.state.task, null, {timeout: 120_000})
  if (alone) await page.evaluate(() => lab.store.set({alone: true}))
  if (settings) await page.evaluate(change => lab.apply(change), settings)
  // Pictures for people are drawn with every pixel of their screen, also without a graphics card.
  await page.evaluate(() => { const {viewer} = lab, {slow} = viewer; viewer.slow = false; viewer.resize(); viewer.slow = slow; viewer.invalidate() })
  if (set) await page.evaluate(`(async () => { ${set} })()`)
  return page
}
// The new hair is on screen once the loader is gone, and the picture is smooth a little later.
const ready = async page => {
  await page.waitForTimeout(200)
  await page.waitForFunction(() => !lab.state.task && !lab.state.making && !lab.viewer.veiled && !lab.client.waiting.size && lab.viewer.hair.complete, null, {timeout: 300_000})
  await page.evaluate(() => lab.viewer.whenSettled()); await page.waitForTimeout(100)
}
async function shot(page, name) { await ready(page); await page.mouse.move(2, 2); await page.screenshot({path: fileURLToPath(new URL(name + '.jpg', media)), type: 'jpeg', quality: 88}); await page.close() }

const pictures = {
  // What opens, with the hair of a year.
  'full-head': async name => shot(await open('/', {size: [1440, 900], settings: {...hairs, ageDays: 365}, alone: false}), name),
  'view-head': async name => shot(await open('/', {settings: {...hairs, ageDays: 120}}), name),
  'view-locs': async name => shot(await open('/two-locs', {settings: {...hairs, ageDays: 120}}), name),
  'view-scalp': async name => shot(await open('/scalp'), name),
  // The layers of the scalp under the root of one loc.
  'under-the-skin': async name => { const page = await open('/', {size: [1440, 900], alone: false, set: 'await new Promise(r => setTimeout(r, 1500)); lab.lookUnder("L04.08")'}); await page.waitForFunction(() => lab.viewer.layerNames.length > 6); await shot(page, name) },
  'year-with-care': async name => shot(await open('/', {settings: {...hairs, ageDays: 365}}), name),
  'year-without-care': async name => shot(await open('/', {settings: {...hairs, ...without, ageDays: 365}}), name),
  // The same pair at nine dates. The view follows the hair, so the piece of scalp tells the scale.
  'loc-over-time': async name => {
    const days = [0, 25, 52, 90, 180, 270, 365, 548, 730], page = await open('/two-locs', {size: [640, 560], scale: 1.1, settings: {...hairs, ageDays: days.at(-1)}}), frames = []
    for (const day of days) {
      await page.evaluate(day => lab.apply({ageDays: day}), day); await ready(page)
      frames.push((await page.screenshot({type: 'png'})).toString('base64'))
    }
    await page.close()
    const sheet = await browser.newPage({viewport: {width: 1920, height: 1860}, deviceScaleFactor: 1}), word = day => day < 365 ? `Day ${day}` : day === 365 ? 'One year' : day === 730 ? 'Two years' : '18 months'
    await sheet.setContent(`<style>body {margin: 0; background: #faf9f5; font: 600 26px system-ui, sans-serif; color: #1d1b16} main {display: grid; grid-template-columns: repeat(3, 640px)} figure {margin: 0; text-align: center} img {display: block; width: 640px} figcaption {padding: 4px 0 26px}</style>
      <main>${frames.map((f, i) => `<figure><img src="data:image/png;base64,${f}"><figcaption>${word(days[i])}</figcaption></figure>`).join('')}</main>`)
    await sheet.waitForFunction(() => [...document.images].every(i => i.complete)); writeFileSync(new URL(name + '.jpg', media), await sheet.screenshot({type: 'jpeg', quality: 88, fullPage: true})); await sheet.close()
  },
}
const wanted = process.argv.slice(2), unknown = wanted.filter(name => !pictures[name])
try {
  if (unknown.length) throw new Error(`No such picture: ${unknown.join(', ')}. There are ${Object.keys(pictures).join(', ')}.`)
  for (const name of wanted.length ? wanted : Object.keys(pictures)) { const start = Date.now(); await pictures[name](name); console.log(`media/${name}.jpg`, `${((Date.now() - start) / 1000).toFixed(0)} s`) }
} finally { server.kill(); await Promise.race([browser.close(), new Promise(r => setTimeout(r, 3000))]) }
process.exit(0)
