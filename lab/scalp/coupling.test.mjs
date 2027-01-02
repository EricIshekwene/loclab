// Do locs that touch each other move each other as they should? The forces of a group against
// laws that are written here once more, the place of a contact against a search, the give of a
// loc against a push, two locs that swing side by side, and the list of near pieces against all.
//
//   node --test lab/scalp/coupling.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {Simulation} from '../simulation.js'
import {balance,press,choices as own,push} from './coupling.js'
import {defaults} from './evidence.js'
import {Rods,choices,surfaces} from './rods.js'

const {abs,hypot,max,min,sin,sqrt}=Math
const engine=globalThis.LabEngine,law={locs:choices.locs,mu:choices.between,slip:choices.slip}
/** Numbers between 0 and 1 in a row that is the same every time. */
const dice=seed=>()=>(seed=seed*16807%2147483647)/2147483647
const pushOf=dent=>{const out=[0,0,0];if(dent>0)push(dent,law.locs,out);return out}
/** A touching place as `Rods.meet` writes it. */
const placeAt=(change={})=>({x:0,y:0,z:1,need:8,stiff:0,at:[0,0,8],way:[0,0,0],free:[0,0,0],force:[0,0,0],c:0,...change})

test('the push of a dent, its slope and its energy belong together',()=>{
 for(const dent of [.01,.05,.19,.21,.5,1,2.5,6]){
  const h=1e-5,[force,slope]=pushOf(dent),more=pushOf(dent+h),less=pushOf(dent-h)
  assert.ok(abs((more[0]-less[0])/(2*h)-slope)<1e-6*(1+slope),'slope at '+dent)
  assert.ok(abs((more[2]-less[2])/(2*h)-force)<1e-6*(1+force),'energy at '+dent)
 }
})

test('one place: push and friction are those of the law, whether it holds or slides',()=>{
 // A give that is the same in all directions: then push and friction can be worked out one after the other.
 for(const give of [.05,1,20])for(const dent of [.05,.4,2])for(const slide of [0,.0005,.01,1]){
  const one=placeAt({free:[slide,0,-dent]}),M=new Float64Array(9);M[0]=M[4]=M[8]=give
  const turns=balance([one],M,law)
  let low=0,high=pushOf(dent)[0]
  for(let k=0;k<200;k++){const N=(low+high)/2;if(pushOf(dent-give*N)[0]>N)low=N;else high=N}
  // T = mu N w / (w + slip), w = slide - give T: a square equation for w.
  const N=low,b=law.slip+give*law.mu*N-slide,w=(-b+sqrt(b*b+4*slide*law.slip))/2,T=law.mu*N*w/(w+law.slip),[x,y,z]=one.force
  assert.ok(abs(z-N)<1e-4*max(.01,N),`push ${z}, wanted ${N} (give ${give}, dent ${dent})`)
  assert.ok(abs(x+T)<1e-3*max(.01,N)&&abs(y)<1e-9,`friction ${x}, wanted ${-T} (give ${give}, dent ${dent}, slide ${slide})`)
  assert.ok(turns<own.rounds)
 }
})

test('groups of up to 24 places: every force fits the way that all forces together leave',()=>{
 const r=dice(11)
 let worst=0,most=0,pulls=0
 for(let k=0;k<150;k++){
  // Places on a few bodies, each of which gives way as a whole and a little at every place.
  const count=1+Math.floor(24*r()),size=3*count,bodies=1+Math.floor(4*r()),list=[],M=new Float64Array(size*size)
  for(let c=0;c<count;c++){
   const n=[r()-.5,r()-.5,r()-.5],l=hypot(...n),dent=1.5*r()-.3
   list.push(placeAt({c,x:n[0]/l,y:n[1]/l,z:n[2]/l,at:n.map(v=>v/l*(8-dent)),free:[0,0,0].map(()=>.3*(r()-.5)),body:Math.floor(bodies*r())}))
  }
  const whole=Array.from({length:bodies},()=>.2+5*r())
  for(let a=0;a<count;a++)for(let b=0;b<count;b++)for(let c=0;c<3;c++)M[(3*a+c)*size+3*b+c]=(list[a].body===list[b].body?whole[list[a].body]:0)+(a===b?.1:0)
  most=max(most,balance(list,M,law))
  for(const [a,{x,y,z,at,need,free,force}] of list.entries()){
   const way=[0,1,2].map(c=>free[c]+list.reduce((s,{force:f},b)=>s+M[(3*a+c)*size+3*b+c]*f[c],0))
   const N=pushOf(need-x*(at[0]+way[0])-y*(at[1]+way[1])-z*(at[2]+way[2]))[0],along=way[0]*x+way[1]*y+way[2]*z,u=[way[0]-along*x,way[1]-along*y,way[2]-along*z],far=hypot(...u)
   worst=max(worst,...[x,y,z].map((n,c)=>abs(N*n-law.mu*N*u[c]/(far+law.slip)-force[c])))
   if(force[0]*x+force[1]*y+force[2]*z<-1e-9)pulls++
  }
 }
 assert.equal(pulls,0,'a contact never pulls')
 assert.ok(worst<.01,'a force is off by '+worst+' N')
 assert.ok(most<=own.rounds)
})

