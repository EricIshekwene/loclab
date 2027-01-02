// One common starting state, twelve possible histories of individual production.
// This split covers different draws on one head. Its units are draws, not people.
const blockCount=Math.floor(2147483646/30)
const offsets=[1,7,13,19,21,28,5,10,15,20,25,30]
function validBlock(block){
 if(!Number.isInteger(block)||block<0||block>=blockCount)throw Error('Invalid draw block')
}
function available(block,key){
 return !offsets.some(n=>30*block+n===key)
}
export function firstUnused(key,used=new Set(),from=key){
 // At most one block per used key can intersect a candidate. Do not recycle
 // a trial that a user has previewed manually, including a reserved draw.
 // `from`: any number. The search begins behind it, so other numbers give other draws.
 const start=(Math.floor(from/30)+1)%blockCount
 for(let i=0;i<=Math.min(blockCount-1,used.size+1);i++){
  const block=(start+i)%blockCount
  if(available(block,key)&&offsets.every(n=>!used.has(30*block+n)))return block
 }
 throw Error('No unused study block')
}
export function drawPlan(settings,locks,pair,edits,block=firstUnused(settings.productionKey),events=[]){
 validBlock(block)
 if(!available(block,settings.productionKey))throw Error('A trial repeats the source draw')
 const input=structuredClone(settings),source=structuredClone({locks:[...locks],pair,edits,...(events.length?{events}:{})})
 const cases=offsets.map(n=>({
  ...structuredClone(source),settings:{...structuredClone(input),productionKey:30*block+n},
  split:n%5?'development':'evaluation'
 }))
 return {version:'LocLab.Study.2',scope:'growth',input,source,block,cases}
}
export function trialKey(plan,t){
 return plan.scope==='growth'?t.settings.productionKey:t.settings.seed
}
export function checkedViews(plan,seen){
 if(!Array.isArray(seen)||seen.length>12||new Set(seen).size!==seen.length||
    seen.some(x=>!plan.cases.some(t=>trialKey(plan,t)===x)))throw Error('Invalid viewing history')
 return seen
}
