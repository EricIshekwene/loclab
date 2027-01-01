// Positions are the unprojected, duplicated vertices of each root ribbon.
// The signed fourth flow component is its local half-width in millimetres.
import {hairId} from '../follicles.js'
const {min,max,floor}=Math
const clamp=x=>max(0,min(1,x))

// A segment represents the union of balls with linearly varying radii.
// Test |w+s*u+t*v|² − (r+s*dr+t*ds)² on the entire parameter square.
// A minimum of this quadratic occurs on an edge or at its stationary
// point. Handling edges also covers parallel and zero-length segments.
// The returned witness is a contact, not necessarily the deepest point.
export function witness(p,f,i,q,g,j){
 const x=p[i]-q[j],y=p[i+1]-q[j+1],z=p[i+2]-q[j+2]
 const u=p[i+6]-p[i],v=p[i+7]-p[i+1],w=p[i+8]-p[i+2]
 const a=q[j]-q[j+6],b=q[j+1]-q[j+7],c=q[j+2]-q[j+8]
 const m=(i/6)*8+3,n=(j/6)*8+3
 const r=Math.abs(f[m]),s=Math.abs(g[n]),dr=Math.abs(f[m+8])-r,ds=Math.abs(g[n+8])-s
 const reach=r+s+max(0,dr)+max(0,ds)
 if(min(x,x+u)+min(0,a)>reach||max(x,x+u)+max(0,a)<-reach||
    min(y,y+v)+min(0,b)>reach||max(y,y+v)+max(0,b)<-reach||
    min(z,z+w)+min(0,c)>reach||max(z,z+w)+max(0,c)<-reach)return null
 const A=u*u+v*v+w*w-dr*dr,B=u*a+v*b+w*c-dr*ds,C=a*a+b*b+c*c-ds*ds
 const D=x*u+y*v+z*w-(r+s)*dr,E=x*a+y*b+z*c-(r+s)*ds
 let low=Infinity,alpha,beta,sum
 function at(h,k){
   const R=r+s+h*dr+k*ds
   const score=(x+h*u+k*a)**2+(y+h*v+k*b)**2+(z+h*w+k*c)**2-R*R
   if(score<low){low=score;alpha=h;beta=k;sum=R}
 }
 for(const h of [0,1]){
   at(h,0);at(h,1)
   if(A>0)at(clamp(-(D+B*h)/A),h)
   if(C>0)at(h,clamp(-(E+B*h)/C))
 }
 const det=A*C-B*B
 if(det>0&&A>0){
   const h=(B*E-C*D)/det,k=(B*D-A*E)/det
   if(h>0&&h<1&&k>0&&k<1)at(h,k)
 }
 if(low>0)return null
 return {alpha,beta,overlapMm:sum-Math.sqrt(max(0,low+sum*sum))}
}

function bounds(geometry){
 const {hairs,N}=geometry.userData
 const p=geometry.attributes.position.array,f=geometry.attributes.flow.array
 const count=hairs*(N+1)
 if(!Number.isSafeInteger(N)||!Number.isSafeInteger(hairs)||N<1||hairs<1||
    p.length!==count*6||f.length!==count*8)throw Error('Incomplete root geometry.')
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 const empty=new Uint8Array(hairs)
 let cell=.5,live=hairs
 for(let h=0;h<count;h++){
   const r=Math.abs(f[h*8+3])
   if(!Number.isFinite(r))throw Error('Missing fibre width.')
   if(!r){
     // On the exact day of turnover a new follicle has no path yet.
     // Never insert N copies of the pore into the spatial index.
     if(h%(N+1))throw Error('Missing fibre width.')
     for(let i=h;i<=h+N;i++){
       if(f[i*8+3]!==0)throw Error('Missing fibre width.')
       for(let k=0;k<3;k++)if(!Number.isFinite(p[i*6+k])||p[i*6+k]!==p[h*6+k])
         throw Error('A nonempty fibre has no width.')
     }
     empty[h/(N+1)]=1;live--;h+=N
     continue
   }
   for(let k=0;k<3;k++){
     const j=h*6+k,x=p[j]
     if(!Number.isFinite(x))throw Error('Invalid root position.')
     lo[k]=min(lo[k],x-r);hi[k]=max(hi[k],x+r)
     if(h%(N+1))cell=max(cell,Math.abs(x-p[j-6])/3,r)
   }
 }
 return {p,f,lo,hi,hairs,N,count,cell,empty,live}
}

