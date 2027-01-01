// Tests of the gliding scalp. Run: node lab/scalp/cap.test.mjs
//
// Compared with: the settings (force and slide at the crown), finite differences, the exact swing of a damped
// spring, and sums over a grid of sample points twice as fine. The taper is a small stand-in for regions.js.
import assert from 'node:assert/strict'
import {surface as point} from '../grid.js'
import {defaults} from './evidence.js'
import {Cap,limits} from './cap.js'

const began=performance.now(),found={},{PI,abs,cos,exp,hypot,max,min,sin,sqrt}=Math,settings=defaults()
/** Notes a measured number and stops the test when it is over its limit. */
const under=(name,value,limit)=>{found[name]=+value.toPrecision(3);assert(value<=limit,`${name}: ${value} is over ${limit}`)}
const surface=(u,v,out)=>{const p=point(u,v);out[0]=p.x;out[1]=p.y;out[2]=p.z}
/** 0 below a height of 30 mm above the middle of the ears, 1 from 60 mm on. */
const slideTaper=(u,v)=>{const p=[0,0,0];surface(min(max(u,-1.339),1.339),min(max(v,-1.119),2.199),p);const t=min(1,max(0,(p[2]-30)/30));return t*t*(3-2*t)}
const make=(options={})=>new Cap({surface,slideTaper,settings,...options}),out=[0,0,0]
const slide=(cap,u=0,v=0)=>{cap.slide(u,v,out);return hypot(...out)}
/** Glide of the crown under a force, mean of sideways and front to back. */
const pushed=(cap,F)=>{const both=[[1,0,0],[0,1,0]].map(way=>{cap.turn.fill(0);cap.load.fill(0);cap.loadAt(0,0,way.map(x=>F*x));const r=cap.solve();assert(r.converged,`no balance at ${F} N, ${r.leftNmm} N mm left`);return slide(cap)});return {both,mean:(both[0]+both[1])/2}}
/** What the settings ask for at the crown: F = resistance s + lock max(0, s - free)^2. */
const asked=F=>{let low=0,high=40;while(high-low>1e-9){const s=(low+high)/2;settings.slideResistance*s+settings.slideLock*max(0,s-settings.slideFree)**2<F?low=s:high=s}return low}

