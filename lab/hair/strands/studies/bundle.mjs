// Study "bundle": how do hundreds of coiled hairs lie inside a loc? The bodies of the locs in the app are taken from what comes out here.
// Runs the native solver (needs clang).
//
//   node lab/hair/strands/studies/bundle.mjs --out FOLDER [--hairs 91] [--turn 6.34 --rise .386] [--flip .3] [--long 18] [--along 1.5] [--packs .03,.05,.08,.12,.17] [--seed 1] [--threads 1]
//
// A piece of a loc whose two ends join up: every hair is held at one place, and one period further on it goes on as itself. So the piece
// can be laid end to end, and each mm of loc holds exactly `along` mm of every hair, as in a loc whose hairs are held.
// It starts as straight hairs side by side. Then its length shrinks from the full length of the hairs to length / along: the coils come
// back, as in a strand that gets wet. Then a ring of smooth rollers closes round it until the hair fills the wanted share of the
// space (`packs`). The ring stands for what holds do in a real loc: they keep the hair together. At the end the ring opens, which shows
// how far the bundle springs up again when nothing but friction holds it.
import {spawn} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {nativeProgram} from '../native.mjs'
import {scaleFriction,strandSolver} from '../solver.js'
import {curl} from '../../fibre.js'
import {usual} from '../../variables.js'
const {PI,ceil,cos,floor,hypot,max,min,round,sin,sqrt}=Math
const seg=.25,rollers=16,round3=3
const dice=seed=>{let a=seed*2654435761>>>0;return ()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}

/** Places on a honeycomb, from the middle outwards. */
function comb(count,gap){const all=[];const n=ceil(sqrt(count))+2;for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)all.push([gap*(i+.5*j),gap*j*sqrt(3)/2]);return all.sort((a,b)=>hypot(...a)-hypot(...b)).slice(0,count)}

export function start({hairs:count=91,turn=6.34,rise=.386,flip=.3,long=18,gap=.4,seed=1,friction=.18,tolerance=1e-3,rounds=15}){
 const r=dice(seed),v={...usual,turnMm:turn,coilRise:rise,flipChance:flip},n=round(long/seg),period=n*seg*.998,hairs=[],list=[] // the last edge, from the last place to the first one of the next period, is left open: a hair must not touch its own copy there
 for(const [k,[y,z]] of comb(count,gap).entries()){
  // Hair made at the root has the greater m. Node 0 is the root end; the hair of a loc runs from the skin (x low) outwards.
  const {curvature,twist}=curl(v,seed,k,0,40+long,-seg,n),a=2*PI*r(),x0=r()*period
  hairs.push({points:Array.from({length:n},(_,m)=>[x0+m*period/n,y,z]),natural:'curl',second:[0,cos(a),sin(a)],curvature:[Array.from(curvature),0],twist:Array.from(twist,t=>-t),...scaleFriction(friction,2.1*friction)})
  list.push({start:k*n,nodes:n})
 }
 const R=max(...comb(count,gap).map(p=>hypot(...p)))+gap,tools=Array.from({length:rollers},(_,q)=>{const a=2*PI*q/rollers,d=1.6*R+round3;return {kind:'cylinder',from:[0,d*cos(a),d*sin(a)],to:[1,d*cos(a),d*sin(a)],radius:round3,friction:0}})
 return {list,period,open:1.6*R,scene:{hairs,wrap:[period,0],inertia:.01,drag:2e4,tolerance,rounds,newtonSteps:1,tools}}
}

export async function study(wish){
 const o={hairs:91,along:1.5,packs:'.03,.05,.08,.12,.17',threads:1,seed:1,...wish},solver=await strandSolver(),folder=o.out;mkdirSync(folder,{recursive:true})
 const {list,period,open,scene}=start(o),s0=solver.open(scene);for(const h of list){s0.hold(h.start);s0.hold(h.start+h.nodes-1)}
 let s=s0,P=period,R=open,time=0,wall=0;const file=`${folder}/result.jsonl`;writeFileSync(file,'')
 const area=PI*.049*.029,hair=list.length*list[0].nodes*seg,share=()=>hair*area/(PI*R*R*P),shots=[]
 writeFileSync(`${folder}/hairs.json`,JSON.stringify({list,seg,options:{...o,out:undefined}}))
 async function go(seconds,step=1e-3){
  const from=`${folder}/now.in`,to=`${folder}/now.out`;writeFileSync(from,s.save())
  const report=await new Promise((done,fail)=>{const p=spawn(nativeProgram(),['run',from,to,'--seconds',String(seconds),'--step',String(step),'--threads',String(o.threads)],{stdio:['ignore','pipe','inherit']});let t='';p.stdout.on('data',d=>t+=d);p.on('close',()=>{try{done(JSON.parse(t.trim().split('\n').at(-1)))}catch(e){fail(e)}})})
  if(!report.finished)throw new Error('The solver got stuck');wall+=report.wall;time+=seconds;s=solver.reopen(new Uint8Array(readFileSync(to)));return report
 }
 /** Makes the period shorter: every place moves along x in proportion. No hair can pass another by that. */
 const shorten=to=>{const f=to/P,x=s.x;for(let i=0;i<x.length;i+=3)x[i]*=f;P=to;s.set('wrap',[P,0])}
 const ring=v=>{for(let q=0;q<rollers;q++){const a=2*PI*q/rollers;s.tool(q,{velocity:[0,v*cos(a),v*sin(a)]})}}
 /** Moves the held places of every hair with the bundle. */
 const draw=f=>{for(const h of list)for(const i of [h.start,h.start+h.nodes-1]){s.x[3*i+1]*=f;s.x[3*i+2]*=f}}
 const widest=()=>{let w=0;for(let i=0;i<s.x.length;i+=3)w=max(w,hypot(s.x[i+1],s.x[i+2]));return w}
 const note=name=>{const shot={name,period:P,ring:R,share:+share().toFixed(4),widest:+widest().toFixed(2),time:+time.toFixed(3),wall:round(wall),touching:s.contactsNow().length};shots.push(shot);writeFileSync(`${folder}/shape-${name}.bin`,Float32Array.from(s.x));writeFileSync(file,JSON.stringify(shot)+'\n',{flag:'a'});console.log(new Date().toISOString().slice(11,19),JSON.stringify(shot))}
 const goal=list[0].nodes*seg/o.along;note('start')
 while(P>goal*1.0001){shorten(max(goal,P*.985));await go(.012)}
 await go(.05);note('coiled')
 for(const pack of String(o.packs).split(',').map(Number)){
  if(share()>=pack)continue
  while(share()<pack*.9999){const next=max(sqrt(hair*area/(PI*pack*P)),R-.12),T=(R-next)/8;ring(-(R-next)/T);const w=widest();if(w>next)draw(min(1,next/w));R=next;await go(T);ring(0)}
  await go(.03);note(String(pack))
 }
 writeFileSync(`${folder}/end.strands`,s.save())
 ring(20);await go(.1);R+=2;ring(0);await go(.1);note('open')
}
if(process.argv[1]===new URL(import.meta.url).pathname){const o={};for(let k=2;k+1<process.argv.length;k+=2){const v=process.argv[k+1];o[process.argv[k].slice(2)]=Number.isFinite(+v)?+v:v}await study(o)}
