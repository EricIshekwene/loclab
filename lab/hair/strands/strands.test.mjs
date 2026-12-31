// The strand solver against theory and against published tests (table "How to test the
// engine against this" in 11-compute.md). Tolerances were written down before the runs, except
// for the sum of the pushes in the knot: that check came later and took over the 5 % beside it.
// Run: node --test lab/hair/strands/strands.test.mjs   (half a minute; needs clang for the native part)
// With SHOW=1 in front every measured number is printed, also those that pass.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {test} from 'node:test'
import {coilOf,limits,strandSolver,stiffnessOf,usualHair,wetFriction} from './solver.js'
import {patch} from './scenes.mjs'

const {abs,acos,atan2,cos,exp,hypot,log,max,min,round,sin,sqrt,PI}=Math
const solver=await strandSolver(),{open,reopen}=solver
const show=(text,got,want)=>{if(process.env.SHOW)console.log(`${text}: ${got} (${want})`)}
const near=(got,want,share,text)=>{show(text,got,want);assert(abs(got/want-1)<=share,`${text}: ${got}, wanted ${want} within ${100*share} %, off by ${(100*(got/want-1)).toFixed(2)} %`)}
const within=(got,want,gap,text)=>{show(text,got,want);assert(abs(got-want)<=gap,`${text}: ${got}, wanted ${want} +- ${gap}`)}
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i])
const young=4000,r=.035,rho=1.3e-9
let clang=true;try{execFileSync('clang',['--version'],{stdio:'ignore'})}catch{clang=false}

/** Rods held at given twist: the twist at which a small change of shape neither grows nor dies.
 * @param {Function} run - gives the growth of a small change for a twist [none]
 * @param {number} want - expected twist [any]
 * @returns {number} twist at which the growth is zero
 * @equation straight line between the two nearest runs, four times
 * @source none
 * @limits for tests only
 */
function threshold(run,want){
 let lo=.93*want,hi=1.07*want,a=run(lo),b=run(hi);assert(a<0&&b>0,`stable at 0.93 (${a}) and unstable at 1.07 (${b}) of the expected value`)
 for(let i=0;i<3;i++){const m=lo-(hi-lo)*a/(b-a),c=run(m);if(c<0){lo=m;a=c}else{hi=m;b=c}}
 return lo-(hi-lo)*a/(b-a)
}
/** Growth of the change of shape over two equal times. */
function growth(s,time){
 const way=(a,b)=>{let m=0;for(let i=0;i<a.length;i++)m+=(a[i]-b[i])**2;return sqrt(m)}
 s.advance(6*time,.05*time);const a=s.x.slice();s.advance(2*time,.05*time);const b=s.x.slice();s.advance(2*time,.05*time);return log(way(s.x,b)/way(b,a))
}

test('force and stiffness are the slopes of the energy',()=>{
 let seed=7;const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647-.5}
 for(const [curvature,twist] of [[[0,0],0],[[.9,.3],.4],[[0,0],2]]){
  const s=open({hairs:[{length:3,nodes:9,curvature,twist,halfWidth:.4,halfThickness:.3}],contacts:0})
  assert(s.energies().stored<1e-20,'the natural shape holds no energy')
  for(let i=0;i<s.x.length;i++)s.x[i]+=.16*rnd();s.step(1e-9)
  const {force,stiffness}=s.check(0,1e-5);assert(force<1e-6&&stiffness<1e-6,`force ${force}, stiffness ${stiffness}`)
 }
})

test('beam under its own weight (R47, 0.5 %)',()=>{
 const n=161,L=10,h=L/(n-1.5),{bendWide:B}=stiffnessOf({young,shear:1,halfWidth:r}),line=rho*PI*r*r
 for(const [weight,want] of [[1,.1246],[10,1.067],[100,5.888]]){
  // The hold acts to the middle of the first edge.
  const s=open({hairs:[{length:h*(n-1),nodes:n,along:[1,0,0],second:[0,0,1],young,shear:1500,halfWidth:r}],contacts:0,inertia:0,drag:1,gravity:[0,0,-weight*B/(line*L**3)]})
  s.hold(0).hold(1).holdSpin(0).advance(200*line*L**4/B,20*line*L**4/B);const e=3*(n-1)
  near(-s.x[e+2]/(s.x[e]-h/2),want,.005,`drop over reach at ${weight}`)
 }
})

