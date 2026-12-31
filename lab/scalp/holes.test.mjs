// Test of the holes that belong to the head (holeRecords, countHoles in follicle.js). Run: node --test lab/scalp/holes.test.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {partition} from '../grid.js'
import {areas} from '../hair/variables.js'
import {countHoles,holeRecords,unitField,unitsInside} from './follicle.js'
import {layoutAt,scalpPoint} from './regions.js'
const {abs,hypot}=Math
const density=175,at=(box,more={})=>holeRecords({slot:{box},density,...more}),inside=(box,u,v)=>u>=box[0]-abs(box[2])/2&&u<box[0]+abs(box[2])/2&&v>=box[1]-box[3]/2&&v<box[1]+box[3]/2
/** Area of a piece of scalp [cm2], from small flat squares. */
const areaOf=([u,v,w,h],n=24)=>{let sum=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++){const p=(a,b)=>scalpPoint(u-abs(w)/2+abs(w)*(i+a)/n,v-h/2+h*(j+b)/n),o=p(0,0),x=p(1,0).map((q,k)=>q-o[k]),y=p(0,1).map((q,k)=>q-o[k]);sum+=hypot(x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0])}return sum/100}

test('two pieces of scalp over the same place have the same holes there, number for number',()=>{
 const field=unitField({}),one=[.05,.3,.22,.2],two=[.13,.36,-.25,.24]
 for(const more of [{},{refine:true,day:40,settings:{follicleTurn:1.2,hairSpread:.2}}]){
  const a=at(one,more),b=at(two,more),by=new Map(Array.from(b.hole,(hole,k)=>[hole,k]));let common=0
  for(let k=0;k<a.count;k++){
   const j=by.get(a.hole[k]),unit=a.unit[k];assert.equal(j!==undefined,inside(two,field.u[unit],field.v[unit]),'a hole is in a piece when the middle of its group is')
   if(j===undefined)continue
   common++;for(const [key,x] of Object.entries(a))if(ArrayBuffer.isView(x)&&key!=='clump'){const n=x.length/a.count;for(let c=0;c<n;c++)assert(Object.is(x[n*k+c],b[key][n*j+c]),key)}
  }
  assert(common>400,'only '+common+' holes in common')
  assert.equal(new Set(a.hole).size,a.count);assert(a.hole.every((hole,k)=>hole>>6===a.unit[k]))
 }
})

test('a new parting moves the borders and leaves the holes where they are',()=>{
 const all=count=>partition({count,pattern:1,width:1,depth:1}).map(h=>at(h.box)),a=all(134),b=all(90),holes=list=>new Set(list.flatMap(r=>[...r.hole]))
 const A=holes(a),B=holes(b),sum=list=>list.reduce((s,r)=>s+r.count,0)
 assert.equal(A.size,sum(a),'no hole belongs to two sections');assert.equal(B.size,sum(b))
 const only=[...A].filter(hole=>!B.has(hole)).length+[...B].filter(hole=>!A.has(hole)).length;assert(only<.02*A.size,only+' holes are only in one of the two partings, at the outer edge')
})

test('as many holes as the setting says, more at the crown and fewer at the temple',()=>{
 const cells=partition({count:134,pattern:1,width:1,depth:1}),holes=cells.reduce((s,h)=>s+countHoles({box:h.box,density}),0),area=cells.reduce((s,h)=>s+areaOf(h.box),0)
 // The setting is the mean of crown, back and temple. The whole head has 5 % more, and the front edge has single hairs only.
 assert(abs(holes/area/density-1.04)<.03,`${(holes/area).toFixed(0)} holes per cm2 for a setting of ${density}`)
 for(const [name,u,v] of [['crown',0,.4],['back',0,1.35],['temple',1.02,-.72]]){const box=[u,v,.3,.3],got=countHoles({box,density})/areaOf(box)/density;assert(abs(got-areas[name].density)<.09,`${name}: ${got.toFixed(2)} instead of ${areas[name].density}`)}
 assert.equal(countHoles({box:cells[7].box,density}),at(cells[7].box).count)
})

test('groups have the sizes that were counted, single hairs at the front edge, and none on a sparse head',()=>{
 const sizes=(density,box=[.3,.4,.8,.8])=>{const r=holeRecords({slot:{box},density}),n=new Map();for(const unit of r.unit)n.set(unit,(n.get(unit)??0)+1);const out=[r.empty,0,0,0,0,0];for(const x of n.values())out[x]++;return out}
 // 04-U21: 18, 41, 29, 9 and 3 % with a mean of 2.4 hairs per group. The crown has 81 groups per cm2 and 1.25 times the density.
 const counted=sizes(2.4*81/1.25*1.02),n=counted.reduce((a,x)=>a+x,0),shares=counted.map(x=>100*x/n);[0,18,41,29,9,3].forEach((x,k)=>assert(abs(shares[k]-x)<6,`${k} hairs: ${shares[k].toFixed(0)} % instead of ${x} %`))
 const sparse=sizes(40),groups=sparse.reduce((a,x)=>a+x,0);assert(sparse[0]>.2*groups&&sparse[2]===0,'a head with fewer hairs than groups')
 const front=at([0,-1.09,.3,.03]);assert(front.count>0);const field=unitField({});for(let k=0;k<front.count;k++)if(layoutAt(field.u[front.unit[k]],field.v[front.unit[k]]).edge===0)assert.equal(front.hole[k]&63,0,'a group on the front edge has one hair')
 assert.equal(at([0,.3,1e-4,1e-4]).count,0,'a piece without a group has no hair')
})

test('phases come from the clock by the place of a hair in the piece',()=>{
 const box=[.05,.3,.1,.1],r=at(box,{phaseOf:k=>k%2?{phase:3,settled:true}:'anagen'});assert(r.phase.every((x,k)=>x===(k%2?3:0)))
 assert(r.count===at(box).count&&unitsInside(unitField({}),box).length>50)
})
