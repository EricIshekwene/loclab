import * as T from 'three'
import {shaftVariation} from './shaft-variation.js'
const {sin,cos,PI,min,max,floor,round}=Math
// A family of packed outer hairs with individual winding, direction reversals
// and local gaps. Each curve retains its vertices when the camera moves.
export function winding(h,s,frames,row,phase,swirl,R){
 const n=frames.length-1, count=round(175+15*h.r),size=count*(n+1)
 const p=new Float32Array(size*3),colors=new Uint8Array(size*3),joint=new Float32Array(size*2)
 const flow=new Float32Array(size*4),indices=new (size>65535?Uint32Array:Uint16Array)(n*count*2)
 const variation=s.organicShaft===true?shaftVariation(h,s):null
 let k=0,j=0
 for(let l=0;l<count;l++){
  const group=floor(l/6),offset=l*2.399963+.1*R()
  const winding=(l%9===0?-1:1)*(.37+R()*.49+(s.stage===0?.2:0))
  const drift=2*PI*R(),start=R()*4,shade=1+R()**2*6,rad=.026+R()*.022
  const strand=variation?.(l,winding,offset)
  for(let f=0;f<=n;f++,k++){
   const {center,u,v,r,x:dist}=frames[f],x=frames[f].material??dist
   // Leave the pinned first sample unchanged, including the subpixel offset.
   const varied=strand&&dist>0
   const lay=s.arealRoots?(.61+.31*sin(group*2.11+phase))*(s.stage===0?1.32:1):1
   const a=varied?strand.angle(x):offset+winding*x*lay+(s.arealRoots?.57*sin(x*.133+phase+group*.63)+.14*cos(x*.42+drift):0)+.48*sin(drift+x*.22)+.145*sin(x*2.27+drift)
   const d=1+.017*sin(phase+x*1.4)+.039*sin(3*a+.14*x)+.033*cos(a*5-.23*x)+.022*sin(7*a+x*.7)+s.texture*(.044*cos(2*a-swirl(x))+.022*sin(6*a+1.2*x+drift))
   const radius=max(0,r*(d+.048+.024*sin(a*.5+group))+.062*sin(3.5*x+drift))
   const A=radius*cos(a),B=radius*sin(a)
   p[k*3]=center.x+A*u.x+B*v.x
   p[k*3+1]=center.y+A*u.y+B*v.y
   p[k*3+2]=center.z+A*u.z+B*v.z
   joint[2*k]=min(f/n*(h.line.length-1),h.line.length-1.0001);joint[2*k+1]=row
   const tint=(s.arealRoots?shade*1.28+.62:shade)*(varied?strand.tone(x):1+.23*cos(4*a-2*x)+.20*sin(x*1.82+drift))
   colors[k*3]=round(tint);colors[k*3+1]=round(tint*.86);colors[k*3+2]=round(tint*.78)
   flow[k*4+3]=rad*min(1,max(0,(dist-s.growth+min(s.growth*.55,max(3,h.r*1.6))-start)/3.6),r/.77)
   if(f>0){indices[j++]=k-1;indices[j++]=k}
  }
 }
 const geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.BufferAttribute(p,3))
 geom.setAttribute('color',new T.BufferAttribute(colors,3,true))
 geom.setAttribute('flow',new T.BufferAttribute(flow,4))
 geom.setAttribute('labIndex',new T.BufferAttribute(joint,2))
 geom.setIndex(new T.BufferAttribute(indices,1))
 geom.userData={wrap:true,count,n,segments:count*n}
 return geom
}
// Resolve the same centre paths to their physical widths when magnified.
export function ribbon(source){
 const {n,count}=source.userData,N=(n+1)*count,p=source.attributes.position.array
 const g=new T.BufferGeometry(),idx=new (N*2>65535?Uint32Array:Uint16Array)(6*n*count)
 const flow=new Float32Array(8*N)
 for(const k of ['position','color','labIndex']){
  const attr=source.attributes[k],a=attr.array,b=new a.constructor(a.length*2),n=attr.itemSize
  for(let i=0;i<a.length;i+=n)for(let j=0;j<n;j++)b[i*2+j]=b[i*2+n+j]=a[i+j]
  g.setAttribute(k,new T.BufferAttribute(b,n,attr.normalized))
 }
 for(let k=0,c=0;k<N;k++){
  let i=k%(n+1),m=3*(k-(i>0)),b=3*(k+Number(i<n))
  let dx=p[b]-p[m],dy=p[b+1]-p[m+1],dz=p[b+2]-p[m+2]
  const length=Math.sqrt(dx*dx+dy*dy+dz*dz)||1,rad=source.attributes.flow.itemSize===1?source.attributes.flow.array[k]:source.attributes.flow.array[4*k+3]
  for(let l=0;l<2;l++){
    const j=8*k+4*l
    flow[j]=dx/length;flow[j+1]=dy/length;flow[j+2]=dz/length;flow[j+3]=(l?rad:-rad)
  }
  if(i){
    idx[c++]=2*k-2;idx[c++]=2*k-1;idx[c++]=2*k
    idx[c++]=2*k;idx[c++]=2*k-1;idx[c++]=2*k+1
  }
 }
 g.setAttribute('flow',new T.BufferAttribute(flow,4))
 g.setIndex(new T.BufferAttribute(idx,1));g.userData={...source.userData,ribbon:true}
 return g
}
