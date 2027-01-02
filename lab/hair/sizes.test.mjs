// How many locs, how wide and how long, and where on the head they stand: the whole range that was asked for.
import assert from 'node:assert/strict'
import test from 'node:test'
import {varied} from '../design.js'
import {loadEngine} from '../engine.js'
import {overlap,partition,sameLocs,unparted} from '../grid.js'
import {hairBase,patterns,settingOf,specs} from '../settings.js'
import {Simulation} from '../simulation.js'
import {keptAt,regionAt} from './areas.js'
import {checkEvents} from './events.js'
import {gridAt} from './parting.js'
import {valuesOf} from './settings.js'
import {alone} from './variables.js'
import {books,head,usual} from './test-tools.mjs'
const {PI,abs,cos,max,min,sin,sqrt}=Math

const engine=await loadEngine(),counts=(more,id,day)=>head([],more)(id,day).loc.counts(),parts=[[],['nape'],['left side','right side'],['left side','right side','back','nape'],['right side']],onTop={'hair.area':3}
/** Share of the scalp that a section has [rad2], and how much such sizes differ from each other: standard deviation against the mean. */
const size=({box:[u,,w,h]})=>abs(sin(u+abs(w)/2)-sin(u-abs(w)/2))*h,differ=list=>{const mean=list.reduce((a,b)=>a+b)/list.length;return sqrt(list.reduce((a,b)=>a+(b-mean)**2,0)/list.length)/mean}
/** Longest hair that stands in the skin [mm]. */
const longest=l=>{let mm=0;for(let k=0;k<l.holes;k++)if(!l.out[k]&&l.clock.generation[k]>=0&&l.clock.born[k]<=l.day)mm=max(mm,l.lengthOf(k));return mm}

test('from 5 to 800 locs in every parting, and from 2 to more than 40 mm wide',()=>{
 assert.deepEqual([settingOf('count').min,settingOf('count').max],[5,800])
 for(const pattern of patterns.keys())for(const count of [5,24,134,800]){const cells=partition({...usual,count,pattern});assert.equal(cells.length,count,`${patterns[pattern]}, ${count}`);assert.equal(new Set(cells.map(c=>c.id)).size,count,`${patterns[pattern]}, ${count}: names`)}
 const thin=counts({count:800},'L01.06',365),wide=counts({count:5,'hair.density':250,'scalp.hairWide':130,'scalp.hairThin':78},'L01.06',30)
 assert.ok(thin.width>1.5&&thin.width<2.2,`one of 800: ${thin.width.toFixed(2)} mm`);assert.ok(wide.width>40,`one of 5 with much thick hair: ${wide.width.toFixed(1)} mm`)
})

test('from 10 mm of coils to a loc of more than 1,500 mm that hangs and moves',async()=>{
 const short=counts({'hair.startMm':25},'L01.06',1);assert.ok(short.length>7&&short.length<11,`${short.length.toFixed(1)} mm`)
 // Nobody has hair of such a length at once whose hairs fall after a year and a half. So it takes hairs that grow fast for seven years, or a loc of decades, in which hair stays that has fallen long ago.
 const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,'hair.start':1,'hair.startMm':3000,'hair.growMonths':84,'hair.growthSpeed':480,ageDays:1}),[h]=sim.strands;assert.ok(sim.growthOf(h.id).length>1500,`${sim.growthOf(h.id).length.toFixed(0)} mm`)
 sim.play();for(let i=0;i<30;i++)sim.integrate();assert.ok(h.line.every(p=>p.every(Number.isFinite)));const tip=h.line.at(-1);assert.ok(tip[2]<-1100,`its end hangs at ${tip[2].toFixed(0)} mm`)
})

