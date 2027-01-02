// A loc that nobody holds moves its own root. Is it calm to the very end, does a saved
// moment go on in the same way, and what happens to locs that are left behind?
//
//   node --test lab/scalp/neck.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {insideFor} from '../hair/inside.js'
import {hairBase} from '../hair/settings.js'
import {fixedBelow} from '../hair/root-hairs.js'
import {valuesOf} from '../hair/settings.js'
import {Simulation} from '../simulation.js'
import {choices} from './index.js'
import {readyPhase} from './strand.js'

const {hypot,max}=Math
/** The head on which the limits of two tests were found: 194 hairs on a square centimetre that grow .339 mm a day. Today's usual head has the measured 167 and .298. */
const thick={fibreDensity:194,rate:.339}
const engine=globalThis.LabEngine,view={camera:{center:[0,0,100],height:300,pitch:0,yaw:0}}
const far=(a,b)=>max(...a.map((p,i)=>hypot(...p.map((v,k)=>v-b[i][k])))),shape=(sim,id='L01.06')=>structuredClone(sim.find(id).line)
/** Where the root of a loc is now. */
const root=(sim,id='L01.06')=>{const {shift,matrix}=sim.living.scalp.rootOf(id);return {shift:Array.from(shift),matrix:Array.from(matrix)}}
/** Place of a point that moves with a neck: o = its middle at rest [mm], turn = axis times angle [rad]. */
const carry=(p,o,{shift,turn})=>{
 const angle=hypot(...turn),r=p.map((x,k)=>x-o[k]);if(!angle)return p.map((x,k)=>x+shift[k])
 const e=turn.map(x=>x/angle),dot=e.reduce((s,x,k)=>s+x*r[k],0),c=Math.cos(angle),s=Math.sin(angle),across=[e[1]*r[2]-e[2]*r[1],e[2]*r[0]-e[0]*r[2],e[0]*r[1]-e[1]*r[0]]
 return r.map((x,k)=>o[k]+shift[k]+x*c+across[k]*s+e[k]*dot*(1-c))
}
const pull=(sim,id,index,mm,steps=45)=>{
 const at=sim.hold({kind:'loc',id,index}),{n}=sim.find(id)
 for(let i=1;i<=steps;i++){sim.drag(at.map((v,c)=>v+n[c]*mm*i/steps));sim.integrate()}
 sim.letGo()
}

test('after a hard pull the clock runs until all is calm, then it stops without a jump',()=>{
 const sim=new Simulation(engine,'pair').open(),first=shape(sim)
 pull(sim,'L01.06',4,25)
 const steps=[];let last=shape(sim)
 while(sim.playing&&steps.length<4000){sim.integrate();const now=shape(sim);steps.push(far(now,last));last=now}
 assert.ok(!sim.playing&&steps.length>300,'the clock ran for '+steps.length/90+' s')
 assert.ok(max(...steps.slice(-90))<.05,'largest step in the last second: '+max(...steps.slice(-90)))
 // Friction on the head holds it a little beside its place.
 assert.ok(far(last,first)<3,'at the end the loc is '+far(last,first)+' mm away from its place')
 assert.ok(sim.living.scalp.quiet,'the skin must be calm')
})

test('a loc low at the back of the head: the clock ends by itself too, and the skin is balanced less often while it only creeps',()=>{
 // Its piece of skin reaches past the head map. Once the glide there was not a number, and the clock ran on for its full 40 s.
 const sim=new Simulation(engine,'pair').open();sim.showPair(['R06.05','R06.04'])
 const first=shape(sim,'R06.05'),{scalp}=sim.living;pull(sim,'R06.05',6,25)
 let steps=0,balances=0,solved=scalp.solved
 while(sim.playing&&steps<3700){
  sim.integrate();steps++
  if(scalp.solved===solved)continue
  solved=scalp.solved;balances++;assert.ok(Number.isFinite(scalp.went),`movement of the skin after ${steps} steps: ${scalp.went}`)
  for(const level of scalp.next)assert.ok(level.data.every(Number.isFinite),`a place of the skin is nowhere after ${steps} steps`)
 }
 assert.ok(scalp.quiet,'the skin must be calm');assert.ok(steps<2700,`the clock ran for ${steps/90} s`)
 assert.ok(balances<steps/choices.every/1.5,`${balances} balances in ${steps} steps`)
 const away=far(shape(sim,'R06.05'),first);assert.ok(away<1.5,`at the end the loc is ${away} mm away from its place`)
})

