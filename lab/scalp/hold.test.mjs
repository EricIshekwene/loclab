// A loc holds its own hairs by friction. Does the law match friction that is worked out piece by piece,
// does what was drawn out stay out, and what does it do to a whole loc?
//
//   node --test lab/scalp/hold.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {uniform} from '../cycles.js'
import {giveOf,opensAt,slidesOn} from '../hair/roots.js'
import {insideFor} from '../hair/inside.js'
import {hairBase,valuesOf} from '../hair/settings.js'
import {Simulation} from '../simulation.js'
import {defaults} from './evidence.js'
import {Hold,limits,openedBy} from './hold.js'
import {choices} from './index.js'
import {hairLaw,makeTies} from './strand.js'

const {abs,hypot,log,max,min}=Math,settings=defaults(),engine=globalThis.LabEngine
const near=(value,wanted,tolerance,text)=>assert.ok(abs(value-wanted)<=tolerance,`${text}: ${value}, wanted ${wanted} +- ${tolerance}`)
const curl={curvature:.98,contour:3,packing:.05}
/** A hold of one hair with `mm` of hair inside that slides at `force` [N]. */
const one=(force,mm,opens=opensAt(curl))=>new Hold({force:[force],give:[giveOf(mm,force,curl)],hidden:[mm],opens})
/** A hair in a loc, piece by piece: every piece takes `drag` [N/mm] of the pull away while it moves, and gives as its curl opens. Returns how far the hair has come out under each pull of a list. */
function pieceByPiece(pulls,{mm,force,opens,most},pieces=4000){
 const step=mm/pieces,drag=force/mm*step,pull=new Float64Array(pieces),out=[];let last=0
 for(const now of pulls){
  // Friction lets the pull in each piece change only as far as it must: between the pull before it less the drag and that plus the drag.
  for(let i=0,at=now;i<pieces;i++){at=max(0,at);pull[i]=min(at,max(at-drag,now>last?max(pull[i],0):pull[i]));if(now<last)pull[i]=min(pull[i],at+drag);at=pull[i]}
  last=now;out.push(pull.reduce((sum,T)=>sum+T/(T+opens),0)*step*most)
 }
 return out
}

test('how far a hair gives is what friction along the hair gives, piece by piece',()=>{
 for(const [force,mm] of [[.22,35],[.04,12],[.006,4]]){
  const opens=opensAt(curl),hold=one(force,mm),most=(1-1/curl.contour)*min(1,.022/curl.packing),pulls=[.1,.3,.5,.8,1].map(x=>x*force)
  const exact=pieceByPiece(pulls,{mm,force,opens,most});pulls.forEach((F,k)=>near(hold.given(0,F)/exact[k],1,.01,`way at ${F} N of ${force} N`))
  near(hold.given(0,force),giveOf(mm,force,curl),1e-12,'the way until it slides is that of the growth engine')
  // Its slope, and what it does with a very small pull.
  for(const F of pulls){const h=1e-6*F;near((hold.given(0,F+h)-hold.given(0,F-h))/(2*h)/hold.softness(0,F),1,1e-6,'slope')}
 }
 assert.ok(openedBy(0,.002)===0&&openedBy(1e-9,.002)>=0)
})

test('the curls would take back little of it, as the limits say',()=>{
 // Way back after a pull F that ends: friction holds each piece until the pull in it has fallen by twice the drag.
 const back=(F,opens)=>{const mm=100,pieces=4000,step=mm/pieces,drag=F/mm;let out=0,left=0;for(let i=0;i<pieces;i++){const s=(i+.5)*step,T=F-drag*s,U=min(T,drag*s);out+=T/(T+opens);left+=U/(U+opens)}return 1-left/out}
 near(back(50,1),.056,.004,'share that goes back after 50 times the pull that opens a curl');near(back(.01,1),.5,.01,'after a very small pull')
 near((openedBy(50,1)-2*openedBy(25,1))/openedBy(50,1),back(50,1),.002,'the same from the formula')
 assert.ok(/twentieth/.test(limits.find(x=>x.id==='hold-plastic').why))
})

