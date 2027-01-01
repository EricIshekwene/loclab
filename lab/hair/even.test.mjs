// The parting in which every loc gets the same number of hairs.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {adjacent,evenly,gridKey,partition,sameLocs,withShares} from '../grid.js'
import {hairBase,patterns} from '../settings.js'
import {Simulation} from '../simulation.js'
import {holesIn,nameOf} from './grown.js'
import {checkEvents} from './events.js'
import {gridAt,stillRight} from './parting.js'
import {sectionsOf} from '../design.js'
import {usual} from './test-tools.mjs'

const even=(count,more={})=>({...usual,count,pattern:evenly,...more}),holes=s=>partition(s).map(c=>holesIn(c,s)),spread=l=>{const m=l.reduce((a,b)=>a+b)/l.length;return Math.sqrt(l.reduce((a,b)=>a+(b-m)**2,0)/l.length)/m}

test('every loc gets the same number of hair holes, and the other partings stay as they were',()=>{
 assert.equal(patterns[evenly],'Even')
 for(const count of [24,120,134,300]){const s=even(count),cells=partition(s),l=holes(s);assert.equal(cells.length,count);assert.equal(new Set(cells.map(c=>c.id)).size,count);assert.ok(cells.some(c=>c.id==='L01.06')&&cells.some(c=>c.id==='R01.06'));assert.ok(spread(l)<.006,count+': '+spread(l));assert.ok(spread(holes({...s,pattern:1}))>.12)}
 // The sections cover the scalp without a gap or an overlap: in every column one begins where the last one ends.
 const cells=partition(even(120)),columns=Map.groupBy(cells,c=>c.id.slice(0,3));for(const list of columns.values()){const l=list.map(c=>[c.box[1]-c.box[3]/2,c.box[1]+c.box[3]/2]).sort((a,b)=>a[0]-b[0]);l.slice(1).forEach((x,i)=>assert.ok(Math.abs(x[0]-l[i][1])<1e-12))}
})

test('another head gets other borders, and a loc that shall have more hair gets it',()=>{
 const s=even(120),other=even(120,{seed:7}),shares={'L03.05':{share:1.3},'R02.08':{share:.8,u:5}},t=withShares(s,shares),l=holes(s),mean=l.reduce((a,b)=>a+b)/l.length,at=(s,id)=>holesIn(partition(s).find(c=>c.id===id),s)
 assert.notEqual(gridKey(s),gridKey(other));assert.notDeepEqual(partition(s)[0].box,partition(other)[0].box);assert.equal(gridKey({...s,pattern:1}),gridKey({...other,pattern:1}))
 assert.ok(sameLocs(s,t)&&sameLocs(s,even(120,{'hair.density':170}))&&!sameLocs(s,even(121))&&!sameLocs(s,{...s,pattern:2}))
 assert.equal(withShares({...s,pattern:1},shares).shares,undefined);assert.equal(withShares(s,{'L03.05':{u:3}}),s)
 assert.ok(Math.abs(at(t,'L03.05')/mean-1.3)<.02&&Math.abs(at(t,'R02.08')/mean-.8)<.02,at(t,'L03.05')+' '+at(t,'R02.08')+' of '+mean);assert.deepEqual(partition(t).map(c=>c.id),partition(s).map(c=>c.id))
})

test('a loc is named by its neighbours too, and the same way by everybody',()=>{
 const s=even(120),plain=sectionsOf(s),more=sectionsOf(s,{'L03.05':{share:1.3}}),name=list=>new Map(list.map(({h})=>[h.id,nameOf(h,s)])),a=name(plain),b=name(more)
 assert.ok(plain.every(({h})=>h.near.length>1&&h.near.every(x=>x.id!==h.id)));let same=0
 for(const {h} of plain){const g=more.find(x=>x.h.id===h.id).h;if(JSON.stringify([h.box,h.near])===JSON.stringify([g.box,g.near])){same++;assert.equal(a.get(h.id),b.get(h.id))}else assert.notEqual(a.get(h.id),b.get(h.id))}
 assert.ok(same<120,'nothing moved')
 // The two locs of a pair get the neighbours that they have on the whole head.
 const two=sectionsOf(s,{},[],partition(s).filter(c=>['L01.06','R01.06'].includes(c.id)));for(const {h} of two)assert.equal(nameOf(h,s),a.get(h.id))
})

test('what was done to a loc stays with it when the borders move a little, and single hairs do not',()=>{
 const s=even(120),next=even(120,{'hair.density':171,fibreDensity:171}),list=checkEvents([{day:10,kind:'retwist',where:{locs:['L03.05']}},{day:12,kind:'pluck',where:{locs:['L03.05']},holes:[3]},{day:14,kind:'wash'}])
 assert.notEqual(gridKey(s),gridKey(next));assert.deepEqual(stillRight(list,next,s).map(e=>e.kind),['retwist','wash']);assert.deepEqual(stillRight(list,s,s).map(e=>e.kind),['retwist','pluck','wash'])
 const old=even(120,{pattern:1}),other={...old,count:150};assert.deepEqual(stillRight(list,other,old).map(e=>e.kind),['wash'])
})

test('hair can be parted evenly on a later day, and every loc gets the same number of hairs there',()=>{
 const list=checkEvents([{day:20,kind:'newpart',count:90,pattern:evenly+1}]),cells=gridAt(usual,list,30),l=cells.map(c=>holesIn(c,usual));assert.equal(cells.length,90);assert.ok(spread(l)<.006,'spread '+spread(l))
 const cut=checkEvents([{day:20,kind:'newpart',count:90,pattern:evenly+1},{day:30,kind:'split',where:{locs:['L02.04']}}]),parts=gridAt(usual,cut,40).filter(c=>c.id.startsWith('L02.04'));assert.equal(parts.length,2);assert.ok(parts.every(c=>c.even))
})

test('the simulator parts a head evenly, gives one loc more hair, and undoes it',async()=>{
 const sim=new Simulation(await loadEngine(),'pair').open({...hairBase,'hair.on':true,ageDays:3}),id='L01.06',boxes=()=>sim.gridOf().map(c=>c.box.slice()),hairs=()=>sim.growthOf(id).holes
 sim.set('pattern',evenly);const before=boxes(),first=hairs();assert.equal(sim.settings.pattern,evenly)
 sim.adjust(id,{share:1.25});assert.ok(Math.abs(hairs()/first-1.25)<.03,hairs()+' of '+first);assert.notDeepEqual(boxes(),before);assert.ok(sim.locks.has('pattern'))
 const saved=JSON.parse(JSON.stringify(sim.snapshot({camera:{center:[0,0,0],height:200,pitch:0,yaw:0}}))),again=new Simulation(await loadEngine(),'pair').open({...hairBase,'hair.on':true,ageDays:1});again.restore(saved);assert.deepEqual(again.edits,{[id]:{share:1.25}});assert.equal(again.growthOf(id).holes,hairs())
 sim.undo();assert.deepEqual(boxes(),before);assert.equal(hairs(),first)
 // Another density moves the borders, and the loc keeps its name and its place.
 sim.adjust(id,{share:1.25});sim.set('hair.density',170);assert.deepEqual(sim.edits,{[id]:{share:1.25}});assert.deepEqual(sim.pair,['L01.06','R01.06']);assert.ok(adjacent(...sim.pair.map(p=>sim.gridOf().find(c=>c.id===p))))
 sim.set('count',60);assert.deepEqual(sim.edits,{})
})
