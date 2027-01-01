// How a value reads, and the line of a care in its list.
import assert from 'node:assert/strict'
import test from 'node:test'
import {eventKinds} from '../../lab/hair/events.js'
import {again, briefly} from './reading.ts'

const optionsOf = kind => eventKinds.find(k => k.kind === kind).options.filter(o => o.ready && o.key !== 'every' && o.key !== 'times').map(({min = 0, max = 0, step = 1, ...o}) => ({min, max, step, ...o}))
const every = eventKinds.flatMap(k => k.options).find(o => o.key === 'every')
const line = (kind, given = {}) => briefly(optionsOf(kind), given).join(' · ')

test('the line of a care says what it is done with and what was changed, in words that need nothing beside them', () => {
  assert.equal(line('retwist'), 'Palm roll'); assert.equal(line('retwist', {turns: 6, gel: 12, clips: 0}), 'Palm roll · 6 turns · Gel 12 g · No clips while drying')
  assert.equal(line('retwist', {how: 1, turns: 1}), 'Comb · 1 turn')
  assert.equal(line('wash', {minutes: 8}), 'Rubbing 8 min · Shampoo'); assert.equal(line('beads', {grams: 20, atMm: 5}), 'Weight for each loc 20 g · From the end 5 mm')
  assert.equal(line('habits', {retwistEvery: 0, nightCover: 2}), 'Washed every 14 days · Retwisted never again · Sleeps on satin bonnet')
  assert.equal(line('repair', {what: 1}), 'Put the end back · With a hook'); assert.equal(line('split', {tool: 3, force: 60}), 'Scissors')
})
test('it comes again every day, or every few days', () => { assert.equal(again({...every, min: 0, max: 3650}, 1), 'every day'); assert.equal(again({...every, min: 0, max: 3650}, 7), 'every 7 days') })
test('no number in such a line stands alone, whatever is chosen', () => {
  for (const {kind} of eventKinds) for (const at of ['min', 'max', 'step']) {
    const options = optionsOf(kind), given = Object.fromEntries(options.map(o => [o.key, o.options ? at === 'min' ? 0 : o.options.length - 1 : at === 'step' ? Math.min(o.max, o.value + o.step) : o[at]]))
    for (const part of briefly(options, given)) {
      assert.match(part, /[a-z]{2}/i, `${kind}: "${part}"`); assert.doesNotMatch(part, /^(Yes|No)$|\b1 \w*[^\Ws]s\b|undefined|NaN/, `${kind}: "${part}"`)
      // A number with its unit has a word before it, one without a unit has a noun after it.
      if (/\d/.test(part) && !options.some(o => o.options?.includes(part))) assert.match(part, /^[A-Z][a-z].*\d|^[\d,.]+ [a-z]{3}/, `${kind}: "${part}"`)
    }
  }
})