test('coil pulled along its axis (R39, 1 %)',()=>{
 const k=1,turns=14,per=48,n=turns*per+1,h=2*PI/k/per,shear=young/3,{bendWide:B}=stiffnessOf({young,shear,halfWidth:r}),time=rho*PI*r*r*(h*n)**2/(B/1.5*k*k)
 for(const [stretch,force] of [[.2,.137],[.5,.397],[.8,.862],[1,1.5]]){
  // A little twist picks the hand of the helix, then the natural shape is made a flat ring.
  const s=open({hairs:[{length:h*(n-1),nodes:n,curvature:[k,0],twist:.05,along:[1,0,0],second:[0,1,0],young,shear,halfWidth:r}],contacts:0,inertia:0,drag:1})
  for(let i=0;i<n;i++)s.natural[3*i+2]=0;s.refresh().hold(0)
  for(let i=1;i<=20;i++){s.load[3*(n-1)+2]=force*B*k*k*i/20;s.advance(.2*time,.02*time)}
  s.advance(20*time,.5*time);const a=12*per,b=3*(n-1)-12*per,x=s.x
  near(hypot(x[b]-x[a],x[b+1]-x[a+1],x[b+2]-x[a+2])/((n-1-8*per)*h),stretch,.01,`stretch at force ${force}`)
 }
})

test('twisted ring leaves its plane at 2 pi sqrt(3) EI/GJ (R41, 1 %)',()=>{
 const N=80,R=3,shear=young/2.8,{bendWide:B,twist:C}=stiffnessOf({young,shear,halfWidth:r}),time=rho*PI*r*r*R**4/B,points=[]
 for(let i=0;i<N+2;i++)points.push([R*cos(2*PI*i/N),R*sin(2*PI*i/N),0])
 const got=threshold(angle=>{
  const s=open({hairs:[{points,natural:'straight',second:[0,0,1],young,shear,halfWidth:r}],tools:[{kind:'mover',from:[R,0,0]}],contacts:0,inertia:0,drag:1})
  const e=[0,1,2].map(c=>points[1][c]-points[0][c]),l=hypot(...e);s.hold(0).hold(1).holdSpin(0).hold(N,0).hold(N+1,0).holdSpin(N,0)
  s.tool(0,{turn:e.map(v=>v/l*angle/(.5*time))});s.advance(.5*time,time/120);s.tool(0,{turn:[0,0,0]});return growth(s,time)
 },2*PI*sqrt(3)*B/C)
 near(got,2*PI*sqrt(3)*B/C,.01,'twist [rad]')
})

test('twisted straight rod buckles at 2 pi EI/L, and at 8.987 EI/L between fixed ends (R46, 1 %)',()=>{
 const n=82,L=10,h=L/(n-2),shear=young/2.8,{bendWide:B,twist:C,stretch}=stiffnessOf({young,shear,halfWidth:r}),time=rho*PI*r*r*L**4/B/100
 for(const [fixed,factor] of [[false,2*PI],[true,8.98682]]){
  const got=threshold(moment=>{
   const s=open({hairs:[{length:h*(n-1),nodes:n,along:[1,0,0],second:[0,0,1],young,shear,halfWidth:r}],tools:[{kind:'mover'}],contacts:0,inertia:0,drag:1})
   s.hold(0).hold(1).holdSpin(0).holdSpin(n-2,0);if(fixed)s.hold(n-2).hold(n-1);else s.guide[n-2]=10*stretch/h // free to move, not to tilt
   s.tool(0,{turn:[moment*L/C/(.5*time),0,0]});s.advance(.5*time,time/120);s.tool(0,{turn:[0,0,0]})
   for(let i=2;i<n-2;i++){const u=(i-.5)/(n-2);s.x[3*i+1]+=1e-5*(1-cos(2*PI*u));s.x[3*i+2]+=1e-5*sin(2*PI*u)}
   return growth(s,fixed?time/4:time) // between fixed ends the change grows faster and would leave the small range
  },factor*B/L)
  near(got,factor*B/L,.01,'moment [N mm]')
 }
})

/** Elastica held above and pinned on the ground below, by shooting: an answer that owes nothing to the solver.
 * @returns {Array} list of {short, load, ratio, tip}: compression, push in EI/L2, sideways over push, tilt of the tip [rad]
 * @equation theta'' = -(T cos theta + N sin theta), theta(0) = 0, theta'(1) = 0, integral of sin theta = 0
 * @source 11-R34, R35: Romero 2021 give the same problem
 * @limits flat bending, no stretch
 */
