// How a value reads, and the line of a care in its list.
import assert from 'node:assert/strict'
import test from 'node:test'
import {eventKinds} from '../../lab/hair/events.js'
import {again, briefly, habitOf, inHand} from './reading.ts'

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
test('a care that the habits bring anyway says so', () => {
  const usual = {'hair.washEvery': 14, 'hair.retwistEvery': 5, 'hair.retwistBy': 0}, later = [{kind: 'habits', day: 90, washEvery: 1, retwistEvery: 0, retwistBy: 0}, {kind: 'wash', day: 95}]
  assert.equal(habitOf('wash', usual, [], 20), 'A wash every 14 days is planned already. This one is extra.')
  assert.equal(habitOf('retwist', usual, later, 89), 'A retwist every 5 weeks is planned already. This one is extra.')
  // From day 90 on other habits hold: a wash every day, and no retwist any more.
  assert.equal(habitOf('wash', usual, later, 90), 'A wash every day is planned already. This one is extra.'); assert.equal(habitOf('retwist', usual, later, 200), '')
  assert.equal(habitOf('interlock', usual, [], 20), ''); assert.equal(habitOf('retwist', {...usual, 'hair.retwistBy': 2}, [], 20), '')
  assert.equal(habitOf('interlock', {...usual, 'hair.retwistBy': 2, 'hair.retwistEvery': 1}, [], 20), 'Interlocking every week is planned already. This one is extra.')
  assert.equal(habitOf('cut', usual, [], 20), '')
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
test('a loc in the hand: its weight, or what it is pressed against', () => {
  // 15.8 mN: a loc of the opening case. Lifted it weighs up to 1.6 times as much, shaken 4 times, pressed against others 190 times.
  for (const [times, words] of [[1, 'its weight in your hand'], [4, 'its weight in your hand'], [190, 'pressed on head or locs']]) assert.equal(inHand({handN: times * .0158, weightN: .0158}), words)
})
