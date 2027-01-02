// From LocLabHair with Node 24. This uses a two-hair fixture for the
// pull checks and the real generated crown for the end-to-end report.
const assert=require('node:assert/strict')
const {Vector3}=require('three')
const {scanContacts,addScan}=require('./contacts.js')
const {pull,extractPair}=require('./pull.js')
const {caseKey}=require('./session.js')
const {abs,hypot}=Math
const gap=(x,y)=>hypot(...x.map((v,i)=>v-y[i]))
const lerp=(x,y,t)=>x.map((v,i)=>v+t*(y[i]-v))
function at(h,points=h.points){return lerp(points[h.edge],points[h.edge+1],h.fraction)}
function ribbon(lines,r=.05){
 const N=lines[0].length-1,hairs=lines.length
 const position=[],flow=[]
 for(const line of lines)line.forEach((p,k)=>{
   const w=Array.isArray(r)?r[k]:r
   position.push(...p,...p);flow.push(1,0,0,-w,1,0,0,w)
 })
 return {userData:{N,hairs},attributes:{position:{array:Float64Array.from(position)},flow:{array:Float64Array.from(flow)}}}
}
const owners=[{id:'a',p:[-2,0,0],seed:101},{id:'b',p:[2,0,0],seed:102}]
const cross=z=>[ribbon([[[-2,0,0],[2,0,0]]]),ribbon([[[0,-2,z],[0,2,z]]])]
const none=scanContacts(owners,cross(.101))
assert.equal(none.pairs.length,0)
assert.equal(none.status,'unresolved')
const touch=scanContacts(owners,cross(.1))
assert.equal(touch.pairs.length,1)
assert.equal(touch.edgeContacts,1)
assert.equal(touch.pairs[0].alpha,.5)
assert.equal(touch.pairs[0].beta,.5)
assert.equal(touch.pairs[0].overlapMm,0)
assert.throws(()=>scanContacts([owners[0],owners[0]],cross(.1)))
assert.throws(()=>extractPair(owners,cross(.101),touch.pairs[0]))
// A growing radius creates contact away from the centreline minimum.
const ramp=[ribbon([[[0,0,0],[1,0,0]]],[.01,.81]),ribbon([[[.1,-1,.2],[.1,1,.2]]],.05)]
const tapered=scanContacts(owners,ramp)
assert.equal(tapered.pairs.length,1)
assert(tapered.pairs[0].alpha>.2)
const flat=[ribbon([[[0,0,0],[1,0,0]]],.09),ramp[1]]
assert.equal(scanContacts(owners,flat).pairs.length,0)
// Check the broad phase independently against all segment pairs for
// deterministic constant-radius fixtures. Minimize each centreline distance
// by ternary search on one segment and projection on the other.
function closest(a,b,c,d){
 const p=new Vector3(...a),u=new Vector3(...b).sub(p),q=new Vector3(...c),v=new Vector3(...d).sub(q)
 function distance(t){
   const z=p.clone().addScaledVector(u,t).sub(q)
   return z.addScaledVector(v,-Math.max(0,Math.min(1,z.dot(v)/(v.lengthSq()||1)))).length()
 }
 let l=0,h=1
 for(let i=0;i<72;i++){
   const a=(2*l+h)/3,b=(l+2*h)/3
   if(distance(a)<distance(b))h=b
   else l=a
 }
 return distance((l+h)/2)
}
let seed=111
function random(){seed=(1664525*seed+1013904223)>>>0;return seed/2147483648-1}
function paths(n){return Array.from({length:n},()=>Array.from({length:6},()=>[random(),random(),random()]))}
const left=paths(9),right=paths(10),expected=new Map()
for(const [i,a] of left.entries())for(const [j,b] of right.entries()){
 let count=0
 for(let k=0;k<5;k++)for(let l=0;l<5;l++)if(closest(a[k],a[k+1],b[l],b[l+1])<=.1)count++
 if(count)expected.set(i+'/'+j,count)
}
const found=scanContacts(owners,[ribbon(left),ribbon(right)])
assert.deepEqual(new Map(found.pairs.map(h=>[h.serialA+'/'+h.serialB,h.edgeContacts])),expected)
const history=[]
assert.equal(addScan(history,0,touch).repeated,0)
assert.equal(addScan(history,0,touch).repeated,0)
assert.equal(history.length,1)
assert.equal(addScan(history,1,touch).repeated,1)
assert.equal(addScan(history,3,none).absent,1)
assert.equal(addScan(history,7,touch).repeated,0)
assert.equal(addScan(history,2,touch).repeated,0)
assert.equal(history.length,1)
const key=(day,setting=6,edits={})=>caseKey({s:{ageDays:day,mixMm:setting},pair:owners,edits})
assert.equal(key(0),key(7))
assert.notEqual(key(7),key(7,9))
assert.notEqual(key(7),key(7,6,{a:{rate:0}}))

