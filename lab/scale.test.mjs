// Sliders: every setting reaches both of its ends, and the usual values have room.
import assert from 'node:assert/strict'
import test from 'node:test'
import {bendOf, placeOf, valueAt} from './scale.js'
import {setting, settingOf} from './settings.js'

const numbers = Object.values(setting).filter(s => !s.options && typeof s.value !== 'boolean' && s.max > s.min)

test('a slider and its value belong together, everywhere on the way', () => {
  for (const item of numbers) {
    assert.equal(placeOf(item, item.min), 0, item.key); assert.equal(placeOf(item, item.max), 1, item.key)
    assert.equal(valueAt(item, 0), item.min, item.key); assert.equal(valueAt(item, 1), item.max, item.key)
    let last = -Infinity
    for (let i = 0; i <= 200; i++) {
      const v = valueAt(item, i / 200)
      assert.ok(v > last, `${item.key} goes back at ${i / 2} %`); last = v
      assert.ok(Math.abs(placeOf(item, v) - i / 200) < 1e-9, `${item.key} at ${i / 2} %`)
    }
  }
})

test('usual values have room on the slider, and the small ones are spread evenly', () => {
  let bent = 0
  for (const item of numbers) {
    const middle = item.middle ?? item.value ?? item.min, usual = (middle - item.min) / (item.max - item.min)
    if (!bendOf(item)) { assert.ok(!(usual > 0 && usual < .12), item.key); continue }
    bent++
    assert.ok(Math.abs(placeOf(item, middle) - .3) < 1e-6, `${item.key} has its usual value at ${placeOf(item, middle)}`)
    // The first step is the widest. It takes at most about twice the room of an average one below the usual value, or 3 % of the way.
    const first = placeOf(item, item.min + item.step), average = .3 / Math.max(1, (middle - item.min) / item.step)
    assert.ok(first < Math.max(.03, 2.1 * average), `${item.key}: the first step takes ${(100 * first).toFixed(1)} % of the way, an average one ${(100 * average).toFixed(1)} %`)
  }
  assert.ok(bent >= 8, `${bent} bent sliders`)
  // Most heads of real hairs have 70 to 170 locs, and a head can have 800. The older locs keep their even slider of 24 to 134.
  const own = settingOf('count'), older = settingOf('count', false), at = n => placeOf(own, n)
  assert.ok(at(170) - at(70) > .2 && at(800) - at(400) < .35, `70 to 170 locs take ${(100 * (at(170) - at(70))).toFixed(0)} % of the way`)
  assert.deepEqual([older.min, older.max, bendOf(older)], [24, 134, 0]); assert.equal(settingOf('length', false), settingOf('length'))
})
