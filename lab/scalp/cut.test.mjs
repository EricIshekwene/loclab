// Scissors go through a whole loc: what does the part on the head do, what the part that comes off, and does everything stay so?
//
//   node --test lab/scalp/cut.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {clearance} from '../clearance.js'
import {insideAll} from '../hair/inside.js'
import {hairBase} from '../hair/settings.js'
import {replay} from '../replay.mjs'
import {Simulation} from '../simulation.js'
import {endOf,hairBelow} from './cuts.js'
import {surfaces} from './rods.js'

const engine=globalThis.LabEngine,{abs,hypot,max,min}=Math,plain=x=>JSON.parse(JSON.stringify(x)),id='L01.06'
const view={camera:{center:[0,0,0],height:90,yaw:.3,pitch:.2}},same={guidesMm:0,speedMmS:0,hairsMm:0,surfaceMm:0,probesMm:0,scalp:true}
const far=(a,b)=>{assert.equal(a.length,b.length);return max(...a.map((p,i)=>hypot(...p.map((v,k)=>v-b[i][k]))))}
const body=(sim,name=id)=>sim.bodyOf(sim.find(name)),said=sim=>sim.takeNotices().map(n=>n.text)
/** Everything that decides how a case goes on. */
const all=sim=>plain([sim.strands.map(h=>h.line),sim.bodies.map(h=>[h.id,h.cut,h.line,h.velocity&&[...h.velocity],h.roll&&[...h.roll]]),sim.loose.map(h=>[h.id,h.cut,h.line,h.velocity&&[...h.velocity],h.roll&&[...h.roll],h.spin]),sim.cuts,sim.living.toJSON(),sim.released,sim.pulled.records])
/** Lets time run until the clock stops by itself. Returns the steps. */
const rest=sim=>{let n=0;while(sim.playing&&n<3700){sim.integrate();n++}assert.ok(!sim.playing,'the clock stops');return n}
/** Mass of a rod, and the middle of it, from its own joints [t, mm]; times 9810 mm/s^2 it is the weight [N]. */
const weigh=rod=>{let m=0;const at=[0,0,0];for(let j=0;j<=rod.n;j++){m+=rod.mass[j];for(let k=0;k<3;k++)at[k]+=rod.mass[j]*rod.x[3*j+k]}return {m,at:at.map(x=>x/m)}}
const opened=(view='pair',change={})=>{const sim=new Simulation(engine,view);sim.open({ageDays:0,...change});return sim}

test('both parts of a cut loc weigh together what the loc weighed, and nothing moves at that moment',()=>{
 const sim=opened();sim.play();sim.integrate()
 const whole=weigh(sim.solver.byId.get(id)),line=plain(sim.find(id).line)
 // `cutLoc` takes the first step at once. Here only the cut itself is looked at.
 const {lower}=sim.sever({id,arcMm:106,part:id+'#1'}),a=weigh(sim.solver.byId.get(id)),b=weigh(sim.solver.byId.get(id+'#1'))
 assert.ok(abs(a.m+b.m-whole.m)<1e-9*whole.m,`${a.m} + ${b.m} = ${whole.m} t`)
 for(let k=0;k<3;k++)assert.ok(abs((a.m*a.at[k]+b.m*b.at[k])/whole.m-whole.at[k])<1e-6)
 assert.ok(far(body(sim).line,line.slice(0,body(sim).line.length))<1e-9&&far(lower.line,line.slice(lower.skip,lower.skip+lower.line.length))<1e-9)
})

