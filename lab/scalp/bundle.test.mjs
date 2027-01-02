// The hairs of one loc against statics, bisection, energy and fibre bundle theory.
// Run: node lab/scalp/bundle.test.mjs
import assert from 'node:assert/strict'
import {uniform} from '../cycles.js'
import {defaults,normalQuantile} from './evidence.js'
import {createBundle,leanLimit,limits,locWeight,straightest} from './bundle.js'
import {readyPhase} from './strand.js'

const settings=defaults(),{abs,exp,hypot,PI,sqrt,cos,sin,pow,log}=Math
const near=(value,wanted,tolerance,text)=>assert(abs(value-wanted)<=tolerance,`${text}: ${value}, wanted ${wanted} +- ${tolerance}`)

/** One loc as the engine draws it: pores spread over a disc, hairs gathered into a neck.
 * @param {number} count - number of hairs [none]
 * @param {number} seed - picks the loc [none]
 * @param {object} shape - {pad, neck, high, days, phases, weight, moment, smooth, wetness}: radius of the area of pores, radius of the neck, height of the neck, days since the last tightening, false for growing hairs only, load at rest and its moment, true for hairs drawn straight between two fingers, 1 for a soaked loc [mm, mm, mm, day, none, N, N mm, none, share]
 * @returns {object} the bundle and what it was made from
 * @equation length = straight distance at a fresh neck / 0.86 x (1 + 0.1 z) + 0.256 mm x days for growing hairs; the neck rises 0.12 mm per day
 * @source read from the drawn hairs of the engine: 704 hairs, contour 12.5 +- 1.9 mm, distance 10.7 +- 1.9 mm at a fresh neck
 * @limits for tests only
 */
function loc(count,seed,{pad=6.5,neck=3.6,days=0,high=7+.12*days,phases=true,weight=null,moment=[0,0,0],smooth=false,wetness=0}={}){
 const draw=(i,salt)=>uniform(seed,i,salt)+2**-33,array=f=>Float64Array.from({length:count},(_,i)=>f(i)),origin=[1,2,high]
 const records={u:array(i=>.1*draw(i,1)),v:array(i=>.1*draw(i,2)),position:new Float64Array(3*count),normal:new Float64Array(3*count)}
 const size=array(i=>1+settings.hairSpread*normalQuantile(draw(i,3))),point=new Float64Array(3*count)
 Object.assign(records,{wide:size.map(s=>s*settings.hairWide),thin:size.map(s=>s*settings.hairThin),
  holdFactor:array(i=>exp(settings.holdHairSpread*normalQuantile(draw(i,4)))),
  phase:array(i=>{const p=100*draw(i,5);return !phases?0:p<settings.readyShare?3:p<settings.restingShare?2:0})})
 const contour=new Float64Array(count),chord=new Float64Array(count)
 for(let i=0;i<count;i++){
  const r=sqrt(draw(i,6)),a=2*PI*draw(i,7),turn=.3*normalQuantile(draw(i,8))
  records.position.set([1+pad*r*cos(a),2+pad*r*sin(a),0],3*i);records.normal[3*i+2]=1
  point.set([neck*r*cos(a+turn),neck*r*sin(a+turn),.5*normalQuantile(draw(i,9))],3*i)
  chord[i]=hypot(...[0,1,2].map(k=>origin[k]+point[3*i+k]-records.position[3*i+k]))
  const fresh=hypot(origin[0]+point[3*i]-records.position[3*i],origin[1]+point[3*i+1]-records.position[3*i+1],point[3*i+2]+high-.12*days)
  contour[i]=smooth?chord[i]*(1.03+.01*draw(i,12)):Math.max(fresh/.97,fresh/.86*(1+.1*normalQuantile(draw(i,10))))+(records.phase[i]===0?.256*days*(1+.17*normalQuantile(draw(i,11))):0)
 }
 return {records,point,origin,contour,chord,bundle:createBundle({records,anchors:{point,origin},contour,chord,settings:{...settings,wetness},weight:weight&&{force:weight,moment}})}
}

