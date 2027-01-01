// Hairs on the surface of a loc: where they are, how they are found, how they are held.
// Run: node lab/scalp/surface.test.mjs
import assert from 'node:assert/strict'
import '../../sim-engine.js'
import {shaftOf} from '../hair-geometry.js'
import {buildSection} from '../section.js'
import {Simulation} from '../simulation.js'
import {along,movement} from './drawn.js'
import {scalpOf} from './settings.js'
import {coilScale,fibreState} from './strand.js'
import {choices,coreOnRay,gripRound,holdOf,jointsOnRay,limits,pullAt,reachOf,rootingOf,snapPlace,stretchOf,surfaceId,surfaceOf,surfaceUnder,wayRound} from './surface.js'
const {PI,abs,acos,cos,exp,hypot,max,min,sin,sqrt}=Math,began=performance.now(),notes=[]
const near=(a,b,eps,what)=>assert.ok(abs(a-b)<=eps,`${what}: ${a} is not within ${eps} of ${b}`)
const sim=new Simulation(globalThis.LabEngine,'pair').open(),settings=scalpOf(sim.settings),at=(list,k)=>[list[3*k],list[3*k+1],list[3*k+2]]
const files=new Map(sim.owners().map(h=>{const guide=sim.drawnFrom.find(b=>b.id===h.id);return [h.id,{h,guide,surface:surfaceOf(guide,sim.settings)}]}))

// 0. A loc starts as thin as the bundle of root hairs that runs into it, and gets thicker without a step. Once it began at full thickness, like a plug.
for(const {h,guide} of files.values()){
 const {frames}=shaftOf(guide,sim.settings),{growth}=sim.settings,share=x=>frames.reduce((a,f)=>abs(f.x-x)<abs(a.x-x)?f:a).r/h.r
 assert.ok(share(growth+1.5)<.73,`${h.id} begins with ${share(growth+1.5)} of its thickness, its root hairs fill at most .73`)
 assert.ok(share(growth+5*h.r)>.85,`${h.id} has only ${share(growth+5*h.r)} of its thickness further on`)
 for(let f=1;f<frames.length&&frames[f].x<growth+5*h.r;f++)if(frames[f-1].x>growth+1.5)assert.ok(abs(frames[f].r-frames[f-1].r)<.3*(frames[f].x-frames[f-1].x),`${h.id}: a step at ${frames[f].x} mm`)
}

// 1. Every point is a point of the drawing, with the same place along the loc, and the drawing shows no others. A hair can have points without width, which nobody sees.
for(const {h,guide,surface:f} of files.values()){
 const {place,pack,points}=buildSection(guide,sim.settings,'full').strands,bytes=new Uint8Array(pack.buffer),drawn=new Map(),key=(p,kind)=>p.map(x=>x.toFixed(4)).join()+'/'+kind
 for(let v=0;v<points;v++){const kind=bytes[8*v+7]&127;if(kind&&bytes[8*v+3])drawn.set(key([place[4*v],place[4*v+1],place[4*v+2]],kind),place[4*v+3])}
 const mine=new Set()
 for(let k=0;k<f.kinds.length;k++)for(let i=f.starts[k];i<f.starts[k+1];i++){
  const name=key(at(f.points,i),f.kinds[k]),joint=drawn.get(name)
  assert.ok(joint!==undefined,`${h.id}: point ${i} is not in the drawing`)
  near(f.joint[i],joint,2e-4,'joint of point '+i);mine.add(name)
 }
 assert.equal(mine.size,drawn.size,h.id+': the drawing has other hairs')

 // 2. The free stretches cover every hair from end to end, without gap or overlap, and each has its reach.
 let next=0,open=0
 for(let k=0;k<f.from.length;k++){
  const id=f.hair[k],first=f.from[k]===f.starts[id],last=f.to[k]===f.starts[id+1]-1
  assert.equal(f.from[k],first?next:f.to[k-1],'stretch '+k+' does not go on where the last one stopped')
  if(last)next=f.starts[id+1]
  assert.ok(f.to[k]>f.from[k]);open+=f.open[k]
  if(f.open[k])assert.ok(last,'only the end of a hair is free')
  const mm=(f.joint[f.to[k]]-f.joint[f.from[k]])/(h.line.length-1)*h.L
  if(f.kinds[id]===1&&!last)assert.ok(mm>=.5*choices.out-1e-6&&mm<1.5*choices.out+3,'stretch of '+mm+' mm')
  for(let i=f.from[k];i<=f.to[k];i++)assert.ok(hypot(...at(f.points,i).map((x,a)=>x-f.ball[4*k+a]))<=f.ball[4*k+3]+1e-4,'a point outside its ball')
 }
 assert.equal(next,f.starts.at(-1));assert.ok(open>0&&open<f.from.length/5)
 notes.push(`${h.id}: ${f.kinds.length} hairs in ${f.from.length} stretches, ${open} open`)
}