// The material tracker needs every witness before reduction to one
// candidate grip per pair. It can reject an empty replacement follicle.
export function scanContacts(pair,geometry,observe){
 const steps=scanning(pair,geometry,observe)
 let step
 do step=steps.next();while(!step.done)
 return step.value
}
// The same, a few hairs at a time. The result does not depend on when it goes on.
export function* scanning(pair,geometry,observe){
 if(!pair[0]?.id||!pair[1]?.id||pair[0].id===pair[1].id)throw Error('Choose two different sections.')
 const A=bounds(geometry[0]),B=bounds(geometry[1])
 const scan={owners:pair.map(t=>t.id),hairs:[A.live,B.live],emptyPores:[A.hairs-A.live,B.hairs-B.live],segments:[A.N*A.live,B.N*B.live],
   edgeContacts:0,pairs:[],status:'unresolved'}
 const cell=max(A.cell,B.cell)
 const lo=A.lo.map((x,k)=>max(x,B.lo[k])),hi=A.hi.map((x,k)=>min(x,B.hi[k]))
 if(lo.some((x,k)=>x>hi[k]))return scan
 const size=hi.map((x,k)=>1+floor((x-lo[k])/cell))
 if(!Number.isSafeInteger(size[0]*size[1]*size[2]))throw Error('Root positions out of range.')
 // Clip the spatial index to the common box. A linear taper has extreme
 // extents at its endpoints. Each edge is inserted into every bin it spans.
 function visit({p,f,N,empty},fn,from,to){
   for(let k=from;k<to;k++)if(!empty[k])for(let t=0;t<N;t++){
     const h=k*(N+1)+t,i=6*h
     const r=Math.abs(f[h*8+3]),s=Math.abs(f[h*8+11])
     const x=min(p[i]-r,p[i+6]-s),X=max(p[i]+r,p[i+6]+s)
     if(x>hi[0]||X<lo[0])continue
     const y=min(p[i+1]-r,p[i+7]-s),Y=max(p[i+1]+r,p[i+7]+s)
     if(y>hi[1]||Y<lo[1])continue
     const z=min(p[i+2]-r,p[i+8]-s),Z=max(p[i+2]+r,p[i+8]+s)
     if(z>hi[2]||Z<lo[2])continue
     const x0=max(0,floor((x-lo[0])/cell)),x1=min(size[0]-1,floor((X-lo[0])/cell))
     const y0=max(0,floor((y-lo[1])/cell)),y1=min(size[1]-1,floor((Y-lo[1])/cell))
     const z0=max(0,floor((z-lo[2])/cell)),z1=min(size[2]-1,floor((Z-lo[2])/cell))
     for(let u=z0;u<=z1;u++)for(let v=y0;v<=y1;v++)for(let w=x0;w<=x1;w++)
       fn((u*size[1]+v)*size[0]+w,h,k,t)
   }
 }
 const bins=new Map(),tested=new Uint32Array(B.count),hits=new Map()
 visit(B,(key,h)=>{
   let list=bins.get(key)
   if(!list)bins.set(key,list=[])
   list.push(h)
 },0,B.hairs)
 yield
 const meet=(key,h,serialA,edgeA)=>{
   const list=bins.get(key)
   if(!list)return
   for(const j of list){
     if(tested[j]===h+1)continue
     tested[j]=h+1
     const hit=witness(A.p,A.f,6*h,B.p,B.f,6*j)
     if(!hit)continue
     const serialB=floor(j/(B.N+1)),edgeB=j%(B.N+1)
     if(observe?.(serialA,serialB,edgeA,edgeB,hit)===false)continue
     scan.edgeContacts++
     const id=serialA*B.hairs+serialB,prior=hits.get(id)
     if(prior){
       prior.edgeContacts++
       if(hit.overlapMm<=prior.overlapMm)continue
     }
     hits.set(id,{a:hairId(pair[0],serialA),b:hairId(pair[1],serialB),
       serialA,serialB,edgeA,edgeB,...hit,edgeContacts:prior?.edgeContacts??1})
   }
 }
 for(let k=0;k<A.hairs;k+=16){visit(A,meet,k,min(A.hairs,k+16));yield}
 // Prefer shallow overlaps for the first experiment.
 scan.pairs=[...hits.values()].sort((a,b)=>a.overlapMm-b.overlapMm||a.serialA-b.serialA||a.serialB-b.serialB)
 return scan
}

export const keyOf=hit=>hit.a+'|'+hit.b

// The scan log compares the current pose with the previous scanned day.
// Material positions and same-day changes are recorded in material.js.
export function addScan(history,day,scan){
 if(history.length&&day<history.at(-1).day)history.length=0
 if(history.at(-1)?.day===day)history.pop()
 const prev=history.at(-1),old=new Map(prev?.pairs.map(p=>[p.id,p])||[])
 let repeated=0
 const pairs=scan.pairs.map(hit=>{
   const id=keyOf(hit),last=old.get(id)
   if(last)repeated++
   return {id,firstDay:last?.firstDay??day,successiveScans:(last?.successiveScans??0)+1}
 })
 const row={day,pairs,repeated,absent:(prev?.pairs.length??0)-repeated,edgeContacts:scan.edgeContacts,status:'unresolved'}
 history.push(row)
 return row
}