test('the part on the head lifts its end, comes to rest in its own balance, and its roots carry only what is left and what the head does not carry',()=>{
 const sim=opened(),loc=()=>{const {scalp}=sim.living;scalp.weigh();return scalp.locs.get(id)},before=hypot(...loc().rest.force),last=()=>body(sim).line[21][2],low=last(),{forceN,arcMm,part}=sim.cutLoc({id,arcMm:106})
 // Scissors for a whole loc: 0.3 + 10 A^0.74 with the area of its hairs.
 const r=sim.find(id).radii[Math.round(arcMm*(sim.find(id).line.length-1)/sim.find(id).L)],area=Math.PI*r*r*sim.living.scalp.restDensity/1320;assert.ok(abs(forceN-.3-10*area**.74)<1e-9&&part===id+'#1',`${forceN} N, ${part}`)
 rest(sim)
 // It lies on the head. Friction may hold it a little before its balance.
 const off=far(body(sim).line,body(sim).rest);assert.ok(off<.2,`${off} mm from its balance`);assert.ok(last()>low+5,`the last joint before the cut: ${low} -> ${last()} mm`)
 const {force,weightN}=loc().rest,now=hypot(...force),{support}=sim.bedOf(body(sim));assert.ok(now<.75*before&&now>.3*before,`${before} -> ${now} N`)
 let up=0;for(let i=2;i<support.length;i+=3)up+=support[i];assert.ok(up>weightN&&abs(up-weightN-force[2])<1e-12,`the head carries ${up} N, the loc weighs ${weightN} N, the root pulls with ${force[2]} N`)
 assert.equal(sim.loose.length,0,'what came off has fallen out of the picture')
})

test('the part that comes off falls as fast as anything falls, and no force from the head moves it',()=>{
 const sim=opened();sim.play();sim.integrate();sim.sever({id,arcMm:106,part:id+'#1'})
 const rod=sim.solver.byId.get(id+'#1'),start=weigh(rod).at
 for(let k=1;k<=9;k++)sim.integrate()
 // Two pieces of 1/180 s per step: way = g h^2 n (n + 1) / 2. The air takes less than 2 % in a tenth of a second.
 const end=weigh(rod).at,n=18,h=1/180,way=9810*h*h*n*(n+1)/2,fell=start[2]-end[2];assert.ok(abs(fell/way-1)<.02,`${fell} of ${way} mm`)
 assert.ok(hypot(end[0]-start[0],end[1]-start[1])<.02*way,`${end[0]-start[0]} ${end[1]-start[1]} mm aside`)
 assert.equal(sim.solver.mended,0)
})

test('a hand that holds the loc beyond the cut keeps that part, and lets it fall when it opens',()=>{
 const sim=opened();sim.play();const at=sim.hold({kind:'loc',id,index:28}),p=at.point??at
 sim.drag([p[0]-15,p[1]-10,p[2]+5]);for(let k=0;k<30;k++)sim.integrate()
 const {part,arcMm}=sim.cutLoc({id,arcMm:90}),own=sim.loose[0];assert.equal(sim.grip.id,part)
 let pull=0;for(let k=0;k<270;k++){sim.integrate();if(k>=90)pull+=sim.readings.handN/180}
 const {m}=weigh(sim.solver.byId.get(part));assert.equal(sim.readings.loc,part);assert.deepEqual(sim.readings.free,{loc:id,tied:[]});assert.equal(sim.readings.pullN,0);assert.ok(abs(pull/(m*9810)-1)<.05,`${pull} N in the hand, ${m*9810} N of hair`)
 const held=own.line[sim.grip.index];assert.ok(hypot(...held.map((x,k)=>x-sim.grip.at[k]))<1.5,'it hangs in the hand')
 sim.letGo();let n=0;while(sim.loose.length&&n++<180)sim.integrate();assert.equal(sim.loose.length,0)
 assert.equal(body(sim).cut[1],arcMm)
})

test('a part that still falls is gone when time stops on still hair, and the page hears of it',()=>{
 const sim=opened();let told=0;sim.onStrands=()=>told++;sim.cutLoc({id,arcMm:90});for(let k=0;k<9;k++)sim.integrate()
 assert.equal(sim.loose.length,1);const before=told,{strands}=sim.revision;sim.pause()
 assert.equal(sim.loose.length,0);assert.equal(told,before+1);assert.equal(sim.revision.strands,strands+1)
})

test('the faces of a cut that touch each other do not count as locs that press on each other',()=>{
 const sim=opened(),deep=()=>clearance(sim.allBodies).overlap,before=deep();sim.play();sim.integrate();sim.sever({id,arcMm:106,part:id+'#1'})
 assert.equal(sim.loose.length,1);assert.ok(deep()<before+.01,`${before} -> ${deep()} mm`)
})

