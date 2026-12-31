// Study "loose": how does loose, tightly coiled hair lie above the scalp when it belongs to no loc?
// The hair of the app is taken from what comes out here (pack.mjs, lab/hair/crowd.js). Runs the native solver (needs clang).
//
//   node lab/hair/strands/studies/loose.mjs --out FOLDER [--curl 4C | --turn 6.34 --rise .386] [--wide 13] [--groups 100] [--length 60] [--spread .1] [--flip .3] [--seed 1] [--threads 1] [--seconds 1]
//
// Every hair is held in its pore, which also gives it a direction. It starts pulled straight up, as after combing or a wash with the head down, and
// shrinks into its coil among its neighbours. As all hairs start side by side and none can pass another, every
// winding at the end was made by a free tip. `flip` = chance per turn that the coil changes its hand.
// The borders of the patch wrap round (`--open 1` leaves them open): what goes out on one side touches what stands on the
// other. So nothing can fall aside, as on a head, and the result can be laid side by side without a seam.
import {spawn} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {nativeProgram} from '../native.mjs'
import {scaleFriction,strandSolver} from '../solver.js'
import {curls} from './hold.mjs'
import {coil} from '../../fibre.js'
const {PI,atan2,cos,exp,hypot,log,max,min,round,sin,sqrt}=Math
const seg=.25,clean=.18
const dice=seed=>{let a=seed*2654435761>>>0;return ()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
const bell=r=>sqrt(-2*log(1-r()))*cos(2*PI*r())

/** Curvature and twist of the coil that was asked for: by name, or by hair per turn [mm] and height of a turn over its hair. */
const coilOf=o=>{if(!o.turn)return curls[o.curl];const c=coil({turnMm:o.turn,coilRise:o.rise});return [c.curvature,c.twist]}

/** Way from b to a, to the nearest copy of b when the borders wrap round every `wrap` mm. */
export const gap=(a,b,wrap)=>{const x=a[0]-b[0],y=a[1]-b[1];return wrap?[x-wrap*round(x/wrap),y-wrap*round(y/wrap)]:[x,y]}

/** Hair groups as on a scalp: spread without bunching, one to four hairs side by side in each. Places repeat every `wide` mm.
 * @source 04-layout: groups per cm2, hairs per group, distance inside a group (04-U26), rows across the flow (04-U37)
 */
function groupsOn(wide,perCm2,r){
 const n=round(wide*wide*perCm2/100),middles=[],pores=[]
 for(let k=0;k<n;k++){let best=null,far=-1;for(let c=0;c<30;c++){const p=[(r()-.5)*wide,(r()-.5)*wide],d=middles.length?min(...middles.map(q=>hypot(...gap(p,q,wide)))):1;if(d>far){far=d;best=p}}middles.push(best)}
 middles.forEach((m,g)=>{
  const u=r(),hairs=u<.25?1:u<.65?2:u<.92?3:4,row=r()<.6?PI/2:PI*r(),at=[0];for(let k=1;k<hairs;k++)at.push(at[k-1]+.1+.1*r())
  for(const d of at)pores.push({g,pore:[m[0]+(d-at.at(-1)/2)*cos(row),m[1]+(d-at.at(-1)/2)*sin(row)]})
 })
 return pores
}

/** The starting patch: straight hairs of different length, combed straight up. The skin holds the direction in which each one leaves it:
 * they all lean towards +x, by `lean` degrees from upright, and every hair goes on bending the way its root bends, so its first turn goes that way too.
 * @source lean: exit angle 64 degrees at the crown (04-layout, blend of surgeons' and coiled-hair reports); scatter 6 and 25 degrees with 0.84 shared inside a group (scalp thread); that the coil goes on in the plane of the root, give or take `roll` degrees: assumption from the shape of the follicle (03-M01)
 */
export function start({curl='4C',turn:turnMm,rise,wide=13,groups=100,length=60,spread=.1,flip=.3,stick=0,seed=1,friction=clean,open=0,lean=26,roll=30,tolerance=1e-3,rounds=15}){
 const [k,t]=coilOf({curl,turn:turnMm,rise}),r=dice(seed),hairs=[],list=[],turn=2*PI/hypot(k,t),shared=[];let from=0
 for(const {g,pore} of groupsOn(wide,groups,r)){
  shared[g]??=[bell(r),bell(r)]
  const n=round(length*(1-spread*r())/seg)+1,way=25*PI/180*(.917*shared[g][0]+.4*bell(r)),tilt=(lean+6*bell(r))*PI/180,out=[sin(tilt)*cos(way),sin(tilt)*sin(way),cos(tilt)]
  const own=exp(.13*bell(r)),keep=exp(-seg/8),bends=[],twists=[];let noise=.12*bell(r),hand=r()<.5?1:-1
  for(let m=0;m<n;m++){bends.push(k*own*exp(noise));noise=keep*noise+.12*sqrt(1-keep*keep)*bell(r);if(r()<flip*seg/turn)hand=-hand;twists.push(hand*t)}
  const a=way+roll*PI/180*(.917*shared[g][1]+.4*bell(r))
  hairs.push({points:Array.from({length:n},(_,m)=>[...pore,m*seg]),natural:'curl',second:[cos(a),sin(a),0],curvature:[bends,0],twist:twists,...scaleFriction(friction,2.1*friction)})
  list.push({start:from,nodes:n,pore,g,out,inner:!open||max(Math.abs(pore[0]),Math.abs(pore[1]))<=wide/2-2});from+=n
 }
 return {list,wrap:open?0:wide,scene:{hairs,...(open?{}:{wrap:[wide,wide]}),inertia:.01,drag:2e4,gravity:[0,0,-9810],adhesion:stick,tolerance,rounds,newtonSteps:1,tools:[{kind:'plane',from:[0,0,-.04],normal:[0,0,1]}]}}
}
/** The skin round the pore: holds the place, and the direction like a spring [N mm per rad]. @limits nobody measured how stiff a pore is; 0.03 lets the pull of the coil turn a hair by about 6 degrees */
export function plant(s,list,stiff=.03){for(const h of list){s.hold(h.start).holdSpin(h.start);s.guide[h.start]=stiff/seg**2;for(let c=0;c<3;c++)s.aim[3*h.start+c]=h.out[c]*seg}}

/** Middle line of a coil: mean over one turn of hair; at the ends over what is there. */
const middleOf=(x,h,half)=>Array.from({length:h.nodes},(_,m)=>{const w=min(half,m,h.nodes-1-m),p=[0,0,0];for(let q=m-w;q<=m+w;q++)for(let c=0;c<3;c++)p[c]+=x[3*(h.start+q)+c]/(2*w+1);return p})

/** What the drawing needs to know: height, radius, how alike neighbours coil, how they gather, windings. */
export function look(s,list,turn,wrap=0){
 const x=s.x,half=round(turn/seg/2),inner=list.filter(h=>h.inner),out={}
 const lines=new Map(list.map(h=>[h,middleOf(x,h,half)])),at=(h,m)=>[x[3*(h.start+m)],x[3*(h.start+m)+1],x[3*(h.start+m)+2]]
 // Height reached per mm of hair, away from both ends.
 let up=0,run=0,rad=0,rr=0,n=0;const tops=[]
 for(const h of inner){const l=lines.get(h),a=half,b=h.nodes-1-half;tops.push(max(...Array.from({length:h.nodes},(_,m)=>at(h,m)[2])));if(b<=a)continue;up+=l[b][2]-l[a][2];run+=(b-a)*seg
  for(let m=a;m<=b;m++){const p=at(h,m),d=hypot(p[0]-l[m][0],p[1]-l[m][1],p[2]-l[m][2]);rad+=d;rr+=d*d;n++}}
 out.heightPerHair=+(up/run).toFixed(3);out.radius=+(rad/n).toFixed(3);out.radiusSpread=+sqrt(rr/n-(rad/n)**2).toFixed(3);out.top=+(tops.reduce((p,q)=>p+q,0)/tops.length).toFixed(2);out.highest=+max(...tops).toFixed(2)
 // At a height: where each hair crosses it first, direction of its coil there, against distance of the pores.
 const levels=[2,4,6,8,10],alike=[],gather=[]
 for(const z of levels){
  const here=[];for(const h of list){const l=lines.get(h);let m=0;while(m<h.nodes-half&&l[m][2]<z)m++;if(m>=h.nodes-half||m<half)continue;const p=at(h,m);here.push({h,axis:l[m],angle:atan2(p[1]-l[m][1],p[0]-l[m][0]),m})}
  const bins=[0,1,1.5,2,3,4,6,9],row=bins.slice(1).map(()=>[0,0,0])
  for(const a of here)if(a.h.inner)for(const b of here){if(a===b)continue;const g=gap(a.h.pore,b.h.pore,wrap),e=gap(a.axis,b.axis,wrap),d=hypot(...g),k=bins.findIndex((v,q)=>d<bins[q+1]);if(k<0||k>=row.length)continue;row[k][0]++;row[k][1]+=cos(a.angle-b.angle);row[k][2]+=hypot(...e)/d}
  alike.push({z,upTo:bins.slice(1),alike:row.map(v=>v[0]?+(v[1]/v[0]).toFixed(2):null),distance:row.map(v=>v[0]?+(v[2]/v[0]).toFixed(2):null)})
  // Gathering: hairs within 1 mm of a hair (middle lines), against an even spread of the same number.
  let near=0,count=0;for(const a of here)if(a.h.inner){count++;for(const b of here)if(a!==b&&hypot(...gap(a.axis,b.axis,wrap))<1)near++}
  let base=0,bc=0;for(const a of list)if(a.inner){bc++;for(const b of list)if(a!==b&&hypot(...gap(a.pore,b.pore,wrap))<1)base++}
  gather.push({z,hairs:here.length,near:+(near/count).toFixed(2),atSkin:+(base/bc).toFixed(2)})
 }
 out.alike=alike;out.gather=gather
 let turns=0,linked=0,most=0,pairs=0;for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){const A=list[a].pore,B=list[b].pore,g=gap(A,B,wrap);if(hypot(...g)>(wrap?min(6,wrap/2):6))continue;pairs++;const w=Math.abs(s.winding(list[a].start,list[a].start+list[a].nodes-1,list[b].start,list[b].start+list[b].nodes-1,[A[0]-B[0]-g[0],A[1]-B[1]-g[1]]));turns+=w;if(w>.5)linked++;most=max(most,w)}
 out.linkedPerHair=+(2*linked/list.length).toFixed(2);out.mostTurns=+most.toFixed(2);out.touching=s.contactsNow().length
 return out
}

