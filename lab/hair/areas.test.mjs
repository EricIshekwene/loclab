import test from 'node:test'
import assert from 'node:assert/strict'
import {areaAt,lengthAt,regionAt,spots} from './areas.js'
import {areas} from './variables.js'
import {partition} from '../grid.js'
import {base} from '../settings.js'
import {head} from './test-tools.mjs'

const near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<=by,`${what}: ${a} instead of ${b}`),mean=l=>l.reduce((a,b)=>a+b,0)/l.length

test('every named place has exactly its own speed, density and growing time, on both sides of the head',()=>{
 for(const [name,u,v] of spots)for(const side of [1,-1]){const here=areaAt(side*u,v);for(const what of ['speed','density','time'])near(here[what],areas[name][what],1e-9,`${name} ${what}`)}
 assert.equal(regionAt(-1.1,0),'left side');assert.equal(regionAt(1.1,0),'right side');assert.equal(regionAt(.05,.4),'crown')
})

test('on day 0 some places of a head are shorter than others, smoothly, and elsewhere on the next head',()=>{
 const slots=partition({...base,count:134}).map(s=>s.box),of=(seed,most)=>slots.map(([u,v])=>lengthAt(seed,u,v,most)),heads=Array.from({length:40},(_,i)=>of(i+1,.3)),all=heads.flat()
 assert.ok(Math.min(...all)>=.7&&Math.max(...all)<=1);assert.deepEqual(of(7,.3),heads[6]);assert.deepEqual(new Set(of(7,0)),new Set([1]))
 // Half way between the shortest and the longest in the mean over many heads; a spread between places of a third of the whole range.
 near(mean(all),.85,.01,'mean');near(Math.sqrt(mean(all.map(x=>(x-.85)**2))),.1,.01,'spread')
 // Places of one loc are alike, far places are not.
 const step=heads.map((_,i)=>mean(slots.map(([u,v])=>Math.abs(lengthAt(i+1,u,v,.3)-lengthAt(i+1,u+.02,v,.3)))));assert.ok(mean(step)<.004,`within 2 mm: ${mean(step)}`)
 const other=mean(heads[0].map((x,i)=>(x-mean(heads[0]))*(heads[1][i]-mean(heads[1]))))/.1**2;assert.ok(Math.abs(other)<.5,`two heads look alike: ${other}`)
})

test('locs in a shorter place are shorter, and no hair is longer than the cut',()=>{
 const slots=partition({...base,count:134}),list=slots.map(s=>[s.id,lengthAt(2026,s.box[0],s.box[1],.5)]).sort((a,b)=>a[1]-b[1]),[low,high]=[list[2],list.at(-3)]
 const uneven=head([],{'hair.startAreas':.5}),even=head([],{'hair.startAreas':0}),size=(h,[id])=>h(id,1).shape.length
 near(size(uneven,low)/size(even,low),low[1],.08,'short place');near(size(uneven,high)/size(even,high),high[1],.05,'long place')
 const {loc}=uneven(low[0],1);for(let k=0;k<loc.count;k++)assert.ok(loc.lengthOf(k)<=80*low[1]*1.1+1)
})