test('the give of a group can come as one matrix or loc by loc, the forces are the same',()=>{
 const r=dice(23)
 let worst=0,places=0
 for(let k=0;k<120;k++){
  // Some locs, each place between two of them or between one and something that is not in the group.
  const many=2+Math.floor(7*r()),count=1+Math.floor(20*r()),size=3*count,list=[],own=Array.from({length:many},()=>[]),M=new Float64Array(size*size)
  for(let c=0;c<count;c++){
   const n=[r()-.5,r()-.5,r()-.5],l=hypot(...n),dent=1.5*r()-.3,a=Math.floor(many*r()),b=(a+1+Math.floor((many-1)*r()))%many
   list.push(placeAt({c,x:n[0]/l,y:n[1]/l,z:n[2]/l,at:n.map(v=>v/l*(8-dent)),free:[0,0,0].map(()=>.3*(r()-.5)),...(k%5===4&&c%3===0?{stiff:.4*r(),ref:n}:{})}))
   own[a].push(c);if(c%4)own[b].push(c)
  }
  const blocks=own.filter(l=>l.length).map(own=>{
   // A loc gives way as J J^T with a random J: a proper give, whatever the places.
   const n=3*own.length,wide=n+2,J=Float64Array.from({length:n*wide},()=>.6*(r()-.5)),block=new Float64Array(n*n)
   for(let p=0;p<n;p++)for(let q=0;q<n;q++){let sum=0;for(let i=0;i<wide;i++)sum+=J[p*wide+i]*J[q*wide+i];block[p*n+q]=sum;M[(3*own[Math.floor(p/3)]+p%3)*size+3*own[Math.floor(q/3)]+q%3]+=sum}
   return {own,block}
  })
  const turns=balance(list,blocks,law),forces=list.map(one=>one.force.slice());for(const one of list)one.force=[0,0,0]
  assert.equal(balance(list,M,law),turns);places+=count
  worst=max(worst,...list.flatMap((one,c)=>one.force.map((x,i)=>abs(x-forces[c][i]))))
 }
 assert.ok(places>900&&worst<1e-9,`a force differs by ${worst} N`)
})

