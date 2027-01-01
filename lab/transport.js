// Quasi-static continuation at the dates actually visited. All arclengths
// and offsets in mm. A new generation has no reference on the old chain.
import {production} from './follicles.js'
import {scanning,witness} from './parting/contacts.js'
import {deficit,pitchMm,curlWindow} from './tufts.js'
import {shell} from './head-data.js'
import {surfaceGuard} from './skin-correction.js'
import {excursion} from './regrowth.js'
import {Vector3} from 'three'

const {sqrt,min,max,abs,exp}=Math
const smooth=x=>(x=min(1,max(0,x)),x*x*(3-2*x))
const gap=(p,i,j)=>sqrt((p[i]-p[j])**2+(p[i+1]-p[j+1])**2+(p[i+2]-p[j+2])**2)
export function frame(h,s,g,widths=false){
 const {N,hairs,packed,lengths}=g.userData,step=packed?1:2
 const n=hairs*(N+1),p=g.attributes.position.array,f=g.attributes.flow.array
 const xyz=new Float32Array(n*3),radius=widths?new Float32Array(n):null
 const alive=new Float64Array(hairs),generation=new Uint32Array(hairs)
 const windows=h._mat?new Uint16Array(hairs):null
 for(let k=0;k<hairs;k++){
   const b=production(s,h,k)
   alive[k]=b.activeMm??b.produced
   generation[k]=b.generation||0
   if(windows&&(h._mat.held[k]||h._mat.manual[k]))
     windows[k]=min(N,curlWindow(N,pitchMm(h,s,k>>2),lengths[k]))
 }
 for(let i=0;i<n;i++){
   const j=step*i
   xyz[3*i]=p[3*j];xyz[3*i+1]=p[3*j+1];xyz[3*i+2]=p[3*j+2]
   if(widths)radius[i]=abs(f[4*j+3])
 }
 return {id:h.id,N,hairs,windows,patchBoxes:s.patch?h.patchBoxes:undefined,width:s.width,depth:s.depth,day:s.ageDays,xyz,radius,lengths:lengths.slice(),alive,generation}
}

