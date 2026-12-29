// A pulled guide changes pose, not how much material exists. Generate the
// unloaded contour in the same sampling frame and fit the end of this
// elastic strand back to the observed, deformed point before freeing it.
import {free,geometryFor,sample} from './individual.js'
import {poseFilament,resetFilament} from './filament.js'
export function releasePose(h,k,g,s,head,material,obstacles){
 if(!h.rest||!s.arealRoots||!h.line.some((p,i)=>p.some((x,j)=>Math.abs(x-h.rest[i][j])>1e-10)))return free(h,k,g,s,head,material)
 const owner={...h,line:h.rest,_start:h._start},canonical=geometryFor(owner,s,s.patch)
 try{
   const r=free(owner,k,canonical,s,head,material)
   const end=sample(h,k,g).points.at(-1)
   poseFilament(r.state,r.state.line.length-1,end,obstacles)
   resetFilament(r.state,head)
   return r
 }finally{canonical.dispose()}
}
