'use strict'
const assert=require('node:assert/strict')
const fc=require('fast-check')
const {growthLedger,timeDefaults,timeBounds,maxElapsedDays,rootWindowDays}=require('./growth.js')

const config={seed:20260419,numRuns:1000}
const seed=fc.integer({min:1,max:2147483646})
const decimal=(min,max,scale)=>fc.integer({min,max}).map(n=>n/scale)
const start=decimal(3000,21000,1000)
const rate=decimal(0,600,1000)
const cell=fc.record({seed})
const settings=fc.record({
  seed,ageDays:fc.integer({min:0,max:90}),rate,rateSpread:decimal(0,50,100),
  projection:decimal(10,100,100),serviceDay:fc.integer({min:-1,max:90}),
  capture:decimal(0,100,100)
})
function property(name,...args){
  fc.assert(fc.property(...args),config)
  console.log('PASS',config.numRuns,name)
}
function near(a,b){
  assert(Math.abs(a-b)<1e-10,`${a} != ${b}`)
}

property('conservation and service timing',settings,cell,start,(s,c,base)=>{
  const g=growthLedger(s,c,base)
  assert(Object.values(g).every(Number.isFinite))
  assert.equal(g.day,s.ageDays)
  assert.equal(g.baseLoose,base)
  assert(g.rate>=s.rate*(1-s.rateSpread) && g.rate<=Math.min(.6,s.rate*(1+s.rateSpread)))
  assert.equal(g.produced,g.rate*g.day)
  assert.equal(g.added,g.produced*s.projection)
  assert(g.loose>=3 && g.bound>=0)
  near(g.bound+g.loose,base+g.added)
  const active=s.serviceDay>=0 && s.serviceDay<=g.day
  assert.equal(g.serviceDay,active?s.serviceDay:-1)
  if(active){
    const atService=growthLedger({...s,ageDays:s.serviceDay},c,base)
    near(g.bound,(base+atService.added-3)*s.capture)
    near(g.loose-atService.loose,(g.day-s.serviceDay)*g.rate*s.projection)
  }else assert.equal(g.bound,0)
})

property('day zero has no drift and service is opt-in',settings,cell,start,(s,c,base)=>{
  const first=Object.freeze({...s,ageDays:0,serviceDay:-1})
  const initial=growthLedger(first,c,base)
  assert.equal(initial.loose,base)
  assert.equal(initial.added,0)
  const later=growthLedger({...s,serviceDay:-1},c,base)
  assert.equal(later.rate,initial.rate)
  assert.equal(later.bound,0)
  assert.equal(later.loose,base+later.added)
  assert.deepEqual(growthLedger(first,c,base),initial)
  assert.equal(growthLedger({...s,capture:0},c,base).loose,later.loose)
})

property('local rate pins including zero and monotone production',settings,cell,start,rate,(s,c,base,r)=>{
  const pin=Object.freeze({rate:r})
  const g=growthLedger(s,c,base,pin)
  assert.equal(g.rate,r)
  assert.equal(g.produced,r*s.ageDays)
  assert.deepEqual(g,growthLedger({...s,seed:7,rateSpread:.5,rate:0},c,base,pin))
  const stopped=growthLedger(s,c,base,{rate:0})
  assert.equal(stopped.added,0)
  assert.equal(stopped.produced,0)
  assert(g.loose>=stopped.loose-1e-10)
  const faster=growthLedger(s,c,base,{rate:r+.05})
  assert(faster.added>=g.added && faster.loose>=g.loose-1e-10)
  assert(faster.rate<=.6)
})

property('crop and section iteration order',settings,start,
  fc.array(cell,{minLength:2,maxLength:24}),(s,base,cells)=>{
    const full=Object.freeze({...s,patch:false})
    const head=cells.map(c=>growthLedger(full,Object.freeze(c),base))
    const crop={...s,patch:true}
    assert.deepEqual(cells.slice().reverse().map(c=>growthLedger(crop,c,base)),head.slice().reverse())
    assert.deepEqual(growthLedger(crop,cells[1],base),head[1])
  })

