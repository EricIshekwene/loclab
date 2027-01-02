// A hand pulls hairs out of the surface of a loc that stands still.
// Run: node lab/scalp/surface-pull.test.mjs
import assert from 'node:assert/strict'
import '../../sim-engine.js'
import {filamentFlexure,makeFilament,validateFilament} from '../filament.js'
import {Simulation} from '../simulation.js'
import {along} from './drawn.js'
import {scalpOf} from './settings.js'
import {PulledHairs,choices,cutOff,lengthen,limits,readPulled} from './surface-pull.js'
import {surfaceOf} from './surface.js'
const {abs,hypot,max,min}=Math,began=performance.now(),notes=[],sum=list=>list.reduce((a,b)=>a+b,0)
const near=(a,b,eps,what)=>assert.ok(abs(a-b)<=eps,`${what}: ${a} is not within ${eps} of ${b}`)
const apart=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),unit=a=>{const size=hypot(...a);return a.map(x=>x/size)}
const coil=n=>Array.from({length:n},(_,i)=>[1.8*Math.sin(i/4),1.8-1.8*Math.cos(i/4),i*.05]),make=line=>makeFilament(line,[0,0,1],0,filamentFlexure.illustrative,.07,false)

// 1. A hair that slides out gets longer by just that much, in short pieces, and its other end keeps its shape.
{
 const state=make(coil(12)),long=sum(state.lengths),tail=state.line.slice(3).map((p,i,all)=>i?apart(p,all[i-1]):0)
 for(const more of [.05,.4,1.7,6]){const before=sum(state.lengths);lengthen(state,more,1.86);near(sum(state.lengths),before+more,1e-9,'new length')}
 assert.ok(state.lengths.every(x=>x<=choices.step+1e-9));assert.ok(validateFilament(state));near(sum(state.lengths),long+8.15,1e-9,'length')
 state.line.slice(-9).forEach((p,i,all)=>{if(i)near(apart(p,all[i-1]),tail[i],1e-9,'piece '+i+' of the old end')})
}
// 2. A cut makes two pieces that meet there, and none of the hair is lost, wherever it is made.
for(const arc of [-1,0,.2,1.234,3,1e3]){
 const state=make(coil(12)),long=sum(state.lengths),end=state.line.at(-1).slice(),far=cutOff(state,arc)
 near(sum(state.lengths)+sum(far.lengths),long,1e-9,'length at '+arc);near(apart(state.line.at(-1),far.line[0]),0,1e-12,'the pieces do not meet');assert.deepEqual(far.line.at(-1),end)
 if(arc>.02&&arc<3)near(sum(state.lengths),arc,1e-9,'place of the cut')
 assert.ok(validateFilament(state)&&state.lengths.every(x=>x>=.004)&&far.lengths.every(x=>x>=.004))
}

const sim=new Simulation(globalThis.LabEngine,'pair').open(),h=sim.find('L01.06'),guide=sim.drawnFrom.find(b=>b.id===h.id),surface=surfaceOf(guide,sim.settings),settings=scalpOf(sim.settings),{records}=sim.living.scalp.learn(h.id)
const world={guide,grown:{rate:sim.settings.rate,share:sim.settings.projection},records,settings},head=sim.head(),still={kind:'',loc:'',handN:0,pullN:0}
const free=r=>sum(r.parts.map(p=>sum(p.state.lengths))),hidden=r=>sum(r.parts.map(p=>p.end.buriedMm+(p.other?.buriedMm??0)))
/** Takes a hair out of the drawing and closes the hand on its middle.
 * @param {number} k - number of the stretch [none]
 * @returns {object} {pulled, record, at, way}: all pulled hairs, this one, the hand [mm] and the direction out of the loc [none] */
function take(k){
 const pulled=new PulledHairs(),record=pulled.loosen(surface,k,world);pulled.put(record.id,record)
 const {line}=record.parts[0].state,middle=line.length>>1,at=line[middle].slice(),axis=along(h.line,record.from),out=at.map((x,a)=>x-axis[a]),size=hypot(...out)
 return {pulled,record,at,middle,way:out.map(x=>x/size)}
}

