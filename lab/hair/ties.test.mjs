// node --test lab/hair/ties.test.mjs   Hairs between two locs in the places of the head: for hands, for the card and for the drawing.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {footprint} from '../follicles.js'
import {hairBase} from '../settings.js'
import {Simulation} from '../simulation.js'
import {drawGrown} from './drawing.js'
import {grownTo,hairsAlong} from './grown.js'
import {insideAll,loadedInside} from './inside.js'
import {between,slidesOn} from './roots.js'
import {valuesOf} from './settings.js'
import {pieceAt} from './shape.js'
import {crossersOf,neighboursOf,tiesOf} from './ties.js'
const {abs,hypot,min}=Math

await insideAll();const engine=await loadEngine(),neglected={'hair.retwistEvery':0,'hair.separateBy':0},made=new Map()
const open=(day,more={})=>{const key=day+JSON.stringify(more);if(!made.has(key))made.set(key,new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:day,...more}));return made.get(key)}
const named=(id,x)=>`${id}/${x.hole}/${x.generation}/${x.part}`
/** Numbers that a hair with this name has in the lists of its loc. */
const numbersOf=(loc,x)=>Array.from({length:loc.count+loc.fallenCount},(_,n)=>n).filter(n=>{const a=loc.hairAt(n);return a.k===x.hole&&a.gen===x.generation&&a.part===x.part&&(n>=loc.count||loc.lengthOf(n)>0)})