test('a part that is tied to another loc hangs from it, and falls when the ties are as soft as those of the older engine',()=>{
 for(const [stiff,stays] of [[.05,true],[1e-7,false]]){
 const own=engine.links,sim=opened()
 // The ties lie where two locs of some years have them, but on locs of the first day.
 engine.links=([a,b])=>Array.from({length:min(a.line.length,b.line.length)-6},(_,k)=>{const i=k+5,s=.37*i%1,u=.61*i%1,at=(h,i,s)=>h.rest[i-1].map((x,c)=>x+s*(h.rest[i][c]-x)),p=at(a,i,s),q=at(b,i,u);return {a:0,i,s,b:1,j:i,u,stiff,ref:p.map((x,c)=>x-q[c])}})
 try{
  sim.play();sim.integrate();const ties=sim.solver.ties.length,{part}=sim.cutLoc({id,arcMm:70})
  assert.equal(sim.solver.ties.length,ties,'every tie holds on to one of both parts')
  const rod=sim.solver.byId.get(part),held=()=>sim.solver.ties.filter(({A})=>A===rod),start=weigh(rod).at
  assert.ok(held().length>10&&held().every(({i,B})=>i>=1&&i<=rod.n&&B.id==='R01.06'))
  for(let k=0;k<(stays?450:120);k++)sim.integrate()
  assert.equal(sim.solver.mended,0)
  if(!stays){assert.equal(sim.loose.length,0,'it falls');continue}
  assert.deepEqual(sim.solver.holders(part,.0005),['R01.06']);assert.deepEqual(sim.solver.holders(part,1),[])
  assert.equal(sim.loose.length,1,'it does not fall');const end=weigh(rod),way=hypot(...end.at.map((x,c)=>x-start[c]));assert.ok(way<25,`its middle has moved by ${way} mm`)
  // At rest the ties carry its weight.
  let lift=0;for(const {A,i,s,B,j,u,stiff,ref} of held())lift-=stiff*(A.x[3*i-1]+s*(A.x[3*i+2]-A.x[3*i-1])-B.x[3*j-1]-u*(B.x[3*j+2]-B.x[3*j-1])-ref[2])
  assert.ok(abs(lift/(end.m*9810)-1)<.1,`the ties carry ${lift} N of ${end.m*9810} N`)
 }finally{engine.links=own}
 }
})

test('undo, redo, a file from the middle of it and a recording give the same, number for number',async()=>{
 const sim=opened(),start=all(sim);sim.cutLoc({id,arcMm:106});rest(sim);const end=plain(body(sim).line)
 sim.undo();assert.deepEqual(all(sim).slice(0,4),start.slice(0,4));sim.redo();assert.deepEqual(plain(body(sim).line),end);assert.equal(sim.cuts.length,1)
 const one=opened();one.play();for(let k=0;k<3;k++)one.integrate()
 const at=one.hold({kind:'loc',id,index:28}),p=at.point??at;one.drag([p[0]-15,p[1]-10,p[2]+5]);for(let k=0;k<20;k++)one.integrate()
 const {part}=one.cutLoc({id,arcMm:90});for(let k=0;k<15;k++)one.integrate()
 one.cutLoc({id:part,arcMm:150});for(let k=0;k<15;k++)one.integrate()
 one.letGo();one.cutLoc({id,arcMm:60});for(let k=0;k<5;k++)one.integrate()
 assert.deepEqual(one.loose.map(h=>[h.id,...h.cut.map(Math.round)]),[[id+'#1',90,150],[id+'#2',150,177],[id+'#3',60,90]])
 const file=plain(one.snapshot(view)),other=new Simulation(engine,'pair');other.open();other.restore(file);other.play();assert.deepEqual(said(other),[])
 for(let k=0;k<25;k++){one.integrate();other.integrate()}
 assert.deepEqual(all(other),all(one))
 const film=plain(one.motionRecord()),{ticks,...off}=await replay(film);assert.deepEqual(off,same);assert.ok(ticks>50)
})

