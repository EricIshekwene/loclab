// From LocLabHair with Node 24. This uses a two-hair fixture for the
// pull checks and the real generated crown for the end-to-end report.
const assert=require('node:assert/strict')
const {Vector3}=require('three')
const {scanContacts,addScan}=require('./contacts.js')
const {pull,extractPair}=require('./pull.js')
const {caseKey}=require('./view.js')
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
