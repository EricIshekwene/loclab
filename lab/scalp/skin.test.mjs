// Tests of the skin sheet. Run: node lab/scalp/skin.test.mjs
//
// Compared with: fixtures/reference-axisymmetric.json, made by another solver that shares no code with it (flat sheet,
// ring by ring, check/axisymmetric.py); finite differences; an energy and a tally of moments that are written out a second time in skin.js;
// laws of mechanics (balance, equal exchange of load and place, work = energy); the measured easing of skin 02-V01, 02-V03, 02-V07, 02-V17.
// The areas of the scalp and the hairs are small stand-ins, so that this file tests the sheet only.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {surface as point} from '../grid.js'
import {uniform} from '../cycles.js'
import {defaults} from './evidence.js'
import {Cap} from './cap.js'
import {SkinSheet,limits,makeWindow,relaxation,relaxedShare,skinLaws,tipFactor} from './skin.js'
import {coilsOf} from './turn.js'

const began=performance.now(),found={},{PI,abs,cos,exp,hypot,max,min,sign,sin,sqrt}=Math
const settings=defaults(),reference=JSON.parse(readFileSync(new URL('./fixtures/reference-axisymmetric.json',import.meta.url)))
let mark=began
/** Notes how long a part took. */
const laps=[],lap=()=>{const now=performance.now();laps.push(+((now-mark)/1000).toFixed(1));mark=now}
/** Notes a measured number and stops the test when it is over its limit. */
const under=(name,value,limit)=>{found[name]=+value.toPrecision(3);assert(value<=limit,`${name}: ${value} is over ${limit}`)}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],size=a=>hypot(a[0],a[1],a[2]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>a.map(x=>x/size(a)),mix=(a,s,b)=>a.map((x,k)=>x+s*b[k])
// Turns as quaternions w, x, y, z: round an axis by an angle, one after another, backwards.
const around=(axis,angle)=>[cos(angle/2),...unit(axis).map(x=>x*sin(angle/2))],after=([a,b,c,d],[w,x,y,z])=>[a*w-b*x-c*y-d*z,a*x+b*w+c*z-d*y,a*y-b*z+c*w+d*x,a*z+b*y-c*x+d*w],back=([w,x,y,z])=>[w,-x,-y,-z],turned=(q,v)=>after(after(q,[0,...v]),back(q)).slice(1)
/** The smallest turn from one direction to another. */
const swing=(a,b)=>{const q=[1+dot(a,b),...cross(a,b)],s=hypot(...q);return q.map(x=>x/s)}
/** Turn of a neck whose loc pointed along axis, leans by lean away from out, towards the side given by round, and is wound by wound. */
const posed=(axis,out,lean,round,wound)=>after(after(around(turned(around(out,round),unit(cross(out,abs(out[0])<.8?[1,0,0]:[0,1,0]))),lean),around(out,wound)),back(swing(unit(out),unit(axis))))
const middleOf=list=>[...list].sort((a,b)=>a-b)[list.length>>1],high=list=>[...list].sort((a,b)=>a-b)[Math.floor(.95*list.length)]
/** Solves and insists on balance. */
const solve=(sheet,dt=0)=>{const r=sheet.solve(dt);assert(r.converged,`no balance: ${r.reason}, ${r.residualN} N left of ${r.limitN} N allowed`);return r}

// ---- stand-ins
const {kn,h}=reference.parameters,flatTissue=()=>({whole:h,dermis:1.53,fat:2.5,press:65})
const flatSettings={...settings,skinSoftness:kn*h*1e3,skinStretch:reference.parameters.l0,skinTension:reference.parameters.A,skinLock:reference.parameters.B,skinShear:reference.parameters.S,liftLock:reference.parameters.c3,fatShear:reference.parameters.ks*2500,pressStiffness:1}
const flat=(options={})=>makeWindow({surface:(u,v,out)=>{out[0]=u;out[1]=v;out[2]=0},tissueAt:flatTissue,slideTaper:()=>1,center:[0,0],settings:flatSettings,middle:null,...options})
const surface=(u,v,out)=>{const p=point(u,v);out[0]=p.x;out[1]=p.y;out[2]=p.z}
const tissueAt=(u,v)=>({whole:5.8-.9*abs(u)-.4*v,dermis:1.5-.2*abs(u),fat:2.4-.5*abs(u),press:65+30*u*u})
const slideTaper=(u,v)=>{const p=[0,0,0];surface(min(max(u,-1.339),1.339),min(max(v,-1.119),2.199),p);const t=min(1,max(0,(p[2]-30)/30));return t*t*(3-2*t)}
const head=(center,options={})=>makeWindow({surface,tissueAt,slideTaper,center,settings,...options})
/** A curled hair: slack up to its rest length, then stiffer and stiffer, straight from 99 % on (law L8 without L9 to L11). */
const hairs=(first,contour)=>(x,force,stiffness)=>{
 for(let i=0;i<x.length;i++){
  const L=contour[i],x0=first[i]/L,s=min(x[i]/L,.99)
  if(s<=x0){force[i]=stiffness[i]=0;continue}
  const g=((1-x0)/(1-s))**.8
  stiffness[i]=2.4e-4*g/(1-s)/L;force[i]=3e-4*(g-1)+stiffness[i]*(x[i]-s*L)
 }
}
/** Ties one neck with many hairs to the skin around the middle of the window. */
const loc=(sheet,{count=700,wide=7,up=9,neck=3.5,coiled=false}={})=>{
 const {mesh}=sheet,m=3*((mesh.nv>>1)*mesh.nu+(mesh.nu>>1)),out=Array.from(mesh.normal.subarray(m,m+3)),a=unit(cross(out,abs(out[0])<.8?[1,0,0]:[0,1,0])),b=cross(out,a),origin=mix(Array.from(mesh.rest.subarray(m,m+3)),up,out)
 const uv=[],local=[],first=[],contour=[],p=[0,0,0],[body]=sheet.setBodies([{origin,axis:out,out}])
 for(let i=0;i<count;i++){
  const t=2*PI*uniform('t',i,1),r=wide*sqrt(uniform('t',i,2)),u=mesh.center[0]+r*cos(t)/90,v=mesh.center[1]+r*sin(t)/90,q=2*PI*uniform('t',i,3),g=neck*sqrt(uniform('t',i,4)),l=mix(a.map(x=>x*g*cos(q)),g*sin(q),b)
  surface(min(max(u,-1.339),1.339),min(max(v,-1.119),2.199),p);uv.push(u,v);local.push(...l)
  const long=size(mix(mix(origin,1,l),-1,p));first.push(long);contour.push(long*(1.3+.4*uniform('t',i,5)))
 }
 assert.equal(sheet.setTies({uv,local,body:first.map(()=>0),law:hairs(first,contour),coils:coiled?coilsOf({local,wide:first.map(()=>98),thin:first.map(()=>58)},out):null}),0)
 // Its own weight keeps the hairs from being all slack.
 return {body,out,a,b,origin,pull(way,far){body.leash??={local:out.map(x=>5*x),point:[0,0,0],length:40,stiffness:20,maxN:50};body.leash.point=mix(mix(origin,5,out),40+far,way)},weigh(way){body.force=way.map(x=>.02*x)}}
}

// ---- 1. the energy, written a second time, against the forces; the forces against the stiffness
{
 const sheet=new SkinSheet(flat({half:30}),flatSettings),{mesh}=sheet,kinds=[0,0,0]
 let seed=0
 const shake=()=>uniform('shake',seed++)-.5,free=i=>i<sheet.e.length&&mesh.fixed[Math.floor(i/3)]?0:1
 sheet.tip={point:[3,2,-.8],axis:[.1,0,1],radius:6,round:2.5,stiffness:.6,frictionStart:9,friction:9}
 const [body]=sheet.setBodies([{origin:[0,0,6],bar:{from:[-9,-3,-3.6],to:[-3,-4,-3.2],radius:3,stiffness:.3}}]),uv=[],local=[]
 for(let i=0;i<60;i++){uv.push(8*shake(),8*shake());local.push(4*shake(),4*shake(),0)}
 sheet.setTies({uv,local,body:uv.slice(60).map(()=>0),law:(x,f,k)=>{for(let i=0;i<x.length;i++){f[i]=.01*(x[i]-3)+.002*(x[i]-3)**3;k[i]=.01+.006*(x[i]-3)**2}}})
 body.leash={local:[0,0,3],point:[2,1,30],length:18,stiffness:.5,maxN:1e9};body.twist={angle:.4,stiffness:30};body.bow={stiffness:12,turn:Float64Array.from([.9,.1,-.3,.2],(x,_,list)=>x/hypot(.9,.1,.3,.2))}
 for(const shape of [.05,.4,1.2]){
  sheet.tipKnown=false;sheet.grip.fill(0);sheet.hold.fill(0)
  const list=Float64Array.from(sheet.step,(_,i)=>shape*shake()*free(i)),way=Float64Array.from(list,(_,i)=>shake()*free(i)),product=new Float64Array(list.length)
  sheet.e.fill(0);body.shift.fill(0);body.turn.set([1,0,0,0]);sheet.beginStep(0);sheet.mark();sheet.advance(list,1);sheet.evaluate();sheet.regrip();sheet.evaluate()
  for(let t=0;t<sheet.elementCount;t++)kinds[sheet.state[8*t+7]]++
  let slope=0,scale=0
  for(let i=0;i<way.length;i++){slope-=sheet.residual[i]*way[i];scale+=abs(sheet.residual[i]*way[i])}
  assert(sheet.barCount>10&&sheet.report.barN>.01,'the bar must lie on the skin')
  sheet.linearize(false);sheet.multiply(way,product)
  const step=2e-5,forces=[1,-1].map(s=>{sheet.mark();sheet.advance(way,s*step);sheet.evaluate();const r=sheet.residual.slice(),w=sheet.energy().total;sheet.advance(way,0);return [r,w]})
  under(`energy slope against force, shape ${shape}`,abs((forces[0][1]-forces[1][1])/(2*step)-slope)/scale,1e-5)
  // Nodes only: the stiffness of a turned neck leaves out a small part on purpose (see limits).
  let miss=0,most=0
  for(let i=0;i<sheet.e.length;i++){const f=(forces[1][0][i]-forces[0][0][i])/(2*step);miss=max(miss,abs(f-product[i])*free(i));most=max(most,abs(f))}
  under(`stiffness against force, shape ${shape}`,miss/most,1e-5)
 }
 assert(min(...kinds)>50,'taut, wrinkled and slack skin must all be in the test')
 // The same for a neck that leans and is wound, with hairs that lie round each other: wound by less than a quarter turn, in the change from straight to wound, past it, and the other way round.
 sheet.tip=null
 const bar=body.bar,coils=uv.slice(60).map((_,i)=>.2+1.3*uniform('coil',i)),axis=unit([-.5,.3,.6]),out=[0,0,1],[neck]=sheet.setBodies([{origin:[0,0,6],bar,axis,out}]),S=new Float64Array(36)
 sheet.setTies({uv,local,body:coils.map(()=>0),law:(x,f,k)=>{for(let i=0;i<x.length;i++){f[i]=.01*(x[i]-3)+.002*(x[i]-3)**3;k[i]=.01+.006*(x[i]-3)**2}},coils})
 for(let i=0;i<6;i++)S[7*i]=i<3?.02:3
 neck.leash={local:[0,0,3],point:[2,1,30],length:18,stiffness:.5,maxN:1e9};neck.twist={angle:.4,stiffness:30};neck.spring={matrix:S,at:new Float64Array(6),bias:Float64Array.of(.1,0,-.05,.2,-.1,.3),prop:{stiffness:2,turn:around([1,-.4,.2],.6)}};neck.moment=[.4,-.3,.2]
 const base=sheet.e.length,off={push:0,nodes:0,neck:0}
 for(const wound of [60,100,120,145,170,250,330,-110,-200,-340]){
  const list=Float64Array.from(sheet.step,(_,i)=>i<base?.3*shake()*free(i):0),way=Float64Array.from(list,(_,i)=>shake()*free(i)),product=new Float64Array(list.length),step=5e-6,turn=posed(axis,out,PI/180*(20+100*uniform('lean',wound+400)),2*PI*uniform('round',wound+400),wound*PI/180)
  const there=(way,far)=>{sheet.e.set(list.subarray(0,base));neck.shift.set([1,-.5,.7]);neck.turn.set(turn);sheet.mark();sheet.advance(way,far);sheet.evaluate();return [sheet.residual.slice(),sheet.energy().total-dot(neck.borne,neck.lay.at)]}
  sheet.e.set(list.subarray(0,base));neck.shift.set([1,-.5,.7]);neck.turn.set(turn);sheet.beginStep(0)
  const [now]=there(way,0);sheet.linearize(false);sheet.multiply(way,product)
  const core=Float64Array.from({length:36},(_,i)=>sheet.core[Math.floor(i/6)*sheet.extra+i%6])
  assert(abs(wound)>90===neck.wind[0]>0,'hairs lie round each other from a quarter turn on')
  let slope=0,scale=0
  for(let i=0;i<way.length;i++){slope-=now[i]*way[i];scale+=abs(now[i]*way[i])}
  const [one,two]=[there(way,step),there(way,-step)],slopes=[]
  off.push=max(off.push,abs((one[1]-two[1])/(2*step)-slope)/scale)
  let miss=0,most=0
  for(let i=0;i<base;i++){const f=(two[0][i]-one[0][i])/(2*step);miss=max(miss,abs(f-product[i])*free(i));most=max(most,abs(f))}
  off.nodes=max(off.nodes,miss/most)
  for(let a=0;a<6;a++){const only=new Float64Array(way.length);only[base+a]=1;const [p,q]=[there(only,step)[0],there(only,-step)[0]];slopes.push([0,1,2,3,4,5].map(r=>(q[base+r]-p[base+r])/(2*step)))}
  // A moment that turns along with the neck has an uneven slope; only the even part belongs to the stiffness.
  for(let r=0;r<6;r++)for(let c=0;c<6;c++)off.neck=max(off.neck,abs((slopes[c][r]+slopes[r][c])/2-core[6*r+c])/max(...core.map(abs)))
 }
 under('wound neck: energy slope against force',off.push,1e-5);under('wound neck: stiffness against force on the skin',off.nodes,1e-5);under('wound neck: its own stiffness against its push',off.neck,1e-5)
 found.triangles='taut '+kinds[0]+', wrinkled '+kinds[1]+', slack '+kinds[2]
 // the law of two stretches against its own slope
 const law=skinLaws(flatSettings,flatTissue()),d=1e-6
 for(const [x,y] of [[1.1,1.05],[1.2,.98],[1.3,.7]]){const t=law.stretch(x,y);assert(abs((law.stretch(x+d,y).energy-law.stretch(x-d,y).energy)/(2*d)*flatSettings.skinStretch-t.t1)<1e-7)}
 assert(abs(tipFactor(3)-2.25)<1e-12)
}

lap()
// ---- 2. flat sheet against the other solver
{
 const outside=[],note=(name,error,limit=5)=>{const e=abs(error)*100;if(e>limit)outside.push(`${name} ${(error*100).toFixed(1)} %`);return e}
 const mesh=flat({half:75}),sheet=new SkinSheet(mesh,flatSettings),{nu,nv,us,vs,count}=mesh,load=new Float64Array(count)
 let total=0
 for(let j=0;j<nv-1;j++)for(let i=0;i<nu-1;i++)for(let a=0;a<12;a++)for(let b=0;b<12;b++){
  const x=(a+.5)/12,y=(b+.5)/12,dx=us[i+1]-us[i],dy=vs[j+1]-vs[j],n=j*nu+i,q=dx*dy
  if(hypot(us[i]+x*dx,vs[j]+y*dy)>10.7)continue
  load[n]+=q*(1-x)*(1-y);load[n+1]+=q*x*(1-y);load[n+nu]+=q*(1-x)*y;load[n+nu+1]+=q*x*y;total+=q
 }
 const ring=r=>{let sum=0;const o=[0,0,0];for(let k=0;k<24;k++){sheet.shift(r*cos(k*PI/12),r*sin(k*PI/12),o);sum+=o[2]/24}return sum}
 let worst=0
 for(const row of reference.cases.patch){
  for(let n=0;n<count;n++)sheet.loads[3*n+2]=load[n]/total*row.F
  solve(sheet)
  let mean=0;for(let n=0;n<count;n++)mean+=load[n]/total*sheet.d[3*n+2]
  worst=max(worst,note(`patch ${row.F} N centre`,ring(0)/row.centre-1),note(`patch ${row.F} N mean`,mean/row.mean-1),note(`patch ${row.F} N edge`,ring(10.7)/row.edge-1))
  note(`patch ${row.F} N at 15 mm`,ring(15)/row.at15-1);note(`patch ${row.F} N at 20 mm`,ring(20)/row.at20-1)
 }
 under('fixture, patch 0.1 to 50 N: centre, mean, edge, largest error %',worst,5)
 const disc=(R,cell,glue,name,sign)=>{
  const sheet=new SkinSheet(flat({cell,fine:R+2,half:R+17}),flatSettings),uv=[],local=[],gap=cell/2,n=Math.ceil(R/gap)
  for(let i=-n;i<n;i++)for(let j=-n;j<n;j++){const x=(i+.5)*gap,y=(j+.5)*gap;if(x*x+y*y<=R*R){uv.push(x,y);local.push(x,y,0)}}
  const [body]=sheet.setBodies([{origin:[0,0,0]}]),k=glue*gap*gap
  sheet.setTies({uv,local,body:uv.slice(uv.length/2).map(()=>0),law:(x,f,s)=>{for(let i=0;i<x.length;i++){f[i]=k*x[i];s[i]=k}}})
  let worst=0
  for(const [d,F] of reference.cases[name]){body.force[2]=sign*F;solve(sheet);worst=max(worst,note(`${name} ${d} mm`,sign*body.shift[2]/d-1))}
  return worst
 }
 under('fixture, glued spot 5 mm lifted %',disc(2.5,.25,5,'spot',1),5)
 under('fixture, glued disc 3 mm pressed %',disc(1.5,.25,40,'tip3',-1),5)
 under('fixture, glued disc 10 mm pressed %',disc(5,.35,40,'tip10',-1),5)
 under('fixture, glued disc 16 mm pressed %',disc(8,.5,40,'tip16',-1),5)
 found['fixture values outside 5 %']=outside
}

lap()
// ---- 3. balance of forces and moments on the curved head, with and without the gliding cap
const center=[.1,.2],crown=head(center)
{
 const rest=new SkinSheet(crown,settings);solve(rest)
 under('movement of skin at rest, mm',max(...rest.d.map(abs)),1e-9)
 for(const cap of [null,new Cap({surface,slideTaper,settings})])for(const mode of ['lift','sideways','twist','wind','press and drag']){
  const sheet=new SkinSheet(crown,settings);if(cap){cap.turn.fill(0);sheet.cap=cap}
  const one=loc(sheet,{coiled:mode==='wind'}),{body,out,a}=one
  /** Checks the tally of all forces and moments of the present shape. */
  const tell=(mode,load,r)=>{
   const tally=sheet.forces(),name=`${mode}${cap?' with cap':''} (${load.toFixed(1)} N)`
   under(`${name}: missing force / load`,max(tally.missingN,r.balanceN)/load,1e-3)
   // Without the cap a moment is compared with the load at an arm of 10 mm. The cap turns about the middle of the head, so there the arm is
   // the head radius; the frame of the skin is not turned along with it, which leaves a known gap (limits: skin-frame). It grows with the tension
   // at rest: 0.020 for a light sideways pull at skinStretch 1.02, 0.023 at 1.05.
   if(cap)under(`${name}: missing moment / (load x head radius)`,tally.missingNmm/(cap.arm*load),2.5e-2)
   else under(`${name}: missing moment / (load x 10 mm)`,tally.missingNmm/(10*load),1e-3)
  }
  let r,load
  if(mode==='lift'||mode==='sideways'){
   const way=mode==='lift'?out:unit(mix(a,.3,out));one.weigh(way);solve(sheet)
   for(let i=1;i<=4;i++){one.pull(way,(mode==='lift'?3.2:5.5)*i);r=solve(sheet)}
   load=r.leashN
  }
  if(mode==='twist'){body.force=out.map(x=>2*x);body.twist={angle:0,stiffness:200};for(let i=1;i<=4;i++){body.twist.angle=.15*i;r=solve(sheet)}load=2}
  // A hand winds the loc by 300 degrees. Its hairs then lie round each other and pass a part of the turning load on from one to the next.
  if(mode==='wind'){
   body.force=mix(out,.3,a).map(x=>2*x);body.twist={angle:0,stiffness:200}
   for(let i=1;i<=20;i++){
    body.twist.angle=PI/12*i;r=solve(sheet)
    // Here the most goes from hair to hair: without that part the moments would miss four times what the check allows.
    if(i===8&&!cap){assert(size(body.pass)>.08,'wound hairs pass a part of the turning load on');tell('wind by 120 degrees',2,r)}
   }
   load=2;assert(body.wind[0]>3,'hairs that lie round each other by more than 170 degrees')
   found[`hand that winds a loc by 300 degrees at 2 N${cap?', with cap':''}: winding deg, moment of the hand N mm, drawn in by mm`]=[body.lay.wound*180/PI,sheet.twistMoment(body),-dot(Array.from(body.shift),out)].map(x=>+x.toFixed(2))
  }
  if(mode==='press and drag'){
   one.weigh(out)
   const m=3*((crown.nv>>1)*crown.nu+(crown.nu>>1)+4),p=Array.from(crown.rest.subarray(m,m+3)),n=Array.from(crown.normal.subarray(m,m+3)),side=unit(cross(n,[1,0,0]))
   sheet.tip={point:p,axis:n,radius:8,round:3,stiffness:.6,frictionStart:settings.skinFrictionStart,friction:settings.skinFriction}
   for(let i=1;i<=4;i++){sheet.tip.point=mix(p,-.6*i,n);r=solve(sheet)}
   tell('press',size(r.tipForce),r)
   for(let i=1;i<=4;i++){sheet.tip.point=mix(mix(p,-2.4,n),.4*i,side);r=solve(sheet)}
   load=size(r.tipForce)
  }
  tell(mode,load,r)
 }
}

lap()
// ---- 4. load at A read at B = load at B read at A; work of a slow pull = stored energy
{
 const A=[.1,.2],B=[.22,.05],p=[0,0,0]
 for(const cap of [null,new Cap({surface,slideTaper,settings})]){
  // Half the difference of push and pull: what is left of the curved laws then falls with the square of the load.
  const once=(from,to,way,look)=>{const sheet=new SkinSheet(crown,settings,{tolerance:1e-7,least:1e-11});if(cap){cap.turn.fill(0);sheet.cap=cap}sheet.loadAt(...from,way);solve(sheet);sheet.shift(...to,p);return dot(p,look)}
  const read=(from,to,way,look)=>(once(from,to,way.map(x=>1e-4*x),look)-once(from,to,way.map(x=>-1e-4*x),look))/2
  const one=unit([.2,.3,1]),two=unit([1,-.4,.2]),x=read(A,B,one,two),y=read(B,A,two,one)
  under(`exchange of load and place${cap?' with cap':''}, share`,abs(x-y)/abs(x),1e-3)
 }
 const sheet=new SkinSheet(crown,settings),one=loc(sheet);sheet.cap=new Cap({surface,slideTaper,settings})
 one.body.leash=null;solve(sheet)
 let work=0,force=[0,0,0]
 const way=unit(mix(one.out,.8,one.a)),start=sheet.energy().total
 // The load grows in 40 steps; work = sum of the mean load times the way of each step.
 let last=[0,0,0]
 const load=t=>way.map(x=>8*t**3*x)
 for(let i=1;i<=40;i++){
  const now=load(i/40);one.body.force=now;solve(sheet)
  const s=Array.from(one.body.shift);for(let k=0;k<3;k++)work+=(now[k]+force[k])/2*(s[k]-last[k]);last=s;force=now
 }
 const stored=sheet.energy().total-start
 under('work of a slow pull to 8 N against stored energy, share',abs(work-stored)/stored,5e-3)
}

lap()
// ---- 5. easing over time
{
 // skin held by a stiff glue at a small lift: the force must follow relaxedShare
 const sheet=new SkinSheet(flat({half:30}),flatSettings),uv=[],local=[]
 for(let i=-3;i<3;i++)for(let j=-3;j<3;j++){uv.push(i+.5,j+.5);local.push(i+.5,j+.5,0)}
 const [body]=sheet.setBodies([{origin:[0,0,0]}]);sheet.setTies({uv,local,body:uv.slice(36).map(()=>0),law:(x,f,k)=>{for(let i=0;i<x.length;i++){f[i]=50*x[i];k[i]=50}}})
 body.leash={local:[0,0,0],point:[0,0,10.02],length:10,stiffness:1e4,maxN:1e9}
 const first=solve(sheet).leashN;let time=0,ratio=0
 for(const [end,parts] of [[10,20],[300,40],[1800,40]]){const dt=(end-time)/parts;for(let i=0;i<parts;i++){const r=solve(sheet,dt);time+=dt;ratio=max(ratio,abs(r.leashN/first/relaxedShare(flatSettings,time)-1))}}
 under('held skin against the easing law, largest error, share',ratio,.02)
 under('fully eased against the lasting share',abs(solve(sheet,Infinity).leashN/first/relaxedShare(flatSettings,Infinity)-1),.01)
 // small press of 10 s, then 6 s free (02-V07)
 const press=new SkinSheet(flat({half:30}),flatSettings),spot=(sheet,F)=>{sheet.loads.fill(0);for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)sheet.loadAt(i,j,[0,0,-F/49])},p=[0,0,0]
 spot(press,.002);solve(press);for(let i=0;i<20;i++)solve(press,.5)
 press.shift(0,0,p);const deep=p[2];press.loads.fill(0);for(let i=0;i<12;i++)solve(press,.5);press.shift(0,0,p)
 found['rebound 6 s after a press of 10 s, share (measured 0.80 at age 20, 0.65 at 70)']=+(1-p[2]/deep).toFixed(3)
 assert(abs(1-p[2]/deep-.8)<.03)
 // The scalp wound of 02-V01 and 02-V03: an edge of 6 mm drawn 3 mm to the side, held for 300, 300 and 1200 s, each time let go for 60 s.
 // A cut lets go of the tension at rest, so the skin beside the wound starts slack here. Force and gap of the study fit force ~ way^1.6 to way^1.9.
 const wound=new SkinSheet(flat({half:55,settings:{...flatSettings,skinStretch:1}}),{...flatSettings,skinStretch:1}),[edge]=wound.setBodies([{origin:[0,0,0]}])
 wound.setTies({uv,local,body:uv.slice(36).map(()=>0),law:(x,f,k)=>{for(let i=0;i<x.length;i++){f[i]=5*x[i];k[i]=5}}})
 const draw=(way,dt=0)=>{edge.leash=way===null?null:{local:[0,0,0],point:[20+way,0,0],length:20,stiffness:1e3,maxN:1e9};return solve(wound,dt).leashN}
 let closing=0,half=0;for(let i=1;i<=6;i++){closing=draw(i/2);if(i===3)half=closing}
 found['wound: power of force over way (1.6 to 1.9 in the study)']=+Math.log2(closing/half).toFixed(2)
 assert(Math.log2(closing/half)>1.6&&Math.log2(closing/half)<1.9)
 const way=edge.shift[0],force=[],gap=[]
 for(const hold of [300,300,1200]){
  for(let i=0;i<30;i++)draw(3,hold/30)
  draw(null);for(let i=0;i<12;i++)draw(null,5)
  gap.push(edge.shift[0]/way);let now=0;for(let i=1;i<=4;i++)now=draw(edge.shift[0]*(1-i/4)+3*i/4);force.push(now/closing)
 }
 found['wound held closed for 300, 600, 1800 s: closing force over the first one (measured 0.56, 0.39, 0.35)']=force.map(x=>+x.toFixed(2))
 found['the same: share of the gap that stays closed (measured 0.30, -, 0.42)']=gap.map(x=>+x.toFixed(2))
 assert(abs(gap[0]-.30)<.04&&abs(gap[2]-.42)<.04&&[.56,.39,.35].every((x,i)=>abs(force[i]-x)<.05))
 // Forehead skin of 143 people (02-V17): suction raised in 15 s, held for 10 s, off for 3 s. Force ~ lift^power, as this skin does between 3 and 40 kPa.
 const power=Math.log(40/3.28)/Math.log(reference.cases.suction[1]/reference.cases.suction[0]);found['power of suction over lift']=+power.toFixed(2)
 const {force:a,forceTime:one,creep:b,creepTime:two}=relaxation(flatSettings),dt=.05,fast=exp(-dt/one),slow=exp(-dt/two),gain=a*(1-fast)*one/dt,ends=[]
 let memory=0,old=0,crept=0
 for(let i=1;i<=560;i++){
  const suction=i<=500?min(1,i*dt/15):0,f=(suction-fast*memory+gain*old)/(1-a+gain),e=(sign(f)*abs(f)**(1/power)+slow*crept)/(1-b*(1-slow))
  memory=fast*memory+gain*(f-old);old=f;crept=slow*crept+(1-slow)*b*e;ends.push(e)
 }
 const top=ends[299],grown=ends[499]/top-1,back=(ends[499]-ends[559])/top
 found['forehead under suction: growth in 10 s, way back in 3 s, over the lift at full suction (measured 0.10, 0.38)']=[+grown.toFixed(3),+back.toFixed(3)]
 // Known misfit (limits: evidence-settling): the skin of the model goes back by 48 % where 38 were measured.
 assert(abs(grown-.10)<.02&&abs(back-.38)<.11)
}

