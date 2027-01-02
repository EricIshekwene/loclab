// Hairs on the surface of a loc in the whole simulator: click, drag, let go, again, undo, save, replay.
// Run: node lab/scalp/surface-sim.test.mjs
import assert from 'node:assert/strict'
import '../../sim-engine.js'
import {replay} from '../replay.mjs'
import {Simulation} from '../simulation.js'
const {PI,abs,cos,hypot,max,sin}=Math,began=performance.now(),notes=[],view={camera:{center:[0,0,0],height:90,yaw:.3,pitch:.2}}
const sim=new Simulation(globalThis.LabEngine,'pair').open();while(sim.prepareNext());
const plain=x=>JSON.parse(JSON.stringify(x)),lines=(s=sim)=>s.strands.map(h=>h.line.map(p=>p.slice())),far=(a,b)=>max(...a.flatMap((l,i)=>l.map((p,j)=>hypot(...p.map((x,k)=>x-b[i][j][k])))))
/** A pointer at a place, seen from outside.
 * @param {number[]} to - the place [mm]
 * @param {number[]} back - way from there to the eye [mm]
 * @returns {object} {origin, direction} [mm, none] */
const ray=(to,back=[40,-260,60])=>{const size=hypot(...back);return {origin:to.map((x,a)=>x+back[a]),direction:back.map(x=>-x/size)}}
/** Drags the hand in half millimetres and lets time run, until a condition is met.
 * @param {number[]} from - where the hand starts [mm]
 * @param {number} mm - longest way [mm]
 * @param {Function} until - until(readings): true to stop [none]
 * @returns {number} way of the hand [mm] */
const drag=(from,mm,until=()=>false)=>{for(let s=1;s<=2*mm;s++){sim.drag(from.map((x,a)=>x+[-.3,-.3,.9][a]*s*.5));sim.integrate();if(!sim.grip||until(sim.readings))return s/2}return mm}
/** Lets time run until the case comes to rest. The clock stops at the latest 40 seconds after a hand has let go.
 * @returns {number} steps [none] */
const rest=()=>{let n=0;while(sim.playing&&n<3700){sim.integrate();n++}assert.ok(!sim.playing,'the case never comes to rest');return n}
/** A pointer that touches one hair and no other in front of it.
 * @param {string} id - name of the hair [none]
 * @returns {object} pointer, as `ray` */
const seek=id=>{for(const l of sim.hairLines().filter(l=>l.id.startsWith(id)))for(let i=l.line.length-2;i>0;i-=2)for(let k=0;k<24;k++){const a=k*PI/12,one=ray(l.line[i],[220*cos(a),220*sin(a),60*cos(5*a)]);if(sim.hairAt(one,.3,.05)?.id===id)return one}return assert.fail(id+' is nowhere to be seen')}
const all=(s=sim)=>plain([s.pulled.records,s.strands.map(h=>h.line),s.living.toJSON(),s.released,s.probes])
const start=lines(),h=sim.find('L01.06')

// 1. The hair that lights up is the hair that is taken. Nothing had to be chosen before.
const spot=ray(h.line[12]),seen=sim.hairAt(spot,.6,.05),got=sim.pullHair(spot,.6,.05)
assert.equal(seen.id,got.id);assert.match(got.id,/^L01\.06\/S\d{4,}$/);assert.ok(['wound','loose'].includes(got.kind)&&got.kind===seen.kind);assert.equal(seen.free,false)
assert.ok(hypot(...got.at.map((x,a)=>x-seen.line[seen.index][a]))<1,'the hand is not where the pointer is');assert.equal(sim.chosenHair,got.id);assert.equal(sim.readings.kind,'hair');assert.equal(sim.readings.hair,got.id)

