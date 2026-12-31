// node --test lab/hair/care.test.mjs   Care on chosen days: what each event does to a loc, and that nothing else changes.
import assert from 'node:assert/strict'
import test from 'node:test'
import {partition} from '../grid.js'
import {careOf,until} from './care.js'
import {Clock,phases} from './clock.js'
import {checkEvents} from './events.js'
import {thickness} from './fibre.js'
import {Life,nightShare,washing} from './life.js'
import {Loc,mmBetween} from './loc.js'
import {usual} from './variables.js'

const count=300,run=Float64Array.from({length:count},(_,k)=>5*((k*.618)%1)),sections=[{id:'L01.06',box:[-.4,.4,.1,.1]},{id:'R01.06',box:[.4,.4,.1,.1]},{id:'L02.01',box:[-.1,1.35,.1,.1]}]
const make=(events=[],{id=1,seed=5,values=usual,...more}={})=>{const care=careOf(checkEvents(events),sections,()=>count).get('L01.06')??[];return new Loc({seed,id,values,count,run,care,...more})}
const lists=['hairs','hair','volume','tips','roots','tipTurns','rootTurns','holds','order','added','packing','contour','held'],same=(a,b,what)=>{assert.equal(a.size,b.size,what);for(const name of lists)for(let i=0;i<a.size;i++)assert.ok(Object.is(a[name][i],b[name][i]),`${what}: ${name} of piece ${i} is ${a[name][i]}, not ${b[name][i]}`);assert.deepEqual(a.fallen,b.fallen,what);assert.deepEqual(a.counts(),b.counts(),what)}
const root=(l,mm=10)=>{const p=l.body().filter(x=>x.place>l.skin-mm&&x.place<l.skin-2);return p.reduce((s,x)=>s+x.order,0)/p.length},total=(l,name)=>{let s=0;for(let i=0;i<l.size;i++)s+=l[name][i]*l.hair[i];return s}
const books=l=>{ // length of every hair of every hole, from the books of the clock and from the lists of the loc
 const c=l.clock,G=c.growth;let far=0,made=0;const held=new Float64Array(count);for(const f of l.fallen)held[f.k]+=(f.old?Math.max(0,Math.min(f.root,l.run[f.k])-f.tip):0)+f.speed*Math.max(0,f.root-Math.max(f.tip,f.born+l.run[f.k]))
 for(let k=0;k<count;k++){
  let ever=0;for(const h of c.life(k,l.day)){const from=h.generation===0&&l.first[k]>0?0:Math.max(0,h.born),to=Math.min(h.stops,l.day);ever+=(h.generation===0&&l.first[k]>0?l.first[k]:0)+h.speed*Math.max(0,G.at(Math.max(from,to))-G.at(from))}
  const r=l.run[k],tip=l.tipOf(k),top=l.rootOf(k),old=c.generation[k]===0&&l.first[k]>0,stands=!l.out[k]&&c.generation[k]>=0&&c.born[k]<=l.day?(old?Math.max(0,Math.min(r,top)-tip):0)+c.speed[k]*Math.max(0,top-Math.max(tip,old?r:0)):0
  far=Math.max(far,Math.abs(ever-stands-held[k]-l.gone[k]-l.cutOff[k]));made+=ever
 }
 return {far,made}
}
const day=100