function advection(old,row,stats){
 const {N,hairs,xyz:x,day}=row
 if(row.id!==old.id||old.hairs!==hairs||day<=old.day)throw Error('Incompatible growth frames')
 const m=old.N,p=old.xyz,arc=new Float64Array(m+1)
 const y=x.slice(),motion=new Float32Array(x.length),valid=new Uint8Array(x.length/3)
 // A dissipative prediction toward the previous material position. The
 // time constant and friction are synthetic sensitivity parameters.
 const memory=.48*exp(-(day-old.day)/9)
 for(let k=0;k<hairs;k++){
   if(row.generation[k]!==old.generation[k]){stats.renewed++;continue}
   const feed=row.alive[k]-old.alive[k]
   if(feed< -1e-7)throw Error('Active contour decreased within a generation')
   if(!old.lengths[k]){stats.previouslyEmpty++;continue}
   const a=k*(m+1)*3,b=k*(N+1)*3
   if(gapBetween(p,a,x,b)>.0001)throw Error('Cannot carry material to a different pore')
   stats.carried++
   for(let j=1;j<=m;j++)arc[j]=arc[j-1]+gap(p,a+j*3,a+j*3-3)
   let distance=0,l=1
   for(let i=1;i<=N;i++){
     const j=b+i*3
     distance+=gap(x,j,j-3)
     const prev=distance-feed
     if(prev<=0)continue
     while(l<m&&arc[l]<prev)l++
     const t=min(1,(prev-arc[l-1])/max(1e-10,arc[l]-arc[l-1]))
     const room=min(prev,row.lengths[k]-distance)
     // Dampen local solver jumps more strongly than ordinary motion.
     // Keep both endpoints, which can themselves move with the guide.
     const v=a+(l-1)*3,dist=sqrt((x[j]-p[v]-t*(p[v+3]-p[v]))**2+
       (x[j+1]-p[v+1]-t*(p[v+4]-p[v+1]))**2+(x[j+2]-p[v+2]-t*(p[v+5]-p[v+2]))**2)
     const allowance=.54*(day-old.day)+feed
     const w=(1-(1-memory)*min(1,allowance/max(1e-8,dist)))*smooth(room/2.5)
     valid[j/3]=1
     for(let d=0;d<3;d++){
       const q=a+(l-1)*3+d
       const dx=x[j+d]-(p[q]+t*(p[q+3]-p[q]))
       motion[j+d]=dx
       if(i!==N)y[j+d]=x[j+d]-w*dx
     }
   }
 }
 return {x:y,motion,valid,N,hairs,windows:row.windows,lengths:row.lengths,radius:row.radius}
}
const gapBetween=(p,i,q,j)=>Math.hypot(p[i]-q[j],p[i+1]-q[j+1],p[i+2]-q[j+2])
// The scale in [0,hi] at which a hair has its length, as `times` halvings of
// the range find it. The length is a convex function of the scale, so it passes
// the target once, and the halvings end in the cell of a fixed grid in which it
// does. Newton steps from the present shape lead there with far fewer sums. The
// last two sums, at both ends of the cell, are the comparisons that the
// halvings end with: the result is the same number, bit for bit. Where the
// length hardly depends on the scale, rounding could decide: halve there.
function scaleFor(arc,target,zero,hi,times){
 const cell=hi/2**times
 if(target-zero>1e-5*target){
   let lo=0,top=hi,q=1
   for(let i=0;i<9;i++){
     q-=(arc(q)-target)/arc.slope
     const m=min(top/cell-1,max(lo/cell,Math.floor(q/cell)))
     const x=m*cell===lo||arc(m*cell)<target,y=(m+1)*cell===top||arc((m+1)*cell)>=target
     if(x&&y)return (m+.5)*cell
     if(x)lo=(m+1)*cell;else top=m*cell
     q=min(top,max(lo,q))
     if(!Number.isFinite(q))break
   }
 }
 let lo=0,top=hi
 for(let i=0;i<times;i++){
   const q=(lo+top)*.5
   if(arc(q)<target)lo=q;else top=q
 }
 return (lo+top)*.5
}
// Restore the contour around the local curl axis on held material.
// Both this axis and the fallback chord preserve the pin and endpoint.
function localFit(x,start,N,w,length,base,deltas,edges){
 for(let i=0;i<=N;i++){
   const span=3*min(i,w,N-i)
   for(let d=0;d<3;d++){
     const j=3*i+d,k=start+j
     base[j]=(x[k-span]+x[k+span])*.5
     if(i){
       edges[j-3]=base[j]-base[j-3]
       deltas[j-3]=x[k]-x[k-3]-edges[j-3]
     }
   }
 }
 const n=3*N
 // The length at scale q, and how fast it grows there.
 function arc(q){
   let sum=0,slope=0
   for(let i=0;i<n;i+=3){
     const u=deltas[i],v=deltas[i+1],w=deltas[i+2]
     const a=edges[i]+q*u
     const b=edges[i+1]+q*v
     const c=edges[i+2]+q*w
     const l=sqrt(a*a+b*b+c*c)
     sum+=l
     if(l)slope+=(a*u+b*v+c*w)/l
   }
   arc.slope=slope
   return sum
 }
 const one=arc(1)
 if(abs(one-length)<2e-6)return true
 const zero=arc(0)
 if(zero>length)return false
 let hi=1,top=one
 while(hi<64&&top<length)top=arc(hi*=2)
 if(top<length)return false
 const q=scaleFor(arc,length,zero,hi,26)
 for(let i=3;i<n;i++)x[start+i]=base[i]+q*(x[start+i]-base[i])
 return true
}

