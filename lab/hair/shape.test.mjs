import test from 'node:test'
import assert from 'node:assert/strict'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {hairBase} from '../settings.js'
import {footprint} from '../follicles.js'
import {grownTo,guideFor,hairsAlong,poseOf} from './grown.js'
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
   // Of a hair that broke each part is drawn.
   const name=x.hole+'/'+x.generation+'/'+x.part;assert.ok(!seen.has(name),`day ${day}: hair ${name} comes twice`);seen.add(name);x.standing?standing++:fallen++
   let long=0,most=0;const step=x.mm/(x.count-1);for(let i=0;i<3*x.count;i++)assert.ok(Number.isFinite(x.points[i]),`day ${day}: hair ${name}`)
   for(let i=1;i<x.count;i++){const d=Math.hypot(x.points[3*i]-x.points[3*i-3],x.points[3*i+1]-x.points[3*i-2],x.points[3*i+2]-x.points[3*i-1]);long+=d;most=Math.max(most,d)}
   true1+=x.mm;drawn+=long;if(most>1.5*step)far++
   if(x.standing&&x.mm>10){const n=Math.round(10/step);let first=0;for(let i=1;i<=n;i++)first+=Math.hypot(x.points[3*i]-x.points[3*i-3],x.points[3*i+1]-x.points[3*i-2],x.points[3*i+2]-x.points[3*i-1]);roots.push(first/(n*step))}
   if(x.standing)assert.ok(Math.hypot(...[0,1,2].map(c=>x.points[c]-records.position[3*x.hole+c]))<1e-3,`day ${day}: hair ${name} does not begin at its hole`)
  })
  const c=loc.counts(),all=c.standing+c.held+c.parts,short=all-standing-fallen;assert.ok(short>=0&&short<=.05*all+2,`day ${day}: ${short} hairs are missing, only stubble below half a millimetre may be`)
  assert.ok(drawn/true1>.97&&drawn/true1<1.01,`day ${day}: drawn hair is ${(100*drawn/true1).toFixed(1)} % of the real length`);roots.sort((a,b)=>a-b);const at=p=>roots[Math.floor(p*(roots.length-1))];assert.ok(at(.05)>.9&&at(.5)>.95&&at(.95)<1.08,`day ${day}: the first 10 mm of the hairs are drawn ${[.05,.5,.95].map(p=>(100*at(p)).toFixed(0)).join(', ')} % as long as they are`);assert.ok(far<=.02*seen.size,`day ${day}: ${far} hairs with a step half as long again as the hair`)
 }
})
/** How sharply lines bend at their points [per mm], in order. */
const bendsOf=lines=>{const out=[];for(const {points:p,from,to} of lines)for(let i=from;i<to;i++){const d=[0,1,2].map(c=>p[3*i+c]-p[3*i-3+c]),e=[0,1,2].map(c=>p[3*i+3+c]-p[3*i+c]),l=Math.hypot(...d),m=Math.hypot(...e);if(l>0&&m>0)out.push(Math.acos(Math.max(-1,Math.min(1,(d[0]*e[0]+d[1]*e[1]+d[2]*e[2])/l/m)))*2/(l+m))}return out.sort((a,b)=>a-b)}
// Laid into the loc the wrong way round, the solved hairs were squeezed in one place and stretched in the next: every tenth point had a bend over 3.5 per mm, every hundredth one over 18.
test('inside a loc hairs bend as in the solved block, without corners',async()=>{
 const {s,h,block,count}=await locOn(430),lines=[];hairsAlong(h,s,count,{block,every:.25},x=>{let from=1;while(from<x.count-1&&x.places[from]<8)from++;lines.push({points:x.points.slice(0,3*x.count),from,to:x.count-1})})
 const solved=bendsOf(block.flatMap(({about:a,ways})=>{const w=ways.at(-1);return Array.from({length:a.rows},(_,r)=>{const points=new Float32Array(3*a.places);for(let i=0;i<a.places;i++)for(let c=0;c<3;c++)points[3*i+c]=w[3*(r*a.places+i)+c]+(c?0:i*a.step/a.along);return {points,from:1,to:a.places-1}})}))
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
  for(const name of ['area','packing','holds','mass','bend']){assert.deepEqual(h.inside[name],g[name],'the strand of the motion engine carries '+name);assert.equal(g[name].length,g.radii.length)}assert.equal(h.radii.length,h.line.length);assert.equal(h.inside.area.length,h.radii.length)
  let sum=0,all=0;for(let i=1;i<g.area.length;i++)sum+=.5*(g.area[i]+g.area[i-1])*step;for(let i=0;i<shape.n;i++)if(shape.s[i]>shape.s[i+1])all+=loc.volume[i]*(shape.s[i]-shape.s[i+1])*shape.cont[i]/2
  assert.ok(Math.abs(sum/all-1)<.12,`day ${day}: ${sum.toFixed(1)} mm3 along the guide, ${all.toFixed(1)} in the loc`);
  const last=g.mass.length-1,grams=g.mass.reduce((a,m,i)=>a+m*step*(i&&i<last?1:.5),0);assert.ok(Math.abs(grams/loc.counts().grams-1)<1e-9,`day ${day}: ${grams} g along the guide, ${loc.counts().grams} in the loc`);for(const b of g.bend)assert.ok(b>0&&b<1e3)
  for(const r of g.radii)assert.ok(r>0&&r<20)
 }
})
test('a place along the loc is found again',async()=>{
 const {s,h,count}=await locOn(150),{shape:S}=grownTo(h,s,count);for(let i=0;i<S.n;i++)if(S.s[i]-S.s[i+1]>1e-6){const [k,f]=pieceAt(S,S.s[i+1]+.25*(S.s[i]-S.s[i+1]));assert.equal(k,i);assert.ok(Math.abs(f-.75)<1e-9)}
 assert.deepEqual(pieceAt(S,1e9),[0,0]);assert.deepEqual(pieceAt(S,-1e9),[S.n-1,1])
})
test('free stretches lie outside the body, in order from the root, and what they say about the hair adds up',async()=>{
 for(const day of days){
  const {s,h}=await locOn(day),F=surfaceOfGrown(h,s),m=F.from.length,step=k=>F.long[F.hair[k]]/(F.starts[F.hair[k]+1]-F.starts[F.hair[k]]-1);assert.ok(m>20,`day ${day}: only ${m} stretches`) // a fresh coil shows few, a loc of a year thousands
  for(const list of [F.to,F.hair,F.open,F.fromRoot,F.middle])assert.equal(list.length,m);for(const list of [F.buried,F.held,F.force,F.give])assert.equal(list.length,2*m);for(const list of [F.numbers,F.hole,F.generation,F.width,F.rooted,F.long])assert.equal(list.length,F.kinds.length);assert.equal(F.starts.length,F.kinds.length+1);assert.equal(F.points.length,3*F.joint.length)
  for(let k=0;k<m;k++){
   const id=F.hair[k];assert.ok(F.from[k]>=F.starts[id]&&F.to[k]<F.starts[id+1]&&F.to[k]>F.from[k]);assert.ok(Math.abs(F.fromRoot[k]-(F.from[k]-F.starts[id])*step(k))<1e-3)
   if(k&&F.hair[k-1]===id)assert.ok(F.from[k]>=F.to[k-1]-1,'stretches of a hair overlap');assert.ok(F.buried[2*k]>=0&&F.buried[2*k+1]>=0&&F.fromRoot[k]+(F.to[k]-F.from[k])*step(k)+F.buried[2*k+1]<=F.long[id]+1e-3)
   if(F.rooted[id])assert.equal(F.numbers[id],F.hole[id]);assert.equal(F.kinds[id],F.rooted[id]?1:2)
   // A hair that stands in the skin does not come out with its root end. The nearer a stretch is to an end, the less holds that end.
   assert.equal(F.force[2*k]===Infinity&&F.rooted[id]===1,F.rooted[id]===1);if(k&&F.hair[k-1]===id)assert.ok(F.force[2*k]>=F.force[2*k-2]*(1-1e-6)&&F.force[2*k+1]<=F.force[2*k-1]*(1+1e-6));for(let side=0;side<2;side++)assert.ok(F.force[2*k+side]>=0&&F.give[2*k+side]>=0&&F.give[2*k+side]<=F.long[id])
   for(let i=F.from[k];i<=F.to[k];i++){const p=[0,1,2].map(c=>F.points[3*i+c]),b=F.ball.subarray(4*k,4*k+4);assert.ok(Math.hypot(p[0]-b[0],p[1]-b[1],p[2]-b[2])<=b[3]+1e-3)}
  }
 }
})

