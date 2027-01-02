// A loc that was pulled aside or carried over to the other side and is then let go: does it lie down on the head again by itself,
// no faster than weight and spring can drive it, and does it keep its hairs?
//
//   node --test lab/scalp/home.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {Simulation} from '../simulation.js'
import {readyPhase} from './strand.js'

const engine=globalThis.LabEngine,{PI,acos,cos,hypot,max,min,round,sin}=Math
const far=(a,b)=>max(...a.map((p,i)=>hypot(...p.map((v,k)=>v-b[i][k])))),shape=(sim,id)=>structuredClone(sim.find(id).line)
const dot=(a,b)=>a.reduce((sum,x,k)=>sum+x*b[k],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>a.map(x=>x/hypot(...a))
/** Turn of the neck of a loc since rest, counted on past half a turn [deg]. */
const turnOf=(sim,id)=>2*acos(max(-1,min(1,sim.living.scalp.locs.get(id).turn[0])))*180/PI
/** Lets go and waits until the clock stands still, at most 40 s or as many steps as asked. moves: when it last went faster than 4.5 mm/s [s]; late: largest step after 8 s [mm]; up: how much higher its middle of weight lies than in its place [mm]. */
const wait=(sim,id,first,most=3600)=>{
 const before=sim.living.lost().length,seen={steps:0,moves:0,fastest:0,late:0,most:0},{mass}=sim.solver.byId.get(id),whole=mass.reduce((a,m)=>a+m,0);let last=shape(sim,id)
 sim.letGo()
 while(sim.playing&&seen.steps<most){
  sim.integrate();seen.steps++
  const now=shape(sim,id),way=far(now,last);last=now
  if(way>.05)seen.moves=seen.steps/90
  seen.fastest=max(seen.fastest,way);seen.most=max(seen.most,turnOf(sim,id));if(seen.steps>720)seen.late=max(seen.late,way)
 }
 // A hair that is ready to fall comes out when the loc brushes past it. Every other one has to stay.
 const gone=sim.living.lost().slice(before).filter(({owner,serial})=>sim.living.scalp.learn(owner).records.phase[serial]!==readyPhase)
 return {...seen,seconds:seen.steps/90,home:far(last,first),up:last.reduce((a,p,j)=>a+mass[j]*(p[2]-first[j][2]),0)/whole,gone:gone.length,ended:!sim.playing}
}
const told=({seconds,moves,fastest,late,home,up,gone,most})=>`clock ${seconds.toFixed(1)} s, moved for ${moves.toFixed(1)} s, largest step ${fastest.toFixed(1)} mm, after 8 s ${late.toFixed(3)} mm, neck turned by up to ${most.toFixed(0)} degrees, ${gone} hairs lost, ${home.toFixed(2)} mm from its place, its weight ${up.toFixed(2)} mm higher`

// Since locs lie on the head, friction holds one that was moved where it has come to rest, and a heavy one can find a lower place than the one that it had. What must not be is a loc that stays up, goes on moving, or keeps its root hairs wound up.

test('a long, thick loc that is pulled aside swings back, lies down on the head and comes to rest',()=>{
 // Found by reviewers in the browser: 208 mm long and 10 mm thick, pulled 50 mm aside, it lay across the other loc, went on swinging by 20 to 34 mm in every step for ever, and hairs came out.
 // Its neck turned past half a turn. There the push of the twisted root hairs jumped to the other side, which gave it 4.4 mJ out of nothing, about once a second.
 // And what held the loc up at rest was a constant push that went on pushing when the loc had fallen over.
 for(const [settings,id] of [[{length:208,diameter:10},'L01.06'],[{length:208,diameter:10},'R01.06'],[{length:208,diameter:10,density:130},'L01.06'],[{length:151,diameter:10},'L01.06'],[{},'L01.06']]){
  const sim=new Simulation(engine,'pair').open(settings),first=shape(sim,id),at=sim.hold({kind:'loc',id,index:round(.6*(first.length-1))})
  for(let i=1;i<=45;i++){sim.drag([at[0]+50*i/45,at[1],at[2]]);sim.integrate()}
  for(let i=0;i<45;i++)sim.integrate()
  assert.ok(far(shape(sim,id),first)>40,'the hand must have carried it aside')
  const seen=wait(sim,id,first),name=`${id}, ${JSON.stringify(settings)}: ${told(seen)}`
  console.log(name)
  // A fall from twice its length would take it 13 mm in one step at the most. The first one lies still after 4 s. Then the skin under its root gives way slowly, as skin does, and around the 13th second it rolls on by 7 mm to a lower place.
  assert.ok(seen.ended&&seen.moves<16,name);assert.ok(seen.fastest<13,name);assert.ok(seen.late<.2,name);assert.ok(seen.up<.5,name);assert.equal(seen.gone,0,name);assert.equal(sim.solver?.mended??0,0)
 }
})

test('locs with months of new growth, soaked ones and very heavy ones lie down again after a touch',()=>{
 // Found by reviewers: on day 240 a loc that was moved by half a millimetre fell over and stayed 36 mm beside its place, on day 365 about 50 mm, and so did a soaked loc on day 0.
 // Their root hairs were tied to the loc as far up as the new growth reached, 43 to 102 mm, to a stiff piece that is 15 mm long. And the weight of a loc had tilted its root hairs by 30 degrees, so that a push in the same direction took it over the top.
 for(const [settings,id,mm] of [[{ageDays:120},'R01.06',40],[{ageDays:240},'R01.06',.5],[{ageDays:365},'L01.06',20],[{ageDays:730},'R01.06',20],[{'scalp.wetness':1},'R01.06',20],[{length:250,diameter:12},'R01.06',20]]){
  const sim=new Simulation(engine,'pair').open(settings),first=shape(sim,id),{n}=sim.find(id),at=sim.hold({kind:'loc',id,index:12}).slice()
  for(let i=1;i<=30;i++){sim.drag(at.map((v,c)=>v+n[c]*mm*i/30));sim.integrate()}
  const seen=wait(sim,id,first),name=`${id}, ${JSON.stringify(settings)}, touched by ${mm} mm: ${told(seen)}`
  console.log(name)
  // No further from its place than the hand had carried it, unless it lies lower there.
  assert.ok(seen.moves<8,name);assert.ok(seen.late<.1,name);assert.ok(seen.up<.5,name);assert.ok(seen.home<mm+2||seen.up<-1,name);assert.equal(seen.gone,0,name)
 }
})

test('a loc that recoils from the hardest pull unwinds again',()=>{
 // Found in the browser: pulled with 14 N and let go, this loc wound itself by almost a whole turn on its way back. Root hairs as straight lines can't tell a whole turn from none, so it came to rest like that, 27 mm beside its place.
 // Wound hairs lie round each other, are longer, and turn it back.
 const id='L01.06',sim=new Simulation(engine,'pair').open(),first=shape(sim,id),at=sim.hold({kind:'loc',id,index:20}).slice(),goal=[65.9,119.4,128.5]
 for(let i=1;i<=15;i++){sim.drag(at.map((v,k)=>v+(goal[k]-v)*i/15));sim.integrate()}
 for(let i=0;i<30;i++)sim.integrate()
 const pull=sim.living.scalp.readings.pullN,turned=turnOf(sim,id),seen=wait(sim,id,first,360),left=turnOf(sim,id),name=`pulled with ${pull.toFixed(1)} N, neck turned by ${turned.toFixed(0)} degrees in the hand: ${told(seen)}, and its neck is ${left.toFixed(1)} degrees from there`
 console.log(name)
 assert.ok(pull>12,name);assert.ok(seen.fastest<28,name);assert.ok(seen.moves<4,name);assert.ok(seen.up<1.5,name);assert.ok(left<45,name);assert.equal(seen.gone,0,name)
})

test('a loc that is carried over to the other side of its root finds its way back',()=>{
 // The first two hang as in files from before. The second one is led so far round that its neck stands past half a turn when the hand opens.
 for(const [id,angle,least,settings] of [['L01.06',240,90,{hangs:false}],['R01.06',300,180,{hangs:false}],['L01.06',270,90,{}],['R01.06',240,60,{}]]){
  const sim=new Simulation(engine,'pair').open(settings),{scalp}=sim.living,first=shape(sim,id),at=sim.hold({kind:'loc',id,index:round(.6*(first.length-1))}),{n}=sim.find(id),o=Array.from(scalp.locs.get(id).origin)
  // The hand goes round the root, over the top, about an axis that lies in the skin.
  const arm=at.map((x,k)=>x-o[k]),axis=unit(cross(arm,n)),side=cross(axis,arm),total=angle*PI/180,steps=round(Math.abs(total)*hypot(...arm)/6.7)
  for(let i=1;i<=steps;i++){const t=total*i/steps;sim.drag(arm.map((x,k)=>o[k]+x*cos(t)+side[k]*sin(t)+axis[k]*dot(axis,arm)*(1-cos(t))));sim.integrate()}
  for(let i=0;i<45;i++)sim.integrate()
  const held=turnOf(sim,id),seen=wait(sim,id,first),name=`${id}, round by ${angle} degrees, neck turned by ${held.toFixed(0)} in the hand: ${told(seen)}`
  console.log(name)
  // Bent over and let go it has the spring of a whole loc as well as its weight.
  assert.ok(held>least,name);assert.ok(seen.ended&&seen.moves<8,name);assert.ok(seen.fastest<50,name);assert.ok(seen.late<.1,name);assert.ok(seen.up<.5,name);assert.ok(seen.home<(settings.hangs===false?.3:25),name);assert.equal(seen.gone,0,name)
 }
})