// 1. A symmetric cone, against bisection with the exact hair law.
{
 const count=24,records={u:new Float64Array(count),v:new Float64Array(count),wide:new Float64Array(count).fill(98),thin:new Float64Array(count).fill(58),holdFactor:new Float64Array(count).fill(1),phase:new Float64Array(count),position:new Float64Array(3*count)}
 const point=new Float64Array(3*count),origin=[0,0,7]
 for(let i=0;i<count;i++){const a=2*PI*i/count;records.position.set([6*cos(a),6*sin(a),0],3*i);point.set([3*cos(a),3*sin(a),0],3*i)}
 const contour=new Float64Array(count).fill(hypot(3,7)/.8),cone=createBundle({records,anchors:{point,origin},contour,settings})
 for(const pull of [.002,.05,1,4]){
  let low=0,high=30
  for(let k=0;k<100;k++){const z=(low+high)/2,far=hypot(3,7+z);if(count*cone.ties.forceAt(0,far)*(7+z)/far+cone.standing[14]*z<pull)low=z;else high=z}
  const found=cone.settle([0,0,pull])
  assert(found.converged);near(found.shift[2],low,2e-3*low,'lift of a symmetric cone against bisection [mm]');near(hypot(found.shift[0],found.shift[1],...found.turn),0,1e-6,'a symmetric pull does not tilt')
 }
 // A twist about the axis turns the cone, draws it towards the skin like a rope, and does not move it sideways.
 const lifted=cone.settle([0,0,.05]).shift[2],twist=cone.settle([0,0,.05],[0,0,.02])
 assert(twist.converged&&twist.turn[2]>.05&&twist.shift[2]<lifted,'a twist turns the neck and shortens the roots');near(hypot(twist.shift[0],twist.shift[1]),0,1e-5,'a twist does not move it sideways')
 // Sideways stiffness of one upright hair, against the rod formulas 12 B/c^3, 6 B/c^2 and 4 B/c.
 const one=createBundle({records:{u:[0],v:[0],wide:[98],thin:[58],holdFactor:[1],phase:[0],position:[0,0,0],normal:[0,0,1]},anchors:{point:new Float64Array(3),origin:[0,0,8]},contour:[10],settings}),B=.8*2700*PI*.098*.058**3/64
 near(one.standing[0]/(12*B/512),1,1e-9,'shift');near(abs(one.standing[4])/(6*B/64),1,1e-9,'shift and turn');near(one.standing[21]/(4*B/8),1,1e-9,'turn');near(one.standing[14],0,1e-15,'no sideways part along the hair')
 one.drop(0);near(hypot(...one.standing),0,1e-15,'a hair that is gone does not stand')
}

// 2. Real shape: force and moment balance, checked with the exact law and fresh geometry.
const {bundle,records,point,origin,contour,chord}=loc(700,5,{days:30})
let worst=0
for(let trial=0;trial<40;trial++){
 const size=10*uniform(1,trial,1)**3+.01,up=.2+.8*uniform(1,trial,2),a=2*PI*uniform(1,trial,3),flat=sqrt(1-up*up)
 const force=[size*flat*cos(a),size*flat*sin(a),size*up],moment=[0,1,2].map(k=>size*1.5*(uniform(1,trial,4+k)-.5))
 const found=bundle.settle(force,moment)
 assert(found.converged,`trial ${trial}: ${found.missingN} N missing`)
 const moved=[...found.shift,...found.turn],missing=[...force,...moment].map((x,r)=>x-moved.reduce((s,q,k)=>s+bundle.standing[6*r+k]*q,0)),angle=hypot(...found.turn),axis=found.turn.map(x=>x/(angle||1))
 for(let i=0;i<700;i++){
  const p=[...point.subarray(3*i,3*i+3)],along=axis.reduce((s,x,k)=>s+x*p[k],0),cross=[axis[1]*p[2]-axis[2]*p[1],axis[2]*p[0]-axis[0]*p[2],axis[0]*p[1]-axis[1]*p[0]]
  const arm=p.map((x,k)=>x*cos(angle)+cross[k]*sin(angle)+axis[k]*along*(1-cos(angle))),d=arm.map((x,k)=>origin[k]+found.shift[k]+x-records.position[3*i+k]),far=hypot(...d)
  const exact=bundle.ties.forceAt(i,far),f=exact||Math.min(0,found.tension[i]),pull=d.map(x=>f*x/far)
  for(let k=0;k<3;k++)missing[k]-=pull[k]
  missing[3]-=arm[1]*pull[2]-arm[2]*pull[1];missing[4]-=arm[2]*pull[0]-arm[0]*pull[2];missing[5]-=arm[0]*pull[1]-arm[1]*pull[0]
 }
 worst=Math.max(worst,hypot(...missing.slice(0,3))/size,hypot(...missing.slice(3))/size)
}
assert(worst<1e-3,`forces and moments of the neck: ${worst} of the load is missing`)