test('a place too near to the skin or to an end is refused with a sentence, and changes nothing',()=>{
 const sim=opened(),before=all(sim)
 for(const arcMm of [3,15,sim.find(id).L-.2]){assert.equal(sim.cutLoc({id,arcMm}),null);assert.match(said(sim)[0],/^A whole loc can be cut from 2\d to 176 mm from the skin/)}
 assert.equal(sim.cutLoc({id:'L09.99',arcMm:50}),null);assert.throws(()=>sim.cutLoc({id,arcMm:NaN}))
 assert.deepEqual(all(sim),before);assert.ok(!sim.playing&&!sim.canUndo)
 const hard=new Simulation(engine,'pair',{scalp:false});hard.open();assert.equal(hard.cutLoc({id,arcMm:60}),null);assert.match(said(hard)[0],/hard head/)
})

test('a cut loc grows on at its root, and is whole again only on another head',()=>{
 const sim=opened(),off=sim.find(id).L-106;sim.cutLoc({id,arcMm:106});rest(sim)
 const mm=sim.cuts[0].fromTipMm;assert.ok(abs(mm-off)<=.5&&Number.isInteger(Math.round(mm*1e6)/1e6))
 for(const day of [30,365,0]){sim.set('ageDays',day);assert.ok(abs(body(sim).cut[1]-(sim.find(id).L-mm))<1e-9);assert.ok(far(body(sim).line,body(sim).rest)<1e-9)}
 sim.set('gravity',4);assert.equal(body(sim).cut[1],sim.find(id).L-mm);sim.undo()
 const other=sim.neighbours().find(x=>(x.id??x)!=='R01.06');sim.showPair([id,other.id??other]);assert.equal(body(sim).cut[1],sim.find(id).L-mm)
 sim.releasePulls();assert.equal(sim.cuts.length,1);sim.set('seed',sim.settings.seed+1);assert.equal(sim.cuts.length,0);assert.equal(body(sim),sim.find(id));sim.undo();assert.equal(sim.cuts.length,1)
})

test('a cut of a loc of real hairs becomes an entry of the list of care, so that the hairs grow on from there',async()=>{
 await insideAll();const sim=new Simulation(engine,'pair');sim.open({...hairBase,'hair.on':true,ageDays:300});const h=sim.find(id),{L}=h
 const {arcMm}=sim.cutLoc({id,arcMm:L-12});rest(sim);assert.equal(sim.events.length,0);assert.equal(sim.care.length,1)
 const {kind,where,fromTipMm,day}=sim.care[0];assert.deepEqual({kind,where,fromTipMm,day},{kind:'cut',where:{locs:[id]},fromTipMm:12,day:300});assert.ok(abs(L-12-arcMm)<1e-6)
 sim.set('ageDays',301);assert.equal(sim.events.length,1);assert.equal(sim.cuts.length,0);assert.ok(abs(sim.find(id).L-(L-12))<1.5,`${sim.find(id).L} of ${L} mm`)
 sim.undo();assert.equal(sim.cuts.length,1);assert.equal(sim.events.length,0)
})

test('a case of real hairs that another version has grown stays cut, and what was falling is gone',async()=>{
 await insideAll();const sim=opened('pair',{...hairBase,'hair.on':true,ageDays:300});sim.play();assert.ok(sim.cutLoc({id,arcMm:sim.find(id).L-12}));for(let k=0;k<20;k++)sim.integrate()
 const file=plain(sim.snapshot(view)),left=body(sim).L;assert.ok(file.cuts.length===1&&file.loose.length===1)
 const other=opened();other.restore({...plain(file),grownBy:file.grownBy-1});assert.match(said(other).join(' '),/older version.*grown anew/)
 assert.deepEqual(other.cuts,file.cuts);assert.ok(abs(body(other).L-left)<1e-9&&!other.loose.length,`${body(other).L} mm left of it, as before: ${left}`)
 assert.deepEqual(other.care,sim.care,'the day after knows the cut')
})

