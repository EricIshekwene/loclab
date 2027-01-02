// node --test lab/hair/seen.test.mjs   Faults that somebody saw in films of the app. Each of them had passed all other tests, so each has its own here.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {Simulation} from '../simulation.js'
import {cuffs} from './beads.js'
import {hairGrams} from './bending.js'
import {fillOf,lookOf} from './drawing.js'
import {thickness} from './fibre.js'
import {insideFor} from './inside.js'
import {carrying} from './root-hairs.js'
import {hairBase,valuesOf} from './settings.js'
import {hairsOf,looseTips} from './shape.js'
import {summaryOf} from './summary.js'
import {books,checkTangles,head,sameLoc,usual} from './test-tools.mjs'

const {PI,abs,acos,atan2,floor,hypot,max,min}=Math,one='L01.06',where={locs:[one]},act=(kind,day,o={})=>({day,kind,where,...o}),block=await insideFor(valuesOf(usual)),sum=list=>list.reduce((a,b)=>a+b,0),middle=list=>list.sort((a,b)=>a-b)[list.length>>1]
/** Width of a loc [mm] at a height above the skin. */
const wideAt=(S,mm)=>{let i=S.n-1;while(i>0&&S.s[i]<mm)i--;return S.wide[i]}
const sound=(l,what)=>{assert.ok(books(l).far<.01,`${what}: ${books(l).far} mm are missing`);checkTangles(l,what)}
/** The loc on a day after these events, as `{loc, shape, h}`, with its books looked at. */
const after=(events,day=200,id=one)=>{const x=head(events)(id,day);sound(x.loc,`${events.map(e=>e.kind)} on day ${day}`);return x}

