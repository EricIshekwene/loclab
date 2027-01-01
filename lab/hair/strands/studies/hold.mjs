// Study "hold": what holds a hair among its neighbours after rubbing, and does it need a loose end?
// The question, the pass marks and the answers are in hold.md. Runs the native solver (needs clang).
//
//   node lab/hair/strands/studies/hold.mjs --out FOLDER [--curl 4C] [--free .3] [--water 1] [--rubs 300] [--side 10] [--seed 1] [--jobs 4] [--friction .18] [--set 0]
//   node lab/hair/strands/studies/hold.mjs --out FOLDER --again 300 [--friction .36] [--set .6]     tests a saved moment of an earlier run again
//
// A patch of coils between the scalp (z = 0) and the underside of a loc (z = high). It starts pulled straight, as
// after a retwist, and shrinks into its coils. Then the loc is pressed down, moved to and fro, and lifted again.
// Some hairs have a loose end: new hairs (tip loose) and fallen hairs (root end loose). At a few moments a copy of
// the patch is dried and tested: single hairs are drawn out, its two halves are moved apart, the loc is lifted.
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,rmSync,writeFileSync,readdirSync,renameSync,unlinkSync} from 'node:fs'
import {nativeProgram} from '../native.mjs'
import {coilOf,scaleFriction,strandSolver,wetFriction} from '../solver.js'
const {PI,abs,cos,exp,hypot,log,max,round,sin,sqrt}=Math

/** Curl of the regular coil per hair type: curvature [1/mm] and twist [rad/mm] (02-COI-005, 006; 4C wide: CHECK-1, correction 2). */
export const curls={'4C':[.914,.383],'4C wide':[.66,.18],'4B':[.653,.248],'4A':[.56,.221],'3C':[.464,.131],straight:[1e-6,0]}
const seg=.25,spacing=.72,pullSpeed=20,clean=.18,wall=.055

