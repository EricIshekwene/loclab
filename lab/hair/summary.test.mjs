import test from 'node:test'
import assert from 'node:assert/strict'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {hairBase} from '../settings.js'
import {grownTo} from './grown.js'
import {headOf,recordOf} from './record.js'
import {stageNames,stageOf} from './stages.js'
import {summaryOf} from './summary.js'

const engine=await loadEngine(),caseOn=(day,more={})=>{const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:day,...more});return {h:sim.strands[0],s:sim.settings}}

test('the numbers of a loc add up on every day',()=>{
 let before=null;for(const day of [0,1,60,400]){
  const {h,s}=caseOn(day),a=summaryOf(h,s),{loc}=grownTo(h,s,a.holes);assert.equal(a.day,day);assert.equal(a.standing,a.growing+a.resting);assert.equal(a.holes,a.standing+a.empty);assert.ok(Math.abs(a.loose+a.half+a.locked-1)<1e-9)
  assert.ok(a.fresh>=0&&a.fresh<=a.grown+s['hair.startAbove']+2,`day ${day}: ${a.fresh} mm of loose hair at the root, ${a.grown} mm have grown`);assert.equal(a.lost,loc.lost);assert.equal(a.parts,loc.counts().parts);assert.ok(a.length>0&&a.width>0&&a.grams>0);{const {name,stage:place,...reached}=stageOf(loc);assert.equal(a.stage,name);assert.equal(stageNames[place],name);assert.deepEqual(a.reached,reached)}if(before)assert.ok(a.lost>=before.lost&&a.washes>=before.washes&&a.grown>before.grown);before=a
 }
})
test('days since the last wash and retwist count from the day after it',()=>{
 const {h,s}=caseOn(0),life=grownTo(h,s,summaryOf(h,s).holes).loc.life,first=[...Array(200).keys()].find(d=>life.on(d).retwisted);assert.equal(summaryOf(h,s).sinceRetwist,null)
 for(const [day,days,times] of [[first,null,0],[first+1,0,1],[first+9,8,1]]){const c=caseOn(day),a=summaryOf(c.h,c.s);assert.equal(a.sinceRetwist,days);assert.equal(a.retwists,times)}
})
test('a head that was never washed or retwisted so far says so',()=>{const {h,s}=caseOn(20,{'hair.retwistEvery':0,'hair.firstWash':28}),a=summaryOf(h,s);assert.equal(a.retwists,0);assert.equal(a.sinceRetwist,null);assert.equal(a.washes,0);assert.equal(a.sinceWash,null)})
test('the list of hairs is the loc: every hair once, with its days, its length and its end',()=>{
 for(const day of [0,45,400]){
  const {h,s}=caseOn(day),sum=summaryOf(h,s),{loc}=grownTo(h,s,sum.holes),rows=recordOf(h,s),of=(...states)=>rows.filter(r=>states.includes(r.state)),mm=rows.reduce((a,r)=>a+r.lengthMm,0);let books=0;for(let i=0;i<loc.size;i++)books+=loc.hair[i]
  assert.equal(of('growing').length,sum.growing);assert.equal(of('growing','shrinking','resting','ready to fall').length,sum.standing);assert.equal(of('fallen').length,sum.held);assert.equal(of('broken off').length,loc.counts().parts);assert.ok(Math.abs(mm-books)<1e-6*books,`day ${day}: ${mm} mm in the list, ${books} in the loc`)
  const names=new Set(rows.map(r=>`${r.id} ${r.generation} ${r.part}`));assert.equal(names.size,rows.length)
  for(const r of rows){
   assert.ok(r.hole>=0&&r.hole<sum.holes&&r.lengthMm>0);assert.ok(r.born<=day);if(r.stopped!==null)assert.ok(r.stopped>=r.born&&(r.state!=='growing'));if(r.state==='growing')assert.equal(r.stopped,null)
   if(r.state==='fallen')assert.ok(r.fell>r.born&&r.fell<=day&&r.holdMm===null);else assert.equal(r.fell,null);if(r.held&&r.state!=='fallen')assert.ok(r.holdMm>=0&&r.holdMm<=r.lengthMm)
  }
  // Born after the start: its end is the thin one it was born with, unless it broke under a hand or a comb.
  assert.equal(rows.filter(r=>r.born>0&&r.cut&&!r.part).length,0,`day ${day}: a blunt end on a hair that never broke`)
  assert.ok(day||of('growing').some(r=>r.cut)&&of('growing').some(r=>!r.cut),'on day 0 long hairs were cut, young ones not')
 }
})
test('the numbers of a head are the sums over its locs',()=>{
 const sim=new Simulation(engine,'head').open({...hairBase,'hair.on':true,ageDays:70}),{locs,totals:t}=headOf(sim.inventory,sim.settings);assert.equal(locs.length,134);assert.equal(t.locs,134)
 for(const key of ['holes','standing','growing','resting','empty','held','lost'])assert.equal(t[key],locs.reduce((a,l)=>a+l[key],0),key);assert.ok(t.length.least<=t.length.middle&&t.length.middle<=t.length.most&&t.width.least>0);assert.deepEqual(Object.keys(t.stages),[...stageNames]);assert.equal(stageNames.reduce((a,name)=>a+t.stages[name],0),134);assert.equal(t.stages.Starter,locs.filter(l=>l.stage==='Starter').length);assert.ok(t.holes>80000&&t.holes<140000,`${t.holes} holes`)
})
