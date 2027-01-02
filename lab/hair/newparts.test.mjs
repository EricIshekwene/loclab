// node --test lab/hair/newparts.test.mjs   Hair that is sorted to another grid on a certain day.
import assert from 'node:assert/strict'
import {after as last,test} from 'node:test'
import {Worker} from 'node:worker_threads'
import {sectionsOf,ungrown} from '../design.js'
import {loadEngine} from '../engine.js'
import {footprint} from '../follicles.js'
import {adjacent,partition} from '../grid.js'
import {patterns} from '../settings.js'
import {Simulation} from '../simulation.js'
import {growTogether} from './crew.js'
import {checkEvents,eventKind} from './events.js'
import {forgetTold,grownTo,guideFor,hairsAlong,isTold,nameOf} from './grown.js'
import {insideFor} from './inside.js'
import {looks} from './lists.js'
import {aboveOf,Loc,starts} from './loc.js'
import {gridAt,standingOn,told} from './parting.js'
import {crossing,rulerOf} from './roots.js'
import {hairBase,valuesOf} from './settings.js'
import {asNow,at,books,checkTangles,head,sameLoc,usual} from './test-tools.mjs'

const one='L01.06',parts=(day,count,o={})=>({day,kind:'newpart',count,...o}),sum=list=>list.reduce((a,b)=>a+b,0),long=l=>sum(l.body().map(p=>p.long)),stands=l=>Array.from({length:l.holes},(_,k)=>k).filter(k=>l.lengthOf(k)>0)
const crosses=l=>crossing(l,rulerOf(l),true).length,same=(a,b)=>a.every((x,i)=>x===b[i]),comes=h=>h.was.from.filter(f=>same(f.to,h.box)).map(f=>f.id)
/** Names of the sections after new parts that have something to do with some of the locs that were there before. */
const after=(list,ids,more={})=>[...told({...usual,...more},checkEvents(list),()=>1)].filter(([,{was}])=>was.from.some(f=>ids.includes(f.cell.id))).map(([id])=>id)
const named=l=>l.fallen.map(f=>`${l.who[f.k]}/${f.gen}/${f.part}`)

