import assert from 'node:assert/strict'
import test from 'node:test'
import {checkEvents, eventKinds} from '../../lab/hair/events.js'
import {hairBase} from '../../lab/hair/settings.js'
import {loadEngine} from '../../lab/engine.js'
import {Simulation} from '../../lab/simulation.js'
import {stock} from '../../lab/settings.js'
import {differences, inOrder, isCaredFor, leftAlone, withoutCare} from './cared.ts'

const usual = {...stock(3), ...hairBase, 'hair.on': true, seed: 2026, ageDays: 364}, head = (change = {}, events = []) => ({settings: {...usual, ...change}, events: checkEvents(events)})

test('a head that is left alone keeps everything that is not care for its locs', () => {
  const list = checkEvents([{day: 5, kind: 'wash'}, {day: 20, kind: 'retwist'}, {day: 30, kind: 'habits', washEvery: 7, retwistEvery: 4}, {day: 40, kind: 'brush'}, {day: 50, kind: 'cut', fromTipMm: 20}]), alone = withoutCare(list)
  assert.deepEqual(alone.map(e => e.kind), ['wash', 'habits', 'cut']); assert.deepEqual([alone[1].washEvery, alone[1].retwistEvery, alone[1].separateBy], [7, 0, 0])
  // Nothing of the group "Care" gets through, whatever the growth engine adds to it.
  for (const {kind, group} of eventKinds) assert.equal(withoutCare([{day: 1, kind}]).length, group === 'Care' ? 0 : 1, kind)
  assert.equal(isCaredFor(head()), true); assert.equal(isCaredFor(head(leftAlone)), false); assert.equal(isCaredFor(head(leftAlone, [{day: 20, kind: 'retwist'}])), true)
  assert.equal(isCaredFor(head(leftAlone, [{day: 20, kind: 'habits', retwistEvery: 4}])), true); assert.equal(isCaredFor({settings: {...usual, ...leftAlone}, events: alone}), false)
})

test('what two cases differ in reads like it does on the cards', () => {
  assert.deepEqual(differences(head(), head({ageDays: 30, patch: true, 'square.u': .3})), [])
  assert.deepEqual(differences(head(), head(leftAlone)), [['Retwisted every', '5 weeks', 'never'], ['Roots separated', 'With a retwist', 'Never']])
  assert.deepEqual(differences(head({seed: 7}), head({'hair.retwistEvery': 8}, [{day: 3, kind: 'wash'}])), [['Retwisted every', '5 weeks', '8 weeks'], ['Number of the head', '7', '2026'], ['On certain days', 'none', '1']])
  // The number that an entry got says nothing.
  const [a, b] = [head({}, [{day: 3, kind: 'wash'}]), head({}, [{day: 3, kind: 'wash'}])]; b.events[0].id = 9; assert.deepEqual(differences(a, b), [])
})

test('every setting of a head has a name in words', async () => {
  const {settings} = new Simulation(await loadEngine(), 'pair', {}).open({'hair.on': true}), count = Object.keys(settings).length; assert.ok(count > 150, `${count} settings`)
  for (const [key, value] of Object.entries(settings)) {
    const other = typeof value === 'boolean' ? !value : value ? 0 : 1, rows = differences({settings, events: []}, {settings: {...settings, [key]: other}, events: []})
    assert.ok(rows.length < 2, key)
    for (const row of rows) { assert.match(row[0], /^[A-Z][^.]*$/, key); assert.doesNotMatch(row.join(), /undefined|NaN|null|object/, key) }
  }
  assert.deepEqual(differences(head({pattern: 0}), head({pattern: 3})), [['Parting pattern', 'Aligned', 'Even']])
})

test('the one that is cared for comes first, whichever is on screen', () => {
  const often = head({'hair.retwistEvery': 3}), cared = head(), alone = head(leftAlone), other = head({seed: 5})
  for (const [a, b] of [[cared, alone], [often, cared], [often, alone]]) { assert.equal(inOrder(a, b), true); assert.equal(inOrder(b, a), false) }
  assert.notEqual(inOrder(cared, other), inOrder(other, cared))
})