test('where nothing rubs, one number per place gives the same pushes as three',()=>{
 const r=dice(31),smooth={...law,mu:0}
 let worst=0,places=0,most=0
 for(let k=0;k<160;k++){
  const many=2+Math.floor(7*r()),count=1+Math.floor(30*r()),own=Array.from({length:many},()=>[]),list=Array.from({length:count},(_,c)=>{
   const n=[r()-.5,r()-.5,r()-.5],l=hypot(...n),dent=1.5*r()-.3,a=Math.floor(many*r()),b=(a+1+Math.floor((many-1)*r()))%many
   own[a].push(c);if(c%4)own[b].push(c)
   return placeAt({c,x:n[0]/l,y:n[1]/l,z:n[2]/l,at:n.map(v=>v/l*(8-dent)),free:[0,0,0].map(()=>.3*(r()-.5))})
  })
  const blocks=own.filter(l=>l.length).map(own=>{
   const n=3*own.length,wide=n+2,J=Float64Array.from({length:n*wide},()=>.6*(r()-.5)),block=new Float64Array(n*n)
   for(let p=0;p<n;p++)for(let q=0;q<n;q++)for(let i=0;i<wide;i++)block[p*n+q]+=J[p*wide+i]*J[q*wide+i]
   return {own,block}
  })
  const along=blocks.map(({own,block})=>{const n=own.length,out=new Float64Array(n*n),way=c=>[list[c].x,list[c].y,list[c].z];for(let p=0;p<n;p++)for(let q=0;q<n;q++)for(let a=0;a<3;a++)for(let b=0;b<3;b++)out[p*n+q]+=way(own[p])[a]*block[(3*p+a)*3*n+3*q+b]*way(own[q])[b];return {own,block:out}})
  balance(list,blocks,smooth);const forces=list.map(one=>one.force.slice());for(const one of list)one.force=[0,0,0]
  press(list,along,smooth);places+=count
  for(const [c,one] of list.entries())one.force.forEach((x,i)=>{worst=max(worst,abs(x-forces[c][i]));most=max(most,abs(x))})
 }
 assert.ok(places>1500&&most>.1&&worst<1e-6,`a push differs by ${worst} of ${most} N`)
})

test('two pieces touch where their surfaces lie deepest in each other',()=>{
 const r=dice(5),out=[0,0,0,0,0,0,0],lerp=(x,c,s)=>x[c]+s*(x[3+c]-x[c])
 let worst=0,inside=0
 for(let k=0;k<3000;k++){
  const loc=()=>({x:Float64Array.from({length:6},()=>6*r()-3),r:[4*r(),4*r()]}),A=loc(),B=loc()
  if(k%3===1)for(let c=0;c<3;c++)B.x[3+c]=B.x[c]+A.x[3+c]-A.x[c]+10**(-6*r())*(r()-.5) // nearly side by side
  if(k%3===2){A.r[1]=A.r[0]+.1*(r()-.5);B.r[1]=B.r[0]+.1*(r()-.5)}
  const gap=(s,t)=>hypot(...[0,1,2].map(c=>lerp(A.x,c,s)-lerp(B.x,c,t)))-A.r[0]-s*(A.r[1]-A.r[0])-B.r[0]-t*(B.r[1]-B.r[0])
  const got=surfaces(A,1,B,1,out)-out[5]-out[6]
  assert.ok(abs(got-gap(out[0],out[1]))<1e-9)
  let best=Infinity,s=0,t=0
  for(let i=0;i<=10;i++)for(let j=0;j<=10;j++)if(gap(i/10,j/10)<best){best=gap(i/10,j/10);s=i/10;t=j/10}
  for(let z=0,w=.1;z<26;z++,w*=.62){
   const S=s,T=t
   for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){const e=max(0,min(1,S+i*w/3)),g=max(0,min(1,T+j*w/3)),v=gap(e,g);if(v<best){best=v;s=e;t=g}}
  }
  worst=max(worst,got-best)
  if(out[0]>0&&out[0]<1&&out[1]>0&&out[1]<1)inside++
 }
 assert.ok(worst<1e-9,'a search finds a place that is deeper by '+worst+' mm')
 assert.ok(inside>300,'the formula for the inside must have been used, not only '+inside+' times')
})

// ---- Locs of the simulator ----

/** The guides of a view of the simulator, without a living scalp, as rods. */
const rodsOf=(view,change=list=>list)=>{
 const {settings,strands}=new Simulation(engine,view,{scalp:false}).open(),list=change(strands),count=list.reduce((s,h)=>s+2*h.line.length,0)
 const rods=new Rods({strands:list,settings,base:{gravity:9.81,stiffness:settings.stiffness,density:settings.density},scalp:defaults(),ground:engine.ground(list,null,count),links:engine.links(list,settings),stemOf:()=>settings.growth+choices.stem})
 rods.reset(undefined,undefined,true)
 return rods
}