// 300 hairs of usual sizes, each with a hold of its own; every tenth has a knot.
const count=300,draw=(i,salt)=>uniform(7,i,salt)+2**-33,array=f=>Float64Array.from({length:count},(_,i)=>f(i))
const hairs=hairLaw({u:array(i=>.2*draw(i,1)),v:array(i=>.2*draw(i,2)),wide:array(i=>70+60*draw(i,3)),thin:array(i=>45+30*draw(i,4)),holdFactor:array(i=>.7+.6*draw(i,5)),phase:array(()=>0)},settings)
const contour=array(i=>3+25*draw(i,6)),rest=array(i=>.39+.5*draw(i,7)),force=array(i=>i%10?.4*draw(i,8)**2+.001:Infinity),hidden=array(i=>2+60*draw(i,9)),give=array(i=>giveOf(hidden[i],force[i],curl))
const ties=()=>makeTies({hairs,contour,rest,sheetGive:2,hold:new Hold({force,give,hidden,opens:opensAt(curl)})}),fixed=makeTies({hairs,contour,rest,sheetGive:2})
const ask=(law,distance)=>{const f=new Float64Array(count),k=new Float64Array(count);law.at(distance,f,k);return {f,k}}

test('a hair and its hold in series: pull, slope and way fit together, and a knot changes nothing',()=>{
 const law=ties();let worst=0,slope=0
 for(let round=0;round<60;round++){
  const pull=array(i=>min(force[i],.5)*(.999*draw(i,20+round)+5e-4)),distance=array(i=>law.extension(i,pull[i])+law.hold.given(i,pull[i])),{f,k}=ask(law,distance)
  for(let i=0;i<count;i++)if(pull[i]>5e-5)worst=max(worst,abs(f[i]/pull[i]-1))
  const h=1e-6,a=ask(law,distance.map(x=>x+h)).f,b=ask(law,distance.map(x=>x-h)).f
  for(let i=0;i<count;i++)if(b[i]>0&&a[i]<min(force[i],hairs.yieldN[i])*.999)slope=max(slope,abs((a[i]-b[i])/(2*h)/k[i]-1))
 }
 assert.ok(worst<4e-4,'table '+worst);assert.ok(slope<2e-3,'slope '+slope)
 const far=array(i=>law.extension(i,.3)),loose=ask(law,far).f,tight=ask(fixed,far).f
 for(let i=0;i<count;i++)if(i%10)assert.ok(loose[i]<=tight[i]*(1+1e-4)&&loose[i]<=force[i]);else assert.equal(loose[i],tight[i],'a hair with a knot is fixed')
})

test('what was drawn out stays out, and the way there and back costs work',()=>{
 const law=ties(),{hold}=law,start=array(i=>law.extension(i,0)),peak=array(i=>.7*min(force[i],.4)),top=array(i=>law.extension(i,peak[i])+hold.given(i,peak[i]))
 let work=new Float64Array(count),last=ask(law,start).f;const steps=400
 for(let s=1;s<=steps;s++){const x=array(i=>start[i]+(top[i]-start[i])*s/steps),{f}=ask(law,x);for(let i=0;i<count;i++)work[i]+=(f[i]+last[i])/2*(top[i]-start[i])/steps;law.take(x);last=f}
 for(let i=0;i<count;i++)near(hold.most[i]/peak[i],i%10?1:hold.most[i]/peak[i],2e-3,'largest pull')
 for(let s=steps-1;s>=0;s--){const x=array(i=>start[i]+(top[i]-start[i])*s/steps),{f}=ask(law,x);assert.equal(law.take(x),0,'nothing comes out on the way back');for(let i=0;i<count;i++)work[i]-=(f[i]+last[i])/2*(top[i]-start[i])/steps;last=f}
 for(let i=0;i<count;i++){
  // Work lost = integral of the pull over the way that the hold has given = scale (F^2 / 2 - k (F - k ln(1 + F / k))).
  const F=hold.most[i],k=hold.opens,lost=hold.scale[i]*(F*F/2-k*(F-k*log(1+F/k)));near(work[i],lost,.02*lost+2e-5,'work lost to friction by hair '+i)
  assert.equal(last[i],0);if(i%10)assert.ok(hold.out(i)>0)
  // Half-way out it pulls as a hair does that is longer by what the loc has let out.
  const x=hold.loosened(i)+law.extension(i,.4*F);near(law.pullAt(i,x)/(.4*F),1,1e-3,'pull of the longer hair')
 }
 // Pulled again it comes to the same point and goes on as if it had never been let go.
 const {f}=ask(law,top),fresh=ties(),on=array(i=>fresh.extension(i,.9*min(force[i],.4))+fresh.hold.given(i,.9*min(force[i],.4))),a=ask(law,on).f,b=ask(fresh,on).f
 for(let i=0;i<count;i++){near(f[i]/peak[i],i%10?1:f[i]/peak[i],2e-3,'the same pull as before');near(a[i]/b[i],1,2e-3,'beyond it the first pull goes on')}
 // A copy brings back every number.
 const copy=hold.snapshot(),again=ties();again.relax(copy);assert.deepEqual(ask(again,on.map(x=>x-.3)).f,ask(law,on.map(x=>x-.3)).f)
})

