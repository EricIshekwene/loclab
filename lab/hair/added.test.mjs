// node --test lab/hair/added.test.mjs   Hair that somebody works into a loc: an extension, a thin place that gets stronger, an end that is put back.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {kinds,ways,wideBetween} from './added.js'
import {checkEvents,eventKinds} from './events.js'
import {grownTo} from './grown.js'
import {insideFor} from './inside.js'
import {outside} from './lists.js'
import {Loc} from './loc.js'
import {recordOf} from './record.js'
import {rootHairs} from './root-hairs.js'
import {hairBase,valuesOf} from './settings.js'
import {asNow,books,checkTangles,head,sameLoc} from './test-tools.mjs'

const one='L01.06',where={locs:[one]},longer=(day,o={})=>({day,kind:'addhair',where,...o}),mend=(day,o={})=>({day,kind:'repair',where,...o}),cut=(day,fromTipMm=40)=>({day,kind:'cut',where,fromTipMm}),on=(events,day,id=one)=>asNow(head(events)(id,day))
const near=(x,y,part,what)=>assert.ok(Math.abs(x-y)<=part*Math.abs(y),`${what}: ${x}, not ${y}`),long=l=>l.counts().length,sum=list=>list.reduce((a,b)=>a+b,0)
/** The weakest place between two distances from the end of a loc [N]. */
const bears=(l,a,b)=>{const s=l.strength();let least=Infinity;for(let i=l.pieceAt(l.placeFromTip(a));i<=l.pieceAt(l.placeFromTip(b));i++)if(l.hairs[i]>.5)least=Math.min(least,s[i]);return least}
/** Everything that has to be right after any of these events. */
const sound=(l,what)=>{assert.ok(books(l).far<.01,`${what}: ${books(l).far} mm are missing`);checkTangles(l,what);const {added}=l.counts();let n=0;for(const f of l.fallen)n+=l.who[f.k]>=outside;assert.equal(added,n,what)}