function elastica(){
 const shoot=([N,T,k0])=>{const m=300,h=1/m,f=(a,k)=>[k,-(T*cos(a)+N*sin(a)),sin(a),cos(a)];let a=0,k=k0,x=0,z=0
  for(let i=0;i<m;i++){const p=f(a,k),q=f(a+h/2*p[0],k+h/2*p[1]),u=f(a+h/2*q[0],k+h/2*q[1]),s=f(a+h*u[0],k+h*u[1]),w=j=>h/6*(p[j]+2*q[j]+2*u[j]+s[j]);a+=w(0);k+=w(1);x+=w(2);z+=w(3)}return {tip:a,moment:k,x,short:1-z}}
 const det=(a,b,c)=>a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]),list=[];let y=[20.19,-.5,.3]
 for(let e=.002;e<=.4;e+=.002){
  const g=v=>{const s=shoot(v);return [s.moment,10*s.x,10*(s.short-e)]}
  for(let it=0;it<30;it++){const g0=g(y);if(max(...g0.map(abs))<1e-11)break
   const J=[0,1,2].map(j=>{const d=1e-6*(1+abs(y[j])),w=y.slice();w[j]+=d;return g(w).map((v,i)=>(v-g0[i])/d)}),D=det(...J),v=g0.map(q=>-q);y=y.map((q,i)=>q+det(...J.map((c,j)=>j===i?v:c))/D)}
  list.push({short:e,load:y[0],ratio:abs(y[1]/y[0]),tip:abs(shoot(y).tip)})
 }
 return list
}
const look=(list,key,value,out)=>{for(let i=1;i<list.length;i++){const a=list[i-1],b=list[i];if((a[key]-value)*(b[key]-value)<=0)return a[out]+(b[out]-a[out])*(value-a[key])/(b[key]-a[key])}return NaN}

test('stick and slip of a strip pressed on a rough plate (R34, R35: load 1 %, triple point 0.01)',()=>{
 const theory=elastica(),L=10,n=102,h=L/(n-1.5),a=.01,b=.03,{bendWide:B}=stiffnessOf({young,shear:1,halfWidth:a,halfThickness:b})
 within(look(theory,'tip',PI/2,'short'),.33,.005,'own elastica, compression');within(look(theory,'tip',PI/2,'ratio'),.36,.005,'own elastica, friction')
 for(const mu of [1,.38,.34,.2]){
  const s=open({hairs:[{length:h*(n-1),nodes:n,from:[0,0,h*(n-1)+sqrt(a*b)+1e-4],along:[0,0,-1],second:[1,0,0],young,shear:1500,halfWidth:a,halfThickness:b,scales:0}],
   tools:[{kind:'plane',from:[0,0,0],normal:[0,0,1],friction:mu,scales:0},{kind:'mover'}],selfSkip:-1,inertia:0,drag:1000,rounds:300,tolerance:1e-7,newtonSteps:4})
  for(let i=2;i<n;i++){const u=(i-1)/(n-2);s.x[3*i]+=1e-3*u*(1-u)}
  s.hold(0,1).hold(1,1).holdSpin(0,1).tool(1,{velocity:[0,0,-10]});const e=3*(n-1);let slip=NaN,flat=null
  const now=()=>{const x=s.x,f=s.tool(0).force;return {short:1-(x[2]-h/2-x[e+2])/L,load:-f[2]*L*L/B,ratio:abs(f[0]/f[2]),tip:PI/2-atan2(x[e-1]-x[e+2],abs(x[e]-x[e-3])),x:x[e]}}
  for(let i=0;i<360;i++){
   s.advance(.001,1e-3);const p=now();if(i===8&&mu===1){s.tool(1,{velocity:[0,0,0]});s.advance(.2,1e-2);const q=now();near(q.load,look(theory,'short',q.short,'load'),.01,'load just after buckling');near(q.load,20.2,.01,'buckling load [EI/L2]');s.tool(1,{velocity:[0,0,-10]})}
   if(!(slip>0)&&abs(p.x)>.02)slip=p.short;if(!flat&&!(slip>0)&&p.tip>=PI/2)flat=p
  }
  if(mu>=.38){assert(flat,`tip stays put until it lies flat at friction ${mu}`);within(flat.short,.33,.01,'compression at the triple point');within(flat.ratio,.36,.01,'friction at the triple point')}
  else{assert(!flat,`tip slides before it lies flat at friction ${mu}`);within(slip,look(theory,'ratio',mu,'short'),.01,`compression at which the tip slides at friction ${mu}`)}
 }
})

