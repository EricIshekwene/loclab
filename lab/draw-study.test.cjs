// Run with Node 24 from the project root: node lab/draw-study.test.cjs
'use strict'
const assert = require('node:assert/strict')
const {drawPlan} = require('./draw-study.js')
const {plan, splitFor} = require('./design.js')

const limit = 2147483646
const group = i => i < 6 ? 'development' : 'evaluation'

// Check identity down to each local pin. Equal values alone cannot detect
// a case that shares an editable object with another case or the source.
function independent(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') return
  assert(!seen.has(value), 'Shared object in inputs, study, or repeated plan')
  seen.add(value)
  for (const child of Object.values(value)) independent(child, seen)
}

function checkGrowth(seed, productionKey, i) {
  const settings = {
    seed, productionKey, lengthKey: limit - productionKey, growthKey: i,
    count: 134, pattern: 0, stage: 3, length: 151, growth: 9, diameter: 8,
    patch: !!(i % 2), arealRoots: true, idlePct: [0, 12, 100][i % 3],
    hairSpreadPct: 24, rate: .256, ageDays: i % 3 ? 90 : 0,
    serviceDay: i % 3 === 2 ? 90 : -1, separationDay: -1
  }
  const locks = new Set(i % 2 ? ['length', 'gravity', 'count', 'growth'] : [])
  const ids = i % 2 ? ['L01.05', 'R01.05'] : ['L01.06', 'R01.06']
  const edits = i % 4 ? {
    [ids[0]]: {rate: 0, length: 172, u: 4, v: -3},
    [ids[1]]: {growth: 6.5, diameter: 7, rate: .31}
  } : {}
  const args = [settings, locks, ids, edits]
  const before = structuredClone(args)
  const study = drawPlan(...args)
  assert.deepEqual(args, before, 'Modified a caller input')
  const replay = drawPlan(...structuredClone(before))
  assert.deepEqual(replay, study, 'Planning the same input must reproduce all cases')
  independent([args, study, replay])

  const source = {locks: [...before[1]], pair: before[2], edits: before[3]}
  assert.equal(study.version, 'LocLab.Study.2')
  assert.equal(study.scope, 'growth')
  assert.deepEqual(study.input, before[0])
  assert.deepEqual(study.source, source)
  assert(Array.isArray(study.cases))
  assert.equal(study.cases.length, 12)
  const used = new Set([productionKey])
  for (const [j, trial] of study.cases.entries()) {
    const key = trial.settings.productionKey
    assert(Number.isInteger(key) && key >= 1 && key <= limit, 'Invalid draw ' + key)
    assert(!used.has(key), 'Repeated or original draw ' + key)
    used.add(key)
    const split = group(j)
    assert.equal(key % 5 === 0, split === 'evaluation', 'Wrong pool for draw ' + key)
    assert.deepEqual(trial, {...source, split, settings: {...before[0], productionKey: key}})
  }
}

// Exercise both sides of the reserved multiples and all possible wrap points
// near the maximum, then spread reproducible inputs across the full range.
const keys = [0, 1, 4, 5, 6, ...Array.from({length: 36}, (_, i) => limit - i)]
for (let i = 1; i <= 128; i++) keys.push(Math.imul(i, 0x9e3779b1) >>> 1)
for (const [i, key] of keys.entries()) checkGrowth([1, 2026, limit - 2, limit][i % 4], key, i)
console.log('PASS', keys.length, 'deterministic growth plans with independent cases')

// The original plans partition seeds, not production draws.
for (const onlySeed of [true, false]) {
  const settings = {seed: 2026, productionKey: 5, stage: 3, pattern: 0, count: 134}
  const study = plan(settings, new Set(['pattern']), {}, onlySeed, ['L01.06', 'R01.06'], {})
  assert.equal(study.version, 'LocLab.Study.1')
  assert.equal(study.scope, onlySeed ? 'seeds' : 'unlocked')
  assert.equal(study.cases.length, 12)
  const seen = new Set([settings.seed])
  for (const [i, trial] of study.cases.entries()) {
    const {seed, productionKey} = trial.settings
    assert(!seen.has(seed))
    seen.add(seed)
    assert.equal(trial.split, group(i))
    assert.equal(splitFor(seed), trial.split)
    assert.equal(productionKey, 5)
    if (onlySeed) assert.deepEqual(trial.settings, {...settings, seed})
  }
}
console.log('PASS version 1 seed and unlocked plans')

// Derive a fresh block without recycling previously viewed trials.
const {firstUnused,checkedViews} = require('./draw-study.js')
const pair = ['L01.06','R01.06']
const build = (key,block) => drawPlan({productionKey:key},new Set(),pair,{},block)
assert.equal(firstUnused(0),1)
assert.equal(firstUnused(0,new Set([31,75,118])),4)
assert.equal(firstUnused(limit,new Set([1,35])),2)
assert.equal(firstUnused(limit-10,new Set([2,3,4])),0)
// Any number can begin the search, so two visits don't show the same draws.
assert.equal(firstUnused(0,new Set(),900),31)
assert.equal(firstUnused(0,new Set([931,975]),900),33)
const trial = build(0,1)
assert.deepEqual(checkedViews(trial,[]),[])
assert.deepEqual(checkedViews(trial,[31,49]),[31,49])
for(const seen of [null,0,'31',{},[0],[1],[31,31],[35,'50'],[31,37,1],Array(13).fill(60)]){
  assert.throws(()=>checkedViews(trial,seen),/Invalid viewing history/)
}
for (const bad of [-1,null,1.1,Infinity,Math.floor(limit/30),'2',0x80000000]){
  assert.throws(()=>build(0,bad),/Invalid draw block/)
}
for (const t of trial.cases) {
  assert.throws(()=>build(t.settings.productionKey,trial.block),/repeats the source/)
}
console.log('PASS fresh blocks, wraparound, history checks and source exclusions')
