import {uniform,cycleProduction} from './cycles.js'
import {surface} from './grid.js'
import {holesIn,livesOf,on as grown} from './hair/grown.js'
import {Vector3 as V} from 'three'
export const cohortRates=[
 {group:'South Africa',n:114,rate:.272,sd:.037},
 {group:'West Africa',n:152,rate:.289,sd:.041},
 {group:'Chicago',n:64,rate:.312,sd:.050},
 {group:'Brazil VI–VIII',n:null,rate:.339,sd:.054}
]
export const hairId=(h,k)=>h.id+'/H'+String(k+1).padStart(4,'0')
// Lives of the holes of a loc of the growth engine. A loc on a new day is a new object.
const lived=new WeakMap()
function lifeIn(h,s){
 const known=lived.get(h);if(known?.s===s)return known.life
 const life=livesOf(h,s,footprint(h,s).hairs);lived.set(h,{s,life});return life
}
export function production(s,h,k,retired){
 if(grown(s)){const p=lifeIn(h,s)(k);return {...p,paused:false,produced:p.activeMm}}
 const representative=h.history?.rate??s.rate??.256
 // Keep the starting loose length and the historic case key unchanged.
 // Only the per-follicle pass receives the additional growth draw.
 const key=h.seed^Math.imul(s.growthKey||0,0x5319af5b)^Math.imul(s.productionKey||0,0xa20f7b3d)
 const paused=uniform(key,k,0x126bf981)<(s.idlePct??0)*.01
 const noise=uniform(key,k,0x9dcb7489)*2-1
 const base=representative*(1+noise*.01*(s.hairSpreadPct??0))
 if(s.cycling===true){
  const day=s.ageDays??0
  if(!Number.isSafeInteger(day)||day<0)throw RangeError('Expected a nonnegative whole day')
  return cycleProduction(day,s.serviceDay??h.history?.serviceDay,key,k,base,paused,s.idlePct===100,retired)
 }
 // Old cases keep their single fixed draw for the whole interval.
 const raw=paused?0:base,rate=Math.min(.60,raw)
 return {paused,rate,produced:rate*(s.ageDays||0),clipped:raw>.60}
}
function xyz(s,u,v){
 const p=surface(u,v)
 p.x*=s.width;p.y=8+(p.y-8)*s.depth
 return p
}
// Actual curved area of the seed cell, in mm². Rounding preserves family
// groups of four. These are visual sampling groups, not follicular units.
export function footprint(h,s){
 const [x,y,w,d]=h.box
 const point=(u,v)=>xyz(s,x+w*u,y+d*v)
 const width=point(.5,0).distanceTo(point(-.5,0)),height=point(0,.5).distanceTo(point(0,-.5))
 let area=width*height
 if(s.arealRoots){
   const n=10,a=new V(),b=new V()
   let prev
   area=0
   for(let j=0;j<=n;j++){
     const row=Array.from({length:n+1},(_,i)=>point(i/n-.5,j/n-.5))
     if(j)for(let i=1;i<=n;i++){
       const p=prev[i-1],q=prev[i],r=row[i-1],t=row[i]
       area+=.5*(a.subVectors(q,p).cross(b.subVectors(r,p)).length()+a.subVectors(q,t).cross(b.subVectors(r,t)).length())
     }
     prev=row
   }
 }
 // Locs of their own hairs have the holes that lie in their section, whatever number that is.
 if(grown(s)){const hairs=holesIn(h,s);return {width,height,area,clumps:Math.ceil(hairs/4),hairs}}
 const clumps=s.arealRoots?Math.max(1,Math.round(area*(s.fibreDensity??150)/400)):Math.max(36,Math.round(1.96*area/4))
 return {width,height,area,clumps,hairs:4*clumps}
}
export function sectionLedger(h,s){
 const {area,hairs}=footprint(h,s)
 let paused=0,total=0,growing=0,productionMm=0
 const cycles=s.cycling===true?{activeMm:0,shedMm:0,renewals:0,anagen:0,catagen:0,telogen:0,pinned:0}:null
 const samples=[]
 for(let k=0;k<hairs;k++){
  const p=production(s,h,k)
  paused+=Number(p.paused);total+=p.rate;productionMm+=p.produced
  if(p.rate>0)growing++
  if(cycles){
   cycles.activeMm+=p.activeMm
   cycles.shedMm+=p.shedMm
   cycles.renewals+=p.generation
   cycles[p.phase==='paused'?'pinned':p.phase]++
  }
  samples.push({id:hairId(h,k),...p})
 }
 return {section:h.id,day:s.ageDays,areaMm2:area,hairs,paused,growing,productionMm,meanRate:total/hairs,
         meanProducingRate:growing?total/growing:null,...cycles,samples}
}
// Mean over locs weights each guide equally. The active-hair mean weights
// producing hairs equally, excluding the idle fraction and zero-rate pins.
export function cohortComparison(all,s,meanProducingRate=null){
 const nominal=all.length?all.reduce((a,h)=>a+(h.history?.rate??s.rate),0)/all.length:null
 const delta=(model,study)=>model==null?null:model-study
 const amount=rate=>rate==null?null:rate*s.ageDays
 return {meanSectionRate:nominal,meanProducingRate,studies:cohortRates.map(row=>{
   const differenceMmDay=delta(nominal,row.rate)
   const producingDifferenceMmDay=delta(meanProducingRate,row.rate)
   return {...row,differenceMmDay,linearDifferenceMm:amount(differenceMmDay),
     producingDifferenceMmDay,producingLinearDifferenceMm:amount(producingDifferenceMmDay)}
 })}
}