test('single hairs end at the cut of their loc, and none is found beyond it',()=>{
 const sim=opened('pair',{ageDays:240});sim.choose(id);const h=sim.find(id),shape=sim.shapeOf(sim.drawnFrom.find(b=>b.id===id)),{lengths,hairs}=shape.userData,arcMm=40
 sim.cutLoc({id,arcMm});rest(sim);const end=endOf(body(sim)),through=[],below=[]
 for(let k=0;k<hairs;k++)if(lengths[k])(hairBelow(shape,k,end).mm<Infinity?through:below).push(k)
 assert.ok(through.length>20&&below.length>20,`${through.length} hairs go through the cut, ${below.length} end below it`)
 const long=through.reduce((a,b)=>lengths[a]>lengths[b]?a:b),{mm}=hairBelow(shape,long,end);assert.ok(mm>arcMm*.9&&mm<lengths[long])
 assert.throws(()=>sim.cutHair({serial:long,arcMm:mm+1}),/mm long/);assert.equal(sim.released.length,0)
 const {line}=sim.takeHair(long),size=line.slice(1).reduce((sum,p,i)=>sum+hypot(...p.map((x,k)=>x-line[i][k])),0);assert.ok(abs(size-mm)<.05,`${size} of ${mm} mm`)
 // A pointer that looks at the empty place where the loc was finds nothing of it.
 const at=h.line.at(-1),origin=[at[0],at[1]-200,at[2]],found=sim.hairAt({origin,direction:[0,1,0]},2,.1);assert.ok(!found||found.owner!==id)
})

test('on a whole head the part falls over the locs below it and over the head, and goes into neither',()=>{
 const sim=opened('head'),name='L02.01';sim.play();const {part}=sim.cutLoc({id:name,arcMm:60});let deep=0,most=0
 // In the first step the two faces of the cut still lie against each other.
 for(let k=0;k<120&&sim.loose.length;k++){sim.integrate();if(k)most=max(most,sim.solver.overlap)
  const own=sim.loose.find(h=>h.id===part);if(own)for(let j=1;j<own.line.length-1;j++)deep=max(deep,own.radii[j]-sim.solver.ground.gap(own.line[j]))}
 assert.ok(deep<.6&&most<.6,`${deep} mm in the head, ${most} mm in another loc`);assert.equal(sim.solver.mended,0)
})

test('on a whole head a shorter loc finds its rest on the skin and on the other locs, goes into none of them, and lies still there',()=>{
 const sim=opened('head'),near=[0,0,0,0,0,0,0],depth=(...pair)=>{const far=surfaces(...pair,near);return near[5]+near[6]-far},cuts=[['L02.06',.75,20],['L03.05',.5,5],['R01.05',.3,.5]]
 // The cuts as a file knows them: nothing falls, and every loc lies where its search has put it.
 for(const [name,part] of cuts)sim.cuts.push({id:name,day:0,fromTipMm:(1-part)*sim.find(name).L})
 sim.plant();sim.play()
 const {rods}=sim.solver,poses=new Map(cuts.map(([name])=>[name,sim.solver.byId.get(name).x.slice()])),off=(x,y)=>{let most=0;for(let i=0;i<x.length;i+=3)most=max(most,hypot(x[i]-y[i],x[i+1]-y[i+1],x[i+2]-y[i+2]));return most}
 for(const [name,,least] of cuts){
  const rod=sim.solver.byId.get(name),moved=off(rod.x,sim.find(name).rest.flat());let deep=0
  for(const other of rods)if(other!==rod&&!poses.has(other.id))for(let i=1;i<=rod.n;i++)for(let j=i<=rod.solid?other.solid+1:1;j<=other.n;j++)deep=max(deep,depth(rod,i,other,j))
  // L02.06 falls off the loc that carried it, the others stay on theirs.
  assert.ok(rod.cut&&moved>least&&deep<.2,`${name}: ${moved} mm from where the whole loc lay, ${deep} mm deep in another loc`)
  sim.solver.wake(rod)
 }
 for(let k=0;k<60;k++)sim.integrate()
 // The search takes the other locs as they lay. Here they give way under the weight that is new to them.
 for(const [name,x] of poses){const way=off(sim.solver.byId.get(name).x,x);assert.ok(way<2,`${name} moves by ${way} mm from its rest`)}
})