test('an act on day D is done when the head is D days old, and never before',()=>{
 for(const e of [{kind:'wash'},{kind:'retwist'},{kind:'interlock'},{kind:'rain'},{kind:'cut',fromTipMm:15},{kind:'pluck',hairs:20},{kind:'shed',share:30}]){
  const plain=make(),with1=make([{day,...e}]);same(plain.to(day-1),with1.to(day-1),e.kind+', the day before');plain.to(day);with1.to(day);assert.notDeepEqual([...plain.order,...plain.hair,...plain.out,...plain.stops,...plain.contour],[...with1.order,...with1.hair,...with1.out,...with1.stops,...with1.contour],e.kind)
 }
})
test('day by day gives the same as one long step, also with ten acts on the way',()=>{
 const events=[{day:0,kind:'wash'},{day:12,kind:'rain',minutes:30},{day:40,kind:'retwist',how:2},{day:40,kind:'wash'},{day:41,kind:'sleep',cover:0,hours:10,side:0},{day:64,kind:'cut',fromTipMm:10},{day:90,kind:'pluck',hairs:25},{day:128,kind:'interlock'},{day:150,kind:'shed',share:25},{day:160,kind:'habits',washEvery:5,retwistEvery:0,retwistBy:0,nightCover:0}]
 const one=make(events).to(230),many=make(events);for(let d=1;d<=230;d++)many.to(d);same(one,many,'day by day');same(one,make(events,{same:make()}).to(230),'made from a copy of day 0')
 // A loc that is asked for more care later goes on from where it stands.
 const care=careOf(checkEvents(events),sections,()=>count).get('L01.06'),early=until(care,100),head=l=>l.filter(e=>e.head),half=new Loc({seed:5,id:1,values:usual,count,run,care:early}).to(100),on=half.with({care,life:new Life({seed:5,values:usual,care:head(care)})});same(on.to(230),one,'gone on from day 100');assert.equal(half.day,100)
})
test('acts of one day are done in the order of the list',()=>{
 const twistLast=make([{day,kind:'wash'},{day,kind:'retwist'}]).to(day),washLast=make([{day,kind:'retwist'},{day,kind:'wash'}]).to(day);assert.ok(root(twistLast)>.65&&root(washLast)<.5*root(twistLast),`${root(twistLast)} and ${root(washLast)}`)
})
test('an act takes the place of the same habit on that day, and the next one of the whole head is counted from it',()=>{
 const life=new Life({seed:5,values:usual}),first=life.before(400).washes[0],plain=make().to(first+1),asked=make([{day:first+1,kind:'wash',minutes:3,pressure:usual.washHand}]).to(first+1);assert.deepEqual(plain.past,asked.past);for(const name of ['holds','order','contour','packing'])assert.ok(Math.abs(total(asked,name)/total(plain,name)-1)<.005,`${name}: ${total(asked,name)} and ${total(plain,name)}`) // not the same to the last digit: the act comes after the other strokes of the day
 const moved=make([{day:20,kind:'wash'}]).to(80).past.washes;assert.equal(moved[0],20);assert.ok(moved[1]>20+7&&moved[1]<20+25,`next wash on day ${moved[1]}`)
 // A single loc that is washed on its own does not move the day of the whole head.
 const own=make([{day:20,kind:'wash',where:{locs:['L01.06']}}]).to(80).past.washes;assert.deepEqual(own.filter(d=>d!==20),make().to(80).past.washes)
})
test('a longer and harder wash moves more, conditioner lets more holds go, rain only opens a twist',()=>{
 const long=e=>make([{day,...e}]).to(day),holds=l=>total(l,'holds'),none=make().to(day),short=long({kind:'wash',minutes:1}),three=long({kind:'wash'}),ten=long({kind:'wash',minutes:10,pressure:10}),rain=long({kind:'rain',minutes:60})
 assert.ok(holds(short)>holds(none)&&holds(three)>holds(short)&&holds(ten)>holds(three),[none,short,three,ten].map(holds).join(' '))
 // The same strokes with less friction lose more of the holds that are there.
 const bound=make().to(600),lose=slick=>{const l=new Loc({seed:5,id:1,values:usual,count,run,from:bound});const before=holds(l);for(let i=0;i<20;i++)l.act({wet:1,slick,strokes:washing(usual)});return holds(l)-before};assert.ok(lose(.71)<lose(1),`${lose(.71)} and ${lose(1)}`)
 assert.ok(Math.abs(holds(rain)/holds(none)-1)<1e-9);const twisted=make([{day,kind:'retwist'}]).to(day),wet=make([{day,kind:'retwist'},{day,kind:'rain',minutes:60}]).to(day),drizzle=make([{day,kind:'retwist'},{day,kind:'rain',minutes:2}]).to(day);assert.ok(root(wet)<.5*root(twisted)&&root(drizzle)<root(twisted)&&root(drizzle)>root(wet))
})
test('an interlock stays in the wash where a palm roll opens, on the same head',()=>{
 const kept=kind=>{const l=make([{day,kind},{day:day+1,kind:'wash'}],{values:{...usual,retwistEvery:0}}).to(day),a=root(l);l.to(day+1);return root(l)/a};assert.ok(kept('interlock')>.75,`interlock ${kept('interlock')}`);assert.ok(kept('retwist')<.5,`palm roll ${kept('retwist')}`)
})
test('a night on cotton moves more than one in a bonnet; the side that is lain on gets most of it',()=>{
 const night=(cover,more={})=>total(make([...Array(30).keys()].map(i=>({day:day-i,kind:'sleep',cover,...more}))).to(day),'holds'),cotton=night(0),satin=night(1),bonnet=night(2);assert.ok(cotton>satin&&satin>bonnet,`${cotton} ${satin} ${bonnet}`);assert.ok(night(0,{hours:12})>cotton&&night(0,{hours:3})<cotton)
 const v=usual,left=[-1,0,0],right=[1,0,0],back=[0,1,0];assert.ok(nightShare(left,v,0)>.8&&nightShare(right,v,0)<.1&&nightShare(right,v,1)>.8&&nightShare(back,v,2)>.8);assert.equal(nightShare(left,v),nightShare(right,v));assert.equal(nightShare(left,v,4),nightShare(left,v))
})
test('a cut takes so many millimetres off the end, leaves blunt ends, and every hair is accounted for',()=>{
 for(const mm of [5,20,1000])for(const at of [0,day,400]){
  const plain=make().to(at),l=make([{day:at,kind:'cut',fromTipMm:mm}]).to(at),x=plain.placeFromTip(mm);for(let i=0;i<l.size&&l.at(i)+2<=x;i++)assert.equal(l.hair[i],0);for(let k=0;k<count;k++)if(!l.out[k])assert.ok(l.tipOf(k)>=Math.min(x,l.rootOf(k)));for(const f of l.fallen)assert.ok(f.tip>=x)
  for(let i=0;i<l.size;i++)if(l.at(i)>x+1e-9)assert.equal(l.hair[i],plain.hair[i]);l.to(at+150);const {far,made}=books(l);assert.ok(far<.01,`${mm} mm on day ${at}: a hole misses ${far} mm of ${made}`)
 }
 const {far}=books(make([{day:30,kind:'cut',fromTipMm:12},{day:90,kind:'pluck',hairs:60},{day:200,kind:'cut',fromTipMm:8},{day:201,kind:'shed',share:50}]).to(1200));assert.ok(far<.01,`${far} mm`)
})
test('hairs that are pulled out leave empty holes, stay in the loc where something holds them, and come back by their clock',()=>{
 const plain=make().to(400),l=make([{day:400,kind:'pluck',hairs:40,where:{locs:['L01.06']}}]).to(400);assert.equal(l.counts().standing,plain.counts().standing-40);assert.equal(l.counts().held+l.lost,plain.counts().held+plain.lost+40)
 const gone=[];for(let k=0;k<count;k++)if(!plain.out[k]&&l.out[k])gone.push(k);assert.equal(gone.length,40);for(const k of gone)assert.equal(l.clock.phase(k),phases.empty)
 l.to(400+129);const back=gone.filter(k=>l.clock.generation[k]>plain.clock.generation[k]).length;assert.ok(back>=30&&back<=40,`${back} of 40 are back after 129 days, 9 of 10 are expected`)
 const named=make().to(50);named.happen({kind:'pluck',holes:[7,8]});assert.ok(named.out[7]&&named.out[8]);assert.equal(named.counts().standing,make().to(50).counts().standing-[7,8].filter(k=>!make().to(50).out[k]).length)
})
test('a hair that breaks leaves the asked length on the scalp and grows on; what comes away is chosen, and nothing gets lost in the books',()=>{
 const at=400,plain=make().to(at),holes=[];for(let k=0;k<count&&holes.length<24;k++)if(plain.lengthOf(k)>30&&plain.clock.phase(k)===phases.growing&&plain.clock.stops[k]>at+40)holes.push(k)
 const leftMm=holes.map((_,i)=>i%4?1.5*i:0),snap=more=>make([{day:at,kind:'snap',holes,leftMm,where:{locs:['L01.06']},...more}]).to(at),pieces=l=>l.fallen.filter(f=>f.broken),before=holes.map(k=>plain.lengthOf(k))
 for(const away of [0,1,2]){
  const l=snap({away}),long=k=>pieces(l).filter(f=>f.k===k).reduce((s,f)=>s+mmBetween(f.tip,f.root,f.speed,f.old,l.run[k]),0);holes.forEach((k,i)=>assert.ok(Math.abs(l.lengthOf(k)-leftMm[i])<1e-9,`hole ${k}: ${l.lengthOf(k)}, asked for ${leftMm[i]}`))
  assert.equal(l.counts().standing,plain.counts().standing);assert.equal(l.lost,plain.lost,'a broken end is no lost hair');for(let k=0;k<count;k++)if(!holes.includes(k))assert.equal(l.lengthOf(k),plain.lengthOf(k))
  if(away===1)assert.equal(pieces(l).length,0);else holes.forEach((k,i)=>{const part=long(k);if(part)assert.ok(Math.abs(part-before[i]+leftMm[i])<1e-9);else assert.equal(away,0)})
  if(away===2){assert.equal(pieces(l).length,holes.length);assert.deepEqual(pieces(l).filter(f=>!f.loose).map(f=>f.k).sort(),pieces(snap({away:0})).map(f=>f.k).sort(),'the loc holds the same ones')}
  l.to(at+40);holes.forEach((k,i)=>assert.ok(Math.abs(l.lengthOf(k)-leftMm[i]-l.clock.speed[k]*(l.clock.growth.at(at+40)-l.clock.growth.at(at)))<1e-9,'grows on'));if(away)assert.ok(pieces(l).every(f=>!f.loose));l.to(at+500);const {far}=books(l);assert.ok(far<.01,`a hole misses ${far} mm`)
 }
 // The same for hairs that are pulled out by name.
 const out=away=>make([{day:at,kind:'pluck',holes,away,where:{locs:['L01.06']}}]).to(at),mine=l=>l.fallen.filter(f=>holes.includes(f.k)&&!plain.fallen.some(p=>p.k===f.k&&p.gen===f.gen));assert.equal(mine(out(1)).length,0);assert.equal(mine(out(2)).length,holes.length);assert.ok(mine(out(0)).length<=holes.length)
 // A young loc holds only some of its hairs, an old one nearly all.
 const share=day=>{const l=make([{day,kind:'pluck',hairs:100,where:{locs:['L01.06']}}]).to(day),p=make().to(day);return (l.counts().held-p.counts().held)/100};assert.equal(share(0),0);assert.ok(share(20)>0&&share(20)<share(400)&&share(400)>.8,`${share(20)} on day 20, ${share(400)} on day 400`)
 for(const l of [out(0),out(1),out(2)]){assert.equal(l.counts().standing,plain.counts().standing-holes.length);assert.ok(books(l.to(at+300)).far<.01)}
})
test('the books of every piece of the loc are the sum of its hairs, in length and in volume, also where hair was cut, pulled out or broken',()=>{
 const events=[{day:20,kind:'cut',fromTipMm:6},{day:50,kind:'pluck',hairs:40},{day:90,kind:'snap',hairs:30,leftMm:12,away:2},{day:130,kind:'cut',fromTipMm:14},{day:131,kind:'shed',share:20}],fine=.05
 for(const long of [40,151])for(const at of [0,19,20,50,90,129,130,260,600]){
  const l=make(events,{values:{...usual,startMm:long}}).to(at),c=l.clock,mm=new Float64Array(l.size),mm3=new Float64Array(l.size)
  // From place to place along one hair; on day 0 the hair below `run` counts as it is, above it a place is `speed` mm of hair. Its thickness goes by the way from the tip it was born with.
  const add=(k,tip,root,speed,old,born)=>{const r=l.run[k],had=l.first[k],thin=!old||had>=(c.life(k,0).at(-1)?.generation===0?made0[k]:0)-1e-9;for(let x=tip;x<root-1e-12;){const edge=(Math.floor(x/2+1e-12)+1)*2,to=Math.min(root,edge,old&&x<r?r:Infinity,x+fine),s=old&&x<r?1:speed,m=(x+to)/2,from=old?had+(m<r?m-r:speed*(m-r)):speed*(m-born-r),i=Math.floor(m/2)-l.at(0)/2;mm[i]+=s*(to-x);mm3[i]+=s*(to-x)*l.area[k]*(thin?thickness(usual,from,0)**2:1);x=to}}
  const made0=(()=>{const c0=make([],{values:{...usual,startMm:long}}).clock;return Float64Array.from({length:count},(_,k)=>c0.made(k))})()
  for(let k=0;k<count;k++)if(l.lengthOf(k)>0){const old=c.generation[k]===0&&l.first[k]>0&&c.born[k]<0;add(k,l.tipOf(k),l.rootOf(k),c.speed[k],old,Math.max(0,l.bornAt[k]))}
  for(const f of l.fallen)add(f.k,f.tip,f.root,f.speed,f.old,f.born)
  let far=0,wide=0;for(let i=0;i<l.size;i++){far=Math.max(far,Math.abs(mm[i]-l.hair[i]));wide=Math.max(wide,Math.abs(mm3[i]-l.volume[i]));assert.ok(l.volume[i]>-1e-9,`day ${at}: ${l.volume[i]} mm3 in piece ${i}`)}
  assert.ok(far<1e-6,`day ${at}: ${far} mm of hair are missing in a piece`);assert.ok(wide<1e-4,`day ${at}: ${wide} mm3 are missing in a piece`)
 }
})
test('hairs that break by chance: as many as asked for, only those that are long enough, and the same ones on every computer',()=>{
 const plain=make().to(200),l=make([{day:200,kind:'snap',hairs:50,leftMm:12,where:{locs:['L01.06']}}]).to(200),short=[];for(let k=0;k<count;k++)if(l.lengthOf(k)!==plain.lengthOf(k)){assert.ok(Math.abs(l.lengthOf(k)-12)<1e-9);short.push(k)}assert.equal(short.length,50);same(l,make([{day:200,kind:'snap',hairs:50,leftMm:12,where:{locs:['L01.06']}}]).to(200),'again')
 const all=make([{day:200,kind:'snap',hairs:5000,leftMm:12}]).to(200);for(let k=0;k<count;k++)assert.ok(all.lengthOf(k)<=12+1e-9);assert.throws(()=>checkEvents([{day:1,kind:'snap',holes:[3],leftMm:[1,2],where:{locs:['L01.06']}}]),/one length for each hair/);assert.throws(()=>checkEvents([{day:1,kind:'pluck',holes:[3,3],where:{locs:['L01.06']}}]),/each once/);assert.throws(()=>checkEvents([{day:1,kind:'pluck',holes:[3]}]),/one loc at a time/)
})
test('sudden shedding falls two to three months later; after a birth three points more rest at four months',()=>{
 const l=make([{day,kind:'shed',share:40}]).to(day),plain=make().to(day),hit=[];for(let k=0;k<count;k++)if(l.stops[k]===day&&plain.stops[k]>day)hit.push(k);assert.ok(hit.length>.3*plain.counts().growing&&hit.length<.5*plain.counts().growing,`${hit.length} of ${plain.counts().growing}`)
 const born=hit.map(k=>l.clock.generation[k]),fallen=d=>{l.to(d);return hit.filter((k,i)=>l.out[k]||l.clock.generation[k]>born[i]).length/hit.length};assert.ok(fallen(day+20)<.05);assert.ok(fallen(day+60)<.45);assert.ok(fallen(day+105)>.55);assert.ok(fallen(day+200)>.95)
 const n=30000,clock=events=>{const c=new Clock({seed:3,values:{...usual,season:0},count:n}).to(day);for(const e of events)c.happen(e);c.to(day+121);let rest=0,all=0;for(let k=0;k<n;k++){const p=c.phase(k);if(p===phases.empty)continue;all++;if(p!==phases.growing)rest++}return 100*rest/all},more=clock([{kind:'childbirth',share:3,id:1}])-clock([]);assert.ok(more>2.4&&more<3.6,`${more} points more`)
})
test('habits can change on a day: from then on the head lives by the new ones',()=>{
 const l=make([{day:200,kind:'habits',washEvery:7,retwistEvery:0,retwistBy:0,nightCover:0}]).to(600),{washes,retwists}=l.past,later=washes.filter(d=>d>210);assert.ok(retwists.every(d=>d<=200)&&retwists.length>3);assert.ok(later.length>45&&later.length<70,`${later.length} washes in 390 days`);assert.deepEqual(washes.filter(d=>d<=200),make().to(200).past.washes)
 assert.equal(l.life.at(199).nightCover,usual.nightCover);assert.equal(l.life.at(200).nightCover,0)
 const again=make([{day:200,kind:'habits',washEvery:14,retwistEvery:5,retwistBy:2,nightCover:1}],{values:{...usual,retwistEvery:0}}).to(330).past.retwists;assert.equal(again[0],201);assert.ok(again.length>=4)
})
test('events reach the locs they name: the whole head, a part of it, or single ones',()=>{
 const holes=h=>({'L01.06':500,'R01.06':300,'L02.01':200})[h.id],give=e=>careOf(checkEvents([e]),sections,holes),names=m=>[...m.keys()]
 assert.deepEqual(names(give({day:3,kind:'wash'})),['L01.06','R01.06','L02.01']);assert.equal(give({day:3,kind:'wash'}).get('L01.06')[0].head,true);assert.deepEqual(names(give({day:3,kind:'cut',where:{region:'back'}})),['L02.01']);assert.equal(give({day:3,kind:'cut',where:{region:'back'}}).get('L02.01')[0].head,undefined)
 assert.deepEqual(names(give({day:3,kind:'cut',where:{locs:['R01.06']}})),['R01.06']);assert.throws(()=>give({day:3,kind:'cut',where:{locs:['X9']}}),/no loc called "X9"/)
 // The left side is that of the locs whose names begin with L, as in the interface, and a night on the left side lies on them.
 const grid=partition({count:134,pattern:0});for(const [letter,region] of [['L','left side'],['R','right side']]){const of=[...careOf(checkEvents([{day:3,kind:'cut',where:{region}}]),grid,()=>1).keys()];assert.ok(of.length>5&&of.every(id=>id.startsWith(letter)),`${region}: ${of}`)}
 const [u,v]=grid.find(h=>h.id==='L05.03').box,out=[Math.sin(u),Math.sin(v)*Math.cos(u),Math.cos(v)*Math.cos(u)];assert.ok(nightShare(out,usual,0)>.5&&nightShare(out,usual,1)<.2);assert.equal(careOf([],sections,holes).size,0);assert.equal(give({day:3,kind:'cutloose'}).size,0)
 for(const hairs of [1,7,100,5000]){const m=give({day:3,kind:'pluck',hairs});assert.equal([...m.values()].reduce((s,[e])=>s+e.hairs,0),Math.min(hairs,1000))}
})
