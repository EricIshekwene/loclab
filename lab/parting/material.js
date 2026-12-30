// A mark is a pair of material coordinates, never a spring or a knot.
// Two adjacent segment pairs can report the same endpoint. Deduplicate only
// at numerical precision (10^-8 mm), not by hair ID, edge or world position.
import {scanContacts} from './contacts.js'
import {source,attach,locate} from './bridges.js'

const coordinate=m=>Math.round((m.arcMm-m.produced)*1e8)
function key({serialA,serialB,A,B}){
 return [serialA,A.generation,coordinate(A),serialB,B.generation,coordinate(B)].join('/')
}
function measure(A,B){
 if(A.state==='shed'||B.state==='shed')return {A,B,state:'shed',gapMm:null}
 if(A.state==='outside'||B.state==='outside')return {A,B,state:'outside',gapMm:null}
 const gapMm=Math.hypot(...A.at.map((x,i)=>x-B.at[i]))-A.radiusMm-B.radiusMm
 return {A,B,state:gapMm<=1e-9?'touching':'apart',gapMm}
}
export function scanMaterial(state,previous){
 const {s,pair,geometry}=state,day=s.ageDays,read=source(state)
 if(previous&&day<previous.day)throw Error('Start a new trial to scan an earlier date.')
 const prior=previous?.sites??[],scans=previous?.scans.slice()??[]
 const sites=[],index=new Map(),counts={touching:0,apart:0,outside:0,shed:0}
 function record(site,current){
   counts[current.state]++
   const changes=site.changes??[]
   if(changes.at(-1)?.state!==current.state)
     site={...site,changes:[...changes,{scan:scans.length+1,day,state:current.state,gapMm:current.gapMm}]}
   sites.push({...site,current})
   index.set(key(site),site.id)
 }
 for(const site of prior){
   const A=locate(read(0,site.serialA,site.a),site.A)
   const B=locate(read(1,site.serialB,site.b),site.B)
   record(site,measure(A,B))
 }
 const scan=scanContacts(pair,geometry,(serialA,serialB,edgeA,edgeB,hit)=>{
   const left=read(0,serialA),right=read(1,serialB)
   if(left.empty||right.empty)return false
   const A=attach(left,edgeA,hit.alpha),B=attach(right,edgeB,hit.beta)
   const site={a:left.id,b:right.id,serialA,serialB,A,B}
   const existing=index.get(key(site))
   hit.siteId=existing??sites.length+1
   if(!existing)record({...site,id:hit.siteId,day,overlapMm:hit.overlapMm,status:'unresolved'},measure(A,B))
 })
 scans.push({day,serviceDay:s.serviceDay,separationDay:s.separationDay,capture:s.capture,
   edgeContacts:scan.edgeContacts,pairs:scan.pairs.length,added:sites.length-prior.length,total:sites.length,counts})
 const material={day,status:'unresolved',counts,sites,scans,
   method:'One mark per distinct pair of tapered segment witness coordinates, rounded to 1e-8 mm for identity. Multiple marks can describe one contact. Each arc advances from the pore by that hair’s lifetime production since observation, within its original generation. Current gap subtracts both local radii. Tip overruns up to 0.0001 mm from Float32 sampling are clamped and reported as tipClampMm. A missing or shed mark has no measured gap. Changes record state transitions at scans only. No binding, knot or resolution is inferred.'}
 return {scan,material}
}

// Build only the selected overlay. A shed strand has no current path.
// Its replacement must never be highlighted as if it carried the old mark.
export function materialPaths(state,site){
 const read=source(state),paths=[]
 for(const [side,mark] of ['A','B'].entries()){
   const current=site.current[mark]
   if(current.state==='shed')continue
   const id=side?site.b:site.a
   const line=read(side,side?site.serialB:site.serialA,id)
   if(line.empty||line.generation!==site[mark].generation)continue
   paths.push({id,owner:state.pair[side].id,side,points:line.path(),at:current.at})
 }
 return paths
}