function inspectTrial(input,result){
 assert.equal(result.status,'unresolved')
 for(const frame of [result.isolated,result.held,result.end]){
   for(let k=0;k<2;k++){
     const {points,mark}=frame.hairs[k],original=input[k].points
     assert.deepEqual(points[0],original[0])
     assert.equal(points.length,original.length)
     for(let i=1;i<points.length;i++)
       assert(abs(gap(points[i],points[i-1])-gap(original[i],original[i-1]))<1e-10)
     assert(gap(mark,at(input[k],points))<1e-11)
   }
 }
 const other=1-result.side
 assert(gap(result.isolated.hairs[other].mark,at(input[other]))<1e-10)
 const displacements=result.held.hairs.map((h,i)=>h.mark.map((x,j)=>x-at(input[i])[j]))
 assert(gap(...displacements)<1e-8)
 assert(result.held.reactionMagnitude<=result.limit+1e-9)
}
function cases(input){
 const snapshot=JSON.stringify(input)
 const hold=pull(input),reverse=pull(input,{side:1}),off=pull(input,{limit:0})
 const slip=pull(input,{limit:.002}),idle=pull(input,{load:0})
 for(const result of [hold,reverse,off,slip,idle])inspectTrial(input,result)
 assert.equal(hold.state,'held')
 assert(hold.resistanceMm>0&&hold.end.neighbourMotionMm>0)
 assert.equal(reverse.state,'held')
 assert(reverse.resistanceMm>0&&reverse.end.neighbourMotionMm>0)
 assert.equal(off.state,'off')
 assert.deepEqual(off.end,hold.isolated)
 assert.equal(slip.state,'slipped')
 assert(slip.held.neighbourMotionMm>0&&slip.held.load<slip.load)
 assert.deepEqual(slip.end,hold.isolated)
 assert.equal(idle.state,'idle')
 assert(abs(idle.end.driverAlongPullMm)<1e-10&&idle.end.neighbourMotionMm<1e-10)
 assert.equal(JSON.stringify(input),snapshot)
 return {driver:input[0].id,neighbour:input[1].id,load:hold.load,limit:hold.limit,isolatedMm:hold.isolated.driverAlongPullMm,
   coupledMm:hold.end.driverAlongPullMm,neighbourMotionMm:hold.end.neighbourMotionMm,resistanceMm:hold.resistanceMm,
   reaction:hold.held.reactionMagnitude,heldSiteErrorMm:hold.held.relativeMotionMm,
   peakEdgeLengthErrorMm:Math.max(...hold.end.hairs.map(h=>h.maxEdgeErrorMm)),
   slipLimit:slip.limit,breakLoad:slip.held.load,justBeforeSlipMm:slip.held.neighbourMotionMm,
   afterSlipMm:slip.end.neighbourMotionMm,status:slip.status}
}
const fixture=[ribbon([[[-.5,-1,0],[0,0,0],[-.4,1,.1]]]),ribbon([[[.5,-1,0],[0,0,.08],[.4,1,.1]]])]
const fixtureHit=scanContacts(owners,fixture)
assert.equal(fixtureHit.pairs.length,1)
const fixtureInput=extractPair(owners,fixture,fixtureHit.pairs[0])
cases(fixtureInput)
const separated=structuredClone(fixtureInput)
separated[1].points.forEach(p=>p[2]+=1)
assert.throws(()=>pull(separated))
assert.throws(()=>pull(fixtureInput,{load:NaN}))
assert.throws(()=>pull(fixtureInput,{limit:-1}))
console.log('Parting checks passed. Compared 2,250 edge pairs to an independent distance search.')

