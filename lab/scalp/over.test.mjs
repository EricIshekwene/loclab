// What a hand pulls stays outside the head, and no moment of a pull takes forever.
// Every pull here went wrong before: into the head, or into a search without end.
//
//   node --test lab/scalp/over.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {insideAll} from '../hair/inside.js'
import {Simulation} from '../simulation.js'
import {Rods,choices as rodChoices} from './rods.js'
import {choices} from './site.js'
import {SkinSheet} from './skin.js'

const engine=globalThis.LabEngine,{abs,max,min,round}=Math,head=engine.ground([{width:1,depth:1}],null,0)
// Counts the rounds of every search for a balance, and ends a test that goes on for more than a moment.
let rounds=0,longest=0
const {solve}=SkinSheet.prototype
SkinSheet.prototype.solve=function(...a){
 const found=solve.apply(this,a);rounds+=found.newton;longest=max(longest,found.newton)
 if(rounds>600)throw Error('One step needs more than 600 rounds.')
 return found
}
// Does every loc find its place in every piece of time? The longest move that a loc would still make, and how much deeper it lies in the skin than it feels, or less deep.
let left=0,off=0
const {piece}=Rods.prototype,spot=[0,0,0],lifted=[0,0,0]
Rods.prototype.piece=function(...a){
 piece.apply(this,a)
 for(const rod of this.rods)if(rod.awake&&rod.free){
  left=max(left,rod.due)
  for(let p=2*rod.stem+1,{gap,face,from}=rod;p<=2*rod.n;p++)if(gap[p]<Infinity){
   this.spotOf(rod,rod.x,p,spot)
   const felt=spot.reduce((sum,x,c)=>sum+(x-from[3*p+c])*face[3*p+c],gap[p])
   if(this.facade?.lift(spot,lifted))for(let c=0;c<3;c++)spot[c]-=lifted[c]
   const there=this.ground.gap(spot)-this.radiusOf(rod,p)
   off=max(off,abs(min(felt,0)-min(there,0)))
  }
 }
}
/** Leads the hand for some steps. Returns how deep the loc goes into the skin beyond its stiff first piece, the strongest pull and the most rounds of one step [mm, N, none]. */
const lead=(sim,id,steps,to)=>{
 let deep=-Infinity,pull=0,most=0;longest=left=off=0
 for(let k=1;k<=steps;k++){
  const goal=to(k);if(goal)sim.drag(goal)
  rounds=0;sim.integrate();most=max(most,rounds);pull=max(pull,sim.living.readings.handN??0)
  // The skin itself moves by several millimetres under a tight loc, so the depth counts from where it lies now.
  if(!sim.independent)for(let {line,radii}=sim.find(id),j=4;j<line.length;j++){
   const p=line[j].slice();if(sim.solver.facade.lift(p,lifted))for(let c=0;c<3;c++)p[c]-=lifted[c]
   deep=max(deep,radii[j]-head.gap(p))
  }
 }
 assert.ok(longest<=choices.rounds&&most<2*choices.rounds,`${longest} rounds in one search, ${most} in one step`)
 assert.ok(left<=rodChoices.far,`a loc would still move by ${left} mm`)
 return {deep,pull,most}
}
const way=(a,b,t)=>a.map((x,c)=>x+(b[c]-x)*min(1,t)),failed=sim=>max(0,...[...sim.living.scalp.sites.values()].map(place=>place.site?.failed??0))

