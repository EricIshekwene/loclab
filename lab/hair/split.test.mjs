// node --test lab/hair/split.test.mjs   One loc that becomes two on a certain day.
import assert from 'node:assert/strict'
import test from 'node:test'
import {sectionsOf} from '../design.js'
import {loadEngine} from '../engine.js'
import {adjacent,partition} from '../grid.js'
import {scalpBase} from '../scalp/settings.js'
import {base} from '../settings.js'
import {Simulation} from '../simulation.js'
import {growTogether,helper} from './crew.js'
import {checkEvents} from './events.js'
import {forgetTold,grownTo,guideFor,isTold,nameOf} from './grown.js'
import {insideFor} from './inside.js'
import {Loc} from './loc.js'
import {gridAt} from './parting.js'
import {between,joined} from './roots.js'
import {hairBase,valuesOf} from './settings.js'
import {books,checkTangles,sameLoc} from './test-tools.mjs'

const usual={...base,...scalpBase,...hairBase,'hair.on':true},one='L01.06',other='L01.06b',both=[one,other],at=day=>({...usual,ageDays:day})
/** A loc of the usual head by name, with what is done to the head, as `loc(name, day)`. Every list begins from nothing, so no loc of an earlier test is used again. */
const head=events=>{const list=checkEvents(events);return (id,day)=>{const s=at(day),h=sectionsOf(s,{},list).map(x=>x.h).find(h=>h.id===id);return h&&{...grownTo(h,s),h}}}
const split=(day,o={})=>({day,kind:'split',where:{locs:[one]},...o}),holesIn=({loc,records})=>new Set(loc.who.subarray(0,records.count)),sum=list=>list.reduce((a,b)=>a+b,0)
/** The loc as it is now, while the kept one grows on. */
const asNow=({given,loc,h})=>new Loc({...given,life:loc.life,care:h.care??[],state:loc.copy()})