// 3. Taking hold and letting go changes nothing: one loop becomes two sides that meet in the hand, and one loop again.
for(let n=0;n<8;n++){
 const k=Math.floor((n+.5)/8*surface.from.length),{pulled,record,at,middle}=take(k),before=structuredClone(record)
 const {arcMm,place}=pulled.grab(record,0,middle,h.line),loop=!!before.parts[0].other
 near(apart(place,at),0,1e-9,'the hand jumps');near(arcMm,sum(before.parts[0].state.lengths.slice(0,middle)),1e-9,'length to the hand')
 assert.equal(record.held.length,loop?2:1);assert.equal(record.parts.length,loop?2:1);near(free(record),free(before),1e-9,'length in the hand');assert.ok(record.parts.every(p=>validateFilament(p.state)))
 const drawn=pulled.lines([h],{id:record.id,target:place});assert.equal(drawn.length,1);assert.ok(drawn[0].held);drawn[0].line.forEach((p,i)=>near(apart(p,before.parts[0].state.line[i]),0,1e-6,'point '+i+' of the hair in the hand'))
 assert.ok(pulled.open(()=>h.line));assert.equal(record.held,null);assert.equal(record.parts.length,1);assert.equal(!!record.parts[0].other,loop)
 record.parts[0].state.line.forEach((p,i)=>near(apart(p,before.parts[0].state.line[i]),0,1e-6,'point '+i+' after the hand has opened'))
 // Nothing has changed, so after a second the hair lies exactly where it was drawn. It waits there until a hand takes another one, then it goes back into the drawing.
 assert.ok(pulled.busy);for(let s=0;s<choices.settle*90+2;s++)pulled.step({strands:[h],head,gravity:9.81,dt:1/90})
 assert.ok(!pulled.busy&&!pulled.altered);assert.equal(pulled.bare.length,1);record.parts[0].state.line.forEach((p,i)=>near(apart(p,before.parts[0].state.line[i]),0,1e-6,'point '+i+' after a second'))
 const next=pulled.loosen(surface,k+1,world);pulled.put(next.id,next);assert.ok(next.last&&!record.last);pulled.step({strands:[h],head,gravity:9.81,dt:1/90});assert.deepEqual(pulled.records.map(r=>r.id),[next.id])
}

// 3a. A hand that is quicker than a step of the simulation: it takes the next hair, or the same one again, before a step has passed in which it was open.
for(let n=0;n<4;n++){
 const k=Math.floor((n+.5)/4*surface.from.length),{pulled,record:first,middle}=take(k),whole=free(first),step=snag=>pulled.step({strands:[h],head,gravity:9.81,dt:1/90},snag)
 const one=pulled.grab(first,0,middle,h.line),parts=first.parts.length,hands=first.held.length;step({id:first.id,target:one.place})
 const again=pulled.grab(first,parts-1,1,h.line)
 assert.equal(first.parts.length,parts,'a loop stays one loop, also when it is taken twice');assert.equal(first.held.length,hands);near(free(first),whole,1e-6,'length of the hair after the second grip')
 step({id:first.id,target:again.place});assert.equal(first.held.length,hands)
 const next=pulled.loosen(surface,k+1,world);pulled.put(next.id,next)
 const two=pulled.grab(next,0,next.parts[0].state.line.length>>1,h.line),held=next.held.length;assert.ok(first.held,'no step has passed yet')
 step({id:next.id,target:two.place})
 assert.equal(first.held,null,'the hand has left the first hair');assert.equal(first.parts.length,1);assert.equal(next.held?.length,held,'the hand keeps the hair that it took last')
 assert.ok(pulled.plan(next,two.place,{h,settings,lifts:()=>.01,readings:still}).snag)
}