test('every hair goes to the section of its root or stays with the loc that it lies in, and none is lost',()=>{
 for(const [day,count,pattern] of [[20,150,0],[200,100,0],[200,134,2]]){
  // Three locs side by side, and every section that gets something of them.
  const list=[parts(day,count,{pattern})],was=head([]),now=head(list),ids=[one,'L02.06','L01.07'],olds=ids.map(id=>asNow(was(id,day))),news=after(list,ids).map(id=>now(id,day)).map(x=>({...x,loc:asNow(x)}))
  for(const {loc,h} of news){const say=`${h.id} of ${count} on day ${day}`;checkTangles(loc,say);assert.ok(books(loc).far<1e-9,say);assert.equal(crosses(loc),0,`${say}: no hair crosses a part`);assert.ok(loc.closed.every((x,i)=>!loc.hair[i]||loc.at(i)<0||loc.at(i)>loc.skin-6||x),`${say}: all of it is gathered`)}
  const hole=new Map(news.flatMap(({loc})=>Array.from(loc.who.subarray(0,loc.holes),(w,k)=>[w,[loc,k]]))),lies=new Map(news.flatMap(({loc})=>named(loc).map(name=>[name,loc])));let holes=0,left=0,mm=0,gone=0,shed=0,there=0
  for(const l of olds){
   for(let k=0;k<l.holes;k++){holes++;const at=hole.get(l.who[k]);if(!at){left++;continue}const [n,j]=at;assert.equal(n.clock.generation[j],l.clock.generation[k]);assert.equal(n.clock.born[j],l.clock.born[k]);
    // What stands is as long as before, or it was cut free, and then the rest of it lies in the loc that it came from, unless that did not hold it.
    if(l.lengthOf(k)>0){const a=l.lengthOf(k),b=n.lengthOf(j);assert.ok(b<=a+1e-9);mm+=a;if(b<a-1e-9){const other=lies.get(`${l.who[k]}/${l.clock.generation[k]}/${l.breaks[k]}`);if(!other)gone+=a-b}}}
   for(const name of named(l)){shed++;if(lies.has(name))there++}
  }
  assert.ok(left<.02*holes,`${left} of ${holes} holes are in no section`);assert.ok(gone<.03*mm,`${gone} of ${mm} mm went with a neighbour`);
  // A shed hair that was only held by hair that leaves drops out, and is counted. In old locs that is rare; coils of three weeks hold little yet.
  const out=sum(news.map(({h,loc})=>loc.lost-sum(h.was.from.filter(f=>same(f.to,h.box)).map(f=>asNow(was(f.id,day)).lost))));assert.ok(there+out>=shed,`${there} of ${shed} shed hairs are there, ${out} dropped out`);assert.ok(there>(day>100?.95:.5)*shed,`${there} of ${shed} shed hairs are still there`)
 }
})
test('a loc keeps its length when it moves; what it loses at the root is cut where it begins',()=>{
 // New parts end with a retwist, and that draws the loose hair at the roots out. So they are compared with a retwist of the same day.
 const was=head([{kind:'retwist',day:200}]),now=head([parts(200,150)])
 for(const id of [one,'L02.03','R05.02']){
  const x=now(id,200),l=asNow(x),[from]=comes(x.h),old=asNow(was(from,200)),w=l.worked.at(-1);assert.deepEqual(w.locs,[from]);assert.equal(w.kind,'newpart');assert.ok(Math.abs(long(l)-long(old))<.03*long(old),`${from} was ${long(old)} mm long, ${id} is ${long(l)}`)
  // Hairs of this section that came out of other locs are as long as the loose hair was, those of the loc itself reach down to its end as before.
  const mine=new Set(old.who),own=[],others=[];for(const k of stands(l))(mine.has(l.who[k])?own:others).push(l.lengthOf(k));const far=list=>list.sort((a,b)=>a-b)[Math.floor(.9*list.length)];assert.ok(others.length>20);assert.ok(w.cut>.5*others.length);assert.ok(far(others)<.6*far(own),`${far(others)} and ${far(own)} mm`)
  // It holds as well as before further out, where nothing has changed.
  const bears=(l,mm)=>l.strength()[l.pieceAt(l.placeFromTip(mm))];assert.ok(bears(l,20)>.8*bears(old,20),`${bears(l,20)} N instead of ${bears(old,20)}`)
 }
})
test('hair that goes to another loc takes the way there at once, and no root is drawn tighter than that of a loc that always stood there',async()=>{
 const list=[parts(120,70,{pattern:2})],was=head([]),now=head(list);let came=0
 for(const id of [one,'L02.05','R03.04']){
  const x=now(id,120),l=asNow(x),mine=new Set(comes(x.h).flatMap(from=>[...asNow(was(from,120)).who]));for(const k of stands(l))if(!mine.has(l.who[k])){came++;assert.equal(l.run[k],l.runNext[k],`${id}: hair ${k}`)}
  // The way ends at the edge of the gathered hair in the middle of the new section: shorter than the distance to the middle by the half width of a neck.
  const less=sum(Array.from({length:l.holes},(_,k)=>Math.hypot(l.plot.x[k],l.plot.y[k])-l.runNext[k]))/l.holes;assert.ok(less>1&&less<4,`${id}: the way is ${less} mm shorter than the distance to the middle`)
 }
 assert.ok(came>1200,`${came} hairs have changed their loc`)
 // 18 days after a retwist: how far a hair gets from its hole with its first 6 mm.
 const engine=await loadEngine(),taut=async(events,more,day)=>{
  const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:1,...more});if(events.length)sim.setEvents(events);await sim.grow({ageDays:day});const s=sim.settings,block=await insideFor(valuesOf(s))
  return sim.strands.slice(0,2).map(h=>{const count=footprint(h,s).hairs,{loc}=grownTo(h,s,count);let all=0,straight=0;assert.equal(loc.day-loc.past.retwists.at(-1),18);hairsAlong(h,s,count,{block,every:.25,want:()=>false,stubs:()=>7},y=>{if(!y.standing||y.mm<12)return;const n=3*Math.min(y.count-1,Math.round(6/y.step)),p=y.points;all++;straight+=Math.hypot(p[n]-p[0],p[n+1]-p[1],p[n+2]-p[2])>.9*n/3*y.step});return straight/all})
 }
 const [always,parted]=[await taut([],{count:70,pattern:1},200),await taut(list,{},212)];always.forEach((a,i)=>{assert.ok(a<.12,`${a} of a loc that always stood there`);assert.ok(parted[i]<a+.04,`${parted[i]} of the hairs are taut after new parts, ${a} without them`)})
})
test('where no loc comes to, the loose hair starts one',()=>{
 const list=[parts(300,200)],now=head(list),cells=gridAt(usual,checkEvents(list)),empty=cells.filter(c=>!c.from.some(f=>f.to===c.box));assert.equal(cells.length,200);assert.equal(empty.length,66)
 const {id}=empty.find(c=>c.id.startsWith('L02')),x=now(id,300),l=asNow(x);assert.deepEqual(l.worked.at(-1).locs,[]);assert.ok(stands(l).length>200)
 // It is as short as the loose hair was, turned like the coils with which this person once began, and it grows into a loc of its own.
 const near=asNow(now(cells.find(c=>adjacent(c,cells.find(o=>o.id===id))&&!empty.includes(c)).id,300));assert.ok(long(l)<.3*long(near),`${long(l)} and ${long(near)} mm`);assert.ok(stands(l).every(k=>l.lengthOf(k)<60));assert.ok(l.order[l.pieceAt(l.skin-5)]>.5);assert.equal(l.counts().locked,0)
  // Under it stays the loose hair of every start. New parts are a day with a retwist, and that hair is twisted in the way of this person.
  const above=aboveOf(starts[usual['hair.start']],valuesOf(usual));assert.ok(above>10);const far=l.body().filter(p=>p.place+2<=l.skin-above);assert.ok(far.length>0);for(const p of far)assert.equal(l.style[p.i],looks+usual['hair.start'],`${l.skin-p.place} mm from the skin`);assert.ok(l.style[l.pieceAt(l.skin-6)]<looks)
 const later=asNow(now(id,700));assert.ok(long(later)>long(l)+40);assert.ok(later.counts().locked>.3,`${later.counts().locked} of it is locked`);assert.ok(books(later).far<1e-9)
})
test('two locs that come to one section are made one with a hook; locs that were one already are not',()=>{
 const now=head([parts(300,60)]),cells=gridAt(usual,checkEvents([parts(300,60)])),c=cells.find(c=>c.from.filter(f=>f.to===c.box).length===2&&c.id.startsWith('L')),l=asNow(now(c.id,300)),ids=comes(now(c.id,300).h),olds=ids.map(id=>asNow(head([])(id,300)));assert.deepEqual(l.worked.at(-1).locs,ids)
 // More holds than both had before, by about what a hook makes (`hookedLoops` .01 for each mm), and hair of both lies at every place of the shorter one.
 const mid=l.placeFromTip(.5*Math.min(...olds.map(long))),holds=(l,x)=>l.tangled[l.pieceAt(x)]/l.hair[l.pieceAt(x)];const mm=olds.map(o=>o.hair[o.pieceAt(mid)]),mean=sum(olds.map((o,i)=>holds(o,mid)*mm[i]))/sum(mm);assert.ok(holds(l,mid)>mean+.008,`${holds(l,mid)} tangles per mm of hair, before ${mean}`)
 assert.ok(l.hairs[l.pieceAt(mid)]>.8*sum(olds.map(o=>o.hairs[o.pieceAt(mid)])));assert.ok(books(l).far<1e-9);checkTangles(l,c.id)
 // The same grid again after two locs were combined: both are in one place now, and the other place starts anew. No hook: they have been one for a hundred days.
 const pair=[one,'R01.06'],combined=[{day:200,kind:'combine',where:{locs:pair}},parts(300,134)],two=head(combined),there=pair.map(id=>two(id,300)),stay=there.find(x=>comes(x.h).length);assert.deepEqual(there.map(x=>comes(x.h).length).sort(),[0,2])
 const m=asNow(stay),hooks=x=>sum([...x.hooked]),before=pair.map(id=>asNow(head(combined.slice(0,1))(id,300)));assert.ok(hooks(m)<=sum(before.map(hooks))*1.02+5,`${hooks(m)} hooks, before ${before.map(hooks)}`);assert.deepEqual(m.one,[]);assert.ok(books(m).far<1e-9)
})
test('the same grid again changes nothing but the retwist',()=>{
 const l=asNow(head([parts(200,134)])(one,200)),old=asNow(head([{day:200,kind:'retwist'}])(one,200)),x=l.counts(),y=old.counts();assert.equal(l.worked.at(-1).cut,0);assert.equal(l.count,old.count);assert.equal(x.standing,y.standing);assert.equal(x.held,y.held);assert.ok(Math.abs(long(l)-long(old))<.01*long(old));assert.ok(Math.abs(x.grams-y.grams)<1e-6*y.grams)
})
test('days one by one, one long step and a loc that was saved in between are the same, also over the day of the new parts',()=>{
 const list=[parts(75,100,{pattern:3}),{day:90,kind:'wash',where:{locs:[one]}}],now=head(list);let step;for(let day=72;day<=104;day++)step=now(one,day);const copy=asNow(step),full=head(list)(one,104);sameLoc(copy,full.loc,'day by day')
 const half=head(list)(one,80),opened=new Loc({...half.given,life:half.loc.life,care:full.h.care,state:structuredClone(half.loc.copy())}).to(104);sameLoc(opened,full.loc,'saved and opened');assert.deepEqual(opened.worked,full.loc.worked)
 // Until that day nothing is different. Going back and on again leads to the same.
 sameLoc(now(one,70).loc,head([])(one,70).loc,'before');sameLoc(now(one,104).loc,full.loc,'there and back')
})
test('the day of new parts is a day with a retwist, and the next one is counted from there',()=>{
 const turned=(list,day=300)=>asNow(head(list)(one,day)).past.retwists,plain=turned([]),now=turned([parts(200,150)]);assert.ok(now.includes(200)&&!plain.includes(200));assert.deepEqual(now.filter(d=>d<200),plain.filter(d=>d<200));const next=now.find(d=>d>200);assert.ok(next-200>=28&&next-200<=49,`day ${next}`)
 // Nobody who never retwists gets a new habit by it.
 assert.deepEqual(asNow(head([parts(200,150)],{'hair.retwistEvery':0})(one,400)).past.retwists,[200])
})
test('names mean the grid of their day, and parts can be drawn again and again',()=>{
 const list=[{day:50,kind:'split',where:{locs:[one]}},{day:60,kind:'retwist',where:{locs:['L01.06b']}},parts(100,60,{pattern:2}),{day:120,kind:'cut',fromTipMm:10,where:{locs:[one]}},{day:140,kind:'split',where:{locs:[one]}},parts(180,150)],checked=checkEvents(list),count=day=>gridAt(usual,checked,day).length
 assert.deepEqual([0,49,50,99,100,139,140,179,180,400].map(count),[134,134,135,135,60,60,61,61,150,150]);const now=head(list),l=asNow(now(one,220));assert.ok(books(l).far<1e-9);checkTangles(l,'after all of it');assert.ok(l.fallenCount>50)
 // The pattern stays what it was made to be.
 const box=(grid,id)=>grid.find(c=>c.id===id).box;assert.deepEqual(box(gridAt(usual,checked),one),partition({...usual,count:150,pattern:1}).find(c=>c.id===one).box)
 assert.throws(()=>head([parts(100,60),{day:120,kind:'wash',where:{locs:['L06.03']}}])(one,130),/no loc called "L06.03" on this head on day 120/)
 // What was to be done to one loc again and again is over; what the whole head gets again and again goes on.
 const again=head([{day:30,kind:'brush',every:3,times:0},{day:40,kind:'brush',every:10,times:0,where:{locs:[one]}},parts(100,150)])(one,131).h.care;assert.deepEqual(again.map(e=>[e.kind,e.day]),[['brush',30],['retwist',100]])
})
test('loose hair can be started again with another number of locs',()=>{
 const free=[{day:200,kind:'combout',minutes:240}],start=(count,how)=>({day:200,kind:'start',count,how}),now=head([...free,start(90,2)]),x=now(one,200),l=asNow(x);assert.equal(gridAt(usual,checkEvents([...free,start(90,2)])).length,90)
 // Every hair that is combed out goes whole to its new section, and it is braided there.
 assert.equal(l.worked.at(-1).cut,0);assert.deepEqual(l.worked.at(-1).locs,[]);assert.equal(l.style[l.pieceAt(l.placeFromTip(.5*long(l)))],looks+2);assert.ok(books(l).far<1e-9)
 assert.equal(gridAt(usual,checkEvents([...free,start(0,2)])).length,134);for(const [e,why] of [[start(3,0),/at least 5 locs/],[{...start(60,0),where:{locs:[one]}},/whole head/]])assert.throws(()=>checkEvents([e]),why)
})
test('few and very many locs, and a hole that stood outside the old parts',()=>{
 for(const count of [5,24,800]){const list=[parts(30,count)],cells=gridAt(usual,checkEvents(list));assert.equal(cells.length,count);assert.equal(new Set(cells.map(c=>c.id)).size,count);const l=asNow(head(list)(cells.at(-1).id,count===5?30:60));assert.ok(books(l).far<1e-9,`${count} locs`);checkTangles(l,`${count} locs`)}
 // Hair at the edge that was in no loc: it has lived from day 0 like all the others, and is as long as its clock says.
 const x=head([parts(200,150)])('L01.01',200),l=asNow(x),had=new Set(x.h.was.from.flatMap(f=>[...asNow(head([])(f.id,200)).who])),edge=stands(l).filter(k=>!had.has(l.who[k]));assert.ok(edge.length>5,`${edge.length} hairs`);assert.ok(sum(edge.map(k=>l.lengthOf(k)))/edge.length>40)
})
test('the form offers the patterns of the grid, and number and pattern both count',()=>{
 const grid=o=>JSON.stringify(gridAt(usual,checkEvents([{day:9,kind:'newpart',...o}])).map(c=>c.box)),all=[{},{count:90},{pattern:3},{count:90,pattern:3}].map(grid);assert.equal(new Set(all).size,4);assert.equal(JSON.stringify(gridAt(usual,checkEvents([{day:9,kind:'start',count:90}])).map(c=>c.box)),all[1])
 assert.deepEqual(eventKind.newpart.options.find(o=>o.key==='pattern').options,['As before',...patterns]);assert.equal(sectionsOf(at(210),{},checkEvents([parts(200,77)])).length,77);assert.throws(()=>checkEvents([{...parts(3,77),where:{region:'back'}}]),/whole head/)
})

