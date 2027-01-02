// Parts that somebody has made by hand: how far they stray from a clean grid.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {adjacent,evenly,gridKey,partition,sameLocs} from '../grid.js'
import {hairBase} from '../settings.js'
import {Simulation} from '../simulation.js'
import {checkEvents} from './events.js'
import {holesIn,nameOf} from './grown.js'
import {gridAt,stillRight} from './parting.js'
import {drawPerson} from './person.js'
import {sectionsOf} from '../design.js'
import {usual} from './test-tools.mjs'
const {abs,sqrt}=Math

const cut=(far,more={})=>({...usual,'hair.partStray':far,...more}),spread=l=>{const m=l.reduce((a,b)=>a+b)/l.length;return sqrt(l.reduce((a,b)=>a+(b-m)**2,0)/l.length)/m},edges=c=>[abs(c.box[0])-abs(c.box[2])/2,abs(c.box[0])+abs(c.box[2])/2]
const near=(a,b,what)=>assert.ok(abs(a-b)<1e-9,`${what}: ${a} against ${b}`)

test('clean parts are the grids that they were before, and so are all parts of the older locs',()=>{
 for(const pattern of [0,1,2,evenly])for(const count of [60,134]){
  const s={...usual,count,pattern},plain={...s};delete plain['hair.partStray'];assert.deepEqual(partition(s),partition(plain));assert.equal(gridKey(s),gridKey(plain))
  if(pattern!==evenly){assert.equal(partition(s)[0].even,undefined);assert.deepEqual(partition({...s,'hair.on':false,'hair.partStray':1}),partition(plain))}
 }
})

test('parts that stray keep every loc and fill the same scalp without a gap or an overlap',()=>{
 for(const pattern of [0,1,2,evenly])for(const count of [24,134,300,800]){
  const clean=partition(cut(0,{count,pattern})),s=cut(1,{count,pattern}),cells=partition(s);assert.deepEqual(cells.map(c=>[c.id,c.seed]),clean.map(c=>[c.id,c.seed]));assert.ok(cells.every(c=>c.even&&c.box.every(Number.isFinite)&&c.p&&c.n))
  let moved=0;cells.forEach((c,i)=>{moved+=abs(c.box[0]-clean[i].box[0])+abs(c.box[1]-clean[i].box[1])>1e-3?1:0;assert.ok(abs(c.box[2])>.39*abs(clean[i].box[2])&&c.box[3]>.39*clean[i].box[3],`${count} locs: ${c.id} is a sliver`)});assert.ok(moved>.9*count,moved+' of '+count)
  for(const side of ['L','R']){
   const columns=[...Map.groupBy(cells.filter(c=>c.id[0]===side),c=>c.id.slice(0,3)).values()].map(l=>l.sort((a,b)=>a.box[1]-b.box[1])).sort((a,b)=>edges(a[0])[0]-edges(b[0])[0]),was=[...Map.groupBy(clean.filter(c=>c.id[0]===side),c=>c.id.slice(0,3)).values()].map(l=>l.sort((a,b)=>a.box[1]-b.box[1]))
   near(edges(columns[0][0])[0],0,'the part in the middle of the head')
   columns.forEach((l,c)=>{
    for(const x of l)l[0].box.forEach((_,k)=>k%2||near(x.box[k],l[0].box[k],'one column'));if(c)near(edges(l[0])[0],edges(columns[c-1][0])[1],'next column')
    l.slice(1).forEach((x,j)=>near(x.box[1]-x.box[3]/2,l[j].box[1]+l[j].box[3]/2,'next section'))
    const old=was.find(o=>o[0].id.slice(0,3)===l[0].id.slice(0,3));near(l[0].box[1]-l[0].box[3]/2,old[0].box[1]-old[0].box[3]/2,'front');near(l.at(-1).box[1]+l.at(-1).box[3]/2,old.at(-1).box[1]+old.at(-1).box[3]/2,'back')
   })
   near(edges(columns.at(-1)[0])[1],Math.max(...clean.filter(c=>c.id[0]===side).map(c=>edges(c)[1])),'side of the head')
  }
  assert.ok(adjacent(...['L01.06','R01.06'].map(id=>cells.find(c=>c.id===id))),'the two locs in the middle still touch')
 }
})

