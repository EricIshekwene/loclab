// What a tooltip says first has fewer than ten words, and the rest of the text is never lost.
import assert from 'node:assert/strict'
import test from 'node:test'
import {settings, switches} from '../../lab/settings.js'
import {listed, most, split, wordsIn} from './short.ts'

test('the first sentence, and what comes after it', () => {
  assert.deepEqual(split('Usual width of a loc. “Thickness differences” makes some wider.'), {main: 'Usual width of a loc.', rest: '“Thickness differences” makes some wider.'})
  assert.deepEqual(split('0 = never. Weeks between two retwists. Habits vary.'), {main: 'Weeks between two retwists.', rest: '0 = never. Habits vary.'})
  assert.deepEqual(split('A hair is 0.07 mm thick. Some are thinner.'), {main: 'A hair is 0.07 mm thick.', rest: 'Some are thinner.'})
  assert.deepEqual(split('Close this card'), {main: 'Close this card', rest: ''})
  assert.deepEqual(split(), {main: '', rest: ''})
})

test('words are counted as they stand between spaces', () => {
  assert.equal(wordsIn('Day 240 · about 8 months'), 5)
  assert.equal(wordsIn('0.3 mm – no more'), 4)
  assert.equal(wordsIn(''), 0)
})

test('a list of names ends where the sentence would get too long', () => {
  assert.equal(listed(['Length', 'Thickness']), 'Length, Thickness')
  const names = ['Loose hair at the start', 'Length differences', 'Root position', 'Waves']
  assert.equal(listed(names), 'Loose hair at the start and 3 more')
  assert.ok(wordsIn(listed(names)) <= most)
  assert.equal(listed([]), '')
  assert.ok(wordsIn(listed(['One very long name that alone has more than nine words in it', 'Two'])) > most, 'a single name stays whole')
})

for (const [what, list] of [['setting', settings], ['switch', switches]]) test(`every ${what} says first in fewer than ten words what it does`, () => {
  const long = list.filter(({help = ''}) => !help || wordsIn(split(help).main) > most).map(({key, help}) => `${key}: ${help}`)
  assert.deepEqual(long, [])
})