// The stiffness of the neck against differences of the force on it, in pulled, twisted and pressed poses.
for(const [force,moment] of [[[1,0,5],[0,1,.5]],[[.02,.01,.03],[0,0,.01]],[[.01,0,-.6],[0,0,0]]]){
 bundle.settle(force,moment)
 const here=bundle.snapshot(),K=bundle.rigidity(),h=1e-5,size=Math.max(...K.map(abs))
 for(let a=0;a<6;a++){
  const [plus,minus]=[h,-h].map(step=>{
   const t=here.turn,c=cos(step),s=sin(step),i=(a+1)%3,j=(a+2)%3,turn=t.slice(),shift=here.shift.slice()
   if(a<3)shift[a]+=step
   else for(let k=0;k<3;k++){turn[3*i+k]=c*t[3*i+k]-s*t[3*j+k];turn[3*j+k]=s*t[3*i+k]+c*t[3*j+k]}
   bundle.restore({...here,shift,turn})
   return bundle.reaction()
  })
  for(let r=0;r<6;r++)near(-(plus[r]-minus[r])/(2*h),K[6*r+a],2e-4*size,`stiffness of the neck, row ${r}, column ${a}`)
 }
 bundle.restore(here)
}

// 3. The drawn pose is the balance under the loc's own weight, and the root hairs carry it.
const heavy=locWeight(18e3)
/** What holds a resting loc, added up hair by hair from the laws of a single hair and of a rod that is clamped at both ends.
 * @param {object} made - result of `loc` [none]
 * @returns {object} {hairs, bent, prop, aside}: pulls and pushes of the hairs, push of the bent hairs, push of the prop, how much of it is against moving aside, each as the load that it carries: three forces and three moments [N, N mm]
 * @equation hairs = sum f J; bent = slope of sum 2 B / c^3 (3 u.u - 3 c u.s + c^2 s.s) by differences; prop = slope of k (1 - cos angle) + p / (2 l^2) shift^2 by differences
 * @source the same laws as in bundle.js, written a second time
 * @limits for tests only
 */