// 2. A light pull takes the loc and its root along. The pull is what it lifts, a few hundredths of a newton, and nothing gives.
// The place in the hand goes 40 mm. The tip goes further, but not as far as that of a stiff stick that turns about the root.
// The skin between both locs gives way, so the root of the other one turns a little with it, by half a millimetre at its tip.
drag(got.at,40)
const light=sim.readings,went=far(start,lines()),stick=40*h.L/hypot(...h.line[12].map((x,k)=>x-h.line[0][k]))
assert.ok(went>20&&went<stick,`the loc went ${went} mm, a stick would go ${stick} mm`);assert.ok(light.pullN>.003&&light.pullN<.06,'pull '+light.pullN);assert.ok(light.liftMm>0&&light.liftMm<1);assert.equal(light.slipMm,0);assert.ok(far([start[1]],[lines()[1]])<1,'the other loc went along')
assert.equal(sim.hairLines().find(l=>l.id===got.id).held,true)
sim.letGo();const steps=rest()
// The loc lies down again. Friction on the head holds it a little beside its place.
const aside=far(start,lines());assert.ok(aside<2,'the loc did not come home: '+aside)
// The hair lies in the loc exactly where it was drawn, and it is still the chosen one.
assert.equal(sim.chosenHair,got.id);assert.equal(sim.pulled.records.length,1);assert.equal(sim.pulled.altered,false);{const now=sim.hairLines().find(l=>l.id===got.id).line,move=hypot(...now[0].map((x,k)=>x-seen.line[0][k]));assert.ok(move<aside+.15&&now.length===seen.line.length&&now.every((p,i)=>hypot(...p.map((x,k)=>x-seen.line[i][k]))<aside+.15),'the hair lies elsewhere: '+move)}
notes.push(`40 mm at ${light.pullN.toFixed(3)} N, home after ${(steps/90).toFixed(1)} s`)

// 3. A case whose hair went back can be saved and opened. A pull that is replayed ends the same.
{const other=new Simulation(globalThis.LabEngine,'pair').open();other.restore(plain(sim.snapshot(view)));assert.deepEqual(all(other),all())}
{const film=plain(sim.motionRecord()),end=replay(film);assert.deepEqual({...end,ticks:0},{ticks:0,guidesMm:0,speedMmS:0,hairsMm:0,surfaceMm:0,probesMm:0,scalp:true})}

// 4. A hard pull breaks one side at the strength of the hair. The other side still holds, and the hair hangs from there.
const lay=lines(),again=sim.pullHair(seek(got.id),.3,.05);assert.equal(again.id,got.id)
const way=drag(again.at,200,()=>sim.pulled.find(got.id)?.snaps>0||sim.pulled.find(got.id)?.parts.some(p=>p.end.slidMm>0))
assert.ok(way<200,'nothing gave');const told=sim.takeNotices().map(n=>n.text);assert.ok(told.length===0||told.some(t=>/on the surface of L01\.06 (snapped|slid out of the loc)/.test(t)),told.join())
const peak=sim.readings.peakN;assert.ok(peak>.05&&peak<1.5,'gave at '+peak)
sim.letGo();rest();assert.ok(far(start,lines())<4,'the loc did not come home: '+far(start,lines()))
const left=sim.pulled.find(got.id);assert.ok(left?.changed);assert.deepEqual(sim.freed.map(f=>[f.id,f.kind]),[[got.id,got.kind]]);assert.equal(sim.chosenHair,got.id);assert.equal(sim.pulled.bare.length,1)
notes.push(`gave at ${peak.toFixed(2)} N after ${way} mm`)

// 5. Saved, opened, undone and done again: number for number the same.
const now=all();{const other=new Simulation(globalThis.LabEngine,'pair').open();other.restore(plain(sim.snapshot(view)));assert.deepEqual(all(other),now);assert.equal(other.chosenHair,got.id);assert.deepEqual(plain(other.hairLines()),plain(sim.hairLines()))}
sim.undo();assert.equal(sim.pulled.altered,false);assert.equal(sim.chosenHair,got.id);assert.ok(far(lay,lines())<.2);sim.redo();assert.deepEqual(all(),now)

