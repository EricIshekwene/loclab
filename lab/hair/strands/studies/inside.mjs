// Study "inside": how do coiled hairs lie inside a loc? The bodies of the locs in the app are taken from what comes out here
// (packed by pack.mjs). Runs the native solver (needs clang).
//
//   node lab/hair/strands/studies/inside.mjs --out FOLDER [--turn 6.34 --rise .386] [--flip .3] [--period 16] [--along 1.5] [--rows 14] [--sites 16] [--passes 4] [--packs .03,.05,.08,.12,.17] [--seed 1] [--threads 1]
//
// A block cut from the middle of an endless loc: all six borders join up. Every hair runs along x through the block several times, each
// time one place further, and then goes on as the next hair. So every row of the block is one endless hair, and each mm of loc holds
// exactly `along` mm of every hair.
// It starts as straight hairs side by side. Then the block gets shorter until the hairs have `along` mm per mm: the coils come back, as
// in a strand that gets wet. Then the block gets narrower until the hair fills the wanted share of the space (`packs`): that is what
// holds do in a real loc, they keep the hair together. No hair can pass another at any time.
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {nativeProgram} from '../native.mjs'
import {scaleFriction,strandSolver} from '../solver.js'
import {curl} from '../../fibre.js'
import {usual} from '../../variables.js'
const {PI,cos,hypot,max,min,round,sin,sqrt}=Math
const seg=.25,area=PI*.049*.029
const dice=seed=>{let a=seed*2654435761>>>0;return ()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}

/** Straight hairs side by side: rows of a honeycomb, every row one endless hair that moves on by one place per period. */
export function start({turn=6.34,rise=.386,flip=.3,period=16,along=1.5,rows=14,sites=16,passes=4,first=.02,seed=1,friction=.18,tolerance=1e-3,rounds=15}){
 if(sites%passes||rows%2)throw new Error('sites must be a multiple of passes, rows an even number')
 const r=dice(seed),v={...usual,turnMm:turn,coilRise:rise,flipChance:flip},gap=sqrt(area*along/(first*sqrt(3)/2)),n=round(passes*period*along/seg),hairs=[],list=[],each=sites/passes
 const P=n*seg*.998/passes,long=sqrt(P*P-gap*gap),size=[long,sites*gap,rows*gap*sqrt(3)/2],hand=[]
 for(let row=0;row<rows;row++){
  const x0=r()*long,turnAt=2*PI*r(),all=curl(v,seed,row,0,0,seg,n*each)
  for(let k=0;k<each;k++){
   const points=Array.from({length:n},(_,m)=>{const q=k*passes+m*passes/n;return [x0+q*long,(q+(row%2)/2)*gap-k*passes*gap+k*passes*gap,row*gap*sqrt(3)/2]})
   hairs.push({points,natural:'curl',second:[0,cos(turnAt+k),sin(turnAt+k)],curvature:[Array.from(all.curvature.subarray(k*n,k*n+n)),0],twist:Array.from(all.twist.subarray(k*n,k*n+n)),...scaleFriction(friction,2.1*friction)})
   list.push({start:list.length*n,nodes:n,row,next:row*each+(k+1)%each})
  }
 }
 void hand;return {list,size,goal:n*seg/passes/along,scene:{hairs,wrap:size,inertia:.01,drag:2e4,tolerance,rounds,newtonSteps:1}}
}

export async function study(wish){
 const o={along:1.5,packs:'.03,.05,.08,.12,.17',threads:1,seed:1,squeeze:.99,brake:1,...wish},solver=await strandSolver(),folder=o.out;mkdirSync(folder,{recursive:true})
 const {list,size,goal,scene}=start(o),file=`${folder}/result.jsonl`,packs=String(o.packs).split(',').map(Number),hair=list.reduce((q,h)=>q+h.nodes*seg,0)
 let s=solver.open(scene),time=0,wall=0,done=[]
 for(const h of list)for(const [node,edge] of [[h.start,h.start],[h.start+h.nodes-1,h.start+h.nodes-2]]){s.hold(node);s.guide[edge]=.03/seg**2;s.aim[3*edge]=seg;s.aim[3*edge+1]=s.aim[3*edge+2]=0}
 const share=()=>hair*area/(size[0]*size[1]*size[2])
 // Goes on from the last saved shape when the run was cut off.
 if(o.resume&&existsSync(file))done=readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l))
 if(done.length){const last=done.at(-1);s=solver.reopen(new Uint8Array(readFileSync(`${folder}/state-${last.name}.strands`)));size.splice(0,3,...last.size);time=last.time;wall=last.wall}
 else{writeFileSync(file,'');writeFileSync(`${folder}/hairs.json`,JSON.stringify({list,seg,options:{...o,out:undefined}}))}
 async function go(seconds,step=1e-3){
  const from=`${folder}/now.in`,to=`${folder}/now.out`;writeFileSync(from,s.save())
  const report=await new Promise((ok,fail)=>{const p=spawn(nativeProgram(),['run',from,to,'--seconds',String(seconds),'--step',String(step),'--threads',String(o.threads)],{stdio:['ignore','pipe','inherit']});let t='';p.stdout.on('data',d=>t+=d);p.on('close',()=>{try{ok(JSON.parse(t.trim().split('\n').at(-1)))}catch(e){fail(e)}})})
  if(!report.finished)throw new Error('The solver got stuck');wall+=report.wall;time+=seconds;s=solver.reopen(new Uint8Array(readFileSync(to)))
 }
 // Single places that jump are held back alone, else one of them slows down the whole block (README, "Brake").
 s.set('brake',o.brake)
 /** Changes the size of the block: every place moves in proportion, so no hair passes another. */
 const resize=(...f)=>{const x=s.x;for(let i=0;i<x.length;i++)x[i]*=f[i%3];for(let c=0;c<3;c++)size[c]*=f[c];s.set('wrap',size)}
 const note=name=>{const shot={name,size:size.slice(),share:+share().toFixed(4),time:+time.toFixed(3),wall:round(wall),touching:s.contactsNow().length};writeFileSync(`${folder}/shape-${name}.bin`,Float32Array.from(s.x));writeFileSync(`${folder}/state-${name}.strands`,s.save());writeFileSync(file,JSON.stringify(shot)+'\n',{flag:'a'});console.log(new Date().toISOString().slice(11,19),JSON.stringify(shot));done.push(shot)}
 const has=name=>done.some(d=>d.name===name)
 if(!has('coiled')){
  while(size[0]>goal*1.0001){resize(max(goal/size[0],.985),1,1);await go(.012)}
  await go(.05);note('coiled')
 }
 for(const pack of packs){
  if(share()>=pack*.9999||has(String(pack)))continue
  while(share()<pack*.9999){const f=max(o.squeeze,sqrt(share()/pack));resize(1,f,f);await go(.008)}
  await go(.03);note(String(pack))
 }
}
if(process.argv[1]===new URL(import.meta.url).pathname){const o={};for(let k=2;k+1<process.argv.length;k+=2){const v=process.argv[k+1];o[process.argv[k].slice(2)]=Number.isFinite(+v)?+v:v}await study(o)}
