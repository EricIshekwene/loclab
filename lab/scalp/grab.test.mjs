// A hand takes a loc close to the skin, where its root hairs are still joining it.
// Does the loc stay still until the hand moves, and does it then follow the fingers?
//
//   node --test lab/scalp/grab.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {insideFor} from '../hair/inside.js'
import {hairBase,valuesOf} from '../hair/settings.js'
import {Simulation} from '../simulation.js'
import {choices} from './index.js'

const {hypot,max,min}=Math,engine=globalThis.LabEngine,far=(a,b)=>max(...a.map((p,i)=>hypot(...p.map((v,k)=>v-b[i][k]))))
const copy=line=>line.map(p=>p.slice()),grown=async()=>{await insideFor(valuesOf(hairBase));return new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:365})}
/** Lets the clock run until it stops by itself. Returns the largest way of a point of the loc within one step [mm]. */
const settle=(sim,id)=>{let most=0,last=copy(sim.find(id).line);for(let i=0;sim.playing&&i<3700;i++){sim.integrate();const now=copy(sim.find(id).line);most=max(most,far(now,last));last=now}assert.ok(!sim.playing,'the clock stops');return most}

test('a hand that only takes a loc moves nothing, wherever it takes it',async()=>{
 for(const [sim,ids] of [[new Simulation(engine,'pair').open(),['L01.06','R01.06']],[await grown(),['L01.06','R01.06']],[new Simulation(engine,'head').open(),['R06.05']]])for(const id of ids){
  const first=copy(sim.find(id).line);let near=0
  for(const index of [1,2,3,4,5,6]){
   sim.hold({kind:'loc',id,index});let most=0,pull=0
   for(let i=0;i<6;i++){sim.integrate();most=max(most,far(sim.find(id).line,first));pull=max(pull,sim.living.scalp.readings.handN)}
   const h=sim.find(id),{topArc}=sim.living.scalp.sites.get('loc:'+id);if(index*h.L/(h.line.length-1)<topArc)near++
   assert.ok(most<.01,`${id} point ${index}: moved by ${most} mm`);assert.ok(pull<.002,`${id} point ${index}: ${pull} N in the hand`)
   sim.letGo();settle(sim,id)
  }
  assert.ok(near>=2,`${id}: only ${near} of these places lie where root hairs still join`);assert.equal(sim.living.lost().length,0)
 }
})

test('a loc that is pulled close to the skin follows the fingers, pulls back the harder the further it is drawn, steadily while they rest, and comes home',async()=>{
 const pairs=[[new Simulation(engine,'pair').open(),[1,2]],[await grown(),[2,4]]]
 for(const [sim,places] of pairs)for(const index of places){
  const id='L01.06',h=sim.find(id),first=copy(h.line),at=sim.hold({kind:'loc',id,index}),pulls=[]
  for(let i=1;i<=60;i++){sim.drag(at.map((v,c)=>v+h.n[c]*4*min(1,i/45)));sim.integrate();if(i%15===0)pulls.push(sim.living.scalp.readings.handN)}
  const gap=hypot(...sim.find(id).line[index].map((v,c)=>v-at[c]-4*h.n[c]))
  assert.ok(gap<.06,`point ${index} is ${gap} mm away from the fingers`);assert.ok(pulls[0]>.001&&pulls[1]>1.2*pulls[0]&&pulls[2]>1.1*pulls[1]&&pulls[2]<1,`point ${index}: ${pulls} N`)
  // The force at a resting hand once swung between .21 and .30 N: root hairs that hold the neck one step late, slowed down by their rubbing.
  const rest=[];for(let i=0;i<60;i++){sim.integrate();if(i>=15)rest.push(sim.living.scalp.readings.handN)}
  assert.ok(max(...rest)-min(...rest)<.1*max(...rest),`point ${index}: the force at a resting hand swings from ${min(...rest)} to ${max(...rest)} N`)
  const lost=sim.living.lost().length;sim.letGo();const step=settle(sim,id)
  assert.ok(step<9,`a step of ${step} mm on the way home`);assert.ok(far(sim.find(id).line,first)<.3,`${far(sim.find(id).line,first)} mm beside its place`);assert.equal(sim.living.lost().length,lost,'no hair is lost after the hand has let go')
 }
})

test('a loc whose place in the skin was given up while the scalp glides goes on from where the scalp has carried it',()=>{
 const room=choices.places;choices.places=1
 try{
  const sim=new Simulation(engine,'pair').open(),{scalp}=sim.living,id='L01.06',other='R01.06',line=()=>copy(sim.find(id).line);sim.play()
  const take=(id,index,mm,steps)=>{const h=sim.find(id),at=sim.hold({kind:'loc',id,index});for(let i=1;i<=steps;i++){sim.drag(at.map((v,c)=>v+h.n[c]*mm*i/steps));sim.integrate()}}
  take(id,8,1,10);sim.letGo();for(let i=0;i<200;i++)sim.integrate()
  // A hard pull at the other loc draws the whole scalp along. When it ends the scalp glides back.
  take(other,8,30,60);const moved=hypot(...scalp.rootOf(id).shift);assert.ok(moved>1,`the scalp has carried the loc by ${moved} mm`);sim.letGo();for(let i=0;i<4;i++)sim.integrate()
  sim.hold({kind:'press',point:sim.find(other).p.slice(),forceN:.1});for(let i=0;i<3;i++)sim.integrate()
  assert.ok(!scalp.sites.has('loc:'+id)&&scalp.locs.get(id).stays,'its place is given up')
  let last=line(),before=0;for(let i=0;i<3;i++){sim.integrate();const now=line();before=max(before,far(now,last));last=now}
  sim.hold({kind:'loc',id,index:8});let most=0;for(let i=0;i<9;i++){sim.integrate();const now=line();most=max(most,far(now,last));last=now}
  assert.ok(scalp.sites.has('loc:'+id));assert.ok(most<1.5*before+.05,`it jumps by ${most} mm in a step when it is taken again, the scalp moved by ${before} mm in a step`)
 }finally{choices.places=room}
})
