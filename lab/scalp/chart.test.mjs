// The flat maps that carry the movement of the skin: no seam, no stretched
// piece, and the same place in every direction of reading.
//
//   node --test lab/scalp/chart.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {beside,chartAbout,crown,directionAt,movementAt,placesOf,placeTo,radiusAt,sameMap,spotOn,towards,wayOn} from './chart.js'

const {abs,cos,hypot,max,PI,sin,sqrt}=Math,near=(a,b,most,what)=>assert.ok(abs(a-b)<=most,`${what}: ${a} instead of ${b}`)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],apart=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
/** Directions spread evenly over the head, down to an angle from the crown. */
function *directions(count,low=-.7){
 for(let k=0;k<count;k++){
  const z=1-2*(k+.5)/count,r=sqrt(1-z*z),turn=k*2.399963229728653
  if(z>low)yield [r*cos(turn),r*sin(turn),z]
 }
}
/** A grid that holds a made-up movement, and a distance or strain as fourth number. */
function grid(frame,half,n,of){
 const uv=placesOf(frame,half,n),data=new Float32Array(4*n*n)
 for(let k=0;k<n*n;k++)data.set(of(towards(uv[2*k],uv[2*k+1])),4*k)
 return {frame,half,n,data}
}
// A smooth movement of some millimetres, different in every direction.
const smooth=([x,y,z])=>[4*x*z+2*y,3*y*y-x,5*z-2*x*y,90+10*z]

test('a place and its direction belong together, also above the ears and behind the head',()=>{
 for(const e of directions(400,-2)){
  const [u,v]=placeTo(e);assert.ok(apart(towards(u,v),e)<1e-14)
  assert.ok(apart(towards(...placeTo(e.map(x=>37*x))),e)<1e-14,'any length of the direction will do')
 }
 for(const [u,v] of [[0,0],[-.36,-1.1],[1.35,.2],[-1.5,-2],[.1,2.4]]){
  const f=chartAbout(u,v),[a,b,c]=[f.slice(0,3),f.slice(3,6),f.slice(6)]
  for(const [x,y,want] of [[a,a,1],[b,b,1],[c,c,1],[a,b,0],[a,c,0],[b,c,0]])near(dot(x,y),want,1e-15,'frame')
  assert.ok(apart(c,towards(u,v))<1e-15,'the third one looks away from the head')
  const d=1e-6,right=towards(u+d,v),back=towards(u,v+d)
  assert.ok(dot(right,a)>.9*d&&abs(dot(right,b))<1e-11&&dot(back,b)>0&&abs(dot(back,a))<1e-11,'the first runs along u, the second along v')
  for(const e of directions(300,-2)){
   if(dot(e,c)<-.98)continue
   const spot=spotOn(f,...e,[0,0]),back=directionAt(f,...spot,[0,0,0])
   assert.ok(apart(back,e)<1e-12)
   near(hypot(...spot),wayOn(Math.acos(max(-1,Math.min(1,dot(e,c))))),1e-7,'distance from the middle of the map')
  }
 }
 assert.deepEqual(chartAbout(0,0).map(x=>x+0),crown)
})

test('pieces of equal size stay of equal size on a map',()=>{
 const f=chartAbout(-.4,-.9),d=1e-4
 for(const e of directions(200)){
  if(dot(e,f.slice(6))<-.8)continue
  const [a,b]=beside(e),at=(s,t)=>{const q=e.map((x,k)=>x+s*a[k]+t*b[k]),far=hypot(...q);return spotOn(f,...q.map(x=>x/far),[0,0])}
  const [p,q,r,s]=[at(d,0),at(-d,0),at(0,d),at(0,-d)]
  near(((p[0]-q[0])*(r[1]-s[1])-(p[1]-q[1])*(r[0]-s[0]))/(4*d*d),1,1e-6,'size of a small piece')
 }
})

test('two directions along the skin never flip from one place to the next',()=>{
 let most=0
 for(const e of directions(3000)){
  const [a,b]=beside(e)
  for(const [x,y,want] of [[a,a,1],[b,b,1],[a,b,0],[a,e,0],[b,e,0]])near(dot(x,y),want,1e-14,'square to each other')
  for(const way of [a,b]){const next=e.map((x,k)=>x+.01*way[k]),far=hypot(...next);most=max(most,apart(beside(next.map(x=>x/far))[0],a))}
 }
 // At 134 degrees from the crown they turn 2.4 times as fast as the place.
 assert.ok(most<.03,`they turn by ${most} within 0.01 rad`)
})

test('the movement between the places of a grid is right, all over the head',()=>{
 const wide=grid(crown,1.85,97,smooth),out=[0,0,0,0]
 let worst=0
 for(const e of directions(4000,cos(120*PI/180))){
  movementAt([wide,null],...e,out);worst=max(worst,apart(out,smooth(e)));assert.equal(out[3],0,'a wide grid knows no strain')
  near(radiusAt(wide,...e.map(x=>80*x)),smooth(e)[3],.02,'distance of the skin')
 }
 assert.ok(worst<.012,`${worst} mm`)
 // At its own places the grid gives back what it holds.
 for(const k of [0,1,2,3].map(x=>(30+9*x)*97+20+13*x)){
  const e=towards(...placesOf(crown,1.85,97).slice(2*k,2*k+2));movementAt([wide,null],...e,out)
  for(let c=0;c<3;c++)near(out[c],wide.data[4*k+c],2e-5,'at a place of the grid')
 }
 assert.deepEqual(movementAt([null,null],0,0,1,[9,9,9,9]),[0,0,0,0])
})

test('the movement runs out at the rim of the whole head, and the fine grid takes over without a step',()=>{
 const wide=grid(crown,1.85,97,smooth),frame=chartAbout(-.4,-1.05),half=wayOn(54/95),fine=grid(frame,half,97,e=>[...smooth(e).slice(0,3),.25]),out=[0,0,0,0],before=[0,0,0,0]
 // Down the forehead, over both edges of the fine grid, to the chin, where the wide one ends.
 let step=0,strain=0,most=0
 for(let k=0;k<=3000;k++){
  const v=1-k/1000;movementAt([wide,fine],...towards(-.4,v),out)
  if(k){step=max(step,apart(out,before));strain=max(strain,abs(out[3]-before[3]))}
  for(let c=0;c<4;c++)before[c]=out[c]
  most=max(most,out[3])
 }
 assert.ok(step<.012,`a step of ${step} mm in a thousandth of a radian`);assert.ok(strain<.02);near(most,.25,1e-6,'strain inside the fine grid')
 for(const v of [PI,-PI,-2.8])for(const u of [0,.1]){movementAt([wide,fine],...towards(u,v),out);assert.deepEqual(out,[0,0,0,0],'under the chin nothing moves')}
 let fade=0,last=apart(movementAt([wide,null],...towards(0,-2.1),before),[0,0,0])
 for(let v=-2.1;v>-2.4;v-=.001){const now=apart(movementAt([wide,null],...towards(0,v),out),[0,0,0]);fade=max(fade,abs(now-last));last=now}
 assert.ok(fade<.1,`a step of ${fade} mm at the rim`);assert.equal(last,0)
 assert.ok(sameMap(fine,{...fine,data:null})&&!sameMap(fine,wide)&&!sameMap(fine,{...fine,frame:chartAbout(-.4,-1)}))
})
