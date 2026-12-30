// Deterministic unit, accounting, geometry and coupling checks. None of the
// numeric settings below is offered as a population fit.
'use strict'
const assert=require('node:assert/strict')
const D=require('./design.js'),F=require('./felting.js')
const {geometryFor}=require('./individual.js')
const {frame,advance,install}=require('./transport.js')
const {production}=require('./follicles.js')
const {growthReport}=require('./timeline.js')
const {matchedRows}=require('./series.js')
const {scanContacts}=require('./parting/contacts.js')
require('../sim-engine.js')
const E=global.LabEngine
const base={...D.extra,rate:.339,wearDays:7,mixMm:6,naturalLocking:true,joinRoots:true,cohesion:1,cycling:true,productionKey:0,fieldGrowth:true,coherentRoots:true,organicShaft:true,refinePose:true,taperRoot:true,arealRoots:true,idlePct:12,hairSpreadPct:24,fibreDensity:194,count:134,stage:3,diameter:8,length:151,growth:9,gravity:9.81,seed:2026,variation:.75,part:.35,bend:.5,patch:false,width:1,depth:1,frizz:.65,cross:false,finish:.7,curl:.3,tip:.45,pattern:0,lengthSpread:.75,diameterSpread:.75,stiffness:.52,damping:.4,density:130}
base.patch=true
base.balancedOverhang=true
const close=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,a+' ≠ '+b)
const pair=(ageDays,change={},edits={})=>D.makePairInventory(E,{...base,ageDays,...change},edits)
for(const k of [0,.00001,.04,.12]){
 for(const mm of [0,1,10,30,59.99,60,60.01,234,1100]){
  const f=F.fate(mm,0,k,0),g=F.fate(mm,mm*.52,k,.63)
  close(g.natural+g.service+g.loose,mm)
  close(g.service,F.fate(mm*.52,0,k,0).loose*.63)
  assert.ok(g.natural>=0&&g.service>=0&&g.loose>=0)
  if(!k){close(f.natural,0);close(g.natural,0)}
  if(mm>0&&k>0)assert.ok(f.natural>0)
  assert.deepEqual(F.fate(mm,mm*.78,k,0),f)
 }
}
let prior=0
for(const ageDays of [1,7,25,52,89,90,91,127,180,365,548,730]){
 const a=pair(ageDays)
 for(const h of a){
  const g=h.history
  close(g.produced,g.attached+g.shed)
  close(g.added,(g.retained+g.attached)*base.projection)
  close(h.L,g.baseLength+g.added)
  close(g.loose+g.natural+g.bound,g.baseLoose+g.added)
  close(g.bound,0)
  assert.ok(g.retained>=0&&g.retained<=g.shed+1e-8&&g.loose>=3)
  assert.ok(g.natural>0&&g.natural<g.added)
  assert.deepEqual(h.p,h.line[0])
  assert.ok(h.line.flat().every(Number.isFinite))
 }
 const n=a[0].history.natural
 assert.ok(n>prior)
 if(ageDays===90||ageDays===91)assert.ok(n-prior<.25)
 prior=n
}
const date=730,opts={...base,ageDays:date},grown=pair(date)
const noShare=pair(date,{joinRoots:false})
const noReach=pair(date,{mixMm:0})
const disabled=pair(date,{cohesion:0})
const legacy=pair(date,{naturalLocking:false})
const service=pair(date,{serviceDay:date})
const separate=pair(date,{separationDay:date})
const timed=pair(date,{serviceDay:317})
const report=growthReport(opts,grown,grown[0].id,true)
assert.deepEqual(grown,pair(date))
assert.deepEqual(legacy,disabled)
assert.equal(grown[0].id,'L01.06')
assert.equal(grown[1].id,'R01.06')
assert.equal(report.locking.enabled,true)
assert.equal(report.locking.linkedPairs,1)
assert.ok(grown[0].links[0].loading.stations>0)
assert.ok(grown[0].links[0].tufts.length>=2&&grown[1].links[0].events>=3)
assert.ok(grown[0]._mat.weave.filter(Boolean).length>=2)
assert.equal(noShare[0].links,undefined)
assert.equal(noReach[0].links,undefined)
assert.equal(noShare[0]._mat.weave,undefined)
assert.ok((separate[0].links?.[0]?.strength||0)<grown[0].links[0].strength)
assert.ok(grown[0].history.loose<legacy[0].history.loose)
assert.equal(pair(730,{rate:0})[0].history.natural,0)
for(const change of [{cycling:false},{rate:.12,serviceDay:50},{serviceDay:60,capture:0},{productionKey:11,projection:.83}]){
 const h=pair(date,change)[0].history
 close(h.produced,h.attached+h.shed)
 close(h.baseLoose+h.added,h.loose+h.natural+h.bound)
}
for(let i=0;i<2;i++){
 const g=grown[i].history,r=service[i].history,q=timed[i].history
 assert.deepEqual(g,noShare[i].history)
 assert.deepEqual(g,separate[i].history)
 close(g.natural,r.natural)
 close(r.bound,(g.loose-3)*base.capture)
 close(r.loose+g.natural+r.bound,r.baseLoose+r.added)
 close(q.loose+q.natural+q.bound,q.baseLoose+q.added)
 assert.ok(q.manualRetained>0)
 close(r.produced,q.produced)
 close(report.sections[i].natural,g.natural)
}
const csv=matchedRows(opts,grown)
assert.equal(csv.trim().split('\r\n').length,7)
const cols=csv.split('\r\n')[0].split(',')
for(const line of csv.trim().split('\r\n').slice(1)){
 const cells=line.split(',')
 assert.equal(cols.length,cells.length)
 const v=k=>Number(cells[cols.indexOf(k)])
 close(v('loose_mm')+v('shaft_gain_mm')+v('gathered_mm'),v('start_loose_mm')+v('guide_axial_gain_mm'))
}
// H0493 used to grow a 5 mm false loop during contour restoration.
const middle=pair(52)[0]
const mid=frame(middle,{...base,ageDays:52},geometryFor(middle,{...base,ageDays:52},true))
let bulge=0
for(let i=0;i<mid.N;i++)bulge=Math.max(bulge,mid.xyz[3*(492*(mid.N+1)+i)+1]-middle.p[1])
assert.ok(bulge<16,'Excessive projection on L01.06/H0493')
assert.ok(mid.N>104)
// Both generations and old pores are present in this real two-loc crop.
const start=pair(0),startOpts={...base,ageDays:0}
const roots=grown.map(h=>geometryFor(h,opts,true))
let renewals=0,joining=0
for(const [i,h] of grown.entries()){
 const f0=frame(start[i],startOpts,geometryFor(start[i],startOpts,true))
 const f=frame(h,opts,roots[i])
 assert.equal(f0.hairs,f.hairs)
 assert.ok(roots[i].userData.maxMismatch<.002)
 for(let j=0;j<f.hairs;j++){
  const b=production(opts,h,j)
  const held=h._mat.held[j]
  if(b.generation){renewals++;if(held>10)joining++}
  close(f.lengths[j],(b.generation?0:f0.lengths[j])+b.activeMm,.002)
  assert.ok(held>=0&&held<=b.activeMm+1e-4)
  for(let k=0;k<3;k++)close(f.xyz[3*j*(f.N+1)+k],f0.xyz[3*j*(f0.N+1)+k],.0001)
 }
}
assert.ok(renewals>joining&&joining>0)
const scan=scanContacts(grown,roots)
assert.equal(scan.status,'unresolved')
assert.ok(scan.pairs.length>0)
console.log('Natural locking, controls, budget, fixed pores, generation, reciprocal links, replay and unresolved contacts passed.',{renewals,joining,pairs:scan.pairs.length})

