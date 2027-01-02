// One loc made out of the hairs of others: what is left of a loc that was split, the locs of a head with new parts, or a loc that got
// hair from outside (added.js).
//
// No hair is made or lost here. Every hair keeps its name, its life, its length, its places and what it has been through, and only
// belongs to another loc from now on. A hair that stands in the skin goes with its hole. A hair that came out lies in the body of its
// old loc: when that is split it goes with the side on which it lies, otherwise it goes where the body goes. When its hole belongs to
// another loc now, or to no head at all, the new loc keeps a row for it that never grows a hair: see `noGuests` in lists.js.
// What holds two hairs of the same new loc together goes on holding them. What holds hairs of two different ones is a tangle between
// two locs from now on, like any other that grew across a part (roots.js), until a hand opens it.
//
// The numbers of a piece of loc (order, packing, wear, what lies on the hair) are those of the loc that the hair comes from, and where
// hair of several locs lies together their mean, each with as much weight as it brings hair.
import {overlap} from '../grid.js'
import {lives,never} from './clock.js'
import {behind,ends,fallen as ofFallen,holes as ofHoles,isOutside,more as M,piece,pieces as ofPieces,settings,words} from './lists.js'
import {Loc} from './loc.js'
const {abs,floor,hypot,max,min}=Math

const index=list=>Object.freeze(Object.fromEntries(list.map((name,i)=>[name,i]))),S=index(settings),H=index(ofHoles),P=index(ofPieces),F=index(ofFallen)
/** What a hole and its hair bring along, apart from where the hole stands in its section. */
const ofHole=['run','area','first','born','stops','falls','next','speed','generation','out','full','bornAt','stopAt','gone','cutOff','cutAt','natural','breaks','moved','lostHairs','elsewhere','madeAt','ageing','straight']
/** What the books of a hole count: hair that came out of the loc, hair that was cut off [mm], and hairs that are gone as a whole. */
const books=['gone','cutOff','lostHairs']
/** Numbers of a piece that are mixed, and those that come from the loc that brings most of the hair there; how it was twisted and when, `laid`, comes from the one that brings most of the order. */
const mixed=['order','packing','contour','added','steady','opens','ownCoil','hookSum','worn','wornIn','sound','soundIn','lint','frayed','later','laterWet','laterGain','rough','oil','gel','residue','curled','flat','gap','dark','mould'],taken=['luck','hookMade','frays','tint'],laid=['style','turned']
/** What is kept of the last wash, the last hairstyle, the last parting of the roots and the last hand that laid them: that of the loc whose body it gets. */
const ofHands=['damp','dampSince','tension','tensionAt','gathered','pulled','openAt','openSlid','openBroke','openLeft','drawnIn']
/** What a piece without hair is like, see `go` in days.c. */
const empty=(name,packing,rest)=>({packing,contour:rest,ownCoil:rest,sound:1,soundIn:1,rough:1,curled:1,dark:1,luck:1})[name]??0
/** What the lists say of a hole that has no hair and never gets one. */
export const shutHole=Object.freeze({cutAt:-1e18,generation:-1,born:-1,stops:-1,falls:-1,next:Infinity,out:1,stretchX:1,stretchY:1})
/** The same for the clock of so many of them. */
export function shutClock(day,n){const of=x=>new Float64Array(n).fill(x);return {day,factor:of(1),time:of(1),touched:[],generation:new Int32Array(n).fill(-1),born:of(-1),stops:of(-1),ready:of(-1),falls:of(-1),next:of(Infinity),speed:of(-1),white:new Int32Array(n).fill(never),plan:of(-1)}}

/** Middle and half size of a section on the plan, and millimetres of its plan for one radian. */
const scaleOf=(box,plot)=>({u:box[0],v:box[1],perU:plot.width/abs(box[2]),perV:plot.depth/box[3],W:plot.width/2,L:plot.depth/2})
const within=([p,q,r,s],u,v)=>abs(u-p)<=abs(r)/2+1e-9&&abs(v-q)<=s/2+1e-9,far=([p,q,r,s],u,v)=>hypot(max(0,abs(u-p)-abs(r)/2),max(0,abs(v-q)-s/2))
/** A point beyond the border, brought back as in a mirror, as in days.c. */
const back=(x,half)=>{for(let n=0;n<9&&abs(x)>half;n++)x=(x>half?2:-2)*half-x;return max(-half,min(half,x))}

