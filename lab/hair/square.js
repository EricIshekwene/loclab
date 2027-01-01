// Hair for a square of scalp: every hole of the scalp gets a hair that was solved among its neighbours.
//
//   await readySquare(settings)                      // loads the patch of solved hair, once
//   const {steps, points, lengths} = hairsOf({box, sideMm, count, records, settings, seed, day})
//
// The holes, their directions and their thickness come from the scalp (`holesAt` in grown.js). How long a hair is today comes from
// its clock. How it lies comes from a patch of coils that was solved with the strand physics (crowd.js): every group of
// hairs gets the nearest group of the patch that has enough hairs. Near the skin the solved hair is led to its own hole and
// direction; from about 4 mm of hair on it lies exactly as it was solved among its neighbours.
import {scalpOf} from '../scalp/settings.js'
import {crowdFor,fitted,loadedCrowd} from './crowd.js'
import {Loose,holesOf,speedsOf} from './loose.js'
import {rise} from './mathx.js'
import {draw,purposes as P} from './random.js'
import {valuesOf} from './settings.js'
import {across,cross,unit} from './vectors.js'
const {ceil,cos,exp,floor,hypot,max,min,round,sin,sqrt}=Math

/** Way along the hair on which it goes from its hole to its solved place, and on which its direction at the skin fades [mm of a 6.34 mm coil]. */
export const settle={place:4,direction:2}

/** Loads the patch that fits the hair of these settings. Call it once before `hairsOf`, and again when curl settings change. */
export const readySquare=settings=>crowdFor(valuesOf(settings))

/** Which solved hair each hole gets.
 * @param {object} crowd - result of `readCrowd` @param {number} size - factor on its lengths @param {Float64Array} at - x y of every hole on the flat square [mm] @param {ArrayLike<number>} unit - number of the hair group of every hole @param {number} seed - number of the head
 * @returns {{hair:Int32Array,shift:Float64Array,mirror:number,reused:number}} solved hair of every hole; way from the hole of the solved hair to the own hole, in the axes of the patch [mm]; -1 for a mirrored patch; `reused` = holes that had to share a solved hair, because this scalp has more holes than the patch
 */
export function matched(crowd,size,at,unit,seed){
 const n=unit.length,W=crowd.wrap*size,mirror=draw(seed,P.square,1)<.5?-1:1,ox=W*draw(seed,P.square,2),oy=W*draw(seed,P.square,3)
 const groups=new Map();for(let k=0;k<n;k++){if(!groups.has(unit[k]))groups.set(unit[k],[]);groups.get(unit[k]).push(k)}
 // Solved groups: middle and hairs, longest first.
 const own=new Map();for(let j=0;j<crowd.count;j++){const g=crowd.group[j];if(!own.has(g))own.set(g,[]);own.get(g).push(j)}
 const solved=[...own.values()].map(list=>({list,x:list.reduce((a,j)=>a+crowd.pores[2*j],0)/list.length*size,y:list.reduce((a,j)=>a+crowd.pores[2*j+1],0)/list.length*size}))
 const wanted=[...groups.values()].map(list=>{let x=0,y=0;for(const k of list){x+=at[2*k]/list.length;y+=at[2*k+1]/list.length}return {list,x:x+ox,y:mirror*y+oy}})
 // Biggest groups choose first; a solved group is given away once per copy of the patch.
 wanted.sort((a,b)=>b.list.length-a.list.length||a.list[0]-b.list[0])
 const hair=new Int32Array(n).fill(-1),shift=new Float64Array(2*n),taken=new Set(),used=new Set(),left=[];let reused=0
 const copy=(j,tx,ty)=>({j,tx,ty,x:crowd.pores[2*j]*size+tx*W,y:crowd.pores[2*j+1]*size+ty*W}),give=(m,t)=>{hair[m.k]=t.j;shift[2*m.k]=m.x-t.x;shift[2*m.k+1]=m.y-t.y;used.add(`${t.j} ${t.tx} ${t.ty}`)}
 for(const w of wanted){
  let best=null,least=Infinity
  for(let g=0;g<solved.length;g++){
   const q=solved[g],tx=round((w.x-q.x)/W),ty=round((w.y-q.y)/W),dx=w.x-q.x-tx*W,dy=w.y-q.y-ty*W,far=hypot(dx,dy)+.6*size*max(0,w.list.length-q.list.length)+.15*size*max(0,q.list.length-w.list.length)
   if(far<least&&!taken.has(`${g} ${tx} ${ty}`)){least=far;best={g,tx,ty}}
  }
  const mine=w.list.map(k=>({k,x:at[2*k]+ox,y:mirror*at[2*k+1]+oy}));if(!best){left.push(...mine);continue}
  taken.add(`${best.g} ${best.tx} ${best.ty}`);left.push(...pairUp(mine,solved[best.g].list.map(j=>copy(j,best.tx,best.ty)),give))
 }
 // Two hairs never share a solved one while there are free ones: they would lie in the same place. What is left over takes the nearest that is free.
 for(const m of left){
  let best=null,least=Infinity
  for(let pass=0;pass<2&&!best;pass++)for(let j=0;j<crowd.count;j++){const tx=round((m.x-crowd.pores[2*j]*size)/W),ty=round((m.y-crowd.pores[2*j+1]*size)/W),t=copy(j,tx,ty),d=hypot(m.x-t.x,m.y-t.y);if(pass?d>W/4&&d<least:d<least&&!used.has(`${j} ${tx} ${ty}`)){least=d;best=t}}
  if(used.has(`${best.j} ${best.tx} ${best.ty}`)){reused++;hair[m.k]=best.j}else give(m,best)
 }
 return {hair,shift,mirror,reused}
}
/** Gives every one of `mine` the nearest of `theirs`, each once. @returns {object[]} those of `mine` for which none was left */
function pairUp(mine,theirs,give){
 const free=new Set(theirs),open=new Set(mine)
 while(open.size&&free.size){
  let best=null,least=Infinity
  for(const m of open)for(const t of free){const d=(m.x-t.x)**2+(m.y-t.y)**2;if(d<least){least=d;best=[m,t]}}
  give(...best);open.delete(best[0]);free.delete(best[1])
 }
 return [...open]
}