function refit(row,dirty=null){
 const {x,N,hairs,lengths}=row
 const u=new Float64Array(3*N),centre=new Float64Array(3*(N+1)),edges=new Float64Array(3*N)
 for(let k=0;k<hairs;k++){
   if(!lengths[k]||dirty&&!dirty[k])continue
   const j=3*k*(N+1),z=j+3*N
   if(row.windows?.[k]&&localFit(x,j,N,row.windows[k],lengths[k],centre,u,edges))continue
   const a=(x[z]-x[j])/N,b=(x[z+1]-x[j+1])/N,c=(x[z+2]-x[j+2])/N
   for(let i=0;i<3*N;i+=3){
     u[i]=x[j+i+3]-x[j+i]-a;u[i+1]=x[j+i+4]-x[j+i+1]-b;u[i+2]=x[j+i+5]-x[j+i+2]-c
   }
   function arc(g){
     let l=0
     for(let i=0;i<3*N;i+=3)l+=sqrt((a+u[i]*g)**2+(b+u[i+1]*g)**2+(c+u[i+2]*g)**2)
     return l
   }
   if(abs(arc(1)-lengths[k])<2e-6)continue
   let lo=0,hi=1
   while(hi<64&&arc(hi)<lengths[k])hi*=2
   for(let i=0;i<24;i++){
     const g=(lo+hi)/2
     if(arc(g)<lengths[k])lo=g;else hi=g
   }
   const g=(lo+hi)/2
   for(let i=1;i<N;i++)for(let d=0;d<3;d++){
     const f=j+3*i+d,base=x[j+d]+(x[z+d]-x[j+d])*i/N
     x[f]=base+g*(x[f]-base)
   }
 }
}
function ribbon(row,pad=0){
 const {N,hairs,x,radius}=row
 const p=new Float32Array(x.length*2),f=new Float32Array(radius.length*8)
 for(let i=0;i<radius.length;i++){
   p[6*i]=x[3*i];p[6*i+1]=x[3*i+1];p[6*i+2]=x[3*i+2];f[8*i+3]=radius[i]?radius[i]+pad:0
 }
 return {userData:{N,hairs},attributes:{position:{array:p},flow:{array:f}}}
}
// Conservative neighbour list. Linear interpolation moves a point on
// a segment by at most the larger endpoint displacement. Inflate both
// radii for the broad scan and rebuild before either side exhausts its
// margin. Recompute each actual tapered witness at the uninflated size.
// A final independent, unpadded full scan checks the cached result.
// Two hairs that both kept still since the last visit touch as they did.
function neighbourList(pair,rows){
 const buffer=.055
 const [a,b]=rows,surfaces=rows.map(r=>ribbon(r))
 let anchors,candidates,hits
 return function*(visit){
   let refresh=!anchors
   for(const [k,r] of rows.entries()){
     const p=surfaces[k].attributes.position.array,x=r.x,n=3*(r.N+1)
     for(let h=0;h<r.hairs;h++)if(r.moved[h])for(let i=h*n;i<(h+1)*n;i+=3){
       p[2*i]=x[i];p[2*i+1]=x[i+1];p[2*i+2]=x[i+2]
       if(!refresh&&(x[i]-anchors[k][i])**2+(x[i+1]-anchors[k][i+1])**2+
           (x[i+2]-anchors[k][i+2])**2>buffer*buffer)refresh=true
     }
   }
   if(refresh){
     anchors=rows.map(r=>r.x.slice())
     candidates=[];hits=[]
     yield* scanning(pair,rows.map(r=>ribbon(r,buffer+.00001)),(ka,kb,ea,eb)=>{
       candidates.push(ka,kb,ea,eb)
       return false
     })
   }
   const [A,B]=surfaces.map(g=>g.attributes)
   for(let n=0;n<candidates.length;n+=4){
     const ka=candidates[n],kb=candidates[n+1],ea=candidates[n+2],eb=candidates[n+3]
     if(refresh||a.moved[ka]||b.moved[kb])
       hits[n/4]=witness(A.position.array,A.flow.array,6*(ka*(a.N+1)+ea),
         B.position.array,B.flow.array,6*(kb*(b.N+1)+eb))
     const hit=hits[n/4]
     if(hit)visit(ka,kb,ea,eb,hit)
   }
   for(const r of rows)r.moved.fill(0)
 }
}
// A local, radius-aware scalp constraint for the root portion. Refit
// the material budget after correcting inward motion. Retain and report
// residual intrusion at mobile samples instead of claiming clearance.
// A hair that was clear of the scalp stays so until it moves. A point needs a
// closer look only within a round cone around a piece of scalp on show, up to
// the highest place of that piece. `highest` bounds the bilinear grid of the
// head by its corners.
let guards=0
function pieces(boxes){
 const at=(u,v)=>[Math.sin(u),Math.sin(v)*Math.cos(u),Math.cos(v)*Math.cos(u)]
 // Half a step from every corner of the fine grid: four times that bounds it.
 if(!guards)for(let i=0;i<1072;i++)for(let j=0;j<1328;j++)
   guards=max(guards,4*surfaceGuard((i+.5)/400-1.34,(j+.5)/400-1.12))
 return boxes.map(([u,v,w,h])=>{
   const axis=at(u,v),U=abs(w)*.5+.01,V=abs(h)*.5+.01
   let least=1,highest=0
   for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
     const edge=at(u+i*U/4,v+j*V/4)
     least=min(least,axis[0]*edge[0]+axis[1]*edge[1]+axis[2]*edge[2])
   }
   const cell=(x,most)=>min(most,max(0,Math.floor(50*x)))
   for(let i=cell(u-U+1.34,134);i<=cell(u+U+1.34,133)+1;i++)
     for(let j=cell(v-V+1.12,166);j<=cell(v+V+1.12,165)+1;j++)highest=max(highest,shell[j*135+i])
   // A few degrees wider than its corners.
   const angle=Math.acos(max(-1,least))+.06
   return {axis,share:angle<1.5?Math.cos(angle)**2:0,highest:highest+guards+.01}
 })
}
const everywhere=[[0,.54,2.68,3.32]]
function over({axis,share,top},x,y,z,far){
 const along=x*axis[0]+y*axis[1]+z*axis[2]
 return far<=top&&(!share||along>0&&along*along>=share*far)
}
function scalp(row,s,correct){
 const {x,N,hairs,lengths,radius,clear}=row
 const p=new Vector3(),dirty=new Uint8Array(hairs),width=s.width,depth=s.depth
 if(!row.near){
   const widest=radius.reduce((a,b)=>max(a,b))
   row.near=pieces(s.patchBoxes?.length?s.patchBoxes:everywhere)
   for(const piece of row.near)piece.top=(piece.highest+widest)**2
   row.top=max(...row.near.map(piece=>piece.top))
 }
 const {near,top}=row
 let residual=0
 for(let k=0;k<hairs;k++)if(lengths[k]&&!clear[k]){
   clear[k]=1
   for(let i=1;i<N;i++){
     const j=k*(N+1)+i
     const X=x[3*j]/width,Y=(x[3*j+1]-8)/depth,Z=x[3*j+2]-53,far=X*X+Y*Y+Z*Z
     if(far>top||!near.some(a=>over(a,X,Y,Z,far)))continue
     p.fromArray(x,3*j)
     const d=deficit(p,s)+radius[j]*smooth(i*lengths[k]/(N*.32))*smooth((N-i)*lengths[k]/(N*.32))
     if(!(d>0))continue
     clear[k]=0
     residual=max(d,residual)
     if(correct){
       dirty[k]=1
       p.y-=8;p.z-=53
       p.normalize().multiplyScalar((d+.003)*max(1,s.width,s.depth))
       x[j*3]+=p.x;x[j*3+1]+=p.y;x[j*3+2]+=p.z
     }
   }
 }
 if(correct){
   for(let k=0;k<hairs;k++)if(dirty[k])row.moved[k]=1
   refit(row,dirty)
 }
 return residual
}
// Linear shape functions distribute the contact impulse. Smooth it along
// the fibre to avoid a one-edge kink. Endpoints have zero mobility.
function push(row,k,e,t,delta,scale){
 const {x,N,weight,correction,dirty}=row
 for(let i=max(1,e-1);i<=min(N-1,e+2);i++){
   const j=k*(N+1)+i,w=max(0,1-abs(i-e-t)/2)
   dirty[k]=1;weight[j]+=w
   for(let d=0;d<3;d++)correction[3*j+d]+=delta[d]*w*scale
 }
}
function at(p,j,t,k){return p[j*3+k]*(1-t)+p[(j+1)*3+k]*t}
// The hairs of two locs from one date to the next. It stops after every small
// part and goes on later. The result does not depend on that. After every pass
// it tells how deep hairs still lie in each other.
export function* meeting(before,after){
 const stats={from:before[0].day,day:after[0].day,owners:after.map(r=>r.id),carried:0,renewed:0,previouslyEmpty:0,
   sweeps:0,frictionSteps:0,tangentialCorrectionMm:0,status:'unresolved'}
 const rows=[]
 for(const [i,row] of after.entries()){rows.push(advection(before[i],row,stats));yield}
 for(const [i,r] of rows.entries()){
   r.moved=new Uint8Array(r.hairs).fill(1);r.clear=new Uint8Array(r.hairs)
   refit(r)
   yield
   scalp(r,after[i],true)
   yield
 }
 const adaptive=rows.some(r=>r.windows),limit=adaptive?256:2
 const [a,b]=rows
 const scan=adaptive?neighbourList(after,rows):fn=>scanning(after,rows.map(r=>ribbon(r)),fn)
 let stalls=0
 const delta=[0,0,0]
 stats.residuals=[]
 for(const r of rows){
   r.weight=new Float32Array(r.x.length/3);r.correction=new Float32Array(r.x.length);r.dirty=new Uint8Array(r.hairs)
 }
 for(let pass=0;pass<=limit;pass++){
   for(const r of rows){
     r.weight.fill(0);r.correction.fill(0);r.dirty.fill(0)
   }
   const pairs=new Set()
   let edges=0,peakMm=0,sumSquaredMm2=0,friction=0,sliding=0
   yield* scan((ka,kb,ea,eb,{alpha:t,beta:u,overlapMm:depth})=>{
     pairs.add(ka*b.hairs+kb);edges++
     peakMm=max(peakMm,depth);sumSquaredMm2+=max(0,depth)**2
     if(pass===limit||depth<=0)return
     const i=ka*(a.N+1)+ea,j=kb*(b.N+1)+eb
     let nx=at(a.x,i,t,0)-at(b.x,j,u,0),ny=at(a.x,i,t,1)-at(b.x,j,u,1),nz=at(a.x,i,t,2)-at(b.x,j,u,2)
     const len=Math.hypot(nx,ny,nz)
     if(len<1e-10)return
     nx/=len;ny/=len;nz/=len
     delta[0]=nx*depth;delta[1]=ny*depth;delta[2]=nz*depth
     if(a.valid[i]&&a.valid[i+1]&&b.valid[j]&&b.valid[j+1]){
       const mx=at(a.motion,i,t,0)-at(b.motion,j,u,0),my=at(a.motion,i,t,1)-at(b.motion,j,u,1),mz=at(a.motion,i,t,2)-at(b.motion,j,u,2)
       const normal=0+nx*mx+ny*my+nz*mz
       const sx=mx-normal*nx,sy=my-normal*ny,sz=mz-normal*nz
       const dist=Math.hypot(sx,sy,sz)
       if(dist>1e-8){
         const limit=min(dist,.28*depth)
         delta[0]-=limit*sx/dist;delta[1]-=limit*sy/dist;delta[2]-=limit*sz/dist
         friction++;sliding+=limit
       }
     }
     push(a,ka,ea,t,delta,.46);push(b,kb,eb,u,delta,-.46)
   })
   const result={pairs:pairs.size,edges,peakMm,sumSquaredMm2}
   const previous=stats.remaining
   if(!pass)stats.before=result
   stats.remaining=result
   stats.residuals.push(result)
   stalls=previous&&sumSquaredMm2>=previous.sumSquaredMm2*.995?stalls+1:0
   if(!edges)stats.stop='no contacts'
   else if(adaptive&&peakMm<=.0001)stats.stop='tolerance'
   else if(adaptive&&stalls>=2)stats.stop='plateau'
   else if(pass===limit)stats.stop='iteration limit'
   if(stats.stop)break
   stats.frictionSteps+=friction;stats.tangentialCorrectionMm+=sliding
   for(const r of rows){
     const n=3*(r.N+1)
     // The first time every hair is written, which also turns -0 into 0.
     for(let k=0;k<r.hairs;k++)if(r.dirty[k]||!stats.sweeps){
       for(let i=k*n;i<(k+1)*n;i++)r.x[i]+=r.correction[i]/max(1,r.weight[Math.floor(i/3)])
       if(r.dirty[k]){r.moved[k]=1;r.clear[k]=0}
     }
     refit(r,r.dirty)
   }
   rows.forEach((r,i)=>scalp(r,after[i],true))
   stats.sweeps++
   yield result
 }
 if(adaptive){
   const audit=yield* scanning(after,rows.map(r=>ribbon(r)))
   const r=stats.remaining
   if(audit.edgeContacts!==r.edges||audit.pairs.length!==r.pairs||
       abs((audit.pairs.at(-1)?.overlapMm||0)-r.peakMm)>1e-7)
     throw Error('Contact list disagrees with the independent scan.')
 }
 stats.sampleScalpResidualMm=max(...rows.map((r,i)=>scalp(r,after[i],false)))
 return {stats,positions:rows.map(r=>r.x)}
}
export function advance(before,after){
 const steps=meeting(before,after)
 let step
 do step=steps.next();while(!step.done)
 return step.value
}

