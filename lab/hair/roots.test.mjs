// node --test lab/hair/roots.test.mjs   Hairs that cross a part, and what a hand does to them.
import assert from 'node:assert/strict'
import test from 'node:test'
import {partition} from '../grid.js'
import {careOf} from './care.js'
import {checkEvents} from './events.js'
import {laws} from './laws.js'
import {Life} from './life.js'
import {Loc} from './loc.js'
import {wetSnapShare} from '../scalp/strand.js'
import {between,breaks,crossing,giveOf,gripsOf,plotOf,reach,slide,slides,tools} from './roots.js'
import {books,checkTangles,sameLoc} from './test-tools.mjs'
import {usual} from './variables.js'
const {abs,floor,hypot,max,min}=Math

// A row of flat, square sections of 14 mm with as many hairs per cm2 as a real head: A0, A1, A2 from left to right. A radian is 100 mm here.
// They stand at the side of the back of the head, which carries about as much of the night as the average place. At the top hardly anything rubs, and roots there join much later.
const normal=[-.32,.67,.67]
const count=420,side=.14,mm=100*side,boxes=[0,1,2].map(i=>({id:'A'+i,box:[i*side,0,side,side]})),dice=n=>{let a=n*2654435761>>>0;return ()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
const section=i=>{const r=dice(77+i),[u0]=boxes[i].box,u=Float64Array.from({length:count},()=>u0+(r()-.5)*side),v=Float64Array.from({length:count},()=>(r()-.5)*side),position=new Float64Array(3*count);for(let k=0;k<count;k++){position[3*k]=100*u[k];position[3*k+1]=100*v[k]}
 return {u,v,position,count,run:Float64Array.from({length:count},(_,k)=>max(0,hypot(100*(u[k]-u0),100*v[k])-3.5)),plot:plotOf({u,v,position,count},boxes[i].box,boxes.filter((_,j)=>abs(i-j)===1))}},all=[0,1,2].map(section)
const care=(events,i)=>events?careOf(checkEvents(events),boxes,()=>count).get('A'+i)??[]:[]
const make=(i=1,{events,seed=5,values={},alone=false,more={},...rest}={})=>{const v={...usual,retwistEvery:0,washEvery:7,separateBy:0,...values},list=care(events,i);return new Loc({seed,id:i,values:v,count,run:all[i].run,who:Int32Array.from({length:count},(_,k)=>1000*i+k),plot:alone?{...all[i].plot,ids:[],sides:[]}:all[i].plot,care:list,laws:{...laws,...more},normal,...rest})}
const same=(a,b,what)=>{sameLoc(a,b,what);assert.deepEqual(crossing(a),crossing(b),what)}
const pair=(o={},day)=>{const [A,B]=[0,1].map(i=>make(i,o).to(day));return {A,B,...between(A,B,'A0','A1')}}

test('the plan of a section: every hole at its place, every neighbour behind its border, every hole in one cell',()=>{
 const {plot,u,v}=all[1];assert.deepEqual(plot.ids,['A0','A2']);assert.ok(abs(plot.width-mm)<1e-9&&abs(plot.depth-mm)<1e-9);assert.deepEqual(plot.sides.map(s=>s[0]),[0,1]);for(const [,from,to,long] of plot.sides)assert.ok(abs(from+mm/2)<1e-9&&abs(to-mm/2)<1e-9&&abs(long-mm)<1e-9);for(const list of plot.stretch)assert.ok(list.every(x=>abs(x-1)<1e-9))
 for(let k=0;k<count;k++)assert.ok(abs(plot.x[k]-100*(u[k]-side))<1e-9&&abs(plot.y[k]-100*v[k])<1e-9)
 const [n,most]=plot.cells,start=plot.cells.subarray(2,3+n*n),list=plot.cells.subarray(3+n*n);assert.deepEqual([...list].sort((a,b)=>a-b),Array.from({length:count},(_,k)=>k));let largest=0
 for(let c=0;c<n*n;c++){largest=max(largest,start[c+1]-start[c]);for(let e=start[c];e<start[c+1];e++){const k=list[e];assert.equal(c,n*min(n-1,Math.floor((plot.y[k]/mm+.5)*n))+min(n-1,Math.floor((plot.x[k]/mm+.5)*n)))}}assert.equal(largest,most)
})
test('a partner comes from the surroundings of a hole, fewer with the distance, and across a border as often as on this side of it',()=>{
 // Tangles in hair that nobody has gathered and that stands over its own holes: how far away the partner stands, and on which side of the border. A root end finds partners further away than a tip.
 const far={tip:[],root:[],hook:[]},mirrored=[0,0];for(let seed=1;seed<=12;seed++){
  const l=make(1,{seed,values:{separateBy:0}}).to(120),{x,y}=l.plot
  for(let j=0;j<l.tangles;j++){const t=l.tangle(j),a=l.hairAt(t.a),b=l.hairAt(t.b),i=floor((t.place-l.at(0))/2);if(t.place<l.run[a.k]||l.packing[i]>.07)continue;if(t.to<0)far[t.kind].push(hypot(x[a.k]-x[b.k],y[a.k]-y[b.k]));if(mm/2-abs(x[a.k])<.6)mirrored[t.to>=0?1:0]++}
 }
 // In the plane the distance r has the weight r e^(-r / reach): half of the partners stand within 1.68 times the reach. The hair has drawn itself together a little, so the same reach takes in holes that stand further away.
 const half={};for(const [kind,name,least] of [['tip','tips',60],['hook','hooks',60],['root','roots',5]]){const list=far[kind].sort((a,b)=>a-b),h=half[kind]=list[list.length>>1];assert.ok(list.length>=least,`${list.length} ${kind}`);assert.ok(h>1.68*reach[name]*.85&&h<1.68*reach[name]*1.7,`${kind}: half of ${list.length} within ${h} mm`)}assert.ok(half.root>half.tip)
 const over=mirrored[1]/(mirrored[0]+mirrored[1]);assert.ok(over>.2&&over<.6,`${mirrored[1]} of ${mirrored[0]+mirrored[1]} at the border reach over it`)
})
test('on a real head both sides of a part know each other',async()=>{
 const {loadEngine}=await import('../engine.js'),{Simulation}=await import('../simulation.js'),{hairBase}=await import('../settings.js'),{sectionOf,holesIn}=await import('./grown.js')
 const sim=new Simulation(await loadEngine(),'pair').open({...hairBase,'hair.on':true,ageDays:1}),s=sim.settings,grid=partition(s);let pairs=0
 for(const h of grid.filter((_,i)=>i%9===0)){const {plot}=sectionOf(h,s,holesIn(h,s)).given;assert.ok(plot.ids.length>=2&&plot.ids.length<=9,h.id);for(const [to,id] of plot.ids.entries()){
  const g=grid.find(x=>x.id===id),other=sectionOf(g,s,holesIn(g,s)).given.plot,[mine,from,end,long]=plot.sides[to],[its,,,same]=other.sides[other.ids.indexOf(h.id)]??[];assert.ok(other.ids.includes(h.id),`${h.id} and ${id}`);assert.equal(mine^1,its,`${h.id} and ${id} do not lie opposite each other`);assert.ok(end>from&&abs(long-same)<.06*long+.2,`${h.id} and ${id}: a border of ${long} and ${same} mm`);pairs++
 }}
 assert.ok(pairs>40)
})
test('hairs that cross to a neighbour change little in the loc itself: each one has a partner from there in its place',()=>{
 const sum=(l,name)=>{let s=0;for(let i=0;i<l.size;i++)s+=l[name][i]*l.hair[i];return s};for(const day of [90,400]){let a=0,b=0;for(let seed=1;seed<=4;seed++){const with1=make(1,{seed}).to(day),without=make(1,{seed,alone:true}).to(day);a+=sum(with1,'holds');b+=sum(without,'holds');assert.deepEqual(with1.hairs.slice(0,20),without.hairs.slice(0,20))}assert.ok(abs(a/b-1)<.04,`day ${day}: ${a} holds with neighbours, ${b} without`)}
})
test('two locs that nobody separates grow together, first single hairs, later so that a hand cannot pass',()=>{
 let early=0,late=0;for(let seed=1;seed<=6;seed++){const a=pair({seed},40),b=pair({seed},500);early=max(early,a.root);late+=b.root>=1;assert.ok(b.hairs.length>a.hairs.length,`seed ${seed}`);assert.ok(b.joinedMm<=max(...[b.A,b.B].map(l=>l.body().filter(p=>p.place>=0).reduce((s,p)=>s+p.long,0)))+1e-6,'joined over more than has grown')}
 assert.ok(early<1,`${early} N after 40 days`);assert.ok(late>=4,`${late} of 6 joined after 500 days`)
})
test('the parts of a crossing hair add up to its length, and each hair is there once',()=>{
 const kinds={young:0,fallen:0,over:0,hooked:0};let held=0;for(let seed=1;seed<=6;seed++){
  const l=make(1,{seed}).to(600),list=crossing(l),seen=new Set();assert.ok(list.length>10,`seed ${seed}: ${list.length} hairs`)
  for(const x of list){
   // Once for each neighbour that it is tangled with.
   const key=`${x.hair} ${x.to}`;assert.ok(!seen.has(key),key);seen.add(key);kinds[x.kind]++;const stands=x.q<0
   const long=stands?l.lengthOf(x.hole):l.mmOn(x.hair,-1e9,1e9);assert.ok(abs(x.between+x.hidden+x.own-long)<1e-3,`${x.kind}: ${x.between} + ${x.hidden} + ${x.own} mm, not ${long}`)
   assert.ok(x.between>=0&&x.hidden>=0&&x.own>=0&&x.here>=0&&x.there>=0&&x.height>=0&&x.force>0&&x.ownForce>=0&&x.strength>0);assert.equal(x.who,l.who[x.hole]);assert.equal(x.turns>0,x.kind!=='hooked');assert.ok(x.turns+x.hooks>0)
   if(x.kind==='young')assert.ok(stands);if(x.kind==='fallen'||x.kind==='over')assert.ok(!stands);if(x.skin)assert.ok(stands&&x.here===0&&x.own===0);else if(stands)held++
   // A hair in the skin does not slide out on this side. One with a knot does not slide out of it.
   if(stands)assert.equal(x.ownForce,Infinity);if(x.knot)assert.ok(x.force===Infinity||x.ownForce===Infinity)
  }
 }
 assert.ok(kinds.young>20&&kinds.fallen>20&&kinds.over>0&&kinds.hooked>20&&held>10,JSON.stringify({...kinds,held}))
})
const hands=[{day:200,kind:'separate'},{day:201,kind:'separate',tool:2,force:20},{day:260,kind:'separate',tool:1,liftMm:6},{day:330,kind:'retwist',where:{locs:['A1']}},{day:380,kind:'wash',where:{locs:['A0']}},{day:500,kind:'separate',where:{locs:['A2']},force:1}]
test('no hair gets lost in the books when a hand separates, slides out and breaks hairs',()=>{
 for(const values of [{},{separateBy:2},{separateBy:3},{separateBy:1,retwistEvery:9}])for(const seed of [2,3]){
  const l=make(1,{events:hands,values,seed});let before={slid:0,broke:0};for(const day of [150,200,205,340,600]){l.to(day);const {far,made}=books(l);assert.ok(far<1e-5,`${JSON.stringify(values)}, seed ${seed}, day ${day}: ${far} mm of ${made} are missing in one hole`);assert.ok(l.parted.slid>=before.slid&&l.parted.broke>=before.broke);before=l.parted
   checkTangles(l,`${JSON.stringify(values)}, seed ${seed}`);let hair=0;for(let i=0;i<l.size;i++){assert.ok(l.hairs[i]>-1e-9&&l.hair[i]>-1e-6,`piece ${i}`);hair+=l.hair[i]}
   let sum=0;for(let k=0;k<count;k++)sum+=l.lengthOf(k);for(let q=0;q<l.fallenCount;q++)sum+=l.mmOn(count+q,-1e9,1e9);assert.ok(abs(hair-sum)<1e-3*sum,`day ${day}: ${hair} mm in the pieces, ${sum} in the hairs`)}
  assert.ok(before.slid>0,'no hair slid')
 }
})
test('day by day, in one long step, from a copy and from a mark give the same loc',()=>{
 for(const values of [{separateBy:1,retwistEvery:5},{separateBy:2},{separateBy:3}]){
  const events=[...hands,{day:300,kind:'habits',washEvery:10,retwistEvery:4,separateBy:3}],one=make(1,{events,values}).to(450),many=make(1,{events,values});for(let d=1;d<=450;d++)many.to(d);same(one,many,'day by day '+JSON.stringify(values))
  const half=make(1,{events,values}).to(261),kept=structuredClone(half.copy()),again=make(1,{events,values,state:kept}).to(450);same(one,again,'from a copy');same(one,half.to(450),'the copied one goes on')
  const day=257,ask=make(1,{events:events.filter(e=>e.day<=day),values}).to(day).with({life:new Life({seed:5,values:{...usual,retwistEvery:0,washEvery:7,separateBy:0,...values},care:care(events,1).filter(e=>e.head)}),care:care(events,1)}).to(450);same(one,ask,'asked for later')
 }
})
test('after a hand has opened a part, nothing holds the two there, and it closes again from the skin on',()=>{
 for(let seed=1;seed<=4;seed++){
  const o={seed,events:[{day:400,kind:'separate',force:40,tool:2,liftMm:0}]},before=pair({seed},400),after=pair(o,400),later=pair(o,460),year=pair(o,580).grips;assert.ok(before.root>.7,`seed ${seed}: ${before.root} N before`);assert.equal(after.hairs.length,0,`seed ${seed}`);assert.ok(after.most<.05,`${after.most} N right after`)
  assert.ok(later.root>after.root);const top=max(...later.grips.slice(0,4)),far=max(0,...later.grips.slice(later.grips.length>>1));assert.ok(top>far,`seed ${seed}: ${top} N near the skin, ${far} N further out`)
  // Half a year later the join has ridden outwards with the hair, and its far end still holds least. The hair next to the skin has had less time than that behind it, so the strongest place is no longer at the skin.
  const end=max(...year.slice(-(year.length>>2)));assert.ok(end<.5*max(...year),`seed ${seed}: ${end} N at the far end of ${max(...year)} N`)
 }
})
test('how a hair holds follows the single hairs that were drawn out in strand physics',()=>{
 const loc={values:{friction:1},stiff:1},force=(mm,turns,packing,damp=0)=>1000*slides(turns+mm*slide.drag*(packing/slide.at)**slide.power,loc,damp),near=(x,want,share,what)=>assert.ok(abs(x/want-1)<share,`${what}: ${x.toFixed(2)} instead of ${want}`)
 // Means of 95 single 4C hairs, tangled wet and drawn dry: root loose 9.8 mN, tip loose 7.8, held at the other end 8.1, with 11 to 19 mm inside and 1.5 to 4 windings round hairs they have to pass.
 near(force(13.6,4.5,.022),9.8,.15,'root end loose');near(force(14.4,2.5,.022),7.8,.15,'tip loose')
 // The same hairs wet, with half and with twice the friction.
 near(force(14,3,.022,1)/force(14,3,.022),.54,.01,'wet against dry');loc.values.friction=2;near(force(14,3,.022)/(loc.values.friction=1,force(14,3,.022)),2,.01,'twice the friction: 2.25 in the solved pulls')
 // How far the pulled end moves until the force is half of its largest, and nine tenths of it.
 const at=(share,mm,F,curvature)=>{const f=F/mm,k=slide.straight*slide.bend*curvature**2;return (1-1/2.6)/f*(share*F-k*Math.log(1+share*F/k))};near(at(.5,14,.0088,.914),2.13,.1,'4C, half');near(at(.9,14,.0088,.914),4.96,.1,'4C, nine tenths');near(at(1,14,.0088,.914),giveOf(14,.0088,{curvature:.914,contour:2.6}),.001,'4C, all of it')
 near(giveOf(14,.0088,{curvature:.914,contour:2.6})/giveOf(14,.0088,{curvature:.914,contour:2.6,packing:.05}),2.4,.1,'loose hair against hair of .05')
 assert.equal(breaks.damp,wetSnapShare,'a wet hair breaks at the same force in the loc and on the scalp')
})
test('the same hand opens damp roots further than dry ones',()=>{
 let dry=0,damp=0;for(const seed of [5,6,7]){const open=wet=>{const l=make(1,{seed,events:[{day:300,kind:'separate',force:3,damp:wet}]}).to(300);books(l);return l},a=open(0),b=open(1);assert.ok(a.parted.slid<=b.parted.slid&&crossing(b).length<=crossing(a).length,`seed ${seed}`);dry+=crossing(a).length;damp+=crossing(b).length}
 assert.ok(damp<.5*dry,`${damp} hairs still cross after damp roots were opened, ${dry} after dry ones`)
})
test('a hand that is too weak leaves the locs joined, and says so',()=>{
 for(let seed=1;seed<=4;seed++){const l=make(1,{seed}).to(600),had=crossing(l).length,{slid,broke,left}=l.copy()&&make(1,{seed}).to(600).separate({force:.05});assert.equal(slid.length+broke.length+left.length,had);assert.ok(left.length>.5*had,`${left.length} of ${had} left`)}
 // The tail of a comb opens what a finger cannot open in one go.
 let finger=0,comb=0;for(let seed=1;seed<=6;seed++){finger+=make(1,{seed}).to(420).separate({force:3}).left.length;comb+=make(1,{seed}).to(420).separate({force:3,over:tools[1].over}).left.length}assert.ok(comb<finger,`${comb} left by the comb, ${finger} by the finger`)
})
test('a hair that is knotted to the neighbour breaks at its knot, and the rest slides out: nothing crosses a part that a hand has opened',()=>{
 let tied=0,both=0;for(let seed=1;seed<=6;seed++){
  const l=make(1,{seed,more:{knots:.1}}).to(300),list=crossing(l,undefined,true),with1=list.filter(x=>x.knot),was=l.parted.broke;tied+=with1.length;both+=with1.filter(x=>x.ownForce===Infinity&&!x.skin).length
  const {broke}=l.separate({force:1e6,lift:0,over:tools[2].over});checkTangles(l,`seed ${seed}`);assert.ok(books(l).far<1e-5);assert.equal(l.parted.broke-was,broke.length);assert.ok(broke.length>=with1.length-1,`${broke.length} broke, ${with1.length} had knots`);assert.equal(crossing(l,undefined,true).length,0,`seed ${seed}`)
 }
 assert.ok(tied>10&&both>0,`${tied} with a knot, ${both} on both sides`)
})
test('habits: with a retwist, after every wash and every day keep locs single, never does not',()=>{
 const joined=(separateBy,retwistEvery=5)=>{let n=0,broke=0;for(let seed=1;seed<=4;seed++){const p=pair({seed,values:{separateBy,retwistEvery}},400);n+=p.root>=1;broke+=p.A.parted.broke+p.B.parted.broke}return {n,broke}}
 const never=joined(0),retwist=joined(1),wash=joined(2,0),daily=joined(3,0);assert.ok(never.n>=3,`${never.n} of 4 joined although nobody separates`);assert.equal(never.broke,0);for(const [name,x] of Object.entries({retwist,wash,daily}))assert.equal(x.n,0,name)
})
test('work on one loc separates it from its neighbours on their side too',()=>{
 const events=[{day:300,kind:'retwist',where:{locs:['A1']}}],list=careOf(checkEvents(events),boxes,()=>count);assert.deepEqual([...list.keys()].sort(),['A0','A1','A2']);assert.deepEqual(list.get('A0')[0].from,['A1']);assert.equal(list.get('A0')[0].kind,'separate')
 const values={separateBy:1},p=pair({events,values},300),q=pair({events,values:{separateBy:0}},300);assert.equal(p.hairs.filter(x=>x.height>2).length,0);assert.ok(q.hairs.length>0,'somebody who never separates does not do it before a retwist either')
})
test('changing a loc on a later day leaves the hairs of the neighbour that stand alone',()=>{const a=make(0,{events:[{day:200,kind:'separate',where:{locs:['A2']}}]}).to(400),b=make(0).to(400);same(a,b,'A0 has no border with A2')})
test('grips say per neighbour how much holds within a finger, from the skin outward',()=>{const l=make().to(500),g=gripsOf(l);assert.equal(g.length,2);for(const list of g)assert.ok(list.length>5&&list.every(x=>x>=0&&Number.isFinite(x)))})