// ---- slides at the crown
{
 const cap=make(),fine=make({spacing:4}),table={}
 for(const F of [.5,1,2.5,5,10]){const now=pushed(cap,F),half=pushed(fine,F);table[`${F} N`]={sideways:+now.both[0].toFixed(2),frontToBack:+now.both[1].toFixed(2),asked:+asked(F).toFixed(2)};under(`half the sample spacing at ${F} N, share`,abs(now.mean/half.mean-1),.005)}
 found['slide at the crown, mm']=table
 under('free slide against the setting, share',abs(pushed(cap,.5).mean/asked(.5)-1),.01)
 under('2.5 N against the 7 mm of the plan, share',abs(pushed(cap,2.5).mean/7-1),.05)
 under('10 N against the 9 mm of the plan, share',abs(pushed(cap,10).mean/9-1),.05)
 // the glide stays along the skull, and grows with the settings
 cap.load.fill(0);cap.loadAt(.3,.4,[1,2,0]);cap.solve()
 for(const [u,v] of [[0,0],[.5,-.6],[-.8,1]]){cap.slide(u,v,out);const {normal}=cap.look(u,v);under(`glide off the skull at ${u}, ${v}, mm`,abs(out[0]*normal[0]+out[1]*normal[1]+out[2]*normal[2]),1e-12)}
 assert(pushed(make({settings:{...settings,slideFree:4}}),2.5).mean<pushed(make({settings:{...settings,slideFree:9}}),2.5).mean)
}
// ---- ears, brow line and neck stay put while the crown glides
{
 const cap=make(),p=[0,0,0]
 let still=0,count=0
 pushed(cap,10)
 for(let u=-1.33;u<=1.33;u+=.03)for(let v=-1.11;v<=2.19;v+=.04){surface(u,v,p);if(p[2]<30){still=max(still,slide(cap,u,v));count++}}
 assert(count>100);found['places near ears and neck that were looked at']=count
 under('largest glide where the scalp is tied down, mm',still,0)
}
// ---- a place outside the head map glides with the nearest place on its edge, however far outside it is
{
 const cap=make({slideTaper:()=>1}),[low,high]=cap.reach.u,[first,last]=cap.reach.v,edge=[0,0,0]
 cap.turn.set([.02,-.03,.01])
 let outside=0,apart=0
 for(let u=low-.5;u<high+.5;u+=.11)for(let v=first-.5;v<last+1;v+=.13){
  if(u>=low&&u<=high&&v>=first&&v<=last)continue
  cap.slide(min(max(u,low),high),min(max(v,first),last),edge);cap.slide(u,v,out);outside++
  assert(out.every(Number.isFinite),`the glide at ${u.toFixed(2)}, ${v.toFixed(2)} is not a number`)
  apart=max(apart,hypot(...out.map((x,k)=>x-edge[k])))
 }
 assert(outside>200);found['places outside the head map that were looked at']=outside
 under('glide outside the head map against its edge, mm',apart,0)
}
// ---- moment is the slope of the energy, stiffness the slope of the moment
{
 const cap=make()
 for(const turn of [[.01,.02,-.015],[.08,-.04,.05]]){
  cap.turn.set(turn);cap.begin(0);cap.evaluate();const m=cap.torque.slice(),K=cap.stiffness.slice(),h=1e-6
  for(let k=0;k<3;k++){
   const at=s=>{cap.turn.set(turn);cap.turn[k]+=s*h;cap.evaluate();return [cap.energy(),cap.torque.slice()]},[a,x]=at(1),[b,y]=at(-1)
   under(`energy slope, turn ${turn[k]}`,abs((a-b)/(2*h)-m[k])/hypot(...m),1e-6)
   for(let r=0;r<3;r++)assert(abs((x[r]-y[r])/(2*h)-K[3*r+k])<1e-6*abs(K[4*k])+1e-3)
  }
 }
}
// ---- let go: the swing of a damped spring, and rest afterwards
{
 const z=settings.slideDamping
 for(const [dt,limit] of [[.001,.002],[1/60,.06]]){
  const cap=make(),w=cap.rate,fast=w*sqrt(1-z*z)
  cap.loadAt(0,0,[0,.9,0]);cap.solve();const s0=(cap.slide(0,0,out),out[1]);cap.load.fill(0)
  let worst=0
  for(let i=1;i*dt<.4;i++){assert(cap.solve(dt).converged);cap.slide(0,0,out);const t=i*dt;worst=max(worst,abs(out[1]/s0-exp(-z*w*t)*(cos(fast*t)+z*w/fast*sin(fast*t))))}
  under(`swing at steps of ${(1000*dt).toFixed(0)} ms, largest error over the start`,worst,limit)
  found['time of one swing, s']=+(2*PI/fast).toFixed(3)
  for(let i=0;i<200;i++)cap.solve(dt)
  under(`left after 200 more steps of ${(1000*dt).toFixed(0)} ms, mm`,slide(cap),1e-2)
 }
 // steps that jump from short to long and back stay calm; endless time gives the balance at once
 const cap=make();cap.loadAt(0,0,[0,2.5,0]);const goal=(cap.solve(),slide(cap));cap.turn.fill(0);cap.solve(0);const start=slide(cap)
 assert(abs(start/goal-1)<1e-9)
 cap.load.fill(0);let top=0
 for(let i=0;i<60;i++){assert(cap.solve([.002,.05,.004,.3][i%4]).converged);top=max(top,slide(cap))}
 assert(top<=start);under('left after 60 steps of mixed length, mm',slide(cap),1e-6)
}
// ---- the end of a step found once more, because a hair has failed in it: the same as one step under the smaller pull
{
 const dt=1/90,pulled=(cap,F)=>{cap.load.fill(0);cap.loadAt(0,0,[F,0,F/3])},twice=make(),once=make(),jump=make(),all=[twice,once,jump]
 for(const cap of all)for(let i=1;i<=3;i++){pulled(cap,.2*i);assert(cap.solve(dt).converged)}
 const before=slide(once)
 pulled(twice,2);assert(twice.solve(dt).converged);pulled(twice,1.5);assert(twice.solve(dt,true).converged)
 pulled(once,1.5);assert(once.solve(dt).converged);const went=slide(once)-before
 const apart=()=>max(...['turn','speed','old','turnBefore','speedBefore'].flatMap(key=>[...once[key]].map((x,k)=>abs(x-twice[key][k])/(1e-3+abs(x)))))
 under('a step found twice against one step, share',apart(),1e-9)
 for(let i=0;i<30;i++)for(const cap of [twice,once])assert(cap.solve(dt).converged)
 under('the same 30 steps later, share',apart(),1e-9)
 // Without its mass the scalp would be where the pull holds it at rest, at once.
 pulled(jump,2);jump.solve(dt);pulled(jump,1.5);jump.solve(0);const jumped=slide(jump)-before
 found['glide in a step at 1.5 N, and when its end is found without mass, mm']=[+went.toFixed(2),+jumped.toFixed(2)]
 assert(went>0&&jumped>3*went,`the comparison shows no jump: ${jumped} against ${went} mm`)
}
// ---- store and go back
{
 const cap=make();cap.loadAt(0,0,[1,0,0]);cap.solve();cap.load.fill(0);for(let i=0;i<3;i++)cap.solve(.01)
 const saved=JSON.parse(JSON.stringify(cap.snapshot())),walk=()=>{for(let i=0;i<5;i++)cap.solve(.01);return slide(cap)},x=walk();cap.restore(saved);assert.equal(walk(),x)
}
assert(limits.length>5&&limits.every(x=>['id','where','what','why','effect','evidence'].every(key=>x[key])))
found.seconds=+((performance.now()-began)/1000).toFixed(1)
console.log('PASS gliding scalp',found)
