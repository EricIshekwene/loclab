// Is the turn of a neck told rightly? Slopes against small turns, no jump in any pose that
// a loc can reach, only one pose at rest, and hairs that lie round each other when wound.
import assert from 'node:assert/strict'
import test from 'node:test'
import {Turn,coil,coiled,coilsOf,limits,woundLength,woundPull,woundStiffness} from './turn.js'
import {uniform} from '../cycles.js'

const {PI,abs,acos,cos,hypot,max,min,sin,sqrt}=Math
const draw=(i,salt)=>2*uniform('turn',i,salt)-1,unit=v=>{const s=hypot(...v);return v.map(x=>x/s)},dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const around=(axis,angle)=>[cos(angle/2),...unit(axis).map(x=>x*sin(angle/2))]
const after=([a,b,c,d],[w,x,y,z])=>[a*w-b*x-c*y-d*z,a*x+b*w+c*z-d*y,a*y-b*z+c*w+d*x,a*z+b*y-c*x+d*w]
const small=v=>{const s=hypot(...v);return s?around(v,s):[1,0,0,0]}
const carried=(q,v)=>after(after(q,[0,...v]),[q[0],-q[1],-q[2],-q[3]]).slice(1)
const near=(a,b,limit,what)=>assert(abs(a-b)<=limit,`${what}: ${a} against ${b}`)
// A loc that lies flat on the scalp, one that stands, one that leaves it in between.
const rests=[{axis:[-.78,.57,.26],out:[-.09,.06,.99]},{axis:[0,0,1],out:[0,0,1]},{axis:[.5,-.3,.6],out:[.2,.1,.9]},{}]
/** A turn that a loc can reach: it leans up to 130 degrees from straight out and is wound by up to one turn. */
const pose=(rest,i)=>{
 const turn=new Turn(rest),out=turn.out,lean=130*PI/180*uniform('turn',i,1),round=2*PI*uniform('turn',i,2),wound=1.98*PI*draw(i,3)
 const across=unit(cross(out,abs(out[0])<.9?[1,0,0]:[0,1,0])),way=carried(around(out,round),across),first=[turn.first[0],-turn.first[1],-turn.first[2],-turn.first[3]]
 return {turn,lean,wound,q:after(after(around(way,lean),around(out,wound)),first)}
}

test('lean and winding are told as they were made, also past half a turn',()=>{
 for(const rest of rests)for(let i=0;i<60;i++){
  const {turn,lean,wound,q}=pose(rest,i),{way,rise}=turn.read(q)
  near(acos(min(1,max(-1,rise))),lean,1e-7,'lean [rad]');near(turn.wound,wound,1e-9,'winding [rad]')
  carried(q,turn.axis).forEach((x,k)=>near(way[k],x,1e-12,'direction of the loc'))
 }
})

test('near the place at rest the turn is the turn itself',()=>{
 for(const rest of rests){
  const turn=new Turn(rest)
  assert.deepEqual([...turn.at].map(x=>abs(x)),[0,0,0]);turn.map.forEach((x,k)=>near(x,k%4?0:1,1e-12,'slope at rest'))
  for(let i=0;i<20;i++){const v=[4,5,6].map(s=>1e-4*draw(i,s));turn.read(small(v));v.forEach((x,k)=>near(turn.at[k],x,2e-7,'small turn'))}
 }
})

test('slopes of place, winding and moments against small turns',()=>{
 const h=1e-5,K=new Float64Array(9),off={map:0,mine:0,bend:0,curl:0}
 for(const rest of rests)for(let i=0;i<60;i++){
  const {turn,q}=pose(rest,i),load=[7,8,9].map(s=>draw(i,s)),m=[0,0,0],n=[0,0,0]
  turn.read(q)
  const map=turn.map.slice(),mine=turn.mine.slice(),bend=turn.bend(load,new Float64Array(9)),curl=turn.curl(1.3,new Float64Array(9)),large=max(...map.map(abs)),slopes=[],curls=[]
  // A load and its moment belong together.
  turn.load(turn.moment(load,m),n);load.forEach((x,k)=>near(n[k],x,1e-9,'load that belongs to its own moment'))
  for(let a=0;a<3;a++){
   const [plus,minus]=[h,-h].map(x=>{turn.read(after(small([0,1,2].map(k=>k===a?x:0)),q));return {at:turn.at.slice(),wound:turn.wound,moment:turn.moment(load,[0,0,0]).slice(),mine:turn.mine.slice()}})
   for(let k=0;k<3;k++)off.map=max(off.map,abs((plus.at[k]-minus.at[k])/(2*h)-map[3*k+a])/large)
   off.mine=max(off.mine,abs((plus.wound-minus.wound)/(2*h)-mine[a]))
   slopes.push(plus.moment.map((x,k)=>(x-minus.moment[k])/(2*h)));curls.push(Array.from(plus.mine,(x,k)=>1.3*(x-minus.mine[k])/(2*h)))
  }
  const size=max(...bend.map(abs))
  for(let r=0;r<3;r++)for(let c=0;c<3;c++){off.bend=max(off.bend,abs((slopes[c][r]+slopes[r][c])/2-bend[3*r+c])/size);off.curl=max(off.curl,abs((curls[c][r]+curls[r][c])/2-curl[3*r+c]))}
 }
 for(const [name,limit] of [['map',1e-8],['mine',1e-7],['bend',1e-6],['curl',1e-6]])assert(off[name]<limit,name+' is off by '+off[name])
})

