import {footprint} from './follicles.js'

export function resolution(h,s){
 const extent=(h.traits?.growth??s.growth)+(s.coherentRoots&&s.wearDays?(h.history?.bound||0):0)
 const base=s.patch||s.arealRoots&&!s.legacyHeadRecord?104:39
 const live=h.history?.maxLive||0
 // Resolve the inherited contour as well as the new turns. Sparse
 // sampling causes the bend limiter to inflate a peri-root loop just to
 // recover arc length. The short turns need about four samples/mm while
 // the longer, carried turns can use the material floor below.
 const turns=s.naturalLocking&&s.coherentRoots&&s.cohesion>0&&s.arealRoots?Math.min((live+26)*3.8,104+2.15*live):0
 return Math.ceil(Math.max(base*Math.max(1,extent/17),live*2.65,turns))
}
export function capacity(rows,s){
 let points=0,largest=0
 for(const h of rows){
   const count=footprint(h,s).hairs*(resolution(h,s)+1)
   points+=count;largest=Math.max(largest,count)
 }
 return {points,largest}
}