test('a hair between two locs has one end in each, seen from either side',()=>{
 const sim=open(365,neglected),s=sim.settings,[h,g]=sim.strands,mine=tiesOf(h,g,s),theirs=tiesOf(g,h,s),S=grownTo(h,s,footprint(h,s).hairs),T=grownTo(g,s,footprint(g,s).hairs)
 const pair=between(S.loc,T.loc,h.id,g.id);assert.ok(mine.hairs.length>=20,`${mine.hairs.length} hairs`);assert.equal(mine.hairs.length,pair.hairs.length);assert.equal(mine.root,pair.root)
 let held=0;const other=new Map(theirs.hairs.map(x=>[named(x.rooted,x)+x.kind,x]));assert.equal(other.size,mine.hairs.length)
 for(const x of mine.hairs){
  const y=other.get(named(x.rooted,x)+x.kind);assert.ok(y,'the same hairs from both sides');assert.deepEqual([...y.ends].reverse(),x.ends);assert.deepEqual([y.free,y.strength,y.knot],[x.free,x.strength,x.knot])
  assert.ok(x.free>=0&&x.strength>0&&x.ends.every(e=>e.height>=0&&e.hidden>=0&&e.force>0&&Number.isFinite(e.x)&&Number.isFinite(e.y)))
  x.ends.forEach((e,i)=>{
   const [L,own]=i?[T,g]:[S,h];if(e.skin)assert.ok(x.kind==='young'&&x.rooted===own.id,'only a hair that stands here comes straight from the skin');else if(x.kind==='young'&&x.rooted===own.id){held++;assert.ok(e.height>=0&&e.force===Infinity)}if(e.skin){assert.equal(e.force,Infinity);assert.equal(e.height,0);assert.ok(hypot(e.x,e.y)<20);return}
   // It leaves the loc at its surface, on the side that looks to the hole it came from.
   const half=e.height<L.shape.height?L.shape.base:L.shape.wide[pieceAt(L.shape,e.height)[0]]/2;assert.ok(abs(hypot(e.x,e.y)-half)<1e-9)
   const o=(x.rooted===h.id?S:T).records.position,d=[0,1,2].map(c=>o[3*x.hole+c]-own.p[c]),a=L.axes,u=d[0]*a.side[0]+d[1]*a.side[1]+d[2]*a.side[2],v=d[0]*a.along[0]+d[1]*a.along[1]+d[2]*a.along[2];assert.ok((u*e.x+v*e.y)/hypot(u,v)/half>.999)
  })
 }
})
test('both ends of a crossing hair name the hair that it is tangled with there, and say how far it gives before it slides',()=>{
 const sim=open(365,neglected),s=sim.settings,pair=sim.strands,[h,g]=pair,{hairs}=tiesOf(h,g,s),of=new Map(pair.map(x=>[x.id,grownTo(x,s,footprint(x,s).hairs)])),place=(id,k)=>Array.from(of.get(id).records.position.subarray(3*k,3*k+3)),across=[],own=[];let third=0
 for(const x of hairs)x.ends.forEach((e,i)=>{
  if(e.skin){assert.equal(e.with,null);assert.equal(e.give,0);return}
  const w=e.with;if(w.hole===null){third++;assert.ok(!of.has(w.id)&&of.get(pair[i].id).loc.plot.ids.includes(w.id),'a third loc beside it');return}
  // In the other loc it has gone round a hair of that loc. In its own, a hair of the other loc may have gone round it.
  const {loc}=of.get(w.id);if(pair[i].id!==x.rooted)assert.equal(w.id,pair[i].id);assert.notEqual(named(w.id,w),named(x.rooted,x))
  const numbers=numbersOf(loc,w);assert.equal(numbers.length,1,`${named(w.id,w)} is one hair of this loc`)
  // On its own side the two are in the books of one loc, so the other hair says the same.
  if(w.id===x.rooted&&pair[i].id===w.id){const me=numbersOf(loc,x);assert.equal(me.length,1);assert.ok(loc.tanglesOn(numbers[0]).some(t=>t.a===me[0]||t.b===me[0]),'both know of the tangle')}
  const d=hypot(...place(x.rooted,x.hole).map((v,c)=>v-place(w.id,w.hole)[c]));(w.id===x.rooted?own:across).push(d);assert.ok(e.give>=0&&e.give<=e.hidden)
 })
 const middle=l=>l.sort((a,b)=>a-b)[l.length>>1];assert.ok(across.length>=20&&own.length>=20&&third<.3*own.length,`${across.length} across, ${own.length} in one loc, ${third} with a third one`);assert.ok(middle(across)<5&&middle(own)<4,`holes of two tangled hairs stand ${middle(across).toFixed(1)} mm apart across the part, ${middle(own).toFixed(1)} mm in one loc`)
})
test('wet hair slides more easily and breaks more easily',()=>{
 const dry=open(365,neglected),wet=open(365,{...neglected,'scalp.wetness':1}),half=open(365,{...neglected,'scalp.wetness':.5}),[a,b,c]=[dry,wet,half].map(x=>tiesOf(...x.strands,x.settings).hairs);assert.equal(a.length,b.length)
 a.forEach((x,i)=>{const y=b[i],z=c[i];assert.ok(abs(y.strength/x.strength-.79)<1e-9);x.ends.forEach((e,j)=>{const f=y.ends[j].force;if(e.force===Infinity)assert.equal(f,Infinity);else{assert.ok(abs(f/e.force-.54)<1e-9);assert.ok(abs(z.ends[j].force/e.force-.77)<1e-9);assert.ok(e.hidden<1||y.ends[j].give>=.99*e.give,'its coils are softer, too')}})})
})
test('a hair that has slid holds as much less as there is less of it inside',()=>{
 for(const force of [.001,.02,.3]){
  assert.equal(slidesOn(force,1),force);assert.equal(slidesOn(force,0),0);assert.ok(abs(slidesOn(force,.5)-force/2)<1e-12);let was=-1;for(let share=0;share<=1;share+=.05){const now=slidesOn(force,share);assert.ok(now>was);was=now}
 }
 assert.equal(slidesOn(Infinity,.5),Infinity)
})
test('every hair is drawn once: where it has grown to, from its own hole',()=>{
 const sim=open(365,neglected),s=sim.settings,block=loadedInside(valuesOf(s)),seen=new Map();const outside=[];let guests=0,led=0,parted=0,drawn=0,whole=0
 for(const h of sim.strands){
  const count=footprint(h,s).hairs,ties=crossersOf(h,s,count),{loc}=grownTo(h,s,count),other=sim.strands.find(g=>g!==h),alone=new Map();hairsAlong(h,s,count,{block,every:.5},x=>{alone.set(named(h.id,x),Float32Array.from(x.points.subarray(0,3*x.count)))})
  led+=[...ties.led.values()].filter(Boolean).length
  hairsAlong(h,s,count,{block,every:.5,ties},x=>{
   const id=x.guest?x.guest.id:h.id,outer=x.guest?.kind==='young'&&!x.standing,name=named(id,x)+(outer?' outer':'');assert.ok(!seen.has(name),name+' is drawn twice');seen.set(name,h.id);if(outer)outside.push(named(id,x))
   let long=0;for(let i=1;i<x.count;i++){const d=hypot(x.points[3*i]-x.points[3*i-3],x.points[3*i+1]-x.points[3*i-2],x.points[3*i+2]-x.points[3*i-1]);assert.ok(d<1.5*x.step,`${name}: a step of ${d} mm`);long+=d}
   if(x.guest){
    // An end of two or three mm has no room for a whole wave, so it can come out up to one mm short. All of them together are as long as they should be.
    guests++;drawn+=long;whole+=x.mm;assert.equal(id,other.id);assert.ok(abs(long-x.mm)<.1*x.mm+1,`${name}: ${long} mm drawn, ${x.mm} mm long`)
    if(x.standing){const hole=grownTo(other,s,footprint(other,s).hairs).records.position;assert.ok(hypot(...[0,1,2].map(c=>x.points[c]-hole[3*x.hole+c]))<1e-3,name+' does not begin at its hole')}
   }else if(x.standing){
    // The hairs of the loc itself stay as they are. One that goes over further out is drawn here up to there.
    const mine=x.points.subarray(0,3*x.count),whole=alone.get(name),end=ties.until.get(x.hole);if(end===undefined)assert.deepEqual(Float32Array.from(mine),whole,name);else{parted++;assert.ok(x.count*x.step<=end+x.step+1.5,`${name}: ${x.count*x.step} mm are drawn, it leaves after ${end}`);const n=min(x.count-2,whole.length/3);for(let i=0;i<3*n;i++)assert.ok(abs(mine[i]-whole[i])<.1,`${name}, point ${i/3}`)}
   }
  })
  for(const name of alone.keys())if(!seen.has(name)){const k=+name.split('/')[1];assert.ok(ties.gone.has(k)||loc.fallen.some((f,q)=>f.k===k&&ties.led.get(q)===null),name+' got lost')}
 }
 assert.ok(guests>=10&&led>=5,`${guests} guests, ${led} led over`);assert.ok(abs(drawn/whole-1)<.03,`${drawn} of ${whole} mm of them are drawn`)
 // A hair that its own loc holds before it goes over is drawn in two parts: up to there at home, and from there on in the neighbour.
 assert.ok(outside.length>0&&parted>=outside.length);for(const name of outside)assert.ok(seen.has(name),name+' has no beginning')
 const all=new Set();for(const h of sim.strands){const count=footprint(h,s).hairs;hairsAlong(h,s,count,{block,every:2},x=>all.add(named(h.id,x)))}assert.deepEqual([...seen.keys()].filter(x=>!x.endsWith('outer')).sort(),[...all].sort())
})
test('guests get numbers of their own in the drawing, and a loc without neighbours in view has none',()=>{
 const sim=open(365,neglected),s=sim.settings,h=sim.strands[0],count=footprint(h,s).hairs,o={block:loadedInside(valuesOf(s)),count,shade:()=>null},near=drawGrown(h,s,'near',o),names=near.guests.map(x=>x.name)
 assert.ok(names.length>=5);assert.equal(new Set(names).size,names.length);const own=count+grownTo(h,s,count).loc.fallen.filter(f=>f.root-f.tip>.5).length;assert.deepEqual(names,names.map((_,i)=>own+i),'they follow the numbers of the loc\'s own hairs')
 const {_beside,...rest}=h,single={...rest};assert.equal(crossersOf(single,s,count),null);assert.deepEqual(drawGrown(single,s,'near',o).guests,[]);assert.deepEqual(drawGrown(h,s,'far',o).guests,[])
})
test('clippers at a loc free the locs beside it, and only on that side',()=>{
 const sim=open(365,neglected),[h,g]=sim.strands,before=sim.growthOf(h.id).neighbours;assert.ok(before.some(x=>x.id===g.id&&x.hairs>50),JSON.stringify(before))
 sim.setEvents([{kind:'shave',day:365,leftMm:0,where:{locs:[g.id]}}]);const now=sim.growthOf(h.id);assert.ok(now.neighbours.length>=2&&now.neighbours.every(x=>x.id!==g.id),JSON.stringify(now.neighbours))
 assert.ok(now.parted.broke>20,`${now.parted.broke} hairs were cut that had grown over to it`);assert.deepEqual(sim.growthOf(g.id).neighbours,[])
 sim.undo();assert.deepEqual(sim.growthOf(h.id).neighbours,before,'taken back, they have grown together as before')
})
test('the card names the locs that it has grown together with, and the list of hairs says which ones cross',()=>{
 const sim=open(365,neglected),s=sim.settings,[h,g]=sim.strands,sum=sim.growthOf(h.id),list=sum.neighbours,row=list.find(x=>x.id===g.id),t=tiesOf(h,g,s)
 assert.ok(list.length>=3&&list.length<=9,`${list.length} neighbours`);assert.deepEqual(row,{id:g.id,hairs:t.hairs.length,joinedMm:t.joinedMm,holds:t.root});assert.ok(list.every((x,i)=>!i||x.holds<=list[i-1].holds))
 assert.deepEqual(sum.parted,{slid:0,broke:0});const rows=sim.hairsOf(h.id),over=rows.filter(r=>r.crosses===g.id);const wound=t.hairs.filter(x=>x.rooted===h.id),two=wound.filter(x=>{const r=rows.find(r=>r.hole===x.hole&&r.generation===x.generation&&r.part===x.part);assert.ok(r.crosses,named(h.id,x));return r.crosses!==g.id});assert.equal(over.length,wound.length-two.length);assert.ok(two.length<.2*wound.length,'few are wound round hairs of two locs');assert.ok(rows.every(r=>r.crosses===null||list.some(x=>x.id===r.crosses)))
 const kept=open(365,{'hair.separateBy':2}),cared=kept.growthOf(h.id);assert.ok(cared.parted.slid>0);assert.ok(cared.neighbours.every(x=>x.joinedMm===0),'roots that are separated after every wash do not grow together')
 assert.deepEqual(neighboursOf(h,[],s),[])
})
