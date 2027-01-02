// Grown locs inside a case: care on certain days, undo, saving and opening, the two views, single hairs that a hand takes.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {hairBase} from '../settings.js'
import {footprint,production} from '../follicles.js'
import {rootsOf} from '../scalp/roots.js'
import {generatorVersion,sectionKey} from '../section-key.js'
import {surface} from './agents.js'
import {coil} from './fibre.js'
import {grownTo,livesOf} from './grown.js'
import {insideFor} from './inside.js'
import {firstHolds,rootHairs} from './root-hairs.js'
import {slide} from './roots.js'
import {nowCalled,valuesOf} from './settings.js'
import {usual} from './variables.js'
const {abs,max,min}=Math

const engine=await loadEngine(),camera={center:[0,0,0],height:200,pitch:0,yaw:0};await insideFor(valuesOf(hairBase))
const open=(ageDays,view='pair',more={})=>new Simulation(engine,view).open({...hairBase,'hair.on':true,ageDays,...more})
/** Everything that is seen of a case, as text: day, care, and shape and hairs of both locs. */
const print=sim=>JSON.stringify([Object.entries(sim.settings).sort(([a],[b])=>a<b?-1:1),sim.events,sim.pair,sim.owners().map(h=>[h.id,h.L,h.r,h.radii,h.line,sim.hairsOf(h.id)])])
const save=sim=>JSON.parse(JSON.stringify(sim.snapshot({camera})))
const hole=(sim,k,id='L01.06')=>sim.hairsOf(id).filter(x=>x.hole===k)

