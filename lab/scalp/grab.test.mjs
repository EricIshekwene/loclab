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

/** Has a loc come down again? Friction on the head may hold it a little beside its place, at most so many mm, but its weight lies as low as before. */
const lies=(sim,id,first,most)=>{
 const {line}=sim.find(id),{mass}=sim.rods().byId.get(id),up=line.reduce((sum,p,j)=>sum+mass[j]*(p[2]-first[j][2]),0)/mass.reduce((a,m)=>a+m,0)
 assert.ok(far(line,first)<most&&up<.5,`${far(line,first)} mm beside its place, its weight ${up} mm higher`)
}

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

test('a loc that is pulled close to the skin follows the fingers, pulls back the harder the further it is drawn, steadily while they rest, and lies down again',async()=>{
 const pairs=[[new Simulation(engine,'pair').open(),[1,2]],[await grown(),[2,4]]]
 for(const [sim,places] of pairs)for(const index of places){
  const id='L01.06',h=sim.find(id),first=copy(h.line),at=sim.hold({kind:'loc',id,index}),held=sim.grip.index,pulls=[]
  // Closer to the skin than where its root hairs have joined there is no loc to hold: the fingers close on the first place where there is.
  assert.ok(held>=index&&held<=5,`asked for point ${index}, held at ${held}`)
  for(let i=1;i<=60;i++){sim.drag(at.map((v,c)=>v+h.n[c]*4*min(1,i/45)));sim.integrate();if(i%15===0)pulls.push(sim.living.scalp.readings.handN)}
  assert.equal(sim.grip.index,held,'a gentle pull does not slip');const gap=hypot(...sim.find(id).line[held].map((v,c)=>v-at[c]-4*h.n[c]))
  assert.ok(gap<.06,`point ${index} is ${gap} mm away from the fingers`);assert.ok(pulls[0]>.001&&pulls[1]>1.2*pulls[0]&&pulls[2]>1.1*pulls[1]&&pulls[2]<1,`point ${index}: ${pulls} N`)
  // The force at a resting hand once swung between .21 and .30 N: root hairs that hold the neck one step late, slowed down by their rubbing.
  const rest=[];for(let i=0;i<60;i++){sim.integrate();if(i>=15)rest.push(sim.living.scalp.readings.handN)}
  assert.ok(max(...rest)-min(...rest)<.1*max(...rest),`point ${index}: the force at a resting hand swings from ${min(...rest)} to ${max(...rest)} N`)
  const lost=sim.living.lost().length;sim.letGo();const step=settle(sim,id)
  assert.ok(step<9,`a step of ${step} mm on the way home`);lies(sim,id,first,1.5);assert.equal(sim.living.lost().length,lost,'no hair is lost after the hand has let go')
 }
})

test('a loc that was pulled hard close to the skin comes to rest in a hand that stands still, and lies down when it is let go',()=>{
 // From a recording of the screen: a loc was taken 15 mm from the skin, jerked aside until it slipped through the fingers, and led back. Then the hand stood still for six seconds, and the loc whipped round by 20 mm in every step.
 // Loc and neck were solved one after the other while a hand held the loc, and threw each other to and fro.
 const id='R01.06',sim=new Simulation(engine,'pair').open(),first=copy(sim.find(id).line),at=sim.hold({kind:'loc',id,index:3}).slice(),goal=[32,20,14]
 let last=first,peak=0
 const go=share=>{sim.drag(at.map((v,c)=>v+share*goal[c]));sim.integrate();const now=copy(sim.find(id).line),way=far(now,last);last=now;peak=max(peak,sim.living.scalp.readings.handN);return way}
 for(let i=1;i<=9;i++)go(i/9)
 for(let i=0;i<45;i++)go(1)
 for(let i=71;i>=0;i--)go(i/72)
 const ways=[0,0];for(let i=0;i<180;i++)ways[i/90|0]+=go(0)
 const lost=sim.living.lost().length;assert.ok(peak>14&&lost>5&&sim.grip.index>4,`a hard pull: ${peak} N, ${lost} hairs lost, held at ${sim.grip.index}`)
 // Before, its fastest point went 1702 and 2463 mm in these two seconds.
 assert.ok(ways[0]<120&&ways[1]<15,`in the two seconds with a still hand the fastest point of the loc goes ${ways} mm`)
 sim.letGo();const step=settle(sim,id)
 assert.ok(step<12,`a step of ${step} mm on the way home`);lies(sim,id,first,4);assert.equal(sim.living.lost().length,lost,'no hair is lost after the hand has let go')
})