/** Small repeatable random numbers for the starting shapes. */
const dice=seed=>{let a=seed*2654435761>>>0;return ()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
const bell=r=>sqrt(-2*log(1-r()))*cos(2*PI*r())

/** The patch before anything touches: every hair pulled straight between its pore and the loc, as after a retwist.
 * Lowering the loc from `length` to `high` lets the held hairs shrink into their coils; loose ones curl up by themselves.
 * @returns {object} scene for `open`, list of hairs {kind, start, nodes, length, hand}, `length` of the held hairs, `high` of the loc after the shrinking, and `twist(s)`,
 *  which gives a pulled coil the turns about its own axis that it really has: one for each turn of the coil
 */
export function patch({curl='4C',side=10,length=20,free=.3,seed=1,friction=clean,tolerance=3e-4,rounds=60}){
 const [k,t]=curls[curl],w=hypot(k,t),straight=curl==='straight',turns=max(1,round(length*w/2/PI))
 if(!straight)length=seg*round(2*PI/w*turns/seg)
 const high=length*(straight?.9:t/w),r=dice(seed),hairs=[],list=[],movers=[];let start=0
 const kinds=Array.from({length:side*side},(_,i)=>i<round(free*side*side)?(i%2?'tip loose':'root loose'):'held');for(let i=kinds.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[kinds[i],kinds[j]]=[kinds[j],kinds[i]]}
 const pores=[]
 for(let i=0;i<side;i++)for(let j=0;j<side;j++){
  const kind=kinds[i*side+j],n=round((kind==='held'?length:5+(length-5)*r())/seg)+1,l=(n-1)*seg,hand=r()<.5?1:-1,a=2*PI*r(),z=kind==='root loose'?length-l:0,mid=(side-1)/2
  let pore;do pore=[(i-mid)*spacing+.12*bell(r),(j-mid)*spacing+.12*bell(r)];while(pores.some(p=>hypot(p[0]-pore[0],p[1]-pore[1])<.2));pores.push(pore)
  hairs.push({points:Array.from({length:n},(_,m)=>[...pore,z+m*seg]),natural:'curl',second:[cos(a),sin(a),0],curvature:[k,0],twist:hand*t,...scaleFriction(friction,2.1*friction)})
  list.push({kind,start,nodes:n,length:l,hand,i,j});start+=n
 }
 const twist=s=>{if(!straight)for(const h of list)if(h.kind==='held'){const a=h.start,m=s.second,step=h.hand*2*PI*turns/(h.nodes-1),x=m[3*a],y=m[3*a+1];for(let i=0;i<h.nodes-1;i++){const c=cos(step*i),d=sin(step*i);m[3*(a+i)]=c*x-d*y;m[3*(a+i)+1]=d*x+c*y;m[3*(a+i)+2]=0;if(i)s.twistNow[a+i]=step}}return s}
 return {list,high,length,twist,scene:{hairs,inertia:.01,drag:2e4,gravity:[0,0,0],tolerance,rounds,newtonSteps:1,
  // Smooth walls just behind the held ends: underside of the loc (0) and scalp (2). Without them a coil could slip round the end of another hair. The hand (1) only holds.
  tools:[{kind:'plane',from:[0,0,length+wall],normal:[0,0,-1]},{kind:'mover'},{kind:'plane',from:[0,0,-wall],normal:[0,0,1]}]}}
}

/** Second tries of the whole study; written into every line of the result. */
const retries=[]
/** Runs a scene with the native program in its own process. A run that gets stuck is tried once more with steps a quarter as long, and noted. */
async function run(bytes,how,folder,name){
 const got=await once(bytes,how,folder,name);if(got.report.finished)return got
 retries.push(name);const again=await once(bytes,{...how,step:(how.step??1e-3)/4},folder,name);if(!again.report.finished)throw new Error(`${name}: the solver got stuck twice`);return again
}
function once(bytes,{seconds,step=1e-3,threads=1,every,watch},folder,name){
 const from=`${folder}/${name}.in`,to=`${folder}/${name}.out`,book=`${folder}/${name}.log`;writeFileSync(from,bytes)
 return new Promise((done,fail)=>{
  const p=spawn(nativeProgram(),['run',from,to,'--seconds',String(seconds),'--step',String(step),'--threads',String(threads),...(watch?['--every',String(every),'--log',book,'--watch',watch.join(',')]:[])],{stdio:['ignore','pipe','pipe']})
  let text='',bad='';p.stdout.on('data',d=>text+=d);p.stderr.on('data',d=>bad+=d)
  p.on('close',code=>{try{if(!text)throw new Error(bad||`ended with ${code}`);const out={bytes:new Uint8Array(readFileSync(to)),report:JSON.parse(text.trim().split('\n').at(-1)),log:watch?readFileSync(book,'utf8').trim().split('\n').map(l=>l.split(' ').map(Number)):null};for(const f of watch?[from,to,book]:[from,to])rmSync(f);done(out)}catch(e){fail(e)}})
 })
}
/** Works through a list of jobs, a few at a time. */
async function several(jobs,count){const out=[];let next=0;await Promise.all(Array.from({length:count},async()=>{while(next<jobs.length){const k=next++;out[k]=await jobs[k]()}}));return out}

const material=(s,{young,shear,friction,scales})=>{const M=s.material;for(let h=0;h<s.hairs;h++)M.set([young,shear,M[6*h+2],friction,scales],6*h);s.refresh()}
const dry={young:4000,shear:1000},wet={young:4000*.45,shear:1000*.246}

/** Natural curve of every node as the hair lies now, in the numbers of `natural` (inverse of `ss_ready` in strands.c). */
export function curveNow(s){
 const {x,second:m,twistNow:tau,edgeLength:L,start}=s,out=new Float64Array(3*s.nodes)
 for(let h=0;h<s.hairs;h++)for(let i=start[h]+1;i<start[h+1]-1;i++){
  const e=[0,1,2].map(c=>x[3*i+c]-x[3*i-3+c]),f=[0,1,2].map(c=>x[3*i+3+c]-x[3*i+c]),le=hypot(...e),lf=hypot(...f),a=e.map(v=>v/le),b=f.map(v=>v/lf)
  const X=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]],D=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2]
  const kb=X(a,b).map(v=>2*v/(1+D(a,b))),m1=[...m.subarray(3*i-3,3*i)],n1=[...m.subarray(3*i,3*i+3)],m2=X(a,m1),n2=X(b,n1)
  const k1=.5*(D(kb,m2)+D(kb,n2)),k2=-.5*(D(kb,m1)+D(kb,n1)),k=hypot(k1,k2),V=.5*(L[i-1]+L[i]),kk=k/cos(.5*tau[i]),g=kk>1e-12?2*Math.atan(.5*kk)/(V*kk):1/V,cs=cos(.5*tau[i])
  out[3*i]=k1/cs*g;out[3*i+1]=k2/cs*g;out[3*i+2]=tau[i]/V
 }
 return out
}