// A pull must affect the neighbour through a real mechanical connection.
// Both arms start in the very same pose in the control.
const gap=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]))
function traction(linked){
 const arms=structuredClone(grown),i=5
 if(!linked)for(const h of arms)delete h.links
 const target=arms[0].rest[i].slice()
 target[0]-=7
 E.pull(arms,arms[0].id,i,target,opts)
 for(const h of arms)close(gap(h.p,h.line[0]),0)
 assert.ok(E.metrics(arms).maxSkinIntrusion<.01)
 return gap(arms[1].line[i],arms[1].rest[i])
}
const transfer=traction(true),control=traction(false)
assert.ok(transfer>1&&control<.001)
function pointAt(h,mm){
 const x=mm*(h.line.length-1)/h.L,i=Math.floor(x)
 return h.line[i].map((v,k)=>v+(h.line[i+1][k]-v)*(x-i))
}
// Sampling the joint on the changing whole-guide mesh previously made
// the load disappear then return during this short span of growth.
let previous=null,movement=0
for(let day=540;day<=605;day+=5){
 const arms=pair(day)
 if(day>=555)assert.ok(arms[0].links?.[0]?.loading.stations>0)
 const points=arms.flatMap(h=>[10,20,30,40,50,60,70,80].map(x=>pointAt(h,x)))
 if(previous)points.forEach((p,j)=>{movement=Math.max(movement,gap(p,previous[j]))})
 previous=points
}
assert.ok(movement<5,'Abrupt shared-root displacement over five days, mm '+movement)

