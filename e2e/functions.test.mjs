// The list of old functions names a browser test for every one of them. This
// makes sure that each of those tests is really there.
import assert from 'node:assert/strict'
import {readdir, readFile} from 'node:fs/promises'
import test from 'node:test'
import {eventKinds} from '../lab/hair/events.js'

const here = new URL('.', import.meta.url)

test('every old function has its place and its browser test', async () => {
  const text = await readFile(new URL('FUNCTIONS.md', here), 'utf8')
  const files = (await readdir(here)).filter(f => f.endsWith('.spec.mjs')), code = (await Promise.all(files.map(f => readFile(new URL(f, here), 'utf8')))).join('\n')
  const tests = new Set([...code.matchAll(/test\('([^']+)'/g)].map(m => m[1]))
  const rows = text.split('\n').filter(l => /^\| (?!Old control|---|New)/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim()))
  assert.ok(rows.length >= 116, `only ${rows.length} rows`)
  assert.deepEqual(rows.filter(([old, now]) => !old || !now), [])
  assert.deepEqual(rows.filter(([, , name]) => !tests.has(name)).map(([old, , name]) => `${old}: ${name}`), [], 'rows that name a test that is not there')
})

test('the texts name as many kinds of care as there are', async () => {
  const kinds = eventKinds.filter(k => k.ready).length
  for (const file of ['FUNCTIONS.md', '../README.md']) assert.equal(Number((await readFile(new URL(file, here), 'utf8')).match(/(\d+) kinds/)[1]), kinds, file)
})
