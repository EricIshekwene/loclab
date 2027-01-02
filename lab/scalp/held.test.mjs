// A hand holds a loc and pulls hard. Is that moment kept in a file, in the undo list and in a recording, number for number?
// And does everything come to rest when the physics are switched off?
//
//   node --test lab/scalp/held.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {replay} from '../replay.mjs'
import {insideAll} from '../hair/inside.js'
import {hairBase} from '../hair/settings.js'
import {Simulation} from '../simulation.js'

const engine=globalThis.LabEngine,{hypot,max,min}=Math,plain=x=>JSON.parse(JSON.stringify(x))
const view={camera:{center:[0,0,0],height:90,yaw:.3,pitch:.2}},same={guidesMm:0,speedMmS:0,hairsMm:0,surfaceMm:0,probesMm:0,scalp:true}
const far=(a,b)=>max(...a.map((p,i)=>hypot(...p.map((v,k)=>v-b[i][k])))),lines=sim=>plain(sim.strands.map(h=>h.line)),off=(a,b)=>max(...a.map((line,i)=>far(line,b[i])))
/** Everything that decides how a case goes on: places and speeds of the locs, skin and roots, hairs that came out. */
const all=sim=>plain([sim.strands.map(h=>[h.line,h.velocity&&[...h.velocity],h.roll&&[...h.roll]]),sim.living.toJSON(),sim.released,sim.pulled.records])
/** Takes a loc and jerks it aside within a tenth of a second. Returns the place where it was taken [mm]. */
const jerk=(sim,id,index,mm,steps)=>{const at=sim.hold({kind:'loc',id,index}).slice();for(let i=1;i<=steps;i++){sim.drag(at.map((v,c)=>v+mm[c]*min(1,i/9)));sim.integrate()}return at}
/** Lets time run until the clock stops by itself. Returns the steps. */
const rest=sim=>{let n=0;while(sim.playing&&n<3700){sim.integrate();n++}assert.ok(!sim.playing,'the clock stops');return n}

test('a moment in which a hand pulls a loc hard is saved, and the opened case goes on number for number',()=>{
 // Before, the two parted in the last digits after six steps: the hairs that had come out were taken off a sum one by one, in the file in another order than in the hand.
 const id='R01.06',sim=new Simulation(engine,'pair').open();sim.play()
 jerk(sim,id,3,[28,8,15],16)
 const pull=sim.living.scalp.readings.handN,lost=sim.living.lost().length,file=plain(sim.snapshot(view));assert.ok(pull>10&&lost>5,`${pull} N, ${lost} hairs lost`)
 // A file knows no hand. So the hand opens here at the same moment.
 sim.letGo()
 const other=new Simulation(engine,'pair').open();other.restore(file);other.play()
 for(let i=0;i<90;i++){sim.integrate();other.integrate()}
 assert.deepEqual(all(other),all(sim));assert.ok(sim.playing&&other.playing)
})

test('a file opens in another browser too, which rounds the last digits differently',()=>{
 // Two browsers work out a sine or a power with another last digit. Once the growth of every loc had to be the same to the last one, and such a file was refused. What somebody typed in is the same everywhere.
 const typed=['settings','formedWith','generatedAt','camera'];let turn=0
 const elsewhere=(x,by)=>typeof x==='number'?Number.isInteger(x)?x:x*(1+((turn=(turn*5+3)%16)-7.5)*by):Array.isArray(x)?x.map(v=>elsewhere(v,by)):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,typed.includes(k)?v:elsewhere(v,by)])):x
 const id='R01.06',sim=new Simulation(engine,'pair').open({ageDays:30});sim.play();jerk(sim,id,18,[12,4,15],12)
 const file=plain(sim.snapshot(view)),other=new Simulation(engine,'pair').open();assert.ok(file.strands.every(h=>h.history),'every loc says how it grew')
 other.restore(elsewhere(file,3e-16));assert.ok(off(lines(other),lines(sim))<1e-9);other.play();for(let i=0;i<5;i++)other.integrate()
 // A case that was changed by hand is still refused.
 const changed=plain(file);for(const [key,value] of Object.entries(changed.strands[0].history))if(typeof value==='number'){changed.strands[0].history[key]=value+.001;break}
 assert.throws(()=>other.restore(changed),/doesn’t fit a case/)
})

