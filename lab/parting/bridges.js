// A user-imposed stress test. Contacts are candidates, never proof of
// adhesion. Store arc position along the material, measured from its pore.
// Newly produced fibre enters at the pore, not uniformly along the curl.
import {production,hairId} from '../follicles.js'
import {keyOf} from './contacts.js'
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t)
const sub=(a,b)=>a.map((x,i)=>x-b[i])
export function site(points,edge,t){return mix(points[edge],points[edge+1],t)}
function source({geometry,pair,s}){
 const memo=new Map()
 return (id,k,serial)=>{
   const old=memo.get(id)
   if(old)return old
   const g=geometry[k],{N,hairs}=g.userData
   if(!Number.isInteger(serial)||serial<0||serial>=hairs||id!==hairId(pair[k],serial))throw Error('A tracked hair changed identity.')
   const stride=g.userData.packed?3:6,p=g.attributes.position.array,points=[],arc=[0]
   for(let i=0,j=serial*(N+1)*stride;i<=N;i++,j+=stride){
     const q=[p[j],p[j+1],p[j+2]]
     if(i)arc.push(arc[i-1]+Math.hypot(...sub(q,points[i-1])))
     points.push(q)
   }
   const row={id,points,arc,produced:production(s,pair[k],serial).produced}
   memo.set(id,row)
   return row
 }
}
function attach(line,edge,t){
 const {points,arc,produced}=line
 return {arcMm:arc[edge]+(arc[edge+1]-arc[edge])*t,produced,at:site(points,edge,t)}
}
export function seedGrips(state,scan){
 const read=source(state)
 return scan.pairs.map(p=>{
   const {a,b,serialA,serialB}=p
   const A=attach(read(a,0,serialA),p.edgeA,p.alpha),B=attach(read(b,1,serialB),p.edgeB,p.beta)
   return {id:keyOf(p),a,b,serialA,serialB,day:state.s.ageDays,A,B,delta:sub(B.at,A.at)}
 })
}
function locate({arc,produced},start){
 const d=start.arcMm+(produced-start.produced)
 if(d>arc.at(-1)+1e-7||d<0)return null
 let i=0
 while(i<arc.length-2&&arc[i+1]<d)i++
 const span=arc[i+1]-arc[i]
 if(!(span>0))throw Error('Degenerate edge in the bundle. Select a different case.')
 return [i,Math.max(0,Math.min(1,(d-arc[i])/span))]
}
export function trackGrips(state,grips){
 const read=source(state),hairs=new Map(),links=[],departed=[]
 for(const grip of grips){
   const {id,a,b,serialA,serialB,A,B,delta,day}=grip
   if(day>state.s.ageDays)throw Error('The bundle is from a later date.')
   const left=read(a,0,serialA),right=read(b,1,serialB)
   const u=locate(left,A),v=locate(right,B)
   if(!u||!v){departed.push(id);continue}
   for(const {id,points} of [left,right])hairs.set(id,{id,points})
   links.push({id,a,b,delta,edgeA:u[0],alpha:u[1],edgeB:v[0],beta:v[1]})
 }
 return {links,hairs:[...hairs.values()],departed}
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
