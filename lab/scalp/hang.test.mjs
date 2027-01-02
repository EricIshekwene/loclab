// Do the locs hang as springy, heavy locs hang, clear of each other and of the head, the same way every time,
// and do they come back to that shape after a push? And do older cases keep the lines that they were saved with?
//
//   node --test lab/scalp/hang.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {clearance} from '../clearance.js'
import {makeInventory} from '../design.js'
import {grownTo} from '../hair/grown.js'
import {insideAll} from '../hair/inside.js'
import {fixedIn} from '../hair/root-hairs.js'
import {rootKeys} from '../hair/settings.js'
import {footprint} from '../follicles.js'
import {Simulation} from '../simulation.js'
import {locStiffness} from './carry.js'
import {defaults} from './evidence.js'
import {hairSquare} from './carry.js'
import {Hanging,carried,choices,hang,hangKeys,packShapes,restKeys,straight,unpackShapes} from './hang.js'
import {strain} from './rods.js'
import {scalpOf} from './settings.js'

const engine=globalThis.LabEngine,{abs,hypot,max,min,round,PI}=Math
const far=(a,b)=>max(...a.map((p,i)=>hypot(...p.map((v,k)=>v-b[i][k])))),linesOf=sim=>sim.strands.map(h=>h.line.map(p=>p.slice()))
const apart=(a,b)=>max(...a.map((line,i)=>far(line,b[i]))),median=list=>[...list].sort((a,b)=>a-b)[list.length>>1]
const open=(view,settings={})=>new Simulation(engine,view).open(settings)
const camera={center:[0,0,0],height:300,pitch:0,yaw:0},fileOf=sim=>JSON.parse(JSON.stringify(sim.snapshot({camera})))
/** A root that does not give way. */
const clamp=()=>({at:0,tip:1e9,spin:1e9})
/** Bending energy of all locs against their own small bends, of their roots against the way in which the stem is drawn, and weight x height, as the search sees them [N mm]. */
const energyOf=(sim,lines)=>{
 const s=sim.settings,holds=new Map(sim.strands.map(h=>[h.id,sim.holdOf(h)])),locs=new Hanging(sim.strands.map((h,i)=>({...h,rest:straight(h._drawn,sim.stemMm(h),holds.get(h.id).at),line:lines[i]})),{engine,settings:s,scalp:scalpOf(s),stemOf:h=>sim.stemMm(h),holdOf:h=>holds.get(h.id)});let sum=0
 for(const rod of locs.rods){
  const S=rod.rooted(rod.x,rod.across,rod.stance);sum+=.5*rod.stiff[0]*(S[0]**2+S[1]**2)
  for(let k=rod.stem;k<rod.n;k++){const S=strain(rod.x,rod.across,k);sum+=.5*rod.stiff[k]*[0,1].reduce((e,c)=>e+(S[c]-rod.own[3*k+c])**2,0)}
  for(let j=rod.stem+1;j<=rod.n;j++)sum+=rod.mass[j]*s.gravity*1000*(rod.x[3*j+2]-rod.x[3*rod.stem+2])
 }
 return sum
}

test('a loc that sticks out sideways bends like a beam under its own weight',()=>{
 // Far away from the head, without small bends. Beam theory for small bends: the tip sinks by w l^4 / 8 B.
 const settings={...open('pair').settings,bend:0,variation:0},scalp=scalpOf(settings),n=12
 for(const [free,radius] of [[22,4],[26,3],[30,6]]){
  const step=free/10,line=Array.from({length:n+1},(_,j)=>[400+j*step,0,0]),h={id:'X',seed:7,L:n*step,r:radius,radii:line.map(()=>radius),line,p:line[0],n:[1,0,0],width:1,depth:1,patch:true,patchBoxes:[[0,0,.1,.1]],box:[0,0,.1,.1]}
  hang([h],{engine,settings,scalp,stemOf:()=>2*step,holdOf:clamp})
  const weight=PI*radius*radius*settings.density*1e-9*settings.gravity,B=choices.keep*locStiffness({radius,square:hairSquare(scalp),density:settings.density/1000},scalp),want=weight*free**4/(8*B),sinks=-h.line.at(-1)[2]
  assert.ok(want>.1&&want<2.5&&abs(sinks/want-1)<.06,`${free} mm free, ${radius} mm thick: the tip sinks by ${sinks.toFixed(3)} mm, beam theory says ${want.toFixed(3)}`)
  for(let j=0;j<=2;j++)assert.ok(far([h.line[j]],[[400+j*step,0,0]])<1e-6,'the stem stays')
 }
})

