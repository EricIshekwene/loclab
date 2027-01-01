// The person inside a case: what belongs together changes together, what is locked stays, and what comes from outside is checked.
import test from 'node:test'
import assert from 'node:assert/strict'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {whiteAt} from './clock.js'
import {completedHair,drawHair,hairBase,hairKeys,prefix,settingsOf,switchKey,valuesOf,withTwins,wrongHair} from './settings.js'
import {usual,variables} from './variables.js'

const speed=prefix+'growthSpeed',density=prefix+'density'
test('a head has one speed of growth and one number of hairs, whichever of their two names is used',()=>{
 assert.deepEqual(withTwins({rate:.4}),{rate:.4,[speed]:400});assert.deepEqual(withTwins({[speed]:250}),{rate:.25,[speed]:250})
 assert.deepEqual(withTwins({fibreDensity:120}),{fibreDensity:120,[density]:120});assert.deepEqual(withTwins({[density]:200}),{fibreDensity:200,[density]:200})
 const both={rate:.339,[speed]:298};assert.deepEqual(withTwins(both),both,'a whole case stays as it was saved');assert.deepEqual(withTwins({curl:2}),{curl:2})
 const most=variables.find(v=>v.key==='density').max;assert.equal(withTwins({fibreDensity:1e6})[density],most,'what the other kind of hair does not know stops at its end')
})
test('the simulator keeps them together in both directions, also over undo',async()=>{
 const sim=new Simulation(await loadEngine(),'pair').open({...hairBase,ageDays:30}),now=()=>[sim.settings.rate,sim.settings[speed],sim.settings.fibreDensity,sim.settings[density]],was=now();assert.equal(was[0]*1000,was[1]);assert.equal(was[2],was[3])
 sim.set('rate',.35);assert.deepEqual(now(),[.35,350,was[2],was[3]]);sim.set(density,140);assert.deepEqual(now(),[.35,350,140,140]);sim.undo();sim.undo();assert.deepEqual(now(),was)
})
test('another person keeps what is locked and every value within its range',()=>{
 const locks=new Set([prefix+'turnMm',density]),from={...hairBase,[prefix+'turnMm']:9,[density]:90},seen=new Set()
 for(let seed=1;seed<=40;seed++){
  const s=drawHair(from,locks,seed);assert.equal(s[prefix+'turnMm'],9);assert.equal(s[density],90);assert.equal(s.fibreDensity,90);assert.ok(Math.abs(s.rate*1000-s[speed])<=.5+1e-9,'within half a step of the older number');assert.equal(s[switchKey],false);assert.equal(wrongHair({...hairBase,...s}),null);seen.add(s[speed])
  assert.deepEqual(drawHair(from,locks,seed),s,'the same number is the same person')
 }
 assert.ok(seen.size>30)
})
test('values go into a case and come back, and a case without them has the usual hair',()=>{
 assert.deepEqual(valuesOf(hairBase),{...usual});assert.deepEqual(valuesOf({}),{...usual});const other={...usual,turnMm:8.5,startMm:120,washHand:7};assert.deepEqual(valuesOf(settingsOf(other)),other)
 const v=valuesOf({'scalp.curlRadius':1.5});assert.ok(Math.abs(2*Math.PI*1.5-v.turnMm*Math.sqrt(1-v.coilRise**2))<1e-9,'a case that knows only the radius of a coil')
})
test('wrong hair settings from outside are refused with a reason, and an older case gets what it does not know yet',()=>{
 assert.equal(wrongHair(hairBase),null);assert.match(wrongHair({...hairBase,'hair.nothing':1}),/Unknown/);assert.match(wrongHair({...hairBase,[switchKey]:1}),/true or false/);assert.match(wrongHair({...hairBase,[density]:-4}),/./)
 const {[prefix+'startAbove']:_,...older}=hairBase;assert.match(wrongHair(older),/Missing/);assert.equal(wrongHair(completedHair(older)),null);assert.equal(hairKeys.every(key=>Object.hasOwn(hairBase,key)),true)
 // A case once said how much of the hair is white on day 0. It opens with the age at which hair has to begin to turn white for that.
 const {[prefix+'whiteFrom']:__,...rest}=hairBase,now=(share,age)=>completedHair({...rest,[prefix+'whiteShare']:share,[prefix+'age']:age}),white=s=>whiteAt(valuesOf(s),0)
 for(const [share,age] of [[.05,40],[.3,60],[.3,30],[1,90]]){const s=now(share,age);assert.equal(wrongHair(s),null);assert.ok(Math.abs(white(s)-share)<.03,`${white(s)} at ${age}, was ${share}`)}
 assert.equal(now(0,30)[prefix+'whiteFrom'],usual.whiteFrom);assert.equal(white(now(0,60)),0);assert.match(wrongHair(now(-1,30)),/Unknown/)
})