export async function study(wish){
 const o={curl:'4C',threads:1,seconds:1,step:1e-3,...wish},solver=await strandSolver(),folder=o.out;mkdirSync(folder,{recursive:true})
 const {list,scene,wrap}=start(o),s=solver.open(scene);plant(s,list)
 writeFileSync(`${folder}/hairs.json`,JSON.stringify({list,seg,wrap,options:{...o,out:undefined}}));const turn=2*PI/hypot(...coilOf(o)),file=`${folder}/result.jsonl`;writeFileSync(file,'')
 let bytes=s.save(),time=0
 while(time<o.seconds-1e-9){
  const part=min(time<.5?.25:.5,o.seconds-time),from=`${folder}/now.in`,to=`${folder}/now.out`;writeFileSync(from,bytes)
  const report=await new Promise((done,fail)=>{const p=spawn(nativeProgram(),['run',from,to,'--seconds',String(part),'--step',String(o.step),'--threads',String(o.threads)],{stdio:['ignore','pipe','inherit']});let t='';p.stdout.on('data',d=>t+=d);p.on('close',()=>{try{done(JSON.parse(t.trim().split('\n').at(-1)))}catch(e){fail(e)}})})
  bytes=new Uint8Array(readFileSync(to));time+=part;const q=solver.reopen(bytes)
  writeFileSync(`${folder}/shape.bin`,Int16Array.from(q.x,v=>round(v*500)));writeFileSync(file,JSON.stringify({time,wall:round(report.wall),finished:report.finished,steps:report.steps,refused:report.rejected,rounds:report.rounds,...look(q,list,turn,wrap)})+'\n',{flag:'a'})
  if(!report.finished)throw new Error('The solver got stuck')
 }
 writeFileSync(`${folder}/end.strands`,bytes)
}
if(process.argv[1]===new URL(import.meta.url).pathname){const o={};for(let k=2;k+1<process.argv.length;k+=2){const v=process.argv[k+1];o[process.argv[k].slice(2)]=Number.isFinite(+v)?+v:v}await study(o)}