for(const [name,end,pullN,lost,arrives] of [
 // The pointer lifted the loc off the temple and went over the forehead, in the plane of the screen and so through the head.
 ['over the forehead',()=>[[-64,-93,61],[18,-44,86]],2,0,true],
 // Along the temple into the corner of the eye, where the nose stops it. The loc is tight over the brow then.
 ['across the face',()=>[[38,-30,66]],14,4,true],
 // To the very place on the other side of the head. The hand is still on its way around the head at the end.
 ['straight through the head',at=>[[-at[0],16-at[1],106-at[2]]],16,40,false]
])test(`a loc that is pulled ${name} stays on the skin`,()=>{
 const sim=new Simulation(engine,'head').open(),id='L02.01',at=sim.hold({kind:'loc',id,index:round(.6*(sim.find(id).line.length-1))}).slice(),led=[]
 let from=at;for(const goal of end(at)){const start=from;led.push(lead(sim,id,24,k=>way(start,goal,k/12)));from=goal}
 const deep=max(...led.map(l=>l.deep)),pull=max(...led.map(l=>l.pull))
 // A tight loc is pressed flat by up to half its width, which the contact shows as depth.
 assert.ok(deep<2,`${deep} mm in the head`);assert.ok(pull<pullN,`${pull} N`);assert.ok(sim.living.lost().length<=lost,`${sim.living.lost().length} hairs lost`);assert.equal(failed(sim),0)
 // The loc presses the skin in under the hand. A hand is moved out of the skin as it lies when the step begins, and within the step the skin can rise again.
 const hand=sim.grip.at.slice();if(sim.solver.facade.lift(hand,lifted))for(let c=0;c<3;c++)hand[c]-=lifted[c]
 assert.ok(head.gap(hand)>-.5,`the hand is ${-head.gap(hand)} mm in the skin`)
 // A tight loc moves by millimetres in one piece of time. Where it has gone along the skin it has to look at it again.
 assert.ok(off<1,`it lies ${off} mm deeper in the skin than it feels, or less deep`)
 // The pointer stands still now, and so does a hand that has arrived. The skin sinks and rises with the pull, and a hand that followed each of these dents went to and fro by a millimetre in every step.
 const stood=sim.grip.at.slice();let moved=0;for(let k=0;arrives&&k<6;k++){const was=sim.grip.at.slice();sim.integrate();moved=max(moved,...sim.grip.at.map((x,c)=>abs(x-was[c])))}
 assert.ok(moved<.1,`the hand still moves by ${moved} mm in a step, and stood at ${stood}`)
})

test('two locs that are drawn across each other cost no search without end',()=>{
 // The hand leads one loc of the crown low over the other one and stays there, pulled tight.
 const sim=new Simulation(engine,'pair').open(),id='R01.06';sim.play();sim.hold({kind:'loc',id,index:26})
 const {pull}=lead(sim,id,130,k=>k<10?null:way([41.2,52.5,60.5],[-39.2,9.6,63.1],(k-10)/64))
 assert.ok(pull<2,`${pull} N`);assert.equal(sim.living.lost().length,0);assert.equal(failed(sim),0)
})

test('a year-old loc of real hairs follows a hand to the underside of the piece of skin',async()=>{
 // The balance at the root once took the way round the whole head for the length of the loc, and a pressed loc for a spring that pushes ever harder.
 await insideAll()
 const sim=new Simulation(engine,'pair').open({'hair.on':true,ageDays:365}),id='R01.06',h=sim.find(id);sim.play()
 const at=sim.hold({kind:'loc',id,index:round(60/(h.L/(h.line.length-1)))}).slice(),{pull}=lead(sim,id,45,k=>way(at,[10,10,130],k/4))
 assert.ok(pull<8,`${pull} N`);assert.ok(sim.living.lost().length<5,`${sim.living.lost().length} hairs lost`);assert.equal(failed(sim),0)
 assert.ok(sim.clearOf(sim.grip.at.slice())<.5,'the hand is outside the piece')
})

test('a hand that holds a single hair slides over the skin too',()=>{
 const sim=new Simulation(engine,'pair').open(),[{n}]=sim.owners(),{line}=sim.showHair(411),mid=line[line.length>>1]
 const held=sim.pullHair({origin:mid.map((x,c)=>x+60*n[c]),direction:n.map(x=>-x)},.4,.05);assert.equal(held.kind,'root')
 let most=0
 for(let k=1;k<=40;k++){sim.drag(held.at.map((x,c)=>x-60*n[c]*min(1,k/12)));sim.integrate();if(sim.grip)most=max(most,sim.clearOf(sim.grip.at.slice()))}
 assert.ok(sim.grip,'the hair is still in the hand');assert.ok(most<.3,`the hand is ${most} mm in the skin`)
 const gone=sim.grip.target.map((x,c)=>x-sim.grip.at[c]);assert.ok(max(...gone.map(x=>x<0?-x:x))>20,'the pointer goes on into the head')
})