test('a hard pull that begins right at the skin does not turn the root over',()=>{
 // Before, this loc came to rest 55 mm beside its place, with its root upside down: held that close to the skin it was a strut between hand and root.
 const id='R01.06',sim=new Simulation(engine,'pair').open(),first=copy(sim.find(id).line),at=sim.hold({kind:'loc',id,index:2}).slice(),goal=[26.8,0,13.4]
 assert.equal(sim.grip.index,3)
 for(let i=1;i<=9;i++){sim.drag(at.map((v,c)=>v+goal[c]*i/9));sim.integrate()}
 for(let i=0;i<30;i++)sim.integrate()
 const pull=sim.living.scalp.readings.handN;sim.letGo();settle(sim,id)
 assert.ok(pull>10,`pulled with ${pull} N`);lies(sim,id,first,4)
})

test('the scalp does not jump while hairs come out of it in a hard pull',()=>{
 // After every hair that came out the balance was found again without time passing, and so without the mass of the scalp. It jumped to where the pull would hold it at rest, by up to 13 mm in a step, and threw other locs aside.
 const id='L01.06',sim=new Simulation(engine,'head').open(),{n}=sim.find(id),at=sim.hold({kind:'loc',id,index:3}).slice(),others=['L03.04','R03.01','L01.04'],roots=()=>others.map(name=>sim.find(name).line[0].slice())
 let last=roots(),most=0,peak=0
 for(let i=1;i<=18;i++){sim.drag(at.map((v,c)=>v+n[c]*25*min(1,i/12)));sim.integrate();const now=roots();most=max(most,far(now,last));last=now;peak=max(peak,sim.living.scalp.readings.handN)}
 const lost=sim.living.lost().length;assert.ok(peak>14&&lost>15,`a hard pull: ${peak} N, ${lost} hairs lost`)
 assert.ok(most>.5&&most<2,`the roots of other locs glide by up to ${most} mm in a step`)
})

test('a loc whose place in the skin was given up while the scalp glides goes on from where the scalp has carried it',()=>{
 const room=choices.places;choices.places=1
 try{
  const sim=new Simulation(engine,'pair').open(),{scalp}=sim.living,id='L01.06',other='R01.06',line=()=>copy(sim.find(id).line);sim.play()
  const take=(id,index,mm,steps)=>{const h=sim.find(id),at=sim.hold({kind:'loc',id,index});for(let i=1;i<=steps;i++){sim.drag(at.map((v,c)=>v+h.n[c]*mm*i/steps));sim.integrate()}}
  take(id,8,1,10);sim.letGo();for(let i=0;i<200;i++)sim.integrate()
  // A hard pull at the other loc first lifts it off the head and then draws the whole scalp along. When it ends the scalp glides back.
  take(other,8,70,90);const moved=hypot(...scalp.rootOf(id).shift);assert.ok(moved>1,`the scalp has carried the loc by ${moved} mm`);sim.letGo();for(let i=0;i<4;i++)sim.integrate()
  sim.hold({kind:'press',point:sim.find(other).p.slice(),forceN:.1});for(let i=0;i<3;i++)sim.integrate()
  assert.ok(!scalp.sites.has('loc:'+id)&&scalp.locs.get(id).stays,'its place is given up')
  let last=line(),before=0;for(let i=0;i<3;i++){sim.integrate();const now=line();before=max(before,far(now,last));last=now}
  sim.hold({kind:'loc',id,index:8});let most=0;for(let i=0;i<9;i++){sim.integrate();const now=line();most=max(most,far(now,last));last=now}
  assert.ok(scalp.sites.has('loc:'+id))
  // In the hand the neck finds its own balance between its hairs again, and the hand holds the loc back while the scalp glides on under it. That takes the root about a millimetre further in the first step.
  assert.ok(most<2.5*before+.1,`it jumps by ${most} mm in a step when it is taken again, the scalp moved by ${before} mm in a step`)
 }finally{choices.places=room}
})
