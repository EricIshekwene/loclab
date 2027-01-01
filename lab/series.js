import {sectionGrowth} from './section-growth.js'
import {bridges,distribute,feltEnabled} from './felting.js'
// Repeated measurements on one synthetic anatomy. Changing a production
// draw never enters the partition, length, styling or shaft random streams.
import {wearState} from './wear.js'
import {growthLedger} from './growth.js'
import {sectionLedger} from './follicles.js'
import {splitFor} from './design.js'
import {partition,withShares} from './grid.js'
export const limit=2147483646
export const reserved=k=>k>0&&k%5===0
export function nextDraw(k){
 const next=k>=limit?1:k+1
 return reserved(next)?next+1:next
}
// Frozen schedules for existing benchmark scripts. The interactive report
// and its export compare the user's own elapsed time and care settings.
export const scenarios=[
 [0,-1,'0'],[30,-1,'30'],[60,-1,'60'],[90,-1,'90'],[90,90,'90 + retwist'],[7,-1,'7']
]
export function arm([ageDays,serviceDay]){
 return {ageDays,serviceDay,separationDay:-1}
}
function comparison(s,h,count){
 const {ageDays,serviceDay=-1,separationDay=-1}=s
 const base=h.history?.baseLoose??h.traits.growth,rate=h.history?.rate??s.rate
 return [
  ['selected',{ageDays,serviceDay,separationDay}],
  ['untreated',arm([ageDays,-1])],
  ['retwist',arm([ageDays,ageDays])]
 ].map(([scenario,dates])=>{
  const settings={...s,...dates}
  const selected=dates.serviceDay===serviceDay&&dates.separationDay===separationDay
  const ledger=selected&&h.history?h.history:sectionGrowth(settings,h,base,rate,count)
  return {scenario,dates,ledger,lay:wearState(settings),selected}
 })
}
const header='revision,head_seed,seed_group,start_length_draw,start_loose_draw,production_draw,draw_group,loc_id,day,retwist_day,separation_day,guide_rate_mm_day,guide_start_mm,guide_now_mm,start_loose_mm,loose_mm,gathered_mm,guide_axial_gain_mm,follicles,producing,paused,zero_unpaused,rate_capped,mean_all_mm_day,mean_producing_mm_day,mean_new_per_hair_mm,projection,capture_fraction,density_per_cm2,paused_pct,within_pct,between_fraction,grid_count,pattern,stage,organic_winding,configured_rate_mm_day,rate_pinned,fully_paused,root_grouping,half_loosening_days,lateral_reach_mm,modeled_loosening,lateral_target_mm,field_growth,separate_demo_x01,scenario,shaft_gain_mm,root_gathered_mm,cycles,mean_attached_growth_mm,mean_shed_mm,renewals'
const lockColumns=',natural_locking,locking_active,cohesion,allow_shared_roots,mean_retained_shed_mm,modeled_link_count,modeled_link_ids,modeled_link_spans_mm,modeled_link_strengths'
export function matchedRows(s,inventory,pins={}){
 const extended=s.naturalLocking!=null,active=feltEnabled(s)
 const rows=[header+(extended?lockColumns:'')],cells=new Map(partition(withShares(s,pins)).map(cell=>[cell.id,cell]))
 const arms=new Map(),results=[]
 for(const h of inventory){
  const f=sectionLedger(h,s),clipped=f.samples.reduce((a,v)=>a+Number(v.clipped),0)
  const start=h.history?.baseLength??h.L
  const loose=h.history?.baseLoose??h.traits.growth
  const configured=growthLedger(s,cells.get(h.id),loose,pins[h.id]).rate
  for(const {scenario,dates:t,ledger:r,lay,selected} of comparison(s,h,f.hairs)){
   // A different care schedule can change both participating sections.
   // Recompute their links together only on export. Never copy the selected
   // result to the other arms or mutate a live strand.
   let strand=selected?h:null
   if(!selected&&active&&s.joinRoots&&s.mixMm>0&&s.ageDays){
     if(!arms.has(scenario))arms.set(scenario,{settings:{...s,...t},strands:[]})
     strand={...h,L:start+r.added,history:r,links:[]}
     arms.get(scenario).strands.push(strand)
   }
   const row=[extended?'G6.1':'G6.0',s.seed,splitFor(s.seed),s.lengthKey,s.growthKey,s.productionKey,reserved(s.productionKey)?'reserved':'development',h.id,
    t.ageDays,t.serviceDay,t.separationDay,r.rate,start,start+r.added,r.baseLoose,r.loose,r.bound,r.added,
    f.hairs,f.growing,f.paused,f.hairs-f.growing-f.paused,clipped,f.meanRate,f.meanProducingRate??'',f.productionMm/f.hairs,
    s.projection,s.capture,s.fibreDensity,s.idlePct,s.hairSpreadPct,s.rateSpread,s.count,s.pattern,
    ['Starter','Budding','Teen','Mature','Rooted'][s.stage],Number(s.organicShaft),configured,Number(pins[h.id]?.rate!=null),Number(f.paused===f.hairs),+!!s.coherentRoots,s.wearDays??'',s.mixMm??'',lay.wear,lay.reach,+!!s.fieldGrowth,+!!s.cross,
    scenario,r.natural??0,r.bound,+!!s.cycling,(f.activeMm??f.productionMm)/f.hairs,(f.shedMm??0)/f.hairs,f.renewals??0]
   if(extended)row.push(+!!s.naturalLocking,+active,s.cohesion,+!!s.joinRoots,r.retained??0)
   results.push({row,strand})
  }
 }
 for(const {settings,strands} of arms.values()){
  bridges(strands,settings)
  distribute(strands)
 }
 for(const {row,strand} of results){
  if(extended){
   const links=strand?.links??[]
   row.push(links.length,...['id','span','strength'].map(key=>links.map(l=>l[key]).join('|')))
  }
  rows.push(row.join(','))
 }
 return rows.join('\r\n')+'\r\n'
}
// One loc under three kinds of care, with everything else the same.
export function matchedTable(s,h){
 const f=sectionLedger(h,s),start=h.history?.baseLength??h.L
 return {id:h.id,day:s.ageDays,rate:h.history?.rate??s.rate,inactive:!!h.history?.inactive,growing:f.growing,hairs:f.hairs,
  meanNewMm:f.productionMm/f.hairs,natural:feltEnabled(s),
  rows:comparison(s,h,f.hairs).map(({scenario,ledger:r})=>({care:scenario,looseMm:r.loose,naturalMm:r.natural??0,boundMm:r.bound,lengthMm:start+r.added}))}
}