test('a loc without a proper weight is refused before the search for its shape begins',()=>{
 // A loc that clippers had taken off once had a weight that was no number, and the search for it did not come to an end.
 const sim=open('pair'),[h]=sim.strands,mass=h.line.map(()=>NaN)
 assert.throws(()=>hang([{...h,inside:{mass,bend:h.line.map(()=>1)}}],{engine,settings:sim.settings,scalp:scalpOf(sim.settings),stemOf:h=>sim.stemMm(h),holdOf:clamp}),/The weight of loc .* is not a number/)
})

for(const [day,deep] of [[0,.3],[240,.5]])test(`day ${day}: all locs of a head hang clear of each other and of the skin, lower than they were drawn, with their length and their stem`,()=>{
 const sim=open('head',{ageDays:day}),drawn=makeInventory(engine,sim.settings,{}),{settings:s}=sim
 const before=drawn.map(h=>h.line),after=linesOf(sim),ground=engine.ground(sim.strands,null,0)
 assert.ok(before.every((l,i)=>l.length===after[i].length))
 const moved=after.map((l,i)=>far(l,before[i]));assert.ok(median(moved)>5&&max(...moved)<90,`moved by ${median(moved).toFixed(1)} mm in the middle, ${max(...moved).toFixed(1)} at most`)
 const [then,now]=[before,after].map(lines=>energyOf(sim,lines));assert.ok(now<then-60,`bend and weight hold ${now.toFixed(0)} N mm, in the drawn shape ${then.toFixed(0)}`)
 const close=clearance(sim.strands);assert.ok(close.overlap<deep,`two locs overlap by ${close.overlap.toFixed(3)} mm (${close.ids})`)
 let sunk=0
 sim.strands.forEach((h,i)=>{
  const step=h.L/(h.line.length-1),stem=Math.ceil(sim.stemMm(h)/step-.5),pin=Math.min(stem-1,Math.floor(sim.holdOf(h).at/step+.5)),way=[pin,stem].map(j=>after[i][j])
  assert.ok(pin<stem)
  for(let j=0;j<h.line.length;j++){
   if(j<=pin)assert.ok(far([after[i][j]],[before[i][j]])<1e-9,`${h.id}: joint ${j} stays on the skin`)
   else if(j<stem)assert.ok(far([after[i][j]],[way[0].map((v,c)=>v+(j-pin)/(stem-pin)*(way[1][c]-v))])<1e-6,`${h.id}: the stem is straight at joint ${j}`)
   else{const gap=ground.gap(after[i][j]);if(Number.isFinite(gap))sunk=max(sunk,h.radii[j]-gap-max(0,h.radii[j]-ground.gap(before[i][j])))}
   if(j)assert.ok(abs(far([after[i][j]],[after[i][j-1]])-far([before[i][j]],[before[i][j-1]]))<1e-6,`${h.id}: piece ${j} keeps its length`)
  }
 })
 assert.ok(sunk<.25,`a loc lies ${sunk.toFixed(3)} mm deeper in the skin than it was drawn`)
 assert.equal(s.hangs,true)
})