test('care on a certain day changes the locs from that day on, and every change is one step to undo',()=>{
 const sim=open(100),start=print(sim),long=()=>sim.find('L01.06').L,was=long(),{steps}=sim
 const id=sim.addEvent({kind:'cut',fromTipMm:12});assert.equal(sim.steps,steps+1);assert.ok(Math.abs(was-long()-12)<2.5,`${was} mm before, ${long()} after`);const cut=print(sim)
 sim.addEvent({kind:'wash',day:130});assert.equal(sim.steps,steps+2);assert.equal(long(),JSON.parse(cut)[3][0][1],'care of a later day changes nothing today')
 assert.deepEqual(sim.events.map(e=>[e.day,e.kind]),[[100,'cut'],[130,'wash']]);sim.undo();assert.equal(print(sim),cut);sim.undo();assert.equal(print(sim),start);sim.redo();assert.equal(print(sim),cut)
 sim.removeEvent(id);assert.equal(print(sim),start);assert.throws(()=>sim.removeEvent(id),/no longer on the list/)
 // A case that has lived with it from the start is the same.
 sim.setEvents([{kind:'retwist',day:40},{kind:'cut',day:90,fromTipMm:5,where:{locs:['L01.06']}}]);const later=print(sim);sim.grow({ageDays:20});assert.equal(sim.events.length,2);sim.grow({ageDays:100});assert.equal(print(sim),later)
})
test('a list with a mistake is refused with a sentence, and the case stays as it is',()=>{
 const sim=open(50),was=print(sim),{steps}=sim
 for(const [list,words] of [[[{kind:'cut',day:-1}],/whole number/],[[{kind:'newpart',day:3,where:{locs:['L01.06']}}],/whole head/],[[{kind:'cut',day:3,where:{locs:['L99.99']}}],/no loc called/],[[{kind:'sleep',day:3,cover:9}],/choices/]])assert.throws(()=>sim.setEvents(list),words)
 assert.equal(print(sim),was);assert.equal(sim.steps,steps);const old=new Simulation(engine,'pair').open();assert.throws(()=>old.setEvents([{kind:'wash',day:3}]),/made of their own hairs/);assert.deepEqual(old.events,[]);assert.deepEqual(old.care,[])
})
test('a saved case opens as it was, with its care, and grows on in the same way',()=>{
 for(const view of ['pair','head']){
  const sim=open(80,view);sim.setEvents([{kind:'interlock',day:60,where:{locs:['L01.06']}},{kind:'pluck',day:70,hairs:200},{kind:'cut',day:200,fromTipMm:9}]);const file=save(sim);assert.equal(file.events.length,3);assert.ok(!JSON.stringify(file.strands).includes('"care"'),'what follows from the list is not saved twice')
  const other=new Simulation(engine,view);other.restore(file);assert.equal(print(other),print(sim),view);for(const s of [sim,other])s.grow({ageDays:210});assert.equal(print(other),print(sim),view+', later');assert.ok(sim.events.every((e,i)=>e.day===file.events[i].day))
 }
 const file=save(open(30));assert.equal(file.events,undefined);const sim=open(5);sim.addEvent({kind:'wash'});sim.restore(file);assert.deepEqual(sim.events,[]);sim.undo();assert.equal(sim.events.length,1)
 // From before hair turned white with age: another name, also among the locks.
 {const now=open(30,'pair',{'hair.age':60,'hair.whiteFrom':47}),{settings,...rest}=save(now),{['hair.whiteFrom']:_,...old}=settings,sim=open(5);sim.restore({...rest,settings:{...old,'hair.whiteShare':.31},locks:['hair.whiteShare']});assert.equal(print(sim),print(now));assert.deepEqual([...sim.locks],['hair.whiteFrom'])}
 const broken={...file,events:[{kind:'wash',day:2,minutes:900}]},was=print(sim);assert.throws(()=>sim.restore(broken),/minutes|Rubbing/);assert.equal(print(sim),was)
})
test('a case that was grown with other laws opens with its settings and its care, and its locs are grown anew',()=>{
 // Saved by the version of 1 January 2027, before locs hung by their own weight: day 60, a wash, two retwists, another pair, one loc with a length of its own.
 const old=JSON.parse(readFileSync(new URL('../../e2e/fixtures/grown-before.json',import.meta.url),'utf8')),sim=open(5);sim.addEvent({kind:'wash'});sim.takeNotices();const was=print(sim),words=()=>sim.takeNotices().map(n=>n.text).join(' ')
 assert.notEqual(old.grownBy,generatorVersion);const view=sim.restore(old);assert.match(words(),/older version.*grown anew/);assert.deepEqual(view.camera.center,old.camera.center)
 for(const [key,value] of Object.entries(old.settings))if(nowCalled[key])assert.ok(Number.isFinite(sim.settings[nowCalled[key]]),key);else assert.deepEqual(sim.settings[key],value,key);assert.equal(sim.settings.hangs,true)
 assert.deepEqual([sim.pair,sim.selected,sim.edits,[...sim.locks].sort(),sim.events],[old.pair,old.selected,old.edits,[...old.locks].sort(),old.events]);assert.deepEqual([sim.released,sim.ticks,sim.changed],[[],0,false])
 // They are the locs that grow here from the same settings and the same care.
 const same=new Simulation(engine,'pair').open({},{...sim,care:sim.events});assert.deepEqual(same.owners().map(h=>[h.id,h.L,h.r,h.radii,h.line]),sim.owners().map(h=>[h.id,h.L,h.r,h.radii,h.line]));assert.notEqual(sim.owners()[0].L,old.strands.find(h=>h.id===sim.owners()[0].id).L)
 // Saved again it belongs to this version and opens as it is. One step back leads to what was there before.
 const file=save(sim),now=print(sim);assert.equal(file.grownBy,generatorVersion);sim.undo();assert.equal(print(sim),was);sim.restore(file);assert.equal(words(),'');assert.equal(print(sim),now)
 // Hairs that came out or were cut on the day of the file stay out, although the scalp of that time is gone: the numbers of their holes stand in its diary.
 const pulled=structuredClone(old),at=old.pair[0];pulled.changed=true;pulled.scalp.away=[at+'/H0045'];pulled.scalp.scalp.ledger.events=[{type:'cut',hair:at+'/H0045',day:60,arcMm:9},{type:'release',hair:at+'/H0045',day:60},{type:'cut',hair:at+'/H0050',day:60,arcMm:4}]
 sim.restore(pulled);assert.match(words(),/at rest again/);assert.deepEqual(sim.events.slice(old.events.length).map(({kind,day,where,holes,leftMm,away})=>({kind,day,where,holes,leftMm,away})),[{kind:'pluck',day:60,where:{locs:[at]},holes:[44],leftMm:undefined,away:1},{kind:'snap',day:60,where:{locs:[at]},holes:[49],leftMm:[4],away:2}])
 assert.ok(!hole(sim,44,at).length||hole(sim,44,at)[0].mm<1,'pulled out');sim.restore(file)
 // What says that it comes from this version has to fit.
 const broken=structuredClone(file);broken.strands[0].L+=1;assert.throws(()=>sim.restore(broken),/fit a case/);assert.equal(print(sim),now)
})
test('a hair that a hand pulls out leaves an empty hole and comes back by its clock, and what is left of a cut hair grows on',()=>{
 const sim=open(200),of=sim.hairsOf('L01.06').filter(x=>x.state==='growing'&&x.holdMm>8),a=of[3].hole,b=of[40].hole;sim.pluck(a);sim.cutHair({serial:b,arcMm:3});sim.pause();assert.equal(sim.living.lost().length,2);assert.equal(sim.events.length,0);assert.deepEqual(sim.care.map(e=>[e.kind,e.holes]),[['pluck',[a]],['snap',[b]]])
 const count=footprint(sim.find('L01.06'),sim.settings).hairs,rate=livesOf(sim.find('L01.06'),sim.settings,count)(b).rate
 sim.grow({ageDays:210});assert.equal(sim.living.lost().length,0);assert.equal(sim.events.length,2);assert.equal(hole(sim,a).length,0);const [stub]=hole(sim,b);assert.equal(stub.cut,true);assert.ok(Math.abs(stub.lengthMm-3-10*rate)<.05,`${stub.lengthMm} mm after ten days`);assert.equal(stub.generation,of[40].generation)
 // Nobody knows the day beforehand, but in half a year most pulled hairs are back.
 let day=210;while(!hole(sim,a).length&&day<420)sim.grow({ageDays:day+=10});const [back]=hole(sim,a);assert.ok(back,'the hole is still empty after 220 days');assert.equal(back.generation,of[3].generation+1);assert.equal(back.cut,false);assert.ok(back.born>230&&back.born<=day)
 while(sim.settings.ageDays>200)sim.undo();assert.equal(sim.living.lost().length,2,'undo brings the diary of the hand back');assert.equal(sim.events.length,0)
})
test('both views show one head: care and pulled hairs go along, and going back changes nothing',()=>{
 const pair=open(120);pair.addEvent({kind:'cut',day:100,fromTipMm:8});const whole=pair.hairsOf(),sum=pair.growthOf(),able=whole.filter(x=>x.state==='growing'&&x.held).map(x=>x.hole),k=able.find(x=>pair.pluck(x).type),m=able.find(x=>x>k);pair.cutHair({serial:m,arcMm:2});pair.pause()
 // A quick pull takes the root out or breaks the hair: the scalp says which. A few hairs hold on.
 const [first]=pair.living.lost(),left=first.state==='out'?0:first.stubMm,mm=sim=>sim.hairsOf(pair.active).filter(x=>[k,m].includes(x.hole)&&!['fallen','broken off'].includes(x.state)).reduce((s,x)=>s+x.lengthMm,0)
 assert.ok(Math.abs(mm(pair)-left-2)<1e-6,'the list of hairs knows at once what a hand did');assert.equal(pair.growthOf().standing,sum.standing-(left?0:1));assert.equal(pair.growthReport().totals.standing,pair.growthReport().locs.reduce((s,l)=>s+l.standing,0))
 const head=new Simulation(engine,'head').open({},pair);assert.deepEqual(head.events,pair.care);assert.ok(Math.abs(mm(head)-left-2)<1e-6);assert.equal(pair.adopt(head),false);assert.equal(pair.living.lost().length,2)
 head.addEvent({kind:'wash'});assert.equal(pair.adopt(head),true);assert.deepEqual(pair.events,head.events);assert.equal(JSON.stringify(pair.hairsOf()),JSON.stringify(head.hairsOf(pair.active)))
 // Another two locs and back: what was pulled out stays out.
 const [x,y]=pair.pair;pair.showPair([pair.neighbours(x).find(id=>id!==y),x]);assert.ok(Math.abs(pair.hairsOf(x).find(h=>h.hole===m&&!['fallen','broken off'].includes(h.state)).lengthMm-2)<1e-6);assert.deepEqual(pair.events,head.events)
})
test('care that names what another head does not have is dropped, the rest stays',()=>{
 const sim=open(90);sim.setEvents([{kind:'wash',day:10},{kind:'cut',day:20,fromTipMm:3,where:{locs:['L01.06']}},{kind:'pluck',day:30,hairs:9,where:{locs:['L01.06']}},{kind:'pluck',day:40,holes:[5],hairs:1,where:{locs:['L01.06']}}])
 const kinds=()=>sim.events.map(e=>e.day);sim.set('hair.washEvery',4);assert.deepEqual(kinds(),[10,20,30,40]);sim.set('hair.density',sim.settings['hair.density']+40);assert.deepEqual(kinds(),[10,20,30],'other holes, so nobody knows which hair number 5 is');sim.undo();sim.set('seed',4711);assert.deepEqual(kinds(),[10,20,30]);sim.set('count',sim.settings.count-10);assert.deepEqual(kinds(),[10]);assert.ok(sim.takeNotices().some(n=>/care list/.test(n.text)))
 sim.loadPreset(1);assert.deepEqual(sim.events,[])
})
test('without real hairs the locs that only they can make give way to the first two',()=>{
 // The half of a split loc beside the other half, and a loc that only new parts have. Once with two locs, once on a whole head.
 const split={kind:'split',day:10,where:{locs:['L01.06']}},first=['L01.06','R01.06']
 for(const [view,care,id,more] of [['pair',split,'L01.06b',{}],['pair',{kind:'newpart',day:10,count:220},'L01.16',{}],['head',split,'L01.06b',{count:30}]]){
  const sim=open(24,view,more);sim.addEvent(care);sim.choose(id);assert.ok(sim.pair.includes(id)&&sim.find(id),`${view}: ${id} is on screen`);const was=print(sim),{selected,steps}=sim
  for(const change of [()=>sim.set('hair.on',false),()=>sim.setTogether({'hair.on':false,ageDays:30})]){
   const look=sim.look({'hair.on':false});assert.ok(look.strands.length>1&&look.strands.every(h=>h.line.length>1))
   change();assert.deepEqual([sim.pair,sim.selected,sim.steps],[first,'',sim.steps]);assert.ok(sim.owners().every(h=>h?.line.length>1),`${view}: both locs stand there`);assert.ok(!sim.find(id))
   sim.undo();assert.equal(print(sim),was);assert.equal(sim.selected,selected)
  }
  assert.ok(sim.steps>steps)
 }
 // Two locs that both kinds have stay chosen.
 const sim=open(24);sim.choose('L02.04');const {pair}=sim;sim.set('hair.on',false);assert.deepEqual(sim.pair,pair)
})
test('a plan of trials carries the care, also through a file',()=>{
 const sim=open(40);sim.setEvents([{kind:'wash',day:7},{kind:'cut',day:9,fromTipMm:3,where:{locs:['R01.06']}}]);sim.buildPlan('seeds');assert.equal(sim.planState().stale,false);const file=JSON.parse(JSON.stringify(sim.studyRecord()));sim.openTrial(0);assert.deepEqual(sim.events.map(e=>e.kind),['wash','cut']);assert.equal(sim.planState().cases[0].current,true)
 const other=open(1);other.loadStudy(file);assert.deepEqual(other.study.cases[3].events,sim.study.cases[3].events);file.cases[2].events[0].minutes=9;assert.throws(()=>other.loadStudy(file));sim.removeEvent(1);assert.equal(sim.planState().stale,true)
})
test('root hairs run from their hole to the first hold, as long as they are, and the scalp finds the ones that hold',()=>{
 for(const day of [0,20,150,400]){
  const sim=open(day),h=sim.strands[0],s=sim.settings,count=footprint(h,s).hairs,{loc,records}=grownTo(h,s,count),{mm,loose}=firstHolds(loc),g=rootHairs(h,s),{N,lengths,freeMask,hairs}=g.userData,p=g.attributes.position.array,at=g.attributes.labIndex.array,last=h.line.length-1;let good=0,all=0,held=0
  assert.equal(hairs,count);assert.equal(p.length,3*count*(N+1));for(const x of p)assert.ok(Number.isFinite(x));for(const x of at)assert.ok(x>=0&&x<last)
  for(let k=0;k<count;k++){
   const long=loc.lengthOf(k);assert.ok(mm[k]<=long+1e-6&&mm[k]>=0);assert.equal(mm[k]>0,long>0);assert.ok(Math.hypot(...[0,1,2].map(c=>p[3*k*(N+1)+c]-records.position[3*k+c]))<1e-3);if(loose[k])assert.equal(mm[k],long)
   if(mm[k]>3){all++;if(Math.abs(lengths[k]/mm[k]-1)<.1)good++}if(lengths[k]>0){assert.equal(freeMask[k],loose[k]);if(!loose[k])held++}
  }
  assert.ok(good>.85*all,`day ${day}: ${good} of ${all} root hairs are as long as they are`);const roots=rootsOf({points:p,stride:3,steps:N,lengths,loose:freeMask,records,placeOf:(_,to)=>{to[0]=to[1]=0}});assert.equal(roots.count,held);assert.ok(roots.count>.5*count,`day ${day}: ${roots.count} of ${count} hold`)
 }
})
test('every root hair says what draws the rest of it out of the loc, and how far it gives until then',()=>{
 for(const day of [20,150,400])for(const fixed of [false,true]){
  const sim=open(day),h=sim.strands[0],s=sim.settings,{loc}=grownTo(h,s,footprint(h,s).hairs),{force,give,hidden,freeMask,lengths}=rootHairs(h,s,{fixed}).userData,one=firstHolds(loc),two=firstHolds(loc,fixed?1:0),stiff=loc.stiff;let held=0,knots=0;assert.ok(stiff>.5&&stiff<1,`hair of 2.7 GPa against 4 in the study: ${stiff}`)
  for(let k=0;k<loc.count;k++){
   const {mm,place}=two.loose[k]?one:two // what has no second hold is held by its first
   if(!(mm[k]>0)||freeMask[k]){assert.equal(force[k],0);assert.equal(give[k],0);continue}
   assert.ok(abs(hidden[k]-max(0,loc.lengthOf(k)-mm[k]))<1e-9);const inside=loc.tanglesOn(k).filter(t=>t.place<=place[k]),turns=inside.filter(t=>t.kind!=='hook').reduce((n,t)=>n+tightAt(loc,loc.pieceAt(t.place)),0);if(force[k]===Infinity){knots++;assert.ok(inside.some(t=>t.knot));continue}
   // At least the drag of its own length, at most all of its windings on top of it; less where the others slide off it more easily. Grease and old product let both slide more easily.
   held++;const unit=slide.tangle*stiff*(loc.values.friction??1);assert.ok(force[k]<=unit*(max(1,turns)+drags(loc,k,place[k]))*(1+1e-9)&&force[k]>=unit*drags(loc,k,place[k])*(1-1e-9),`hole ${k}`);assert.ok(give[k]>=0&&give[k]<=hidden[k]);assert.ok(lengths[k]>=0)
  }
  assert.ok(held>.5*loc.count&&knots<.05*loc.count,`day ${day}: ${held} held, ${knots} with a knot`)
 }
})
/** Friction of the hair of a piece against clean, healthy hair. */
const tightAt=(loc,i)=>loc.rough[i]*(1-surface.oils*loc.oil[i])*(1-surface.films*loc.residue[i]/(loc.residue[i]+surface.filmAt))
/** What a winding and a mm of drag hold in hair of this curl, against the usual one. */
const byCurl=q=>surface.curlLeast+(1-surface.curlLeast)*q**surface.curlDrag
/** Drag of the hair of hole k between its tip and a place, in tangles: the law of days.c once more, piece by piece. Hair that has left the strands drags through its neighbours, hair that lies side by side in them is held by the grip of the twist. */
function drags(loc,k,to){
 let sum=0;const tip=loc.tipOf(k),own=coil(loc.values).curvature/coil(usual).curvature
 for(let i=0;i<loc.size;i++){const mm=max(0,min(to,loc.at(i+1))-max(tip,loc.at(i))),o=loc.order[i],free=1-o*o*(3-2*o);if(mm>0)sum+=mm*tightAt(loc,i)*(slide.drag*(free*loc.packing[i]/slide.at)**slide.power*byCurl(own*loc.curled[i])+loc.laws.twistHolds*o)}
 return sum
}
test('what a hole does on any day is what the loc has counted, also after hairs were pulled out or shed',()=>{
 const sim=open(300);sim.setEvents([{kind:'pluck',day:50,hairs:150,where:{locs:['L01.06']}},{kind:'shed',day:90,share:30},{kind:'childbirth',day:120},{kind:'pluck',day:300,holes:[4,8],where:{locs:['L01.06']}}]);const h=sim.find('L01.06'),s=sim.settings,count=footprint(h,s).hairs,life=livesOf(h,s,count)
 for(const day of [300,60,200,0,51,50,299]){
  const then=new Simulation(engine,'pair').open({...s,ageDays:day});then.setEvents(sim.events);const {loc}=grownTo(then.find('L01.06'),then.settings,count),{clock:c}=loc
  for(let k=0;k<count;k++){const l=life(k,day);assert.equal(l.generation,c.generation[k],`hole ${k} on day ${day}`);assert.equal(l.stage,c.phase(k),`hole ${k} on day ${day}`);if(c.generation[k]>0&&!loc.out[k])assert.ok(Math.abs(l.activeMm-c.made(k))<1e-9)}
 }
 const p=production(s,h,4);assert.equal(p.phase,'empty');assert.equal(p.rate,0);assert.equal(p.paused,false)
})
test('the name of a drawing changes with the care of its loc, and only of that one',()=>{
 const sim=open(100),key=id=>sectionKey(sim.find(id),sim.settings),[a,b]=sim.pair,was=[key(a),key(b)];sim.addEvent({kind:'rain',minutes:1,day:99});assert.notEqual(key(a),was[0]);sim.setEvents([{kind:'cut',day:99,fromTipMm:4,where:{locs:[a]}}]);assert.notEqual(key(a),was[0])
 assert.equal(JSON.stringify(sim.hairsOf(b)),JSON.stringify(open(100).hairsOf(b)));sim.setEvents([]);assert.deepEqual([key(a),key(b)],was)
})