function carried({bundle,records,point}){
 const out={hairs:[0,0,0,0,0,0],bent:[0,0,0,0,0,0],prop:[0,0,0,0,0,0]},{restReport:{way},hairs:law,prop}=bundle,cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,k)=>s+x*b[k],0)
 const hairs=Array.from({length:bundle.count},(_,i)=>{const d=[0,1,2].map(k=>[1,2,bundle.high][k]+point[3*i+k]-records.position[3*i+k]),c=hypot(...d);return {arm:[...point.subarray(3*i,3*i+3)],d:d.map(x=>x/c),c,B:law.bending[i]*bundle.rest[i],i}})
 for(const {arm,d,c,i} of hairs){
  const far=c+bundle.offset[i],squeezed=pow((1-c/bundle.contour[i])/(1-far/bundle.contour[i]),.8),f=bundle.ties.forceAt(i,far)||Math.min(0,bundle.ties.coilN[i]*(squeezed-1)),m=cross(arm,d)
  for(let k=0;k<3;k++){out.hairs[k]+=f*d[k];out.hairs[3+k]+=f*m[k]}
 }
 const firm=hairs.filter(({i})=>records.phase[i]!==readyPhase),stored=q=>firm.reduce((sum,{arm,d,c,B})=>{
  const v=cross(q.slice(3),arm).map((x,k)=>x+q[k]),along=dot(v,d),u=v.map((x,k)=>x-along*d[k]),s=cross(q.slice(3),d)
  return sum+2*B/c**3*(3*dot(u,u)-3*c*dot(u,s)+c*c*dot(s,s))
 },0)
 const aside=bundle.restReport.propN/(bundle.restReport.riseMm||1),leaning=q=>prop.stiffness*(1-cos(hypot(...q.slice(3))))+aside*(q[0]**2+q[1]**2+q[2]**2)/2
 for(let k=0;k<6;k++)for(const [name,energy] of [['bent',stored],['prop',leaning]]){const [plus,minus]=[1e-4,-1e-4].map(h=>energy(way.map((x,a)=>a===k?x+h:x)));out[name][k]=(plus-minus)/2e-4}
 return out
}
near(heavy,.0406,.001,'weight of a dry loc of 18 cm3 [N]');near(locWeight(18e3,1)/heavy,2.5,1e-12,'a soaked loc is 2.5 times as heavy')
for(const direction of [[0,0,1],[.6,0,.8],[1,0,0]]){
 const hung=loc(700,8,{days:30,weight:direction.map(x=>x*heavy)}),still=hung.bundle.settle(direction.map(x=>x*heavy))
 assert(still.converged);near(hypot(...still.shift),0,1e-4,'movement at the rest load [mm]')
 const tilted=hung.bundle.settle([0,heavy,0]);assert(tilted.converged&&hypot(...tilted.shift)>.01,'a tilted head moves the loc')
 if(!direction[0])assert(hung.bundle.prop.stiffness===0&&hung.bundle.restReport.leanDeg<5,'hairs alone carry a loc that hangs straight away from the skin')
}
// With a moment, as a loc that hangs to one side has it. A small one the hairs hold alone; a larger one tilts them as far as they may, and the prop holds the rest. This loc is twice as heavy as a usual one, in the last case it is soaked.
const resting=[],held=[]
for(const [times,moment] of [[1,[0,0,0]],[1,[.02,-.03,.01]],[1,[.3,.2,-.05]],[1,[-.8,.5,.1]],[2.5,[-1.6,1,.2]]]){
 const weight=[.6*times*heavy,0,-.8*times*heavy],made=loc(700,8,{days:30,weight,moment});made.bundle.high=made.origin[2]
 const {bundle:hung}=made,{restReport:report,prop}=hung,parts=carried(made),load=[...weight,...moment],size=k=>k<3?heavy:heavy*3
 load.forEach((x,k)=>near(parts.hairs[k]+parts.bent[k]+parts.prop[k],x,1e-5*size(k),`load ${k} at rest under a moment of ${moment} N mm`))
 assert(report.missingN<1e-9*heavy,'the resting pose was found')
 // Turning the neck and moving it aside both tilt the hairs. Each may do it by 15 degrees, and a prop helps only where that is not enough.
 const most=leanLimit.guessed*180/PI,long=hung.contour.reduce((sum,x)=>sum+x,0)/hung.count,tilts=[report.riseMm/long*180/PI,report.leanDeg]
 for(const [k,held] of [report.propN,report.propNmm].entries())assert(held?held>0&&abs(tilts[k]/most-1)<1e-8:tilts[k]<=most*(1+1e-8),`tilt of ${tilts[k]} degrees by ${k?'turning':'moving aside'}, the prop holds ${held}`)
 assert(report.propN>0===parts.prop.slice(0,3).some(x=>abs(x)>1e-9),'what the prop holds of the weight is told');assert(report.propNmm>0===prop.stiffness>0)
 assert(report.propN>0===times>1,'the hairs carry the whole weight of a dry loc, and not that of a soaked one')
 held.push(`${(100*report.propN/(times*heavy)).toFixed(0)} % of the weight and ${report.propNmm.toFixed(2)} N mm`)
 const still=hung.settle(weight,moment);assert(still.converged&&still.stable,'the resting pose is stable');near(hypot(...still.shift),0,1e-4,'movement at the rest load with a moment [mm]');near(hypot(...still.turn),0,1e-5,'turn at the rest load with a moment [rad]')
 // Without its weight the neck goes back to where the weight has moved it from. The stretch of a hair is counted along its direction in the drawn pose, so a part of the way is missing that shrinks with the square of the way: a hundredth of the load shows that the rest is right.
 const back=(share,{bundle:b}=loc(700,8,{days:30,weight:weight.map(x=>share*x),moment:moment.map(x=>share*x)}))=>{
  const free=b.settle([0,0,0]),went=[...free.shift,...free.turn.map(x=>3.6*x)],way=b.restReport.way.map((x,k)=>k<3?-x:-3.6*x),size=hypot(...way);assert(free.converged&&free.stable,'the pose without weight is stable')
  return {along:went.reduce((s,x,k)=>s+x*way[k],0)/size**2,off:hypot(...went.map((x,k)=>x-way[k]))/size}
 }
 const whole=back(1,made),small=back(.01);assert(whole.along>.3&&whole.along<1.1,`without its weight the neck goes ${whole.along} of the way back`);near(small.off,0,.02*times,'the neck without a hundredth of the load against the pose in which the hairs have their shape, as a share of the way')
 resting.push(`${report.riseMm.toFixed(1)} mm and ${report.leanDeg.toFixed(0)} degrees under ${hypot(...moment).toFixed(2)} N mm`)
}
// Hairs that are ready to fall hang loose at rest. They come out at the first touch, and the loc must not sink for it.
{
 const weight=[.6*heavy,0,.8*heavy],{bundle:hung,records:{phase}}=loc(700,8,{days:30,weight}),ready=[...phase.keys()].filter(i=>phase[i]===readyPhase)
 assert(ready.length>=3,`only ${ready.length} hairs are ready to fall`)
 for(const i of ready){assert(abs(hung.tension[i])<1e-15,`a hair that is ready to fall carries ${hung.tension[i]} N at rest`);hung.drop(i)}
 const left=hung.settle(weight);assert(left.converged);near(hypot(...left.shift),0,1e-4,'movement after the ready hairs are gone [mm]');near(hypot(...left.turn),0,1e-5,'turn after the ready hairs are gone [rad]')
}
const pressed=loc(700,8,{days:30,weight:[0,0,-heavy]}),sunk=pressed.bundle.settle([0,0,-heavy])
assert(sunk.converged);near(hypot(...sunk.shift),0,1e-4,'a loc that stands on its roots stays where it was drawn [mm]')
assert(pressed.bundle.atRest.every(x=>abs(x)<1e-3),'no hair of a standing loc pulls')
const deep=pressed.bundle.settle([0,0,-3]);assert(deep.converged&&deep.seatN>2,'a loc that is pressed down comes to rest on the skin')

