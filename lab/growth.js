// Illustrative length accounting in days and mm. Projection and capture are
// independent assumptions. They imply neither a growth stage nor a photo fit.
// The timeline accepts whole days. Natural incorporation is calculated by section-growth.js.
export const maxElapsedDays=Math.round(120*365.2425)
export const timeDefaults={
  separationDay:-1,ageDays:0,rate:.256,projection:.6,rateSpread:0,serviceDay:-1,capture:.75,idlePct:0,hairSpreadPct:0,fibreDensity:196
}
export const timeBounds={
  separationDay:[-1,maxElapsedDays,1],ageDays:[0,maxElapsedDays,1],rate:[0,.6,.001],projection:[.1,1,.01],
  rateSpread:[0,.5,.01],serviceDay:[-1,maxElapsedDays,1],capture:[0,1,.01],idlePct:[0,100,1],hairSpreadPct:[0,65,1],fibreDensity:[40,340,1]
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

  // Constant-rate control. The cycling case integrates each follicle in
  // section-growth.js, including its own state on the date of maintenance.
  baseLoose=Number.isFinite(baseLoose)?Math.max(3,baseLoose):3
  const bound=serviceDay<0?0:bounded('capture',settings.capture)*
    Math.max(0,baseLoose-3+rate*serviceDay*projection)
  const loose=Math.max(3,baseLoose+added-bound)
  return {day,rate,produced,added,baseLoose,bound,loose,serviceDay}
}
