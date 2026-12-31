// node --test lab/hair/crew.test.mjs   Locs that grow side by side in several workers are the same as locs that grow alone, also when growing is stopped.
import assert from 'node:assert/strict'
import {after,test} from 'node:test'
import {Worker} from 'node:worker_threads'
import {ungrown} from '../design.js'
import {loadEngine} from '../engine.js'
import {footprint} from '../follicles.js'
import {Simulation} from '../simulation.js'
import {growTogether} from './crew.js'
import {forgetTold,grownTo,guideFor,isTold,nameOf} from './grown.js'
import {insideAll} from './inside.js'

const script=`const {parentPort}=require('node:worker_threads');const ready=import(${JSON.stringify(new URL('./crew.js',import.meta.url).href)}).then(({helper})=>helper());
parentPort.on('message',async({id,message})=>{const work=await ready;try{parentPort.postMessage({id,answer:work(message)})}catch(e){parentPort.postMessage({id,error:e.message})}})`
const workers=Array.from({length:3},()=>new Worker(script,{eval:true})),sent=[]
const hands=workers.map((w,i)=>{let n=0;const open=new Map();w.on('message',({id,answer,error})=>{const {resolve,reject}=open.get(id);open.delete(id);if(error)reject(Error(error));else resolve(answer)});return message=>new Promise((resolve,reject)=>{sent.push({hand:i,...message});open.set(++n,{resolve,reject});w.postMessage({id:n,message})})})
after(()=>Promise.all(workers.map(w=>w.terminate())))
const engine=await loadEngine();await insideAll()
const events=[{id:1,day:40,order:0,kind:'cut',fromTipMm:5},{id:2,day:60,order:0,kind:'pluck',where:{locs:['L01.06']},hairs:9,away:1}]
const head=new Simulation(engine,'head').open({'hair.on':true,ageDays:0}),at=(day,more={})=>({...head.settings,ageDays:day,...more}),some=(day,n=18,more)=>{const s=at(day,more);return {settings:s,items:ungrown(s,{},null,events).slice(0,n)}}

test('a head is the same whoever grows it, with cuts and pulled-out hairs',async()=>{
 const {settings,items}=some(90),rounds=[];assert.equal(items.length,18);const {day,stopped}=await growTogether({items,settings,hands,onRound:r=>rounds.push(r.day)});assert.deepEqual({day,stopped},{day:90,stopped:false});assert.ok(rounds.length>=1&&rounds.every((d,i)=>d<90&&(!i||d>rounds[i-1])),rounds.join())
 for(const {name} of items)assert.ok(isTold(name));const together=items.map(({h,count})=>guideFor(h,settings,count));forgetTold();items.forEach(({h,count},i)=>assert.deepEqual(together[i],guideFor(h,settings,count),h.id))
 // Everybody had a share, and nobody got the settings twice.
 for(let i=0;i<3;i++)assert.equal(sent.filter(m=>m.hand===i&&m.items).length,1)
})
test('a stop leaves all locs on one day, the same as if nobody had asked for more',async()=>{
 const {settings,items}=some(4000),{day,stopped}=await growTogether({items,settings,hands,stopped:()=>true});assert.ok(stopped&&day>=30&&day<4000,`day ${day}`)
 const s=at(day),names=items.map(({h,count})=>nameOf(h,s,count));for(const name of names)assert.ok(isTold(name));const together=items.map(({h,count})=>guideFor(h,s,count));forgetTold();items.forEach(({h,count},i)=>assert.deepEqual(together[i],guideFor(h,s,count),h.id))
})
test('growing goes on from where the head was, and starts again for an earlier day',async()=>{
 const long=some(300);await growTogether({...long,hands});const more=some(420),rounds=[];await growTogether({...more,hands,onRound:r=>rounds.push(r)});assert.ok(rounds[0].day>=300&&rounds[0].from===rounds[0].day&&rounds[0].to===420,JSON.stringify(rounds))
 const back=some(70),{h,count}=back.items[0];await growTogether({...back,hands});const g=guideFor(h,back.settings,count);forgetTold();assert.deepEqual(g,guideFor(h,back.settings,count))
})
test('a whole loc comes back with every hair and goes on growing here as if it had never been away',async()=>{
 const {settings,items}=some(130,6,{seed:77}),{h,count}=items[2],s=at(130,{seed:77}),later=at(200,{seed:77});await growTogether({items,settings,hands,whole:[h.id]})
 const lists=({loc,shape})=>({day:loc.day,counts:loc.counts(),body:loc.body(),fallen:loc.fallen,hairs:Array.from({length:count},(_,k)=>[loc.lengthOf(k),loc.clock.generation[k],loc.clock.born[k],loc.clock.falls[k]]),past:loc.past,length:shape.length}),away=lists(grownTo(h,s,count)),on=lists(grownTo(h,later,count));assert.equal(away.day,130)
 const other=at(130,{seed:78});grownTo(items[0].h,other,footprint(items[0].h,other).hairs)// another head in between does not matter
 const alone=lists(grownTo({...h},{...s,ageDays:1},count));assert.equal(alone.day,1);assert.deepEqual(lists(grownTo(h,s,count)),away);assert.deepEqual(lists(grownTo(h,later,count)),on)
})
test('a case that waits for its locs is the same afterwards as one that grows them itself; the day of a stop becomes its day',async()=>{
 const make=()=>new Simulation(engine,'pair').open({'hair.on':true,ageDays:20}),plain=make(),waits=make(),look=c=>({day:c.settings.ageDays,lines:c.strands.map(h=>h.line),events:c.events,steps:c.steps,past:c.past.length}),grow=async(c,stop)=>{const {day}=await growTogether({items:c.ungrown(),settings:c.settings,hands,whole:c.pair,stopped:()=>stop});c.finish(day)}
 for(const [method,...args] of [['grow',{ageDays:75}],['setEvents',[{day:50,kind:'cut',fromTipMm:4}]],['setTogether',{ageDays:90,'hair.washEvery':5}],['set','seed',4242]]){
  plain[method](...args);forgetTold();waits.waits=true;waits[method](...args);assert.ok(waits.due,`${method} waits`);assert.equal(waits.settings.ageDays,plain.settings.ageDays);await grow(waits);assert.equal(waits.due,null);assert.deepEqual(look(waits),look(plain),method)
 }
 forgetTold();waits.undo();waits.waits=true;waits.grow({ageDays:9000});await grow(waits,true);const {ageDays}=waits.settings;assert.ok(ageDays<9000&&waits.strands[0].L>5,`day ${ageDays}`);waits.waits=false;waits.undo();assert.equal(waits.settings.ageDays,90)
 // A look, a step back whose guides are gone and a file say beforehand what they need.
 forgetTold();assert.equal(waits.ungrown(waits.coming('look',[{ageDays:33}])).length,2);assert.equal(waits.coming('grow',[{ageDays:33}]),null)
 const file=JSON.parse(JSON.stringify(waits.snapshot({camera:{center:[0,0,0],height:200,pitch:0,yaw:0}}))),empty=new Simulation(engine,'pair').open({'hair.on':true}),next=empty.coming('restore',[file]);forgetTold();assert.equal(next.settings.ageDays,90);assert.equal(empty.ungrown(next).length,2);assert.equal(empty.settings.ageDays,0);assert.equal(empty.coming('restore',[{}]),null)
})
test('an old case never waits',()=>{const c=new Simulation(engine,'pair').open({});c.waits=true;c.grow({ageDays:40});assert.equal(c.due,null);assert.equal(c.settings.ageDays,40);assert.deepEqual(c.ungrown(),[])})
