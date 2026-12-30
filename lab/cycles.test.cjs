'use strict'
const assert=require('node:assert/strict')
const {production,sectionLedger}=require('./follicles.js')
const {partition}=require('./grid.js')
const {maxElapsedDays}=require('./growth.js')
const base={cycling:true,rate:.339,idlePct:12,hairSpreadPct:24,count:134,pattern:0,width:1,depth:1,
 arealRoots:true,fibreDensity:194,serviceDay:-1}
const crown=partition(base).find(h=>h.id==='L01.06')
const sample=(ageDays,k=0,patch={})=>production({...base,...patch,ageDays},crown,k)
const near=(a,b,tol=1e-9)=>assert(Math.abs(a-b)<tol,a+' differs from '+b)

// Old draws and missing flags stay fixed-rate. Neither path transfers any
// production into the shaft simply because the elapsed time reaches 90.
const legacy={paused:false,rate:.37124768192622815,produced:33.78353905528676,clipped:false}
for(const cycling of [undefined,false]){
 assert.deepEqual(sample(91,0,{cycling}),legacy)
 assert.equal(sample(maxElapsedDays,0,{cycling}).produced,legacy.rate*maxElapsedDays)
}
const dates=[0,7,89,90,91,180,365]
const early=dates.map(d=>sample(d))
assert(early.every(x=>x.phase==='anagen'&&x.generation===0&&x.activeMm===x.produced&&x.shedMm===0))
assert.equal(new Set(early.map(x=>x.rate)).size,early.length)
assert(early.at(-1).activeMm>3*early[3].activeMm)
assert.notEqual(early[3].rate*90,early[3].produced)
assert.notEqual(sample(8,0,{hairSpreadPct:0}).rate,sample(9,0,{hairSpreadPct:0}).rate)

// Compare independent direct queries with the sum of the actual preceding
// daily rates. Compensated addition keeps the long-horizon oracle accurate.
let maxError=0,transitions=0,daysChecked=0
const after={anagen:'catagen',catagen:'telogen',telogen:'anagen'}
const durations={anagen:[730,1826],catagen:[12,16],telogen:[61,91]}
function walk(k,settings,end){
 let p=sample(0,k,settings),sum=0,err=0
 assert.equal(p.produced,0)
 assert.equal(p.generation,0)
 for(let d=1;d<=end;d++){
  const prev=p
  p=sample(d,k,settings)
  const amount=prev.rate-err,total=sum+amount
  err=(total-sum)-amount
  sum=total
  maxError=Math.max(maxError,Math.abs(sum-p.produced))
  near(p.produced,sum)
  near(p.produced-prev.produced,prev.rate)
  assert.equal(p.produced,p.activeMm+p.shedMm)
  assert(p.rate>=0&&p.rate<=.6&&p.shedMm>=0&&p.activeMm>=0)
  assert.equal(p.paused,p.phase!=='anagen')
  assert.equal(p.paused,p.rate===0)
  if(p.clipped)assert.equal(p.rate,.6)
  assert(p.nextPhaseDay>d)
  assert.equal(p.generation,prev.generation+Number(prev.phase==='telogen'&&d===prev.nextPhaseDay))
  if(d===prev.nextPhaseDay){
   transitions++
   assert.equal(p.phase,after[prev.phase])
   assert.equal(p.phaseDay,0)
   const [lo,hi]=durations[p.phase]
   assert(p.nextPhaseDay-d>=lo&&p.nextPhaseDay-d<=hi)
  }else{
   assert.equal(p.phase,prev.phase)
   assert.equal(p.nextPhaseDay,prev.nextPhaseDay)
   assert.equal(p.phaseDay,prev.phaseDay+1)
  }
  if(prev.generation===p.generation){
   assert.equal(p.generationDay,prev.generationDay+1)
   assert.equal(p.shedMm,prev.shedMm)
   near(p.activeMm,prev.activeMm+prev.rate)
  }else{
   assert.equal(p.generationDay,0)
   assert.equal(p.activeMm,0)
   assert.equal(p.shedMm,prev.produced)
  }
  daysChecked++
 }
 return p
}
assert(walk(0,{},maxElapsedDays).generation>1)
assert(walk(9,{rate:.6,hairSpreadPct:0},maxElapsedDays).generation>1)
walk(2,{rate:.001,productionKey:2147483646,hairSpreadPct:65,growthKey:2147483646},3800)
assert.equal(sample(0,9).phase,'telogen')
assert.equal(sample(39,9).phase,'anagen')
assert.equal(sample(39,9).shedMm,0) // No pre-case production is invented.
assert(sample(40,9).produced>0)

