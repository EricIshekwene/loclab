// node --test lab/hair/one.test.mjs   Combined locs: two roots, one body.
import assert from 'node:assert/strict'
import test from 'node:test'
import {clearance} from '../clearance.js'
import {loadEngine} from '../engine.js'
import {footprint} from '../follicles.js'
import {sectionKey} from '../section-key.js'
import {Simulation} from '../simulation.js'
import {hairsAlong} from './grown.js'
import {insideFor} from './inside.js'
import {hairBase,valuesOf} from './settings.js'
import {reachOf} from './shape.js'

const engine=await loadEngine(),camera={center:[0,0,0],height:200,pitch:0,yaw:0}
const open=async(ids,events,day,view='pair')=>{const sim=new Simulation(engine,view).open({...hairBase,'hair.on':true,ageDays:1});if(view==='pair')sim.showPair(ids);sim.setEvents(events);await sim.grow({ageDays:day});return sim}
const combine=(ids,o={})=>({kind:'combine',day:100,where:{locs:ids},...o}),guides=(sim,ids)=>ids.map(id=>sim.strands.find(h=>h.id===id))
const apart=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k])),lineLength=h=>h.line.slice(1).reduce((n,p,i)=>n+apart(p,h.line[i]),0),mean=l=>l.reduce((a,b)=>a+b,0)/l.length
const turns=h=>{const d=h.line.slice(1).map((p,i)=>p.map((x,c)=>x-h.line[i][c]));return d.slice(1).map((v,i)=>Math.acos(Math.min(1,v.reduce((n,x,k)=>n+x*d[i][k],0)/Math.hypot(...v)/Math.hypot(...d[i])))*180/Math.PI)}
// The place of a guide where another one is, by their places on the common line; null where it is not.
const beside=(g,y)=>{const a=g.part.along;if(y<a[0]||y>a.at(-1))return null;let i=0;while(i<a.length-2&&a[i+1]<y)i++;const u=(y-a[i])/(a[i+1]-a[i]);return g.line[i].map((x,k)=>x+u*(g.line[i+1][k]-x))}
const pairs=[['L01.06','R01.06'],['L02.10','L02.11'],['L05.05','L05.06'],['R04.05','R03.05']]

