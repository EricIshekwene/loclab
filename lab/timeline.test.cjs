// Run with node --no-warnings lab/timeline.test.cjs from LocLabHair.
// Checks the ledger and rate comparisons independently of the hair renderer.
'use strict'
const assert=require('node:assert/strict')
const {growthReport}=require('./timeline.js')
const {timeDefaults}=require('./growth.js')
const {describe}=require('./design.js')
const {cohortRates}=require('./follicles.js')
const base={...timeDefaults,seed:2026,count:134,pattern:0,growth:9,width:1,depth:1,
  arealRoots:true,fibreDensity:194,hairSpreadPct:24,idlePct:12,ageDays:90,
  frizz:.65,finish:.7,curl:.3,tip:.45,growthKey:0}
const crown=['L01.06','R01.06']
function close(x,y,tol=1e-9){
  assert(Math.abs(x-y)<tol, x+' does not match '+y)
}
function inventory(s,edits={}){
  // The timeline only consumes per-cell traits, history and nominal length.
  return describe(s,edits).map(h=>({...h,L:151+(h.history?.added||0),
    history:h.history?{...h.history,baseLength:151}:undefined}))
}
function report(changes={},edits={},pair=true){
  const s={...base,...changes}
  const entries=inventory(s,edits)
  return growthReport(s,pair?entries.filter(h=>crown.includes(h.id)):entries,crown[1])
}

assert.deepEqual(cohortRates.map(x=>[x.rate,x.sd,x.n]),
  [[.272,.037,114],[.289,.041,152],[.312,.050,64],[.339,.054,null]])
const old=report({idlePct:0,hairSpreadPct:0,ageDays:30})
for(const [i,x] of old.comparison.studies.entries()){
  close(x.differenceMmDay,[-.016,-.033,-.056,-.083][i])
  close(x.linearDifferenceMm,[-.48,-.99,-1.68,-2.49][i])
  close(x.producingDifferenceMmDay,x.differenceMmDay)
  close(x.producingLinearDifferenceMm,x.linearDifferenceMm)
}
const preset=report({rate:.339,hairSpreadPct:0})
close(preset.comparison.studies[3].producingLinearDifferenceMm,0)
close(preset.sections[0].produced,30.51)
const whole=report({}, {},false)
assert.equal(whole.selected,crown[1])
assert.equal(whole.sections.length,134)
const ids=new Set()
let area=0,paused=0,growing=0,amount=0
for(const row of whole.sections){
  const f=row.follicles
  area+=f.areaMm2
  assert.equal(f.samples.length,4*Math.round(f.areaMm2*194/400))
  close(row.currentLength,151+.256*.6*90)
  for(const h of f.samples){
    assert(!ids.has(h.id))
    ids.add(h.id)
    assert(h.id.startsWith(row.id+'/H'))
    if(h.paused){
      paused++
      assert.equal(h.rate,0)
    }else{
      growing++
      assert(h.rate>=.256*.76&&h.rate<=.256*1.24)
    }
    close(h.produced,h.rate*90)
    amount+=h.produced
  }
}
const totals=whole.hairTotals
assert.equal(totals.hairs,ids.size)
assert.equal(totals.paused,paused)
assert.equal(totals.growing,growing)
close(totals.productionMm,amount,1e-6)
close(totals.meanProductionMm,amount/ids.size)
close(totals.meanProducingRate,amount/(90*growing))
close(totals.meanRate,amount/(90*ids.size))
close(totals.densityPerCm2,100*ids.size/area)
const pair=report()
assert.deepEqual(pair.sections,whole.sections.filter(row=>crown.includes(row.id)))
const retwist=report({serviceDay:75}),separate=report({separationDay:75})
assert.deepEqual(separate.sections,pair.sections)
assert.deepEqual(retwist.hairTotals,pair.hairTotals)
assert.deepEqual(retwist.comparison,pair.comparison)
assert(retwist.sections[0].loose<pair.sections[0].loose)
assert.equal(retwist.sections[0].currentLength,pair.sections[0].currentLength)
const zero=report({ageDays:0})
for(const [i,r] of zero.sections.entries()){
  const initial=r.follicles.samples,current=pair.sections[i].follicles.samples
  assert.deepEqual(initial,current.map(h=>({...h,produced:0})))
}
const allPaused=report({idlePct:100})
assert(allPaused.sections.every(r=>r.inactive&&r.produced===0&&r.currentLength===151))
assert.equal(allPaused.hairTotals.meanProducingRate,null)
assert.equal(allPaused.hairTotals.productionMm,0)
assert(allPaused.comparison.studies.every(x=>x.producingDifferenceMmDay===null&&x.producingLinearDifferenceMm===null))
const pinned=report({hairSpreadPct:0},{'L01.06':{rate:0},'R01.06':{rate:.35}})
close(pinned.comparison.meanSectionRate,.175)
close(pinned.hairTotals.meanProducingRate,.35)
assert.equal(pinned.sections[0].follicles.growing,0)
assert(pinned.sections[1].follicles.growing>0)
const entries=inventory(base).filter(h=>crown.includes(h.id))
for(const change of [{},{idlePct:47},{growthKey:8},{fibreDensity:80},{width:1.04},{arealRoots:false},{}]){
  const s={...base,...change}
  const summary=growthReport(s,entries,crown[0],false)
  const full=growthReport(s,entries,crown[0])
  assert.deepEqual(summary.hairTotals,full.hairTotals)
  assert.deepEqual(summary.comparison,full.comparison)
  assert.equal(summary.selected,crown[0])
  assert(!('samples' in summary.sections[0].follicles))
}
console.log(JSON.stringify({scope:'Growth ledger and study comparison only',allSections:whole.sections.length,
  headDay90:totals,crownDay90:pair.hairTotals,comparison:whole.comparison,
  allPaused:allPaused.hairTotals,heldRatesAcrossTime:true,maintenanceConservesFibre:true},null,2))
