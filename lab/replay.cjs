// Reproduce the solver inputs captured from one Play interval.
const fs=require('node:fs'),assert=require('node:assert/strict')
const m=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
if(m.format==='LocLab.Motion.4'){
 // Recordings with the living scalp are played by the whole simulator.
 const {status}=require('node:child_process').spawnSync(process.execPath,[require('node:path').join(__dirname,'replay.mjs'),process.argv[2]],{stdio:'inherit'})
 process.exit(status??1)
}
require(m.format==='LocLab.Motion.3'?'../sim-engine.js':'./previous-engine.cjs')
assert(['LocLab.Motion.1','LocLab.Motion.2','LocLab.Motion.3'].includes(m.format))
const probes=m.start.probes, owners=m.start.pair.map(id=>m.start.strands.find(x=>x.id===id))
const {advance,validateProbes}=probes?require('./probes.js'):{}
const current=m.format!=='LocLab.Motion.1'
if(current){
 assert(probes&&validateProbes(probes,owners))
 assert.deepEqual(m.end.pair,m.start.pair)
 assert.deepEqual(m.start.strands.map(s=>s.id),m.end.strands.map(s=>s.id))
 assert(validateProbes(m.end.probes,m.end.pair.map(id=>m.end.strands.find(s=>s.id===id))))
 assert.deepEqual([m.end.head.position,m.end.head.quaternion],m.frames.at(-1).slice(0,2))
 assert.equal(m.end.ticks,m.start.ticks+m.frames.length)
}
assert(m.frames.length>0&&m.frames.length<=2700&&m.dt===1/90)
let {strands,settings,head}=m.start
const released=m.start.released??[],expected=m.end.released??[]
assert(Array.isArray(released)&&Array.isArray(expected)&&released.length<=32)
assert.deepEqual(released.map(a=>a.id),expected.map(a=>a.id))
assert.equal(new Set(released.map(a=>a.id)).size,released.length)
const {advanceReleased}=released.length?require('./filament-motion.js'):{}
const {validateFilament}=released.length?require('./filament.js'):{}
for(const [i,r] of released.entries()){
 const end=expected[i]
 for(const key of ['owner','serial','diameterMm','material','rate','paused'])assert.equal(r[key],end[key])
 for(const key of ['rest','normal','lengths','looseMm','diameterMm','effectiveFlexure'])assert.deepEqual(r.state[key],end.state[key])
 assert(validateFilament(r.state)&&validateFilament(end.state))
}
const d=LabEngine.dynamics(strands,settings)
d.reset(head.position,head.quaternion,true)
for(let [p,q,g,gravity,stiffness,damping,density,probeGrab,hairGrab] of m.frames){
 Object.assign(settings,{gravity,stiffness,damping,density})
 d.step(m.dt,p,q,g)
 if(probes)advance(probes,owners,{position:p,quaternion:q},gravity,probeGrab,m.dt)
 if(hairGrab){
  const match=released.find(a=>a.id===hairGrab.id)
  assert(match&&strands.some(h=>h.id===match.owner))
  assert(Number.isInteger(hairGrab.index)&&hairGrab.index>0&&hairGrab.index<match.state.line.length)
  assert(Array.isArray(hairGrab.target)&&hairGrab.target.length===3&&hairGrab.target.every(Number.isFinite))
 }
 if(released.length)advanceReleased(released,strands,{position:p,quaternion:q},gravity,hairGrab,m.dt)
}
d.checkpoint();let worst=0,tipError=0,speedError=0
for(let s of strands){
 let h=m.end.strands.find(h=>h.id===s.id)
 assert(h&&s.line.length===h.line.length)
 if(current){assert.equal(h.velocity.length,s.velocity.length);assert.deepEqual(h.rest,s.rest)}
 if(h.velocity) speedError=Math.max(speedError,...s.velocity.map((a,i)=>Math.abs(a-h.velocity[i])))
 for(let [i,p] of s.line.entries())worst=Math.max(worst,Math.hypot(...p.map((n,k)=>n-h.line[i][k])))
}
if(probes)for(let [j,f] of probes.entries()){
 const x=m.end.probes[j]
 assert.deepEqual(f.frame,x.frame)
 speedError=Math.max(speedError,...f.velocity.flat().map((a,i)=>Math.abs(a-x.velocity.flat()[i])))
 for(let [i,p] of f.line.entries())
 tipError=Math.max(tipError,Math.hypot(...p.map((n,k)=>n-m.end.probes[j].line[i][k])))
}
let hairError=0,hairSpeedError=0
for(const [i,{state}] of released.entries()){
 const end=expected[i].state
 assert(validateFilament(state))
 assert.deepEqual(state.frame,end.frame)
 for(const [j,p] of state.line.entries()){
  hairError=Math.max(hairError,Math.hypot(...p.map((x,k)=>x-end.line[j][k])))
  hairSpeedError=Math.max(hairSpeedError,Math.hypot(...state.velocity[j].map((x,k)=>x-end.velocity[j][k])))
 }
}
assert(hairError<.001&&hairSpeedError<.001)
assert(tipError<.001&&speedError<.001)
console.log(JSON.stringify({...(released.length?{released:released.length,releasedDifference_mm:hairError,releasedSpeedDifference_mm_s:hairSpeedError}:{}),probeDifference_mm:tipError,speedDifference_mm_s:speedError,ticks:m.frames.length,maxDifference_mm:worst,metrics:LabEngine.metrics(strands)},null,2))
assert(worst<.001)