/** Turns of all pairs of hairs round each other, and what touches. */
export function census(s,list){
 let linked=0,sum=0,most=0;const per=list.map(()=>0)
 for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
  if(hypot(list[a].i-list[b].i,list[a].j-list[b].j)>7)continue
  const w=s.winding(list[a].start,list[a].start+list[a].nodes-1,list[b].start,list[b].start+list[b].nodes-1);sum+=abs(w);most=max(most,abs(w));if(abs(w)>.5){linked++;per[a]++;per[b]++}
 }
 const kinds=[...new Set(list.map(h=>h.kind))],touching=s.contactsNow(),touch=list.map(()=>0),of=new Int32Array(s.hairOf)
 for(const c of touching){touch[of[c.edge]]++;if(c.other>=0)touch[of[c.other]]++}
 const mean=(v,kind)=>{const p=v.filter((_,h)=>list[h].kind===kind);return +(p.reduce((x,y)=>x+y,0)/p.length).toFixed(2)}
 return {linkedPairs:linked,turnsPerHair:+(2*sum/list.length).toFixed(2),mostTurns:+most.toFixed(2),linkedPerHair:Object.fromEntries(kinds.map(k=>[k,mean(per,k)])),touchingPerHair:Object.fromEntries(kinds.map(k=>[k,mean(touch,k)])),touching:touching.length,passed:passed(s.x,list)}
}

/** Dries a copy, draws single hairs out of it and parts it in two halves.
 * @returns {object} per hair: kind, way it was drawn, largest force and mean force over the first 10 mm [mN], and the same for the halves
 */
