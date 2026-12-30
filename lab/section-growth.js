// Projection of an ensemble onto one support guide. The individual curled
// paths retain their own contour lengths. A shed segment is accounted for
// separately and never silently becomes locked hair.
import {production,footprint} from './follicles.js'
import {feltEnabled,incorporation} from './felting.js'
import {growthLedger} from './growth.js'

export function sectionGrowth(s,h,baseLoose,rate,count=footprint(h,s).hairs,record){
 const g=growthLedger(s,h,baseLoose,{rate})
 if(feltEnabled(s)&&g.day)return incorporation(h,s,g.baseLoose,g,count,record)
 if(!s.cycling||!s.arealRoots||!g.day)return g
 const owner={seed:h.seed,history:{rate:g.rate}}
 let total=0,shed=0,live=0,atCare=0,renewals=0,unreplaced=0,maxLive=0
 for(let k=0;k<count;k++){
   const hair=production(s,owner,k)
   total+=hair.produced
   live+=hair.activeMm
   maxLive=Math.max(maxLive,hair.activeMm)
   shed+=hair.shedMm
   atCare+=hair.serviceMm
   renewals+=hair.generation
   if(!hair.generation)unreplaced++
 }
 // The day-zero bundle is a support of fixed rest length. The extra length
 // supported by currently attached growth can decrease on renewal. One care
 // event changes the gathering boundary, never the amount produced.
 const added=live/count*s.projection
 const available=(g.baseLoose-3)*unreplaced/count+s.projection*atCare/count
 const bound=g.serviceDay<0?0:s.capture*available
 return {...g,produced:total/count,attached:live/count,shed:shed/count,renewals,maxLive,
   added,bound,loose:Math.max(3,g.baseLoose+added-bound)}
}