// 3. A bent loc has the same stretches as a straight one.
{
 const {guide,surface:f}=files.get('L01.06'),bent={...guide,line:guide.line.map(([x,y,z],j)=>[x+.02*j*j,y-.01*j*j,z]),_mat:guide._mat,_start:guide._start},g=surfaceOf(bent,sim.settings)
 assert.deepEqual([...g.hair],[...f.hair],'other stretches in another pose')
 for(let k=0;k<f.from.length;k++)near(g.joint[g.to[k]],f.joint[f.to[k]],.2,'end of stretch '+k)
}

// 4. The quick search finds what a search over everything finds, a hair that was taken out is passed over, and the body of the loc hides its far side.
{
 const {h,guide,surface:f}=files.get('L01.06'),move=movement({from:guide.line,to:h.line,scalp:sim.living.scalp}),all=new Uint8Array(h.line.length).fill(1)
 let seen=0,behind=0
 for(let n=0;n<60;n++){
  const k=Math.floor((n+.5)/60*f.from.length),i=(f.from[k]+f.to[k])>>1,p=at(f.points,i),axis=along(h.line,f.joint[i]),out=p.map((x,a)=>x-axis[a]),far=hypot(...out)||1,origin=p.map((x,a)=>x+200*out[a]/far),ray={origin,direction:out.map(x=>-x/far)}
  const joints=jointsOnRay(f,h.line,ray,.3);assert.ok(joints,'the pointer misses the loc')
  const reach={tolerance:.3,pixel:.05},quick=surfaceUnder(f,move,ray,reach,joints),slow=surfaceUnder({...f,ball:f.ball.map((x,q)=>q%4===3?1e3:x)},move,ray,reach,all)
  assert.deepEqual(quick,slow,'the quick search finds something else')
  assert.ok(quick&&hypot(...quick.at.map((x,a)=>x-origin[a]))<=200.4,'nothing at a point of a hair')
  const next=surfaceUnder(f,move,ray,reach,joints,new Set([quick.stretch]));assert.ok(next?.stretch!==quick.stretch)
  const wall=coreOnRay(f,move,ray,joints)
  if(far>.95*h.r){assert.ok(wall<Infinity,'no body behind the hair');assert.ok(surfaceUnder(f,move,ray,reach,joints,null,wall),'the body hides a hair in front of it');seen++}
  // Seen from the other side the same hair is behind the loc.
  const back={origin:p.map((x,a)=>x-200*out[a]/far),direction:out.map(x=>x/far)},again=jointsOnRay(f,h.line,back,.3),stop=coreOnRay(f,move,back,again),hit=surfaceUnder(f,move,back,reach,again,null,stop)
  if(far>.95*h.r&&hit){assert.ok(hit.stretch!==k||f.to[k]-f.from[k]>40,'a hair on the far side was taken');behind++}
 }
 assert.ok(seen>25&&behind>15,`${seen} ${behind}`)
}