test('the simulator: a full head is parted anew, own values stay with the locs of day 0, and a name that means another place is not selected any more',async()=>{
 const engine=await loadEngine(),id='R04.05',camera={center:[0,0,0],height:200,pitch:0,yaw:0},place=(c,of=id)=>c.strands.find(h=>h.id===of).p,lines=c=>c.strands.map(h=>h.line);await insideFor(valuesOf(hairBase))
 const sim=new Simulation(engine,'head').open({'hair.on':true,ageDays:6}),usualPlace=place(sim);sim.adjust(id,{u:12,v:-9});const moved=place(sim);assert.notDeepEqual(moved,usualPlace);sim.selected=id;sim.addEvent({kind:'newpart'});assert.equal(sim.selected,id);assert.deepEqual(sim.pair,[one,'R01.06'])
 sim.undo();sim.addEvent({kind:'newpart',count:150});assert.equal(sim.cells.length,150);assert.equal(sim.selected,'');assert.deepEqual(sim.strands.map(h=>h.id),sim.cells.map(c=>c.id));assert.ok(sim.strands.every(h=>h.L>1))
 assert.deepEqual(place(sim),sectionsOf(sim.settings,{},sim.events).find(({h})=>h.id===id).h.p);assert.throws(()=>sim.adjust(id,{u:1}),/day 0/)
 // The days before have the old locs with the own values, and a saved head is the same again.
 sim.grow({ageDays:5});assert.equal(sim.strands.length,134);assert.deepEqual(place(sim),moved);sim.undo();const now=lines(sim),copy=new Simulation(engine,'head');copy.restore(JSON.parse(JSON.stringify(sim.snapshot({camera}))));assert.deepEqual(lines(copy),now);assert.deepEqual(copy.edits,sim.edits)
 sim.undo();assert.equal(sim.strands.length,134);assert.deepEqual(place(sim),moved);sim.redo();assert.deepEqual(lines(sim),now)
})