async function test(solver,bytes,P,o,folder,name){
 const s=solver.reopen(bytes),loc=0,hand=1,scalp=2;s.tool(loc,{velocity:[0,0,0],swing:[0,0,0]});material(s,{...dry,...scaleFriction(o.friction,2.1*o.friction)})
 if(o.set>0){const now=curveNow(s),K=s.natural;for(let i=0;i<K.length;i++)K[i]+=o.set*(now[i]-K[i]);s.refresh()}
 const rested=(await run(s.save(),{seconds:.1},folder,name+'-rest')).bytes,mid=(o.side-1)/2,inner=P.list.map((h,k)=>({...h,k})).filter(h=>max(abs(h.i-mid),abs(h.j-mid))<=mid-1)
 const pick=kind=>inner.filter(h=>h.kind===kind).slice(0,o.pulls),jobs=[]
 const draw=(h,up)=>async()=>{
  const q=solver.reopen(rested),a=h.start,z=a+h.nodes-1,far=h.length+2
  // The holder of the pulled end becomes the hand; the other end, if it was held, is let go.
  q.hold(a,up?null:hand).holdSpin(a,up?null:hand).hold(z,up?hand:null).holdSpin(z-1,up?hand:null)
  q.tool(hand,{velocity:[0,0,up?pullSpeed:-pullSpeed]});q.tool(up?loc:scalp,{through:h.k})
  const got=await run(q.save(),{seconds:far/pullSpeed,every:.01,watch:[up?z:a]},folder,`${name}-pull${h.k}${up?'u':'d'}`),f=got.log.map(l=>(up?1:-1)*l[4]*1e3)
  return {kind:h.kind,way:up?'up':'down',length:h.length,...forces(f),wall:got.report.wall}
 }
 for(const h of pick('held'))jobs.push(draw(h,true),draw(h,false))
 for(const h of pick('root loose'))jobs.push(draw(h,true));for(const h of pick('tip loose'))jobs.push(draw(h,false))
 jobs.push(async()=>{ // the right half moves away sideways with everything that holds it
  const q=solver.reopen(rested),watch=[];P.list.forEach((h,k)=>{const right=h.i>mid,a=h.start,z=a+h.nodes-1;if(!right)return;for(const n of [a,z])if(q.holdBy[n]!==-1){q.hold(n,hand);watch.push(n)}for(const e of [a,z-1])if(q.holdSpinBy[e]!==-1)q.holdSpin(e,hand)})
  q.tool(hand,{velocity:[pullSpeed,0,0]});const got=await run(q.save(),{seconds:1.5,every:.01,watch},folder,name+'-halves'),f=got.log.map(l=>{let v=0;for(let i=2;i<l.length;i+=3)v+=l[i];return v*1e3})
  return {kind:'halves',way:'apart',...forces(f),passed:passed(solver.reopen(got.bytes).x,P.list).length,wall:got.report.wall}
 })
 jobs.push(async()=>{ // every second held hair is let go at the scalp, the others at the loc, then the loc is lifted: only rubbing and windings still carry it
  const q=solver.reopen(rested),watch=[];let k=0
  for(const h of P.list){const a=h.start,z=a+h.nodes-1;if(h.kind==='held')if(k++%2)q.hold(z,null).holdSpin(z-1,null);else q.hold(a,null).holdSpin(a,null);if(q.holdBy[z]===loc)watch.push(z)}
  q.tool(loc,{velocity:[0,0,pullSpeed]});const got=await run(q.save(),{seconds:1,every:.01,watch},folder,name+'-lift'),f=got.log.map(l=>{let v=0;for(let i=4;i<l.length;i+=3)v+=l[i];return v*1e3})
  return {kind:'loc',way:'lifted',...forces(f),wall:got.report.wall}
 })
 return several(jobs,o.jobs)
}
/** What is kept of one pull: largest force after the first millimetre and where, mean over the first 10 mm [mN, mm], and the curve, one value per mm. */
const forces=f=>{const from=round(1/(.01*pullSpeed)),rest=f.slice(from),most=max(...rest);return {most:+most.toFixed(3),at:+((rest.indexOf(most)+from+1)*.01*pullSpeed).toFixed(1),mean:+(f.slice(0,50).reduce((x,y)=>x+y,0)/50).toFixed(3),curve:f.filter((_,i)=>i%5===4).map(v=>+v.toFixed(2))}}
/** Turns of two straight pieces round each other: solid angle over 4 pi (11-R55), as in strands.c. */
const turnsOf=(a0,a1,b0,b1)=>{
 const X=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]],D=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2],M=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]]
 const r13=M(b0,a0),r14=M(b1,a0),r23=M(b0,a1),r24=M(b1,a1),n=[X(r13,r14),X(r14,r24),X(r24,r23),X(r23,r13)];let sum=0
 for(const v of n){const l=hypot(...v);if(l<1e-30)return 0;v[0]/=l;v[1]/=l;v[2]/=l}
 for(let k=0;k<4;k++)sum+=Math.asin(max(-1,Math.min(1,D(n[k],n[(k+1)&3]))));const side=D(X(M(b1,b0),M(a1,a0)),r13);return side===0?0:side>0?sum/(4*PI):-sum/(4*PI)
}
/** Linking numbers of all pairs of hairs held at both ends, each closed far outside. Nothing but a hair passing through
 * another can change them, so this list must be empty at every moment: it was empty when every coil had a place of its own.
 * @returns {string[]} pairs with a linking number other than 0
 */