/** All hairs of the square today.
 * @param {object} o
 * @param {number[]} [o.box] - middle and size of the square: u, v, width, height [rad] @param {number} [o.sideMm] - its side [mm]; both only name the square, the holes say where it is
 * @param {number} o.count - number of holes @param {object} o.records - result of `holesAt` for them @param {object} [o.settings] - settings of the case: `square.hairMm`, `hair.*`, `scalp.*`
 * @param {number} [o.seed] - number of the head @param {number} [o.day] - day since day 0
 * @param {number} [o.cutDay] - day on which all hair was cut to `square.hairMm`; without it the hair is kept at that length
 * @param {{serial:number,day:number}[]} [o.lost] - hairs that were pulled out with their root, and when; `serial` = number of the hole
 * @param {object[]} [o.care] - what happened to this hair, see events.js: `pluck` and `snap` (with `leftMm`, one number or one per hole) name the holes of the square in `holes`; `shed` and `childbirth` of the head work as they are. A stub grows on from what was left
 * @param {number} [o.fine] - largest distance of the points along a hair [mm]
 * @returns {{steps:number,points:Float32Array,lengths:Float32Array,generation:Int32Array,phase:Uint8Array,thick:Float32Array,white:Uint8Array}} `points` = x y z of steps + 1 places per hair, from the hole to the tip, head axes [mm]; `lengths` = hair from hole to tip [mm], 0 for an empty hole; `phase` 0 growing, 1 shrinking, 2 resting, 3 ready to fall, 4 empty; `thick` = thickness of every place against the full thickness of the hair
 * @equation place = hole + frame x (solved hair - shift x rise(s, 0, 4 mm)) + (exit - first direction) x s exp(-(s/0.8 mm)^2)
 * @source crowd.js for the shapes; clock.js for the lengths
 */