/** Three workers, and what each of them was asked for. */
const script=`const {parentPort}=require('node:worker_threads');const ready=import(${JSON.stringify(new URL('./crew.js',import.meta.url).href)}).then(({helper})=>helper());
parentPort.on('message',async({id,message})=>{const work=await ready;try{parentPort.postMessage({id,answer:work(message)})}catch(e){parentPort.postMessage({id,error:e.stack})}})`
const workers=Array.from({length:3},()=>new Worker(script,{eval:true})),sent=[],hands=workers.map((w,hand)=>{let n=0;const open=new Map();w.on('message',({id,answer,error})=>{const {resolve,reject}=open.get(id);open.delete(id);if(error)reject(Error(error));else resolve(answer)});return message=>new Promise((resolve,reject)=>{sent.push({hand,...message});open.set(++n,{resolve,reject});w.postMessage({id:n,message})})})
last(()=>Promise.all(workers.map(w=>w.terminate())))
test('several workers make the same head, each old loc grows in one or two of them, and a stop leaves the locs of that day',async()=>{
 const list=checkEvents([parts(30,90),{day:40,kind:'split',where:{locs:[one]}},{day:45,kind:'wash'}]),all=day=>{const s=at(day);return {settings:s,items:ungrown(s,{},null,list).slice(0,24)}},check=({settings,items},what)=>{for(const {h} of items)assert.ok(isTold(nameOf(h,settings)),`${what}: ${h.id}`);const got=items.map(({h})=>guideFor(h,settings));forgetTold();items.forEach(({h},i)=>assert.deepEqual(got[i],guideFor(h,settings),`${what}: ${h.id}`))}
 forgetTold();const head=all(50),rounds=[];assert.equal(head.items.length,24);assert.deepEqual(await growTogether({...head,hands,onRound:r=>rounds.push(r.day)}),{day:50,stopped:false});assert.ok(rounds.every((d,i)=>d<50&&(!i||d>rounds[i-1])),rounds.join());check(head,'together')
 const old=sent.filter(m=>m.until===30).flatMap(m=>m.items.map(x=>x.h.id)),made=sent.filter(m=>m.make),times=new Map();for(const id of old)times.set(id,(times.get(id)??0)+1);assert.ok(old.length<1.35*times.size&&[...times.values()].every(n=>n<3),`${times.size} old locs grow ${old.length} times`);assert.ok(made.length>8&&made.length<24);assert.equal(sent.filter(m=>m.given).length,made.length)
 // Going on from there nobody makes anything again, and none of the old locs is needed.
 sent.length=0;const later=all(70);await growTogether({...later,hands});assert.ok(!sent.some(m=>m.make||m.given||m.until<70));check(later,'further')
 // Stopped before the day of the new parts and after it: the locs that stand on the head on that day are known, the old or the new ones.
 for(const [seed,parted,turns] of [[5,4000,0],[6,30,1]]){
  const s={...at(5000),seed},items=ungrown(s,{},null,checkEvents([parts(parted,90)])).slice(0,9);let asked=0;const {day,stopped}=await growTogether({items,settings:s,hands,stopped:()=>asked++>=turns}),then={...s,ageDays:day},stand=items.flatMap(({h})=>standingOn(h,day))
  assert.ok(stopped&&day<4000&&day>=(parted<4000?parted:1),`day ${day}`);assert.ok(stand.length>=9&&stand.every(h=>isTold(nameOf(h,then))&&!!h.was===day>=parted));const got=guideFor(stand[3],then);forgetTold();assert.deepEqual(got,guideFor(stand[3],then))
 }
})