test('without parts the pieces of scalp are of very different size, fill the whole head, and are others on every head',()=>{
 const cut=(more={})=>partition({...usual,pattern:unparted,...more}),clean=partition(usual),free=cut();assert.ok(differ(free.map(size))>2.5*differ(clean.map(size))&&differ(free.map(size))>.35,`${differ(free.map(size)).toFixed(2)} against ${differ(clean.map(size)).toFixed(2)}`)
 for(const count of [5,24,134]){const cells=cut({count,seed:count});for(let i=0;i<count;i++)for(let j=0;j<i;j++)assert.ok(!overlap(cells[i],cells[j]),`${cells[i].id} lies over ${cells[j].id}`)
  // Every place with hair belongs to a section. At the sides the hair ends in a curve that the sections follow in steps.
  let inside=0,of=0;for(let u=-1.3;u<1.31;u+=.02)for(let v=-1;v<1.9;v+=.02){of++;inside+=cells.some(({box:[x,y,w,l]})=>abs(u-x)<=abs(w)/2+1e-9&&abs(v-y)<=l/2+1e-9)}assert.ok(inside/of>.97,`${count}: ${inside} of ${of}`)}
 assert.deepEqual(cut({seed:7}).map(c=>c.box),cut({seed:7}).map(c=>c.box));assert.notDeepEqual(cut({seed:7}).map(c=>c.box),cut({seed:8}).map(c=>c.box));assert.equal(sameLocs({...usual,pattern:unparted},{...usual,pattern:unparted,seed:8}),false);assert.equal(sameLocs(usual,{...usual,seed:8}),true)
 // A large piece grows a thick loc, a small one a thin one. On a day on which somebody gives up the parts it is the same.
 const ends=cells=>{const all=cells.toSorted((a,b)=>size(a)-size(b));return [all[7],all.at(-8)].map(c=>c.id)},wide=(of,cells,day)=>{const [a,b]=ends(cells).map(id=>of(id,day).loc.counts().width);return b/a}
 assert.ok(wide(head([],{pattern:unparted}),free,120)>1.6);const list=checkEvents([{kind:'newpart',day:60,count:134,pattern:5}]),later=gridAt(usual,list,61);assert.deepEqual(later.map(c=>c.box),free.map(c=>c.box));assert.ok(wide(head(list),later,250)>1.4)
})

test('locs on a part of the head only: clippers keep the rest short for years, and nothing that is done to locs reaches it',()=>{
 for(let area=0;area<5;area++){const s={...usual,'hair.area':area},v=valuesOf(s);for(const {id,box} of partition(s))assert.equal(keptAt(v,box),parts[area].includes(regionAt(box[0],box[1]))?3:0,`${area}: ${id}`)}
 const care=[{kind:'retwist',day:50},{kind:'beads',day:60,grams:2},{kind:'style',day:70,what:1,hours:100},{kind:'interlock',day:75},{kind:'wash',day:80}],of=head(care,onTop),plain=head(care)
 for(const day of [1,16,17,90,400,1100]){const {loc}=of('R05.02',day),c=loc.counts();assert.ok(longest(loc)<3+17*.6,`day ${day}: ${longest(loc).toFixed(1)} mm`);assert.ok(c.length<10&&c.length>.5,`day ${day}: ${c.length.toFixed(1)} mm high`);assert.ok(books(loc).far<1e-6,`day ${day}: books`)}
 const {loc:side}=of('R05.02',1100);assert.equal(side.past.retwists.length,0);assert.ok(side.past.washes.length>60);assert.equal(side.beads?.length??0,0);assert.ok(side.worked.every(w=>!['retwist','beads','style','interlock'].includes(w.kind)))
 // The locs on top are locs as on every head, and no hair grows over between them and what is kept short.
 assert.deepEqual(of('L01.06',400).loc.counts(),plain('L01.06',400).loc.counts());const s={...usual,...onTop},v=valuesOf(s),short=new Set(partition(s).filter(c=>keptAt(v,c.box)).map(c=>c.id));let edges=0
 for(const id of ['L02.05','R02.05','L03.03','L03.04','L02.06','R02.06']){if(short.has(id))continue;const beside=plain(id,300).loc.plot.ids,now=of(id,300).loc.plot.ids;assert.deepEqual(now,beside.filter(x=>!short.has(x)),id);edges+=now.length<beside.length}assert.ok(edges>0,'none of them stands at the edge')
 // Longer, and another choice.
 assert.ok(longest(head([],{'hair.area':1,'hair.restMm':13})('L01.15',300).loc)>12.9)
})

test('new parts, a split and a combined pair on a head with locs on top only',()=>{
 const list=checkEvents([{kind:'combine',day:80,where:{locs:['L01.06','R01.06']},how:0},{kind:'newpart',day:100,count:80},{kind:'split',day:150,where:{locs:['L01.04']}}]),of=head(list,onTop),s={...usual,...onTop},v=valuesOf(s),now=gridAt(s,list,200);assert.equal(now.length,81)
 const short=now.filter(c=>keptAt(v,c.box)),locs=now.filter(c=>!keptAt(v,c.box));assert.ok(short.length>20&&locs.length>20)
 for(const {id} of [short[0],short[short.length>>1],short.at(-1)]){const {loc}=of(id,200);assert.ok(longest(loc)<3+17*.6,`${id}: ${longest(loc).toFixed(1)} mm`);assert.ok(loc.counts().length<10,id)}
 // Where the new parts took in hair that had been short until then, it has grown for 100 days.
 for(const {id} of [locs[0],locs.at(-1),...now.filter(c=>c.id.startsWith('L01.04'))])assert.ok(of(id,200).loc.counts().length>20,`${id}: ${of(id,200).loc.counts().length.toFixed(1)} mm`)
})