/** The loc of a section on the day on which the head is parted anew, or on which it gets other hair.
 * @param {object} o
 * @param {object} o.given - everything that `new Loc` asks for about the new section: seed, id, values, count, who, run, plot, life, care and so on
 * @param {number[]} o.box - middle and size of the new section [rad] @param {{id:string,box:number[]}[]} o.near - its neighbours, in the order of `given.plot.ids`
 * @param {{loc:Loc,box:number[],near:{id:string,box:number[]}[],body:boolean,names?:(k:number)=>number}[]} o.parents - locs of the old parting whose holes or whose body it gets; body = its body becomes this one's, or a part of it; names = its hair comes from outside: number for the hair of each row
 * @param {(h:number,parent:object)=>boolean} o.takes - does hair number h of that loc go to this one? It is asked for every hole of the section of that loc, and for every hair that came out @param {(k:number,parent:object)=>boolean} [o.keeps] - do the books of row k of that loc, which has no hole there, go along?
 * @param {boolean} [o.split] - the new locs are parts of one body, which still hangs together @param {boolean} [o.same] - it is the same section as that of the first of the others
 * @returns {Loc} the new loc, on the day of the old ones. Its count of hairs that broke, tore or were combed out since day 0 is that of the body that it got
 */
export function regroup({given,box,near,parents,takes,keeps=(k,p)=>p.body,split=false,same=false}){
 const day=parents[0].loc.day,{count:holes,who,plot}=given,slot=new Map(Array.from(who,(w,k)=>[w,k])),begun=new Loc({...given,care:[]}),L=begun.laws,rest=begun.state.own[0][S.rest],here=scaleOf(box,plot)
 const old=parents.map(p=>{
  const {own,room,goneRoom,clock}=p.loc.state,l=p.loc,n=l.count,hairs=n+l.fallenCount;return {...p,own,room,goneRoom,clock,n,hairs,to:new Int32Array(hairs).fill(-1),row:new Int32Array(n).fill(-1),from:own[0][S.from],size:l.size,plan:scaleOf(p.box,l.plot),holeOf:h=>h<n?h:own[3][F.k*goneRoom+h-n],hole:(name,k)=>own[1][H[name]*n+k],piece:(name,i)=>own[2][P[name]*room+i],gone:(name,q)=>own[3][F[name]*goneRoom+q]}
 })
 // ---- which hair gets which number: first the holes, then rows for hair that has no hole here, then what came out
 for(const p of old)for(let k=0;k<p.loc.holes;k++)if(takes(k,p)){const at=slot.get(p.loc.who[k]);if(at===undefined)throw new Error('A hair was given to a loc that does not know its hole.');p.to[k]=at}
 const guests={who:[],x:[],y:[],wide:[],thin:[],mm:[],from:[]}
 const rowFor=(p,k)=>{
  // Hair from outside is called by another number when that one is taken already: no two hairs are one.
  let w=p.names?p.names(k):p.loc.who[k];if(isOutside(w))while(slot.has(w))w++;const at=slot.get(w);if(at!==undefined)return at
  const x=p.loc.across[k],y=p.loc.along[k],[wide,thin]=p.loc.hairOf(k),row=holes+guests.who.length;slot.set(w,row)
  // In a part of a body it lies where it lay. In a body that moves to another section it keeps its side.
  guests.who.push(w);guests.x.push(split?back((p.plan.u+x/p.plan.perU-here.u)*here.perU,here.W):x*here.W/p.plan.W);guests.y.push(split?back((p.plan.v+y/p.plan.perV-here.v)*here.perV,here.L):y*here.L/p.plan.L);guests.wide.push(wide);guests.thin.push(thin);guests.mm.push(0);guests.from.push(p.loc.grewIn(k));return row
 }
 let fallen=0;for(const p of old){const own=p.names?0:p.loc.holes;for(let k=own;k<p.n;k++)if(!p.names&&keeps(k,p))p.row[k]=rowFor(p,k);for(let h=p.n;h<p.hairs;h++)if(takes(h,p)){const k=p.holeOf(h);if(p.row[k]<0)p.row[k]=rowFor(p,k);p.to[h]=fallen++}}
 const count=holes+guests.who.length;for(const p of old)for(let h=p.n;h<p.hairs;h++)if(p.to[h]>=0)p.to[h]+=count
 const from=min(...old.map(p=>p.from),begun.state.own[0][S.from]),size=max(...old.map(p=>p.from+p.size))-from,goneRoom=max(64,fallen+1),own=[begun.state.own[0].slice(),new Float64Array(ofHoles.length*count),new Float64Array(ofPieces.length*size),new Float64Array(ofFallen.length*goneRoom),new Float64Array(ends*(count+goneRoom))],set=(name,k,x)=>{own[1][H[name]*count+k]=x},get=(name,k)=>own[1][H[name]*count+k]
 // ---- holes
 const clock=shutClock(day,count),X=behind(plot.x,Float64Array.from(guests.x)),Y=behind(plot.y,Float64Array.from(guests.y));for(const name in shutHole)for(let k=0;k<count;k++)set(name,k,shutHole[name])
 for(let k=0;k<count;k++){set('across',k,X[k]);set('along',k,Y[k]);if(k>=holes){set('named',k,guests.who[k-holes]);continue}set('named',k,who[k]);set('run',k,begun.run[k]);set('runNext',k,begun.run[k]);set('area',k,begun.area[k]);set('stretchX',k,plot.stretch?.[0][k]??1);set('stretchY',k,plot.stretch?.[1][k]??1)}
 const seen=new Set();for(const p of old){for(let k=0;k<p.loc.holes;k++){const at=p.to[k];if(at<0)continue;for(const name of ofHole)set(name,at,p.hole(name,k));clock.factor[at]=p.clock.factor[k];clock.time[at]=p.clock.time[k];for(const name of lives)clock[name][at]=p.clock[name][k]}
  for(const [w,list] of p.clock.touched)if(slot.get(w)<holes&&!seen.has(w)){seen.add(w);clock.touched.push([w,[...list]])}}
 const known=new Set(Array.from({length:holes},(_,k)=>k));for(const p of old)for(let k=0;k<p.n;k++){
  const at=p.row[k];if(at<0)continue
  if(!known.has(at)){known.add(at);for(const name of ['run','area','first','madeAt','straight'])set(name,at,p.hole(name,k));set('runNext',at,p.hole('run',k));clock.factor[at]=p.clock.factor[k];clock.time[at]=p.clock.time[k];clock.white[at]=p.clock.white[k]}
  // Hair that lay apart from its hole brings its books along. When it comes back to it, it is no longer elsewhere.
  if(k>=p.loc.holes&&!p.names){const mm=p.loc.guests.mm[k-p.loc.holes];for(const name of books)set(name,at,get(name,at)+p.hole(name,k));if(at<holes)set('elsewhere',at,get('elsewhere',at)-mm);else guests.mm[at-holes]+=mm}
 }
 // ---- hairs that came out
 const put=(name,q,x)=>{own[3][F[name]*goneRoom+q]=x}
 for(const p of old)for(let h=p.n;h<p.hairs;h++){
  const at=p.to[h],k=p.holeOf(h),fresh=k<p.loc.holes||!!p.names,mm=fresh?p.loc.mmOn(h,-Infinity,Infinity):0;if(at<0){if(p.to[k]>=0&&k<p.loc.holes)set('elsewhere',p.to[k],get('elsewhere',p.to[k])+mm);continue}
  const q=at-count,mine=p.row[k];for(const name of ofFallen)put(name,q,p.gone(name,h-p.n));put('k',q,mine);if(p.names)put('broken',q,0);if(fresh&&mine>=holes)guests.mm[mine-holes]+=mm
  const turn=p.hole('run',k)-get('run',mine);if(turn)put('born',q,p.gone('born',h-p.n)+turn)
 }
 // A hole whose hair has not come yet can change the way of its hairs at once; the others do it with their next hair.
 for(let k=0;k<holes;k++)if(get('out',k)>0||get('generation',k)<0){const turn=get('run',k)-get('runNext',k);if(turn){for(let q=0;q<fallen;q++)if(own[3][F.k*goneRoom+q]===k)own[3][F.born*goneRoom+q]+=turn;set('run',k,get('runNext',k))}}
 for(const p of old)for(let h=0;h<p.hairs;h++){const at=p.to[h];if(at<0)continue;for(let e=0;e<ends;e++)own[4][e*(count+goneRoom)+at]=p.own[4][e*(p.n+p.goneRoom)+h]}
 // ---- pieces
 const lies=old.map(p=>{const sum=new Float64Array(size);for(let h=0;h<p.hairs;h++)if(p.to[h]>=0&&(h>=p.n||p.loc.lengthOf(h)>0)){const {tip,root}=p.loc.hairAt(h);for(let a=tip;a<root-1e-12;){const i=floor(a/piece+1e-12),b=min(root,(i+1)*piece);sum[i-from]+=b-a;a=b}}return sum})
 const names=near.map(h=>h.id),heirs=old.map(p=>p.near.map(o=>near.map((h,i)=>h.id===o.id||!same&&overlap(h,o)?i:-1).filter(i=>i>=0))),siblings=split?near.map((h,i)=>parents.some(p=>within(p.box,h.box[0],h.box[1]))?i:-1).filter(i=>i>=0):[]
 const turned=(bits,p)=>{let out=0;p.forEach((list,o)=>{if(bits>>>o&1)for(const i of list)out|=1<<i});return out>>>0},both=siblings.reduce((b,i)=>(b|1<<i)>>>0,0),write=(name,i,x)=>{own[2][P[name]*size+i]=x}
 for(let i=0;i<size;i++){
  let all=0,main=-1;old.forEach((p,j)=>{const w=lies[j][i];all+=w;if(w>0&&(main<0||w>lies[main][i]))main=j});const at=p=>i+from-p.from
  if(main<0){for(const name of ofPieces)write(name,i,empty(name,L.packLoose,rest));continue}
  for(const name of mixed){let sum=0;if(old.length===1)sum=old[0].piece(name,at(old[0]));else{old.forEach((p,j)=>{if(lies[j][i]>0)sum+=lies[j][i]*p.piece(name,at(p))});sum/=all}write(name,i,sum)}
  let orderly=main,most=-1;if(old.length>1)old.forEach((p,j)=>{const x=lies[j][i]>0?lies[j][i]*p.piece('order',at(p)):-1;if(x>most){most=x;orderly=j}})
  const p=old[main];for(const name of taken)write(name,i,p.piece(name,at(p)));for(const name of laid)write(name,i,old[orderly].piece(name,at(old[orderly])));write('closed',i,turned(p.piece('closed',at(p)),heirs[main]));write('joins',i,(turned(p.piece('joins',at(p)),heirs[main])|both)>>>0)
  write('hung',i,old.reduce((sum,q)=>{const a=at(q);return sum+(q.body&&a>=0&&a<q.size?q.piece('hung',a):0)},0))
 }
 // ---- what holds them
 const mine=Array.from({length:count},()=>[]);for(const p of old)for(let h=0;h<p.hairs;h++){const to=p.to[h];if(to<0||h<p.n&&!(p.loc.lengthOf(h)>0))continue;const {tip,root}=p.loc.hairAt(h);mine[to<count?to:own[3][F.k*goneRoom+to-count]].push([tip,root,to])}
 const kept=[],float=new Float32Array(1),bits=new Uint32Array(float.buffer),used=new Set(),key=(h,x)=>h*4294967296+x
 /** The hair of this loc at the place x that stands nearest to a point of its plan. */
 const stands=(x,y,place,not)=>{let best=-1,least=Infinity;for(let k=0;k<count;k++){const d=(X[k]-x)**2+(Y[k]-y)**2;if(d>=least)continue;for(const [tip,root,h] of mine[k])if(h!==not&&place>=tip&&place<root){best=h;least=d}}return best}
 for(const p of old){
  const w=p.own[5],places=new Float32Array(w.buffer,w.byteOffset,w.length),inside=(x,y)=>[p.plan.u+x/p.plan.perU,p.plan.v+y/p.plan.perV]
  for(let i=0;i<w.length;i+=words){
   const a=w[i],hair=a&0xffffff,to=p.to[hair];if(to<0)continue;const side=a>>>26&31,place=places[i+3],kb=p.holeOf(w[i+1]),[u,v]=inside(p.loc.across[kb],p.loc.along[kb]);let b=p.to[w[i+1]],other=0,U=u,V=v
   if(side){
    // The true partner stands on the other side of the border, where the mirror image of this hair of the own loc is. That can be a place in this section now.
    const [s]=p.loc.plot.sides[side-1];if(s<2)U=2*(p.plan.u+(s?1:-1)*p.plan.W/p.plan.perU)-u;else V=2*(p.plan.v+(s===3?1:-1)*p.plan.L/p.plan.perV)-v
    if(within(box,U,V))b=-1;else{const list=heirs[old.indexOf(p)][side-1],pool=list.length?list:near.map((_,j)=>j);other=1+pool.reduce((m,j)=>m<0||far(near[j].box,U,V)<far(near[m].box,U,V)?j:m,-1)}
   }else if(b<0)other=1+near.reduce((m,h,j)=>m<0||far(h.box,u,v)<far(near[m].box,u,v)?j:m,-1)
   if(b<0){b=stands(back((U-here.u)*here.perU,here.W),back((V-here.v)*here.perV,here.L),place,to);if(b<0)continue}
   if(other>31||b===to)continue
   float[0]=place;while(used.has(key(to,bits[0]))||used.has(key(b,bits[0])))bits[0]+=float[0]<0?-1:1;used.add(key(to,bits[0])).add(key(b,bits[0]))
   kept.push([((a&0x83000000)|to|other<<26)>>>0,b,w[i+2],float[0],places[i+4]])
  }
 }
 kept.sort((x,y)=>x[3]-y[3]||x[0]-y[0]||x[1]-y[1]);const list=new Uint32Array(words*kept.length),real=new Float32Array(list.buffer);kept.forEach(([a,b,left,x,since],j)=>{const i=words*j;list[i]=a;list[i+1]=b;list[i+2]=left;real[i+3]=x;real[i+4]=since;const at=floor(x/piece+1e-12)-from;own[2][P.tangled*size+at]++;if((a>>>24&3)===2)own[2][P.hooked*size+at]++})
 // ---- numbers of the whole loc
 const body=old.filter(p=>p.body),now=own[0],of=(p,i)=>p.own[0][i],most=(i,of_=old)=>of_.reduce((m,p)=>max(m,of(p,i)),0),sum=i=>body.reduce((m,p)=>m+of(p,i),0),main=body[0]??old[0],all=name=>{let x=0;for(let k=0;k<count;k++)x+=get(name,k);return x}
 const change={day,size,from,fallen,lost:all('lostHairs'),lostMm:all('gone'),cutMm:all('cutOff'),farthest:old.reduce((m,p)=>{for(let k=0;k<p.loc.holes;k++)if(p.to[k]>=0)m=max(m,p.hole('run',k));return m},begun.state.own[0][S.farthest]),since:day,skin:parents[0].loc.skin};for(const name in change)now[S[name]]=change[name]
 now[M.halves]=most(M.halves);for(const name of ['combed','wornOff','torn','tears','slid','broke'])now[M[name]]=split&&!body.length?0:sum(M[name]);for(const name of ofHands)now[M[name]]=of(main,M[name]);now[M.one]=old.length===1||same?turned(of(old[0],M.one),heirs[0]):0
 const beads=body.flatMap(p=>[...p.loc.beads]),brought={count:guests.who.length,who:Float64Array.from(guests.who),x:Float64Array.from(guests.x),y:Float64Array.from(guests.y),wide:Float32Array.from(guests.wide),thin:Float32Array.from(guests.thin),mm:Float64Array.from(guests.mm),from:Float64Array.from(guests.from)}
 return new Loc({...given,state:{room:size,goneRoom,own:[...own,list],clock,beads,guests:brought.count?brought:undefined,worked:old.filter(p=>p.body||split).flatMap(p=>p.loc.worked)}}).relay()
}