// 3b. A hair that is pulled across its loc, or right round it, lies on the loc. No point of it gets inside, and the hand has it all the time.
{
 let most=0,turned=0
 for(let n=0;n<12;n++){
  const {pulled,record,at,middle,way}=take(Math.floor((n+.5)/12*surface.from.length)),{girth}=record,j=record.from,axis=unit(along(h.line,j+.5).map((x,a)=>x-along(h.line,j-.5)[a])),side=[way[1]*axis[2]-way[2]*axis[1],way[2]*axis[0]-way[0]*axis[2],way[0]*axis[1]-way[1]*axis[0]],turnsBack=n%3===2
  pulled.grab(record,0,middle,h.line);assert.ok(girth>0&&girth<=choices.outside,'girth '+girth)
  for(let s=1;s<=60;s++){
   const hand=at.map((x,a)=>x+side[a]*.12*s-(turnsBack?way[a]*.12*s:0)),line=pulled.step({strands:[h],head,gravity:9.81,dt:1/90},{id:record.id,target:hand})&&pulled.lines([h],{id:record.id,target:hand}).find(l=>l.held).line
   turned=max(turned,...pulled.arms(record,h,hand).map(a=>a.turn));near(min(...line.map(p=>apart(p,hand))),0,1e-6,'the hand has lost the hair')
   if(s%10===0)for(const p of line){let deep=-Infinity;for(let i=1;i<h.line.length;i++){const a=h.line[i-1],w=h.line[i].map((x,k)=>x-a[k]),o=p.map((x,k)=>x-a[k]),t=max(0,min(1,(o[0]*w[0]+o[1]*w[1]+o[2]*w[2])/(w[0]**2+w[1]**2+w[2]**2)));deep=max(deep,girth*(h.radii[i-1]+t*(h.radii[i]-h.radii[i-1]))-hypot(...o.map((x,k)=>x-t*w[k])))}if(apart(p,hand)>1e-6)most=max(most,deep)}
  }
 }
 assert.ok(most<.08,'a hair runs '+most.toFixed(3)+' mm inside its loc');assert.ok(turned>.8,'no hair went round its loc: '+turned)
 notes.push(`round the loc by up to ${(turned*57.3).toFixed(0)} deg, at most ${most.toFixed(3)} mm in it`)
}

// 4. The hand asks nothing of the loc while the hair is slack, and pulls it along when the hair is tight, never harder than the hair allows.
{
 const {pulled,record,at,middle,way}=take(Math.floor(.31*surface.from.length)),{place}=pulled.grab(record,0,middle,h.line)
 const plan=mm=>pulled.plan(record,place.map((x,a)=>x+mm*way[a]),{h,settings,lifts:()=>.008,readings:still})
 const slack=plan(0);assert.equal(slack.snag.id,record.id);assert.equal(slack.hand,null,'a slack hair does not ask for the neck of its loc');assert.ok(!slack.loc||slack.loc.rope.length>=hypot(...slack.loc.target.map((x,a)=>x-h.line[slack.loc.index][a]))-.5,'a slack hair pulls at its loc')
 const tight=plan(40);assert.equal(tight.loc.id,h.id);assert.ok(tight.hand&&tight.hand.kind==='loc'&&tight.hand.rope.limitN>0&&tight.hand.rope.limitN<2*record.hair.soundN,'rope of '+tight.hand?.rope.limitN)
 assert.ok(tight.hand.rope.length<hypot(...tight.hand.target.map((x,a)=>x-h.line[tight.hand.index][a])),'the loc does not have to come along')
 const weak=pulled.plan({...record,hair:{...record.hair,breakN:.004,soundN:.004}},place.map((x,a)=>x+40*way[a]),{h,settings,lifts:()=>.008,readings:still});assert.equal(weak.hand,null);assert.equal(weak.loc,null);assert.ok(weak.snag.slide[1]>0,'a hair that cannot carry the loc must give')
}

