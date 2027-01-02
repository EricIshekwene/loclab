import test from 'node:test'
import assert from 'node:assert/strict'
import {Life} from './life.js'
import {Loc} from './loc.js'
import {rules,stageNames,stageOf} from './stages.js'
import {summaryOf} from './summary.js'
import {asNow,at as usualAt,head,sameLoc} from './test-tools.mjs'
import {usual} from './variables.js'

const plain=(values,day,seed=5)=>new Loc({seed,id:3,values,count:300,normal:[-.32,.67,.67],run:Float64Array.from({length:300},(_,k)=>5*((k*.618)%1)),life:new Life({seed,values})}).to(day)

test('a loc goes through the five stages in their order, and every word keeps to its rule',()=>{
 // A loc at the side of the head. At the top hardly anything rubs, and a loc there can stand between two words for years: a retwist opens some of what had just locked.
 const l=asNow(head()('L03.05',0)),seen=[];assert.equal(stageOf(l).name,'Starter');for(let day=10;day<=1100;day+=10){l.to(day);seen.push({day,...stageOf(l)})}
 const first=stageNames.map((_,q)=>seen.find(s=>s.stage>=q)?.day);for(let q=1;q<5;q++)assert.ok(first[q]>=first[q-1],`stages begin on the days ${first}`);assert.ok(first[1]>10&&first[4]<1100,`stages begin on the days ${first}`)
 for(const s of seen){
  assert.ok(s.half>=s.locked&&s.locked>=s.firm&&s.firm>=0&&s.half<=1+1e-9);assert.equal(s.name,stageNames[s.stage])
  assert.equal(s.stage>=1,s.bud,`day ${s.day}`);if(s.stage>=2)assert.ok(s.half>=rules.teen);if(s.stage>=3)assert.ok(s.locked>=rules.mature&&s.closed);if(s.stage===4)assert.ok(s.firm>=rules.rooted.share);if(s.stage===2)assert.ok(s.locked<rules.mature||!s.closed)
 }
 // The ends close last: the loc holds in the wash before its coil is gone at the end.
 assert.ok(seen.find(s=>s.closed).day>first[2])
})
test('reading a stage changes nothing',()=>{
 const a=asNow(head()('L01.06',0)),b=a.another();for(let day=20;day<=200;day+=20){a.to(day);stageOf(a)}b.to(200);sameLoc(a,b,'read ten times and never')
})
test('no stage comes with time alone: without any movement a loc stays a starter for three years',()=>{
 const still={...usual,washEvery:3650,firstWash:3650,nightMoves:0,touches:0,headrest:0,sportHours:0,coverHours:0,flakes:0,retwistEvery:0},l=plain(still,1095);assert.equal(stageOf(l).name,'Starter')
 assert.ok(stageOf(plain({...usual},1095)).stage>=3,'the same loc with an everyday life is mature by then')
})
test('a loc goes back when it is combed out, and its hair locks again',()=>{
 const at=head([{kind:'combout',day:600,where:{locs:['R02.12']},minutes:240}]);assert.ok(stageOf(at('R02.12',599).loc).stage>=3,'mature before')
 const l=asNow(at('R02.12',600)),s=stageOf(l);assert.equal(s.name,'Starter',`${s.name} after four hours with a comb, ${s.half} of it half locked`);l.to(900);assert.ok(stageOf(l).stage>=2,`${stageOf(l).name} 300 days later`)
})
test('age and time since the last retwist are two things: two locs of four years, one retwisted yesterday and one left alone for two years',()=>{
 const day=1460,cared=head([{kind:'retwist',day:day-1}]),alone=head([{kind:'habits',day:730,washEvery:14,retwistEvery:0,retwistBy:0,nightCover:1}])
 const [a,b]=[cared,alone].map(at=>{const {h,loc}=at('R02.12',day);return {...summaryOf(h,usualAt(day),loc.holes),loc}})
 assert.equal(a.day,b.day);assert.ok(a.sinceRetwist<=1&&b.sinceRetwist>=720,`${a.sinceRetwist} and ${b.sinceRetwist} days since the last retwist`);assert.ok(stageNames.indexOf(a.stage)>=3&&stageNames.indexOf(b.stage)>=3,`${a.stage} and ${b.stage}`)
 // What tells them apart lies at the root, in the new growth of the last month that no hand has laid, and in the width.
 const order=l=>{const rows=l.body().filter(p=>p.place>l.skin-10),all=rows.reduce((s,p)=>s+p.long,0);return rows.reduce((s,p)=>s+p.order*p.long,0)/all}
 assert.ok(b.since>180&&a.since<2,`${a.since} and ${b.since} mm of hair have grown since`);assert.ok(order(a.loc)>.5&&order(b.loc)<.05,`order next to the skin ${order(a.loc)} and ${order(b.loc)}`);assert.ok(b.width>1.1*a.width,`${a.width} and ${b.width} mm wide`)
})