test('a moment in the middle of a swing, saved and opened again, goes on number for number',()=>{
 const sim=new Simulation(engine,'pair').open()
 sim.play();pull(sim,'L01.06',5,18)
 for(let i=0;i<20;i++)sim.integrate()
 assert.ok(sim.living.scalp.neckOf('L01.06'),'the loc must move its own root now')
 const file=JSON.parse(JSON.stringify(sim.snapshot(view,true))),other=new Simulation(engine,'pair').open()
 other.restore(file);other.start(false)
 for(let i=0;i<60;i++){sim.integrate();other.integrate()}
 for(const id of ['L01.06','R01.06'])assert.deepEqual(shape(other,id),shape(sim,id))
 assert.deepEqual(other.living.toJSON(),sim.living.toJSON())
})

test('undo in the middle of a swing brings back the case before the pull',()=>{
 // A case that stands still: its clock runs only until the loc is home. So redo brings it back as it lies then.
 const still=new Simulation(engine,'pair').open(),first=shape(still)
 pull(still,'L01.06',5,18)
 for(let i=0;i<20;i++)still.integrate()
 assert.ok(far(shape(still),first)>5,'the loc must be on its way')
 still.undo();assert.ok(far(shape(still),first)<1e-9,'undo leaves '+far(shape(still),first)+' mm')
 still.redo();assert.ok(far(shape(still),first)<.3,'redo leaves '+far(shape(still),first)+' mm')
 // A case with a running clock: redo brings back the very moment.
 const live=new Simulation(engine,'pair').open()
 live.play();pull(live,'L01.06',5,18)
 for(let i=0;i<20;i++)live.integrate()
 const there=shape(live),neck=root(live)
 live.undo();assert.ok(far(shape(live),first)<1e-9,'undo leaves '+far(shape(live),first)+' mm')
 live.redo();assert.ok(far(shape(live),there)<1e-9,'redo leaves '+far(shape(live),there)+' mm')
 assert.deepEqual(root(live),neck)
})

test('a hand that is taken away by something else leaves the loc in its place, however hard it pulled',()=>{
 for(const [id,index,mm] of [['L01.06',6,14],['L01.06',4,25],['R01.06',3,25],['R01.06',8,60]]){
  const sim=new Simulation(engine,'pair').open(thick),first=shape(sim,id),at=sim.hold({kind:'loc',id,index}),{n}=sim.find(id)
  for(let i=1;i<=45;i++){sim.drag(at.map((v,c)=>v+n[c]*mm*i/45));sim.integrate()}
  assert.ok(far(shape(sim,id),first)>.6*mm)
  const lost=sim.living.lost().map(({serial})=>serial);sim.halt()
  assert.ok(sim.living.scalp.quiet)
  // A pull at the limit of the grip costs the loc some of its 700 roots, and the others hold it a little differently. That new place must
  // not depend on the pull: the same loc whose same hairs are cut off at the skin without any pull must come to rest in it too.
  const other=new Simulation(engine,'pair').open(thick),wait=()=>{for(let i=0;i<6;i++){other.drag(spot);other.integrate()}},spot=other.hold({kind:'loc',id,index})
  wait();for(const serial of lost)other.living.scalp.cut({kind:'hair',loc:id,serial,arcMm:0});wait();other.halt()
  const home=far(shape(sim,id),first),same=far(shape(sim,id),shape(other,id))
  console.log(`${id} held at point ${index}, pulled ${mm} mm: ${lost.length} hairs lost, rests ${home.toFixed(3)} mm from its place, ${same.toFixed(4)} mm from where the same loc without these hairs rests`)
  // A neck that leans gives way ten times more easily than an upright one, so the little that the skin still creeps when it counts as calm turns the loc by up to a twentieth of a degree.
  assert.ok(same<.2,id+' lies '+same+' mm from where its hairs hold it')
  // The load at rest has moved and turned the neck out of the pose in which the hairs have their shape, and it moves and turns it on when some of them are gone. The tightest go first, and those are the stiffest ones too. The loc goes along as a whole, so its tip goes furthest.
  const {riseMm,leanDeg}=sim.living.scalp.sites.get('loc:'+id).site.bundle.restReport,share=lost.length/sim.living.scalp.rootsUnder(sim.living.scalp.locs.get(id).strand).count
  assert.ok(home<(lost.length?share*(10*riseMm+3*leanDeg*Math.PI/180*sim.find(id).L):.1),`${id} lies ${home} mm from its place without ${(100*share).toFixed(1)} % of its roots`)
 }
})