export function passed(x,list){
 const loop=(h,far)=>{const p=[];for(let i=h.start;i<h.start+h.nodes;i++)p.push([x[3*i],x[3*i+1],x[3*i+2]]);const a=p[0],z=p.at(-1);p.push([z[0],z[1],z[2]+300],[far,3*z[1],z[2]+300],[far,3*a[1],a[2]-300],[a[0],a[1],a[2]-300],a);return p}
 const held=list.map((h,k)=>({...h,k})).filter(h=>h.kind==='held'),left=held.map(h=>loop(h,-500)),right=held.map(h=>loop(h,500)),out=[]
 for(let a=0;a<held.length;a++)for(let b=a+1;b<held.length;b++){
  if(hypot(held[a].i-held[b].i,held[a].j-held[b].j)>7)continue
  const A=left[a],B=right[b];let s=0;for(let i=0;i+1<A.length;i++)for(let j=0;j+1<B.length;j++)s+=turnsOf(A[i],A[i+1],B[j],B[j+1])
  if(round(s)!==0)out.push(`${held[a].k}-${held[b].k}: ${s.toFixed(2)}`)
 }
 return out
}
const middle=v=>{const s=[...v].sort((a,b)=>a-b),n=s.length;return n?+(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2).toFixed(3):null}
export const summary=pulls=>Object.fromEntries([...new Set(pulls.map(p=>`${p.kind}, ${p.way}`))].map(k=>{const v=pulls.filter(p=>`${p.kind}, ${p.way}`===k);return [k,{hairs:v.length,middle:middle(v.map(p=>p.most)),largest:max(...v.map(p=>p.most)),mean:middle(v.map(p=>p.mean))}]}))

