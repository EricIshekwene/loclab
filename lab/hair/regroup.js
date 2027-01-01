// One loc made out of the hairs of others: what is left of a loc that was split, or the locs of a head with new parts.
//
// No hair is made or lost here. Every hair keeps its name, its life, its length, its places and what it has been through, and only
// belongs to another loc from now on. A hair that stands in the skin goes with its hole. A hair that came out lies in the body of its
// old loc: when that is split it goes with the side on which it lies, otherwise it goes where the body goes. What holds two hairs of
// the same new loc together goes on holding them. What holds hairs of two different ones is a tangle between two locs from now on,
// like any other that grew across a part (roots.js), until a hand opens it.
//
// The numbers of a piece of loc (order, packing, wear, what lies on the hair) are those of the loc that the hair comes from, and where
// hair of several locs lies together their mean, each with as much weight as it brings hair.
import {Loc,fields,piece} from './loc.js'
const {abs,floor,hypot,max,min}=Math

const index=list=>Object.freeze(Object.fromEntries(list.map((name,i)=>[name,i]))),S=index(fields.settings),H=index(fields.holes),P=index(fields.pieces),F=index(fields.fallen),{more:M,words,ends}=fields
/** What a hole and its hair bring along, apart from where the hole stands in its section. */
const ofHole=['run','area','first','born','stops','falls','next','speed','generation','out','full','bornAt','stopAt','gone','cutOff','cutAt','natural','breaks','moved']
/** Numbers of a piece that are mixed, and those that come from the loc that brings most of the hair there. */
const mixed=['order','packing','contour','added','steady','opens','ownCoil','hookSum','worn','wornIn','sound','soundIn','lint','frayed','later','laterWet','laterGain','rough','oil','gel','residue','curled','flat','gap','dark','mould'],taken=['style','turned','luck','hookMade','frays','tint']
/** What a piece without hair is like, see `go` in days.c. */
const empty=(name,packing,rest)=>({packing,contour:rest,ownCoil:rest,sound:1,soundIn:1,rough:1,curled:1,dark:1,luck:1})[name]??0

/** Middle and half size of a section on the plan, and millimetres of its plan for one radian. */
const scaleOf=(box,plot)=>({u:box[0],v:box[1],perU:plot.width/abs(box[2]),perV:plot.depth/box[3],W:plot.width/2,L:plot.depth/2})
const within=([p,q,r,s],u,v)=>abs(u-p)<=abs(r)/2+1e-9&&abs(v-q)<=s/2+1e-9,far=([p,q,r,s],u,v)=>hypot(max(0,abs(u-p)-abs(r)/2),max(0,abs(v-q)-s/2)),overlap=(a,b)=>min(a[0]+abs(a[2])/2,b[0]+abs(b[2])/2)-max(a[0]-abs(a[2])/2,b[0]-abs(b[2])/2)>1e-6&&min(a[1]+a[3]/2,b[1]+b[3]/2)-max(a[1]-a[3]/2,b[1]-b[3]/2)>1e-6
/** A point beyond the border, brought back as in a mirror, as in days.c. */
const back=(x,half)=>{for(let n=0;n<9&&abs(x)>half;n++)x=(x>half?2:-2)*half-x;return max(-half,min(half,x))}

/** The loc of a section on the day on which the head is parted anew.
 * @param {object} o
 * @param {object} o.given - everything that `new Loc` asks for about the new section: seed, id, values, count, who, run, plot, life, care and so on. Behind its own holes `who` may name others that stand elsewhere: hairs of theirs that came out lie in this loc
 * @param {number[]} o.box - middle and size of the new section [rad] @param {{id:string,box:number[]}[]} o.near - its neighbours, in the order of `given.plot.ids`
 * @param {{loc:Loc,box:number[],near:{id:string,box:number[]}[],body:boolean}[]} o.parents - locs of the old parting whose holes or whose body it gets; body = its body becomes this one's, or a part of it
 * @param {(h:number,parent:object)=>boolean} o.takes - does hair number h of that loc go to this one? @param {(u:number,v:number)=>boolean} [o.ours] - is this place part of the new section
 * @param {boolean} [o.split] - the new locs are parts of one body, which still hangs together
 * @returns {Loc} the new loc, on the day of the old ones. Its count of hairs that broke, tore or were combed out since day 0 is that of the body that it got
 */
