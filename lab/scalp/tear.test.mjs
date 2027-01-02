// The skin of the head moves in one piece. Once the map of the scalp ended across the forehead and above the ears,
// while the skin there still glided by up to 9 mm: at that line it tore, by up to 7.5 mm within 1 mm.
//
//   node --test lab/scalp/tear.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {Simulation} from '../simulation.js'
import {beside,movementAt,placeTo,towards} from './chart.js'

const engine=globalThis.LabEngine,{acos,cos,hypot,max,min,round,sin,sqrt}=Math,plain=x=>JSON.parse(JSON.stringify(x)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],apart=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
/** Directions spread evenly over the head, from the crown down to the nape and the cheeks. */
function *directions(count){
 for(let k=0;k<count;k++){const z=1-2*(k+.5)/count,r=sqrt(1-z*z),turn=k*2.399963229728653;if(z>-.7)yield [r*cos(turn),r*sin(turn),z]}
}
/** Takes a loc of the full head at 60 % of its length and leads it to a place within a third of a second. */
function pull(id,target,steps=36){
 const sim=new Simulation(engine,'head').open(),{line}=sim.find(id),index=round(.6*(line.length-1)),at=line[index].slice();sim.play();sim.hold({kind:'loc',id,index})
 for(let k=1;k<=steps;k++){sim.drag(at.map((x,c)=>x+(target[c]-x)*min(1,k/24)));sim.integrate()}
 return sim
}

for(const [name,id,target,least] of [
 ['at the hairline, over the face','L04.01',[10,-125,10],10],
 ['at the temple, over the face','L06.01',[-40,-125,10],10],
 ['above the ear, down in front of it','L06.03',[-95,-45,-5],10],
 ['behind the ear, down','L06.05',[-95,30,-40],3],
 ['at the nape, aside and down','R04.11',[60,110,-70],3]
])test(`the skin moves in one piece when a loc is pulled ${name}`,()=>{
 const sim=pull(id,target),{scalp}=sim.living,{levels}=scalp,root=towards(...scalp.locs.get(id).uv),a=[0,0,0,0],b=[0,0,0,0],own=[0,0,0]
 let near=0,far=0,most=0,missed=0,count=0
 for(const e of directions(12000)){
  movementAt(levels,...e,a);most=max(most,hypot(a[0],a[1],a[2]))
  for(const way of beside(e)){
   movementAt(levels,...e.map((x,k)=>x+.01*way[k]),b)
   // Round the root the skin is lifted into a tent, which is steep.
   if(acos(min(1,dot(e,root)))<.25)near=max(near,apart(a,b));else far=max(far,apart(a,b))
  }
  // What is drawn and what the locs feel is what the scalp has found.
  if(count++%4===0){scalp.shiftAt(...placeTo(e),own);missed=max(missed,apart(a,own))}
 }
 assert.ok(most>least,`the skin moves by ${most} mm`)
 assert.ok(far<.8,`a step of ${far} mm within a hundredth of a radian, about 1 mm`);assert.ok(near<1.5,`a step of ${near} mm close to the root`)
 assert.ok(missed<1,`drawn ${missed} mm beside the place that was found`)
 assert.equal(max(...[...scalp.sites.values()].map(place=>place.site.failed)),0);assert.equal(sim.solver.mended,0)
})

test('the brow goes along half as far as the crown, lids and nose stay',()=>{
 // A loc in the middle of the hairline, pulled straight down the face.
 const sim=pull('L01.01',[-5,-140,20],45),{levels}=sim.living.scalp,out=[0,0,0,0],moves=(y,z,x=0)=>{movementAt(levels,x,y-8,z-53,out);return hypot(out[0],out[1],out[2])}
 const forehead=moves(-97,75),brow=moves(-95,50),lid=moves(-88,35,30),nose=moves(-100,30)
 assert.ok(forehead>4,`the forehead moves by ${forehead} mm`);assert.ok(brow>.3*forehead&&brow<.65*forehead,`the brow moves by ${brow} mm, the forehead by ${forehead} mm`);assert.ok(lid<.1*forehead&&nose<.1*forehead,`the lid moves by ${lid} mm, the nose by ${nose} mm`)
})

test('a case that was saved with the older map of the movement still opens in the middle of a pull',()=>{
 const sim=new Simulation(engine,'pair').open(),id='R01.06';sim.play();const at=sim.hold({kind:'loc',id,index:18}).slice()
 for(let i=1;i<=15;i++){sim.drag(at.map((x,c)=>x+[40,10,30][c]*min(1,i/12)));sim.integrate()}
 const file=plain(sim.snapshot({camera:{center:[0,0,0],height:90,yaw:.3,pitch:.2}})),{scalp}=file.scalp,here=sim.strands.map(h=>plain(h.line)),felt=[0,0,0],before=sim.find(id).line[0].slice();sim.living.scalp.lift(before,felt)
 // Until now the movement lay on a map of u and v that ended at the hairline.
 const old=(nu,nv)=>({u0:-1.34,v0:-1.12,du:2.68/(nu-1),dv:3.32/(nv-1),nu,nv,data:{typed:'Float32Array',text:Buffer.from(new Float32Array(4*nu*nv).buffer).toString('base64')}})
 for(const key of ['last','next'])scalp[key]=[old(65,81),scalp[key][1]&&old(97,97)]
 const other=new Simulation(engine,'pair').open();other.restore(file)
 assert.deepEqual(other.strands.map(h=>plain(h.line)),here,'every loc lies where it was')
 const again=[0,0,0];other.living.scalp.lift(before,again)
 assert.ok(hypot(...felt)>1&&apart(again,felt)<.2,`the skin lies ${apart(again,felt)} mm beside its place`)
 other.play();for(let i=0;i<30;i++)other.integrate();assert.equal(other.solver.mended,0)
})