test('the simulator counts the locs, refuses what would reach no loc, and saves, opens and undoes such a head',async()=>{
 const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:60}),cells=()=>sim.gridOf().length;assert.equal(sim.short,0)
 sim.set('hair.area',3);assert.equal(sim.short,72);assert.equal(cells(),134);assert.throws(()=>sim.addEvent({kind:'retwist',where:{locs:['R05.02']}}),/no loc/);assert.throws(()=>sim.addEvent({kind:'interlock',where:{region:'nape'}}),/no loc/);assert.equal(sim.events.length,0)
 sim.addEvent({kind:'retwist'});sim.addEvent({kind:'wash',where:{region:'nape'}});assert.equal(sim.events.length,2);sim.showPair(['R05.02','R05.03']);const side=sim.growthOf('R05.02');assert.equal(side.short,3);assert.ok(side.length<10);assert.equal(sim.growthOf('R05.03').short,3)
 const saved=JSON.parse(JSON.stringify(sim.snapshot({camera:{center:[0,0,0],height:200,pitch:0,yaw:0}}))),again=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:1});again.restore(saved);assert.equal(again.short,72);assert.deepEqual(again.growthOf('R05.02'),side)
 sim.undo();sim.undo();sim.undo();sim.undo();assert.equal(sim.short,0);assert.equal(sim.events.length,0)
})

test('who changes over to the older locs gets the nearest number of locs and parts, and is told',()=>{
 const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:1,count:300,pattern:unparted});assert.equal(sim.gridOf().length,300);sim.takeNotices()
 sim.set('hair.on',false);assert.equal(sim.settings.count,134);assert.ok(sim.settings.pattern<unparted);const said=sim.takeNotices().map(n=>n.text).join(' ');assert.match(said,/at most 134/);assert.match(said,/always stand in parts/);assert.equal(sim.short,0)
 assert.throws(()=>sim.set('count',300));sim.undo();assert.equal(sim.settings.count,300);assert.equal(sim.settings.pattern,unparted)
})

test('random people wear 5 to 800 locs, some on a part of the head or without parts, and who locks the number gets that many locs',()=>{
 const people=(locks,more={})=>Array.from({length:400},(_,i)=>varied({...usual,...more},new Set(locks),specs,i+1)),all=people([]),share=f=>all.filter(f).length/all.length,n=all.map(s=>s.count).sort((a,b)=>a-b)
 assert.ok(n[200]>95&&n[200]<125,`middle ${n[200]}`);assert.ok(n[20]<65&&n[380]>190,`${n[20]} to ${n[380]}`);assert.ok(n[0]>=5&&n.at(-1)<=800);assert.ok(share(s=>s['hair.area']>0)>.13&&share(s=>s['hair.area']>0)<.27,`${share(s=>s['hair.area']>0)}`)
 const left=all.filter(s=>s['hair.start']===alone);assert.ok(left.length>15);assert.ok(left.filter(s=>s.pattern===unparted).length/left.length>.5);assert.ok(all.every(s=>s.pattern!==unparted||s['hair.start']===alone))
 assert.ok(people(['count'],{count:120}).every(s=>s.count===120&&s['hair.area']===0));assert.ok(people(['count','hair.area'],{count:120,...onTop}).slice(0,20).every(s=>s['hair.area']===3))
})

test('hair that nobody has gathered stands above its own hole until tangles draw it into a loc, and so does what clippers leave',()=>{
 // Width of the hair half way up, against the width of a round loc on the same piece of scalp.
 const share=({shape,loc:{plot}})=>{const i=shape.s.findIndex((z,i)=>z>=shape.length/2&&shape.s[i+1]<shape.length/2);return shape.wide[i]/(2*sqrt(plot.width*plot.depth/PI))}
 const left=head([],{'hair.start':alone}),day=[1,30,200].map(d=>share(left('L01.06',d)));assert.ok(day[0]>.9,`day 1: ${day[0].toFixed(2)}`);assert.ok(day[1]<day[0]&&day[1]>day[2],day.map(x=>x.toFixed(2)).join());assert.ok(day[2]<.65,`day 200: ${day[2].toFixed(2)}`)
 const shaved=leftMm=>share(head([{kind:'shave',day:150,leftMm}])('L01.06',151));assert.ok(shaved(3)>.9,`3 mm: ${shaved(3).toFixed(2)}`);assert.ok(shaved(100)<.85,`100 mm, which reaches the middle of its section: ${shaved(100).toFixed(2)}`)
 assert.ok(share(head([])('L01.06',1))<.5,'a coil is no afro')
})