export function encode(x){
 const bytes=new Uint8Array(x.buffer,x.byteOffset,x.byteLength)
 if(bytes.toBase64)return bytes.toBase64()
 let out=''
 for(let j=0;j<bytes.length;j+=24576)out+=btoa(String.fromCharCode(...bytes.subarray(j,j+24576)))
 return out
}
export function decode(value,n){
 if(typeof value!=='string'||value.length!==n*16)throw Error('Incorrect stored path size')
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(value):Uint8Array.from(atob(value),c=>c.charCodeAt(0))
 if(bytes.length!==12*n)throw Error('Truncated growth frame')
 return new Float32Array(bytes.buffer)
}
export function install(g,h,s,x){
 const {N,hairs,packed,lengths}=g.userData
 if(x.length!==3*hairs*(N+1))throw Error('Unexpected growth resolution')
 const {position,flow}=g.attributes,p=position.array,f=flow.array,step=packed?1:2
 let mismatch=0
 const excursions=[],line=Array.from({length:N+1},()=>new Vector3())
 for(let k=0;k<hairs;k++){
   const first=k*(N+1)
   let arc=0
   for(let i=0;i<=N;i++){
     const v=(first+i)*3
     if(i)arc+=gap(x,v,v-3)
     if((i===0||i===N)&&gapBetween(x,v,p,v*step)>1e-4)throw Error('Growth anchor mismatch')
     line[i].fromArray(x,v)
   }
   if(!Number.isFinite(arc)||abs(arc-lengths[k])>.002)throw Error('Growth contour mismatch')
   mismatch=max(mismatch,abs(arc-lengths[k]))
   const exit=excursion(line,h,s)
   if(exit)excursions.push({serial:k,...exit})
 }
 for(let j=0;j<x.length/3;j++){
   const i=j%(N+1),a=(j-(i>0))*3,b=(j+(i<N))*3,n=gap(x,a,b)||1
   for(let l=j*step;l<(j+1)*step;l++)for(let d=0;d<3;d++){
     p[l*3+d]=x[3*j+d];f[l*4+d]=(x[b+d]-x[a+d])/n
   }
 }
 position.needsUpdate=flow.needsUpdate=true
 Object.assign(g.userData,{excursions,maxMismatch:mismatch})
 return mismatch
}