test('the same case hangs the same way, whatever was seen before it',()=>{
 const first=open('head',{ageDays:30}),lines=linesOf(first),other=open('head')
 for(const ageDays of [3,9,20])other.look({ageDays})
 // So many other heads that the first one is forgotten and has to be found again.
 for(let length=150;length<163;length++)open('pair',{length})
 other.grow({ageDays:30});assert.equal(apart(lines,linesOf(other)),0)
})

test('a preview comes near the shape of the case, and does not change the case',()=>{
 const sim=open('head'),at=linesOf(sim),seen=sim.look({ageDays:20}).strands,more=sim.look({ageDays:30}).strands
 assert.equal(apart(at,linesOf(sim)),0);assert.equal(sim.settings.ageDays,0)
 const then=linesOf(open('head',{ageDays:30})),off=more.map((h,i)=>far(h.line,then[i]))
 assert.ok(median(off)<8,`half of the locs are more than ${median(off).toFixed(1)} mm beside their place`)
 assert.ok(median(seen.map((h,i)=>hypot(...h.line.at(-1).map((v,k)=>v-more[i].line.at(-1)[k]))))<8,'from one preview to the next the tips move a little')
 // A loc keeps its shape from the tip on, and every piece its length.
 const h=sim.strands[40],long={...h,L:h.L+20,line:Array.from({length:h.line.length+4},(_,j)=>[h.p[0],h.p[1],h.p[2]+j*(h.L+20)/(h.line.length+3)])},line=carried(long,h,sim.stemMm(h),sim.holdOf(h).at),step=long.L/(line.length-1)
 for(let j=1;j<line.length;j++)assert.ok(abs(far([line[j]],[line[j-1]])-step)<1e-6)
 assert.ok(hypot(...[0,1,2].map(k=>line.at(-1)[k]-line.at(-2)[k]-step/(h.L/(h.line.length-1))*(h.line.at(-1)[k]-h.line.at(-2)[k])))<1e-9)
})

for(const ageDays of [0,240])test(`day ${ageDays}: a loc with its own values moves, and with it only the locs that it runs into`,t=>{
  const {search}=Hanging.prototype,seen=[];t.after(()=>{Hanging.prototype.search=search});Hanging.prototype.search=function(...all){seen.push(this);return search.apply(this,all)}
  const sim=open('head',{ageDays}),first=linesOf(sim),keys=sim.sections.map(s=>s.key),moved=()=>sim.strands.filter((h,i)=>h.line.length!==first[i].length||far(h.line,first[i])>0).map(h=>h.id)
  const overlap=()=>clearance(sim.strands).overlap,before=overlap()
  sim.adjust('L01.06',{diameter:9});const thicker=linesOf(sim),names=moved()
  assert.ok(names.includes('L01.06')&&names.length<sim.strands.length/3,`day ${ageDays}: ${names.length} locs moved`)
  assert.ok(overlap()<before+.1,`day ${ageDays}: locs overlap by ${overlap().toFixed(2)} mm, before by ${before.toFixed(2)}`)
  // All the others are the same to the last digit, and need not be drawn again.
  if(!ageDays)assert.deepEqual(sim.sections.filter((s,i)=>s.key!==keys[i]).map(s=>s.id).sort(),[...names].sort())
  // Much thicker: the stems around it have to make room as well. Nobody stays inside of it.
  sim.adjust('L01.06',{diameter:12});assert.ok(overlap()<before+.2,`day ${ageDays}: locs overlap by ${overlap().toFixed(2)} mm`)
  // The result depends on the values alone, not on what was tried before them.
  sim.adjust('L01.06',{diameter:9});assert.equal(apart(thicker,linesOf(sim)),0)
  const other=new Simulation(engine,'head').open({ageDays});other.adjust('L01.06',{diameter:9});assert.equal(apart(thicker,linesOf(other)),0)
  sim.adjust('L01.06',{});assert.equal(apart(first,linesOf(sim)),0)
  // What stays has not moved at all, and of two locs that have grown together never only one stays.
  assert.ok(seen.some(({rods})=>rods.some(rod=>rod.stays)));if(ageDays)assert.ok(seen.some(({ties})=>ties.length))
  for(const {rods,ties} of seen){
   for(const {A,B} of ties)assert.equal(A.stays,B.stays,`${A.id} and ${B.id}`)
   for(const rod of rods)if(rod.stays)assert.deepEqual([...rod.x],rod.strand.line.flat(),rod.id)
  }
})