test('thread round a cylinder (R42, friction 0.2, 1 %)',()=>{
 const a=.02,mu=.2,R=5
 for(const [turns,want] of [[.5,1.87],[1,3.51],[2,12.3]]){
  const angle=2*PI*turns,rise=turns>.6?.3/(2*PI):0,h=.4,q=R+a,w=hypot(q,rise),m=round(angle*w/h),k=10,points=[],at=u=>[q*cos(u),q*sin(u),rise*u],to=u=>[-q*sin(u)/w,q*cos(u)/w,rise/w]
  for(let i=k;i>0;i--)points.push(at(0).map((v,c)=>v-to(0)[c]*h*i));for(let i=0;i<=m;i++)points.push(at(angle*i/m));for(let i=1;i<=k;i++)points.push(at(angle).map((v,c)=>v+to(angle)[c]*h*i))
  const n=points.length,pull=.005,s=open({hairs:[{points,natural:'straight',young,shear:1500,halfWidth:a,scales:0}],tools:[{kind:'cylinder',from:[0,0,0],to:[0,0,1],radius:R,friction:mu,scales:0},{kind:'mover'}],selfSkip:-1,inertia:0,drag:100,rounds:300,tolerance:1e-6})
  to(0).forEach((v,c)=>{s.load[c]=-v*pull});s.hold(n-1,1).tool(1,{velocity:to(angle).map(v=>10*v)});s.advance(.1,1e-3)
  const ratio=hypot(...s.pull(n-1).force)/pull;near(ratio,want,.01,`ratio of the pulls after ${turns} turns`);near(log(ratio)/angle,mu,.01,'friction found again')
 }
})

/** Overhand knot in a straight hair, pulled tight. Calls `look` with the state now and then.
 * @param {number} mu - friction [ratio] @param {number} until - ends at this e = sqrt(half width / loop radius)
 * @param {Function} look - gets {e, pull [EI/h2], force [N], short: hair taken up by the knot [mm], energy [N mm], push: sum over all places [N], s}
 */
function knot(mu,until,look,seg=.07){
 const {bendWide:B}=stiffnessOf({young,shear:1,halfWidth:r}),raw=[],size=.75
 for(let i=0;i<=20000;i++){const t=-2.1+4.2*i/20000;raw.push([size*(t**3-3*t),size*(t**4-4*t*t),size*.25*(t**5-10*t)])}
 const far=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);let total=0;for(let i=1;i<raw.length;i++)total+=far(raw[i],raw[i-1])
 const n=round(total/seg)+1,d=total/(n-1),points=[raw[0]];let done=0;for(let i=1;i<raw.length;i++){const l=far(raw[i],raw[i-1]);while(points.length<n&&done+l>=d*points.length-1e-9){const f=(d*points.length-done)/l;points.push(raw[i-1].map((v,c)=>v+(raw[i][c]-v)*f))}done+=l}
 const s=open({hairs:[{points,natural:'straight',young,shear:young/3,halfWidth:r,friction:mu,scales:0}],tools:[{kind:'mover'},{kind:'mover'}],inertia:0,drag:1e4,rounds:200,tolerance:1e-6,selfSkip:4})
 s.hold(0,0).hold(n-1,1);const a=points[0],b=points[n-1];s.tool(0,{velocity:[-2*a[0],-2*a[1],-4]});s.tool(1,{velocity:[-2*b[0],-2*b[1],4]});s.advance(.5,2e-3);s.tool(0,{velocity:[0,0,-4]});s.tool(1,{velocity:[0,0,4]})
 for(let k=0;k<200;k++){
  s.advance(.02,2e-3);const x=s.x,mid=(n-1)/2|0,half=round(.6/seg);let turn=0,way=0,all=0
  for(let i=1;i<n-1;i++){const p=[0,1,2].map(c=>x[3*i+c]-x[3*i-3+c]),q=[0,1,2].map(c=>x[3*i+3+c]-x[3*i+c]),lp=hypot(...p),lq=hypot(...q);all+=lp;if(abs(i-mid)<=half){turn+=acos(min(1,(p[0]*q[0]+p[1]*q[1]+p[2]*q[2])/lp/lq));way+=(lp+lq)/2}if(i===n-2)all+=lq}
  const e=sqrt(r*turn/way),end=3*(n-1),E=s.energies(),pull=(hypot(...s.pull(0).force)+hypot(...s.pull(n-1).force))/2
  look({e,pull:pull*r*r/B,force:pull,short:all-hypot(x[end]-x[0],x[end+1]-x[1],x[end+2]-x[2]),energy:E.bend+E.twist+E.stretch,push:s.contactsNow().reduce((sum,c)=>sum+c.push,0),s});if(e>=until)break
 }
}