// Material observations are independent of the current contact list. Advect
// a known crossing with unequal production, through a missing scan and a
// different sample count. The expected positions follow from straight lines.
const {scanMaterial,materialPaths}=require('./material.js')
const {seedGrips,trackGrips}=require('./bridges.js')
const {solveBundle}=require('./network.js')
const {production}=require('../follicles.js')
const trial=(ageDays,geometry,pair=owners,settings={})=>({
 s:{ageDays,rate:0,serviceDay:-1,separationDay:-1,capture:.75,...settings},geometry,pair,edits:{}
})
const timed=owners.map((o,i)=>({...o,history:{rate:i?.5:.25}}))
const initial=trial(89,cross(.05),timed)
const day89=scanMaterial(initial)
assert.equal(day89.material.sites.length,1)
const first=day89.material.sites[0],saved=JSON.stringify(first)
assert.equal(first.A.arcMm,2);assert.equal(first.B.arcMm,2)
assert.equal(first.A.produced,22.25);assert.equal(first.B.produced,44.5)
assert.equal(first.id,day89.scan.pairs[0].siteId)
const changed=[ribbon([[[-2,0,0],[-1.75,0,0],[.12,0,0],[2,0,0]]]),
 ribbon([[[0,-2,.35],[0,.4,.35],[0,2,.35]]])]
const separatedDay=trial(90,changed,timed,{serviceDay:90,separationDay:90,capture:.95})
assert.equal(caseKey(initial),caseKey(separatedDay))
assert.notEqual(caseKey(initial),caseKey(trial(90,changed,timed,{cycling:true})))
const day90=scanMaterial(separatedDay,day89.material)
assert.equal(day90.scan.pairs.length,0)
const retained=day90.material.sites[0],now=retained.current
assert.equal(now.state,'apart')
assert.equal(retained.status,'unresolved')
assert.equal(now.A.edge,2);assert.equal(now.B.edge,1)
assert(gap(now.A.at,[.25,0,0])<1e-12)
assert(gap(now.B.at,[0,.5,.35])<1e-12)
assert(abs(now.gapMm-(hypot(.25,.5,.35)-.1))<1e-12)
assert.deepEqual(materialPaths(separatedDay,retained).map(p=>p.at),[now.A.at,now.B.at])
assert.equal(day90.material.scans[1].serviceDay,90)
assert.equal(day90.material.scans[1].separationDay,90)
const day91=scanMaterial(trial(91,cross(.01),timed),day90.material)
assert.equal(day91.scan.pairs.length,1)
assert.deepEqual(day91.material.counts,{touching:1,apart:1,outside:0,shed:0})
assert.equal(day91.material.sites[0].current.A.arcMm,2.5)
assert.equal(day91.material.sites[0].current.B.arcMm,3)
assert.equal(day91.scan.pairs[0].siteId,2) // same pores, different material
assert.equal(JSON.stringify(first),saved)
assert.throws(()=>scanMaterial(initial,day91.material),/earlier date/)
const outside=scanMaterial(trial(365,cross(.4),timed),day91.material).material
assert.equal(outside.counts.outside,2)
assert.equal(outside.sites[0].current.A.arcMm,71)
assert.equal(outside.sites[0].current.gapMm,null)
const recovered=scanMaterial(trial(366,[ribbon([[[-2,0,0],[100,0,0]]]),
 ribbon([[[0,-2,1],[0,200,1]]])],timed),outside).material
assert.equal(recovered.counts.apart,2)
assert.deepEqual(recovered.sites[0].changes.map(c=>c.state),['touching','apart','outside','apart'])
assert.equal(recovered.sites[0].current.A.arcMm,71.25)
assert.equal(recovered.sites[0].current.B.arcMm,140.5)

// An original tip can differ slightly in a regenerated Float32 buffer.
const tipPair=[ribbon([[[-2,0,0],[0,0,0]]]),cross(.01)[1]]
const tip=scanMaterial(trial(0,tipPair))
tipPair[0].attributes.position.array=Float32Array.from([-2,0,0,-2,0,0,-.000003,0,0,-.000003,0,0])
const sampledTip=scanMaterial(trial(1,tipPair),tip.material).material.sites[0].current
assert.equal(sampledTip.state,'touching')
assert(abs(sampledTip.A.tipClampMm-.000003)<1e-10)

