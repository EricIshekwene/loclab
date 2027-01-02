// Run with node --no-warnings lab/history.test.cjs
const assert=require('node:assert/strict')
const {plan,unusedRound,splitFor,shuffleSeed}=require('./design.js')
const {drawPlan,checkedViews,trialKey}=require('./draw-study.js')
const base={...require('../examples/crown90.json').settings,productionKey:0,ageDays:7,patch:true}
const pair=['L01.06','R01.06']
const edits={'L01.06':{diameter:8.9,rate:.4}}
const locked=new Set(['count','diameter','pattern','stage','gravity'])
const specs={count:[24,134,1],diameter:[4,12,.1],length:[30,250,1],frizz:[0,1,.01],gravity:[0,19.62,.01]}
let tests=0
for(const seed of [1,4,2026,2029,2147483645,2147483646]){
 const input={...base,seed}
 const used=new Set([seed])
 for(let j=0;j<32;j++){
  const round=unusedRound(input.seed,used)
  const args=[input,locked,specs,j%2===0,pair,edits]
  const study=plan(...args,round)
  if(j===0)assert.deepEqual(study,plan(...args))
  const keys=study.cases.map(c=>trialKey(study,c))
  assert.equal(keys.length,12);assert.equal(new Set(keys).size,12)
  assert.equal(keys.filter(k=>splitFor(k)==='evaluation').length,6)
  assert(keys.every(k=>!used.has(k)))
  for(const [i,c] of study.cases.entries()){
   assert.equal(c.split,splitFor(keys[i]))
   for(const key of locked)assert.equal(c.settings[key],input[key])
   assert.deepEqual(c.edits,edits);assert.deepEqual(c.pair,pair)
   if(study.scope==='seeds')assert.deepEqual({...c.settings,seed},input)
  }
  const opened=[keys[2],keys[6],keys[11]]
  assert.deepEqual(checkedViews(study,opened),opened)
  for(const bad of [[keys[6],keys[6]],[keys[2],seed],[undefined],['5'],false])assert.throws(()=>checkedViews(study,bad))
  for(const k of opened)used.add(k)
  assert.deepEqual(study,plan(...args,study.round??0))
  tests++
 }
}
for(const bad of [-1,2147483646,'0',0.1,null,Infinity])assert.throws(()=>plan(base,locked,specs,false,pair,edits,bad))
// Any round can be the first. So two visits don't show the same twelve heads, and one that was seen stays out.
{
 const input={...base,seed:2026},heads=first=>plan(input,locked,specs,true,pair,edits,unusedRound(input.seed,new Set([input.seed]),first)).cases.map(c=>c.settings.seed)
 assert.equal(new Set([0,815,1e9,2147483645].flatMap(heads)).size,48)
 assert.equal(unusedRound(input.seed,new Set([input.seed]),815),815)
 assert.equal(unusedRound(input.seed,new Set([input.seed,heads(815)[7]]),815),816)
}
const growth=drawPlan(base,locked,pair,edits)
assert.equal(trialKey(growth,growth.cases[6]),growth.cases[6].settings.productionKey)
const h0=structuredClone(growth.cases[0].settings)
const h1=growth.cases[1].settings
assert.deepEqual({...h0,productionKey:h1.productionKey},h1)
let head=2026
for(let i=0;i<3000;i++){head=shuffleSeed(head);assert.equal(splitFor(head),'development')}
console.log(JSON.stringify({seedPlans:tests,cases:tests*12,viewedPerRound:3,shuffles:3000,invalidHistories:tests*5,passed:true}))