test('the hairs of one loc are those of its two halves, and none is lost',()=>{
 for(const day of [60,300]){
  const before=head([])(one,day),now=head([split(day)]),halves=both.map(id=>now(id,day)),was=books(before.loc),is=halves.map(x=>books(x.loc)),[a,b]=halves.map(holesIn),all=holesIn(before)
  assert.ok(Math.abs(sum(is.map(x=>x.made))-was.made)<1e-6,`${was.made} mm of hair became ${is.map(x=>x.made)}`);for(const x of is)assert.ok(x.far<.01)
  assert.equal(a.size+b.size,all.size);for(const k of all)assert.ok(a.has(k)!==b.has(k),`hole ${k}`);assert.ok(Math.abs(a.size-b.size)<.1*all.size)
  // Every shed hair that lay in the loc lies in one of them, or was cut while they came apart.
  const named=l=>l.fallen.map(f=>`${l.who[f.k]}/${f.gen}/${f.part}`),there=new Set(named(before.loc)),kept=halves.flatMap(x=>named(x.loc));assert.equal(new Set(kept).size,kept.length);assert.ok(kept.filter(x=>there.has(x)).length>.8*there.size)
  for(const x of halves){checkTangles(x.loc,`day ${day}`);const {length,width}=x.loc.counts(),{length:L,width:W}=before.loc.counts();assert.ok(width>.5*W&&width<.85*W,`${width} of ${W} mm`);assert.ok(length>.9*L)}
 }
})
test('days one by one, one long step and a loc that was saved in between are the same, also over the day of the split',()=>{
 const now=head([split(75,{tool:0}),{day:90,kind:'wash',where:{locs:[other]}}]);let step;for(let day=70;day<=110;day++)step=now(other,day);const copy=asNow(step)
 const long=head([split(75,{tool:0}),{day:90,kind:'wash',where:{locs:[other]}}])(other,110);sameLoc(copy,long.loc,'day by day')
 const half=head([split(75,{tool:0}),{day:90,kind:'wash',where:{locs:[other]}}])(other,80),saved=structuredClone(half.loc.copy()),opened=new Loc({...half.given,life:half.loc.life,care:long.h.care,state:saved}).to(110);sameLoc(opened,long.loc,'saved and opened')
})
test('until that day nothing is different, and a loc far away never notices',()=>{
 const plain=head([]),now=head([split(75)]);sameLoc(now(one,70).loc,plain(one,70).loc,'before');assert.equal(now(other,70),undefined);sameLoc(now('L05.03',120).loc,plain('L05.03',120).loc,'far away')
 // Going on, going back and going on again leads to the same halves.
 const first=asNow(now(one,120));now(one,40);sameLoc(now(one,120).loc,first,'there and back')
})
test('scissors get through, hands only as far as the loc gives way; a loc that is not open all along is a fork',()=>{
 const gaps=(o,day=400)=>{const now=head([split(day,o)]),[A,B]=both.map(id=>now(id,day).loc);return {A,B,...between(A,B,...both)}}
 const cut=gaps({});assert.equal(cut.hairs.length,0);assert.ok(cut.A.opening.broke>100&&!cut.A.joins.some(Boolean))
 const fork=gaps({upToMm:30});assert.ok(fork.grips.slice(0,2).every(n=>n<joined.touching),fork.grips.join());assert.ok(fork.hairs.length>0);// Heights along the loc: it is shorter than the hair that grew in the same time.
 for(const l of [fork.A,fork.B]){const open=l.placeFromSkin(25),shut=l.placeFromSkin(35);for(let i=0;i<l.size;i++)if(l.hair[i]>0&&(l.at(i)+2<shut||l.at(i)>open))assert.equal(l.joins[i]>0,l.at(i)+2<shut,`piece ${i}, ${l.skin-l.at(i)} mm of growth from the skin`)}
 // A weak pull does not open what a strong one does.
 const weak=gaps({tool:0,force:2}),strong=gaps({tool:0,force:100}),held=x=>x.A.joins.filter(Boolean).length;assert.ok(held(weak)>held(strong),`${held(weak)} and ${held(strong)} pieces are still one`);assert.equal(held(strong),0)
 // What is torn is as flat as half a loc.
 assert.ok(Math.max(...cut.A.flat)>=.5)
})
test('a half is known by its name from then on, and can be split again',()=>{
 const list=[split(75),{day:80,kind:'retwist',where:{locs:[other]}},{day:100,kind:'split',where:{locs:[other]}}],now=head(list),grid=gridAt(usual,checkEvents(list)),names=grid.map(c=>c.id)
 assert.equal(names.length,136);for(const id of [one,other,'L01.06c'])assert.ok(names.includes(id),id);assert.equal(new Set(names).size,136);assert.equal(gridAt(usual,checkEvents(list),74).length,134);assert.equal(gridAt(usual,checkEvents(list),99).length,135)
 const [a,b,c]=[one,other,'L01.06c'].map(id=>grid.find(x=>x.id===id)),old=partition(usual).find(x=>x.id===one),area=x=>Math.abs(x.box[2])*x.box[3];assert.ok(Math.abs(area(a)+area(b)+area(c)-area(old))<1e-12);assert.ok(adjacent(a,b)||adjacent(a,c));assert.ok(adjacent(b,c))
 const last=now('L01.06c',130);checkTangles(last.loc,'a quarter');assert.ok(books(last.loc).far<.01);assert.ok(last.h.was.from[0].was,'it came from a half, which came from the whole')
 assert.throws(()=>head([split(75),{day:60,kind:'wash',where:{locs:[other]}}])(one,80),/no loc called "L01.06b" on this head on day 60/)
})
test('locs that somebody combined come apart where they met, and nobody gets a new name',()=>{
 const pair=[one,'R01.06'],list=[{day:200,kind:'combine',where:{locs:pair}},{day:320,kind:'split',where:{locs:[one]}}],now=head(list),held=day=>{const [A,B]=pair.map(id=>now(id,day).loc);return between(A,B,...pair)}
 assert.ok(held(319).root>joined.grown);const after=held(320);assert.ok(after.grips.every(n=>n<joined.touching),after.grips.join());assert.equal(gridAt(usual,checkEvents(list)).length,134);for(const id of pair)assert.deepEqual(now(id,321).loc.one,[])
})
test('the simulator: both halves side by side, saved, opened, taken back, and taken off the list',async()=>{
 const engine=await loadEngine();await insideFor(valuesOf(hairBase));const sim=new Simulation(engine,'pair').open({'hair.on':true,ageDays:120}),camera={center:[0,0,0],height:200,pitch:0,yaw:0},lines=c=>c.owners().map(h=>h.line)
 sim.selected=one;const start=lines(sim);sim.addEvent({kind:'split',where:{locs:[one]}});assert.deepEqual(sim.pair,[one,'R01.06']);assert.equal(sim.selected,one);assert.equal(sim.cells.length,135);assert.ok(sim.neighbours(one).includes(other))
 sim.showPair(both);sim.addEvent({kind:'wash',where:{locs:[other]}});const file=JSON.parse(JSON.stringify(sim.snapshot({camera})));assert.ok(file.strands.every(h=>!('was' in h)&&!('near' in h)))
 const copy=new Simulation(engine,'pair');copy.restore(file);assert.deepEqual(copy.pair,both);assert.deepEqual(lines(copy),lines(sim))
 // A day before the split knows only the whole loc, so the view goes back to the two at the crown.
 sim.grow({ageDays:100});assert.deepEqual(sim.pair,[one,'R01.06']);assert.equal(sim.cells.length,134);sim.undo();assert.deepEqual(sim.pair,both)
 // Without the split nobody can have washed the second half.
 sim.takeNotices();sim.removeEvent(1);assert.equal(sim.events.length,0);assert.match(sim.takeNotices()[0].text,/^1 entry of the care list names/);assert.deepEqual(lines(sim),start);sim.undo();assert.equal(sim.events.length,2)
 assert.throws(()=>sim.addEvent({kind:'wash',where:{locs:['L09.99']}}),/no loc called/);assert.equal(sim.events.length,2);assert.throws(()=>sim.adjust(other,{u:1}),/day 0/)
})
test('hairs that a hand pulled out today came out before the loc was split',async()=>{
 const engine=await loadEngine(),sim=new Simulation(engine,'pair').open({'hair.on':true,ageDays:120});sim.living.lost=()=>[{owner:one,serial:5,state:'out',stubMm:0,kept:false}]
 const {loc}=head([])(one,120),who=loc.who[5];sim.addEvent({kind:'split',where:{locs:[one]}});assert.deepEqual(sim.events.map(e=>e.kind),['pluck','split']);delete sim.living.lost
 const halves=both.map(id=>sim.cells.find(c=>c.id===id)),all=head(sim.events),out=both.map(id=>all(id,120)).filter(x=>x.loc.who.includes(who));assert.equal(halves.length,2);assert.equal(out.length,1);assert.equal(out[0].loc.lengthOf(out[0].loc.who.indexOf(who)),0)
})
test('workers that are stopped before the day of the split give the locs of that day',async()=>{
 const list=checkEvents([split(500)]),settings=at(700),items=sectionsOf(settings,{},list).map(({h},place)=>({h,place})).filter(({h})=>both.includes(h.id)||h.id==='R01.06'),hands=[helper(),helper()].map(work=>async message=>structuredClone(work(structuredClone(message))))
 forgetTold();const {day,stopped}=await growTogether({items,settings,hands,stopped:()=>true});assert.ok(stopped&&day<500,`day ${day}`)
 const s=at(day),{h}=sectionsOf(s,{},list).find(({h})=>h.id===one);assert.equal(h.was,undefined);assert.ok(isTold(nameOf(h,s)));const given=guideFor(h,s);forgetTold();assert.deepEqual(guideFor(h,s),given)
 await growTogether({items,settings,hands});for(const {h} of items)assert.ok(isTold(nameOf(h,settings)),h.id)
})