test('overhand knot without friction: pull and push are the slopes of the energy (own check, 5 %)',()=>{
 const list=[];knot(0,.17,p=>list.push(p));const a=list[2],b=list.at(-1);let work=0
 for(let i=3;i<list.length;i++)work+=(list[i].force+list[i-1].force)/2*(list[i-1].short-list[i].short)
 near(work,b.energy-a.energy,.05,'work of the pull against the energy gained')
 // Only the taken up length d and the half width h set the size, so energy = EI/d G(h/d). A wider hair would push the
 // axes apart by 2 dh, so the sum of all pushes is half the slope of the energy with h: dG = 2 push d2/EI d(h/d).
 const {bendWide:B}=stiffnessOf({young,shear:1,halfWidth:r}),G=p=>p.energy*p.short/B;let sum=0
 for(let i=3;i<list.length;i++){const p=list[i-1],q=list[i];sum+=(p.push*p.short**2+q.push*q.short**2)/B*(r/q.short-r/p.short)}
 near(sum,G(b)-G(a),.05,'sum of all pushes against the slope of the energy with the width')
})

test('overhand knot, friction 0.1, against F h2/EI = e^4/2 + 0.0492 e^3 (R44, 15 %)',{todo:'the solver needs 1.7 to 1.9 times the pull of the formula, see README "What is open"'},t=>{
 const list=[],wanted=[[.15,4.2e-4],[.2,1.19e-3],[.25,2.72e-3]];knot(.1,.255,p=>list.push(p))
 const got=wanted.map(([e])=>look(list,'e',e,'pull'));t.diagnostic(`e 0.15, 0.20, 0.25: ${got.map(v=>v?.toExponential(3)).join(', ')}, formula ${wanted.map(w=>w[1]).join(', ')}, ratio ${got.map((v,k)=>(v/wanted[k][1]).toFixed(2)).join(', ')}`)
 wanted.forEach(([e,want],k)=>near(got[k],want,.15,`pull at e ${e}`))
})

test('Coulomb friction on a plate: with and against the scales, wet, and weight carried (1 %)',()=>{
 const {friction,scales}=usualHair,wet=wetFriction(usualHair);within(friction*(1-scales),.18,.001,'with the scales');near((1+scales)/(1-scales),2.1,.01,'against over with')
 near(wet.friction,1.45*friction,1e-9,'wet');near((1+wet.scales)/(1-wet.scales),2.52,.01,'wet, against over with')
 for(const [way,want] of [[1,friction*(1-scales)],[-1,friction*(1+scales)]]){
  // The plate slides along the hair: from root to tip is with the scales.
  const s=open({hairs:[{length:5,nodes:21,from:[0,0,.03],along:[1,0,0],second:[0,1,0]}],tools:[{kind:'plane',from:[0,0,0],normal:[0,0,1],friction,scales:1,velocity:[10*way,0,0]}],gravity:[0,0,-9810],inertia:.01,drag:100,tolerance:1e-7})
  s.hold(0);s.advance(.05,1e-3);const f=s.tool(0).force,{mass}=s.momentum();near(s.pull(0).force[2]-f[2],mass*9810,.01,'the plate and the holder carry the weight');near(abs(f[0]/f[2]),want,.01,'friction over push')
 }
})

test('momentum stays, energy never grows by itself',()=>{
 const coil={length:12,nodes:49,curvature:[.91,0],twist:.388},s=open({hairs:[{...coil,from:[0,0,0]},{...coil,from:[.3,2.3,.2]}],tolerance:1e-8,rounds:400,newtonSteps:5,newtonTolerance:1e-9})
 for(let i=0;i<49;i++){s.v[3*i+1]=300;s.v[3*(49+i)+1]=-200;s.v[3*(49+i)]=40}
 const start=s.momentum(),e0=s.energies().stored,size0=start.mass*300;let last=e0,met=0
 for(let k=0;k<400;k++){s.advance(2e-5,2e-5);const E=s.energies();met+=s.state().contacts;assert(E.stored<=last*(1+1e-6),`energy grew from ${last} to ${E.stored} in step ${k}`);last=E.stored}
 const end=s.momentum();assert(met>20,'the coils met')
 for(let c=0;c<3;c++)within(end.momentum[c]/size0,start.momentum[c]/size0,1e-4,`momentum ${'xyz'[c]}`)
 for(let c=0;c<3;c++)within(end.turning[c]/(size0*5),start.turning[c]/(size0*5),1e-2,`turning momentum ${'xyz'[c]}`)
 // Swinging beam: right beat, and the loss halves with the step.
 const n=41,L=10,h=L/(n-1.5),{bendWide:B}=stiffnessOf({young,shear:1,halfWidth:r}),line=rho*PI*r*r,beat=3.51602*sqrt(B/line)/L**2,T=2*PI/beat,lost=[]
 for(const parts of [400,800]){
  const s=open({hairs:[{length:h*(n-1),nodes:n,along:[1,0,0],second:[0,0,1],young,shear:1500,halfWidth:r}],contacts:0});s.hold(0).hold(1).holdSpin(0)
  const shape=u=>{const k=1.87510*u;return Math.cosh(k)-cos(k)-.734096*(Math.sinh(k)-sin(k))};for(let i=2;i<n;i++)s.v[3*i+2]=5*shape((i-.5)/(n-1.5))
  const e0=s.energies().stored;let cross=0,before=1,time=0;for(let k=0;k<2*parts;k++){s.step(T/parts);time+=T/parts;const z=s.x[3*n-1];if(before<0&&z>=0){cross=time-T/parts*z/(z-before);break}before=z}
  near(cross,T,.01,'beat of the swinging beam');lost.push(1-s.energies().stored/e0)
 }
 near(lost[0]/lost[1],2,.1,'loss with a step twice as long')
})