// 4. Looser hairs carry less. Independent check of the sum: with slack spread evenly over S,
//    the force of N equal hairs is N E(x) / S, E = energy of one hair (10-L06 for any spring).
{
 const grown=loc(700,5,{days:30,phases:false}),pulled=grown.bundle.settle([0,0,6.3]),pairs=[]
 for(let i=0;i<700;i++)pairs.push([grown.chord[i]/grown.contour[i],pulled.tension[i]])
 pairs.sort((a,b)=>a[0]-b[0])
 const half=pairs.length>>1,sum=list=>list.reduce((s,p)=>s+p[1],0)/list.length
 assert(sum(pairs.slice(half))>1.3*sum(pairs.slice(0,half)),`tight half ${sum(pairs.slice(half))} N, loose half ${sum(pairs.slice(0,half))} N`)
 // Resting hairs did not grow in these 30 days, so they are the tight ones and carry more each.
 bundle.settle([0,0,6.3])
 const each=resting=>{const list=[...bundle.tension].filter((_,i)=>(records.phase[i]===2)===resting);return list.reduce((a,b)=>a+b,0)/list.length}
 assert(each(true)>3*each(false),`resting ${each(true)} N each, growing ${each(false)} N each`)
 const N=2000,S=2,same={u:new Float64Array(N),v:new Float64Array(N),wide:new Float64Array(N).fill(98),thin:new Float64Array(N).fill(58),holdFactor:new Float64Array(N).fill(1),phase:new Float64Array(N),position:new Float64Array(3*N)}
 const even=createBundle({records:same,anchors:{point:new Float64Array(3*N)},contour:new Float64Array(N).fill(20),chord:new Float64Array(N).fill(15),settings}),force=new Float64Array(N),slope=new Float64Array(N)
 for(const x of [.5,1.5,3]){
  const total=even.law(Float64Array.from({length:N},(_,i)=>15+x-S*(i+.5)/N),force,slope)
  near(total/(N*(even.ties.energy(0,15+x)-even.ties.energy(0,15+x-S))/S),1,3e-3,'pull of a bundle with even slack against the energy of one hair')
 }
}

