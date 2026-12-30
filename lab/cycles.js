// Time is measured in whole days from the beginning of the case. Each pore
// has an independent sequence of phase boundaries and rate changes. See
// CYCLES.md for the human scalp references and the simulation assumptions.
function mix(a){
 a=Math.imul(a^(a>>>16),0x7feb352d)
 a=Math.imul(a^(a>>>15),0x846ca68b)
 return (a^(a>>>16))>>>0
}
export function uniform(seed,index,salt){
 return mix(seed^Math.imul(index+1,0x9e3779b1)^salt)/4294967296
}

const cap=.60
const level=(seed,i,base)=>base*(.92+.16*uniform(seed,i,0xd95c37ed))

// Anagen uses a linear ramp between successive seeded levels. One day's
// rate is the midpoint value, capped independently for that day. Sum a
// whole ramp in one step, splitting off saturated days at either end.
function rampMm(a,b,days){
 if(a<=cap&&b<=cap)return days*(a+b)/2
 const low=Math.min(a,b)
 if(low>=cap)return days*cap
 const step=Math.abs(b-a)/days
 const free=Math.ceil((cap-low)/step-.5)
 return free*(low+step*free/2)+(days-free)*cap
}
function contour(seed,base,interval,start,end){
 if(end<=start)return 0
 if(base*.92>=cap)return cap*(end-start)
 // Completed intervals in a later generation start at zero. If no
 // level can reach the cap, adjacent trapezoids share a whole knot.
 if(start===0&&base*1.08<=cap){
  const n=Math.floor(end/interval),tail=end-n*interval,last=level(seed,n,base)
  let sum=0
  if(n){
   sum=(level(seed,0,base)+last)/2
   for(let j=1;j<n;j++)sum+=level(seed,j,base)
  }
  return interval*sum+tail*(last+(level(seed,n+1,base)-last)*tail/(2*interval))
 }
 let i=Math.floor(start/interval),a=level(seed,i,base),mm=0
 while(start<end){
  const left=i*interval,stop=Math.min(end,left+interval)
  const b=level(seed,++i,base)
  const first=a+(b-a)*((start-left)/interval)
  const last=a+(b-a)*((stop-left)/interval)
  mm+=rampMm(first,last,stop-start)
  start=stop
  a=b
 }
 return mm
}

export function cycleProduction(day,service,seed,k,base,initiallyPaused,hold,retired){
 if(hold||base===0)return {
  paused:true,rate:0,clipped:false,produced:0,activeMm:0,shedMm:0,serviceMm:0,
  phase:'paused',generation:0,generationDay:day,phaseDay:day,nextPhaseDay:null
 }
 const pore=mix(seed^Math.imul(k+1,0x9e3779b1)^0x62cea859)
 let shedMm=0,origin=0
 for(let generation=0;;generation++){
  const anagen=730+Math.floor(1097*uniform(pore,generation,0x272af79d))
  const catagen=12+Math.floor(5*uniform(pore,generation,0xb9d34df1))
  const telogen=61+Math.floor(31*uniform(pore,generation,0xb747842a))
  // A pre-existing hair can be partway through any phase on day zero.
  // The unobserved period sets its clock but contributes no millimetres.
  if(generation===0){
   const offset=uniform(pore,0,0xeb7a8b21)
   origin=-(initiallyPaused?anagen+Math.floor(offset*(catagen+telogen)):Math.floor(offset*anagen))
  }
  const age=day-origin,from=Math.max(0,-origin),rest=anagen+catagen,end=rest+telogen
  const key=mix(pore^Math.imul(generation+1,0x6d2b79f5))
  const interval=84+Math.floor(57*uniform(key,0,0x4e40d0ef))
  const activeMm=contour(key,base,interval,from,Math.min(age,anagen))
  if(age>=end){
   // Shed the old generation exactly once. Its fate in the loc is unknown.
   if(retired)retired.push({mm:activeMm,serviceMm:service>Math.max(0,origin)&&service<origin+end?
     contour(key,base,interval,from,Math.min(service-origin,anagen)):0})
   shedMm+=activeMm
   origin+=end
   continue
  }
  const paused=age>=anagen
  const phase=!paused?'anagen':age<rest?'catagen':'telogen'
  const phaseStart=origin+(!paused?0:age<rest?anagen:rest)
  const nextPhaseDay=origin+(!paused?anagen:age<rest?rest:end)
  let raw=0
  if(!paused){
   const i=Math.floor(age/interval),a=level(key,i,base),b=level(key,i+1,base)
   raw=a+(b-a)*((age-i*interval+.5)/interval)
  }
  const serviceMm=service===day?activeMm:service>Math.max(0,origin)&&service<day?
   contour(key,base,interval,from,Math.min(service-origin,anagen)):0
  return {
   paused,rate:Math.min(cap,raw),clipped:raw>cap,produced:shedMm+activeMm,activeMm,shedMm,serviceMm,
   phase,generation,generationDay:day-Math.max(0,origin),
   phaseDay:day-Math.max(0,phaseStart),nextPhaseDay
  }
 }
}