test('from its largest pull on a hair slides, holds less the less of it is inside, and is out at the end',()=>{
 // The way out without steps: hair, curls in the loc and what has slid make up the distance, and the pull fits what is still inside. `firm` = how much further the hand has to go for every mm that slides;
 // where that falls to 0 the hair draws itself out, because its own curls shorten as the pull falls.
 const law=ties(),{hold}=law,exact=(i,x,out)=>{let firm;for(let n=0;n<60;n++){const drag=force[i]/hidden[i],F=drag*(hidden[i]-out);firm=1-drag*(law.compliance(i,F)+hold.softness(i,F));const step=(law.extension(i,F)+hold.given(i,F)+out-x)/firm;out-=step;if(abs(step)<1e-12)break}return {out,firm}}
 // Three hairs: a firm hold with little hair inside, one of middling size, and a weak one with much hair.
 for(const i of [7,13,42]){
  const distance=new Float64Array(count),start=law.extension(i,force[i])+hold.given(i,force[i]),f=new Float64Array(count),k=new Float64Array(count),step=.02;let most=0,last=0,firm=1,steps=0
  for(let x=start+step;x<start+hidden[i]+3;x+=step){
   distance[i]=x;law.at(distance,f,k);most=max(most,f[i]);assert.equal(k[i],0);const before=f[i];law.take(distance)
   near(hold.bound[i],slidesOn(force[i],1-hold.slid[i]/hidden[i]),1e-12,'hold of what is still inside')
   if(hold.slid[i]<hidden[i])near(law.extension(i,before)+hold.loosened(i),x,1e-9,'way out')
   // It is at most one step behind.
   if(firm>.5){const now=exact(i,x,last);({firm}=now);if(firm>.5){steps++;assert.ok(hold.slid[i]<=now.out+1e-9&&hold.slid[i]>=last-1e-9,`hair ${i} at ${x}: ${hold.slid[i]} mm are out, should lie between ${last} and ${now.out}`)}last=now.out}
  }
  assert.ok(steps>60,`${steps} steps compared for hair ${i}`)
  near(most/force[i],1,1e-9,'it never holds more than at first');near(hold.slid[i],hidden[i],1e-9,'all of it is out');assert.equal(law.pullAt(i,start+hidden[i]+5),0);assert.equal(hold.bound[i],0)
 }
})

// A one-year loc made of its own hairs. The hand draws its fifth point straight out of the skin within half a second.
const id='L01.06',other='R01.06',year=async()=>{await insideFor(valuesOf(hairBase));return new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:365})}
const pull=(sim,mm,hold=20,loc=id)=>{const h=sim.find(loc),at=sim.hold({kind:'loc',id:loc,index:4});for(let i=1;i<=45;i++){sim.drag(at.map((v,c)=>v+h.n[c]*mm*i/45));sim.integrate()}for(let i=0;i<hold;i++)sim.integrate()}

