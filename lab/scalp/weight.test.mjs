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
/** What the head and the locs beside it carry of a loc at rest [N]: the sum of their pushes. Each can only push, straight out of the skin or out of the other loc. */
const carriedOf=(sim,rods,h)=>{
 const {support,skin,rests}=sim.bedOf(h),sum=[0,0,0]
 for(let i=0;i<support.length;i++)sum[i%3]+=support[i]
 for(const {at,push} of skin){
  const out=at.slice(),deep=rods.ground.touch(out,20,-1),size=hypot(...push)
  assert(size<1e-9||push.reduce((s,f,k)=>s+f*(out[k]-at[k])/deep,0)>.999*size,`${h.id}: the skin pushes along ${push} at ${at}`)
 }
 assert(rests.every(({S})=>S>=0),h.id+': no loc can pull at another one')
 return sum
}
/** The root carries what is left: weight and pushes together are in balance with it, in all three directions. */
const balanced=(sim,rods,rod,own)=>{
 const carried=carriedOf(sim,rods,rod.strand),{force}=sim.living.scalp.locs.get(rod.id).rest
 for(let k=0;k<3;k++)near(force[k],carried[k]-(k===2?own:0),1e-9,`${rod.id} on its root, number ${k} [N]`)
 return hypot(...carried)
}
/** What all root hairs of a loc do to its neck, added up hair by hair from their places on the skin and in the loc, once the neck stands still under a load. Written out again here, with no help from the sums of the code under test.
 * Gives {force, pulls, pushes, most, seatN}: load that the hairs carry, sums of their pulls and pushes, largest pull, and the push of the skin where the loc touches it [N]. */
const rootsOf=(site,roots,origin,load)=>{
 const {bundle}=site,{tension,shift,turn,seatN,stable}=bundle.settle(load.force,load.moment),angle=hypot(...turn),axis=turn.map(x=>x/(angle||1)),out={force:[0,0,0],pulls:0,pushes:0,most:0}
 for(let i=0;i<roots.count;i++){
  const arm=[0,1,2].map(k=>roots.end[3*i+k]-origin[k]),along=arm.reduce((s,x,k)=>s+x*axis[k],0),side=[axis[1]*arm[2]-axis[2]*arm[1],axis[2]*arm[0]-axis[0]*arm[2],axis[0]*arm[1]-axis[1]*arm[0]]
  const way=arm.map((x,k)=>origin[k]+shift[k]+x*Math.cos(angle)+side[k]*Math.sin(angle)+axis[k]*along*(1-Math.cos(angle))-roots.pore[3*i+k]),size=hypot(...way),f=tension[i]
  for(let k=0;k<3;k++)out.force[k]+=f*way[k]/size
  if(f>0)out.pulls+=f;else out.pushes-=f
  out.most=max(out.most,f)
 }
 // The hairs that stand on the skin are bent a little too: their share at rest and what has come since.
 const moved=[...shift,...turn]
 for(let k=0;k<3;k++)out.force[k]+=moved.reduce((s,q,c)=>s+bundle.standing[6*k+c]*q,0)-bundle.support[k]
 return {...out,shift,turn,seatN,stable}
}
/** Lets the clock run until nothing moves, at most for so many seconds. */
const calm=(sim,seconds)=>{for(let i=0;i<90*seconds;i++){sim.integrate();if(i>20&&sim.solver.quiet&&sim.living.scalp.quiet)return true}return false}

test('one number says how heavy the locs are: in the settings, for the rods and for the scalp',()=>{
 assert.equal(base.density,1000*fixed.locDensity)
 // Locs that stand in the air, as in files from before: the root carries all.
 const old=new Simulation(engine,'pair').open({hangs:false});old.living.scalp.weigh()
 for(const rod of old.rods().rods){
  const own=weightOf(rod.strand,230),{force}=old.living.scalp.locs.get(rod.id).rest
  near(rod.weighs[0],own,.004*own,rod.id+' as a rod [N]');near(-force[2],rod.weighs[0],1e-12,rod.id+' on its root [N]');near(hypot(force[0],force[1]),0,1e-12,'sideways [N]')
 }
 // Locs that lie on the head: the head and the locs beside them carry a part, the root the rest. One that lies over the curve of the head like a lever can even pull its root out of the skin.
 for(const view of ['pair','head']){
  const sim=new Simulation(engine,view).open(),rods=sim.rods();sim.living.scalp.weigh();let lying=0
  for(const rod of rods.rods){
   near(rod.weighs[0],weightOf(rod.strand,230),.006*rod.weighs[0],rod.id+' as a rod [N]')
   if(balanced(sim,rods,rod,rod.weighs[0])>.1*rod.weighs[0])lying++
  }
  assert(lying>.9*sim.strands.length,`${lying} of ${sim.strands.length} locs lie on the head`)
 }
})