test('no hair jumps through another one',()=>{
 for(const brake of [0,1])for(const speed of [500,5000,50000]){
  const s=open({hairs:[{length:10,nodes:41,from:[-5,0,0],along:[1,0,0],second:[0,1,0]},{length:10,nodes:41,from:[.03,-5,.4],along:[0,1,0],second:[1,0,0]}],rounds:200,tolerance:1e-5,brake})
  s.hold(0).hold(1).hold(39).hold(40);for(let i=41;i<82;i++)s.v[3*i+2]=-speed
  const turns=s.winding(0,40,41,81);let last=turns,most=0,crossed=0,z=0
  for(let k=0;k<300;k++){s.advance(1/speed/100,1/speed/100);const now=s.winding(0,40,41,81);most=max(most,abs(now-last));last=now;const m=3*(41+20);z=min(z,s.x[m+2]-s.x[62]);if(s.x[m+2]<s.x[62]-.2)crossed=1}
  assert(most<.5&&!crossed,`at ${speed} mm/s, brake ${brake}, the winding jumped by ${most}`);assert(s.state().closest>.5,`two hairs came as near as ${s.state().closest} of their width`)
 }
 // A rubbed patch: the winding of every pair changes smoothly from step to step.
 for(const brake of [0,1]){const p=patch({side:3,length:12}),s=p.hold(open({...p.scene,brake}));p.rub(p.lower(s));const N=p.nodes,H=9,list=()=>{const o=[];for(let a=0;a<H;a++)for(let b=a+1;b<H;b++)o.push(s.winding(a*N,a*N+N-1,b*N,b*N+N-1));return o}
 let before=list(),most=0;for(let k=0;k<40;k++){s.advance(.01,1e-3);const now=list();now.forEach((v,i)=>{most=max(most,abs(v-before[i]))});before=now}
 assert(most<.5,`the winding of a pair jumped by ${most}`);assert(s.state().rejected+s.state().steps>100)}
})

test('brake: a place that jumps is held back alone, and the shape at rest is the same',async()=>{
 // A hook hangs on a hair that is held at both ends. Its root is pulled away until it slips off and springs back.
 const R=.5,seg=.2,pts=Array.from({length:16},(_,i)=>[0,-3+i*seg,R]);for(let i=1;i<=12;i++){const u=i*seg/R;pts.push([.24*u/(2*PI),R*sin(u),R*cos(u)])}
 const run=brake=>{
  const s=open({hairs:[{points:Array.from({length:33},(_,i)=>[-4+i*.25,0,0]),natural:'as given',second:[0,1,0]},{points:pts,natural:'as given',second:[1,0,0]}],tools:[{kind:'mover',velocity:[0,-20,0]}],inertia:.01,drag:2e4,tolerance:1e-4,rounds:60,newtonSteps:1,brake})
  s.hold(0).hold(1).hold(31).hold(32).hold(33,0).hold(34,0).holdSpin(33,0);let touched=0;for(let k=0;k<15;k++){s.advance(.01,1e-3);touched=max(touched,s.contactsNow().length)}
  s.tool(0,{velocity:[0,0,0]});s.advance(.4,1e-3);return {s,touched}
 }
 const a=run(0),b=run(1);let worst=0;for(let i=0;i<a.s.x.length;i++)worst=max(worst,abs(a.s.x[i]-b.s.x[i]))
 assert(a.touched>0&&b.touched>0&&!a.s.contactsNow().length&&!b.s.contactsNow().length,'the hook hung on the hair and is free now')
 assert(a.s.state().again<5&&b.s.state().again>10&&b.s.state().braked===0,`the brake worked (${b.s.state().again} times) and is off at rest`);assert(worst<1e-6,`at rest the shapes differ by ${worst} mm`)
 // A dense block that is pressed: the hairs come no nearer to each other with the brake. (In a block this small it saves no time, see README.)
 const {start}=await import('./studies/inside.mjs'),dense=brake=>{
  const {scene,size,list}=start({period:6,rows:8,sites:8,passes:4,first:.05,seed:3}),s=open({...scene,brake});for(const h of list)s.hold(h.start).hold(h.start+h.nodes-1);s.advance(.01,1e-3)
  for(let k=0;k<6;k++){for(let i=0;i<s.x.length;i++)if(i%3)s.x[i]*=.98;size[1]*=.98;size[2]*=.98;s.set('wrap',size);s.advance(.002,1e-3)}return s.state()
 }
 const slow=dense(0),quick=dense(1);show('tries with the brake',quick.steps+quick.rejected,`${slow.steps+slow.rejected} without; nearest ${quick.closest} and ${slow.closest}`)
 assert(quick.again>10&&quick.closest>.95*slow.closest,`hairs came as near as ${quick.closest} of their width, ${slow.closest} without the brake`)
})