test('undo, a file, and a file of another version bring back the shape that was there',()=>{
 const sim=open('head'),first=linesOf(sim);sim.grow({ageDays:40});const then=linesOf(sim);sim.undo();assert.equal(apart(first,linesOf(sim)),0)
 sim.redo?.();if(sim.settings.ageDays===40)assert.equal(apart(then,linesOf(sim)),0)
 const pair=open('pair',{ageDays:100}),file=fileOf(pair),again=new Simulation(engine,'pair');again.restore(structuredClone(file));assert.equal(apart(linesOf(pair),linesOf(again)),0);assert.equal(again.rests,null)
 // Another version has found another shape: every loc turned a little about the end of its stem.
 const turned=structuredClone(file)
 // The hairs of both locs have met in the shape that was there, so these places go. They meet again in the other one.
 delete turned.feedStats;for(const h of turned.strands)delete h.feed
 for(const h of [...turned.strands,...turned.background]){const o=h.rest[4],c=Math.cos(.05),s=Math.sin(.05),turn=l=>l.map(([x,y,z],j)=>j<5?[x,y,z]:[o[0]+c*(x-o[0])-s*(y-o[1]),o[1]+s*(x-o[0])+c*(y-o[1]),z]);h.rest=turn(h.rest);h.line=turn(h.line)}
 const other=new Simulation(engine,'pair');other.restore(structuredClone(turned));const own=turned.strands.map(h=>h.rest)
 assert.ok(other.rests&&apart(own,linesOf(other))<1e-9&&apart(own,linesOf(pair))>.5)
 // It keeps that shape through other settings and back, longer than the guides of old steps are kept.
 for(let k=0;k<11;k++)other.set('length',152+k);for(let k=0;k<11;k++)other.undo()
 assert.ok(apart(own,linesOf(other))<1e-9);assert.deepEqual(fileOf(other).strands.map(h=>h.rest),own)
 // A shape in which a loc has another length is no shape of this loc.
 const broken=structuredClone(turned);broken.strands[0].rest[9][0]+=.01;broken.strands[0].line[9][0]+=.01
 assert.throws(()=>new Simulation(engine,'pair').restore(broken))
})

test('cases from before keep the lines that the generator drew',()=>{
 const drawn=open('head',{hangs:false}),lines=linesOf(drawn);assert.equal(apart(lines,makeInventory(engine,drawn.settings,{}).map(h=>h.line)),0)
 const file=fileOf(open('pair',{hangs:false}));delete file.settings.hangs
 const old=new Simulation(engine,'pair');old.restore(structuredClone(file));assert.equal(old.settings.hangs,false);assert.equal(apart(file.strands.map(h=>h.rest),linesOf(old)),0)
})

test('what makes a loc stiffer or heavier lays the locs anew, other settings of the scalp do not',()=>{
 const sim=open('pair'),first=linesOf(sim);sim.set('scalp.slipAtRelease',sim.settings['scalp.slipAtRelease']*1.2);assert.equal(apart(first,linesOf(sim)),0)
 const high=()=>sim.strands.reduce((sum,h)=>sum+h.line.at(-1)[2],0),before=high();sim.set('scalp.locBend',20);assert.ok(high()>before+10,'stiffer locs hang higher')
 sim.undo();assert.equal(apart(first,linesOf(sim)),0);sim.set('scalp.wetness',1);assert.ok(high()<before-1,'soaked locs hang lower')
 assert.equal(hangKeys.length,7);for(const key of hangKeys)assert.ok(key in sim.settings,key)
})