/** The whole study for one kind of hair. Writes one line of JSON per moment to `out`/result.jsonl. */
export async function study(wish){
 const o={curl:'4C',free:.3,water:1,rubs:300,side:10,seed:1,jobs:4,friction:clean,set:0,length:20,reach:3,press:.35,beat:2,block:10,pulls:5,threads:1,...wish},solver=await strandSolver(),folder=o.out
 mkdirSync(folder,{recursive:true});const file=folder+'/result.jsonl'
 // `--resume 1`: go on from the last moment that has its results and its saved patch, for example after the computer was switched off.
 let from=-1,spent=0
 if(o.resume&&existsSync(file)){const lines=readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)),done=lines.filter(l=>'rubs' in l&&existsSync(`${folder}/state-${l.rubs}.strands`)).at(-1);if(done){from=done.rubs;spent=done.minutes;const was=lines[0].options;for(const k in was)if(!(k in wish)&&k!=='resume')o[k]=was[k]}}
 if(from<0)writeFileSync(file,'')
 const note=line=>{writeFileSync(file,JSON.stringify(line)+'\n',{flag:'a'});console.log(new Date().toISOString().slice(11,19),JSON.stringify({...line,pulls:undefined}))}
 const P=patch(o),s=P.twist(solver.open(P.scene)),loc=0,r=dice(o.seed+77)
 for(const h of P.list){const a=h.start,z=a+h.nodes-1;if(h.kind!=='root loose')s.hold(a).holdSpin(a);if(h.kind!=='tip loose')s.hold(z,loc).holdSpin(z-1,loc)}
 // Curl differs from hair to hair (SD of ln 0.13) and along each hair (0.12, over about 8 mm).
 if(o.curl!=='straight'){const K=s.natural,keep=exp(-seg/8);for(const h of P.list){const own=.13*bell(r);let n=.12*bell(r);for(let i=h.start;i<h.start+h.nodes;i++){K[3*i]*=exp(own+n);n=keep*n+.12*sqrt(1-keep*keep)*bell(r)}}s.refresh()}
 if(from<0)note({options:{...o,out:undefined},high:+P.high.toFixed(2),heldLength:P.length,hairs:P.list.length,nodes:s.nodes,kinds:P.list.reduce((m,h)=>({...m,[h.kind]:(m[h.kind]??0)+1}),{})})
 // The hairs shrink: the loc comes down to the height at which a coil rests. Then everything gets wet.
 let state
 if(from>=0)state=new Uint8Array(readFileSync(`${folder}/state-${from}.strands`))
 else{
 s.tool(loc,{velocity:[0,0,-20]});state=(await run(s.save(),{seconds:(P.length-P.high)/20,threads:o.threads},folder,'shrink')).bytes
 {const q=solver.reopen(state);q.tool(loc,{velocity:[0,0,0]});material(q,o.water?{...wet,...wetFriction(scaleFriction(o.friction,2.1*o.friction))}:{...dry,...scaleFriction(o.friction,2.1*o.friction)});state=(await run(q.save(),{seconds:.1,threads:o.threads},folder,'soak')).bytes}
 }
 const marks=new Set([0,30,100,300,1000].filter(n=>n<=o.rubs).concat(o.rubs)),began=performance.now()-spent*6e4
 // Between two moments every block of rubs is kept too, so a stopped run loses minutes and not hours.
 const keptAt=()=>readdirSync(folder).map(f=>/^partial-(\d+)\.strands$/.exec(f)?.[1]).filter(Boolean).map(Number),last=o.resume?max(-1,...keptAt().filter(n=>n>from&&n<=o.rubs)):-1
 if(last>=0)state=new Uint8Array(readFileSync(`${folder}/partial-${last}.strands`))
 for(let n=max(0,from,last);;n+=o.block){
  if(marks.has(n)&&n!==from){
   const q=solver.reopen(state);writeFileSync(`${folder}/state-${n}.strands`,state);writeFileSync(`${folder}/hairs.json`,JSON.stringify({list:P.list,high:P.high,length:P.length}))
   writeFileSync(`${folder}/shape-${n}.bin`,Int16Array.from(q.x,v=>round(v*500))) // places in 1/500 mm, for pictures
   const c=census(q,P.list),pulls=o.pulls?await test(solver,state,P,o,folder,'t'+n):[];note({rubs:n,minutes:+((performance.now()-began)/6e4).toFixed(1),...c,retries:[...retries],summary:summary(pulls),pulls})
  }
  if(n>=o.rubs)break
  const down=o.press*P.high/20,a=n/o.block*2.39996
  for(const [seconds,change] of [[down,q=>({velocity:[0,0,-20],swing:[0,0,0]})],[o.block/o.beat,q=>({velocity:[0,0,0],swing:[o.reach*cos(a),o.reach*sin(a),0],frequency:o.beat,phase:-2*PI*o.beat*q.state().time})],[down,q=>({velocity:[0,0,20],swing:[0,0,0]})]]){
   const q=solver.reopen(state);q.tool(loc,change(q));const got=await run(q.save(),{seconds,threads:o.threads},folder,'rub');state=got.bytes
  }
  const name=`${folder}/partial-${n+o.block}`;writeFileSync(name+'.tmp',state);renameSync(name+'.tmp',name+'.strands');for(const old of keptAt())if(old<n+o.block)unlinkSync(`${folder}/partial-${old}.strands`)
 }
}
/** Tests a patch that an earlier run saved, with another friction or with hair that dried in its present shape. Adds a line to `out`/again.jsonl. */
export async function again(wish){
 const folder=wish.out,first=JSON.parse(readFileSync(folder+'/result.jsonl','utf8').split('\n')[0]).options,o={...first,...wish},solver=await strandSolver(),{list,high,length}=JSON.parse(readFileSync(folder+'/hairs.json','utf8'))
 const pulls=await test(solver,new Uint8Array(readFileSync(`${folder}/state-${o.again}.strands`)),{list,high,length},o,folder,`again-${o.again}-${o.friction}-${o.set}`)
 writeFileSync(folder+'/again.jsonl',JSON.stringify({rubs:o.again,friction:o.friction,set:o.set,retries:[...retries],summary:summary(pulls),pulls})+'\n',{flag:'a'});console.log(JSON.stringify(summary(pulls)))
}
if(process.argv[1]===new URL(import.meta.url).pathname){
 const o={};for(let k=2;k+1<process.argv.length;k+=2){const v=process.argv[k+1];o[process.argv[k].slice(2)]=Number.isFinite(+v)?+v:v}
 await ('again' in o?again(o):study(o))
}