test('hair by hair: the roots of a loc carry what head and neighbours leave them, and carry it in another way when the head is turned',()=>{
 const sim=new Simulation(engine,'head').open(),{scalp}=sim.living,seen=[],over=[];scalp.weigh()
 // Front, crown, sides and nape.
 for(const id of ['L01.01','L01.10','L03.07','L05.01','L06.02','R01.06','R02.09','R04.08','R06.05']){
  const {site,roots,load}=scalp.buildLoc(id),loc={...scalp.locs.get(id),origin:roots.neck},W=hypot(...load.force),rest=rootsOf(site,roots,loc.origin,load),{restReport,prop}=site.bundle
  for(let k=0;k<3;k++)near(rest.force[k],load.force[k],1e-5*W,id+' at rest, sum over its hairs [N]')
  near(hypot(...rest.shift),0,1e-4,id+' stays where it was drawn [mm]');near(hypot(...rest.turn),0,1e-5,'and as it was drawn [rad]')
  assert(rest.pulls>.2*W&&rest.pushes>.2*W,`${id}: some hairs pull (${rest.pulls} N), others are squeezed and push (${rest.pushes} N)`);assert(rest.most<W,`${id}: one hair pulls with ${rest.most} N of ${W}`)
  // Nothing but hair, head and neighbours holds a dry loc: no prop is needed, neither for the force nor for the moment.
  assert(restReport.missingN<1e-9*W&&restReport.propNmm===0&&restReport.leanDeg<90&&hypot(...prop.push.slice(0,3))===0,`${id}: ${JSON.stringify(restReport)}`)
  // The head turned by 3 degrees to one side and to the other: another weight in the axes of the head, for the same hairs and the same pushes of head and neighbours. In truth those change as well and hold the loc. Without them a root that is near its limit can turn over, so that is counted here and not left out.
  const sway=[3,-3].map(deg=>{
   const a=deg*PI/180,g=[9.81*Math.sin(a),0,-9.81*Math.cos(a)],alone=scalp.loadOf(loc,loc.strand.rest,g,sim.settings.density,null,0,[0,0,0]),now={force:alone.force.map((x,k)=>x+load.more.force[k]),moment:alone.moment.map((x,k)=>x+load.more.moment[k])},held=rootsOf(site,roots,loc.origin,now)
   if(!held.stable){over.push(id);return held}
   assert(!held.seatN,`${id} does not stand on the skin with the head turned by ${deg} degrees`)
   for(let k=0;k<3;k++)near(held.force[k],now.force[k],1e-4*W,`${id} with the head turned by ${deg} degrees, sum over its hairs [N]`)
   return held
  })
  const between=hypot(...sway[0].shift.map((x,k)=>x-sway[1].shift[k])),apart=max(...sway[0].turn.map((x,k)=>Math.abs(x-sway[1].turn[k])))*180/PI
  assert(between>.02&&apart>.5,`${id}: the head turned to the other side moves its neck by ${between} mm and ${apart} degrees`)
  seen.push(`${id} ${(1e3*W).toFixed(1)} mN: pulls ${(1e3*rest.pulls).toFixed(1)}, pushes ${(1e3*rest.pushes).toFixed(1)}, largest pull ${(1e3*rest.most).toFixed(2)}; head 3 degrees left and right ${between.toFixed(1)} mm, ${apart.toFixed(0)} degrees`)
 }
 console.log(seen.join('\n'));assert(over.length<=1,over+' turn over')
})

test('a case that was saved with another weight keeps it, on its roots too',()=>{
 const then=new Simulation(engine,'pair').open({density:130}),file=structuredClone(then.snapshot({camera:{center:[0,8,53],height:300,yaw:0,pitch:0}})),now=new Simulation(engine,'pair').open()
 now.restore(file);assert.equal(now.settings.density,130);now.living.scalp.weigh()
 const rods=now.rods();for(const rod of rods.rods){const own=weightOf(rod.strand,130);near(rod.weighs[0],own,.004*own,'rod [N]');balanced(now,rods,rod,rod.weighs[0])}
})

test('the slider makes the locs heavier at once, and a tilted head pulls its roots the other way',()=>{
 // Locs that stand in the air, so that their roots feel all of it.
 const sim=new Simulation(engine,'pair').open({hangs:false,stiffness:.9}),{scalp}=sim.living,force=id=>scalp.locs.get(id).now,lift=id=>hypot(...scalp.locs.get(id).shift),own=sim.strands.map(h=>weightOf(h,230))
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
