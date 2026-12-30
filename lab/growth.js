// Illustrative length accounting in days and mm. Projection and capture are
// independent assumptions. They imply neither a growth stage nor a photo fit.
// Engineering limits in whole days. The root window is a scenario assumption,
// not an observation of when fibres lock. Production itself runs for the full
// duration. Keep the original cases through day 90 byte-compatible.
export const rootWindowDays=90
export const maxElapsedDays=Math.round(120*365.2425)
export const timeDefaults={
  separationDay:-1,ageDays:0,rate:.256,projection:.6,rateSpread:0,serviceDay:-1,capture:.75,idlePct:0,hairSpreadPct:0,fibreDensity:196
}
export const timeBounds={
  separationDay:[-1,maxElapsedDays,1],ageDays:[0,maxElapsedDays,1],rate:[0,.6,.001],projection:[.1,1,.01],
  rateSpread:[0,.5,.01],serviceDay:[-1,maxElapsedDays,1],capture:[0,1,.01],idlePct:[0,100,1],hairSpreadPct:[0,65,1],fibreDensity:[80,250,1]
}

function bounded(key,value){
  const [min,max]=timeBounds[key]
  return Number.isFinite(value)?Math.min(max,Math.max(min,value)):timeDefaults[key]
}

// One stable draw per section, independent of age, active crop and visit order.
function rateNoise(seed,section){
  let n=seed^Math.imul(section,0x9e3779b1)^0x72eb3da9
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/2147483648-1
}

export function growthLedger(settings,cell,baseLoose,edit={}){
  const day=Math.floor(bounded('ageDays',settings.ageDays))
  const scheduled=Math.floor(bounded('serviceDay',settings.serviceDay))
  const serviceDay=scheduled<=day?scheduled:-1
  const projection=bounded('projection',settings.projection)
  const spread=bounded('rateSpread',settings.rateSpread)
  const nominal=bounded('rate',settings.rate)
  const rate=bounded('rate',Number.isFinite(edit.rate)?edit.rate:
    nominal*(1+spread*rateNoise(settings.seed,cell.seed)))
  const produced=rate*day,added=produced*projection

  // The event can gather the baseline above 3 mm and only material in
  // the root at service. Do not count an old capture a second time when
  // the same material subsequently moves into the shaft.
  baseLoose=Number.isFinite(baseLoose)?Math.max(3,baseLoose):3
  const gather=days=>serviceDay<0?0:bounded('capture',settings.capture)*
    Math.max(0,baseLoose+rate*days*projection-3)
  const bound=gather(Math.min(rootWindowDays,serviceDay))
  if(day<=rootWindowDays){
    const loose=baseLoose+added-bound
    return {day,rate,produced,added,baseLoose,bound,loose,serviceDay}
  }
  const rootProduced=rate*rootWindowDays,rootAdded=rootProduced*projection
  const shaftGain=added-rootAdded
  const rootBound=gather(Math.max(0,serviceDay-(day-rootWindowDays)))
  const loose=baseLoose+rootAdded-rootBound
  return {day,rate,produced,added,baseLoose,bound,loose,serviceDay,
    shaftGain,rootProduced,rootAdded,rootBound}
}
