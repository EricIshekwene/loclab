// Standalone deterministic development checks. From the project root run
// node --no-warnings lab/matched.test.cjs > matched.json
'use strict'
const assert=require('node:assert/strict')
require('../sim-engine.js')
const {makeInventory}=require('./design.js')
const {production,footprint,hairId}=require('./follicles.js')
const {geometryFor}=require('./individual.js') // calls rootedFibres on actual guides
const source=require('../examples/crown90.json')
const E=globalThis.LabEngine
const pair=['L01.06','R01.06']
assert.deepEqual(source.pair,pair)
const base={...source.settings,ageDays:0,serviceDay:-1,separationDay:-1}
delete base.productionKey
const schedules=[[0,-1],[30,-1],[60,-1],[90,-1],[90,90]]
const keys=[0,1,2,3] // development only
const cases=[
 {name:'crown',start:base,edits:source.edits},
 {name:'prior randomization and pins',start:{...base,growthKey:2,lengthKey:3},
  edits:{'L01.06':{length:172,diameter:7.5,growth:7,rate:0,u:4,v:-3},'R01.06':{length:160,rate:.31}}}
]
const results=[]
const near=(x,y,tol=1e-9)=>assert(Math.abs(x-y)<=tol,x+' differs from '+y)
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)
function sameGeometry(a,b,id){
 assert.deepEqual(a.userData,b.userData,id+' metadata')
 assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes))
 for(const k of Object.keys(a.attributes))
  assert(bytes(a.attributes[k].array).equals(bytes(b.attributes[k].array)),id+' '+k)
 assert(bytes(a.index.array).equals(bytes(b.index.array)),id+' indices')
}
function pairGeometry(s,inv){
 return pair.map(id=>geometryFor(inv.find(h=>h.id===id),s,s.patch))
}
function path(g,k){
 const N=g.userData.N,p=g.attributes.position.array,start=6*(N+1)*k
 let length=0
 for(let j=start+6;j<=start+6*N;j+=6)
  length+=Math.hypot(p[j]-p[j-6],p[j+1]-p[j-5],p[j+2]-p[j-4])
 return {pin:p.slice(start,start+3),length}
}
function population(s,inv,reference){
 // Store rates by ordered section and serial. Identical ordered ID/seed/box
 // and deterministic hairId ensure one-to-one membership across the panel.
 const count=inv.map(h=>footprint(h,s).hairs)
 const n=count.reduce((a,b)=>a+b,0)
 if(reference)assert.deepEqual(count,reference.count)
 const rates=new Float64Array(n),flags=new Uint8Array(n)
 let paused=0,clipped=0,unpausedZero=0,produced=0,index=0
 for(const [i,h] of inv.entries()){
  for(let k=0;k<count[i];k++,index++){
   const p=production(s,h,k)
   assert.equal(hairId(h,k),h.id+'/H'+String(k+1).padStart(4,'0'))
   assert(Number.isFinite(p.rate)&&p.rate>=0&&p.rate<=.60)
   if(p.paused)assert.equal(p.rate,0)
   if(p.clipped)assert.equal(p.rate,.60)
   assert.equal(p.produced,p.rate*s.ageDays)
   flags[index]=Number(p.paused)+2*Number(p.clipped)
   rates[index]=p.rate
   paused+=Number(p.paused);clipped+=Number(p.clipped)
   unpausedZero+=Number(!p.paused&&p.rate===0)
   produced+=p.produced
  }
 }
 return {rates,flags,count,n,paused,clipped,unpausedZero,mean:produced/n}
}
function samePopulation(a,b){
 assert.deepEqual(a.count,b.count)
 assert(bytes(a.flags).equals(bytes(b.flags)),'status changed within draw')
 assert(bytes(a.rates).equals(bytes(b.rates)),'rate changed within draw')
}
function checkHead(inv,start,s,edits){
 assert.equal(inv.length,134)
 for(const [i,h] of inv.entries()){
  const h0=start[i],edit=edits[h.id]||{}
  for(const k of ['id','seed','p','n','box','offset','r'])assert.deepEqual(h[k],h0[k],h.id+' '+k)
  assert.deepEqual(h.line[0],h0.p)
  const r=s.idlePct===100?0:(edit.rate??s.rate)
  if(edit.length!==undefined)assert.equal(h0.L,edit.length)
  if(edit.growth!==undefined)assert.equal(h0.traits.growth,edit.growth)
  if(edit.diameter!==undefined)assert.equal(h.r*2,edit.diameter)
  if(edit.u!==undefined)assert.deepEqual(h.offset,[edit.u,edit.v])
  const added=r*s.projection*s.ageDays
  const bound=s.serviceDay<0?0:s.capture*Math.max(0,h0.traits.growth+r*s.projection*s.serviceDay-3)
  near(h.L,h0.L+added)
  near(h.traits.growth,h0.traits.growth+added-bound)
  if(s.ageDays===0)assert.deepEqual(h,h0,h.id+' changed day-zero guide')
  else{
   assert.equal(h.history.produced,r*s.ageDays)
   near(h.history.bound,bound)
   near(h.history.baseLength,h0.L)
   assert.deepEqual(h._start.line,h0.line,h.id+' day-zero reconstruction')
   assert.deepEqual(h._start.radii,h0.radii)
  }
 }
}
for(const {name,start,edits} of cases){
 const original=makeInventory(E,start,edits)
 const baseline=pairGeometry(start,original)
 const old=population(start,original)
 assert.equal(old.n,101056)
 assert.deepEqual(baseline.map(a=>a.userData.hairs),[704,700])
 const panel={name,growthKey:start.growthKey,lengthKey:start.lengthKey,edits,sections:original.length,
  hairs:old.n,keys,dayZeroGeometryComparisons:0,contoursChecked:0,maxContourErrorMm:0,rows:[]}
 const firstAtDate=new Map(),draws=[]
 let replay
 for(const productionKey of keys){
  let cohort
  for(const [ageDays,serviceDay] of schedules){
   const s={...start,ageDays,serviceDay,productionKey}
   const inv=makeInventory(E,s,edits)
   checkHead(inv,original,s,edits)
   const tag=ageDays+'/'+serviceDay
   if(!firstAtDate.has(tag))firstAtDate.set(tag,inv)
   else assert.deepEqual(inv,firstAtDate.get(tag),'production draw changed guide arrays '+tag)
   const pop=population(s,inv,old)
   if(!ageDays){
    cohort=pop
    if(!productionKey)samePopulation(pop,old) // zero equals absent, including nonzero prior growthKey
    for(const prior of draws){
     assert(!bytes(pop.flags).equals(bytes(prior.flags)),'paused flags stayed identical')
     assert(pop.rates.some((r,k)=>r>0&&prior.rates[k]>0&&r!==prior.rates[k]),'active rates stayed identical')
    }
    draws.push(pop)
   }else samePopulation(pop,cohort)
   if(edits[pair[0]])assert(pop.unpausedZero>0)
   const crown=pair.map(id=>inv.find(h=>h.id===id))
   const row={productionKey,ageDays,serviceDay,paused:pop.paused,unpausedZero:pop.unpausedZero,
    allHairMeanMm:pop.mean,representativeMm:crown.map(h=>h.history?.produced??0),
    guideLengthMm:crown.map(h=>h.L),looseMm:crown.map(h=>h.traits.growth)}
   panel.rows.push(row)
   // Compare actual geometry for every baseline and one complete development trajectory.
   if(ageDays===0||productionKey===1){
    const gs=pairGeometry(s,inv)
    row.pairMaxContourErrorMm=[0,0]
    for(const [i,g] of gs.entries()){
     const b=baseline[i],h=crown[i]
     if(!ageDays){sameGeometry(g,b,h.id);panel.dayZeroGeometryComparisons++}
     assert.deepEqual(g.userData.diameters,b.userData.diameters)
     assert.deepEqual(g.userData.follicles,b.userData.follicles)
     for(let k=0;k<g.userData.hairs;k++){
      const a=path(b,k),z=path(g,k)
      assert.deepEqual(z.pin,a.pin)
      const diff=Math.abs(z.length-a.length-production(s,h,k).produced)
      assert(diff<.001,hairId(h,k)+' contour discrepancy '+diff+' mm')
      panel.maxContourErrorMm=Math.max(panel.maxContourErrorMm,diff)
      row.pairMaxContourErrorMm[i]=Math.max(row.pairMaxContourErrorMm[i],diff)
      panel.contoursChecked++
     }
    }
    if(productionKey===1&&ageDays===90&&serviceDay===-1)replay={s,inv,gs,pop}
    else for(const g of gs)g.dispose()
   }
  }
 }
 const rows=panel.rows.filter(r=>r.ageDays===90&&r.serviceDay===-1)
 assert.equal(new Set(rows.map(r=>r.allHairMeanMm)).size,keys.length)
 assert(rows.every(r=>r.representativeMm[1]===rows[0].representativeMm[1]))
 // Recreate a previous draw after visiting other draws and the care branch.
 const inv=makeInventory(E,replay.s,edits)
 assert.deepEqual(inv,replay.inv)
 samePopulation(population(replay.s,inv),replay.pop)
 const rerun=pairGeometry(replay.s,inv)
 rerun.forEach((g,i)=>{sameGeometry(g,replay.gs[i],pair[i]);g.dispose();replay.gs[i].dispose();baseline[i].dispose()})
 panel.replayedDay90Key=1
 results.push(panel)
}
const paused={...base,idlePct:100,productionKey:2}
const p0=makeInventory(E,paused,{}),p90={...paused,ageDays:90},idle=makeInventory(E,p90,{})
checkHead(idle,p0,p90,{})
const idlePop=population(p90,idle)
assert.equal(idlePop.paused,idlePop.n)
assert.equal(idlePop.mean,0)
for(const [i,h] of idle.entries()){
 assert(h.history.inactive)
 assert.deepEqual(h.line,p0[i].line)
 assert.deepEqual(h.radii,p0[i].radii)
}
const g0=pairGeometry(paused,p0),g90=pairGeometry(p90,idle)
g0.forEach((g,i)=>{sameGeometry(g,g90[i],pair[i]);g.dispose();g90[i].dispose()})
// At half the section rate with identical keys no values can clip.
// Doubling these rates supplies an independent oracle for the 0.6 bound.
const stress={...base,productionKey:3,ageDays:90,rate:.6,hairSpreadPct:65,idlePct:0}
const half={...stress,rate:.3}
const high=population(stress,makeInventory(E,stress,{}))
const low=population(half,makeInventory(E,half,{}))
assert.equal(low.clipped,0)
assert(high.clipped>0&&high.clipped<high.n)
for(let k=0;k<high.n;k++){
 const raw=2*low.rates[k]
 assert.equal(high.flags[k],raw>.6?2:0)
 assert.equal(high.rates[k],Math.min(.6,raw))
}
console.log(JSON.stringify({source:'examples/crown90.json',node:process.version,seed:base.seed,pair,
 scope:'Development draws only. Full-head guide and per-hair activity checks for all cases. Root ribbon geometry for the pair at day 0 on all keys and all dates on key 1.',
 panels:results,allPaused:{key:2,zeroProductionHairs:idlePop.n,meanMm:idlePop.mean},
 clipping:{key:3,hairs:high.n,clipped:high.clipped,limitMmDay:.6}},null,2))
