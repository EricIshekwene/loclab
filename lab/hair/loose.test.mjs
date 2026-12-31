// node --test lab/hair/loose.test.mjs   Loose hair: length today, cuts, pulled hairs that come back.
import assert from 'node:assert/strict'
import test from 'node:test'
import {Loose,holesOf} from './loose.js'
import {phases} from './clock.js'
import {usual} from './variables.js'
const count=600,who=Int32Array.from({length:count},(_,k)=>k),make=more=>new Loose({seed:7,values:usual,count,who,...more})
const lengths=(l,day)=>{l.to(day);return Float64Array.from({length:count},(_,k)=>l.length(k))}

test('a cut on day 0 leaves no hair longer, and every growing hair goes on at its own speed',()=>{
 const l=make(),before=lengths(l,0),after=lengths(l,30);let grew=0,n=0 // a hole that was empty on day 0 starts its first hair in between and does not count
 for(let k=0;k<count;k++){assert.ok(before[k]<=usual.startMm+1e-9);if(before[k]>0&&l.generation(k)===0&&l.phase(k)===phases.growing){const d=after[k]-before[k];assert.ok(d>3&&d<18,`hair ${k} grew ${d} mm in 30 days`);grew+=d;n++}}
 assert.ok(n>400);assert.ok(Math.abs(grew/n/30*1000-usual.growthSpeed)<12,`mean speed ${grew/n/30*1000} um a day`)
})
test('a hair that starts anew was never cut: it has a fine tip and is as long as it was made',()=>{
 const l=make().to(400);let n=0
 for(let k=0;k<count;k++)if(l.generation(k)>0&&l.phase(k)===phases.growing){assert.equal(l.tipAt(k),0);assert.ok(l.thick(k,0)<.42);n++}
 assert.ok(n>50,`only ${n} new hairs`)
 const long=make({values:{...usual,startMm:50}}).to(0);let cut=0;for(let k=0;k<count;k++)if(long.tipAt(k)>80){assert.ok(long.thick(k,long.tipAt(k))>.85);cut++}
 assert.ok(cut>100,`only ${cut} old hairs that were cut far from their first tip`)
})
test('a later cut counts from its day on',()=>{
 const l=make({cuts:[{day:200,mm:30}]}),before=lengths(l,199.9),at=lengths(l,200),after=lengths(l,260);let shorter=0
 for(let k=0;k<count;k++){assert.ok(at[k]<=30+1e-9);if(before[k]>31)shorter++}
 assert.ok(shorter>300);assert.ok(Math.max(...after)<30+60*.6&&Math.max(...after)>40)
})
test('a hair that is pulled out leaves an empty hole and comes back by its clock; no other hair changes',()=>{
 const l=make(),plain=make(),day=100;plain.to(day);let k=0;while(!(plain.phase(k)===phases.growing&&plain.length(k)>30))k++
 const pulled=make({touched:[{who:who[k],day,kind:'pluck'}]});pulled.to(day+.01);assert.equal(pulled.length(k),0);assert.equal(pulled.phase(k),phases.empty)
 let back=0;for(let d=day+1;d<day+1500&&!back;d++){pulled.to(d);if(pulled.length(k)>0)back=d}
 assert.ok(back>day+7&&back<day+800,`back after ${back-day} days`);pulled.to(back+100);assert.ok(pulled.length(k)>10,`${pulled.length(k)} mm after 100 days`)
 plain.to(back+100);for(let j=0;j<count;j++)if(j!==k)assert.equal(pulled.length(j),plain.length(j))
})
test('going back gives the same head as never having gone on',()=>{
 const a=make({cuts:[{day:60,mm:20}]});lengths(a,900);const back=lengths(a,90),fresh=lengths(make({cuts:[{day:60,mm:20}]}),90);assert.deepEqual(back,fresh)
})
test('holes keep their number whatever piece of the scalp is asked for',()=>{
 const all=holesOf({count:6,unit:Int32Array.of(9,9,4,4,4,2)}),part=holesOf({count:3,unit:Int32Array.of(4,4,4)});assert.deepEqual([...all],[576,577,256,257,258,128]);assert.deepEqual([...part],[256,257,258])
})

test('what is asked for on a day happens to loose hair too: cut, plucked, shed; going back and on again gives the same',()=>{
 const care=[{id:1,day:50,kind:'cutloose',mm:20},{id:2,day:90,kind:'pluck',hairs:30},{id:3,day:90,kind:'wash'},{id:4,day:120,kind:'shed',share:50}],l=make({care}),plain=make({cuts:[{day:50,mm:20}]})
 const at=lengths(l,50);for(let k=0;k<count;k++)assert.ok(at[k]<=20+1e-9);lengths(plain,90);lengths(l,90);let gone=0;for(let k=0;k<count;k++)gone+=plain.length(k)>0&&l.length(k)===0?1:0;assert.equal(gone,30)
 const late=[...lengths(l,400)],stops=[...l.clock.stops];lengths(l,95);assert.deepEqual([...lengths(l,400)],late);assert.deepEqual([...l.clock.stops],stops);assert.deepEqual([...lengths(make({care}),400)],late)
 let resting=0,growing=0;lengths(l,121);lengths(plain,121);for(let k=0;k<count;k++){if(plain.phase(k)===phases.growing)growing++;if(plain.phase(k)===phases.growing&&l.phase(k)!==phases.growing)resting++}assert.ok(resting>.45*growing&&resting<.62*growing,`${resting} of ${growing} rest`)
})
test('a loose hair that breaks keeps the asked length and grows on',()=>{
 const care=[{id:7,day:80,kind:'snap',hairs:40,leftMm:6}],l=make({care}),plain=make();lengths(plain,80);lengths(l,80);const hit=[];for(let k=0;k<count;k++)if(l.length(k)!==plain.length(k)){assert.ok(Math.abs(l.length(k)-6)<1e-9&&plain.length(k)>6);hit.push(k)}
 assert.equal(hit.length,40);const made=hit.map(k=>l.clock.made(k)),gen=hit.map(k=>l.generation(k));lengths(l,110);hit.forEach((k,i)=>{if(l.generation(k)===gen[i]&&l.length(k)>0)assert.ok(Math.abs(l.length(k)-6-l.clock.made(k)+made[i])<1e-9)})
 const holes=hit.slice(0,3),named=make({care:[{id:7,day:80,kind:'snap',holes,leftMm:[1,2,3]}]});lengths(named,80);holes.forEach((k,i)=>assert.ok(Math.abs(named.length(k)-i-1)<1e-9))
})
