import test from 'node:test'
import assert from 'node:assert/strict'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {hairBase} from '../settings.js'
import {grownTo} from './grown.js'
import {summaryOf} from './summary.js'

const engine=await loadEngine(),caseOn=(day,more={})=>{const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:day,...more});return {h:sim.strands[0],s:sim.settings}}

test('the numbers of a loc add up on every day',()=>{
 let before=null;for(const day of [0,1,60,400]){
  const {h,s}=caseOn(day),a=summaryOf(h,s),{loc}=grownTo(h,s,a.holes);assert.equal(a.day,day);assert.equal(a.standing,a.growing+a.resting);assert.equal(a.holes,a.standing+a.empty);assert.ok(Math.abs(a.loose+a.half+a.locked-1)<1e-9)
  assert.ok(a.fresh>=0&&a.fresh<=a.grown+1e-9,`day ${day}: ${a.fresh} mm of new growth, ${a.grown} mm have grown`);assert.equal(a.lost,loc.lost);assert.ok(a.length>0&&a.width>0&&a.grams>0);if(before)assert.ok(a.lost>=before.lost&&a.washes>=before.washes&&a.grown>before.grown);before=a
 }
 assert.equal(before.stage,before.locked>=.5?'locked':before.locked+before.half>=.5?'half locked':'loose')
})
test('days since the last wash and retwist count from the day after it',()=>{
 const {h,s}=caseOn(0),life=grownTo(h,s,summaryOf(h,s).holes).loc.life,first=[...Array(200).keys()].find(d=>life.on(d).retwisted);assert.equal(summaryOf(h,s).sinceRetwist,null)
 for(const [day,days,times] of [[first,null,0],[first+1,0,1],[first+9,8,1]]){const c=caseOn(day),a=summaryOf(c.h,c.s);assert.equal(a.sinceRetwist,days);assert.equal(a.retwists,times)}
})
test('a head that was never washed or retwisted so far says so',()=>{const {h,s}=caseOn(20,{'hair.retwistEvery':0,'hair.firstWash':28}),a=summaryOf(h,s);assert.equal(a.retwists,0);assert.equal(a.sinceRetwist,null);assert.equal(a.washes,0);assert.equal(a.sinceWash,null)})
