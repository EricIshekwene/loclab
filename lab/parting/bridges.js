// Material distance is measured along each rendered path from its own pore.
// Keep one arc table per hair in a scan. Only draw or solve requested paths.
import {production,hairId} from '../follicles.js'
import {keyOf} from './contacts.js'
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t)
const sub=(a,b)=>a.map((x,i)=>x-b[i])
export function site(points,edge,t){return mix(points[edge],points[edge+1],t)}
export function source({geometry,pair,s}){
 const memo=[new Map(),new Map()]
 return (k,serial,id)=>{
   const old=memo[k].get(serial)
   if(old){
     if(id&&id!==old.id)throw Error('A tracked hair changed identity.')
     return old
   }
   const g=geometry[k],{N,hairs,packed}=g.userData,name=hairId(pair[k],serial)
   if(!Number.isInteger(serial)||serial<0||serial>=hairs||id&&id!==name)throw Error('A tracked hair changed identity.')
   const stride=packed?3:6,width=packed?4:8,start=serial*(N+1)
   const p=g.attributes.position.array,f=g.attributes.flow.array,arc=new Float64Array(N+1)
   for(let i=1,j=(start+1)*stride;i<=N;i++,j+=stride)
     arc[i]=arc[i-1]+Math.hypot(p[j]-p[j-stride],p[j+1]-p[j+1-stride],p[j+2]-p[j+2-stride])
   function point(i){
     const j=(start+i)*stride
     return [p[j],p[j+1],p[j+2]]
   }
   const radius=i=>Math.abs(f[(start+i)*width+3])
   const {produced,generation=0,activeMm}=production(s,pair[k],serial)
   const empty=!arc[N]||generation>0&&activeMm===0
   // Float32 positions around the scalp can perturb a resampled tip
   // by a few micrometres per metre of contour. Keep sub-0.1 µm
   // overruns on the last vertex and report the clamp explicitly.
   const tipTolerance=p instanceof Float32Array?1e-4:1e-7
   const row={id:name,arc,produced,generation,empty,point,radius,tipTolerance,path:()=>Array.from({length:N+1},(_,i)=>point(i))}
   memo[k].set(serial,row)
   return row
 }
}
export function attach({arc,produced,generation,point,radius},edge,t){
 return {state:'located',arcMm:arc[edge]+(arc[edge+1]-arc[edge])*t,produced,generation,
   edge,fraction:t,at:mix(point(edge),point(edge+1),t),radiusMm:radius(edge)*(1-t)+radius(edge+1)*t}
}
export function seedGrips(state,scan){
 const read=source(state)
 return scan.pairs.map(p=>{
   const {a,b,serialA,serialB}=p
   const A=attach(read(0,serialA,a),p.edgeA,p.alpha),B=attach(read(1,serialB,b),p.edgeB,p.beta)
   return {id:keyOf(p),a,b,serialA,serialB,day:state.s.ageDays,A,B,delta:sub(B.at,A.at)}
 })
}
export function locate(line,start){
 const {arc,produced,generation,empty}=line
 // Same follicle ID, different strand. Never attach to its replacement.
 if(generation!==(start.generation??0))return {state:'shed',produced,generation,arcMm:null}
 const d=start.arcMm+(produced-start.produced)
 if(empty||d>arc.at(-1)+line.tipTolerance||d<0)return {state:'outside',produced,generation,arcMm:d}
 let lo=0,hi=arc.length-1
 while(hi-lo>1){
   const mid=(lo+hi)>>1
   if(arc[mid]<d)lo=mid
   else hi=mid
 }
 const span=arc[hi]-arc[lo]
 const t=span?Math.max(0,Math.min(1,(d-arc[lo])/span)):0
 const mark=attach(line,lo,t)
 if(d>arc.at(-1))mark.tipClampMm=d-arc.at(-1)
 mark.arcMm=d
 return mark
}
export function trackGrips(state,grips){
 const read=source(state),hairs=new Map(),links=[],departed=[],shed=[]
 for(const grip of grips){
   const {id,a,b,serialA,serialB,A,B,delta,day}=grip
   if(day>state.s.ageDays)throw Error('The bundle is from a later date.')
   const left=read(0,serialA,a),right=read(1,serialB,b)
   const u=locate(left,A),v=locate(right,B)
   if(u.state!=='located'||v.state!=='located'){
     if(u.state==='shed'||v.state==='shed')shed.push(id)
     departed.push(id)
     continue
   }
   for(const line of [left,right])if(!hairs.has(line.id))hairs.set(line.id,{id:line.id,points:line.path()})
   links.push({id,a,b,delta,edgeA:u.edge,alpha:u.fraction,edgeB:v.edge,beta:v.fraction})
 }
 return {links,hairs:[...hairs.values()],departed,shed}
}
export function component(links,start){
 const ids=new Set([start])
 let n
 do{
   n=ids.size
   for(const {a,b} of links)if(ids.has(a)||ids.has(b)){ids.add(a);ids.add(b)}
 }while(n!==ids.size)
 return ids
}