/** Two neighbouring locs after some days without a retwist, with every point of their hairs brought back to where it would be if both stood upright: place along the line from the one root to the other, 0 in the middle, as a share of half the way between them; only hair at a height along the loc. */
const sheetOn=async(more,low,high,pair=['L01.06','R01.06'])=>{
 const sim=new Simulation(engine,'pair');sim.pair=pair;sim.open({...hairBase,'hair.on':true,ageDays:365,'hair.retwistEvery':0,...more});const s=sim.settings,block=await insideFor(valuesOf(s)),[a,b]=sim.strands,d=b.p.map((x,c)=>x-a.p[c]),l=Math.hypot(...d),out=[]
 for(const h of sim.strands){const {way}=poseOf(h,grownTo(h,s,footprint(h,s).hairs)),D=new Float64Array(12);hairsAlong(h,s,footprint(h,s).hairs,{block,every:.5},x=>{for(let i=0;i<x.count;i++)if(x.places[i]>low&&x.places[i]<high){way.at(x.places[i],D);let q=0;for(let c=0;c<3;c++)q+=(x.points[3*i+c]-(D[c]-h.p[c])-.5*(a.p[c]+b.p[c]))*d[c]/l;out.push(q/(l/2))}})}
 return {sim,s,places:out}
}
/** Hair in a strip over the border between the two against hair in strips of the same width over the middle of both sections. */
const overBorder=places=>{const near=(x,w=.15)=>places.filter(q=>Math.abs(q-x)<w).length;return near(0)/(.5*(near(-1)+near(1)))}
test('roots that nobody separates grow into one closed sheet, and separated ones stay two locs',async()=>{
 // Nobody lies on the top of the head, so nothing rubs there at night, and roots take half a year longer to join than at the side and the back.
 const one=await sheetOn({'hair.separateBy':0,ageDays:545},8,14),two=await sheetOn({'hair.separateBy':2},8,14),[a,b]=one.sim.strands
 // On the top, at the side and at the back of the head: how much of the hair over the middle of the sections stands over their border.
 const shares=[overBorder(one.places)];for(const pair of [['L04.05','L04.06'],['R02.14','R02.15']])shares.push(overBorder((await sheetOn({'hair.separateBy':0},8,14,pair)).places))
 assert.ok(shares.every(x=>x>.45)&&shares.reduce((x,y)=>x+y)/3>.55,`joined: ${shares.map(x=>x.toFixed(2))}`);assert.ok(overBorder(two.places)<.3,`separated after every wash: ${overBorder(two.places).toFixed(2)}`)
 // Each guide names the other and how far they have grown together, and they lean the same way for so long: their middle lines stay as far from each other as their roots are.
 const guide=h=>guideFor(h,one.s,footprint(h,one.s).hairs),far=(x,y)=>Math.hypot(...x.map((v,c)=>v-y[c])),[[id,mm]]=guide(a).joined.filter(([id])=>id===b.id);assert.equal(id,b.id);assert.ok(mm>30&&mm<100,`joined over ${mm} mm`) // 06-J10: roots that are only looked after every year or two are joined over 30 to 100 mm
 const step=h=>h.L/(h.line.length-1),at=(h,z)=>{const t=z/step(h),i=Math.floor(t);return h.line[i].map((v,c)=>v+(t-i)*(h.line[i+1][c]-v))};for(const z of [5,10,15,20])assert.ok(Math.abs(far(at(a,z),at(b,z))/far(a.p,b.p)-1)<.12,`${z} mm from the skin they are ${far(at(a,z),at(b,z)).toFixed(1)} mm apart, their roots ${far(a.p,b.p).toFixed(1)}`)
 for(const h of two.sim.strands)assert.deepEqual(guideFor(h,two.s,footprint(h,two.s).hairs).joined,[])
})
test('new growth stands over its own holes until a hand gathers it',async()=>{
 // Middle of the hairs that grow more than 7 mm from the middle of the section, at a height of 2 to 3 mm: how far they have gone from their hole to the loc.
 const gone=async day=>{const {s,h,block,count}=await locOn(day),{records,at}=grownTo(h,s,count),{ground}=poseOf(h,grownTo(h,s,count)),out=[];hairsAlong(h,s,count,{block,every:.3},x=>{
   const far=Math.hypot(at[2*x.hole],at[2*x.hole+1]);if(!x.standing||far<7)return;let sum=[0,0],n=0
   for(let i=0;i<x.count&&i*x.step<14;i++){const p=[0,1,2].map(c=>x.points[3*i+c]),z=ground.above(...p);if(z>2&&z<3){const d=p.map((v,c)=>v-h.p[c]);sum[0]+=d.reduce((q,v,c)=>q+v*ground.side[c],0);sum[1]+=d.reduce((q,v,c)=>q+v*ground.along[c],0);n++}}
   if(n)out.push(1-(sum[0]/n*at[2*x.hole]+sum[1]/n*at[2*x.hole+1])/far/far)})
  out.sort((a,b)=>a-b);assert.ok(out.length>100);return out[out.length>>1]}
 const [before,after]=[await gone(34),await gone(36)];assert.ok(before<.45,`34 days after the start: ${(100*before).toFixed(0)} % of the way`);assert.ok(after>before+.2,`a day after the first retwist: ${(100*after).toFixed(0)} %`)
})
test('loose hair under a new coil lies round its foot, all of it in one direction; after a retwist it goes straight to the loc',async()=>{
 // Angle that each hair goes round the middle of the section [rad] on its way from its hole to 90 % of the height where the loc takes it.
 const round=async day=>{const {s,h,block,count}=await locOn(day),{shape,at}=grownTo(h,s,count),{ground}=poseOf(h,grownTo(h,s,count)),out=[];hairsAlong(h,s,count,{block,every:.3},x=>{
   if(!x.standing||Math.hypot(at[2*x.hole],at[2*x.hole+1])<4||x.mm<30)return;let sum=0,before=null
   for(let i=0;i<x.count;i++){const p=[0,1,2].map(c=>x.points[3*i+c]),d=p.map((v,c)=>v-h.p[c]);if(ground.above(...p)>.9*shape.height&&i*x.step>2)break;const a=Math.atan2(d.reduce((q,v,c)=>q+v*ground.along[c],0),d.reduce((q,v,c)=>q+v*ground.side[c],0));if(before!==null)sum+=Math.atan2(Math.sin(a-before),Math.cos(a-before));before=a}
   out.push(sum)});out.sort((a,b)=>a-b);assert.ok(out.length>100,`${out.length} hairs on day ${day}`);return {shape,middle:out[out.length>>1],same:out.filter(x=>x>0).length/out.length}}
 const young=await round(20),kept=await round(36);assert.ok(young.middle>1.2&&young.same>.8,`day 20: ${(57.3*young.middle).toFixed(0)} degrees, ${(100*young.same).toFixed(0)} % in one direction`);assert.ok(young.shape.swirl>1.5&&kept.shape.swirl===0)
 assert.ok(Math.abs(kept.middle)<.35,`after the retwist: ${(57.3*kept.middle).toFixed(0)} degrees`)
})
test('behind the whorl nothing parts the hair: grown locs hang straight down there',async()=>{
 const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:200}),sideways=async row=>{await sim.showPair(['L','R'].map(x=>`${x}01.${row}`));return sim.strands.slice(0,2).map(({line})=>{const d=line.at(-1).map((v,c)=>v-line[0][c]);return d[0]/Math.hypot(...d)})}
 for(const row of ['03','05']){const [left,right]=await sideways(row);assert.ok(left<-.4&&right>.4,`row ${row} falls to both sides: ${left}, ${right}`)}
 const back=[];for(const row of ['11','12','13'])back.push(...await sideways(row));assert.ok(back.every(x=>Math.abs(x)<.55),`behind the whorl: ${back.map(x=>x.toFixed(2)).join(', ')}`)
})
