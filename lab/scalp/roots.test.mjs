// Where are the root hairs of a loc tied to it? A drawn root hair runs on along its loc, after months of new growth
// for up to 100 mm. It is tied near the end of the first piece that moves with the neck, and the rest of it belongs to the loc.
//
//   node --test lab/scalp/roots.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {insideAll} from '../hair/inside.js'
import {Simulation} from '../simulation.js'
import {pointAt,rootsOf,shortest} from './roots.js'
import {rootKeys} from './strand.js'

const {PI,cos,hypot,max,sin}=Math,engine=globalThis.LabEngine,far=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const lengthOf=line=>line.slice(1).reduce((sum,p,i)=>sum+far(p,line[i]),0)
/** Equal pieces along a path that is given by its corners. */
const pieces=(path,count)=>{const whole=lengthOf(path);return Array.from({length:count+1},(_,i)=>pointAt(path,whole*i/count))}
/** The roots of a loc with one hair. Returns the place of its tie, how far it lies along the hair, and the whole length of the hair [mm]. */
const tied=(line,hair,within)=>{
 const steps=400,drawn=pieces(hair,steps),long=lengthOf(hair),records=Object.fromEntries(rootKeys.map(key=>[key,[0]]))
 const {end,contour}=rootsOf({points:drawn.flat(),stride:3,steps,lengths:[long],loose:[0],records,placeOf:(p,out)=>{out[0]=p[0];out[1]=p[1]},line,within})
 return {at:[...end],mm:contour[0],long}
}

test('a hair that runs along its loc is tied at the end of the first piece, a hair that ends before at its end',()=>{
 const line=pieces([[0,0,0],[0,0,60]],12),hair=[[6,0,0]];for(let i=0;i<=420;i++)hair.push([2*cos(i*PI/30),2*sin(i*PI/30),8+i/10])
 const {at,mm,long}=tied(line,hair,15)
 assert.ok(Math.abs(at[2]-15)<.02&&Math.abs(hypot(at[0],at[1])-2)<.05,`tied at ${at}`)
 // The same path, measured only up to that height.
 const upTo=lengthOf(hair.filter((p,i)=>i===0||p[2]<=15));assert.ok(Math.abs(mm-upTo)<.05,`${mm} mm of hair up to the tie, the path up to there is ${upTo} mm`);assert.ok(mm<long/2)
 const short=tied(line,hair.filter(p=>p[2]<12),15);assert.equal(short.mm,short.long);assert.ok(Math.abs(short.at[2]-12)<.2)
})

test('a loc that bends over and hangs down past its own pores holds its hairs where they pass the first piece',()=>{
 // Up 10 mm, over in an arc of 6 mm and down again 12 mm beside its root. The pore of this hair lies 3 mm from the part that hangs down.
 const path=[[0,0,0],[0,0,10]];for(let i=1;i<=18;i++)path.push([6-6*cos(i*PI/18),0,10+6*sin(i*PI/18)]);path.push([12,0,-60])
 const line=pieces(path,24),{at,mm}=tied(line,[[9,0,0],[1.5,0,7],...path.slice(1).map(([x,y,z])=>[x,1.5,z])],9)
 assert.ok(far(at,[0,0,9])<2.5,`tied at ${at}, the first piece ends at 0,0,9`);assert.ok(mm>shortest&&mm<14,`${mm} mm from its pore`)
})

test('a hair that comes to a loc along the skin just above its first piece is tied where it comes to it, and never closer to its pore than 5 mm',()=>{
 const line=pieces([[0,0,0],[0,0,4],[0,3,6],[0,80,6]],20),top=pointAt(line,14),beside=tied(line,[[7,11,0],[1,14,6],[1,80,6]],14)
 assert.ok(far(beside.at,[1,14,6])<1&&far(beside.at,top)<5,`tied at ${beside.at}, ${far(beside.at,top)} mm from the end of the first piece at ${top}`);assert.ok(beside.mm>7)
 const under=tied(line,[[0,9,4],[0,10,6],[0,80,6]],14);assert.ok(Math.abs(under.mm-shortest)<.01,`${under.mm} mm`)
 // A hair that passes that height beside the loc and ends right at it is tied at its end, with its whole length.
 const ends=tied(line,[[7,9,0],[6,9.2,5],[.5,9.8,6.2]],14);assert.ok(far(ends.at,[.5,9.8,6.2])<1e-9&&Math.abs(ends.mm-ends.long)<1e-9,`tied at ${ends.at} after ${ends.mm} of ${ends.long} mm`)
})

test('a hair that comes back to its loc only with its far end is tied there, with its whole length',()=>{
 // It runs up 8 mm beside the loc and ends 1 mm from it. No drawn piece follows behind that end.
 const line=pieces([[0,0,0],[0,0,60]],12),{at,mm,long}=tied(line,[[8,0,0],[8,0,15.5],[1,0,16]],15)
 assert.ok(far(at,[1,0,16])<1e-9,`tied at ${at}`);assert.ok(Math.abs(mm-long)<1e-9,`${mm} of ${long} mm`)
})

test('locs of real hairs stand on their roots on every day that is looked at',async()=>{
 // On day 200 one hair of 738 was tied at a place that was not a number, and the whole scalp could not be made.
 await insideAll();let hairs=0
 for(const ageDays of [0,45,130,200,290,500]){
  const {living:{scalp},strands}=new Simulation(engine,'pair').open({'hair.on':true,ageDays})
  for(const h of strands){
   const {end,contour,count}=scalp.rootsUnder(h);assert.ok(count>300);hairs+=count
   for(let i=0;i<count;i++)assert.ok([0,1,2].every(c=>Number.isFinite(end[3*i+c]))&&contour[i]>0&&Number.isFinite(contour[i]),`day ${ageDays}, ${h.id}, hair ${i}: ${contour[i]} mm to ${end.slice(3*i,3*i+3)}`)
   assert.equal(scalp.buildLoc(h.id).site.bundle.count,count)
  }
 }
 console.log(`${hairs} root hairs of real locs on six days`)
})

test('after two years no hair of a loc that hangs close past its own root is tied far away from its first piece',()=>{
 // Before, 91 of the hairs of R01.04 were tied at their drawn ends, up to 146 mm from there, and held the neck like long levers.
 const {scalp}=new Simulation(engine,'head').open({ageDays:730}).living
 for(const id of ['R01.04','L03.10']){
  const h=scalp.locs.get(id).strand,{end,count,contour}=scalp.rootsUnder(h),top=pointAt(h.rest,scalp.stemOf(h));let most=0,above=0
  for(let i=0;i<count;i++){const mm=far(end.subarray(3*i,3*i+3),top);most=max(most,mm);if(mm>10)above++;assert.ok(contour[i]>=shortest-1e-5,`hair ${i} of ${id} is tied after ${contour[i]} mm`)}
  assert.ok(count>500&&most<25&&above<.03*count,`${id}: ${above} of ${count} hairs are tied more than 10 mm from there, the farthest ${most} mm`)
 }
})