test('a one-year loc: hairs that it holds weakly are drawn out instead of torn out, and the next pull of the same size finds it ready',async()=>{
 const sim=await year(),{scalp}=sim.living,shape=()=>structuredClone(sim.find(id).line),far=(a,b)=>max(...a.map((p,i)=>hypot(...p.map((v,k)=>v-b[i][k])))),first=shape()
 const home=()=>{sim.letGo();for(let i=0;sim.playing&&i<3700;i++)sim.integrate();assert.ok(!sim.playing);return shape()}
 pull(sim,14);const {site,roots}=scalp.sites.get('loc:'+id),{hold,strength,tension,alive}=site.bundle,N=roots.count,out=()=>Float64Array.from({length:N},(_,i)=>hold.out(i)),{tensionN,outMm}=scalp.tensions()
 // No hair pulls harder than the loc holds it, and most hold less than their root.
 let weaker=0;for(let i=0;i<N;i++){assert.ok(tension[i]<=hold.bound[i]+1e-12||hold.slid[i]>0);if(hold.drag[i]*hold.hidden[i]<strength[i])weaker++}
 assert.ok(weaker>.5*N,`${weaker} of ${N} hairs sit weaker in the loc than in the skin`)
 const one=out(),given=one.filter(x=>x>.05).length;assert.ok(given>5,`${given} hairs were drawn out`);for(let i=0;i<N;i++)near(outMm[roots.serial[i]],alive[i]?one[i]:0,1e-5,'the list of all hairs says the same')
 const back=home(),gone=sim.living.lost().map(({serial})=>serial),lost=gone.length;assert.ok(lost<=.01*N,`${lost} of ${N} hairs are lost`)
 // The few that were torn out of the skin all the same no longer hold the loc. It rests where the same loc rests when they are cut off at the skin and nobody has pulled.
 const other=await year(),spot=other.hold({kind:'loc',id,index:4}),wait=()=>{for(let i=0;i<6;i++){other.drag(spot);other.integrate()}};wait();for(const serial of gone)other.living.scalp.cut({kind:'hair',loc:id,serial,arcMm:0});wait();other.halt()
 const aside=far(back,other.find(id).line);assert.ok(aside<.1,`${aside} mm beside its place, without ${lost} hairs`)
 // Only a few hairs that hardly hold any more come out further, each time by less.
 const more=()=>{const before=last;last=out();return last.reduce((sum,x,i)=>sum+max(0,x-before[i]),0)};let last=one;const total=one.reduce((a,b)=>a+b)
 pull(sim,14);const second=more();assert.ok(second<.2*total,`${second} mm more in the second pull, ${total} mm in the first`)
 const again=home();assert.ok(far(again,back)<.08,`${far(again,back)} mm from where it came to rest the first time`);assert.ok(sim.living.lost().length-lost<=1)
 // Everything goes back to its place for other reasons: then nothing is drawn out any more.
 scalp.rest();assert.ok([...scalp.locs.values()].every(loc=>loc.held===null&&loc.stays===null))
})

test('what is drawn out of a loc is kept in a file, and when its place in the skin is given up',async()=>{
 const sim=await year(),{scalp}=sim.living,key='loc:'+id,copy=sim=>{const again=new Simulation(engine,'pair').open();again.restore(JSON.parse(JSON.stringify(sim.snapshot({camera:{center:[0,0,100],height:300,pitch:0,yaw:0}}))));return again}
 sim.play();for(let i=0;i<5;i++)sim.integrate();pull(sim,14)
 const same=copy(sim);same.play()
 for(const one of [sim,same]){one.letGo();for(let i=0;i<40;i++)one.integrate()}
 assert.deepEqual(same.find(id).line,sim.find(id).line,'a saved moment goes on with the same hairs drawn out')
 // It swings home and comes to rest.
 for(let i=0;i<600;i++)sim.integrate()
 // What has slid out of each hair, and the largest pull that each has felt.
 const ways=({slid,most})=>Array.from(slid,(x,i)=>[x,most[i]]).flat(),first=ways(scalp.sites.get(key).site.bundle.hold);assert.ok(max(...scalp.sites.get(key).site.bundle.hold.slid)>.05)
 // There is room for one place only, so the hand that goes on to the next loc makes the first one give up its own.
 const room=choices.places;choices.places=1
 try{
  const kept=()=>scalp.locs.get(id).held;assert.equal(kept(),null);pull(sim,2,0,other);assert.ok(scalp.sites.has(key),'two locs in hands, one after the other');sim.letGo();for(let i=0;i<5;i++)sim.integrate()
  // A finger goes to the skin: now the older of the two places has to go.
  sim.hold({kind:'press',point:sim.find(other).p.slice(),forceN:.2});for(let i=0;i<3;i++)sim.integrate();assert.ok(!scalp.sites.has(key)&&kept(),'the loc keeps what was drawn out of it');const before=ways(kept());assert.ok(before.every((x,i)=>i%2||x>=first[i]),'nothing has gone back in')
  const opened=copy(sim);assert.deepEqual(opened.living.scalp.locs.get(id).held,kept(),'and a file keeps it')
  for(const one of [sim,opened]){one.play();one.hold({kind:'loc',id,index:4});for(let i=0;i<3;i++)one.integrate();const s=one.living.scalp,after=ways(s.sites.get(key).site.bundle.hold);assert.equal(s.locs.get(id).held,null);after.forEach((x,i)=>near(x,before[i],i%2?.01:.05,'the same hairs are out, '+i))}
 }finally{choices.places=room}
})