test('a loc that goes round its root is wound once, and a spring on lean and winding has one place of rest',()=>{
 // Led once round its root without rolling, a loc winds its roots by a whole turn: its pose is the one at rest again, but not its place.
 for(const rest of rests.slice(0,3)){
  const turn=new Turn(rest);let last=0
  for(let i=0;i<=200;i++){turn.read(around(turn.out,1.99*PI*i/200));assert(turn.wound>=last-1e-9&&turn.wound-last<.05,'the winding grows without a jump');last=turn.wound}
  near(last,1.99*PI,1e-9,'winding after a round [rad]')
 }
 // From every pose the spring leads back to the one place of rest: its moment is nowhere zero but there.
 let least=Infinity
 for(const rest of rests)for(let i=0;i<400;i++){
  const {turn,q}=pose(rest,i);turn.read(q)
  const far=hypot(...turn.at);if(far<.05)continue
  least=min(least,hypot(...turn.moment(turn.at,[0,0,0]))/far)
 }
 assert(least>.15,'a spring of stiffness 1 pulls back with at least '+least+' of its load')
})

test('hairs that are wound lie round each other: length, pull and stiffness belong together',()=>{
 const out=new Float64Array(3),h=1e-6
 for(const angle of [0,.5,1.57,1.6,2,2.61,2.62,3,6,12,-2,-6]){
  const [far,slope,bend]=coiled(angle,out).slice(),[a]=coiled(abs(angle)+h,new Float64Array(3)),[b]=coiled(abs(angle)-h,new Float64Array(3))
  near(slope,(a-b)/(2*h),1e-5,'slope of the wound part');assert(far>=0&&bend>=0&&far<=abs(angle))
  if(abs(angle)>coil.from+coil.soft)near(far,abs(angle)-coil.from,1e-12,'wound part past the change')
 }
 let offPull=0,offStiff=0
 for(let i=0;i<80;i++){
  // Straight way, direction of the loc and way round it; some hairs run right through the axis.
  const way=unit([10,11,12].map(s=>draw(i,s))),g=[13,14,15].map((s,k)=>4*draw(i,s)*(i%5?1:0)+(i%5?0:3*way[k])),far=3*uniform('turn',i,16),law=L=>.02*L*L,force=L=>.04*L
  const moved=step=>{const e=carried(small(step.slice(3,6)),way);return {g:g.map((x,k)=>x+step[k]),e,far:far+step[6]}},energy=s=>law(woundLength(...s.g,s.e,s.far))
  const pull=new Float64Array(7),K=new Float64Array(49),grad=s=>{const L=woundLength(...s.g,s.e,s.far);return woundPull(...s.g,s.e,s.far,L,new Float64Array(7)).map(x=>x*force(L))}
  const L=woundLength(...g,way,far);woundPull(...g,way,far,L,pull);woundStiffness(...g,way,far,L,force(L),.04,pull,K)
  const one=a=>x=>[0,1,2,3,4,5,6].map(k=>k===a?x:0),d=1e-5,large=max(...K.map(abs)),slopes=[]
  for(let a=0;a<7;a++){
   const plus=moved(one(a)(d)),minus=moved(one(a)(-d))
   offPull=max(offPull,abs((energy(plus)-energy(minus))/(2*d)-pull[a]*force(L))/(force(L)*max(1,L)))
   const p=grad(plus),q=grad(minus);slopes.push(Array.from(p,(x,k)=>(x-q[k])/(2*d)))
  }
  for(let r=0;r<7;r++)for(let c=0;c<7;c++)offStiff=max(offStiff,abs((slopes[c][r]+slopes[r][c])/2-K[7*r+c])/large)
 }
 assert(offPull<1e-7,'pull against the slope of the energy: '+offPull);assert(offStiff<1e-6,'stiffness against the slope of the pull: '+offStiff)
})

test('the length of a wound hair is that of a thread round a rope, and a bundle is as wide as its hairs need',()=>{
 // Height 4 mm, 2 mm across, two more turns at 0.5 mm from the axis. The small rounding of the axis adds its known part.
 const far=.5*4*PI;near(woundLength(2,0,4,[0,0,1],far),hypot(4,2+far),.03,'length [mm]')
 near(woundLength(2,0,4,[0,0,1],0),hypot(4,2),1e-12,'a hair that is not wound is straight')
 // 400 hairs of 98 x 58 um, spread over a disc of 2 mm: in a tight bundle they fill 0.7 of it.
 const n=400,local=new Float64Array(3*n),wide=new Float64Array(n).fill(98),thin=new Float64Array(n).fill(58)
 for(let i=0;i<n;i++){const r=2*sqrt((i+.5)/n),a=2.399963*i;local.set([r*cos(a),r*sin(a),.7*(i%7)],3*i)}
 const far2=coilsOf({local,wide,thin},[0,0,1]),edge=sqrt(n*.098*.058/4/coil.packing)
 near(max(...far2),edge,.01*edge,'edge of the tight bundle [mm]')
 near(far2[100]/far2[50],hypot(local[300],local[301])/hypot(local[150],local[151]),1e-9,'every hair keeps its place between middle and edge')
 // Hairs that fill their neck already stay where they are.
 const tight=coilsOf({local:local.map(x=>x/10),wide,thin},[0,0,1]);near(tight[200],hypot(local[600],local[601])/10,1e-12,'a tight bundle')
})

test('limits are complete',()=>{for(const {id,where,what,why,effect,evidence} of limits)assert(id&&where&&what&&why&&effect&&['measured','derived','assumption'].includes(evidence),id)})