// 5. Hold: 1/1096 of the strength at the surface, all of it at the length locHold, without end for a hair in its root.
{
 const hair={soundN:.6};near(holdOf({buriedMm:0,rooted:false},hair,26),.6*exp(-7),1e-12,'hold at the surface');near(holdOf({buriedMm:26,rooted:false},hair,26),.6,1e-12,'hold at locHold')
 assert.equal(holdOf({buriedMm:5,rooted:true},hair,26),Infinity)
 for(let mm=1,last=0;mm<200;mm++){const N=holdOf({buriedMm:mm,rooted:false},hair,26);assert.ok(N>last);last=N}
}

// 6. A longer way needs a harder pull, and the two laws of one side are each other's inverse.
{
 const fibre=fibreState(settings),hair={areaMm2:3.3e-3,bending:2.1e-3,soundN:.64},side={longMm:4,rest:.93,buriedMm:40},world={fibre,lock:settings.locHold,radius:settings.curlRadius}
 let last=reachOf(side,hair,world,0);near(last,4*.93,1e-9,'reach without a pull');assert.equal(pullAt(side,hair,world,last-.1),0)
 for(const N of [1e-5,1e-4,1e-3,.01,.05,.1,.3,.6]){const mm=reachOf(side,hair,world,N);assert.ok(mm>last);near(pullAt(side,hair,world,mm)/N,1,1e-6,'pull at '+mm);last=mm}
 // The curl of a 4 mm hair opens by 0.28 mm at most; the rest is stretch and hair that comes out of the loc.
 assert.ok(last<4*1.6+choices.crimp*settings.locHold);assert.ok(coilScale(hair.bending,.93,settings.curlRadius)>0)
}

// 7. What the loc hides of a hair is no longer than the loc allows, and the crowd has both ways to give.
for(const {h,surface:f} of files.values()){
 const {records}=sim.living.scalp.learn(h.id),last=h.line.length-1,perMm=1/sim.settings.projection
 let rooted=0,slides=0,n=0,free=0
 for(let k=0;k<f.from.length;k+=7,n++){
  const one=rootingOf(f,k,{length:h.L,joints:last},{rate:sim.settings.rate,share:sim.settings.projection},records,settings),[a,b]=one.ends
  assert.ok(a.buriedMm>=0&&a.buriedMm<=f.joint[f.from[k]]/last*h.L*perMm+1e-9);assert.equal(!b,!!f.open[k]);if(b)assert.ok(b.buriedMm>=0&&b.buriedMm<=(1-f.joint[f.to[k]]/last)*h.L*perMm+1e-9&&!b.rooted)
  assert.ok(one.widthMm>.03&&one.widthMm<.13,'hair of '+one.widthMm+' mm');assert.ok(one.breakN>.05&&one.breakN<=one.soundN&&one.soundN<2.5,'snaps at '+one.breakN)
  rooted+=a.rooted;free+=!b;slides+=min(...one.ends.filter(Boolean).map(e=>holdOf(e,one,settings.locHold)))<one.breakN
  assert.deepEqual(rootingOf(f,k,{length:h.L,joints:last},{rate:sim.settings.rate,share:sim.settings.projection},records,settings),one,'another draw for the same hair')
 }
 assert.ok(rooted>.4*n&&rooted<.9*n&&slides>.05*n&&slides<.5*n,`${rooted} ${slides} of ${n}`)
 notes.push(`${h.id}: ${(100*rooted/n).toFixed(0)} % still in their root, ${(100*slides/n).toFixed(0)} % slide before they snap, ${free} with a free end`)
}