test('the more the parts stray, the more the locs of a head differ in their hair, and each head strays in its own way',()=>{
 const holes=s=>partition(s).map(c=>holesIn(c,s));for(const pattern of [0,evenly]){const l=[0,.3,1].map(far=>spread(holes(cut(far,{pattern}))));assert.ok(l[0]<l[1]&&l[1]<l[2]&&l[2]>.25&&l[2]<.55,pattern+': '+l.join(' '))}
 const a=cut(.5),b=cut(.5,{seed:7});assert.notDeepEqual(partition(a)[8].box,partition(b)[8].box);assert.notEqual(gridKey(a),gridKey(b));assert.notEqual(gridKey(a),gridKey(cut(.45)));assert.ok(sameLocs(a,b)&&sameLocs(a,cut(0)))
 // A loc is named by its section and its neighbours, so it is grown anew when one of them moves.
 const [x,y]=[cut(0),a].map(s=>nameOf(sectionsOf(s)[0].h,s));assert.notEqual(x,y)
 // People differ in how clean their parts are.
 const people=Array.from({length:40},(_,i)=>drawPerson(i+1).partStray);assert.ok(Math.min(...people)<.1&&Math.max(...people)>.5&&Math.max(...people)<=.6&&new Set(people).size>8,people.join(' '))
})

test('what was done to a loc stays with it when the parts stray further, and new parts on a later day stray too',()=>{
 const list=checkEvents([{day:10,kind:'retwist',where:{locs:['L03.05']}},{day:12,kind:'pluck',where:{locs:['L03.05']},holes:[3]},{day:14,kind:'wash'}])
 assert.deepEqual(stillRight(list,cut(.6),cut(0)).map(e=>e.kind),['retwist','wash']);assert.deepEqual(stillRight(list,cut(0),cut(.6)).map(e=>e.kind),['retwist','wash']);assert.deepEqual(stillRight(list,cut(0,{count:150}),cut(.6)).map(e=>e.kind),['wash'])
 const later=checkEvents([{day:20,kind:'newpart',count:90,pattern:1}]),clean=gridAt(cut(0),later,30),far=gridAt(cut(.8),later,30);assert.equal(far.length,90);assert.deepEqual(far.map(c=>c.id),clean.map(c=>c.id));assert.ok(spread(far.map((c,i)=>c.box[2]*c.box[3]/clean[i].box[2]/clean[i].box[3]))>.1)
})

test('the simulator moves the parts, keeps the locs that were chosen and what was done to them, and undoes it',async()=>{
 const sim=new Simulation(await loadEngine(),'pair').open({...hairBase,'hair.on':true,ageDays:3}),boxes=()=>sim.gridOf().map(c=>c.box.slice()),before=boxes(),hairs=()=>sim.pair.map(id=>sim.growthOf(id).holes),first=hairs()
 sim.adjust('L01.06',{u:2});sim.setEvents([{id:1,day:2,kind:'retwist',where:{locs:['R01.06']}}]);sim.set('hair.partStray',.7)
 assert.notDeepEqual(boxes(),before);assert.notDeepEqual(hairs(),first);assert.deepEqual(sim.pair,['L01.06','R01.06']);assert.deepEqual(sim.edits,{'L01.06':{u:2}});assert.equal(sim.events.length,1);assert.ok(adjacent(...sim.pair.map(p=>sim.gridOf().find(c=>c.id===p))))
 const saved=JSON.parse(JSON.stringify(sim.snapshot({camera:{center:[0,0,0],height:200,pitch:0,yaw:0}}))),again=new Simulation(await loadEngine(),'pair').open({...hairBase,'hair.on':true,ageDays:1});again.restore(saved);assert.deepEqual(again.gridOf().map(c=>c.box),boxes());assert.deepEqual(again.pair.map(id=>again.growthOf(id).holes),hairs())
 sim.undo();assert.deepEqual(boxes(),before);assert.deepEqual(hairs(),first)
})
