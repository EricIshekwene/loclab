import * as T from 'three'
import {production,hairId,footprint} from './follicles.js'
import {rootedFibres} from './groom.js'
import {makeFilament,filamentFlexure,validateFilament,resetFilament} from './filament.js'
import {on as grown} from './hair/grown.js'
import {rootHairs} from './hair/root-hairs.js'
const v=p=>new T.Vector3(...p)
export function sample(h,k,g){
 const {N,hairs,diameters,follicles,packed}=g.userData,stride=packed?3:6
 if(!Number.isInteger(k)||k<0||k>=hairs)throw Error('Unknown follicle')
 const p=g.attributes.position.array
 return {points:Array.from({length:N+1},(_,i)=>{
   const j=(k*(N+1)+i)*stride
   return [p[j],p[j+1],p[j+2]]
 }),normal:[...follicles.subarray(3*k,3*k+3)],diameterMm:diameters[k]}
}
export function geometryFor(h,s,patch){
 if(grown(s))return rootHairs(h,s,{fixed:true})
 const curve=new T.CatmullRomCurve3(h.line.map(v))
 return rootedFibres(h,{...s,...h.traits,row:0,patch},curve)
}
export function free(h,k,g,s,head,material='illustrative',patch=s.patch){
 const {points,normal,diameterMm}=sample(h,k,g)
 const {paused,rate,generation}=production(s,h,k)
 const state=makeFilament(points,normal,0,filamentFlexure[material],diameterMm)
 resetFilament(state,head)
 return {id:hairId(h,k),owner:h.id,serial:k,diameterMm,paused,rate,...(s.cycling||grown(s)?{generation}:{}),material,state,patch}
}
export const materialLength=r=>r.state.lengths.reduce((a,b)=>a+b,0)
export function gripAt(r,percent){
 let length=0,goal=materialLength(r)*percent*.01,best=Infinity,index=1
 r.state.lengths.forEach((l,i)=>{
  length+=l
  if(Math.abs(length-goal)<best){best=Math.abs(length-goal);index=i+1}
 })
 return index
}
export function checkRecords(list,inv,s,check){
 check(Array.isArray(list)&&list.length<=32)
 const seen=new Set(),cache=new Map()
 for(const r of list){
   const h=inv.find(h=>h.id===r.owner)
   check(h&&Number.isInteger(r.serial)&&r.serial>=0&&r.serial<footprint(h,s).hairs)
   check(r.id===hairId(h,r.serial)&&!seen.has(r.id)&&typeof r.patch==='boolean')
   seen.add(r.id)
   check(Object.hasOwn(filamentFlexure,r.material)&&r.state.effectiveFlexure===filamentFlexure[r.material]&&validateFilament(r.state))
   // A previously released free hair can have the old full-head topology.
   // Reconstruct its original budget for validation only. Every new hair
   // gets the canonical samples regardless of whether it is on a crop.
   const legacyHeadRecord=!r.patch&&r.state.line.length===Math.ceil(39*Math.max(1,h.traits.growth/17))+1
   const key=h.id+'/'+r.patch+'/'+legacyHeadRecord
   if(!cache.has(key))cache.set(key,geometryFor({...h,_mat:h._mat,_start:h._start,line:h.rest},{...s,legacyHeadRecord},r.patch))
   const g=cache.get(key),a=sample(h,r.serial,g),p=production(s,h,r.serial)
   check(a.diameterMm===r.diameterMm&&r.diameterMm===r.state.diameterMm&&r.state.looseMm===0)
   // A hair that snapped or was cut is the first part of the one that grew there.
   const cut=r.cutMm!=null
   if(cut)check(Number.isFinite(r.cutMm)&&r.cutMm>0&&Math.abs(materialLength(r)-r.cutMm)<1e-6)
   if(r.shift!=null)check(Array.isArray(r.shift)&&r.shift.length===3&&r.shift.every(x=>Number.isFinite(x)&&Math.abs(x)<60))
   check((r.generation??0)===(p.generation??0)&&r.rate===p.rate&&r.paused===p.paused&&(cut?r.state.line.length<=a.points.length:r.state.line.length===a.points.length))
   check(v(a.normal).normalize().distanceTo(v(r.state.normal))<1e-6&&v(a.points[0]).distanceTo(v(r.state.line[0]))<1e-6)
   // A live pose changes the shape at release, not the material budget.
   if(s.arealRoots)
     check(cut?materialLength(r)<g.userData.lengths[r.serial]+.01:Math.abs(materialLength(r)-g.userData.lengths[r.serial])<.01)
 }
 for(const g of cache.values())g.dispose()
}
// The complete generated path can return across the seam after its
// first excursion. Cache by geometry and peer, never by hair ID alone.
const traces=new WeakMap()
function intoNeighbor(g,other,s){
 const cached=traces.get(g)
 if(cached?.peer===other.id&&cached.attr===g.attributes.position&&cached.version===g.attributes.position.version)return cached.events
 const events=[],{N,hairs}=g.userData,p=g.attributes.position.array,stride=g.userData.packed?3:6
 const [u,v,w,d]=other.box
 for(let serial=0;serial<hairs;serial++){
  let mm=0
  for(let i=1;i<=N;i++){
   const j=(serial*(N+1)+i)*stride
   const x=p[j]/s.width,y=(p[j+1]-8)/s.depth,z=p[j+2]-53
   mm+=Math.hypot(p[j]-p[j-stride],p[j+1]-p[j+1-stride],p[j+2]-p[j+2-stride])
   const a=Math.atan2(x,Math.sqrt(y*y+z*z)),b=Math.atan2(y,z)
   if(Math.abs(a-u)<Math.abs(w)*.5&&Math.abs(b-v)<d*.5){
    events.push({serial,u:a,v:b,mm,firstSample:i});break
   }
  }
 }
 traces.set(g,{peer:other.id,events,attr:g.attributes.position,version:g.attributes.position.version})
 return events
}
export function trace(h,g,other,records,settings){
 if(!g)return []
 const [a,b,c,d]=other.box
 const list=settings?.coherentRoots?intoNeighbor(g,other,settings):
  g.userData.excursions.filter(e=>Math.abs(e.u-a)<=Math.abs(c)*.5&&Math.abs(e.v-b)<=d*.5)
 return list
 .map(e=>({...e,id:hairId(h,e.serial),owner:h.id,toward:other.id,status:'unresolved',
   released:records.some(r=>r.owner===h.id&&r.serial===e.serial)}))
}
export function closestHair(g,ray,tolerance,unused){
 const {N,hairs,packed}=g.userData,p=g.attributes.position.array,stride=packed?3:6
 let best=Infinity,serial=-1,A=new T.Vector3(),B=new T.Vector3(),x=new T.Vector3(),y=new T.Vector3()
 for(let k=0;k<hairs;k++){
   if(unused.has(k))continue
   let j=k*(N+1)*stride
   A.fromArray(p,j)
   for(let i=1;i<=N;i++){
     B.fromArray(p,j+=stride)
     const d=ray.distanceSqToSegment(A,B,x,y)
     if(d<=tolerance*tolerance){
       const value=16*Math.sqrt(d)+x.distanceTo(ray.origin)
       if(value<best){best=value;serial=k}
     }
     A.copy(B)
   }
 }
 return serial
}
export function individualScene(content){
 const group=new T.Group()
 content.add(group)
 const material=(color,overlay=false)=>new T.MeshBasicMaterial({color,depthTest:!overlay,transparent:overlay,depthWrite:!overlay})
 const pin=new T.Mesh(new T.SphereGeometry(1,22,14),material(0xffffff,true))
 const grip=new T.Mesh(pin.geometry,material(0xffac22,true))
 pin.renderOrder=grip.renderOrder=31;group.add(grip,pin)
 const hair=material(0x231d19),highlight=material(0x04e4c0,true),lines=new Map()
 return (list,selected,percent,scale)=>{
   pin.visible=grip.visible=false
   for(const [id,line] of lines)if(!list.some(r=>r.id===id)){line.geometry.dispose();group.remove(line);lines.delete(id)}
   for(const r of list){
     const on=r.id===selected,points=r.state.line.map(v),radius=on?Math.max(r.diameterMm/2,scale*1.4):r.diameterMm/2
     // Show the actual discrete centreline. No Catmull-Rom overshoot at contacts.
     const n=points.length,segments=8
     let line=lines.get(r.id)
     if(!line){
       line=new T.Mesh(new T.BufferGeometry(),hair);line.frustumCulled=false
       group.add(line);lines.set(r.id,line)
     }
     let attr=line.geometry.attributes.position
     if(attr?.count!==n*segments){
       line.geometry.dispose();line.geometry=new T.BufferGeometry()
       attr=new T.BufferAttribute(new Float32Array(3*n*segments),3)
       line.geometry.setAttribute('position',attr)
       const idx=[]
       for(let i=1;i<n;i++)for(let j=0;j<segments;j++){
         let a=(i-1)*segments+j,b=(i-1)*segments+(j+1)%segments
         idx.push(a,b,a+segments,a+segments,b,b+segments)
       }
       line.geometry.setIndex(idx)
     }
     const norm=new T.Vector3(1,0,0),bin=new T.Vector3(),t=new T.Vector3(),q=new T.Vector3()
     for(let i=0;i<n;i++){
       t.subVectors(points[Math.min(n-1,i+1)],points[Math.max(0,i-1)]).normalize()
       norm.addScaledVector(t,-t.dot(norm))
       if(norm.lengthSq()<1e-9)norm.crossVectors(t,Math.abs(t.y)>.9?new T.Vector3(0,0,1):new T.Vector3(0,1,0))
       norm.normalize();bin.crossVectors(t,norm)
       for(let j=0;j<segments;j++){
         const angle=2*Math.PI*j/segments
         q.copy(points[i]).addScaledVector(norm,radius*Math.cos(angle)).addScaledVector(bin,radius*Math.sin(angle))
         attr.setXYZ(i*segments+j,q.x,q.y,q.z)
       }
     }
     attr.needsUpdate=true;line.material=on?highlight:hair;line.renderOrder=on?29:0
     if(on){
       pin.visible=grip.visible=true
       pin.position.copy(points[0]);grip.position.copy(points[gripAt(r,percent)])
       pin.scale.setScalar(scale*4);grip.scale.setScalar(scale*5.4)
     }
   }
 }
}
