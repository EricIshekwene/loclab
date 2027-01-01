import test from 'node:test'
import assert from 'node:assert/strict'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {hairBase} from '../settings.js'
import {footprint} from '../follicles.js'
import {checkEvents} from './events.js'
import {careOf} from './care.js'
import {growOn,grownTo,guideFor,hairsAlong,holesIn,livesOf,sectionOf} from './grown.js'
import {insideFor} from './inside.js'
import {Life} from './life.js'
import {Loc} from './loc.js'
import {valuesOf} from './settings.js'
import {summaryOf} from './summary.js'

const engine=await loadEngine(),sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:60}),base=sim.settings,[one,two]=sim.strands,count=footprint(one,base).hairs
const careFor=(events,h)=>careOf(checkEvents(events),[one,two],h=>footprint(h,base).hairs).get(h.id)??[]
const on=(day,events=[],h=one)=>grownTo({...h,care:careFor(events,h)},{...base,ageDays:day},footprint(h,base).hairs)
/** All lists of a loc as text, to compare two of them bit for bit. */
const print=({loc})=>JSON.stringify([loc.day,loc.parted,...loc.copy().own.slice(1).map(l=>[...l])])
/** The same loc made by itself, from day 0 in one go, without anything that is kept. */
const anew=(day,events=[],h=one)=>{const care=careFor(events,h),{given}=sectionOf(h,base,footprint(h,base).hairs);return {loc:new Loc({...given,life:new Life({seed:given.seed,values:given.values,care:care.filter(e=>e.head)}),care}).to(day)}}