test('links: two hairs wound round each other are found with their turns and force',()=>{
 // Once at rest in the wound shape, once with straight hairs that are forced into it and spring open.
 for(const brake of [0,1])for(const natural of ['as given','straight']){
 const turns=3,n=121,R=.0352,pitch=2.5,line=side=>Array.from({length:n},(_,i)=>{const z=9*i/(n-1),u=2*PI*max(0,min(turns,(z-.75)/pitch))+side*PI;return [R*cos(u),R*sin(u),z]})
 const s=open({hairs:[{points:line(0),natural,halfWidth:r,scales:0},{points:line(1),natural,halfWidth:r,scales:0}],tools:[{kind:'mover',velocity:[0,0,4]}],inertia:.01,drag:1e4,tolerance:1e-6,rounds:300,brake})
 s.hold(0).hold(1).hold(n).hold(n+1).hold(n-2,0).hold(n-1,0).hold(2*n-2,0).hold(2*n-1,0).advance(.01,2e-4)
 near(abs(s.winding(0,n-1,n,2*n-1)),turns,.06,'turns of the whole pair');const [link]=s.linksNow(3);assert(link&&link.linked&&link.a===0&&link.b===1,'one linked pair');assert(link.force>0&&link.contacts>3)
 const push=s.contactsNow().filter(c=>c.other>=0).reduce((sum,c)=>sum+hypot(c.push,c.rub),0);near(link.force,push,1e-9,'force of the link is the sum of its places')
 }
})

test('same numbers for any number of threads, natively and in WebAssembly',{skip:!clang&&'no clang here'},async()=>{
 const {nativeRun}=await import('./native.mjs'),p=patch({side:5}),s=p.hold(open(p.scene));p.rub(p.lower(s));const start=s.save(),plan={seconds:.1,step:1e-3}
 const [one,four]=[1,4].map(threads=>nativeRun(start,{...plan,threads}));assert(one.report.contacts>20&&one.report.nodes===2025);assert(same(one.bytes,four.bytes),'1 and 4 threads');assert(same(nativeRun(start,{...plan,threads:3}).bytes,one.bytes),'3 threads')
 const again=reopen(start);again.advance(.1,1e-3);assert(same(again.save(),one.bytes),'WebAssembly and native');s.advance(.1,1e-3);assert(same(s.save(),one.bytes),'going on and reading from a file')
})