lap()
// ---- 6. neck on standing roots and a bent loc: shares a turn as two springs do; hand: pulls only, slips above its grip; finger: sticks, then slides; the skin stays outside the finger
{
 const axis=unit([1,2,-2]),stand=new SkinSheet(crown,settings),[neck]=stand.setBodies([{origin:[0,0,100],axis}]),S=new Float64Array(36),wound=()=>2*Math.atan2(dot(Array.from(neck.turn.subarray(1)),axis),neck.turn[0])
 for(let i=0;i<6;i++)S[7*i]=i<3?.02:3
 neck.spring={matrix:S,at:new Float64Array(6)};neck.moment=axis.map(x=>.6*x);neck.force=[.01,0,-.02]
 solve(stand);under('neck on standing roots: turn against moment / stiffness',abs(wound()-.6/3),1e-4);under('neck on standing roots: shift against force / stiffness',hypot(neck.shift[0]-.5,neck.shift[1],neck.shift[2]+1),1e-3)
 neck.bow={stiffness:2,turn:[Math.cos(.45),...axis.map(x=>x*Math.sin(.45))]}
 solve(stand);under('neck between standing roots and a bent loc: turn against (moment + k asked turn) / (both stiffnesses)',abs(wound()-(.6+2*.9)/5),1e-4)
 // The spring under a neck, with and without a prop beside it, in every pose that a loc can reach: its push is the slope of one energy, which is written out here a second time, and its stiffness is the slope of the push.
 {
  const draw=(i,salt)=>2*uniform('spring',i,salt)-1,axis=unit([-.78,.57,.26]),out=unit([-.09,.06,.99]),[neck]=stand.setBodies([{origin:[0,0,100],axis,out}]),first=swing(out,axis)
  const half=Array.from({length:36},(_,i)=>draw(i,1)),matrix=Float64Array.from({length:36},(_,i)=>{const r=Math.floor(i/6),c=i%6;let s=0;for(let k=0;k<6;k++)s+=half[6*r+k]*half[6*c+k];return .2*s*(r<3?.1:1)*(c<3?.1:1)})
  const at=Float64Array.from({length:6},(_,i)=>.3*draw(i,2)),bias=Float64Array.from({length:6},(_,i)=>.1*draw(i,3)),free=around([draw(0,4),draw(1,4),draw(2,4)],.5),arm=stand.arm
  // Lean (as axis times angle) and winding (about `out`) of a turn, in the units of a small turn at rest.
  const told=q=>{const way=turned(q,axis),side=cross(out,way),long=size(side),lean=long>1e-9?Math.atan2(long,dot(out,way))/long:1,rest=after(back(swing(out,way)),after(q,first)),angle=2*Math.atan2(dot(rest.slice(1),out),rest[0]);return side.map((x,k)=>lean*x+angle*out[k])}
  const zero=told([1,0,0,0]),columns=[0,1,2].map(a=>{const [p,q]=[1e-5,-1e-5].map(x=>told(around([0,1,2].map(k=>k===a?1:0),x)));return p.map((x,k)=>(x-q[k])/2e-5)}),whole=dot(columns[0],cross(columns[1],columns[2])),rows=[0,1,2].map(a=>cross(columns[(a+1)%3],columns[(a+2)%3]).map(x=>x/whole)),place=q=>{const t=told(q).map((x,k)=>x-zero[k]);return rows.map(row=>dot(row,t))}
  for(const prop of [null,{stiffness:1.7,turn:free}]){
   const name=prop?'neck on a spring with a prop':'neck on a spring',energy=(shift,q)=>{
    const t=place(q),m=[...shift,...t].map((x,k)=>x-at[k]),off=after(q,back(free))
    let sum=prop?prop.stiffness*(off[0]>0?2-2*off[0]**2:2):0
    for(let r=0;r<6;r++){sum-=bias[r]*[...shift,...t][r];for(let c=0;c<6;c++)sum+=m[r]*matrix[6*r+c]*m[c]/2}
    return sum
   }
   neck.spring={matrix,at,bias,prop};neck.borne.fill(0)
   /** Energy and push of the spring when the neck is moved by three shifts and then turned by three small angles. */
   const there=(shift,q,step)=>{const s=shift.map((x,k)=>x+step[k]),turn=size(step.slice(3))?after(around(step.slice(3),size(step.slice(3))),q):q;neck.shift.set(s);neck.turn.set(turn);stand.turnBodies();return {energy:energy(s,turn),push:Array.from(stand.springPush(neck))}}
   let offPush=0,offStiff=0
   for(let trial=0;trial<40;trial++){
    const shift=[5,6,7].map(s=>2*draw(trial,s)),q=posed(axis,out,130*PI/180*uniform('spring',trial,8),2*PI*draw(trial,9),1.98*PI*draw(trial,10)),h=1e-5,{push}=there(shift,q,[0,0,0,0,0,0]),large=hypot(...push)
    stand.core.fill(0);stand.springStiffness(neck,0,false)
    const K=Array.from({length:36},(_,i)=>{const r=Math.floor(i/6),c=i%6;return stand.core[r*stand.extra+c]*(r<3?1:arm)*(c<3?1:arm)}),most=max(...K.map(abs)),slopes=[]
    for(let a=0;a<6;a++){
     const [plus,minus]=[h,-h].map(x=>there(shift,q,[0,1,2,3,4,5].map(k=>k===a?x:0)))
     offPush=max(offPush,abs(push[a]+(plus.energy-minus.energy)/(2*h))/large);slopes.push(plus.push.map((x,r)=>-(x-minus.push[r])/(2*h)))
    }
    // A moment that turns along with the neck has an uneven slope; only the even part belongs to the stiffness.
    for(let r=0;r<6;r++)for(let c=0;c<6;c++)offStiff=max(offStiff,abs((slopes[c][r]+slopes[r][c])/2-K[6*r+c])/most)
   }
   under(name+': push against the slope of the energy, share',offPush,2e-7);under(name+': stiffness against the slope of the push, share',offStiff,1e-5)
   // Wound on and on, and led once round its root, the neck takes up just the work that it gives back. A turn that was counted only up to half a turn jumped there, and a long thick loc got 4.4 mJ out of nothing each time.
   for(const [way,about] of [['wound by 345 degrees',axis],['led round its root by 345 degrees',out]]){
    const shift=[.4,-.2,.3],steps=720,one=345*PI/180/steps;let work=0
    for(let i=0;i<steps;i++)work-=dot(there(shift,around(about,(i+.5)*one),[0,0,0,0,0,0]).push.slice(3),about)*one
    const gained=energy(shift,around(about,steps*one))-energy(shift,around(about,0))
    under(`${name}, ${way}: work against the energy that it stores, share`,abs(work/gained-1),1e-4)
   }
  }
 }
 const sheet=new SkinSheet(crown,settings),one=loc(sheet);one.weigh(one.out);one.pull(one.out,-5);assert.equal(solve(sheet).leashN,0)
 // A loc that lies on the skin: it carries its load, nothing at rest, does not stick out below, and comes out again when it was pushed through.
 {
  const bed=new SkinSheet(flat({half:30}),flatSettings),S=new Float64Array(36),bar={from:[-4,0,-3],to:[4,0,-3],radius:4,stiffness:.2},[neck]=bed.setBodies([{origin:[0,0,6.5],bar}]);bed.restBars()
  for(let i=0;i<6;i++)S[7*i]=i<3?1e-3:1
  neck.spring={matrix:S,at:new Float64Array(6)};solve(bed);assert(abs(bed.bodies[0].bar.lap-.5)<1e-9&&bed.report.barN===0&&hypot(...neck.shift)<1e-9,'a loc that lies on the skin at rest does not push')
  neck.force=[0,0,-2];solve(bed);under('loc on the skin: push of the skin against the load, share',abs(bed.report.barN-2-.001*neck.shift[2])/2,1e-3)
  const inside=()=>{let most=0;for(let n=0;n<bed.mesh.count;n++){const p=[0,1,2].map(k=>bed.mesh.rest[3*n+k]+bed.d[3*n+k]),x=max(0,abs(p[0]-neck.shift[0])-4),r=hypot(x,p[1]-neck.shift[1]);if(r<4)most=max(most,p[2]-(3.5+neck.shift[2]-sqrt(16-r*r)+bed.bodies[0].bar.lap))}return most}
  under('loc on the skin: skin inside the loc at 2 N, mm',inside(),.6)
  found['loc on the skin at 2 N: sinks by mm']=+(-neck.shift[2]).toFixed(2)
  neck.force=[0,0,-.2];neck.shift[2]=-12;solve(bed);under('loc pushed through the skin comes out again: skin inside it, mm',inside(),.2)
  // The list of skin points under it. While a search goes on it only grows: laid anew each time it can go to and fro between two choices for ever.
  const listed=()=>Array.from(bed.tieCell.subarray(bed.tieCount,bed.tieCount+bed.barCount)),to=x=>{neck.shift.set([x,0,-1]);bed.turnBodies()}
  to(0);bed.layBars();const few=listed();assert(few.length>10&&!bed.layBars(true)&&!bed.layBars(true,true));assert.deepEqual(listed(),few,'nothing is missing, so nothing changes')
  to(6);assert(bed.layBars(true,true));const more=listed();assert(more.length>few.length);assert.deepEqual(more.slice(0,few.length),few,'what was in the list stays there');assert.equal(new Set(more).size,more.length,'no point twice')
  to(0);assert(!bed.layBars(true,true));assert.deepEqual(listed(),more);assert(!bed.layBars(true,true));to(6);assert(!bed.layBars(true,true),'back and forth finds nothing new')
  bed.layBars();assert(listed().length<more.length,'a new search begins with a new list')
 }
 one.pull(one.out,8);one.body.leash.maxN=1;for(let i=8;i<=16;i++){one.pull(one.out,i);solve(sheet)}
 assert(sheet.report.slipping&&abs(sheet.report.leashN-1)<1e-12&&sheet.report.leashSlipMm>0)
 const bed=new SkinSheet(flat({half:30}),flatSettings),tip=bed.tip={point:[0,0,-2],axis:[0,0,1],radius:5,round:2.5,stiffness:.6,frictionStart:.5,friction:.4}
 solve(bed);assert(bed.report.tipForce[2]>0)
 const shares=[],steps=[]
 let above=0
 for(let i=1;i<=40;i++){
  tip.point=[.25*i,0,-2];const r=solve(bed);shares.push(r.tipSlipShare);steps.push(r.newton)
  for(let k=0;k<bed.touchCount;k++){const c=24*k,N=bed.contact[c+11],f=bed.contact[c+7]*hypot(bed.contact[c+4],bed.contact[c+5],bed.contact[c+6]);above=max(above,(f-.5*N)/r.tipForce[2])}
 }
 found['finger: share of the push that slides after 0.25, 2, 5, 10 mm']=[0,7,19,39].map(i=>+shares[i].toFixed(2))
 assert(shares[0]<.5&&shares.at(-1)>.95,'the finger must first stick and later slide')
 under('finger: friction above start friction x push, share of the push',above,.01)
 found['finger: Newton steps per 0.25 mm, median and most']=[middleOf(steps),max(...steps)]
 const hard=new SkinSheet(flat({half:30}),flatSettings);hard.tip={...tip,point:[0,0,-1.5],stiffness:200};solve(hard);under('finger of hard rubber: skin sinks in by mm',hard.report.tipSquashMm,.02)
}