test('trimming cuts loose ends short, closing draws them in, a flame takes them off',()=>{
 const seen=(...a)=>{const {loc,shape}=after(...a),old=loc.placeFromSkin(22),tips=looseTips(shape).filter(t=>t.shows&&t.tip<old);return {loc,far:tips.map(t=>t.free),end:sum(tips.filter(t=>t.tip<shape.end+4).map(t=>t.free)),mm:loc.counts().length}}
 const plain=seen([]),trim=seen([act('trimfuzz',200,{mm:2})]),close=seen([act('closetip',200)]),burnt=seen([act('singe',200)]),long=x=>x.far.filter(mm=>mm>2.5).length
 // Hairs come loose again because what they were wound round was cut away, so the scissors go along until nothing longer is left.
 assert.ok(long(plain)>100,`only ${long(plain)} ends stood off before`);assert.equal(long(trim),0,`ends are longer than 2.5 mm after trimming to 2 mm, ${long(plain)} before`)
 assert.ok(close.end<.5*plain.end,`${close.end} mm of ends stand off the closed tip, ${plain.end} before`)
 assert.ok(burnt.mm<plain.mm-.5&&burnt.mm>plain.mm-6,`a flame made ${plain.mm} mm to ${burnt.mm}`);assert.ok(abs(trim.mm-plain.mm)<2.01,`trimming is no cut: ${plain.mm} to ${trim.mm} mm`);assert.ok(close.mm<plain.mm+.5)
 // What was drawn in stays in, until the end is cut off.
 assert.ok(seen([act('closetip',200)],230).end<.7*seen([],230).end);const cut=act('cut',210,{fromTipMm:15}),open=seen([cut],210).end;assert.ok(abs(seen([act('closetip',200),cut],210).end-open)<.25*open)
})
test('added hair shows its strands and never the dark inside between them, and straight hair ends straight',()=>{
 const turns=24,curly=ends(0,1).bend
 for(const [hair,how] of [[1,1],[1,2],[3,0]]){
  const {S,rows,reach,bend}=ends(hair,how),what=`hair ${hair}, way ${how}`,rings=400,fill=fillOf(S,rings,S.length,0)
  rows.forEach((z,r)=>{const dark=fill[Math.round(z/S.length*(rings-1))],least=min(...reach[r]);assert.ok(dark===0||dark<least,`${what}, ${z} mm from the skin: the dark inside reaches ${dark} mm, the hair in one direction only ${least}`)})
  assert.ok(bend<(how?.25:.5)*curly,`${what}: ends turn by ${bend} a mm, those of curly hair by ${curly}`)
 }
 function ends(hair,how){
  const {shape:S,loc}=after([act('addhair',200,{hair,how})]),rows=[S.length-40,S.length-70,S.length-100],reach=rows.map(()=>new Float64Array(turns)),bends=[]
  hairsOf(S,{block,every:.4,want:k=>k>=loc.holes},({points:p,count})=>{
   for(let j=0;j<count;j++)rows.forEach((z,r)=>{if(abs(p[3*j+2]-z)<.4){const a=floor((atan2(p[3*j+1],p[3*j])/(2*PI)+1)%1*turns);reach[r][a]=max(reach[r][a],hypot(p[3*j],p[3*j+1]))}})
   if(count<60||hypot(p[3*count-3],p[3*count-2])<.6*wideAt(S,p[3*count-1]))return;let turn=0,long=0;for(let j=count-6;j<count;j++){const u=[0,1,2].map(c=>p[3*j+c]-p[3*j-3+c]),v=[0,1,2].map(c=>p[3*j-3+c]-p[3*j-6+c]),l=hypot(...u)*hypot(...v);turn+=acos(min(1,max(-1,sum(u.map((x,c)=>x*v[c]))/l)));long+=hypot(...u)}
   bends.push(turn/long)
  })
  return {S,rows,reach,bend:middle(bends)}
 }
})
test('straight hair that is braided in looks like a braid, not like a brush, and the curls beside it stay curls',()=>{
 const share=(list,k)=>list.sort((a,b)=>a-b)[floor(k*(list.length-1))]
 for(const day of [200,228]){
  const {shape:S,loc}=after([act('addhair',200,{mm:60,hair:1,how:1})],day),bought={away:[],turn:[]},own={away:[],turn:[]},turns=[]
  // Photographs of braids: a strand is back where it was after about three and a half widths, also some weeks later.
  for(let i=0;i<S.n;i++){const end=S.length-(S.s[i]+S.s[i+1])/2;if(end>8&&end<36)turns.push(2*PI*(S.s[i]-S.s[i+1])/abs(S.phase[i+1]-S.phase[i])/S.rolled[i])}
  assert.ok(share(turns,0)>3&&share(turns,1)<4.5,`day ${day}: a turn takes ${share(turns,0)} to ${share(turns,1)} widths`)
  // The last 5 mm of every end that stands off by more than 1 mm: how far it leans away from the loc, and how much it turns on the way.
  hairsOf(S,{block,every:.5},({points:p,count,hole})=>{
   const i=count-1,z=p[3*i+2],end=S.length-z;if(count<20||end<3||end>50||hypot(p[3*i],p[3*i+1])<wideAt(S,z)/2+1)return
   const step=j=>[0,1,2].map(c=>p[3*j+c]-p[3*j-3+c]),to=hole<loc.holes?own:bought,d=[0,1,2].map(c=>p[3*i+c]-p[3*i-18+c]);let turn=0;for(let j=i-9;j<=i;j++){const a=step(j-1),b=step(j);turn+=acos(max(-1,min(1,sum(a.map((x,c)=>x*b[c]))/hypot(...a)/hypot(...b))))}
   to.away.push(180/PI*acos(min(1,abs(d[2])/hypot(...d))));to.turn.push(turn)
  })
  const what=`day ${day}, ${bought.turn.length} straight and ${own.turn.length} curly ends`;assert.ok(bought.turn.length>50&&own.turn.length>3,what)
  assert.ok(share(bought.away,.5)<45&&share(bought.away,.9)<60,`${what}: half of the straight ones lean by more than ${share(bought.away,.5)} degrees, a tenth by more than ${share(bought.away,.9)}`)
  assert.ok(share(bought.turn,.9)<.5,`${what}: the straight ones turn by ${share(bought.turn,.9)} rad`);assert.ok(share(own.turn,.5)>2,`${what}: the curly ones turn by ${share(own.turn,.5)} rad`)
 }
})
test('beads weigh what was asked, sit where they were put, hang the loc down, and are gone with the hair that they sat on',()=>{
 for(const grams of [.1,2,20,50])for(const half of [2,5]){const c=cuffs(grams,half),brass=8.5e-3*PI*(c.outer**2-c.inner**2)*c.long*c.count;assert.ok(abs(brass-grams)<1e-9*grams+1e-12,`${grams} g became ${brass} g`);assert.ok(c.inner<half&&c.outer>half&&c.long<=10.001)}
 const put=(grams,day,{then=[],...more}={})=>after([act('beads',195,{grams,atMm:20,forDays:0,...more}),...then],day),{loc,shape}=put(20,200)
 assert.ok(abs(sum([...loc.hung])*hairGrams-20)<1e-6)
 // A row of cuffs that is longer than the loc has room for beyond that place begins at its end.
 const at=sum(shape.beads.map(b=>b.at))/shape.beads.length,from=shape.length-at,half=(shape.beads.at(-1).at-shape.beads[0].at+shape.beads[0].long)/2;assert.ok(abs(from-max(20,half))<4,`the middle of the cuffs is ${from} mm from the end`)
 // No drawn hair goes through the metal.
 let most=0;hairsOf(shape,{block,every:.5},({points:p,count})=>{for(let j=0;j<count;j++)for(const b of shape.beads)if(abs(p[3*j+2]-b.at)<b.long/2-.2)most=max(most,hypot(p[3*j],p[3*j+1])-b.inner)});assert.ok(most<.01,`a hair reaches ${most} mm into the metal`)
 assert.equal(put(2,230,{forDays:20}).shape.beads.length,0,'they come off again');assert.equal(put(2,210,{then:[act('cut',205,{fromTipMm:40})]}).shape.beads.length,0,'they fall with the end that they sat on')
 const shaved=put(20,200,{then:[act('shave',200,{leftMm:10})]});assert.equal(shaved.loc.beads.size+shaved.shape.beads.length+sum([...shaved.loc.hung]),0,'clippers take them along');assert.ok(shaved.loc.counts().standing>700&&shaved.shape.length>2&&shaved.shape.length<11)
 // A cuff is squeezed on, so it stays on loose hair too, as long as hair of the scalp runs through it.
 const tuft=head([act('beads',1,{grams:50,atMm:10,forDays:0})],{'hair.start':5})(one,60);assert.ok(tuft.loc.beads.size===1&&!tuft.loc.off)
})
test('a loc falls off when nothing bears it any more, and hangs on where it was made one with its neighbour',()=>{
 const bald=act('bald',20,{share:100,months:6,backMonths:0}),heads=head([bald]),{h,loc}=heads(one,190),then=loc.counts();assert.ok(then.standing>3&&then.standing<60&&then.held>600&&!loc.off,`${then.standing} hairs bear ${then.held}`)
 const x=heads(one,230),l=x.loc,own=summaryOf(x.h,{...usual,ageDays:230});sound(l,'after it fell');assert.equal(l.counts().hairs,0);assert.ok(l.off.whole&&l.off.day>190&&l.off.day<=215,`it fell on day ${l.off.day}`)
 assert.ok(own.lastEnd.whole&&own.lastEnd.hairs>800&&own.lastEnd.mm>40);assert.deepEqual([own.length,own.width,own.grams,own.locked,own.half,own.loose,own.free],[0,0,0,0,0,0,0])
 for(const part of [own,own.root,own.reached,own.wear])for(const [key,value] of Object.entries(part))assert.ok(typeof value!=='number'||Number.isFinite(value),`${key} is ${value}`)
 assert.ok(x.shape.length>0&&x.shape.length<.5,`its guide is ${x.shape.length} mm long`)
 // One long step is the same as many, and nobody else loses a hair.
 sameLoc(head([bald])(one,230).loc,l,'in one step');const beside='R01.06';sameLoc(heads(beside,230).loc,head([])(beside,230).loc,'the loc beside it')
 // Hair that grows again begins anew.
 const again=head([{...bald,backMonths:1}])(one,420).loc.counts();assert.ok(again.standing>600&&again.length>5,JSON.stringify(again))
 const pair=head([{day:100,kind:'combine',where:{locs:[one,beside]},how:0},act('bald',120,{share:100,months:6,backMonths:0})])(one,500).loc;sound(pair,'on its neighbour');assert.equal(pair.counts().standing,0);assert.ok(!pair.off&&pair.counts().held>800,'it lost what its neighbour holds')
})
test('a repair, added hair or a split leaves the roots as the last retwist laid them',()=>{
 const care=act('retwist',195),plain=after([care]).shape,root=S=>[S.gathered,S.height,wideAt(S,1),wideAt(S,4)]
 for(const e of [act('addhair',198),act('repair',198,{atMm:60}),act('split',198)]){
  const S=after([care,e]).shape,was=root(plain),now=root(S),what=e.kind;assert.ok(abs(now[0]-was[0])<2.01,`${what}: gathered at ${now[0]}, before at ${was[0]}`)
  if(e.kind!=='split'){assert.ok(abs(now[1]-was[1])<.3,`${what}: the cone is ${now[1]} mm high, before ${was[1]}`);assert.ok(now[2]<1.1*was[2]&&now[3]<1.1*was[3],`${what}: ${now[2]} and ${now[3]} mm wide, before ${was[2]} and ${was[3]}`)}else assert.ok(now[2]<was[2]&&now[3]<was[3],`${what}: ${now[2]} mm wide`)
 }
})
test('an end that is put back adds its length, and what the loc has counted once is not counted again',()=>{
 for(const [mm,least] of [[20,7],[30,12],[37,25]]){
  const cut=act('cut',200,{fromTipMm:mm}),whole=after([],200).loc.counts().length,short=after([cut]).loc,back=after([cut,act('repair',200,{what:1})]).loc,more=back.counts().length-short.counts().length
  assert.ok(more>least&&more<mm+.01&&back.counts().length<whole+.01,`${mm} mm came off, ${more} mm came back`)
 }
 // What is left is too short to hold on to, and the loc says so.
 const stump=after([act('cut',200,{fromTipMm:42}),act('repair',200,{what:1})]).loc.worked.at(-1);assert.equal(stump.hairs,0);assert.match(stump.why,/mm long/)
 const torn=act('snag',200,{atMm:30,force:60}),a=after([torn]).loc,b=after([torn,act('repair',200,{what:1})]).loc;for(const name of ['combed','wornOff','torn','tears','slid','broke'])assert.ok(b.get(name)<=a.get(name)+1e-9,`${name}: ${a.get(name)} before, ${b.get(name)} after the end was put back`)
})
test('an interlock makes the root tight and narrow, and it widens evenly into the loc',()=>{
 const e=act('interlock',200),{loc,shape:S}=after([e]),body=middle([25,30,35,40].map(mm=>wideAt(S,mm)));let before=0
 for(let mm=1;mm<=25;mm+=2){const w=wideAt(S,mm);assert.ok(w<1.25*body,`${w} mm wide at ${mm} mm, the loc itself ${body}`);if(mm>3)assert.ok(w>before-1.6,`a neck behind a ball at ${mm} mm: ${before}, then ${w}`);before=w}
 assert.ok(wideAt(S,4)<.8*body,'the base is no narrower than the loc')
 // The squeeze on the way through the own root moves no hair.
 const rolled=after([act('retwist',200)]).loc.counts(),now=loc.counts();assert.equal(now.standing,rolled.standing);assert.ok(abs(now.held-rolled.held)<4&&abs(now.grams-rolled.grams)<.005)
})
test('clippers may leave nothing at all, and the rest of the head stays as it was',async()=>{
 await loadEngine();for(const leftMm of [0,1,10]){
  const sim=new Simulation(globalThis.LabEngine,'pair').open({...hairBase,'hair.on':true,ageDays:1});await insideFor(valuesOf(sim.settings));sim.setEvents([{id:1,...act('shave',60,{leftMm})}]);await sim.grow({ageDays:60});let n=0;while(sim.prepareNext())assert.ok(++n<1000)
  const [a,b]=sim.owners();assert.ok(a.L<leftMm+3.5&&b.L>20,`${a.id} ${a.L} mm, ${b.id} ${b.L} mm`);for(const h of sim.owners())assert.ok([...h.line.flat()].every(Number.isFinite))
  const list=sim.surfaceFor(sim.drawnFrom.find(x=>x.id===b.id));assert.ok(list.hole.length>100&&list.force.length===2*list.from.length&&list.rooted.some(x=>x),'the hand picks the real hairs on the surface')
 }
})
test('a hand can take a tuft that nothing holds yet and lets it go again, but no stubble',async()=>{
 await loadEngine();const take=async(more,day,events=[])=>{
  const sim=new Simulation(globalThis.LabEngine,'pair').open({...hairBase,'hair.on':true,...more,ageDays:0});await insideFor(valuesOf(sim.settings));sim.setEvents(events.map((e,k)=>({id:k+1,...e})));await sim.grow({ageDays:day});let n=0;while(sim.prepareNext())assert.ok(++n<1000)
  sim.play();for(let i=0;i<9;i++)sim.integrate();const h=sim.find(one),start=sim.hold({kind:'loc',id:one,index:Math.round(.6*(h.line.length-1))});return {sim,h,start}
 }
 // Started as loose hair, and combed out again: on that day no tangle holds any hair.
 for(const [more,day,events] of [[{'hair.start':5},0],[{},60,[act('combout',60,{minutes:240})]]]){
  const {sim,h,start}=await take(more,day,events),what=`day ${day}`,g=sim.shapeOf({...h,line:h.rest,_mat:h._mat,_start:h._start}),{lengths,force,freeMask}=g.userData,stand=lengths.filter(mm=>mm>0).length,held=lengths.filter((mm,k)=>mm>0&&!freeMask[k]).length
  assert.ok(start,what+': the hand got nothing');assert.ok(held<.2*stand,`${what}: ${held} of ${stand} hairs are held`);assert.equal(carrying(g).loose.filter((x,k)=>lengths[k]>0&&!x).length,max(held,Math.ceil(.5*stand)))
  // A single one of these hairs still comes out freely.
  assert.ok(force.every((f,k)=>!freeMask[k]||f===0));const at=start.slice();for(let i=1;i<=18;i++){sim.drag(at.map((v,c)=>v+h.n[c]*10*i/18));sim.integrate()}
  const {pullN,hairs}=sim.living.scalp.readings;assert.ok(pullN>0&&pullN<3&&hairs>.4*stand,`${what}: ${pullN} N at ${hairs} hairs`);sim.letGo();for(let i=0;i<270&&sim.playing;i++)sim.integrate();assert.ok(h.line.flat().every(Number.isFinite)&&sim.living.lost().length<9,`${what}: ${sim.living.lost().length} hairs came out`)
 }
 for(const day of [60,65]){const {sim,start}=await take({},day,[act('shave',60,{leftMm:1})]);assert.equal(start,null,'stubble was held');assert.match(sim.takeNotices().map(x=>x.text).join(),/long enough to hold/);for(let i=0;i<90;i++)sim.integrate();assert.ok(sim.playing)}
})
test('people get older: their hair grows slower, and a loc turns white from the root',()=>{
 const seen=(age,day=1461)=>{
  const {loc,shape,rows}=head([],{'hair.age':age})(one,day),near=[0,0],far=[0,0],values=loc.values;let standing=0,white=0
  hairsOf(shape,{block,every:2},x=>{
   const is=lookOf(x,loc,rows,usual,values).colour[0]>100,z=i=>x.points[3*i+2],mm=(z(0)+z(x.count-1))/2,part=mm<.25*shape.length?near:mm>.75*shape.length?far:null;if(part){part[0]+=is;part[1]++}
   if(x.standing){standing++;white+=is}
  })
  return {long:loc.counts().length,near:near[0]/near[1],far:far[0]/far[1],white:white/standing}
 }
 const [young,middle,old]=[30,60,90].map(a=>seen(a)),start=seen(60,0)
 assert.equal(young.white,0);assert.equal(old.white,1);assert.ok(old.long<.97*young.long&&old.long>.8*young.long,`locs of four years: ${young.long} mm at 30, ${old.long} mm at 90`)
 // Hair turns white when it is born, so the end of a loc keeps the colour of its time.
 assert.ok(start.white>.3&&start.white<.6,`${start.white} of the hair is white at 60`);assert.ok(middle.white>start.white+.05,`${middle.white} at 64, ${start.white} at 60`);assert.ok(middle.near>middle.far+.05,`${middle.near} near the skin, ${middle.far} at the end`)
})
test('an hour of sport a week does little to locs, a walk next to nothing, five hours a day a lot',()=>{
 const ids=[one,'R01.06','L03.05','R02.12'],locked=(events,more)=>{const at=head(events,more);return 100*sum(ids.map(id=>at(id,200).loc.counts().locked))/ids.length}
 const none=locked([],{'hair.sportHours':0}),walks=locked([{kind:'move',day:1,every:1,times:0,minutes:60,what:0}],{'hair.sportHours':0}),[hour,athlete]=[1,35].map(h=>locked([],{'hair.sportHours':h})),what=`${[none,walks,hour,athlete].map(x=>x.toFixed(1)).join(', ')} % locked without sport, with an hour of walking every day, with 1 and with 35 hours of running a week`
 // A loc of a few months weighs half a gram. It can't press like a big one, and its own weight bends it far less than a head that rolls over it.
 assert.ok(abs(walks-none)<4,what);assert.ok(hour>none-2&&hour<none+10,what);assert.ok(athlete>hour+10,what)
})
test('hair that gets thinner on the way to the end of its growth weighs what it looks like',()=>{
 const seen=thinning=>{
  const {loc,shape}=head([],{'hair.thinning':thinning})(one,365),v=loc.values,made=(x,i)=>x.cut+(x.count-1-i)*x.step,at=(x,i)=>thickness(v,made(x,i),made(x,i)*x.ageing)**2,root={young:[],old:[]};let drawn=0
  hairsOf(shape,{block,every:.5},x=>{let mm3=0;for(let i=0;i<x.count;i++)mm3+=(i&&i<x.count-1?1:.5)*at(x,i);drawn+=mm3*x.step*loc.area[x.hole];const age=made(x,0)*x.ageing;if(x.standing&&age<1&&made(x,0)>v.newHairMm)(age<.2?root.young:age>.8?root.old:[]).push(at(x,0))})
  return {drawn,books:sum(loc.volume),grams:loc.counts().grams,thinner:1-sum(root.old)/root.old.length/(sum(root.young)/root.young.length)}
 }
 const [none,some,much]=[0,.2,.5].map(seen)
 for(const x of [none,some,much])assert.ok(abs(x.drawn/x.books-1)<.01,`${x.drawn} mm3 are drawn, ${x.books} mm3 are in the books`)
 // The measured widths are those of hairs of any age. So young hairs get thicker and old ones thinner, and the loc as a whole changes little.
 assert.equal(none.thinner,0);assert.ok(some.thinner>.1&&some.thinner<.2,`${some.thinner}`);assert.ok(much.thinner>.3,`${much.thinner}`);assert.ok(much.grams<.995*none.grams&&much.grams>.9*none.grams,`${none.grams}, ${some.grams} and ${much.grams} g`)
})