test('a loc gives way to a push as `give` says, with its root fixed and with a free neck',()=>{
 const sim=new Simulation(engine,'pair').open(),h=sim.find('L01.06'),at=sim.hold({kind:'loc',id:h.id,index:6})
 for(let i=1;i<=12;i++){sim.drag(at.map((v,c)=>v+h.n[c]*i));sim.integrate()}
 sim.letGo();for(let i=0;i<6;i++)sim.integrate()
 const rods=sim.solver.rods;assert.ok(rods[0].neck&&!rods[1].neck,'the first loc moves its own neck now, the other does not')
 for(const rod of rods){
  rod.gather(1/180,.035);rod.work()
  const {stem,n}=rod,list=[[stem-1,.3],[stem+1,.6],[stem+4,0],[stem+4,.5],[n,1]].map(([i,s],c)=>({A:rod,i,s,B:null,j:0,u:0,c,force:[0,0,0]})),size=3*list.length,{own,block:M}=rod.give(list.slice())
  assert.deepEqual(own,[0,1,2,3,4],'the places come from the root to the tip')
  let worst=0,largest=0
  const where=()=>list.flatMap(one=>{const out=[0,0,0];rod.wayOf(one,out);return out})
  for(let q=0;q<size;q++){
   const before=where()
   for(const one of list)one.force.fill(0)
   list[q/3|0].force[q%3]=1e-3
   rod.lean(list)
   const after=where()
   for(let p=0;p<size;p++){worst=max(worst,abs((after[p]-before[p])/1e-3-M[p*size+q]),abs(M[p*size+q]-M[q*size+p]));largest=max(largest,M[p*size+q])}
  }
  assert.ok(largest>.1&&worst<1e-9*largest,`give of ${rod.strand.id}: off by ${worst} of ${largest} mm/N`)
 }
})

test('two locs that touch and swing side by side move like each of them alone',()=>{
 // The same hanging loc twice, so close that the surfaces touch. Nobody may be a wall for the other.
 const twice=([h])=>{const aside=[h.n[1],-h.n[0],0],l=hypot(...aside),by=p=>p.map((v,c)=>v+aside[c]/l*6.5),copy=structuredClone(h);copy.id='twin';copy.line=copy.line.map(by);copy.rest=copy.rest.map(by);copy.root=copy.root&&by(copy.root);return [h,copy]}
 const both=rodsOf('pair',twice),alone=rodsOf('pair',([h])=>[h])
 const {n:[p,q]}=both.rods[0].strand,out=[p/hypot(p,q),q/hypot(p,q),0] // across the line from one loc to the other, so that neither tilts towards its neighbour
 const kick=rod=>{for(let j=rod.stem+1;j<=rod.n;j++)for(let c=0;c<3;c++)rod.v[3*j+c]=300*out[c]*((j-rod.stem)/(rod.n-rod.stem))**2;rod.awake=true;rod.speed=300}
 both.rods.forEach(kick);alone.rods.forEach(kick)
 let touching=0,moved=0,apart=0
 const start=alone.rods[0].x.slice(),away=both.rods[1].x.map((v,k)=>v-both.rods[0].x[k])
 for(let i=0;i<45;i++){
  both.step(1/90);alone.step(1/90);touching=max(touching,both.used)
  const [a,b]=both.rods,{x}=alone.rods[0]
  for(let k=0;k<x.length;k++){apart=max(apart,abs(a.x[k]-x[k]),abs(b.x[k]-away[k]-x[k]));moved=max(moved,abs(x[k]-start[k]))}
 }
 assert.ok(touching>3,'the two locs must touch, they have '+touching+' places')
 assert.ok(moved>10,'the swing must be a real one, not '+moved+' mm')
 assert.ok(apart<.05,'beside each other they swing otherwise than alone, by '+apart+' mm')
})