lap()
// ---- 7. windows at the crown, hairline, above the ear and at the nape
{
 found['nodes past the edge of the head map']={}
 for(const [name,place] of [['crown',[0,0]],['hairline',[.1,-1.05]],['above the ear',[1.25,.25]],['nape',[-.2,2.1]]]){
  const mesh=head(place),sheet=new SkinSheet(mesh,settings)
  assert(mesh.rest.every(Number.isFinite)&&mesh.area.every(x=>x>0)&&mesh.normal.every(Number.isFinite))
  solve(sheet);assert(max(...sheet.d.map(abs))<1e-9);sheet.cap=new Cap({surface,slideTaper,settings})
  const one=loc(sheet);one.weigh(one.out);solve(sheet)
  for(let i=1;i<=8;i++){one.pull(unit(mix(one.out,.7,one.b)),2*i);solve(sheet)}
  found['nodes past the edge of the head map'][name]=mesh.beyond
  under(`${name}: missing force / load at ${sheet.report.leashN.toFixed(1)} N`,sheet.forces().missingN/sheet.report.leashN,1e-3)
 }
}

lap()
// ---- 8. half the cell size changes the tent of a loc by less than 5 %
{
 const tent=cell=>{const mesh=head(center,{cell}),sheet=new SkinSheet(mesh,settings),one=loc(sheet),p=[0,0,0],out=[];one.weigh(one.out);solve(sheet);for(const F of [.5,4,15]){one.body.force=one.out.map(x=>F*x);solve(sheet);sheet.shift(...center,p);out.push(dot(p,one.out))}return out}
 const coarse=tent(1.4),fine=tent(.7)
 found['loc tent at 0.5, 4, 15 N, mm']=fine.map(x=>+x.toFixed(2))
 under('half the cell size changes the tent by, share',max(...coarse.map((x,i)=>abs(x/fine[i]-1))),.05)
}