test('bad input is refused, not computed',()=>{
 const hair={length:5,nodes:11};assert.throws(()=>open({hairs:[]}));assert.throws(()=>open({hairs:[{length:5,nodes:2}]}));assert.throws(()=>open({hairs:[{...hair,young:NaN}]}));assert.throws(()=>open({hairs:[{...hair,from:[0,NaN,0]}]}))
 assert.throws(()=>open({hairs:[hair],gravity:[0,0,Infinity]}));assert.throws(()=>open({hairs:[hair],wind:3}));assert.throws(()=>open({hairs:[hair],tools:[{kind:'comb'}]}));assert.throws(()=>reopen(new Uint8Array(64)))
 const s=open({hairs:[hair]});s.x[7]=NaN;assert.equal(s.step(1e-3),false);assert.throws(()=>s.advance(.01,1e-3))
 assert(Object.keys(limits).length>5);within(coilOf(.91,.388).radius,.93,.001,'coil radius')
})
test('borders that wrap round: a hair meets the copy of a hair from the other side, and far borders change nothing',async()=>{
 const {open}=await strandSolver(),coil=(x,y,extra)=>({points:Array.from({length:49},(_,i)=>[x,y,i*.25]),natural:'curl',second:[1,0,0],curvature:[.914,0],twist:.383,...extra}),how={inertia:.01,drag:2e4,tolerance:1e-5}
 const run=(xs,wrap)=>{const s=open({hairs:xs.map(([x,y],k)=>coil(x,y,k?{twist:-.383,second:[-1,.2,0]}:{})),...how,...(wrap&&{wrap})});for(let k=0;k<xs.length;k++)s.hold(s.start[k]).holdSpin(s.start[k]);s.advance(.05,1e-3);return s}
 // Two coils .5 mm apart: once side by side, once with the border of a patch of 10 x 8 mm between them.
 const near=run([[4.8,0],[5.3,.2]]),over=run([[4.8,0],[-4.7,-7.8]],[10,8]),free=run([[4.8,0],[-4.7,-7.8]]);let worst=0,moved=0
 for(let i=0;i<49;i++)for(const [c,shift] of [[0,10],[1,8],[2,0]]){worst=Math.max(worst,Math.abs(near.x[3*i+c]-over.x[3*i+c]),Math.abs(near.x[3*(49+i)+c]-over.x[3*(49+i)+c]-shift));moved=Math.max(moved,Math.abs(over.x[3*i+c]-free.x[3*i+c]))}
 assert.ok(near.contactsNow().length>0&&over.contactsNow().length===near.contactsNow().length,'they touch');assert.ok(worst<1e-6,`differ by ${worst} mm`);assert.ok(moved>.01,`without the border nothing pushes: ${moved}`)
 assert.ok(Math.abs(near.winding(0,48,49,97)-over.winding(0,48,49,97,[10,8]))<1e-6)
 const wide=run([[4.8,0],[5.3,.2]],[500,500]);assert.deepEqual(wide.x,near.x)
 for(const wrap of [[1,8],[10],[-10,8]])assert.throws(()=>near.set('wrap',wrap),/wrap needs/)
})
test('borders that wrap round along the third axis too: a block of an endless loc',async()=>{
 const {open}=await strandSolver(),coil=(y,z,extra)=>({points:Array.from({length:49},(_,i)=>[i*.25,y,z]),natural:'curl',second:[0,1,0],curvature:[.914,0],twist:.383,...extra}),how={inertia:.01,drag:2e4,tolerance:1e-5}
 const run=(at,wrap,aside=0)=>{const s=open({hairs:at.map(([y,z],k)=>{const h=coil(y,z,k?{twist:-.383,second:[0,-1,.2]}:{});for(const p of h.points)p[1]+=aside;return h}),...how,...(wrap&&{wrap})});for(let k=0;k<at.length;k++)s.hold(s.start[k]).holdSpin(s.start[k]);s.advance(.05,1e-3);return s}
 // The same two coils, lying: once side by side, once with the lower and upper border of a block of 8 x 10 mm between them.
 const near=run([[0,4.8],[.2,5.3]]),over=run([[0,4.8],[-7.8,-4.7]],[0,8,10]),free=run([[0,4.8],[-7.8,-4.7]]);let worst=0,moved=0
 for(let i=0;i<49;i++)for(const [c,shift] of [[0,0],[1,8],[2,10]]){worst=Math.max(worst,Math.abs(near.x[3*i+c]-over.x[3*i+c]),Math.abs(near.x[3*(49+i)+c]-over.x[3*(49+i)+c]-shift));moved=Math.max(moved,Math.abs(over.x[3*i+c]-free.x[3*i+c]))}
 assert.ok(near.contactsNow().length>0&&over.contactsNow().length===near.contactsNow().length,'they touch');
 // Two hairs that slide past each other make a great deal of any difference. The measure is what rounding alone does: the plain scene, moved by 1e-13 mm.
 const again=run([[0,4.8],[.2,5.3]],null,1e-13);let own=0;for(let i=0;i<294;i++)own=Math.max(own,Math.abs(again.x[i]-near.x[i]))
 assert.ok(own<1e-4&&worst<Math.max(1e-6,5*own),`differ by ${worst} mm, rounding alone by ${own}`);assert.ok(moved>.01,`without the border nothing pushes: ${moved}`)
 assert.throws(()=>near.set('wrap',[10,8,1]),/wrap needs/);assert.throws(()=>near.set('wrap',[10,8,9,9]),/wrap needs/)
})
