import {sectionGrowth} from './section-growth.js'
import {feltEnabled} from './felting.js'
import {wearState} from './wear.js'
import {growthLedger} from './growth.js'
import {extrapolationNote} from './duration.js'
import {cohortComparison,sectionLedger} from './follicles.js'

function section(s,h){
  const history=h.history??{...growthLedger(s,h,h.traits.growth),baseLength:h.L}
  const links=h.links?.map(({id,strength,span,events,score,loading})=>({id,strength,span,events,score,loading}))??[]
  return {id:h.id,...(s.cycling||feltEnabled(s)?{seed:h.seed,box:h.box}:{}),
    ...(s.naturalLocking!=null?{natural:0,retained:0,links,traits:h.traits}:{}),...history,currentLength:h.L}
}

// The active section can change without regenerating the inventory. Keep
// the per-section display summary while its production inputs are unchanged.
// During export always recompute every hair from the actual settings.
const cached=new WeakMap()
function readSection(h,s,withSamples){
  if(withSamples)return sectionLedger(h,s)
  const key=[s.cycling,s.serviceDay,s.arealRoots,s.width,s.depth,s.fibreDensity,s.growthKey,s.productionKey,s.ageDays,
    s.rate,h.history?.rate,s.idlePct,s.hairSpreadPct,h.seed,...h.box].join('|')
  const prior=cached.get(h)
  if(prior?.key===key)return prior.summary
  const {samples,...summary}=sectionLedger(h,s)
  cached.set(h,{key,summary})
  return summary
}

export function growthReport(s,all,selected,withSamples=true){
  const sections=all.map(h=>({...section(s,h),follicles:readSection(h,s,withSamples)}))
  const natural=feltEnabled(s),linked=sections.filter(r=>r.links?.length)
  const total={areaMm2:0,hairs:0,paused:0,growing:0,productionMm:0}
  if(s.cycling)Object.assign(total,{activeMm:0,shedMm:0,renewals:0,anagen:0,catagen:0,telogen:0,pinned:0})
  const fields=Object.keys(total)
  for(const {follicles} of sections)for(const k of fields)total[k]+=follicles[k]
  const daily=sections.reduce((n,{follicles:f})=>n+f.meanRate*f.hairs,0)
  const meanProducingRate=total.growing?daily/total.growing:null
  const hairTotals={...total,meanProducingRate,meanRate:total.hairs?daily/total.hairs:null,
    meanProductionMm:total.hairs?total.productionMm/total.hairs:null,
    densityPerCm2:total.areaMm2?100*total.hairs/total.areaMm2:null}
  const comparison=cohortComparison(all,s,meanProducingRate)
  return {
    version:'LocLab.Growth.1',units:{length:'mm',rate:'mm/day',time:'days'},
    settings:{...s},rootLay:wearState(s),sections,
    ...(s.naturalLocking!=null?{locking:{enabled:natural,allowSharedRoots:natural&&!!s.joinRoots,
      linkedSections:linked.length,linkedPairs:linked.reduce((n,r)=>n+r.links.length,0)/2,
      transmittingPairs:linked.reduce((n,r)=>n+r.links.filter(l=>l.loading?.stations).length,0)/2}}:{}),
    selected:sections.find(row=>row.id===selected)?.id??sections[0]?.id??null,
    hairTotals,comparison,
    notes:{
      wear:'Relaxation and lateral reach are synthetic controls. The spread parameter is not a crossing count. Root ID and pore positions remain fixed.',
      coverage:all.length===2?'Only the two independently simulated sections.':'All sections of the designed head, including those outside the current crop.',
      area:s.arealRoots?'Curved cell area in mm², sampled on a 10 × 10 grid. Counts rounded in groups of four.':'Legacy width × height approximation in mm². Fixed legacy sampling.',
      production:s.cycling?'Each follicle has a seeded cycle. Produced is cumulative. Active and shed lengths are separate.':'Fixed individual rates, including paused hairs. No renewal.',
      projection:natural?'Guide gain is the projection of mean attached growth plus the retained portion of shed growth. Retained is a subset of shed length in mm per pore.':
        s.cycling?'The extra guide length is the projection of the mean currently attached new contour. Detached portions are tracked separately.':'Guide growth uses the representative section rate before projection. No measured law links that projection to loc length.',
      ...(s.naturalLocking!=null?{
        locking:'In guide mm, loose = baseLoose + added − natural − bound. Natural is modeled incorporation from tuft contact. Bound is retwist gathering only. Cohesion is an experimental multiplier.',
        links:'Each modeled pair appears in both sections. Span is in mm. Strength is a unitless candidate weight. Loading reports the closest sampled surface gap, number of engaged stations, maximum active weight and furthest active station in the rest pose. Events count spatial encounters on seeded tuft paths. They do not measure contacts across time or the final displayed hairs. Links do not prove knots. All crossings require inspection.'
      }:{}),
      duration:extrapolationNote,
      comparison:'Model minus published mean. The guide rate averages sections equally. The producing rate averages positive-rate hairs. Linear differences assume constant production over elapsed days.',
      study:'Loussouarn et al. (2016), DOI 10.1684/ejd.2015.2726. West Africa denotes participants recruited in Paris. Brazil VI–VIII subset size unspecified. Group data do not validate a loc or a person.'
    }
  }
}

// Draw both sides of a care event. Sampling the plot never alters the solver.
export function looseTrend(s,row){
  const end=row.day,steps=Math.min(64,end)
  const days=new Set([0,end])
  if(s.serviceDay>=0){
    days.add(s.serviceDay)
  }
  for(let i=1;i<steps;i++)days.add(Math.round(end*i/steps))
  const at=(ageDays,serviceDay)=>(s.cycling||feltEnabled(s))&&!row.inactive?
    sectionGrowth({...s,ageDays,serviceDay},row,row.baseLoose,row.rate,row.follicles.hairs).loose:
    growthLedger({...s,ageDays,serviceDay},row,row.baseLoose,{rate:row.rate}).loose
  const points=[]
  for(const day of [...days].sort((a,b)=>a-b)){
    if(day>end)break
    if(day===s.serviceDay)points.push([day,at(day,-1)])
    points.push([day,at(day,s.serviceDay)])
  }
  return points
}
