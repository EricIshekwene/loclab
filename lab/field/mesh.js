// Head mesh from the same Mint asset, orientation and metric scaling as model.js.
// Query only where the dense radial crop runs out. A nearest-face tangent
// continues the support onto the temple, ear or forehead for short pulses.
import {Vector3,Triangle,Box3} from 'three'
import data from '../data.js'
let head=null
// The app keeps the head in a file of its own and hands it over here.
export function useHead(buffer){
 const [points,corners]=new Uint32Array(buffer,0,2)
 head={points:new Float32Array(buffer,8,3*points),faces:new Uint16Array(buffer,8+12*points,corners)}
}
export function skinQuery(width,depth){
 const bytes=i=>Uint8Array.from(atob(data.raw[i]),c=>c.charCodeAt(0)).buffer
 const {points,faces}=head??{points:new Float32Array(bytes(0)),faces:new Uint32Array(bytes(3))},triangles=[]
 const p=i=>new Vector3(points[i*3]*155*width,8+(-points[3*i+2]*155-8)*depth,points[i*3+1]*155)
 for(let i=0;i<faces.length;i+=3){
  const t=new Triangle(p(faces[i]),p(faces[i+1]),p(faces[i+2]))
  if(t.getArea()<1e-10)continue
  t.center=t.getMidpoint(new Vector3());triangles.push(t)
 }
 function tree(ts){
  const box=new Box3()
  for(const t of ts)box.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c)
  if(ts.length<=12)return {box,ts}
  const d=box.getSize(new Vector3()),k=d.x>=d.y&&d.x>=d.z?'x':d.y>=d.z?'y':'z'
  ts.sort((a,b)=>a.center[k]-b.center[k])
  const m=ts.length>>1
  return {box,l:tree(ts.slice(0,m)),r:tree(ts.slice(m))}
 }
 const root=tree(triangles),q=new Vector3(),tmp=new Vector3(),hit=new Vector3(),normal=new Vector3()
 let best,found
 function walk(node){
  if(node.ts){
   for(const tri of node.ts){
    tri.closestPointToPoint(q,tmp)
    const d=q.distanceToSquared(tmp)
    if(d<best){hit.copy(tmp);best=d;found=tri}
   }
   return
  }
  let a=node.l,b=node.r,u=a.box.clampPoint(q,tmp).distanceToSquared(q),v=b.box.clampPoint(q,tmp).distanceToSquared(q)
  if(v<u){const swap=a;a=b;b=swap;const f=u;u=v;v=f}
  if(u<=best)walk(a)
  if(v<=best)walk(b)
 }
 return (x,y,z,out,k)=>{
  q.set(x,y,z);best=Infinity;found=null;walk(root)
  if(!found)return false
  found.getNormal(normal)
  if(normal.x*hit.x+normal.y*(hit.y-8)+normal.z*(hit.z-53)<0)normal.negate()
  const direction=q.sub(hit),distance=Math.sqrt(best)
  const sign=direction.dot(normal)<0?-1:1
  if(distance>1e-6)normal.copy(direction).multiplyScalar(sign/distance)
  normal.toArray(out,k)
  out[k+3]=distance*sign
  return true
 }
}