test('no two near pieces are missing in the list, however the locs move',()=>{
 const rods=rodsOf('head'),{rods:list}=rods,r=dice(3),dt=1/90,home=list.map(rod=>rod.x.slice()),{pair}=rods,looks={all:0,some:0}
 rods.pair=function(t,which){if(which===list)looks.all++;else looks.some++;return pair.call(this,t,which)}
 // All glide with the scalp, each sways on its own, and three of them fly.
 const kinds=list.map((_,a)=>({shift:[0,0,0].map(()=>2*(r()-.5)),pace:1+3*r(),fast:a%50===7}))
 let seen=0,missing=0
 for(let step=1;step<=60;step++){
  const t=step*dt
  for(const [a,rod] of list.entries()){
   const {shift,pace,fast}=kinds[a],old=rod.x.slice()
   for(let i=0;i<rod.x.length;i++){const far=(i/3|0)/rod.n;rod.x[i]=home[a][i]+[6,-3,2][i%3]*sin(3*t)+shift[i%3]*far*(fast?40:1)*sin(6*pace*t)}
   let way=0;for(let i=0;i<old.length;i+=3)way=max(way,hypot(rod.x[i]-old[i],rod.x[i+1]-old[i+1],rod.x[i+2]-old[i+2]))
   rod.awake=true;rod.speed=way/dt
  }
  rods.look(dt)
  const have=new Set();for(let q=0;q<4*rods.many;q+=4){const [a,i,b,j]=rods.pairs.subarray(q,q+4);have.add(a<b?((a*100+i)*200+b)*100+j:((b*100+j)*200+a)*100+i)}
  const ball=list.map(({x,n,r:thick})=>{const m=[0,1,2].map(c=>(x[c]+x[3*n+c])/2);let far=0;for(let j=0;j<=n;j++)far=max(far,hypot(x[3*j]-m[0],x[3*j+1]-m[1],x[3*j+2]-m[2])+thick[j]);return {m,far}})
  for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
   const A=list[a],B=list[b];if(hypot(...ball[a].m.map((v,c)=>v-ball[b].m[c]))>ball[a].far+ball[b].far+1)continue
   for(let i=1;i<=A.n;i++){
    const u=3*i,wide=A.long[i]/2+max(A.r[i],A.r[i-1])
    for(let j=i<=A.stem?B.stem+1:1;j<=B.n;j++){
     const v=3*j,reach=wide+B.long[j]/2+max(B.r[j],B.r[j-1])+choices.guard,x=(A.x[u]+A.x[u-3]-B.x[v]-B.x[v-3])/2,y=(A.x[u+1]+A.x[u-2]-B.x[v+1]-B.x[v-2])/2,z=(A.x[u+2]+A.x[u-1]-B.x[v+2]-B.x[v-1])/2
     if(x*x+y*y+z*z>reach*reach)continue
     const out=[0,0,0,0,0,0,0];if(surfaces(A,i,B,j,out)-out[5]-out[6]>=choices.guard)continue
     seen++;if(!have.has(((a*100+i)*200+b)*100+j))missing++
    }
   }
  }
 }
 assert.ok(seen>10000,'only '+seen+' near pieces were seen')
 assert.equal(missing,0,missing+' of '+seen+' near pieces are not in the list')
 assert.ok(looks.some>30&&looks.all<20,`mostly only the locs that moved against the others are looked at: all ${looks.all} times, some ${looks.some} times`)
})

test('a hard pull on the full head: eight quick rounds lead to the same place as thirty strict ones',()=>{
 const usual={rounds:choices.rounds,most:choices.most,close:choices.close,next:choices.next}
 /** The pull, and where all joints of all locs are in the end. */
 const pull=change=>{
  Object.assign(choices,change)
  try{
   const sim=new Simulation(engine,'head').open(),id='R06.05',at=sim.hold({kind:'loc',id,index:6}),{n}=sim.find(id)
   let places=0
   for(let i=1;i<=30;i++){sim.drag(at.map((v,c)=>v+n[c]*25*i/48));sim.integrate();places=max(places,sim.solver.used)}
   assert.ok(places>100,'the locs must press on each other, they touch at '+places+' places');assert.equal(sim.solver.mended,0)
   return sim.solver.rods.map(rod=>rod.x.slice())
  }finally{Object.assign(choices,usual)}
 }
 const quick=pull({}),strict=pull({rounds:30,close:2e-5,next:[1,0,1]}),rough=pull({rounds:1,most:1})
 const apart=(one,two)=>max(...one.map((x,a)=>x.reduce((most,v,k)=>max(most,abs(v-two[a][k])),0)))
 assert.ok(apart(quick,strict)<.2,'the quick way ends '+apart(quick,strict)+' mm beside the strict one')
 assert.ok(apart(rough,strict)>.8,'one round must not be enough, otherwise this test shows nothing: '+apart(rough,strict))
})
