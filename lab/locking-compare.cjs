// Reproduce the mechanical comparisons and parameter sensitivity for
// examples/crown-730.json. No browser or GPU required. The 20 design
// seeds are deterministic sensitivity probes, never population data.
'use strict'
const config=require('../examples/crown-730.json')
const {clearance}=require('./clearance.js')
const D=require('./design.js')
require('../sim-engine.js')
const E=global.LabEngine
const cfg=config.settings
const dates=[25,52,90,180,270,365,548,730]
function snapshot(s,p){
 const m=E.metrics(p),c=clearance(p)
 const links=E.jointStats(p,s),engaged=links.filter(l=>l.stations)
 const best=engaged.sort((a,b)=>b.effective-a.effective)[0]
 const q=p.find(h=>h.id==='L01.06'),r=q.history
 const n=+r.natural||0
 return {day:s.ageDays,count:p.length,L:r.baseLength,loose:r.loose,bound:r.bound,natural:n,retained:r.retained,produced:r.produced,live:r.attached,shed:r.shed,added:r.added,
 overlapMm:c.overlap,skinMm:m.maxSkinIntrusion,maxRootDriftMm:m.maxDrift,maxStrain:c.strain,proposed:links.length,active:engaged.length,peak:best,linksL:q.links?.map(l=>[l.id,l.strength,l.loading]),meanDrop:m.meanDrop}
}
const result={pair:[],head:[],sensitivity:[]}
const s={...cfg,patch:true,ageDays:730}
const pair=t=>D.makePairInventory(E,t,{})
const dist=(a,b)=>Math.hypot(...a.map((u,k)=>u-b[k]))
const w=pair(s)
for(const linked of [false,true]){
 const p=structuredClone(w)
 if(!linked)for(const h of p)delete h.links
 const d=5,t=p[0].rest[d].map((u,k)=>k?u:u-7)
 E.pull(p,p[0].id,d,t,s)
 const motion=p.map(h=>dist(h.rest[d],h.line[d]))
 const c=clearance(p)
 E.settle(p,s)
 const settled=p.map(h=>dist(h.rest[d],h.line[d]))
 const live=structuredClone(w)
 if(!linked)for(const h of live)delete h.links
 const dynamics=E.dynamics(live,s)
 let peak=0,late=0,overlap=0,pin=0,strain=0
 for(let i=0;i<280;i++){
   const prev=live.map(h=>h.line.map(a=>a.slice()))
   const grip=(i>=20&&i<80)?{id:live[0].id,index:d,target:t}:null
   dynamics.step(1/60,[0,0,0],[0,0,0,1],grip)
   const movement=Math.max(...live.flatMap((h,j)=>h.line.map((r,k)=>dist(r,prev[j][k]))))
   const c=clearance(live)
   overlap=Math.max(overlap,c.overlap);strain=Math.max(strain,c.strain)
   pin=Math.max(pin,...live.map(h=>dist(h.line[0],h.p)))
   peak=Math.max(peak,movement);if(i>=240)late=Math.max(late,movement)
 }
 result[linked?'coupled':'uncoupled']={motion,staticOverlap:c.overlap,settled,peak,late,overlap,pin,strain}
 console.error(linked,result[linked?'coupled':'uncoupled'])
}
for(const [i,c] of Object.entries([{joinRoots:false},{serviceDay:730},{separationDay:730},{naturalLocking:false},{cohesion:.45},{cohesion:1.7},{cycling:false}])){
 const t={...s,...c}
 result.sensitivity.push({c,metrics:snapshot(t,pair(t))})
}
for(const ageDays of dates){
 const t={...s,ageDays}
 result.pair.push(snapshot(t,pair(t)))
}
for(const ageDays of dates){
 const t={...s,ageDays,patch:false}
 const r=snapshot(t,D.makeInventory(E,t,{}))
 result.head.push(r)
 console.error('Head, day',ageDays,'transmitting pairs',r.active)
}

// Keep the same paired crown addresses, changing only the design seed.
const rows=[]
const range=(v,k)=>{const x=v.map(r=>r[k]).sort((a,b)=>a-b);return {min:x[0],median:(x[9]+x[10])/2,max:x[19]}}
for(const ageDays of dates){
 const cases=[]
 for(let seed=2026;seed<=2045;seed++){
   const s={...config.settings,ageDays,seed}
   const p=D.makePairInventory(E,s,config.edits,config.pair)
   if(p.map(t=>t.id).join('/')!=='L01.06/R01.06')throw Error('Changed root ID')
   const h=p[0].history,r=p[0].links?.[0]?.loading
   const m=E.metrics(p)
   if(![h.natural,h.loose,h.produced].every(Number.isFinite))throw Error('Invalid length')
   cases.push({seed,loose:h.loose,natural:h.natural,produced:h.produced,effective:r?.effective||0,stations:r?.stations||0,driftMm:m.maxDrift,skinIntrusionMm:m.maxSkinIntrusion})
 }
 const active=cases.filter(c=>c.stations>0).length
 const summary={ageDays,active,loose:range(cases,'loose'),natural:range(cases,'natural'),effective:range(cases,'effective'),maxDriftMm:range(cases,'driftMm').max,maxGuideSkinIntrusionMm:range(cases,'skinIntrusionMm').max}
 console.error('Seeds with load transfer, day',ageDays,active,'of',cases.length)
 rows.push({...summary,cases})
}
result.variation=rows
console.log(JSON.stringify(result,null,2))