test('when there is no room for another place in the skin, the loc that is left keeps its root as it stands',()=>{
 const {places}=choices,after=[]
 try{
  for(const room of [8,1]){
   choices.places=room
   const sim=new Simulation(engine,'pair').open(thick),{scalp}=sim.living
   sim.play();pull(sim,'L01.06',4,25)
   for(let i=0;i<10;i++)sim.integrate()
   pull(sim,'R01.06',6,15,15)
   for(let i=0;i<4;i++)sim.integrate()
   // The hand goes on to a third place.
   scalp.leave()
   // How far has its neck moved against the scalp, which glides as a whole?
   const against=()=>{const [u,v]=scalp.locs.get('L01.06').uv,glide=scalp.built.cap.slide(u,v,[0,0,0]);return root(sim).shift.map((x,k)=>x-glide[k])},there=against()
   sim.integrate()
   assert.equal(scalp.sites.has('loc:R01.06'),true,'the loc that the hand has just left keeps its place')
   assert.equal(scalp.sites.has('loc:L01.06'),room>1)
   after.push(shape(sim),shape(sim,'R01.06'))
   for(let i=0;i<90;i++)sim.integrate()
   assert.ok(sim.strands.every(h=>h.line.flat().every(Number.isFinite)))
   assert.equal(sim.solver.mended,0)
   if(room===1){
    const now=against()
    assert.ok(hypot(...there.map((x,k)=>now[k]-x))<.02,'the root of the first loc went from '+there+' to '+now)
   }
   // Its next pull starts from there, and brings it back. The skin creeps back slowly after 14.8 N, and the loc comes to rest a little beside its place, where head and friction carry another part of it.
   pull(sim,'L01.06',6,5,15)
   assert.ok(scalp.sites.has('loc:L01.06'))
   for(let i=0;i<1200;i++)sim.integrate()
   assert.ok(hypot(...root(sim).shift)<.6,'the root of the first loc is still '+hypot(...root(sim).shift)+' mm off')
  }
  assert.ok(far(after[0],after[2])<1,'the first loc jumped by '+far(after[0],after[2])+' mm when its place was given up')
  assert.ok(far(after[1],after[3])<1e-6,'the second loc must not notice, but it moved by '+far(after[1],after[3])+' mm')
 }finally{choices.places=places}
})

