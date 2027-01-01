// Numbers as people type them in different countries.
import assert from 'node:assert/strict'
import test from 'node:test'
import {fitNumber, readNumber} from './typed.ts'

test('a comma is a decimal comma unless a large number can be meant', () => {
  for (const [text, max, expected] of [
    ['1.5', 300, 1.5], ['1,5', 300, 1.5], ['9,81', 20, 9.81], ['0,125', 1, .125], [',5', 1, .5], ['.5', 1, .5], ['5.', 9, 5],
    ['1,125', 10, 1.125], ['1,500', 3000, 1500], ['43,829', 43829, 43829], ['43,830', 43829, 43.83], ['1,234,567', 10, 1234567], ['1,234.5', 10, 1234.5], ['1.234,5', 5000, 1234.5],
    ['1 500', 3000, 1500], ['1\u202f500,5', 3000, 1500.5], ['1’500', 3000, 1500], ['-5', 9, -5], ['−5', 9, -5], ['– 5', 9, -5], ['+5', 9, 5], ['1e3', 9, 1000], ['1e-2', 9, .01], [' 12 ', 99, 12],
  ]) assert.equal(readNumber(text, {max}), expected, text)
})
test('a unit behind the number is left out, other words are no number', () => {
  assert.equal(readNumber('12 mm', {unit: 'mm'}), 12); assert.equal(readNumber('12MM', {unit: 'mm'}), 12); assert.equal(readNumber('48%', {unit: '%'}), 48); assert.equal(readNumber('0,3 mm/day', {unit: 'mm/day'}), .3)
  for (const text of ['', ' ', 'abc', '12 cm', '1,2,3', '1.2.3', '1,5,5', '--5', '5-', '1e', 'NaN', 'Infinity', '0x10', '1 mm 2', '٣']) assert.equal(readNumber(text, {unit: 'mm', max: 99}), null, text)
})
test('a number that does not fit becomes the nearest one and says why', () => {
  const length = {min: 30, max: 250, grid: 1, unit: 'mm'}, share = {min: 0, max: 100, grid: 1, unit: '%'}, odd = {min: 1, max: 1.1, grid: .005, digits: 3}
  assert.deepEqual(fitNumber(300, length), {value: 250, why: 'The most here is 250 mm.'})
  assert.deepEqual(fitNumber(1e99, length), {value: 250, why: 'The most here is 250 mm.'})
  assert.deepEqual(fitNumber(-5, length), {value: 30, why: 'The least here is 30 mm.'})
  assert.deepEqual(fitNumber(120, length), {value: 120, why: ''})
  assert.deepEqual(fitNumber(120.4, length), {value: 120, why: 'It goes in steps of 1 mm.'})
  assert.deepEqual(fitNumber(101, share), {value: 100, why: 'The most here is 100%.'})
  assert.deepEqual(fitNumber(1.035, odd), {value: 1.035, why: ''})
  assert.deepEqual(fitNumber(7.25, {min: 0}), {value: 7.25, why: ''})
})