test('an extension makes a loc as much longer as was asked, as wide as it was in its middle, and no own hair moves',()=>{
 for(const [id,mm] of [[one,150],['L04.03',150],['R05.05',300]]){
  const before=on([],200,id),l=on([longer(200,{mm,where:{locs:[id]}})],200,id),w=l.worked[0];sound(l,id);near(long(l)-long(before),mm,.05,`${id} got longer`);near(w.wideMm,wideBetween(before,before.placeFromTip(.4*(long(before)-13)),before.placeFromTip(.8*(long(before)-13))),.05,`${id}, width of the new part`)
  assert.equal(l.holes,before.holes);for(let k=0;k<l.holes;k++)assert.equal(l.lengthOf(k),before.lengthOf(k),`${id}, hair ${k}`);assert.equal(l.counts().held,before.counts().held);assert.equal(l.counts().added,w.hairs)
  // Nowhere along the joint a lump, and nowhere a gap.
  for(let z=10;z<mm+40;z+=10)near(wideBetween(l,l.placeFromTip(z),l.placeFromTip(z+10)),w.wideMm,.3,`${id}, ${z} mm from the end`)
 }
 assert.ok(on([longer(200,{wideMm:4})],200).worked[0].wideMm<4.3)
})
test('a hook ties smooth hair better than a braid does, and for longer; a rough fibre holds better than a slick one',()=>{
 const joint=(l,o)=>({force:bears(l,150,150+o-5),hairs:l.hairs[l.pieceAt(l.placeFromTip(155))],added:l.counts().added})
 const made=(hair,how)=>{const list=[longer(200,{hair,how})],l=on(list,200),what=`${kinds[hair].name}, ${ways[how].name}`;sound(l,what);const o=l.worked[0].overlapMm,now=joint(l,o),month=on(list,230),year=on(list,565),later=joint(year,o),tears=year.wear.tears-month.wear.tears;return {what,force:now.force,each:now.force/now.hairs,set:joint(month,o).force,first:month.counts().added/now.added,kept:later.added/now.added,later:later.force,tears}}
 const [straight,grip,smooth]=[1,2,3].map(hair=>[0,1,2].map(how=>made(hair,how)))
 // A hook is called the most secure and longest lasting way, a braid or a wrapped end easier to take out. A braid needs about twice the hair for the same width, so what counts is how well each hair is held.
 for(const [hook,...others] of [straight,grip,smooth]){assert.ok(hook.kept>.97,`${hook.kept} of what was hooked in is left after a year`);for(const x of others){assert.ok(hook.each>1.8*x.each,`each hair holds ${1e3*hook.each} mN with a hook, ${1e3*x.each} mN without`);assert.ok(x.first>.85,`${x.what}: ${x.first} of the hairs are left after a month`);assert.ok(x.kept<hook.kept,`${x.what}: ${x.kept} of the hairs are left after a year`);// What is gone then did not fall out hair by hair: the joint gave way, and a part came off as a whole.
  assert.ok(x.kept>.7||x.tears>0,`${x.what}: ${x.kept} of the hairs are left after a year, and nothing came off`)}}
 for(const how of [0,1,2])for(const at of ['force','later'])assert.ok(grip[how][at]>straight[how][at]&&straight[how][at]>smooth[how][at],`${ways[how].name}, ${at}: ${[grip,straight,smooth].map(x=>x[how][at].toFixed(1))} N`)
 // Curly hair of the same kind as the loc holds by its own coils, however it was worked in. A braid of it holds on the first day by little more than one of straight hair does; a month later it has grown into the loc.
 for(const hair of [0,4])for(const how of [0,1,2]){const x=made(hair,how);assert.ok(x.force>straight[how].force,`${x.what}: ${x.force} N, straight hair ${straight[how].force} N`);assert.ok(x.set>2*straight[how].set,`${x.what}: ${x.set} N after a month, straight hair ${straight[how].set} N`)}
})
test('two years later an extension is still there, and only the own hair has grown',()=>{
 const list=[longer(200,{hair:2})],was=on(list,200),l=on(list,930),plain=on([],930);sound(l,'two years later');assert.ok(l.counts().added>.95*was.counts().added,`${l.counts().added} of ${was.counts().added}`)
 // Synthetic hair does not shrink in the wash. The loc above it is stretched a little by the weight of it.
 const more=long(l)-long(plain);assert.ok(more>140&&more<200,`${more} mm longer than without`);for(let k=0;k<l.holes;k++)assert.equal(l.clock.born[k],plain.clock.born[k]);for(let k=l.holes;k<l.count;k++)assert.equal(l.lengthOf(k),0)
})
test('days one by one, one long step and a loc that was saved in between are the same, also over the day of the act',()=>{
 for(const list of [[longer(75,{how:1})],[cut(70,10),{day:72,kind:'wash'},mend(75,{what:1}),{day:90,kind:'wash'}]]){
  const now=head(list);let step;for(let day=68;day<=100;day++)step=now(one,day);const full=asNow(head(list)(one,100));sameLoc(asNow(step),full,'day by day');assert.deepEqual(step.loc.worked,full.worked)
  const {care}=now(one,100).h,open=({given,loc})=>new Loc({...given,life:loc.life,care,state:structuredClone(loc.copy())}),opened=open(head(list)(one,80)).to(100);sameLoc(opened,full,'saved and opened');assert.deepEqual(opened.worked,full.worked)
  // The end that was cut off waits in the file as well.
  if(list.length>1){const again=open(head(list)(one,73));assert.deepEqual([again.off.day,again.off.mm],[70,10]);sameLoc(again.to(100),full,'saved while the end was off')}
 }
})
test('an end that was cut off comes back hair by hair, and the hair that stayed does not notice',()=>{
 const whole=on([],400),short=on([cut(400)],400),back=on([cut(400),mend(400,{what:1})],400);sound(back,'put back');assert.deepEqual([short.off.day,short.off.mm,short.off.torn],[400,40,false]);assert.equal(back.off,null)
 near(long(whole)-long(short),40,.06,'cut off');// Both ends lie side by side over what was asked for, but never over more than half of the piece that came off.
 near(long(back)-long(short),40-20,.15,'longer again by what does not lie side by side');near(long(on([cut(400),mend(400,{what:1,overlapMm:10})],400))-long(short),40-10,.15,'10 mm side by side');for(let k=0;k<back.holes;k++)assert.equal(back.lengthOf(k),short.lengthOf(k))
 // As much hair as was cut off: nothing was made, nothing is missing. Every one keeps the name of the hole that it grew in.
 const mm=sum(back.fallen.map((f,q)=>back.who[f.k]>=outside?back.mmOn(back.count+q,f.tip,f.root):0));near(mm,sum(Array.from(short.cutOff)),1e-9,'mm of hair came back');const grew=new Set(whole.who);for(let k=back.holes;k<back.count;k++)assert.ok(grew.has(back.grewIn(k)))
 assert.ok(bears(back,15,40)>15,`the joint bears ${bears(back,15,40)} N`);const later=on([cut(400),mend(430,{what:1,how:2})],800);sound(later,'a month later');assert.ok(later.counts().added>.95*later.worked[0].hairs)
})
test('only the end that came off last is kept: by scissors or by a tear, not by a flame',()=>{
 const first=on([cut(300,20),cut(400,30)],400);assert.deepEqual([first.off.day,first.off.mm],[400,30]);assert.deepEqual([...[on([cut(300,20),{day:400,kind:'singe',where}],400).off]].map(x=>[x.day,x.mm]),[[300,20]])
 // A strong pull tears off what the hair beyond the tear holds more than the hair before it. Hairs that stand in the skin slide out of that end, so the loc keeps its length and gets thin.
 const snag={day:400,kind:'snag',where,atMm:45,force:300},torn=on([snag],400),whole=on([],400);assert.ok(torn.off?.torn&&torn.off.day===400,'a strong pull tears it');assert.ok(torn.counts().grams<.8*whole.counts().grams);const again=on([snag,mend(401,{what:1})],401);sound(again,'torn and put back');assert.equal(again.off,null);assert.equal(again.counts().added,torn.lastEnd.fallenCount);near(again.counts().grams,whole.counts().grams,.01,'weight of the loc when its end is back')
 // What the clippers take is swept away.
 assert.equal(on([{day:400,kind:'shave',where,leftMm:20}],400).off,null)
})
test('a place that got thin during an illness becomes as thick as the loc beside it, and bears more',()=>{
 const ill={day:200,kind:'medicine',share:90,weeks:16},thin=on([ill],600),l=on([ill,mend(600)],600),[w]=l.worked,z=w.atMm,wide=x=>wideBetween(x,x.placeFromTip(z-5),x.placeFromTip(z+5)),beside=[z-35,z+25].map(a=>wideBetween(thin,thin.placeFromTip(a),thin.placeFromTip(a+10)))
 sound(l,'made stronger');assert.equal(w.why,null);near(long(l),long(thin),.02,'length');assert.ok(wide(thin)<.5*Math.min(...beside),`${wide(thin)} mm between ${beside}`);assert.ok(wide(l)>2*wide(thin)&&wide(l)<1.3*Math.max(...beside),`${wide(l)} mm between ${beside}`);assert.ok(bears(l,z-15,z+15)>1.5*bears(thin,z-15,z+15))
 // The same at a place that somebody names, and only there.
 const there=on([ill,mend(600,{atMm:z+4,mm:20})],600);near(there.worked[0].atMm,z+4,1e-9,'place');near(wideBetween(there,there.placeFromTip(10),there.placeFromTip(z-35)),wideBetween(thin,thin.placeFromTip(10),thin.placeFromTip(z-35)),.03,'width far away from it')
})
test('what cannot be done is told, and then nothing changes',()=>{
 const why=(list,day,more)=>{const l=asNow(head(list,more)(one,day));return l.worked.at(-1).why}
 assert.match(why([mend(400)],400),/No part of this loc is thinner/);assert.match(why([mend(400,{what:1})],400),/No end of this loc came off/);assert.match(why([mend(400,{atMm:400})],400),/can be worked on up to \d+ mm from its end/);assert.match(why([mend(400,{atMm:45,mm:10})],400)??'',/^$|not thinner there/)
 assert.match(why([cut(200,48),longer(200)],200),/^The loc is \d+ mm long\. Hair can be worked in from 18 mm on/);sameLoc(on([mend(400)],400),on([],400),'nothing was done')
 assert.throws(()=>head([{day:5,kind:'addhair',where:{region:'nape'}}]),/name/)
})
test('each half of a loc with an extension gets its share of it, and two locs with added hair can be made one',()=>{
 const list=[longer(200),{day:260,kind:'split',where}],whole=on(list,259),halves=[one,`${one}b`].map(id=>on(list,260,id)),n=halves.map(l=>l.counts().added);for(const [i,l] of halves.entries()){sound(l,`half ${i}`);near(long(l),long(whole),.05,`length of half ${i}`)}
 near(n[0],n[1],.15,'hairs of the two halves');assert.ok(sum(n)>=whole.counts().added,`${n} of ${whole.counts().added}`)
 const pair=[one,'R01.06'],joined=on([longer(200,{where:{locs:pair}}),{day:210,kind:'combine',where:{locs:pair}}],300);sound(joined,'combined');assert.ok(joined.one.length)
})
test('the simulator: the card, the list of hairs, tangles and root hairs know it; saved, opened, taken back',async()=>{
 const engine=await loadEngine();await insideFor(valuesOf(hairBase));const sim=new Simulation(engine,'pair').open({'hair.on':true,ageDays:200}),camera={center:[0,0,0],height:200,pitch:0,yaw:0},lines=c=>c.owners().map(h=>h.line),start=lines(sim),guide=()=>sim.strands.find(h=>h.id===one)
 sim.addEvent({kind:'addhair',where,mm:120});const card=sim.growthOf(one),h=guide(),s=sim.settings,count=card.holes;assert.ok(h.L>160,`guide of ${h.L} mm`);assert.equal(card.added,card.worked[0].hairs);assert.deepEqual(sim.takeNotices(),[])
 const rows=recordOf(h,s),bought=rows.filter(r=>r.state==='added');assert.equal(bought.length,card.added);assert.equal(new Set(bought.map(r=>`${r.id} ${r.generation}`)).size,bought.length);for(const r of bought){assert.match(r.id,/^L01\.06\/A\d{4}$/);assert.ok(r.hole>=count&&r.lengthMm>0&&r.cut&&r.born===null)}
 // Roots belong to holes. Hair from outside has none, and the scalp never hears of it.
 const g=rootHairs(h,s);assert.equal(g.userData.hairs,count);assert.equal(g.userData.force.length,count);assert.equal(grownTo(h,s).records.count,count)
 const file=JSON.parse(JSON.stringify(sim.snapshot({camera}))),copy=new Simulation(engine,'pair');copy.restore(file);assert.deepEqual(lines(copy),lines(sim));assert.deepEqual(copy.growthOf(one),card);sim.undo();assert.deepEqual(lines(sim),start);assert.equal(sim.growthOf(one).added,0)
 // An end that lies on the table can be put back until it is used or another one comes off.
 sim.addEvent({kind:'cut',where,fromTipMm:20});const {lastEnd}=sim.growthOf(one);assert.deepEqual([lastEnd.day,lastEnd.mm,lastEnd.torn],[200,20,false]);assert.ok(lastEnd.hairs>100);sim.addEvent({kind:'repair',where,what:1});assert.equal(sim.growthOf(one).lastEnd,null);const back=recordOf(guide(),sim.settings).filter(r=>r.state==='put back');assert.ok(back.length>.9*lastEnd.hairs&&back.length<=lastEnd.hairs)
})
test('an option that is said to count only for some choices changes nothing for the others',()=>{
 const ill={day:200,kind:'medicine',share:90,weeks:16},before={repair:[[ill,cut(600,30)],600],start:[[],30],split:[[],400,{force:20}],separate:[[],700,{force:8},{'hair.friction':3,'hair.separateBy':0,'hair.retwistEvery':0},'L03.05']},grown=new Map(),from=kind=>{const [list,day,also={},more={},id=one]=before[kind]??[[],100];if(!grown.has(kind))grown.set(kind,{x:head(list,more)(id,day),day,list,also,id});return grown.get(kind)}
 const same=(a,b)=>{try{sameLoc(a,b,'');return true}catch{return false}}
 for(const k of eventKinds)for(const o of k.options)if(o.only){
  const [[key,values]]=Object.entries(o.only),{x,day,list,also,id}=from(k.kind),choices=k.options.find(c=>c.key===key).options,others=o.options?o.options.map((_,i)=>i).filter(i=>i!==o.value):[o.min,o.max].filter(v=>v!==o.value),counts=[]
  // A loc that is split makes two, which only the whole head can do.
  const after=(v,value)=>{const e={day,kind:k.kind,where:{locs:[id]},...also,[key]:v,[o.key]:value};if(k.kind==='split')return on([...list,e],day);const l=asNow(x);l.happen(checkEvents([e])[0]);return l}
  for(let v=0;v<choices.length;v++){const usual=after(v,o.value),moved=others.some(value=>!same(usual,after(v,value)));if(moved)counts.push(v);if(!values.includes(v))assert.ok(!moved,`${k.label}: "${o.label}" also counts for "${choices[v]}"`)}
  assert.ok(counts.length,`${k.label}: "${o.label}" never counts`)
 }
})
test('the forms offer the hair and the ways that the engine has',()=>{
 const of=(kind,key)=>eventKinds.find(k=>k.kind===kind).options.find(o=>o.key===key).options.map(o=>o.label??o);for(const kind of ['addhair','repair']){assert.deepEqual(of(kind,'hair'),kinds.filter(k=>kind==='addhair'||!k.ripe).map(k=>k.name));assert.deepEqual(of(kind,'how'),ways.map(w=>w.name))}
})
