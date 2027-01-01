import assert from 'node:assert/strict'
import test from 'node:test'
import {alike,coil,curl,line,thickness,tightness} from './fibre.js'
import {usual} from './variables.js'
import {coilOf} from './strands/solver.js'

const mean=v=>v.reduce((a,b)=>a+b,0)/v.length,sd=v=>{const m=mean(v);return Math.sqrt(mean(v.map(x=>(x-m)**2)))},even={...usual,curlSpread:0,curlAlong:0,flipChance:0}
test('coil of 4C: 6.34 mm of hair per turn, pitch 2.45, radius 0.93 (02-COI-001 to 006), the same numbers as in the strand solver',()=>{
 const c=coil(usual);assert.ok(Math.abs(c.radius-.93)<.005&&Math.abs(c.pitch-2.447)<.01&&Math.abs(c.curvature-.914)<.01&&Math.abs(c.twist-.383)<.002,JSON.stringify(c))
 const s=coilOf(c.curvature,c.twist);assert.ok(Math.abs(s.radius-c.radius)<1e-12&&Math.abs(s.pitch-c.pitch)<1e-12)
})
test('the line of an even coil is the exact helix',()=>{
 const n=401,step=.25,{curvature,twist}=curl(even,1,5,0,0,step,n),c=coil(even),p=line(curvature,twist,step)
 // Middle of the coil from places one half turn apart; distance of all places from the axis; rise per turn.
 const turns=(n-1)*step/even.turnMm,end=[0,1,2].map(i=>p[3*(n-1)+i]),far=Math.hypot(...end),rise=turns*c.pitch
 assert.ok(Math.abs(far-Math.hypot(rise,2*c.radius*Math.sin(Math.PI*turns)))<.02*rise,`${far} ${rise}`)
 let l=0;for(let i=1;i<n;i++)l+=Math.hypot(p[3*i]-p[3*i-3],p[3*i+1]-p[3*i-2],p[3*i+2]-p[3*i-1]);assert.ok(Math.abs(l/((n-1)*step)-1)<.004,`length ${l}`)
 const q=line(curl(even,1,5,0,0,.0625,1601).curvature,curl(even,1,5,0,0,.0625,1601).twist,.0625);let worst=0;for(let i=0;i<n;i++)worst=Math.max(worst,Math.hypot(...[0,1,2].map(j=>p[3*i+j]-q[12*i+j])));assert.ok(worst<.15,`0.25 mm steps against 0.0625: ${worst} mm after 100 mm`)
})
test('a hair grows at its root only: old places keep curl, hand and noise',()=>{
 const v={...usual,flipChance:.4},young=curl(v,9,77,2,30,-.25,121),old=curl(v,9,77,2,55,-.25,221) // from the skin to the tip
 for(let i=0;i<121;i++){assert.equal(old.curvature[100+i],young.curvature[i]);assert.equal(old.twist[100+i],young.twist[i])}
 const up=curl(v,9,77,2,0,.25,221);for(let i=0;i<221;i++){assert.equal(up.curvature[i],old.curvature[220-i]);assert.ok(Math.abs(up.twist[i]-old.twist[220-i])<1e-6,`${i} ${up.twist[i]} ${old.twist[220-i]}`)}
})
test('chance: spread between hairs and along a hair, flips per turn, both hands alike',()=>{
 const t=Array.from({length:6000},(_,k)=>Math.log(tightness(usual,3,k,0)));assert.ok(Math.abs(sd(t)-.13)<.006,`${sd(t)}`)
 const twin=Array.from({length:6000},(_,k)=>[Math.log(tightness(usual,3,k,0)),Math.log(tightness(usual,3,k,1))]),r=mean(twin.map(([a,b])=>(a-mean(t))*(b-mean(t))))/sd(t)**2;assert.ok(Math.abs(r-.81)<.04,`next hair of the same hole: ${r}`)
 const v={...usual,curlSpread:0,flipChance:.3},n=1200,step=.5;let flips=0,left=0,places=0;const logs=[],near=[],far=[]
 for(let h=0;h<300;h++){const {curvature:k,twist:w}=curl(v,4,h,0,0,step,n);left+=w[3]<0?1:0;for(let i=1;i<n;i++)if(w[i]*w[i-1]<0||(w[i]===0&&w[i-1]!==0))flips++;places+=(n-1)*step/v.turnMm;for(let i=0;i<n;i+=16)logs.push(Math.log(k[i]));for(let i=0;i+48<n;i+=48){near.push([Math.log(k[i]),Math.log(k[i+2])]);far.push([Math.log(k[i]),Math.log(k[i+40])])}}
 assert.ok(Math.abs(flips/places-.3)<.02,`flips per turn ${flips/places}`);assert.ok(Math.abs(left/300-.5)<.1);assert.ok(Math.abs(sd(logs)-.12)<.006,`${sd(logs)}`)
 const link=p=>{const m=mean(logs);return mean(p.map(([a,b])=>(a-m)*(b-m)))/sd(logs)**2};assert.ok(link(near)>.9&&Math.abs(link(far))<.06,`1 mm ${link(near)}, ${20} mm ${link(far)}, alike over ${alike} mm`)
})
test('thickness: fine start, full after 70 mm, a fifth less section at the end of growth, and the measured section in the mean',()=>{
 const at=(mm,share)=>thickness(usual,mm,share)**2,near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} instead of ${b}`);near(thickness(usual,0,0)/thickness(usual,70,0),.4);near(at(300,1)/at(300,0),.8)
 near(mean(Array.from({length:101},(_,i)=>at(200,i/100))),1)
})