// 5. Away from a loc that cannot follow, every hair gives in the end: it slides out or snaps, at the force that its hold and its strength say, and no hair gets lost.
{
 const host={pieces:[],count:0},many=14,kinds={snap:0,slide:0},forces=[]
 let worst=0
 for(let n=0;n<many;n++){
  const {pulled,record,at,middle,way}=take(Math.floor((n+.5)/many*surface.from.length)),before=free(record)+hidden(record),events=[]
  pulled.grab(record,0,middle,h.line)
  let low=Infinity
  for(let s=1;s<=240&&record.held;s++){
   const hand=at.map((x,a)=>x+way[a]*.25*s),snag={id:record.id,target:hand},arms=pulled.arms(record,h,hand),{limitN,most,first,snaps}=pulled.share(record,arms,settings,Infinity)
   if(most>0){
    const got=pulled.give({...snag,slide:[first,most*arms[first].along]},{h,settings,readings:still,slipMm:0,host})
    near(pulled.pullN,limitN,1e-12,'pull at which it gives')
    for(const e of got){assert.equal(e.type,snaps?'snap':'slide');assert.equal(e.forceN,limitN);assert.equal(e.hair,record.id);assert.ok(e.stubMm>=0&&(e.type==='snap')===(e.stubMm>0));kinds[e.type]++;forces.push(e.forceN)}
    events.push(...got);low=min(low,limitN)
   }
   pulled.step({strands:[h],head,gravity:9.81,dt:1/90},record.held?snag:null)
   assert.ok(record.parts.every(p=>validateFilament(p.state)),record.id+' is damaged at step '+s)
   if(s%20===0||got(events))readPulled(JSON.parse(JSON.stringify(pulled.records)),[h])
  }
  assert.ok(events.length&&!record.held&&events.at(-1).piece,record.id+' never gave')
  const off=abs(before-free(record)-hidden(record)-events.at(-1).longMm);worst=max(worst,off);assert.ok(off<1e-6,`${record.id}: ${off} mm of hair lost or invented`)
  assert.equal(events.at(-1).piece.serial,null);near(events.at(-1).piece.radius,record.diameterMm/2,1e-12,'width of the piece')
 }
 /** Has something given in this pull?
  * @param {object[]} list - events [none]
  * @returns {boolean} true when it has [none] */
 function got(list){return list.length>0}
 forces.sort((a,b)=>a-b)
 assert.ok(kinds.snap>kinds.slide&&kinds.slide>0,JSON.stringify(kinds));assert.ok(forces.at(-1)<2.6)
 assert.equal(host.pieces.length,many)
 notes.push(`${many} hairs: ${kinds.snap} snaps, ${kinds.slide} ends slid out, at ${forces[0].toFixed(3)} to ${forces.at(-1).toFixed(2)} N, median ${forces[forces.length>>1].toFixed(2)} N, length off by at most ${worst.toExponential(0)} mm`)
}

// 6. What is left keeps moving with the loc, is told to the screen once, and survives saving.
{
 const {pulled,record,at,middle,way}=take(Math.floor(.5*surface.from.length)),host={pieces:[],count:0}
 pulled.grab(record,0,middle,h.line)
 for(let s=1;s<=400&&record.held&&!record.snaps;s++){const hand=at.map((x,a)=>x+way[a]*.25*s),arms=pulled.arms(record,h,hand),{most,first}=pulled.share(record,arms,settings,Infinity);if(most>0)pulled.give({id:record.id,target:hand,slide:[first,most*arms[first].along]},{h,settings,readings:still,slipMm:0,host})}
 pulled.rest(()=>h.line,true);assert.equal(pulled.records.length,1);assert.ok(record.changed)
 const list=pulled.bare;assert.equal(list,pulled.bare,'a new list without a reason');assert.deepEqual(list,[{owner:h.id,kind:record.kind,number:record.number,from:record.from,to:record.to,whole:record.whole}])
 const copy=new PulledHairs();copy.restore(readPulled(JSON.parse(JSON.stringify(pulled.snapshot())),[h]));assert.deepEqual(copy.records,pulled.records);assert.deepEqual(copy.lines([h]),pulled.lines([h]))
 // The whole loc goes 5 mm to the side: the hair goes with it.
 const there={...h,line:h.line.map(([x,y,z])=>[x+5,y,z])},was=pulled.lines([h]),now=pulled.lines([there]);was.forEach((l,i)=>l.line.forEach((p,j)=>near(apart([p[0]+5,p[1],p[2]],now[i].line[j]),0,1e-6,'a hair stays behind its loc')))
 // Damaged files are refused.
 const good=()=>JSON.parse(JSON.stringify(pulled.records)),bad=[r=>{r.id='L01.06/S0000'},r=>{r.owner='X'},r=>{r.kind=0},r=>{r.serial=-1},r=>{r.hair.breakN=0},r=>{r.diameterMm=9},r=>{r.line.pop()},r=>{r.parts=[]},r=>{r.parts[0].end.buriedMm='1'},r=>{r.parts[0].state.line[1]=[0,0]},r=>{r.main=7},r=>{r.held=[{part:9,index:1}]},r=>{r.snaps=.5}]
 for(const change of bad){const list=good();change(list[0]);assert.throws(()=>readPulled(list,[h]),/damaged/,String(change))}
 assert.throws(()=>readPulled([...good(),...good()],[h]),/damaged/);assert.throws(()=>readPulled({},[h]),/damaged/)
}
for(const {id,where,what,why,effect,evidence} of limits)assert.ok(id.startsWith('pull-')&&where&&what&&why&&effect&&['measured','derived','assumption'].includes(evidence))
console.log('Pulled hairs of the surface: hold, slide, snap, loops, files passed.',notes.join('; '),((performance.now()-began)/1000).toFixed(1)+' s')