test('shapes from a file are the ones that were found, and count only for the same case',()=>{
 const sim=open('pair',{seed:4711}),shape=linesOf(sim),{settings}=sim,{buffer}=packShapes(),known=unpackShapes(buffer);assert.ok(known>0)
 // The drawn lines once more, as another browser may work them out: other last digits.
 const fresh=(by,change={})=>{const list=sim.strands.map(h=>({...h,line:h.line.map(p=>p.slice())}));sim.lay(drawn(by,list),{...settings,...change});return list},lines=new Map()
 const drawn=(by,list)=>{for(const h of list)h.line=lines.get(h.id).map(p=>p.map(x=>x*(1+by)));return list}
 const before=new Simulation(engine,'pair').open({seed:4711,hangs:false});for(const h of before.strands)lines.set(h.id,h.line.map(p=>p.slice()))
 for(const by of [0,1e-15,-3e-15]){const list=fresh(by);assert.ok(list.every(h=>h._laid.buffer===buffer),'taken from the file');assert.equal(apart(list.map(h=>h.line),shape),0)}
 const other=fresh(0,{stiffness:.53});assert.ok(other.every(h=>h._laid.buffer!==buffer)&&apart(other.map(h=>h.line),shape)>1e-3,'another stiffness is looked for')
 const further=fresh(1e-6);assert.ok(further.every(h=>h._laid.buffer!==buffer),'locs that are drawn elsewhere are laid anew')
})
test('the page lays still hair anew for everything by which the locs hang',()=>{
 assert.deepEqual(restKeys(false),['gravity','stiffness','density',...hangKeys]);assert.deepEqual(restKeys(true),['gravity','stiffness','scalp.wetness',...rootKeys])
 const sim=open('pair');for(const key of restKeys(false))assert.ok(key in sim.settings&&sim.shapes(key),key)
 for(const key of ['damping','scalp.locFriction','scalp.skinStretch'])assert.ok(!sim.shapes(key),key)
})
test('without weight a loc takes the shape of its own small bends',()=>{
 const sim=open('pair',{gravity:0});for(const h of sim.strands)for(const p of h.line)assert.ok(p.every(Number.isFinite))
 assert.ok(sim.strands.every(h=>h.line.at(-1)[2]>h.line[0][2]-20),'nothing pulls them down')
})

test('a loc of real hairs hangs by the weight and the stiffness of its hairs, and its guide knows how far up its root hairs are fixed',async()=>{
 await insideAll()
 for(const ageDays of [30,365]){
  const sim=open('pair',{'hair.on':true,ageDays}),rods=sim.rods(),heavy=new Simulation(engine,'pair').open({'hair.on':true,ageDays,density:150}).rods()
  for(const h of sim.strands){
   const step=h.L/(h.line.length-1),last=h.line.length-1,grams=h.inside.mass.reduce((sum,m,i)=>sum+m*step*(i&&i<last?1:.5),0),rod=rods.byId.get(h.id),{scalp}=sim.living
   assert.ok(abs(rod.mass.reduce((a,b)=>a+b,0)*1e6/grams-1)<1e-9,'the rod weighs as much as the hairs')
   assert.ok(abs(scalp.loadOf(scalp.locs.get(h.id),h.line,[0,0,-9.81],230,null).weightN/9.81e-3/grams-1)<1e-6,'the scalp carries as much as the hairs weigh')
   assert.ok(abs(rod.stiff[rod.n-1]*(rod.long[rod.n-1]+rod.long[rod.n])/2/(rods.set.stiffness===.52?h.inside.bend[rod.n-1]:NaN)-1)<1e-9,'and bends as they do')
   assert.deepEqual([...heavy.byId.get(h.id).mass],[...rod.mass],'the slider for the weight of a loc does nothing to it')
   const S=grownTo(h,sim.settings,footprint(h,sim.settings).hairs);assert.equal(sim.stemMm(h),fixedIn(S,[.95])[0]);assert.equal(fixedIn(S)[1],fixedIn(S,[.95])[0])
  }
 }
})

