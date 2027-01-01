// Everything about access that a program can find in the page: names, roles, contrast, focus.
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {expect} from './app.mjs'

const source = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
export async function faults(app, where) {
  await app.page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity))
  if (!await app.look(() => !!window.axe)) await app.page.evaluate(source)
  const found = await app.look(async () => {
    const {violations} = await axe.run(document, {resultTypes: ['violations'], iframes: false})
    return violations.map(v => ({impact: v.impact, what: `${v.id} (${v.help}): ${v.nodes.slice(0, 5).map(n => n.target.join(' ')).join(' | ')}`}))
  })
  expect.soft(found.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.what), where).toEqual([])
  return found
}
