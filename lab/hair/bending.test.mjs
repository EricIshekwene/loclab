// What a loc weighs and how stiff it is: counted from its hairs, place by place.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {constantsOf} from '../scalp/evidence.js'
import {scalpOf} from '../scalp/settings.js'
import {hairBase} from '../settings.js'
import {Simulation} from '../simulation.js'
import {bendingAt,felt,gramsAt,gramsOf,hairGrams,springOf} from './bending.js'
import {bendOf,grownTo,guideFor} from './grown.js'
import {head} from './test-tools.mjs'
import {weight} from './wear.js'

const hair={bend:.0025,modulus:2700},sum=g=>{const n=g.mass.length-1,step=g.length/n;return g.mass.reduce((a,m,i)=>a+m*step*(i&&i<n?1:.5),0)}

test('a coil bends as the spring that it is: the formula against the energy of a wound hair, added up piece by piece',()=>{
 // Line on a cylinder, a moment of 1 across it. Its part along the hair twists the hair, the rest bends it.
 const twisting=.74,byHand=c=>{const up=1/c,flat=Math.sqrt(1-up*up),n=3600;let energy=0;for(let i=0;i<n;i++){const along=-flat*Math.sin(2*Math.PI*i/n);energy+=(along*along/twisting+1-along*along)/n}return 1/(energy*c)}
 for(const c of [1,1.2,1.6,2.1,2.6,5])assert.ok(Math.abs(springOf(c)/byHand(c)-1)<1e-9,`${c} mm of hair per mm: ${springOf(c)} and ${byHand(c)}`)
 assert.equal(springOf(1),1);assert.equal(springOf(.7),1,'a hair is never shorter than its line')
})
test('hairs that slide add up, hairs that hold each other bend as one body',()=>{
 const o={hairs:700,contour:2,packing:.17,wide:6,holds:0,holdsHalf:.16,...hair},loose=bendingAt(o);assert.ok(Math.abs(loose/(700*hair.bend*springOf(2))-1)<1e-12);assert.ok(Math.abs(bendingAt({...o,hairs:1400})/loose-2)<1e-12)
 const body=x=>bendingAt({...o,...x})-loose,full=felt*hair.modulus*.17**3*Math.PI/4*3**4
 assert.ok(Math.abs(body({holds:1e6})/full-1)<1e-6);assert.ok(Math.abs(body({holds:.16})/full-.5)<1e-9,'half of it at as many holds as give half of the packing')
 assert.ok(Math.abs(body({holds:1,wide:12})/body({holds:1})-16)<1e-6,'twice as wide, 16 times as stiff');assert.ok(Math.abs(body({holds:1,packing:.34})/body({holds:1})-8)<1e-6,'twice as dense, 8 times as stiff')
 // Two equal locs that are one body: cut twice as large, each has half of it.
 assert.ok(Math.abs(2*body({holds:1,body:2})/body({holds:1,wide:6*Math.SQRT2})-1)<1e-9)
})
test('the guide weighs exactly what the loc weighs, with beads and residue where they are',()=>{
 const wax=Array.from({length:12},(_,i)=>({day:20+10*i,kind:'product',what:2,grams:20})),bead={day:150,kind:'beads',grams:3,atMm:20,forDays:0}
 const bare=head()('L01.06',200),waxed=head(wax)('L01.06',200),beaded=head([bead])('L01.06',200)
 const own=x=>{const volume=Array.from({length:x.loc.size},(_,i)=>x.loc.volume[i]).reduce((a,b)=>a+b,0);return hairGrams*volume}
 const more=x=>gramsOf(x.loc)/own(x)-1;assert.ok(more(bare)>0&&more(bare)<.1,`what grease, flakes and hard water leave is ${(100*more(bare)).toFixed(1)} % of the hair`);assert.ok(more(waxed)>more(bare)+.02,`with wax ${(100*more(waxed)).toFixed(1)} %`);assert.ok(Math.abs(gramsOf(beaded.loc)-gramsOf(bare.loc)-3)<.01,'3 g of beads')
 for(const x of [bare,waxed,beaded]){assert.equal(x.loc.counts().grams,gramsOf(x.loc));let all=0;for(let i=0;i<x.loc.size;i++)all+=gramsAt(x.loc,i);assert.equal(all,gramsOf(x.loc))}
})
test('a loc gets heavier and stiffer with age, and the motion engine reads that at every joint',async()=>{
 const sim=new Simulation(await loadEngine(),'pair').open({...hairBase,'hair.on':true,ageDays:1}),middle=[],grams=[]
 for(const day of [1,60,365]){
  await sim.grow({ageDays:day});const h=sim.strands[0],{mass,bend}=h.inside,g=guideFor(h,sim.settings),{loc}=grownTo(h,sim.settings),n=bend.length-1;assert.deepEqual(mass,g.mass);assert.deepEqual(bend,g.bend);assert.equal(mass.length,h.line.length)
  assert.ok(Math.abs(sum(g)/gramsOf(loc)-1)<1e-9,`day ${day}: ${sum(g)} g along the guide, ${gramsOf(loc)} g of hair`);grams.push(sum(g))
  const inner=bend.slice(Math.ceil(n*.3),Math.ceil(n*.8)).sort((a,b)=>a-b);middle.push(inner[inner.length>>1]);assert.ok(bend.at(-1)<inner[0],'the thin end is the softest')
  const single=loc.counts().standing*bendOf(sim.settings);assert.ok(middle.at(-1)>.1*single,`${middle.at(-1)} N mm2 against ${single} of its hairs side by side`);assert.equal(scalpOf(sim.settings).hairModulus,2.7)
 }
 assert.ok(grams[0]<grams[1]&&grams[1]<grams[2],grams.join(', '));assert.ok(middle[0]<1&&middle[2]>5*middle[0]&&middle[2]<100,`new coil, two months, a year: ${middle.map(x=>x.toFixed(2)).join(', ')} N mm2`)
})

test('a soaked loc weighs as many times what it weighs dry here as where it is pulled and swings',()=>{
 assert.equal(weight.wet,constantsOf().wetWeight)
})