test('what is asked for today is done at once, and gives the same as a head that has lived with it from the start',()=>{
 const list=[{day:100,kind:'wash',minutes:8},{day:100,kind:'interlock'},{day:100,kind:'pluck',hairs:25,where:{locs:[one.id]}},{day:100,kind:'cut',fromTipMm:12}]
 for(let n=1;n<=list.length;n++){on(100,list.slice(0,n-1));const quick=print(on(100,list.slice(0,n)));assert.equal(quick,print(anew(100,list.slice(0,n))),`after act ${n} of ${list.length}`)}
 const next=print(on(160,list));assert.equal(next,print(anew(160,list)))
})
test('taking something back gives the loc as it was, also in the past, and tomorrow changes nothing today',()=>{
 const plain=print(anew(100,[])),wash=[{day:100,kind:'wash'}];assert.notEqual(print(on(100,wash)),plain);assert.equal(print(on(100,[])),plain);assert.notEqual(print(on(100,[{day:40,kind:'cut',fromTipMm:5}])),plain);assert.equal(print(on(100,[])),plain);assert.equal(print(on(100,[{day:101,kind:'cut',fromTipMm:5}])),plain)
})
test('an act that takes the place of a habit, or a night of its own, is right also when it comes later',()=>{
 const {loc}=anew(1),life=loc.life,washed=[...Array(200).keys()].find(d=>life.on(d).washed)+1,twisted=[...Array(200).keys()].find(d=>life.on(d).retwisted)+1
 for(const [day,event] of [[washed,{kind:'wash',minutes:9}],[twisted,{kind:'interlock'}],[80,{kind:'sleep',cover:0}],[80,{kind:'habits',washEvery:3}]]){on(day);const list=[{day,...event}],quick=print(on(day,list));assert.equal(quick,print(anew(day,list)),event.kind);on(day);on(day,list);assert.equal(print(on(day+30,list)),print(anew(day+30,list)),event.kind+', 30 days later')}
})
test('care of one loc leaves its neighbour as it is',()=>{
 const list=[{day:50,kind:'cut',fromTipMm:20,where:{locs:[one.id]}},{day:55,kind:'wash',where:{locs:[one.id]}}],was=print(anew(60,[],two));assert.equal(print(on(60,list,two)),was);assert.ok(on(60,list).loc.cutMm>1000)
})
test('a cut loc ends blunt: every hair that ran past the cut ends at it, and in the drawing nothing hangs below',async()=>{
 const s={...base,ageDays:60},[block]=await insideFor(valuesOf(s)),cut=careOf(checkEvents([{day:60,kind:'cut',fromTipMm:15}]),[one,two],()=>count).get(one.id)
 /** Share of the drawn tips that lie in the last 3 mm of the loc, and the farthest that hair hangs below its end. */
 const drawn=care=>{const h={...one,care},guide=guideFor(h,s,count),end=h.line.at(-1),before=h.line.at(-2),down=[0,1,2].map(c=>end[c]-before[c]),long=Math.hypot(...down);let near=0,all=0,below=0;h.L=guide.length;const top=h.line[0];h.line=h.line.map((_,j)=>[top[0],top[1],top[2]-guide.length*j/(h.line.length-1)]);const low=h.line.at(-1)[2];hairsAlong(h,s,count,{block,every:.4},x=>{if(!x.whole)return;const z=x.points[3*x.count-1]-low;all++;if(Math.abs(z)<3)near++;for(let i=0;i<x.count;i++)below=Math.max(below,low-x.points[3*i+2])});return {share:near/all,below,length:guide.length,long}}
 const {loc:was}=grownTo(one,s,count),tips=Array.from({length:count},(_,k)=>was.tipOf(k)),roots=Array.from({length:count},(_,k)=>was.rootOf(k)),x=was.placeFromTip(15),{loc}=grownTo({...one,care:cut},s,count);let past=0
 for(let k=0;k<count;k++)if(!loc.out[k]&&roots[k]>x){if(tips[k]<x){past++;assert.equal(loc.tipOf(k),x)}else assert.equal(loc.tipOf(k),tips[k])}assert.ok(past>100)
 const before=drawn([]),after=drawn(cut);assert.ok(Math.abs(before.length-after.length-15)<2.5,`${before.length} mm before, ${after.length} mm after`);assert.ok(after.share>2*before.share,`${after.share} of the tips lie at the end after the cut, ${before.share} before`);assert.ok(after.below<3,`${after.below} mm below the end`)
})
test('growth since the last retwist starts again with every one, by habit or asked for',()=>{
 const s=day=>({...base,ageDays:day}),none={...base,'hair.retwistEvery':0,ageDays:90},h={...one,care:[]},grown=summaryOf(h,none);assert.ok(Math.abs(grown.since-grown.grown)<1e-9);assert.equal(grown.sinceRetwist,null)
 const care=careOf(checkEvents([{day:80,kind:'retwist'}]),[one,two],()=>count).get(one.id),a=summaryOf({...one,care},s(80)),b=summaryOf({...one,care},s(90));assert.equal(a.since,0);assert.equal(a.sinceRetwist,0);assert.equal(b.sinceRetwist,10);assert.ok(b.since>1.5&&b.since<5,`${b.since} mm in ten days`)
})
test('the holes of all sections together make the density of the person',()=>{
 const full=new Simulation(engine,'head').open({...hairBase,'hair.on':true,ageDays:0}),s=full.settings;let holes=0,area=0;for(const h of full.strands){const f=footprint(h,s);assert.equal(holesIn(h,s),f.hairs);assert.equal(sectionOf(h,s,f.hairs).first.count,f.hairs);holes+=f.hairs;area+=f.area}
 const v=valuesOf(s),growing=holes/area*100;assert.ok(growing>.85*v.density&&growing<1.35*v.density,`${growing.toFixed(0)} holes per cm², ${v.density} hairs`)
})
test('the guide of the motion engine has width and hair at every joint, on every day',()=>{
 for(let day=0;day<=400;day+=day<120?1:7){const g=guideFor(one,{...base,ageDays:day},count);assert.ok(Math.min(...g.radii)>.2,`day ${day}: half width ${Math.min(...g.radii)}`);assert.ok(Math.min(...g.area)>0,`day ${day}`);assert.ok(g.length>5&&g.radii.length>=4)}
})
test('an earlier day and another past come from the nearest mark, and are the same as from day 0',()=>{
 const wash=[{day:260,kind:'wash',where:{locs:[one.id]}}],early=[{day:47,kind:'cut',fromTipMm:4},...wash],S=on(700);assert.ok(S.marks.length>=2&&S.marks.length<=6,`${S.marks.length} marks`)
 for(const [day,events] of [[699],[701],[430],[90],[7],[431],[300,wash],[700,wash],[259,wash],[260,wash],[700,early],[46,early],[700],[1500],[699]])assert.equal(print(on(day,events)),print(anew(day,events)),`day ${day} with ${JSON.stringify(events??[])}`)
 assert.ok(S.marks.length<=6&&S.marks.every((m,i)=>!i||m.day>S.marks[i-1].day))
 // Going back is much less work than starting again.
 on(1500);const t=performance.now();on(1499);const back=performance.now()-t,u=performance.now();anew(1499);const from0=performance.now()-u;assert.ok(back<.6*from0,`${back.toFixed(1)} against ${from0.toFixed(1)} ms`)
})
test('a loc that grows on is not lost when an older picture of it is still drawn',()=>{
 const s={...base,ageDays:3000},n=footprint(two,base).hairs,at=day=>on(day,[],two),grow=day=>growOn({...two},s,n,day);at(200);grow(900);const {loc}=at(200);assert.equal(loc.day,200);assert.equal(grow(901),901);assert.equal(at(200).loc,loc);assert.equal(grow(905),905);assert.equal(print(at(905)),print(anew(905,[],two)))
})
test('what befell a hole is part of its life, also where only the guide of the loc is known',()=>{
 // Tight retwists every week close holes, a pulled-out hair comes back later, and a shock lets many fall at once. None of it is in the settings or in the list for a single hole.
 const s={...base,ageDays:400,'hair.retwistEvery':7,'hair.retwistPull':3},care=careFor([{day:200,kind:'pluck',hairs:25,where:{locs:[one.id]}},{day:250,kind:'shed',share:40}],one),h={...one,care},g=guideFor(h,s,count),known={...one,care};Object.defineProperty(known,'_touched',{value:structuredClone(g.touched)})
 const {loc}=grownTo(h,s,count),{clock}=loc,alone=livesOf(h,s,count),told=livesOf(known,s,count);let closed=0;assert.ok(g.touched.length>25)
 for(let k=0;k<count;k++){const a=alone(k),b=told(k);assert.deepEqual(b,a,`hole ${k}`);assert.equal(a.generation,clock.generation[k]);assert.equal(a.stage,clock.phase(k));if(clock.next[k]===Infinity)closed++}
 assert.ok(closed>0,'tight retwists closed some holes');assert.deepEqual(told(5,150),alone(5,150))
})