// A spine can pass behind the isolated patch without intersecting it.
// An erroneous full-scalp constraint caused huge fans composed entirely
// of short, apparently well-resolved edges. Test excursion as well.
const {deficit}=require('./tufts.js')
const {surface}=require('./grid.js')
const {Vector3}=require('three')
const f=frame(grown[0],opts,roots[0],true)
assert.deepEqual(f.patchBoxes,grown.map(h=>h.box))
function inset(u,v,mm){
 const p=surface(u,v,true)
 return p.addScaledVector(p.clone().sub(new Vector3(0,8,53)).normalize(),-mm)
}
for(const [u,v] of f.patchBoxes){
 close(deficit(inset(u,v,.3),f),.3)
 assert.ok(deficit(inset(u,v,3.5),f)<0)
 const outside=inset(u,v+.4,12)
 assert.ok(deficit(outside,f)<0&&deficit(outside,base)>10)
}
let deviation=0
for(let i=0;i<f.hairs;i++){
 for(let j=0;j<=f.N;j+=3){
   const k=3*(i*(f.N+1)+j),p=f.xyz
   let d=Infinity
   for(const a of grown[0].line){
     d=Math.min(d,(p[k]-a[0])**2+(p[k+1]-a[1])**2+(p[k+2]-a[2])**2)
   }
   deviation=Math.max(deviation,Math.sqrt(d))
 }
}
assert.ok(deviation<20,'Unexpected excursion off isolated cutout, mm '+deviation)
console.log('Neighbour motion, steady engagement and finite patch passed.',{transfer,control,movement,deviation})
// Two held fibres used to balloon 21–31 mm away in the middle of their
// lengths. Check every held fibre along the distal part of its carrier,
// well beyond the root flare. This bounds a specific numerical regression,
// not a universal threshold for flyaways.
const lateOpts={...base,ageDays:548}
let worst=0,checked=0
const lateSections=pair(lateOpts.ageDays),lateGeos=[]
for(const h of lateSections){
 const g=geometryFor(h,lateOpts,true),{N,lengths,hairs,maxMismatch}=g.userData
 lateGeos.push(g)
 const x=g.attributes.position.array
 assert.ok(maxMismatch<.002)
 for(let k=0;k<hairs;k++){
   const p=production(lateOpts,h,k)
   if(h._mat.held[k]<.7*p.activeMm||lengths[k]<120)continue
   for(let i=Math.ceil(N*.38);i<=N;i+=3){
     const j=6*(k*(N+1)+i)
     let d=Infinity
     for(const a of h.line)d=Math.min(d,(x[j]-a[0])**2+(x[j+1]-a[1])**2+(x[j+2]-a[2])**2)
     worst=Math.max(worst,Math.sqrt(d))
   }
   checked++
 }
}
assert.ok(checked>100&&worst<12,'Excessive excursion of captured fibres, mm '+worst)
console.log('Local contour restoration on bent supports passed.',{checked,worst})

// Compare actual, uninflated tapered-segment contacts after the 547 → 548
// step against the earlier two-sweep residual in the same case.
const previousDay={...base,ageDays:547}
const from=pair(previousDay.ageDays).map(h=>frame(h,previousDay,geometryFor(h,previousDay,true)))
const to=lateSections.map((h,i)=>frame(h,lateOpts,lateGeos[i],true))
const continued=advance(from,to),a=continued.stats
assert.equal(a.carried+a.renewed,1404)
assert.equal(a.renewed,1)
assert.equal(a.status,'unresolved')
assert.equal(a.sweeps+1,a.residuals.length)
assert.ok(a.sweeps>2&&a.frictionSteps>0)
assert.ok(a.remaining.sumSquaredMm2<a.residuals[2].sumSquaredMm2*.05)
assert.ok(a.remaining.peakMm<a.residuals[2].peakMm*.25)
assert.ok(a.sampleScalpResidualMm<.002)
for(const [i,g] of lateGeos.entries())assert.ok(install(g,lateSections[i],lateOpts,continued.positions[i])<.002)
const check=scanContacts(lateSections,lateGeos)
assert.equal(check.pairs.length,a.remaining.pairs)
assert.equal(check.edgeContacts,a.remaining.edges)
close(check.pairs.at(-1)?.overlapMm||0,a.remaining.peakMm)
console.log('Day 547 to 548 contact audit passed.',{sweeps:a.sweeps,stop:a.stop,status:a.status,remaining:a.remaining})