// 5. Load at which a bundle gives way, against Daniels' exact recursion for equal sharing.
/** Mean strength per fibre of a small bundle with equal sharing.
 * @param {number} n - number of fibres [none]
 * @param {number} m - Weibull shape [none]
 * @returns {number} mean strength per fibre for scale 1 [ratio]
 * @equation G_p(x) = sum_i (-1)^(i+1) C(p,i) F(x)^i G_(p-i)(p x/(p-i)), mean = integral of 1 - G
 * @source Daniels 1945 as used in 10-L02 and 10-benchmarks B25
 * @limits signs alternate, so only for n up to about 12
 */
function daniels(n,m){
 /** Chance that p fibres give way below x per fibre.
  * @param {number} p - fibres left [none]
  * @param {number} x - load per fibre [ratio]
  * @returns {number} probability [share]
  * @equation as `daniels`
  * @source as `daniels`
  * @limits as `daniels`
  */
 const below=(p,x)=>{
  if(!p)return 1
  let sum=0,ways=1
  const F=-Math.expm1(-pow(x,m))
  for(let i=1;i<=p;i++){ways*=(p-i+1)/i;sum+=(i%2?1:-1)*ways*pow(F,i)*(i<p?below(p-i,p*x/(p-i)):1)}
  return sum
 }
 let mean=0
 for(let k=0;k<400;k++)mean+=(1-below(n,(k+.5)*2/400))*2/400
 return mean
}
near(daniels(2,5),.80495,1e-4,'recursion, 2 fibres');near(daniels(5,5),.71221,1e-4,'recursion, 5 fibres')
const strengths=[]
for(const [n,trials,wanted,tolerance] of [[2,6000,daniels(2,5),.01],[5,5000,daniels(5,5),.01],[700,1,.5984,.03]]){
 const same={u:new Float64Array(n),v:new Float64Array(n),wide:new Float64Array(n).fill(98),thin:new Float64Array(n).fill(58),holdFactor:new Float64Array(n).fill(1),phase:new Float64Array(n),position:new Float64Array(3*n)}
 const equal=createBundle({records:same,anchors:{point:new Float64Array(3*n),origin:[0,0,10]},contour:new Float64Array(n).fill(13),settings}),fresh=equal.snapshot()
 let mean=0
 for(let trial=0;trial<trials;trial++){
  equal.restore(fresh)
  for(let i=0;i<n;i++)equal.strength[i]=.3*pow(-log(1-uniform(n,trial*n+i,77)-2**-34),.2)
  // With equal sharing the k-th weakest hair goes at a pull of (hairs left) x (its strength).
  const peak=equal.tear([0,0,1]).peakN,exact=Math.max(...equal.strength.slice().sort().map((x,k)=>x*(n-k)))
  near(peak/exact,1,3e-4,'highest pull of one bundle against the sorted strengths')
  mean+=peak/(.3*n*trials)
 }
 strengths.push([n,mean,wanted]);near(mean,wanted,tolerance*wanted,`strength per fibre of ${n} equal hairs`)
}