lap()
// ---- 9. read-outs, and store and go back: the same future
{
 const plain=new SkinSheet(flat({half:20}),flatSettings),{count,rest}=plain.mesh,p=[0,0,0]
 for(let n=0;n<count;n++){plain.e[3*n]=.1*rest[3*n];plain.e[3*n+1]=.02*rest[3*n+1]}
 plain.stretchForces();plain.pose();plain.shift(3.3,-2.1,p);under('read-out of stretch and place, largest error',max(abs(plain.strain(count>>1)-.1),abs(p[0]-.33),abs(p[1]+.042)),1e-12)
 const [neck]=plain.setBodies([{origin:[0,0,5]}]);neck.turn.set([cos(.2),0,0,sin(.2)]);plain.pose();plain.bodyShift(0,[10,0,0],p);assert(abs(size(p)-20*sin(.2))<1e-12)
 const sheet=new SkinSheet(crown,settings),one=loc(sheet);sheet.cap=new Cap({surface,slideTaper,settings});one.weigh(one.out)
 const walk=(from,to)=>{for(let i=from;i<=to;i++){one.pull(one.out,i);solve(sheet,.05)}return [sheet.report.leashN,...sheet.d]}
 walk(1,4);const saved=JSON.parse(JSON.stringify(sheet.snapshot())),x=walk(5,8);sheet.restore(saved);const y=walk(5,8)
 under('a restored sheet walks the same way, largest difference mm',max(...x.map((v,i)=>abs(v-y[i]))),1e-9)
}