const edges=fc.record(Object.fromEntries(Object.entries(timeBounds)
  .map(([name,[lo,hi]])=>[name,fc.constantFrom(lo,hi)])))
property('extreme settings and service at the boundaries',edges,cell,
  fc.constantFrom(3,21),(s,c,base)=>{
    const g=growthLedger(s,c,base)
    assert(Object.values(g).every(Number.isFinite))
    assert(g.rate>=0 && g.rate<=.6 && g.produced<=.6*maxElapsedDays && g.added<=g.produced)
    assert(g.loose>=3 && g.loose<=75)
    if(s.serviceDay===g.day && s.capture===1)near(g.loose,3)
    else assert.equal(g.bound,0)
    near((g.rootBound??g.bound)+g.loose+(g.shaftGain??0),base+g.added)
  })

const c={seed:12}
assert.deepEqual(growthLedger({},c,9),{
  day:0,rate:.256,produced:0,added:0,baseLoose:9,bound:0,loose:9,serviceDay:-1
})
const extremes=Object.fromEntries(Object.entries(timeBounds).map(([k,b])=>[k,b[1]]))
assert.deepEqual(growthLedger({...extremes,ageDays:90,serviceDay:90},c,21,{rate:1}),{
  day:90,rate:.6,produced:54,added:54,baseLoose:21,bound:72,loose:3,serviceDay:90
})
assert.equal(growthLedger({...timeDefaults,serviceDay:0,capture:1},c,9).loose,3)
assert.equal(growthLedger({...timeDefaults,ageDays:90,serviceDay:0,capture:1},c,3).bound,0)
const varied={...timeDefaults,seed:2026,rateSpread:.5}
assert.notEqual(growthLedger(varied,c,9).rate,growthLedger(varied,{seed:13},9).rate)
assert.notEqual(growthLedger(varied,c,9).rate,growthLedger({...varied,seed:2027},c,9).rate)
console.log('PASS defaults, extrema, day-zero service and independent section draws')


const extended=fc.record({seed,ageDays:fc.integer({min:91,max:maxElapsedDays}),rate,
  projection:decimal(10,100,100),capture:decimal(0,100,100),
  serviceDay:fc.integer({min:-1,max:maxElapsedDays})})
property('multi-year budget including events before, during and after the root window',extended,cell,start,(s,c,base)=>{
  const g=growthLedger(s,c,base),date=s.serviceDay
  const active=date>=0&&date<=s.ageDays
  assert.equal(g.day,s.ageDays)
  assert.equal(g.serviceDay,active?date:-1)
  near(g.produced,s.rate*s.ageDays)
  near(g.rootProduced,s.rate*rootWindowDays)
  near(g.shaftGain,(s.ageDays-rootWindowDays)*s.rate*s.projection)
  near(g.loose+g.shaftGain+g.rootBound,base+g.added)
  const before=Math.min(rootWindowDays,date)
  const stillHere=Math.max(0,date-(s.ageDays-rootWindowDays))
  near(g.bound,active?(base-3+before*s.rate*s.projection)*s.capture:0)
  near(g.rootBound,active?(base-3+stillHere*s.rate*s.projection)*s.capture:0)
  assert(g.rootBound<=g.bound+1e-10&&g.loose>=3-1e-10)
})
for(const d of [91,150,180,366,730,43829]){
  const s={...timeDefaults,ageDays:d,capture:1,serviceDay:d}
  const g=growthLedger(s,c,9)
  near(g.loose,3)
  near(g.bound,g.rootBound)
  near(growthLedger({...s,serviceDay:d-1},c,9).loose,3+s.rate*s.projection)
  near(growthLedger({...s,serviceDay:0},c,9).loose,3+rootWindowDays*s.rate*s.projection)
}