test('a loc that is pulled again in a case opened anew goes the same way, number for number',()=>{
 // The scalp keeps the roots of a pulled loc ready. Once they still knew where the last hand was, and the loc jumped there first, by up to 50 mm.
 const sim=new Simulation(engine,'pair'),id='R01.06',pull=()=>{const ways=[];sim.open();sim.putAllBack();sim.play();const at=sim.hold({kind:'loc',id,index:18}).slice();for(let i=1;i<=14;i++){sim.drag(at.map((v,c)=>v+[40,10,30][c]*min(1,i/12)));sim.integrate();ways.push(lines(sim))}sim.letGo();return ways}
 const first=pull();assert.deepEqual(pull(),first)
})

test('a hard pull is undone and done again, and its recording ends the same when it is played again',()=>{
 const id='R01.06',sim=new Simulation(engine,'pair').open(),places=()=>all(sim)[0],before=places()
 const pull=()=>{const at=jerk(sim,id,3,[28,8,15],20);for(let i=19;i>=0;i--){sim.drag(at.map((v,c)=>v+[28,8,15][c]*i/20));sim.integrate()}}
 pull()
 // While the hand still holds the loc: a recording that ends here.
 const held=plain(sim.motionRecord());assert.ok(held.frames.length===40&&held.frames.at(-1)[2],'the hand still holds the loc at the end')
 assert.deepEqual({...replay(held),ticks:0},{ticks:0,...same})
 const after=all(sim),lost=sim.living.lost();assert.ok(lost.length>5,lost.length+' hairs lost')
 sim.undo();assert.deepEqual(places(),before);assert.equal(sim.living.lost().length,0);assert.equal(sim.living.scalp.moved,false)
 sim.redo();assert.deepEqual(all(sim),after);assert.deepEqual(sim.living.lost(),lost)
 // Undone for good: the same pull again takes out the same hairs and ends in the same place.
 sim.undo();pull();sim.pause();assert.deepEqual(places(),after[0]);assert.deepEqual(sim.living.lost(),lost)
})

test('"Undo all pulls" gives back what pulls took out, and a hair that was cut stays cut',async()=>{
 const id='R01.06',sim=new Simulation(engine,'pair').open(),before=all(sim)[0],lost=()=>sim.living.lost().map(({owner,serial,state})=>`${owner} ${serial} ${state}`)
 sim.selected=id;sim.cutHair({serial:50,arcMm:12});while(sim.playing)sim.integrate()
 const cut=lost();assert.deepEqual(cut,[`${id} 50 cut`])
 jerk(sim,id,3,[28,8,15],20);const out=lost();assert.ok(out.length>6,`${out.length} hairs lost`)
 sim.releasePulls();assert.deepEqual(lost(),cut);assert.deepEqual(all(sim)[0],before);assert.equal(sim.living.pieces.length,0)
 sim.undo();assert.deepEqual(lost(),out);sim.redo();assert.deepEqual(lost(),cut)
 // The same with real hairs: what came out today is no entry in the list of care any more.
 await insideAll()
 const grown=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:100});grown.play();jerk(grown,id,4,[40,8,15],20);grown.letGo()
 assert.ok(grown.care.length>0,'the list of care knows the lost hairs');grown.releasePulls();assert.equal(grown.care.length,0);assert.equal(grown.living.lost().length,0)
})

// Where the locs hang, this way is as far as the loc reaches: the hand pulls with 4.7 N, where they were only drawn with 0.9 N. Then the skin takes longer to creep back.
for(const [name,change,most,aside] of [['lie on the head',{},2250,8],['are only drawn',{hangs:false},1500,.3]])test(`when the physics are switched off, locs that ${name} swing back and the clock stops by itself`,()=>{
 const sim=new Simulation(engine,'pair').open(change),first=lines(sim);
 // A case that stands still stays as it is.
 sim.comeToRest();assert.ok(!sim.playing);assert.equal(off(lines(sim),first),0)
 sim.play();jerk(sim,'R01.06',14,[40,0,12],30);assert.ok(sim.playing&&!sim.resting&&off(lines(sim),first)>30)
 sim.comeToRest();assert.ok(sim.playing&&sim.resting&&!sim.grip,'the hand opens and time runs on for what it moved')
 const steps=rest(sim),left=off(lines(sim),first);assert.ok(steps<most&&left<aside,`${(steps/90).toFixed(1)} s, ${left} mm from home`);assert.equal(sim.resting,false)
 const film=plain(sim.motionRecord());assert.ok(film.frames[0][12]!==true&&film.frames.at(-1)[12]===true,'the recording knows when the physics were switched off')
 assert.deepEqual({...replay(film),ticks:0},{ticks:0,...same})
 console.log(`comes to rest after ${(steps/90).toFixed(1)} s, ${left.toFixed(3)} mm from home`)
})