lap()
// ---- a load without a balance is reported and does no harm; hard jumps are found; two necks at once
{
 const sheet=new SkinSheet(crown,settings),one=loc(sheet),p=[0,0,0];sheet.cap=new Cap({surface,slideTaper,settings})
 one.body.force=one.out.map(x=>-.02*x);const bad=sheet.solve(0)
 assert(!bad.converged&&bad.reason.length>5&&bad.residualN>bad.limitN,'a neck that is pushed off its hairs has no balance')
 assert(sheet.d.every(x=>x===0),'a failed solve must bring the last balance back')
 one.body.force=one.out.map(x=>50*x);solve(sheet);found['Newton steps for 50 N at once']=sheet.report.newton
 sheet.shift(...center,p);const jump=dot(p,one.out)
 one.body.force=one.out.map(x=>.02*x);solve(sheet);for(let i=1;i<=10;i++){one.body.force=one.out.map(x=>5*i*x);solve(sheet)}
 sheet.shift(...center,p);under('50 N at once or in ten steps, share',abs(dot(p,one.out)/jump-1),1e-3)
 const pair=new SkinSheet(crown,settings),spots=[[.02,.2],[.18,.2]],uv=[],local=[],body=[],first=[],long=[],q=[0,0,0]
 const places=spots.map(([u,v])=>{surface(u,v,p);const m=unit([p[0],p[1]-8,p[2]-53]);return {origin:mix(p,8,m),m}});pair.setBodies(places)
 places.forEach(({origin},b)=>{for(let i=0;i<200;i++){const t=2*PI*uniform('pair',i,b),r=.05*sqrt(uniform('pair',i,b+2)),u=spots[b][0]+r*cos(t),v=spots[b][1]+r*sin(t),l=[3*cos(t),3*sin(t),0];surface(u,v,q);const x=size(mix(mix(origin,1,l),-1,q));uv.push(u,v);local.push(...l);body.push(b);first.push(x);long.push(1.5*x)}})
 pair.setTies({uv,local,body,law:hairs(first,long)})
 for(const F of [.05,.5,2,5]){pair.bodies.forEach((x,b)=>{x.force=mix(places[b].m.map(v=>F*v),b?F:-F,[1,0,0])});solve(pair)}
 const tally=pair.forces();under('two locs pulled apart: missing force / load',tally.missingN/14,1e-3);under('two locs pulled apart: missing moment / (load x 10 mm)',tally.missingNmm/140,1e-3)
}

// ---- 10. speed: 60 steps of a pull from 0 to 15 N with 700 hairs and the cap
{
 const run=()=>{
  const sheet=new SkinSheet(crown,settings),one=loc(sheet),times=[];sheet.cap=new Cap({surface,slideTaper,settings});one.weigh(one.out);solve(sheet)
  for(let i=1;i<=60;i++){one.pull(one.out,13.4*i/60);const t=performance.now();solve(sheet,1/60);times.push(performance.now()-t)}
  return {times,end:sheet.report.leashN}
 }
 const {times,end}=run()
 found['speed']={nodes:crown.count,hairs:700,steps:60,endN:+end.toFixed(1),medianMs:+middleOf(times).toFixed(1),p95Ms:+high(times).toFixed(1)}
}
assert(limits.length>10&&limits.every(x=>['id','where','what','why','effect','evidence'].every(key=>x[key])))
lap();found['seconds of each part']=laps.join(' ');found.seconds=+((performance.now()-began)/1000).toFixed(1)
console.log('PASS scalp skin',found)
