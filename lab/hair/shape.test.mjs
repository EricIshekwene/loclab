import test from 'node:test'
import assert from 'node:assert/strict'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {hairBase} from '../settings.js'
import {footprint} from '../follicles.js'
import {grownTo,guideFor,hairsAlong} from './grown.js'
import {insideFor} from './inside.js'
import {valuesOf} from './settings.js'
import {pieceAt} from './shape.js'
import {surfaceOfGrown} from './surface.js'

const engine=await loadEngine(),days=[0,30,150,430],made=new Map()
/** The first loc of the view with two locs on a day, as the app makes it. */
const locOn=day=>{if(!made.has(day))made.set(day,(async()=>{const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:day}),s=sim.settings,h=sim.strands[0],block=await insideFor(valuesOf(s));return {s,h,block,count:footprint(h,s).hairs}})());return made.get(day)}

test('every hair of the books is drawn once, from its own hole, and as long as it is',async()=>{
 for(const day of days){
  const {s,h,block,count}=await locOn(day),{loc,records}=grownTo(h,s,count),seen=new Set(),roots=[];let standing=0,fallen=0,true1=0,drawn=0,far=0
  hairsAlong(h,s,count,{block,every:.4},x=>{
   const name=x.hole+'/'+x.generation;assert.ok(!seen.has(name),`day ${day}: hair ${name} comes twice`);seen.add(name);x.standing?standing++:fallen++
   let long=0,most=0;const step=x.mm/(x.count-1);for(let i=0;i<3*x.count;i++)assert.ok(Number.isFinite(x.points[i]),`day ${day}: hair ${name}`)
   for(let i=1;i<x.count;i++){const d=Math.hypot(x.points[3*i]-x.points[3*i-3],x.points[3*i+1]-x.points[3*i-2],x.points[3*i+2]-x.points[3*i-1]);long+=d;most=Math.max(most,d)}
   true1+=x.mm;drawn+=long;if(most>1.5*step)far++
   if(x.standing&&x.mm>10){const n=Math.round(10/step);let first=0;for(let i=1;i<=n;i++)first+=Math.hypot(x.points[3*i]-x.points[3*i-3],x.points[3*i+1]-x.points[3*i-2],x.points[3*i+2]-x.points[3*i-1]);roots.push(first/(n*step))}
   if(x.standing)assert.ok(Math.hypot(...[0,1,2].map(c=>x.points[c]-records.position[3*x.hole+c]))<1e-3,`day ${day}: hair ${name} does not begin at its hole`)
  })
  const c=loc.counts(),short=c.standing+c.held-standing-fallen;assert.ok(short>=0&&short<=.05*(c.standing+c.held)+2,`day ${day}: ${short} hairs are missing, only stubble below half a millimetre may be`)
  assert.ok(drawn/true1>.97&&drawn/true1<1.01,`day ${day}: drawn hair is ${(100*drawn/true1).toFixed(1)} % of the real length`);roots.sort((a,b)=>a-b);const at=p=>roots[Math.floor(p*(roots.length-1))];assert.ok(at(.05)>.9&&at(.5)>.95&&at(.95)<1.08,`day ${day}: the first 10 mm of the hairs are drawn ${[.05,.5,.95].map(p=>(100*at(p)).toFixed(0)).join(', ')} % as long as they are`);assert.ok(far<=.02*seen.size,`day ${day}: ${far} hairs with a step half as long again as the hair`)
 }
})
/** How sharply lines bend at their points [per mm], in order. */
const bendsOf=lines=>{const out=[];for(const {points:p,from,to} of lines)for(let i=from;i<to;i++){const d=[0,1,2].map(c=>p[3*i+c]-p[3*i-3+c]),e=[0,1,2].map(c=>p[3*i+3+c]-p[3*i+c]),l=Math.hypot(...d),m=Math.hypot(...e);if(l>0&&m>0)out.push(Math.acos(Math.max(-1,Math.min(1,(d[0]*e[0]+d[1]*e[1]+d[2]*e[2])/l/m)))*2/(l+m))}return out.sort((a,b)=>a-b)}
// Laid into the loc the wrong way round, the solved hairs were squeezed in one place and stretched in the next: every tenth point had a bend over 3.5 per mm, every hundredth one over 18.
test('inside a loc hairs bend as in the solved block, without corners',async()=>{
 const {s,h,block,count}=await locOn(430),lines=[];hairsAlong(h,s,count,{block,every:.25},x=>{let from=1;while(from<x.count-1&&x.places[from]<8)from++;lines.push({points:x.points.slice(0,3*x.count),from,to:x.count-1})})
 const b=block.at(-1),{about:a,ways}=b,w=ways.at(-1),solved=bendsOf(Array.from({length:a.rows},(_,r)=>{const points=new Float32Array(3*a.places);for(let i=0;i<a.places;i++)for(let c=0;c<3;c++)points[3*i+c]=w[3*(r*a.places+i)+c]+(c?0:i*a.step/a.along);return {points,from:1,to:a.places-1}}))
 const drawn=bendsOf(lines),at=(list,f)=>list[Math.floor(f*(list.length-1))],show=list=>[.5,.9,.99].map(f=>at(list,f).toFixed(2)).join(', ');assert.ok(drawn.length>1e5)
 assert.ok(at(drawn,.5)>.8*at(solved,.5)&&at(drawn,.5)<1.1*at(solved,.5)&&at(drawn,.9)<1.25*at(solved,.9)&&at(drawn,.99)<1.8*at(solved,.99),`bends per mm (half, 90 %, 99 % are below): drawn ${show(drawn)}, solved ${show(solved)}`)
})
test('the same head gives the same hairs again',async()=>{
 const {s,h,block,count}=await locOn(150),once=()=>{let sum=0;hairsAlong(h,s,count,{block,every:.5},x=>{for(let i=0;i<3*x.count;i++)sum=(sum*31+Math.round(x.points[i]*1e6))%4294967291});return sum};assert.equal(once(),once())
})
test('the first part of a hair alone lies where it lies in the whole hair',async()=>{
 const {s,h,block,count}=await locOn(150),whole=new Map();hairsAlong(h,s,count,{block,every:.4},x=>{if(x.standing)whole.set(x.hole,{points:x.points.slice(0,3*Math.min(x.count,14)),mm:x.mm,step:x.step})})
 let made=0;hairsAlong(h,s,count,{block,every:.4,want:()=>false,stubs:4.8},x=>{const w=whole.get(x.hole);made++;assert.ok(x.standing);assert.equal(x.mm,w.mm);assert.equal(x.step,w.step);assert.ok(x.whole||x.count<=15);for(let i=0;i<Math.min(x.count,12);i++)for(let c=0;c<3;c++)assert.ok(Math.abs(x.points[3*i+c]-w.points[3*i+c])<.45,`hair ${x.hole}, point ${i}: ${x.points[3*i+c]} and ${w.points[3*i+c]}`)});assert.equal(made,whole.size)
})
test('length, width and hair area for the motion engine are those of the loc',async()=>{
 for(const day of days){
  const {s,h,count}=await locOn(day),g=guideFor(h,s,count),{shape,loc}=grownTo(h,s,count),step=g.length/(g.radii.length-1);assert.equal(g.area.length,g.radii.length);assert.equal(g.holds.length,g.radii.length);assert.equal(g.packing.length,g.radii.length)
  for(const name of ['area','packing','holds'])assert.deepEqual(h.inside[name],g[name],'the strand of the motion engine carries '+name);assert.equal(h.radii.length,h.line.length);assert.equal(h.inside.area.length,h.radii.length)
  let sum=0,all=0;for(let i=1;i<g.area.length;i++)sum+=.5*(g.area[i]+g.area[i-1])*step;for(let i=0;i<shape.n;i++)if(shape.s[i]>shape.s[i+1])all+=loc.volume[i]*(shape.s[i]-shape.s[i+1])*shape.cont[i]/2
  assert.ok(Math.abs(sum/all-1)<.12,`day ${day}: ${sum.toFixed(1)} mm3 along the guide, ${all.toFixed(1)} in the loc`);for(const r of g.radii)assert.ok(r>0&&r<20)
 }
})
test('a place along the loc is found again',async()=>{
 const {s,h,count}=await locOn(150),{shape:S}=grownTo(h,s,count);for(let i=0;i<S.n;i++)if(S.s[i]-S.s[i+1]>1e-6){const [k,f]=pieceAt(S,S.s[i+1]+.25*(S.s[i]-S.s[i+1]));assert.equal(k,i);assert.ok(Math.abs(f-.75)<1e-9)}
 assert.deepEqual(pieceAt(S,1e9),[0,0]);assert.deepEqual(pieceAt(S,-1e9),[S.n-1,1])
})
test('free stretches lie outside the body, in order from the root, and what they say about the hair adds up',async()=>{
 for(const day of days){
  const {s,h}=await locOn(day),F=surfaceOfGrown(h,s),m=F.from.length,step=k=>F.long[F.hair[k]]/(F.starts[F.hair[k]+1]-F.starts[F.hair[k]]-1);assert.ok(m>20,`day ${day}: only ${m} stretches`) // a fresh coil shows few, a loc of a year thousands
  for(const list of [F.to,F.hair,F.open,F.fromRoot,F.middle])assert.equal(list.length,m);for(const list of [F.numbers,F.hole,F.generation,F.width,F.rooted,F.long])assert.equal(list.length,F.kinds.length);assert.equal(F.starts.length,F.kinds.length+1);assert.equal(F.points.length,3*F.joint.length)
  for(let k=0;k<m;k++){
   const id=F.hair[k];assert.ok(F.from[k]>=F.starts[id]&&F.to[k]<F.starts[id+1]&&F.to[k]>F.from[k]);assert.ok(Math.abs(F.fromRoot[k]-(F.from[k]-F.starts[id])*step(k))<1e-3)
   if(k&&F.hair[k-1]===id)assert.ok(F.from[k]>=F.to[k-1]-1,'stretches of a hair overlap');assert.ok(F.buried[2*k]>=0&&F.buried[2*k+1]>=0&&F.fromRoot[k]+(F.to[k]-F.from[k])*step(k)+F.buried[2*k+1]<=F.long[id]+1e-3)
   if(F.rooted[id])assert.equal(F.numbers[id],F.hole[id]);assert.equal(F.kinds[id],F.rooted[id]?1:2)
   for(let i=F.from[k];i<=F.to[k];i++){const p=[0,1,2].map(c=>F.points[3*i+c]),b=F.ball.subarray(4*k,4*k+4);assert.ok(Math.hypot(p[0]-b[0],p[1]-b[1],p[2]-b[2])<=b[3]+1e-3)}
  }
 }
})