export function hairsOf({count,records,settings={},seed=2026,day=0,cutDay=day,lost=[],care=[],fine=.5}){
 const v=valuesOf(settings),crowd=loadedCrowd(v),longest=settings['square.hairMm']??50,who=holesOf(records)
 const loose=new Loose({seed,values:{...v,startMm:1e9},count,who,...speedsOf(records,scalpOf(settings),v,seed),cuts:[{day:max(0,cutDay),mm:longest}],touched:lost.map(l=>({who:who[l.serial],day:l.day,kind:'pluck'})),care}).to(day)
 const lengths=new Float32Array(count),generation=new Int32Array(count),phase=new Uint8Array(count),white=new Uint8Array(count);let most=0
 for(let k=0;k<count;k++){lengths[k]=loose.length(k);generation[k]=loose.generation(k);phase[k]=loose.phase(k);white[k]=loose.white(k)?1:0;most=max(most,lengths[k])}
 const steps=max(8,ceil(most/fine)),points=new Float32Array(3*(steps+1)*count),thick=new Float32Array((steps+1)*count)
 // Flat axes of the square: its middle, the direction in which its hairs lean, and across.
 const pos=records.position,nor=records.normal,mid=[0,0,0],up=[0,0,0],flow=[0,0,0];for(let k=0;k<count;k++)for(let c=0;c<3;c++){mid[c]+=pos[3*k+c]/count;up[c]+=nor[3*k+c];flow[c]+=records.bend[3*k+c]}
 unit(up);let ax=across(flow,up);if(!ax)ax=across([1,0,0],up)??across([0,1,0],up);const ay=cross(up,ax),at=new Float64Array(2*count)
 for(let k=0;k<count;k++){let x=0,y=0;for(let c=0;c<3;c++){const d=pos[3*k+c]-mid[c];x+=d*ax[c];y+=d*ay[c]}at[2*k]=x;at[2*k+1]=y}
 const size=v.turnMm/crowd.about.turnMm,{hair,shift,mirror}=matched(crowd,size,at,records.unit,seed),kept=new Map(),place=settle.place*size,fade=settle.direction*size
 for(let k=0;k<count;k++){
  const o=3*(steps+1)*k,length=lengths[k],n=[nor[3*k],nor[3*k+1],nor[3*k+2]]
  for(let i=0;i<=steps;i++)thick[(steps+1)*k+i]=length>0?loose.thick(k,loose.tipAt(k)+length*(1-i/steps)):0
  if(!(length>0)){for(let i=0;i<=steps;i++)for(let c=0;c<3;c++)points[o+3*i+c]=pos[3*k+c];continue}
  const X=across(ax,n),Y=cross(n,X),j=hair[k];if(!kept.has(j))kept.set(j,fitted(crowd,j,v));const line=longer(kept.get(j),length+2),p=line.points,h=line.step
  // First direction of the solved hair in head axes, against the direction of the hole.
  const tilt=[0,0,0];{const l=hypot(p[3],p[4],p[5]);for(let c=0;c<3;c++)tilt[c]=records.exit[3*k+c]-(p[3]*X[c]+mirror*p[4]*Y[c]+p[5]*n[c])/l}
  // Place on the hair after `s` mm of the solved hair. Leading it to its own hole makes the first millimetres longer or shorter, so the way is measured there.
  const spot=(s,to,o)=>{
   const q=s/h,a=min(floor(q),p.length/3-2),f=q-a,away=rise(s,0,place),turn=s*exp(-((s/fade)**2)),x=between(p,a,f,0)-shift[2*k]*away,y=mirror*(between(p,a,f,1)-shift[2*k+1]*away),z=max(between(p,a,f,2),0)
   for(let c=0;c<3;c++)to[o+c]=pos[3*k+c]+x*X[c]+y*Y[c]+z*n[c]+tilt[c]*turn
  }
  const led=min(3*fade,length+2),pieces=ceil(led/.125),way=[0],here=[0,0,0],last=[0,0,0];spot(0,last,0)
  for(let i=1;i<=pieces;i++){spot(led*i/pieces,here,0);way.push(way[i-1]+hypot(here[0]-last[0],here[1]-last[1],here[2]-last[2]));for(let c=0;c<3;c++)last[c]=here[c]}
  for(let i=0,m=0;i<=steps;i++){
   const l=length*i/steps;while(m<pieces-1&&way[m+1]<l)m++
   spot(l>=way[pieces]?led+l-way[pieces]:led*(m+(l-way[m])/(way[m+1]-way[m]))/pieces,points,o+3*i)
  }
 }
 return {steps,points,lengths,generation,phase,thick,white}
}

/** Smooth curve through the places of a solved hair (Catmull-Rom): place a + f, one axis. */
function between(p,a,f,c){
 const n=p.length/3,q=i=>p[3*min(n-1,max(0,i))+c],p1=q(a),p2=q(a+1),p0=a>0?q(a-1):2*p1-p2,p3=a+2<n?q(a+2):2*p2-p1
 return p1+.5*f*(p2-p0+f*(2*p0-5*p1+4*p2-p3+f*(3*(p1-p2)+p3-p0)))
}

/** A hair that is longer than the solved one goes on as it did before: its own upper part is set on again, turned about the upright axis so that the
 * direction fits.
 * @limits not solved: a loose coil of more than 60 mm of hair would sag and lean on its neighbours
 */
function longer(line,length){
 let {points:p,step}=line;const need=ceil(length/step)+2,have=p.length/3;if(need<=have)return line
 const out=new Float32Array(3*need);out.set(p);let at=have-1
 const way=(q,i)=>{const x=q[3*i]-q[3*i-3],y=q[3*i+1]-q[3*i-2],z=q[3*i+2]-q[3*i-1],l=hypot(x,y,z);return [x/l,y/l,z/l]},bend=(q,i)=>{const a=way(q,i-1),b=way(q,i),l=hypot(a[0],a[1])*hypot(b[0],b[1]);return [(b[2]-a[2])/step,l>1e-9?(a[0]*b[1]-a[1]*b[0])/l/step:0]}
 while(at<need-1){
  const e=way(out,at),eb=bend(out,at);let from=-1,least=Infinity
  for(let i=round(.3*have);i<round(.65*have);i++){const d=way(p,i),b=bend(p,i),m=(d[2]-e[2])**2*4+(b[0]-eb[0])**2+(b[1]-eb[1])**2;if(m<least){least=m;from=i}}
  const d=way(p,from),turn=Math.atan2(e[1],e[0])-Math.atan2(d[1],d[0]),c=cos(turn),s=sin(turn),x0=out[3*at],y0=out[3*at+1],z0=out[3*at+2]
  for(let i=1;from+i<have-1&&at+i<need;i++){const x=p[3*(from+i)]-p[3*from],y=p[3*(from+i)+1]-p[3*from+1];out[3*(at+i)]=x0+c*x-s*y;out[3*(at+i)+1]=y0+s*x+c*y;out[3*(at+i)+2]=max(.05,z0+p[3*(from+i)+2]-p[3*from+2])}
  at=min(need-1,at+have-2-from)
 }
 return {points:out,step}
}