// Three distinct intersections of the very same pair must survive reduction
// to one optional grip. Repeat measurements do not create duplicate sites.
const triple=[ribbon([[[-2,0,0],[2,0,0]]]),ribbon([[[-1,-1,0],[-1,1,0],[1,-1,0],[1,1,0]]])]
const three=scanMaterial(trial(7,triple))
assert.equal(three.scan.pairs.length,1)
assert.equal(three.scan.edgeContacts,3)
assert.deepEqual(three.material.sites.map(x=>x.A.arcMm).sort(),[1,2,3])
const repeated=scanMaterial(trial(7,triple),three.material)
assert.equal(repeated.material.sites.length,3)
assert.equal(repeated.material.scans.at(-1).added,0)
const displaced=[triple[0],ribbon([[[-1,-1,.4],[-1,1,.4],[1,-1,.4],[1,1,.4]]])]
const sameDay=scanMaterial(trial(7,displaced,owners,{separationDay:7}),repeated.material)
assert.equal(sameDay.material.counts.apart,3)
const rejoined=scanMaterial(trial(1500,triple),sameDay.material)
assert.equal(rejoined.material.sites.length,3)
assert.equal(rejoined.material.counts.touching,3)
assert.deepEqual(rejoined.material.sites[0].changes.map(c=>c.state),['touching','apart','touching'])
assert.equal(rejoined.material.status,'unresolved')

// Old material stays unresolved on turnover, even when the new strand at
// that pore is placed on exactly the same path. One pinned partner survives.
const renewalPair=owners.map((o,i)=>({...o,history:{rate:i?0:.256}}))
const renew=ageDays=>trial(ageDays,cross(.02),renewalPair,{cycling:true})
let turnover=0,p
do{
 p=production(renew(turnover).s,renewalPair[0],0)
 if(!p.generation)turnover=p.nextPhaseDay
}while(!p.generation)
assert.equal(p.activeMm,0)
const emptyPore=ribbon([[[0,0,0],[0,0,0]]],0)
const noFibre=scanContacts(owners,[emptyPore,cross(.02)[1]])
assert.equal(noFibre.edgeContacts,0)
assert.deepEqual(noFibre.emptyPores,[1,0])
assert.deepEqual(noFibre.hairs,[0,1])
assert.throws(()=>scanContacts(owners,[ribbon([[[0,0,0],[0,0,1]]],0),cross(.02)[1]]),/width/)
const before=renew(turnover-1),old=scanMaterial(before)
const grips=seedGrips(before,old.scan)
assert.equal(grips.length,1)
const atShed=scanMaterial(renew(turnover),old.material)
assert.equal(atShed.scan.pairs.length,0)
assert.equal(atShed.material.counts.shed,1)
const after=renew(turnover+1)
const replacement=scanMaterial(after,atShed.material)
assert.equal(replacement.scan.pairs.length,1)
assert.equal(replacement.material.sites.length,2)
const [lost,fresh]=replacement.material.sites
assert.equal(lost.current.A.state,'shed')
assert.equal(lost.current.gapMm,null)
assert.equal(lost.current.A.arcMm,null)
assert.equal(fresh.A.generation,1)
assert.equal(fresh.current.state,'touching')
assert.deepEqual(materialPaths(after,lost).map(p=>p.id),[lost.b])
const expired=trackGrips(after,grips)
assert.equal(expired.links.length,0)
assert.deepEqual(expired.shed,[grips[0].id])
assert.deepEqual(expired.departed,expired.shed)
const next=scanMaterial(renew(turnover+9),replacement.material)
const growth=production(renew(turnover+9).s,renewalPair[0],0).activeMm-
 production(after.s,renewalPair[0],0).activeMm
assert(abs(next.material.sites[1].current.A.arcMm-2-growth)<1e-10)
assert.equal(next.material.sites[1].current.B.arcMm,2)
assert.equal(next.material.sites[0].current.state,'shed')