// 6. Failures: one at a time, load handed on, caps reported, undo.
{
 const {bundle:pulled,records:roots}=loc(700,21,{days:30}),fresh=pulled.snapshot(),hand=[0,3,14]
 const events=pulled.fail({force:hand}),after=pulled.settle(hand)
 assert(!events.capped&&!events.stillOver&&!events.unsettled&&events.solves===events.length+1,'one solve for each failure')
 pulled.reaction().forEach((x,a)=>near(x,a<3?-hand[a]:0,1e-5,'the hairs that are left carry the whole pull'))
 for(const e of events){
  assert(e.forceN===Math.min(pulled.hairs.hold[e.hair],pulled.hairs.breakN[e.hair])&&pulled.tension[e.hair]===0)
  assert(e.type==='release'?e.arcMm===0:e.type==='break'&&e.arcMm>0&&e.arcMm<=contour.length&&pulled.hairs.breakN[e.hair]<pulled.hairs.hold[e.hair])
 }
 assert(after.tension.every((f,i)=>f<=pulled.strength[i]),'nothing is overloaded at the end')
 pulled.restore(fresh);assert.deepEqual(pulled.fail({force:hand}).map(e=>e.hair),events.map(e=>e.hair),'same input, same order')
 pulled.restore(fresh)
 if(events.length>2){const cut=pulled.fail({force:hand,most:2});assert(cut.length===2&&cut.capped&&cut.stillOver>0,'a cap is reported')}
 pulled.restore(fresh)
 const slip=pulled.fail({force:[0,0,20],handN:20});assert(slip.length===1&&slip[0].type==='slip'&&slip[0].forceN===settings.gripLimit,'a hand cannot pull harder than it grips')
 // Far too much for all roots: the loc comes off, hair by hair, and that is reported.
 const all=pulled.fail({force:[0,0,400]});assert(all.free&&all.length===700&&pulled.settle([0,0,1]).free,'a root that is torn out holds nothing')
 pulled.restore(fresh)
 // The caller's own solver: the hand comes back to its grip, then hairs are judged.
 let hand2=20
 const own=pulled.fail({handN:20,resolve:list=>{if(list.at(-1)?.type==='slip')hand2=settings.gripLimit;pulled.settle([0,0,hand2]);return {handN:hand2}}})
 assert(own[0].type==='slip'&&own.slice(1).every(e=>e.type!=='slip')&&roots.phase.length===700)
 pulled.restore(fresh);pulled.settle(hand)
 const answer=()=>{pulled.settle(hand);const extension=pulled.distance.slice();pulled.law(extension.map(()=>0),new Float64Array(700),new Float64Array(700));return {extension}}
 const outside=pulled.fail({extension:pulled.distance.slice(),resolve:answer})
 assert.deepEqual(outside.map(e=>e.hair),events.map(e=>e.hair),'an outside solver finds the same failures')
 // It can also end a call early. The hairs that are overloaded even then fail in the next call, and in the end the same ones have gone.
 const early=[],ends=[];let calls=0;pulled.restore(fresh);pulled.settle(hand)
 do{
  const some=pulled.fail({extension:pulled.distance.slice(),resolve:()=>({...answer(),enough:++calls%2===0})})
  assert(some.length&&some.capped===some.stillOver>0);early.push(...some);ends.push(some.capped)
 }while(ends.at(-1)&&ends.length<99)
 assert(ends.length>1&&!ends.at(-1),`${ends.length} calls`);assert.deepEqual(early.map(e=>e.hair),events.map(e=>e.hair),'the same hairs, in the same order')
 // Two locs in one list, as the skin solver holds them.
 const second=loc(300,22,{days:30}).bundle,both=new Float64Array(1000),pulls=new Float64Array(1000),slopes=new Float64Array(1000),alone=[new Float64Array(300),new Float64Array(300)]
 both.set(pulled.distance.map(d=>d+2));both.set(second.distance.map(d=>d+2),700)
 pulled.law(both,pulls,slopes);second.law(both,pulls,slopes,{start:700});second.law(both.slice(700),...alone)
 assert.deepEqual(pulls.slice(700),alone[0]);assert.deepEqual(slopes.slice(700),alone[1]);assert(pulls[5]>0)
 // Wet hair: softer, so the same pull lifts the neck further, and no early breaks.
 const wet=loc(700,21,{days:30,wetness:1}).bundle;pulled.restore(fresh)
 assert(wet.settle([0,0,6.3]).shift[2]>pulled.settle([0,0,6.3]).shift[2]&&wet.hairs.weak.every(x=>!x)&&pulled.hairs.weak.some(Boolean),'a wet loc gives more')
}

