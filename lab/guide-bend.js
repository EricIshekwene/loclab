// Bounded correction of extreme turns in a static pre-pose. Angles are
// numerical quality criteria at this guide spacing, not hair measurements.
// Keep the pin, first segment, material coordinates and radii unchanged.
import {clearance} from './clearance.js'
const sub=(a,b)=>a.map((x,i)=>x-b[i])
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const norm=a=>Math.sqrt(dot(a,a))
const unit=a=>{const d=norm(a);return a.map(x=>x/d)}
const limit=75*Math.PI/180,target=46*Math.PI/180
function turn(p,i){
 const a=sub(p[i],p[i-1]),b=sub(p[i+1],p[i])
 return Math.acos(Math.min(1,Math.max(-1,dot(a,b)/(norm(a)*norm(b)))))
}
// Rotate the two adjacent edges in their shared plane. Any remaining
// distal chain is translated rigidly, so lengths stay exact at the free end.
function proposal(p,j,theta,amount,inShare){
 const u=unit(sub(p[j],p[j-1])),v=unit(sub(p[j+1],p[j]))
 const perp=unit(v.map((x,k)=>x-u[k]*dot(u,v)))
 const at=(r,l,a)=>r.map((x,k)=>x+l*(Math.cos(a)*u[k]+Math.sin(a)*perp[k]))
 const q=p.slice()
 if(inShare)q[j]=at(p[j-1],norm(sub(p[j],p[j-1])),amount*inShare)
 q[j+1]=at(q[j],norm(sub(p[j+1],p[j])),theta-amount*(1-inShare))
 const shift=sub(q[j+1],p[j+1])
 for(let i=j+2;i<p.length;i++)q[i]=p[i].map((x,k)=>x+shift[k])
 return q
}
export function relaxExtremes(inv,E,s){
 if(!s.arealRoots)return inv
 const candidates=[]
 for(const h of inv){
  const p=h.line
  for(let i=1;i<p.length-1;i++){
   const theta=turn(p,i)
   if(theta>limit)candidates.push({h,i,theta})
  }
 }
 if(!candidates.length)return inv
 candidates.sort((a,b)=>b.theta-a.theta)
 // Reject any change to an already interpenetrating inventory. A global
 // worst-pair statistic alone cannot prove a new collision was not introduced.
 const initial=clearance(inv)
 if(initial.overlap>0)return inv
 const gap=Math.min(.15,initial.gap??2)
 let attempts=0
 for(const {h,i} of candidates){
  const p=h.line,theta=turn(p,i)
  if(!(theta>limit)||theta>Math.PI-1e-7)continue
  const maxShift=1.2*h.L/(p.length-1)
  const skin=E.metrics([h]).maxSkinIntrusion
  const threshold=Math.max(0,skin)+1e-9
  search:for(const fraction of [1,.65,.35,.16]){
   for(const a of i===1?[0]:[.5,0,1]){
    if(++attempts>96)return inv
    const q=proposal(p,i,theta,(theta-target)*fraction,a)
    if(norm(sub(q[i],p[i]))>maxShift||norm(sub(q[i+1],p[i+1]))>maxShift)continue
    // Do not move the fold to a neighbour or increase local turning energy.
    let energy=0
    for(let j=Math.max(1,i-1);j<=Math.min(p.length-2,i+1);j++){
     const before=turn(p,j),after=turn(q,j)
     if(!(after<=Math.max(limit,before)+1e-9)){energy=Infinity;break}
     energy+=after*after-before*before
    }
    if(!(energy<0))continue
    h.line=q
    if(E.metrics([h]).maxSkinIntrusion<=threshold&&(clearance(inv).gap??2)>=gap-1e-10)break search
    h.line=p
   }
  }
 }
 return inv
}