// 6. The same hair again, at its new place, until it is out. Then a replay of that.
const there=seek(got.id);assert.equal(sim.hairAt(there,.3,.05).free,true);const second=sim.pullHair(there,.3,.05);assert.equal(second.id,got.id)
drag(second.at,200,()=>sim.grip?.kind!=='hair');assert.equal(sim.grip?.kind,'piece','the hair is not in the hand');assert.equal(sim.living.pieces.length,1)
sim.letGo();rest();assert.equal(sim.living.pieces.length,0,'loose hair falls')
{const film=plain(sim.motionRecord()),end=replay(film);assert.deepEqual({...end,ticks:0},{ticks:0,guidesMm:0,speedMmS:0,hairsMm:0,surfaceMm:0,probesMm:0,scalp:true})}

// 7. The same in a case that runs: the loc hangs and swings, and time goes on after the hand has opened.
sim.play();for(let k=0;k<45;k++)sim.integrate()
const run=sim.pullHair(ray(sim.find('R01.06').line[20]),.8,.05);assert.ok(run&&run.owner==='R01.06')
drag(run.at,150,()=>sim.grip?.kind!=='hair');sim.letGo();for(let k=0;k<45;k++)sim.integrate();assert.ok(sim.playing,'a running case stops when the hand opens')
{const film=plain(sim.motionRecord()),end=replay(film);assert.deepEqual({...end,ticks:0},{ticks:0,guidesMm:0,speedMmS:0,hairsMm:0,surfaceMm:0,probesMm:0,scalp:true})}

// 8. Two hairs at once: one can be chosen, one put back, and what the hair is made of cannot be measured while one is out.
assert.equal(sim.pulled.records.length,run.id===got.id?1:2);sim.selectHair(got.id);assert.equal(sim.chosenHair,got.id)
assert.throws(()=>sim.contactSetup({amplitudeMm:.1,friction:.2,steps:4,compare:false}),/taken out back/)
sim.putHairBack(got.id);assert.equal(sim.pulled.find(got.id),null);sim.undo();assert.ok(sim.pulled.find(got.id))

// 8b. A click without a drag only takes the hair out to look at it. That stands in the way of nothing.
{const other=new Simulation(globalThis.LabEngine,'pair').open(),one=other.takeHair('R01.06/S0100');assert.equal(one.serial,99);assert.equal(other.chosenHair,'R01.06/S0100');assert.equal(other.selected,'R01.06');assert.equal(other.pulled.altered,false);assert.equal(other.pulled.bare.length,1);assert.deepEqual(plain(other.hairLines().find(l=>l.id===one.id).line),plain(one.line))
other.takeHair('L01.06/S0200');assert.equal(other.chosenHair,'L01.06/S0200');other.undo();assert.equal(other.chosenHair,'R01.06/S0100');other.undo();assert.equal(other.chosenHair,'');assert.equal(other.pulled.records.length,0)
for(const wrong of ['R01.06/S99999','L09.99/S0001','L01.06'])assert.throws(()=>other.takeHair(wrong),Error)}

// 9. The skin can get other numbers without that. A new day makes the loc anew, so the hairs go back, with a word about it.
sim.takeNotices();sim.set('scalp.locHold',40);assert.ok(sim.pulled.find(got.id))
sim.grow({ageDays:sim.settings.ageDays+1});assert.equal(sim.pulled.records.length,0);assert.ok(sim.takeNotices().some(n=>/went back into it/.test(n.text)))
sim.undo();assert.ok(sim.pulled.find(got.id));sim.putAllBack();assert.equal(sim.pulled.records.length,0);assert.equal(sim.freed.length,0)

// 10. The full head has no single hairs to pull, and a hard head has none at all.
assert.throws(()=>new Simulation(globalThis.LabEngine,'pair',{scalp:false}).open().pullHair(spot,.6,.05),/does not give way/)
console.log('Surface hairs in the simulator: click, drag, snap, undo, file, replay passed.',notes.join('; '),((performance.now()-began)/1000).toFixed(1)+' s')