/** Where locs came to rest against where they lay before: {id, off: largest way of a joint, up: how much higher their middle of weight lies [mm]}, the furthest first. */
const settled=(sim,first,last,mass)=>last.map((line,i)=>{
 const {id}=sim.strands[i],own=mass.get(id),sum=own.reduce((a,m)=>a+m,0)
 return {id,off:far(line,first[i]),up:own.reduce((a,m,j)=>a+m*(line[j][2]-first[i][j][2]),0)/sum}
}).sort((a,b)=>b.off-a.off)
const massOf=({rods})=>new Map(rods.map(rod=>[rod.id,Array.from(rod.mass)]))

test('a touched loc of the full head lies down again, and so do the ones around it',()=>{
 // Drawn as they were before, R04.03 fell 27 mm aside after this touch.
 const sim=open('head'),first=linesOf(sim),h=sim.find('R04.03'),index=round(45/(h.L/(h.line.length-1))),at=sim.hold({kind:'loc',id:h.id,index}),from=at.point??at
 for(let i=1;i<=20;i++){sim.drag([from[0]+10*i/20,from[1],from[2]]);sim.integrate()}
 for(let i=0;i<20;i++)sim.integrate()
 assert.ok(far(h.line,h.rest)>4,'the hand must have carried it aside');sim.letGo()
 const mass=massOf(sim.solver);let last=null,steps=0,awake=0
 while(sim.playing&&steps<3600){last=linesOf(sim);if(sim.solver.rods.some(rod=>rod.awake))awake++;sim.integrate();steps++}
 // The clock goes on while the scalp creeps back. Its creeping can wake a loc for a moment.
 assert.ok(steps<1800&&awake<360,`the clock ran ${(steps/90).toFixed(1)} s, a loc moved for ${(awake/90).toFixed(1)} s of them`)
 // Friction keeps them beside their places, as it does with real hair, and one that lay on the loc in the hand can slide off it. None of them stays up: the weight of each lies as low as before.
 const all=settled(sim,first,last,mass),told=all.slice(0,4).map(({id,off,up})=>`${id} ${off.toFixed(2)} mm aside, ${up.toFixed(2)} mm up`).join(', ')
 assert.ok(all.every(({up})=>up<.5),told);assert.ok(all[0].off<20&&all[13].off<1&&all[67].off<.1,told)
})

test('all locs of a head that are blown aside at once lie down again',()=>{
 const sim=open('head'),first=linesOf(sim);sim.stir();const {solver}=sim,mass=massOf(solver);sim.runOut()
 let steps=0,most=0,last=null
 for(;sim.playing&&steps<2700;steps++){
  if(steps<27)for(const rod of solver.rods){if(!rod.awake)solver.wake(rod);for(let j=rod.stem+1;j<=rod.n;j++)rod.v[3*j]+=2000/90}
  sim.integrate()
  if(steps===27)most=median(linesOf(sim).map((l,i)=>far(l,first[i])))
  if(steps%5===4&&sim.playing)last=linesOf(sim)
 }
 const all=settled(sim,first,last,mass),told=`${all.slice(0,5).map(({id,off,up})=>`${id} ${off.toFixed(2)} mm aside, ${up.toFixed(2)} mm up`).join(', ')} after ${(steps/90).toFixed(1)} s`
 assert.ok(most>8,`blown aside by only ${most.toFixed(1)} mm`);assert.ok(steps<900,told)
 // Most are back where they were. Friction between locs and on the skin holds some of them aside, but none of them up.
 assert.ok(all.every(({up})=>up<.5),told);assert.ok(all[0].off<30&&all[13].off<3&&all[67].off<.05,told)
})
