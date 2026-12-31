// The colors of the interface, checked with the WCAG 2.2 contrast formula:
// 4.5:1 for text, 3:1 for icons and for the edges of controls.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
const tokens = Object.fromEntries([...css.matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value.trim()]))
const hex = name => {
  let value = tokens[name]
  while (value?.startsWith('var(')) value = tokens[value.slice(6, -1)]
  assert.match(value ?? '', /^#[0-9A-F]{6}$/i, name + ' is not a color')
  return value
}
const light = color => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
  return .2126 * r + .7152 * g + .0722 * b
}
const contrast = (a, b) => { const [p, q] = [light(hex(a)), light(hex(b))].sort((x, y) => y - x); return (p + .05) / (q + .05) }

// [front, back, least contrast, where it is used]
const pairs = [
  ['foreground', 'background', 4.5, 'text on the page'],
  ['card-foreground', 'card', 4.5, 'text on a card'],
  ['popover-foreground', 'popover', 4.5, 'text in a menu'],
  ['foreground', 'tile', 4.5, 'text on a tile'],
  ['muted-foreground', 'background', 4.5, 'quiet text on the page'],
  ['muted-foreground', 'card', 4.5, 'quiet text on a card'],
  ['muted-foreground', 'tile', 4.5, 'quiet text on a tile'],
  ['accent-foreground', 'accent', 4.5, 'text on pale orange'],
  ['primary-foreground', 'primary', 4.5, 'text on dark orange'],
  ['primary', 'card', 4.5, 'dark orange text and icons on a card'],
  ['primary', 'background', 4.5, 'dark orange text and icons on the page'],
  ['destructive', 'card', 4.5, 'warnings on a card'],
  ['primary', 'tile', 3, 'filled part of a slider on its track'],
  ['primary', 'accent', 3, 'dark orange icons on pale orange'],
  ['orange', 'card', 3, 'orange marks on a card'],
  ['input', 'card', 3, 'edge of a field and of a switch that is off'],
  ['input', 'background', 3, 'the same on the page'],
  ['input', 'tile', 3, 'the same on a tile'],
  ['ring', 'card', 3, 'focus ring on a card'],
  ['ring', 'background', 3, 'focus ring on the page'],
  ['chart-1', 'card', 3, 'first line of a chart'],
  ['chart-2', 'card', 3, 'second line of a chart'],
]
for (const [front, back, least, where] of pairs) test(`${where}: ${front} on ${back}`, t => {
  const value = contrast(front, back)
  t.diagnostic(`${hex(front)} on ${hex(back)} is ${value.toFixed(2)}:1, at least ${least}:1`)
  assert.ok(value >= least, `${value.toFixed(2)}:1 is less than ${least}:1`)
})
