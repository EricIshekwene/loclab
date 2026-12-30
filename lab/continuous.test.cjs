'use strict'
const assert=require('node:assert/strict')
const {makePairInventory,makeInventory}=require('./design.js')
const {frame,advance,encode,decode,install}=require('./transport.js')
const {production,sectionLedger}=require('./follicles.js')
const {capacity}=require('./capacity.js')
const {geometryFor}=require('./individual.js')
const {looseTrend,growthReport}=require('./timeline.js')
const {maxElapsedDays}=require('./growth.js')
const {scanContacts}=require('./parting/contacts.js')
require('../sim-engine.js')
const base={...require('../examples/crown90.json').settings,rate:.339,patch:true,
  cross:false,coherentRoots:true,wearDays:7,fieldGrowth:true,organicShaft:true,cycling:true,mixMm:6,productionKey:0}
const near=(a,b,e=1e-8)=>assert(Math.abs(a-b)<e,'Expected '+a+' near '+b)
function caseAt(ageDays,edit={}){
 const s={...base,ageDays,...edit}
 const pair=makePairInventory(LabEngine,s,{})
 const g=pair.map(h=>geometryFor(h,s,true))
 const data=pair.map((h,j)=>frame(h,s,g[j],true))
 return {s,pair,g,data}
}
function checkLengths(now,initial){
 const {pair,s,data,g}=now
 let residual=0
 for(const [j,h] of pair.entries()){
   const {N,hairs,lengths,radius,xyz}=data[j],zero=initial.data[j]
   assert.equal(hairs,zero.hairs)
   const f=sectionLedger(h,s),{history}=h
   if(s.ageDays>0){
     near(history.loose+history.bound,history.baseLoose+history.added)
     near(history.added,f.activeMm/f.hairs*s.projection)
     near(history.produced,(f.activeMm+f.shedMm)/f.hairs)
     near(history.baseLength+history.added,h.L)
   }
   for(let k=0;k<hairs;k++){
     const b=production(s,h,k)
     const target=b.activeMm+(b.generation===0?zero.lengths[k]:0)
     near(target,lengths[k],.0001)
     const i=k*(N+1),a=k*(zero.N+1)
     assert.equal(radius[i]>0,target>0)
     for(let d=0;d<3;d++)assert.equal(xyz[3*i+d],zero.xyz[3*a+d])
     residual=Math.max(residual,Math.abs(lengths[k]-target))
   }
   assert(Number.isFinite(g[j].userData.maxMismatch))
 }
 return residual
}
const initial=caseAt(0)
let last=initial,loose=0
for(const day of [7,89,90,91,180,365]){
 const now=caseAt(day)
 const next=now.pair[0].history
 assert(next.loose>loose&&next.bound===0)
 loose=next.loose
 const error=checkLengths(now,initial)
 const {positions,stats}=advance(last.data,now.data)
 assert(stats.carried>1000&&stats.status==='unresolved')
 if(day===90||day===91)assert(stats.frictionSteps>0&&stats.sweeps===2)
 const errs=positions.map((x,k)=>{
   const {g,pair,s}=now,h=pair[k],b=now.data[k]
   const points=b.hairs*(b.N+1),xyz=encode(x)
   assert.deepEqual(decode(xyz,points),x)
   assert.throws(()=>decode(xyz,points+1))
   const residual=install(g[k],h,s,x)
   now.data[k]=frame(h,s,g[k],true)
   assert.deepEqual(now.data[k].xyz,x)
   assert(residual<.002)
   if(day===91){
     h.feed={version:1,from:90,day,xyz}
     const replay=geometryFor(h,s,true)
     assert.deepEqual(frame(h,s,replay).xyz,x)
     delete h.feed
     const bad=x.slice();bad[0]+=1
     assert.throws(()=>install(g[k],h,s,bad),/anchor/)
   }
   return residual
 })
 const check=scanContacts(now.pair,now.g)
 assert.equal(check.pairs.length,stats.remaining.pairs)
 assert.equal(check.edgeContacts,stats.remaining.edges)
 const points=capacity(now.pair,now.s).points
 assert.equal(points,now.data.reduce((n,d)=>n+d.hairs*(d.N+1),0))
 if(day===91){
   const empty=caseAt(day,{capture:0,serviceDay:90})
   const none=caseAt(day,{capture:0,serviceDay:-1})
   for(let j=0;j<2;j++){
     assert.deepEqual(empty.data[j].xyz,none.data[j].xyz)
     assert.deepEqual(empty.g[j].userData.freeMask,none.g[j].userData.freeMask)
   }
 }
 console.log('Day',day,{loose,error,continuedError:Math.max(...errs),pairs:stats.remaining.pairs,renewals:stats.renewed})
 last=now
}
const a=caseAt(180,{serviceDay:90})
const current=a.pair[0],seen=sectionLedger(current,a.s)
const gathered=.75*((9-3)*seen.samples.filter(b=>!b.generation).length+.6*seen.samples.reduce((n,e)=>n+e.serviceMm,0))/seen.hairs
near(current.history.bound,gathered)
const report=growthReport(a.s,a.pair,current.id)
near(looseTrend(a.s,report.sections[0]).at(-1)[1],current.history.loose)
const head={...base,ageDays:730,patch:false}
const all=makeInventory(LabEngine,head,{})
assert.equal(all.length,134)
assert(capacity(all,head).points>42000000)
const end=caseAt(maxElapsedDays)
const error=checkLengths(end,initial)
assert(end.data.every(d=>Math.min(...d.generation)>0))
console.log('PASS through',maxElapsedDays,'days. Largest final contour error (mm)',error)
