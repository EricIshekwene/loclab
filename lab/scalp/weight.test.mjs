// Checks what the locs weigh on their roots: node --test lab/scalp/weight.test.mjs
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import test from 'node:test'
import {base} from '../settings.js'
import {Simulation} from '../simulation.js'
import {constantsOf} from './evidence.js'

createRequire(import.meta.url)('../../sim-engine.js')
const engine=globalThis.LabEngine,fixed=constantsOf(),{PI,hypot,max}=Math
const near=(a,b,eps,what)=>assert(Math.abs(a-b)<=eps,`${what}: ${a} instead of ${b}`)
/** Weight of a guide from its own points and radii, with no help from the code under test [N]. Every piece is a cone. */
const weightOf=(h,density,gravity=9.81)=>{let sum=0
 for(let j=1;j<h.rest.length;j++){const a=h.radii?.[j-1]??h.r,b=h.radii?.[j]??h.r;sum+=hypot(...h.rest[j].map((v,c)=>v-h.rest[j-1][c]))*PI*(a*a+a*b+b*b)/3}
 return sum*1e-9*density*gravity}
/** Lets the clock run until nothing moves, at most for so many seconds. */
const calm=(sim,seconds)=>{for(let i=0;i<90*seconds;i++){sim.integrate();if(i>20&&sim.solver.quiet&&sim.living.scalp.quiet)return true}return false}

test('one number says how heavy the locs are: in the settings, for the rods and for the scalp',()=>{
 assert.equal(base.density,1000*fixed.locDensity)
 const pair=new Simulation(engine,'pair').open(),{scalp}=pair.living;scalp.weigh()
 for(const rod of pair.rods().rods){
  const own=weightOf(rod.strand,230),{force}=scalp.locs.get(rod.id).rest
  near(rod.weighs[0],own,.004*own,rod.id+' as a rod [N]');near(-force[2],rod.weighs[0],1e-12,rod.id+' on its root [N]');near(hypot(force[0],force[1]),0,1e-12,'sideways [N]')
 }
 const head=new Simulation(engine,'head').open();head.living.scalp.weigh();let lying=0
 for(const rod of head.rods().rods){
  const {force}=head.living.scalp.locs.get(rod.id).rest,W=rod.weighs[0]
  // Where a loc lies on the head, the head carries a part of it. It can only push, so the root never carries more than the whole weight downwards.
  if(hypot(force[0],force[1],force[2]+W)>1e-9){lying++;assert(-force[2]<W&&-force[2]>0,`${rod.id}: ${force}`)}
 }
 assert(lying>5&&lying<30,lying+' locs lie on the head')
})

test('a case that was saved with another weight keeps it, on its roots too',()=>{
 const then=new Simulation(engine,'pair').open({density:130}),file=structuredClone(then.snapshot({camera:{center:[0,8,53],height:300,yaw:0,pitch:0}})),now=new Simulation(engine,'pair').open()
 now.restore(file);assert.equal(now.settings.density,130);now.living.scalp.weigh()
 for(const rod of now.rods().rods){const own=weightOf(rod.strand,130);near(rod.weighs[0],own,.004*own,'rod [N]');near(-now.living.scalp.locs.get(rod.id).rest.force[2],rod.weighs[0],1e-12,'root [N]')}
})

test('the slider makes the locs heavier at once, and a tilted head pulls its roots the other way',()=>{
 const sim=new Simulation(engine,'pair').open({stiffness:.9}),{scalp}=sim.living,force=id=>scalp.locs.get(id).now,lift=id=>hypot(...scalp.locs.get(id).shift),own=sim.strands.map(h=>weightOf(h,230))
 sim.play();assert(calm(sim,20));const made=sim.strands.map(h=>h.rest)
 sim.set('density',300);assert(calm(sim,40),'it comes to rest again')
 assert.deepEqual(sim.strands.map(h=>h.rest),made,'the hair is not made again')
 sim.strands.forEach((h,i)=>{const f=force(h.id);near(-f[2],own[i]*300/230,.006*own[i],h.id+' heavier [N]');assert(hypot(f[0],f[1])<.03*own[i],'nothing sideways');assert(lift(h.id)>0,'the root gives way')})
 // 40 degrees about the axis from ear to ear: in the axes of the head the weight turns the other way.
 const turn=40*PI/180,half=turn/2;sim.targetRotation.set(Math.sin(half),0,0,Math.cos(half));assert(calm(sim,40),'it comes to rest tilted')
 const moved=max(...sim.strands.map(h=>lift(h.id)))
 sim.strands.forEach((h,i)=>{const f=force(h.id),W=own[i]*300/230;near(f[1],-W*Math.sin(turn),.05*W,h.id+' along the head [N]');near(f[2],-W*Math.cos(turn),.05*W,h.id+' into the head [N]')})
 assert(moved>.05,`roots move by ${moved} mm`)
})