test('from some height on both guides run on one line; roots, lengths and the distance to the skin stay',async()=>{
 for(const ids of pairs){
  const was=await open(ids,[],200),now=await open(ids,[combine(ids)],200),before=guides(was,ids),h=guides(now,ids),[a,b]=h
  for(const [i,g] of h.entries()){
   assert.ok(g.part,`${ids[i]} is no part of a body`);assert.deepEqual(g.part.with,[ids[1-i]]);assert.ok(apart(g.line[0],before[i].line[0])<1e-9,'the root moved');assert.ok(Math.abs(lineLength(g)-g.L)<1e-6,`${lineLength(g)} of ${g.L} mm`)
   const sharp=Math.max(...turns(g));assert.ok(sharp<50,`${ids[i]} turns by ${sharp} degrees from one joint to the next`);assert.ok(g.part.from<.6*g.L,`${ids[i]} comes to the body only after ${g.part.from} mm`)
   for(const x of g.part.weight)assert.ok(x>=0&&x<=1);for(const x of g.part.share)assert.ok(x>=0&&x<=1)
  }
  assert.ok(engine.metrics(h).maxSkinIntrusion<.05);assert.equal(clearance(h).overlap,0,'locs that are one body do not count as locs that are in each other')
  // Between two joints of the other one that both belong to the body: where its last free joint is near, its line still leads away.
  let common=0;const whole=y=>{const v=b.part.along,j=v.findIndex((x,k)=>k<v.length-1&&x<=y&&v[k+1]>=y);return j>=0&&b.part.weight[j]>.99&&b.part.weight[j+1]>.99}
  a.part.along.forEach((y,i)=>{if(!(a.part.weight[i]>.99&&whole(y)))return;common++;const p=beside(b,y);assert.ok(apart(a.line[i],p)<.6,`${apart(a.line[i],p)} mm beside each other at joint ${i}`)})
  assert.ok(common>=2,`only ${common} joints on one line`)
  // Together they have all of the hair: the shares add up to one.
  a.part.along.forEach((y,i)=>{const v=b.part.along,j=v.findIndex((x,k)=>k<v.length-1&&x<=y&&v[k+1]>y);if(!(a.part.weight[i]>.99)||j<1||!(b.part.weight[j]>.99&&b.part.weight[j+1]>.99))return;const u=(y-v[j])/(v[j+1]-v[j]),s=a.part.share[i]+b.part.share[j]+u*(b.part.share[j+1]-b.part.share[j]);assert.ok(Math.abs(s-1)<.06,`shares add up to ${s}`)})
  // In the middle of the common stretch. Near the tips one of the two can be very thin, and its piece of the body is then many times as wide as it is alone.
  for(const g of h){const all=g.part.weight.map((w,i)=>w>.99?i:-1).filter(i=>i>=0),i=all[all.length>>1],z=i*g.L/(g.line.length-1),want=1/Math.sqrt(g.part.share[i]),is=reachOf(g)(z);assert.ok(Math.abs(is-want)<.05&&is>1.02&&is<2.3,`${is} times as wide, ${want} expected`)}
  assert.equal(reachOf(a)(1),1);assert.equal(reachOf(before[0])(30),1)
 }
})
// "which stands straight up, though long wicks hang downward": https://www.curlcentric.com/wick-dreads/ about locs that were hooked together
test('locs that were made one hang by their common weight: a short pair that was just hooked stands like a wick, a softer one leans over, a long one hangs down',async()=>{
 const ids=pairs[0],tips=[]
 for(const [day,how] of [[200,0],[200,1],[1100,0]]){
  const now=await open(ids,[combine(ids,{day:day-1,how})],day),h=guides(now,ids),[a,b]=h
  for(const g of h){
   const z=g.line.map(p=>p[2]),top=Math.max(...z),tip=z.at(-1),i=Math.ceil(g.part.from/g.L*(g.line.length-1)),t=g.line[i].map((x,k)=>x-g.line[i-1][k])
   if(day<1000)assert.ok(tip>top-2&&tip>z[0]+(how?.3:.6)*g.L,`${g.id} hangs at ${tip} mm, its root at ${z[0]} mm`);else assert.ok(tip<z[0]-.5*g.L,`on day ${day} ${g.id} still stands: ${z.map(Math.round).join(' ')}`)
   tips.push(tip)
   assert.ok(Math.abs(g.part.side.reduce((n,x,k)=>n+x*t[k],0))/Math.hypot(...t)<1e-9,'the side of its share is not square to the body');assert.ok(Math.abs(Math.hypot(...g.part.side)-1)<1e-9)
  }
  // The halves lie opposite to each other, also after the body has come down: seen 12 mm further on, where both run alike.
  const [x,y]=h.map(g=>{const step=g.L/(g.line.length-1),unit=v=>v.map(q=>q/Math.hypot(...v));let v=g.part.side;for(let i=Math.ceil(g.part.from/step);i<=Math.ceil((g.part.from+12)/step);i++){const d=unit(g.line[i].map((q,k)=>q-g.line[i-1][k])),f=v.reduce((n,q,k)=>n+q*d[k],0);v=unit(v.map((q,k)=>q-f*d[k]))}return v})
  assert.ok(x.reduce((n,q,k)=>n+q*y[k],0)<-.97,`day ${day}: the halves lie at ${x.map(q=>q.toFixed(2))} and ${y.map(q=>q.toFixed(2))}`)
  a.part.along.forEach((y,i)=>{const p=a.part.weight[i]>.99&&i<a.line.length-2&&beside(b,y);if(p)assert.ok(apart(a.line[i],p)<1,`day ${day}: ${apart(a.line[i],p)} mm beside each other at joint ${i}`)})
  assert.ok(engine.metrics(h).maxSkinIntrusion<.3)
 }
 assert.ok(tips[2]<tips[0]-10&&tips[3]<tips[1]-10,`twisted together they stand as high as hooked together: ${tips.map(Math.round)} mm`)
})
// Three in a row at the crown, among all others: they have a long way to fall, and the loc behind them is in the way.
test('locs that were made one come to lie beside their neighbours and over the head, not in them',async()=>{
 const ids=['L01.06','R01.06','L02.06'],grow=async list=>{const sim=new Simulation(engine,'head').open({...hairBase,'hair.on':true,ageDays:1});sim.setEvents(list);await sim.grow({ageDays:200});return [sim.strands.filter(h=>ids.includes(h.id)),sim.strands.filter(h=>!ids.includes(h.id)),sim]}
 const [,plain]=await grow([]),before=clearance(plain).overlap
 for(const [how,deep] of [[0,.4],[1,2]]){
  const [body,others,sim]=await grow([combine(ids,{day:150,how})])
  for(const h of others){const {overlap,ids:who}=clearance([h,...body]);assert.ok(overlap<deep,`${who} lie ${overlap.toFixed(2)} mm deep in each other`)}
  // All the others lie as they did.
  const {overlap,ids:who}=clearance(others);assert.ok(overlap<before+.05,`${who} lie ${overlap.toFixed(2)} mm deep in each other, without the join ${before.toFixed(2)} mm`);assert.ok(engine.metrics(sim.strands).maxSkinIntrusion<.1)
 }
})
test('both halves fill one round body as evenly as a loc by itself, each on its own side',async()=>{
 const ids=pairs[0],cut=async(sim,id,other)=>{
  const [h,g]=guides(sim,[id,other]),s=sim.settings,block=await insideFor(valuesOf(s)),step=h.L/(h.line.length-1),unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)},dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),t=h.line.slice(1).map((p,i)=>unit(p.map((x,c)=>x-h.line[i][c]))),out=[]
  const full=i=>!h.part||h.part.weight[i]>.99&&h.part.weight[i+1]>.99&&beside(g,h.part.along[i])&&beside(g,h.part.along[i+1]),first=h.part?Math.floor(h.part.from/step):0,side=[];let v=h.part?.side??unit([t[0][1],-t[0][0],.01])
  for(let j=0;j<t.length;j++){const d=t[Math.max(j,first)],k=dot(v,d);v=unit(v.map((x,c)=>x-k*d[c]));side.push(v)}
  hairsAlong(h,s,footprint(h,s).hairs,{block,every:.5,want:k=>k%3===0,stubs:0},({points,places,count})=>{for(let i=0;i<count;i+=3){const z=places[i],j=Math.floor(z/step);if(j<6||j>t.length-3||!full(j))continue;const d=[0,1,2].map(c=>points[3*i+c]-h.line[j][c]-(z-j*step)*t[j][c]),b=dot(d,t[j]),e=d.map((x,c)=>x-b*t[j][c]),n=side[j],m=[t[j][1]*n[2]-t[j][2]*n[1],t[j][2]*n[0]-t[j][0]*n[2],t[j][0]*n[1]-t[j][1]*n[0]];out.push([dot(e,n),dot(e,m)])}})
  return out
 }
 const alone=await open(ids,[],200),one=await open(ids,[combine(ids)],200),size=l=>mean(l.map(([x,y])=>x*x+y*y)),A=[await cut(one,ids[0],ids[1]),await cut(one,ids[1],ids[0])],B=[await cut(alone,ids[0],ids[1]),await cut(alone,ids[1],ids[0])]
 const parts=(list,R2)=>{const n=new Array(16).fill(0);let sum=0;for(const [x,y] of list){const r=(x*x+y*y)/R2;if(r<1){n[(r>.5?8:0)+Math.floor((Math.atan2(y,x)/(2*Math.PI)+1)%1*8)]++;sum++}}return n.map(x=>16*x/sum)}
 for(const [i,l] of A.entries()){assert.ok(l.length>1000);const wrong=l.filter(p=>p[0]<-.7).length/l.length;assert.ok(wrong<.06,`${(100*wrong).toFixed(1)} % of ${ids[i]} on the other side`)}
 // The middle of a half disc of the same area as a round loc of radius r lies .6 r beside the middle, and the square of the distance from there is the sum of both.
 const both=A.flatMap((l,i)=>l.map(([x,y])=>i?[-x,-y]:[x,y])),ratio=size(both)/(size(B[0])+size(B[1]));assert.ok(ratio>.85&&ratio<1.1,`the body is ${ratio} as large as both together`)
 const spread=l=>Math.max(...parts(l,1.6*size(l)))/Math.min(...parts(l,1.6*size(l))),[x,y]=[spread(both),spread(B[0])];assert.ok(x<1.35*y,`densest over emptiest part: ${x}, by itself ${y}`)
})
test('springs hold the halves together at every joint of the body, and nowhere else',async()=>{
 const ids=pairs[0],loose=await open(ids,[],200),now=await open(ids,[combine(ids)],200),[a,b]=guides(now,ids),ties=engine.links(now.strands,now.settings)
 assert.equal(engine.links(loose.strands,loose.settings).length,0);const body=a.part.weight.filter(w=>w>.99).length;assert.ok(ties.length>=body-2&&ties.length<=a.line.length,`${ties.length} springs for ${body} joints`)
 for(const t of ties){assert.ok(now.strands[t.a]===a&&now.strands[t.b]===b);const p=a.line[t.i],q=b.line[t.j-1].map((x,k)=>x+t.u*(b.line[t.j][k]-x));assert.ok(apart(p.map((x,k)=>x-q[k]),t.ref)<1e-9,'a spring pulls at rest');assert.ok(t.stiff>0);if(a.part.weight[t.i]>.99&&b.part.weight[t.j]>.99)assert.ok(Math.hypot(...t.ref)<1.5)}
})
test('with an end to the join the tips stay two, side by side',async()=>{
 const ids=pairs[0],now=await open(ids,[combine(ids,{day:170,upToMm:25})],200),[a,b]=guides(now,ids);assert.ok(a.part&&b.part);assert.ok(a.part.weight.slice(-3).every(w=>w<.05)&&Math.max(...a.part.weight)>.9,a.part.weight.map(x=>x.toFixed(2)).join(' '))
 const end=a.line.length-3,p=beside(b,a.part.along[end]),r=a.radii[end];assert.ok(apart(a.line[end],p)>1.2*r,`the tips are ${apart(a.line[end],p)} mm apart, ${r} mm half width`)
})
test('three locs are one body as well, and a loc whose partner is not in the view is drawn round',async()=>{
 const ids=['L01.06','L02.06','L01.05'],now=await open(ids,[combine(ids,{day:20})],60,'head'),h=guides(now,ids);for(const g of h){assert.equal(g.part.with.length,2);assert.ok(Math.abs(lineLength(g)-g.L)<1e-6)}
 const far=now.strands.find(g=>g.id==='R04.05');assert.equal(far.part,undefined)
 const two=await open(['L01.06','L01.05'],[combine(['L01.06','R01.06'])],200);for(const g of two.strands)assert.equal(g.part,undefined)
})
test('a saved case opens as the same body, and the drawing notices that two locs became one',async()=>{
 const ids=pairs[0],loose=await open(ids,[],200),now=await open(ids,[combine(ids)],200),again=new Simulation(engine,'pair');await again.restore(JSON.parse(JSON.stringify(now.snapshot({camera}))))
 const [a,c]=[now,again].map(sim=>guides(sim,ids)[0]);assert.deepEqual(c.part,a.part);assert.deepEqual(c.line,a.line);assert.equal(sectionKey(c,again.settings),sectionKey(a,now.settings));assert.notEqual(sectionKey(a,now.settings),sectionKey(guides(loose,ids)[0],loose.settings))
})
test('opened again they are two locs, each on its own line',async()=>{
 // The tool has cost both of them hair: they are a sixth lighter and a third softer than before, so they hang a little differently (5 and 11 mm at the tips). As they are drawn they lie where they lay.
 const ids=pairs[0],events=[combine(ids,{day:150,how:1}),{kind:'split',day:180,where:{locs:ids},tool:3}]
 for(const [hangs,most] of [[true,15],[false,5]]){
  const [loose,now]=await Promise.all([[],events].map(async list=>{const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:1,hangs});sim.showPair(ids);sim.setEvents(list);await sim.grow({ageDays:200});return sim})),h=guides(now,ids),was=guides(loose,ids)
  for(const [i,g] of h.entries()){const tip=g.line.at(-1),[own,other]=[was[i],was[1-i]].map(w=>apart(tip,w.line.at(-1)));assert.equal(g.part,undefined);assert.ok(own<most&&own<other,`the tip of ${ids[i]} is ${own} mm from where it was before, and ${other} mm from where the other one was`)}
 }
})