export function regroup({given,box,near,parents,takes,split=false}){
 const day=parents[0].loc.day,{count,who,plot}=given,slot=new Map(Array.from(who,(w,k)=>[w,k])),begun=new Loc({...given,care:[]}),L=begun.laws,rest=begun.state.own[0][S.rest],here=scaleOf(box,plot)
 const old=parents.map(p=>{
  const {own,room,goneRoom,clock}=p.loc.state,l=p.loc,n=l.count,all=n+l.fallenCount,to=new Int32Array(all).fill(-1);return {...p,own,room,goneRoom,clock,n,all,to,from:own[0][S.from],size:l.size,plan:scaleOf(p.box,l.plot),holeOf:h=>h<n?h:own[3][F.k*goneRoom+h-n],hole:(name,k)=>own[1][H[name]*n+k],piece:(name,i)=>own[2][P[name]*room+i],gone:(name,q)=>own[3][F[name]*goneRoom+q]}
 })
 // ---- which hair gets which number: first the holes, then what came out
 let fallen=0;for(const p of old){for(let k=0;k<p.n;k++)if(takes(k,p)){const at=slot.get(p.loc.who[k]);if(at===undefined)throw new Error('A hair was given to a loc that does not know its hole.');p.to[k]=at}}
 for(const p of old)for(let h=p.n;h<p.all;h++)if(takes(h,p))p.to[h]=count+fallen++
 const from=min(...old.map(p=>p.from)),size=max(...old.map(p=>p.from+p.size))-from,goneRoom=max(64,fallen+1),own=[begun.state.own[0].slice(),new Float64Array(fields.holes.length*count),new Float64Array(fields.pieces.length*size),new Float64Array(fields.fallen.length*goneRoom),new Float64Array(ends*(count+goneRoom))],set=(name,k,x)=>{own[1][H[name]*count+k]=x},get=(name,k)=>own[1][H[name]*count+k]
 // ---- holes
 const lists=['generation','born','stops','ready','falls','next','speed'],clock={day,factor:new Float64Array(count).fill(1),time:new Float64Array(count).fill(1),touched:[],generation:new Int32Array(count).fill(-1)};for(const name of lists.slice(1))clock[name]=new Float64Array(count).fill(name==='next'?Infinity:-1)
 for(const [name,x] of [['cutAt',-1e18],['generation',-1],['born',-1],['stops',-1],['falls',-1],['next',Infinity],['out',1]])for(let k=0;k<count;k++)set(name,k,x)
 for(let k=0;k<count;k++){set('named',k,who[k]);set('run',k,begun.run[k]);set('runNext',k,begun.run[k]);set('area',k,begun.area[k]);set('across',k,plot.x[k]);set('along',k,plot.y[k]);set('stretchX',k,plot.stretch?.[0][k]??1);set('stretchY',k,plot.stretch?.[1][k]??1)}
 const seen=new Set();for(const p of old){for(let k=0;k<p.n;k++){const at=p.to[k];if(at<0)continue;for(const name of ofHole)set(name,at,p.hole(name,k));clock.factor[at]=p.clock.factor[k];clock.time[at]=p.clock.time[k];for(const name of lists)clock[name][at]=p.clock[name][k]}
  for(const [w,list] of p.clock.touched)if(slot.has(w)&&!seen.has(w)){seen.add(w);clock.touched.push([w,[...list]])}}
 // ---- hairs that came out. Those of a hole that stands elsewhere bring along what belongs to it.
 const put=(name,q,x)=>{own[3][F[name]*goneRoom+q]=x}
 for(const p of old)for(let h=p.n;h<p.all;h++){
  const at=p.to[h];if(at<0)continue;const q=at-count,k=p.holeOf(h),mine=slot.get(p.loc.who[k]);for(const name of fields.fallen)put(name,q,p.gone(name,h-p.n));put('k',q,mine)
  if(p.to[k]<0){for(const name of ['run','area','first'])set(name,mine,p.hole(name,k));set('runNext',mine,p.hole('run',k));clock.factor[mine]=p.clock.factor[k];clock.time[mine]=p.clock.time[k]}
 }
 // A hole whose hair has not come yet can change the way of its hairs at once; the others do it with their next hair.
 for(let k=0;k<count;k++)if(get('out',k)>0||get('generation',k)<0){const turn=get('run',k)-get('runNext',k);if(turn){for(let q=0;q<fallen;q++)if(own[3][F.k*goneRoom+q]===k)own[3][F.born*goneRoom+q]+=turn;set('run',k,get('runNext',k))}}
 for(const p of old)for(let h=0;h<p.all;h++){const at=p.to[h];if(at<0)continue;for(let e=0;e<ends;e++)own[4][e*(count+goneRoom)+at]=p.own[4][e*(p.n+p.goneRoom)+h]}
 // ---- pieces
 const lies=old.map(p=>{const sum=new Float64Array(size);for(let h=0;h<p.all;h++)if(p.to[h]>=0&&(h>=p.n||p.loc.lengthOf(h)>0)){const {tip,root}=p.loc.hairAt(h);for(let a=tip;a<root-1e-12;){const i=floor(a/piece+1e-12),b=min(root,(i+1)*piece);sum[i-from]+=b-a;a=b}}return sum})
 const names=near.map(h=>h.id),heirs=old.map(p=>p.near.map(o=>near.map((h,i)=>h.id===o.id||overlap(h.box,o.box)?i:-1).filter(i=>i>=0))),siblings=split?near.map((h,i)=>parents.some(p=>within(p.box,h.box[0],h.box[1]))?i:-1).filter(i=>i>=0):[]
 const turned=(bits,p)=>{let out=0;p.forEach((list,o)=>{if(bits>>>o&1)for(const i of list)out|=1<<i});return out>>>0},both=siblings.reduce((b,i)=>(b|1<<i)>>>0,0),write=(name,i,x)=>{own[2][P[name]*size+i]=x}
 for(let i=0;i<size;i++){
  let all=0,main=-1;old.forEach((p,j)=>{const w=lies[j][i];all+=w;if(w>0&&(main<0||w>lies[main][i]))main=j});const at=p=>i+from-p.from
  if(main<0){for(const name of fields.pieces)write(name,i,empty(name,L.packLoose,rest));continue}
  for(const name of mixed){let sum=0;if(old.length===1)sum=old[0].piece(name,at(old[0]));else{old.forEach((p,j)=>{if(lies[j][i]>0)sum+=lies[j][i]*p.piece(name,at(p))});sum/=all}write(name,i,sum)}
  const p=old[main];for(const name of taken)write(name,i,p.piece(name,at(p)));write('closed',i,turned(p.piece('closed',at(p)),heirs[main]));write('joins',i,(turned(p.piece('joins',at(p)),heirs[main])|both)>>>0)
  write('hung',i,old.reduce((sum,q)=>{const a=at(q);return sum+(q.body&&a>=0&&a<q.size?q.piece('hung',a):0)},0))
 }
 // ---- what holds them
 const mine=Array.from({length:count},()=>[]);for(const p of old)for(let h=0;h<p.all;h++){const to=p.to[h];if(to<0||h<p.n&&!(p.loc.lengthOf(h)>0))continue;const {tip,root}=p.loc.hairAt(h);mine[to<count?to:own[3][F.k*goneRoom+to-count]].push([tip,root,to])}
 const kept=[],float=new Float32Array(1),bits=new Uint32Array(float.buffer),used=new Set(),key=(h,x)=>h*4294967296+x
 /** The hair of this loc at the place x that stands nearest to a point of its plan. */
 const stands=(x,y,place,not)=>{let best=-1,least=Infinity;for(let k=0;k<count;k++){const d=(plot.x[k]-x)**2+(plot.y[k]-y)**2;if(d>=least)continue;for(const [tip,root,h] of mine[k])if(h!==not&&place>=tip&&place<root){best=h;least=d}}return best}
 for(const p of old){
  const w=p.own[5],places=new Float32Array(w.buffer,w.byteOffset,w.length),inside=(x,y)=>[p.plan.u+x/p.plan.perU,p.plan.v+y/p.plan.perV],across=Math.sign(p.box[2])||1
  for(let i=0;i<w.length;i+=words){
   const a=w[i],hair=a&0xffffff,to=p.to[hair];if(to<0)continue;const side=a>>>26&31,place=places[i+3],kb=p.holeOf(w[i+1]),[u,v]=inside(p.loc.across[kb],p.loc.along[kb]);let b=p.to[w[i+1]],other=0,U=u,V=v
   if(side){
    // The true partner stands on the other side of the border, where the mirror image of this hair of the own loc is.
    const [s]=p.loc.plot.sides[side-1];if(s<2)U=2*(p.plan.u+(s?1:-1)*p.plan.W/p.plan.perU)-u;else V=2*(p.plan.v+(s===3?1:-1)*p.plan.L/p.plan.perV)-v
    const list=heirs[old.indexOf(p)][side-1],pool=list.length?list:near.map((_,j)=>j);other=1+pool.reduce((m,j)=>m<0||far(near[j].box,U,V)<far(near[m].box,U,V)?j:m,-1)
   }else if(b<0)other=1+near.reduce((m,h,j)=>m<0||far(h.box,u,v)<far(near[m].box,u,v)?j:m,-1)
   if(!side&&b<0||side&&b<0){b=stands(back((U-here.u)*here.perU,here.W),back((V-here.v)*here.perV,here.L),place,to);if(b<0)continue}
   if(other>31||b===to)continue
   float[0]=place;while(used.has(key(to,bits[0]))||used.has(key(b,bits[0])))bits[0]+=float[0]<0?-1:1;used.add(key(to,bits[0])).add(key(b,bits[0]))
   kept.push([((a&0x83000000)|to|other<<26)>>>0,b,w[i+2],float[0],places[i+4]])
  }
 }
 kept.sort((x,y)=>x[3]-y[3]||x[0]-y[0]||x[1]-y[1]);const list=new Uint32Array(words*kept.length),real=new Float32Array(list.buffer);kept.forEach(([a,b,left,x,since],j)=>{const i=words*j;list[i]=a;list[i+1]=b;list[i+2]=left;real[i+3]=x;real[i+4]=since;const at=floor(x/piece+1e-12)-from;own[2][P.tangled*size+at]++;if((a>>>24&3)===2)own[2][P.hooked*size+at]++})
 // ---- numbers of the whole loc
 const body=old.filter(p=>p.body),now=own[0],of=(p,i)=>p.own[0][i],most=(i,of_=old)=>of_.reduce((m,p)=>max(m,of(p,i)),0),sum=i=>body.reduce((m,p)=>m+of(p,i),0),main=body[0]??old[0];let lost=0,lostMm=0,cutMm=0
 {const known=new Map();for(let q=0;q<fallen;q++)if(!(own[3][F.broken*goneRoom+q]>0)){const k=own[3][F.k*goneRoom+q];known.set(k,(known.get(k)??0)+1)}
  for(let k=0;k<count;k++){lostMm+=get('gone',k);cutMm+=get('cutOff',k);const g=get('generation',k),standing=g>=0&&!(get('out',k)>0);if(g>=0)lost+=g+1-(standing?1:0)-(known.get(k)??0)}}
 const change={day,size,from,fallen,lost,lostMm,cutMm,farthest:old.reduce((m,p)=>{for(let k=0;k<p.n;k++)if(p.to[k]>=0)m=max(m,p.hole('run',k));return m},begun.state.own[0][S.farthest]),since:day,skin:parents[0].loc.skin};for(const name in change)now[S[name]]=change[name]
 now[M.halves]=most(M.halves);for(const name of ['combed','wornOff','torn','tears','slid','broke'])now[M[name]]=split&&!body.length?0:sum(M[name]);for(const name of ['damp','dampSince','tension','tensionAt'])now[M[name]]=of(main,M[name]);now[M.one]=old.length===1?turned(of(main,M.one),heirs[0]):0
 const beads=body.flatMap(p=>[...p.loc.beads])
 return new Loc({...given,state:{room:size,goneRoom,own:[...own,list],clock,beads}}).relay()
}