// 7. The pull test of the clinic: 50 to 60 hairs, 0.25 N in all, removes 0.44 +- 0.75 hairs (05-79, 05-80).
//    The fingers slide along the tress, so its hairs are straight and equally tight before they are pulled.
//    The same pull on the uneven hairs of a loc is printed next to it.
const removed=[true,false].map(smooth=>{
 let sum=0
 for(let k=0;k<400;k++)sum+=loc(50+Math.floor(11*uniform(3,k,1)),9000+k,{pad:2.5,neck:1.5,high:30,smooth}).bundle.fail({force:[0,0,.25]}).length/400
 return sum
})
near(removed[0],.44,.1,'hairs removed in a clinical pull test')

// 8. How a loc shares a pull, and speed.
const report=[]
for(const pull of [heavy,6.3,14.8]){
 const found=bundle.settle([0,0,pull]),share=bundle.loadShare()
 assert(found.converged);report.push(`${pull.toFixed(2)} N: neck rises ${found.shift[2].toFixed(2)} mm, largest pull ${(share.largest/share.mean).toFixed(1)} x the mean, top tenth carries ${(100*share.topTenth).toFixed(0)} %`)
}
let quickest=Infinity,steps=0,longest=0
const times=[]
const force=new Float64Array(700),slope=new Float64Array(700),far=bundle.distance.slice()
for(let k=0;k<300;k++){
 const a=k*.01,begin=performance.now(),found=bundle.settle([heavy*sin(a),0,heavy*cos(a)]),time=performance.now()-begin
 assert(found.converged);if(k>99){times.push(time);steps+=found.steps;longest=Math.max(longest,found.steps)}
}
for(let k=0;k<200;k++){const begin=performance.now();bundle.law(far,force,slope);quickest=Math.min(quickest,performance.now()-begin)}
times.sort((a,b)=>a-b)
assert(times[100]<1,`settle takes ${times[100]} ms`);assert(quickest<.3,`law takes ${quickest} ms`)
assert.throws(()=>createBundle({records,anchors:{point,origin},contour,chord:chord.map(x=>x+1),settings}),/spans/)
assert.throws(()=>createBundle({records,anchors:{point,origin},contour:contour.map((x,i)=>i===3?NaN:x),settings}),/Hair 3/)
bundle.law(far.map((d,i)=>i===4?NaN:d),force,slope);assert(Number.isNaN(force[4])&&!Number.isNaN(force[5]),'a broken distance is not hidden')
assert(!bundle.settle([NaN,0,0]).converged);assert.throws(()=>bundle.fail({extension:far.map((d,i)=>i===4?NaN:d),resolve:()=>null}),/not a number/)
bundle.restore({...bundle.snapshot(),shift:new Float64Array(3).fill(NaN)});assert(bundle.settle([0,0,1]).converged,'a broken pose is healed by starting again from the drawn one')
const tight=createBundle({records,anchors:{point,origin},contour:chord,chord,settings});assert(tight.restReport.lengthened===700);near(tight.contour[0]*straightest,chord[0],1e-9,'a hair drawn too straight is lengthened')
for(const entry of limits)for(const key of ['id','where','what','why','effect','evidence'])assert(entry[key]?.length,'limits entry without '+key)
assert(limits.every(entry=>['measured','derived','assumption'].includes(entry.evidence)))

console.log(`bundle: ok. balance within ${worst.toExponential(1)} of the load; strength per hair ${strengths.map(([n,a,b])=>`${n}: ${a.toFixed(3)} (theory ${b.toFixed(3)})`).join(', ')}; pull test removes ${removed[0].toFixed(2)} hairs (measured 0.44), from uneven hairs ${removed[1].toFixed(2)}; ${report.join('; ')}; a heavy loc at rest has moved its neck by ${resting.join(', ')}, and the prop holds ${held.join(', ')}; law ${quickest.toFixed(3)} ms, settle ${times[100].toFixed(2)} ms in half of the cases, ${times[190].toFixed(2)} ms in 95 % (other programs on the computer count too), ${(steps/200).toFixed(1)} steps on average and ${longest} when the loc tips over`)