// A service can only gather the present generation's contour on that day.
// Changing maintenance settings leaves all production and clocks unchanged.
const cat=sample(0).nextPhaseDay,tel=sample(cat).nextPhaseDay,renewal=sample(tel).nextPhaseDay
for(const d of [0,89,90,91,cat,tel,renewal-1,renewal,renewal+40,maxElapsedDays]){
 const current=sample(d)
 for(const serviceDay of [-1,0,7,d-1,d,d+1,cat,tel,renewal-1,renewal,renewal+1,d-current.generationDay+3]){
  const query=sample(d,0,{serviceDay,capture:1,patch:true,separationDay:7})
  const at=serviceDay>=0&&serviceDay<=d?sample(serviceDay):null
  const serviceMm=at?.generation===current.generation?at.activeMm:0
  assert.deepEqual(query,{...current,serviceMm})
 }
}
assert(sample(renewal+40,0,{serviceDay:tel}).shedMm>0)
assert.equal(sample(renewal+40,0,{serviceDay:tel}).serviceMm,0)

// A half-speed twin never clips, so it supplies the uncapped daily rate.
let clipped=0,growing=0
for(const day of [0,1,89,90,91,730,maxElapsedDays]){
 for(let i=0;i<128;i++){
  const low=sample(day,i,{rate:.3,hairSpreadPct:65})
  const high=sample(day,i,{rate:.6,hairSpreadPct:65})
  assert.equal(low.clipped,false)
  assert.equal(high.rate,Math.min(.6,2*low.rate))
  assert.equal(high.clipped,2*low.rate>.6)
  assert(high.produced<=Math.min(day*.6,2*low.produced)+1e-9)
  clipped+=Number(high.clipped)
  growing+=Number(high.rate>0)
 }
 for(const settings of [{idlePct:100},{rate:0}]){
  const p=sample(day,0,settings)
  assert.equal(p.phase,'paused')
  assert.equal(p.nextPhaseDay,null)
  assert.equal(p.rate+p.produced+p.shedMm+p.activeMm+p.generation,0)
 }
}
assert(clipped>0&&clipped<growing)
assert.throws(()=>sample(Infinity),RangeError)
assert.throws(()=>sample(-1),RangeError)

const s={...base,ageDays:43829,serviceDay:43815}
const ledger=sectionLedger(crown,s)
const sum=key=>ledger.samples.reduce((a,p)=>a+p[key],0)
assert.equal(ledger.hairs,704)
assert.equal(ledger.hairs,ledger.anagen+ledger.catagen+ledger.telogen+ledger.pinned)
assert.equal(ledger.paused,ledger.catagen+ledger.telogen+ledger.pinned)
assert.equal(ledger.growing,ledger.anagen)
assert.equal(ledger.renewals,sum('generation'))
assert.equal(ledger.activeMm,sum('activeMm'))
assert.equal(ledger.shedMm,sum('shedMm'))
near(ledger.productionMm,ledger.activeMm+ledger.shedMm,1e-6)
near(ledger.meanRate,sum('rate')/ledger.hairs)
near(ledger.meanProducingRate,sum('rate')/ledger.growing)
const pinned=sectionLedger({...crown,history:{rate:0}},s)
assert.equal(pinned.pinned,pinned.hairs)
assert.equal(pinned.meanProducingRate,null)
assert.equal(pinned.productionMm,0)
assert.notDeepEqual(sample(91),sample(91,0,{productionKey:1}))
for(const i of [1,5,0,6,3,2,4])assert.deepEqual(sample(dates[i]),early[i])
console.log('PASS follicle cycles', {daysChecked,transitions,maxErrorMm:maxError,clipped,
 hairs:ledger.hairs,renewals:ledger.renewals})