test('a loc that is made of single hairs is calm in the hand and comes home, however short it is',async()=>{
 await insideFor(valuesOf(hairBase))
 for(const day of [0,100,365,400])for(const id of ['L01.06','R01.06']){
  const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:day}),h=sim.find(id),first=shape(sim,id),index=Math.round((h.line.length-1)/2),lost=()=>sim.living.lost().filter(({owner,serial})=>sim.living.scalp.learn(owner).records.phase[serial]!==readyPhase).length,name=`${id} on day ${day}`
  const {scalp}=sim.living,long=[...scalp.rootsUnder(scalp.locs.get(id).strand).contour].sort((a,b)=>a-b)
  // Caught once is not held: a hair that is caught right above the skin must not pull like a stiff wire. Two tangles within the first mm are possible, but rare.
  assert.ok(long[0]>.5&&long.filter(mm=>mm<1).length<=.005*long.length,`${name}: root hairs of ${long.slice(0,5).map(mm=>mm.toFixed(2))} mm`)
  pull(sim,id,index,12)
  const rod=sim.solver.byId.get(id),piece=h.L/(h.line.length-1),stem=rod.stem*piece,reach=fixedBelow(h,sim.settings,choices.reach);assert.ok(Math.abs(stem-reach)<piece,`${name}: stem of ${stem} mm, root hairs up to ${reach} mm`)
  // It goes home by its weight and by its own spring: no faster than both together would drive it, the spring as the first swing of a beam that is held at one end.
  let reachOut=0,mass=0,bend=0;for(let j=rod.stem+1;j<=rod.n;j++){reachOut+=rod.long[j];mass+=rod.mass[j]}
  for(let k=rod.stem;k<rod.n;k++)bend+=rod.stiff[k]*(k===rod.stem?rod.long[k+1]/2:(rod.long[k]+rod.long[k+1])/2)/(rod.n-rod.stem)
  const swing=3.516/reachOut**2*Math.sqrt(bend/(mass/reachOut)),gone=lost()
  // And it must not start up by itself: no step is much larger than the one before. Only when the hand has just opened: a loc that a steady push sets going from rest goes 1, 2, 3, 4 parts in the first pieces of time, two of them in a step, so 7/3 times as far in the second step as in the first.
  let last=shape(sim,id),steps=0,fastest=0,start=0,before=Infinity
  while(sim.playing&&steps<4000){
   sim.integrate();const now=shape(sim,id),away=far(last,first),way=far(now,last)
   fastest=max(fastest,way/(.3+Math.sqrt(2*9810*away+(swing*away)**2)/90));start=max(start,(way-.5)/((steps===1?7/3/1.6:1)*before+.5));before=way;last=now;steps++
  }
  assert.ok(!sim.playing,'the clock never stopped');assert.ok(fastest<1,`${name}: a step ${fastest} times as large as weight and spring allow`);assert.ok(start<1.6,`${name}: a step ${start} times as large as the one before`)
  // A hair that is ready to fall carries no weight at rest. Once one did, came out at the first touch, and the loc stayed half a degree askew. It may come out while the loc falls back, all others stay.
  // A hair that the loc has let out in the pull hangs slack afterwards. Then the loc rests where the others hold it, which the bundle finds on its own, on a skin that stands still, or where friction on the head keeps it beside that place.
  const {site,load,roots}=scalp.sites.get('loc:'+id),{hold}=site.bundle,out=max(...hold.most.map((_,i)=>hold.out(i))),there=site.bundle.settle(load.force,load.moment),place=first.map(p=>carry(p,roots.neck,there))
  console.log(`${name}: ${far(last,place).toFixed(3)} mm from where its hairs hold it, ${far(last,first).toFixed(3)} mm from its place, hairs let out by up to ${out.toFixed(3)} mm`)
  assert.ok(there.converged&&far(last,place)<.5,`${name}: at the end ${far(last,place)} mm from where its hairs hold it, ${h.L} mm long`)
  assert.ok(far(last,first)<.5,`${name}: at the end ${far(last,first)} mm from its place, ${h.L} mm long, hairs let out by up to ${out} mm`);assert.equal(lost(),gone,`${name}: hairs came out although nobody pulled any more`)
 }
})