// A tracked observation applies no constraint. A separately imposed grip
// uses the same remapped marks, slips and can be removed without loss of data.
const imposed=seedGrips(initial,day89.scan)
const tracked=trackGrips(separatedDay,imposed)
const link=tracked.links[0]
assert.equal(link.edgeA,now.A.edge);assert.equal(link.alpha,now.A.fraction)
assert.equal(link.edgeB,now.B.edge);assert.equal(link.beta,now.B.fraction)
const released=solveBundle(tracked.hairs,tracked.links,{limit:.0001})
assert.deepEqual(released.slipped,[link.id])
assert.equal(released.links[0].reactionMagnitude,0)
assert.equal(trackGrips(separatedDay,imposed.filter(g=>!released.slipped.includes(g.id))).links.length,0)
assert.equal(retained.current.state,'apart')
// Where they were stuck together nothing pulls at the grips yet. So they hold, unless they hold up to 0.
const unloaded=trackGrips(initial,imposed)
assert.deepEqual(solveBundle(unloaded.hairs,unloaded.links,{limit:.0001}).slipped,[])
assert.deepEqual(solveBundle(unloaded.hairs,unloaded.links,{limit:0}).slipped,imposed.map(g=>g.id))
console.log('Tracked independent material marks, resampling, care edits, gaps, turnover and grip slip.')

// Rebuild the actual selected sections in both studios. The optional longer
// run also exercises the full inventory and care edits at the same date.
require('../../sim-engine.js')
const {makePairInventory,makeInventory}=require('../design.js')
const {geometryFor}=require('../individual.js')
const example=require('../../examples/crown90.json')
const extended=process.argv.includes('--extended')
const schedule=extended?[[7],[89],[90],[91],[180],[180,180,180],[365]]:[[89],[90],[91]]
for(const patch of extended?[true,false]:[true]){
 let material,signature
 for(const [ageDays,serviceDay=-1,separationDay=-1] of schedule){
   const s={...example.settings,fieldGrowth:true,coherentRoots:true,cycling:true,wearDays:7,mixMm:6,
     cross:false,patch,ageDays,serviceDay,separationDay}
   const inv=(patch?makePairInventory:makeInventory)(globalThis.LabEngine,s,{})
   const pair=example.pair.map(id=>inv.find(h=>h.id===id))
   const geometry=pair.map(h=>geometryFor(h,s,patch))
   const pose={s,pair,geometry,edits:{}}
   signature??=caseKey(pose)
   assert.equal(caseKey(pose),signature)
   const start=performance.now()
   const result=scanMaterial(pose,material)
   const ms=Math.round(performance.now()-start)
   const sites=result.material.sites
   assert(sites.length>0)
   assert.equal(Object.values(result.material.counts).reduce((a,b)=>a+b),sites.length)
   for(const hit of result.scan.pairs){
     const site=sites[hit.siteId-1]
     assert.equal(site.a,hit.a);assert.equal(site.b,hit.b)
     assert.equal(site.current.state,'touching')
   }
   // Reconstruct each position independently from its new buffer. No old
   // sample indices, fractions or section-mean rates enter the calculation.
   for(const old of material?.sites??[]){
     const site=sites[old.id-1]
     assert.equal(site.status,'unresolved')
     let distance=0
     for(const [side,mark] of ['A','B'].entries()){
       assert.deepEqual(site[mark],old[mark])
       const serial=side?old.serialB:old.serialA
       const live=production(s,pair[side],serial),m=site.current[mark]
       if(live.generation!==old[mark].generation){assert.equal(m.state,'shed');continue}
       const goal=old[mark].arcMm+(live.produced-old[mark].produced)
       assert(abs(m.arcMm-goal)<1e-10)
       const g=geometry[side],p=g.attributes.position.array
       let j=serial*(g.userData.N+1)*6
       distance=0
       for(let k=0;k<g.userData.N;k++,j+=6){
         const length=hypot(p[j+6]-p[j],p[j+7]-p[j+1],p[j+8]-p[j+2])
         if(distance+length>=goal&&length>0){
           const at=lerp([...p.slice(j,j+3)],[...p.slice(j+6,j+9)],(goal-distance)/length)
           assert(gap(m.at,at)<1e-7)
           break
         }
         distance+=length
       }
     }
     const {A,B,gapMm}=site.current
     if(gapMm!=null)assert(abs(gapMm-(gap(A.at,B.at)-A.radiusMm-B.radiusMm))<1e-10)
   }
   material=result.material
   console.log(JSON.stringify({patch,ms,...material.scans.at(-1)}))
   geometry.forEach(g=>g.dispose())
 }
 assert(material.counts.apart>0)
}