// 8. The way round a loc: a quarter turn on its surface, the same from every side, no other way with one bend is shorter, it changes with the hand just as its direction at the hand says, and the friction is that of a rope on a post.
{
 const post={at:[1,2,3],axis:[0,0,1],radius:4},on=(angle,r,z=0)=>[1+r*cos(angle),2+r*sin(angle),3+z],quarter=wayRound(on(0,4),on(PI/2,4),post)
 near(quarter.long,4*PI/2,1e-9,'a quarter turn');near(quarter.turn,PI/2,1e-9,'its angle');near(hypot(...quarter.way.map((x,k)=>x-[-1,0,0][k])),0,1e-9,'its direction');near(wayRound(on(0,4),on(.3,9),post).long,hypot(...on(0,4).map((x,k)=>x-on(.3,9)[k])),1e-12,'a way that nothing blocks')
 near(gripRound(PI/2,{wetness:0}),exp(.15*PI/2),1e-12,'friction of dry hair');near(gripRound(PI/2,{wetness:1}),exp(.34*PI/2),1e-12,'friction of wet hair');assert.equal(gripRound(0,{}),1)
 let turned=0
 for(let n=0;n<400;n++){
  const r1=4+(n%7)*.4,r2=4.001+(n%11)*.9,angle=(n+.5)/400*3.1,z=(n%5-2)*2.5,a=on(.4,r1),b=on(.4+(n%2?angle:-angle),r2,z),{long,way,turn}=wayRound(a,b,post),straight=hypot(...a.map((x,k)=>x-b[k]))
  assert.ok(long>=straight-1e-9);near(hypot(...way),1,1e-9,'length of the direction');near(wayRound(b,a,post).long,long,1e-9,'the way back');turned+=turn>0
  if(turn>0){let best=Infinity;for(let s=0;s<=200;s++)for(const q of [acos(4/r2),acos(4/r2)+(s-100)*.004]){const p=acos(4/r1)+(s-100)*.004,arc=angle-p-q;if(arc<0||p<0||q<0||p>acos(4/r1)+1e-12||q>acos(4/r2)+1e-12)continue;const flat=sqrt(r1*r1+16-8*r1*cos(p))+4*arc+sqrt(r2*r2+16-8*r2*cos(q));best=min(best,hypot(flat,z))}near(long,best,1e-6,'another way is shorter')}
  if(abs(turn)>1e-3||turn===0)for(const d of [[1,0,0],[0,1,0],[0,0,1]]){const h=1e-5,at=s=>wayRound(a,b.map((x,k)=>x+s*h*d[k]),post);if(at(1).turn>0===turn>0&&at(-1).turn>0===turn>0)near((at(1).long-at(-1).long)/(2*h),way[0]*d[0]+way[1]*d[1]+way[2]*d[2],1e-4,'direction at the hand')}
 }
 assert.ok(turned>150);near(wayRound(on(0,4),on(1,2),post).long,4,1e-9,'a hand in the loc counts as lying on it')
}

// 9. Names, places where a hair snaps, and what this file admits.
assert.equal(surfaceId('L01.06',123),'L01.06/S0124');assert.deepEqual(stretchOf('L01.06/S0124'),{owner:'L01.06',stretch:123});assert.deepEqual(stretchOf(surfaceId('R01.06',12345)),{owner:'R01.06',stretch:12345})
for(const wrong of ['L01.06/H0124','L01.06','/S0001','L01.06/S124','L01.06/S0000','L01.06/S00124',''])assert.equal(stretchOf(wrong),null,wrong)
{const all=new Set();for(let k=0;k<400;k++)for(const turn of [0,1]){const x=snapPlace({seed:9},k,turn);assert.ok(x>=.05&&x<=.95);assert.equal(x,snapPlace({seed:9},k,turn));all.add(x)}assert.ok(all.size>790)}
for(const {id,where,what,why,effect,evidence} of limits)assert.ok(id.startsWith('surface-')&&where&&what&&why&&effect&&['measured','derived','assumption'].includes(evidence))
console.log('Hairs on the surface of the locs: list, finder, hold and reach passed.',notes.join('; '),((performance.now()-began)/1000).toFixed(1)+' s')
