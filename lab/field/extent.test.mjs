// Run with node --test lab/field/extent.test.mjs. Only scalp planes are mocked.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {field} from './kernel.js'

const wasm=await readFile(new URL('./field.wasm',import.meta.url))
async function simulation(strands){
 const sections=strands.map((_,id)=>({id,hairs:1,N:1,n:2}))
 const sim=await field(wasm,sections,{},[0,1],{mock:true})
 strands.forEach(({x,r=1/32,free=0},k)=>sim.load(k,{x,r:[r,r],free:[free]}))
 sim.setup()
 return sim
}

// Binary fractions keep the same separations in Float32 after translation.
// Three crossings overlap, clear by 0.977 µm and clear by 1.221 µm respectively.
function cluster(X,Y,Z){
 const strands=[]
 for(const [i,gap] of [-1/32,4/4096,5/4096].entries()){
  const x=X+8*i,z=Z+1/16+gap
  strands.push({x:[x-2,Y,Z,x+2,Y,Z]},{x:[x,Y-2,z,x,Y+2,z]})
 }
 strands.push({x:[X,Y,Z,X,Y,Z],r:0})
 return strands
}

test('moving a cluster beyond the old field leaves the exact witnesses unchanged',async()=>{
 const reference=(await simulation(cluster(0,0,0))).measure()
 assert.equal(reference.metrics.recorded,2)
 assert.equal(reference.metrics.zeroRestLengthHairs,1)
 assert.deepEqual([...reference.pairs.values()].map(p=>[p.alpha,p.beta,p.gapMm]),
                  [[.5,.5,-1/32],[.5,.5,4/4096]])
 for(const origin of [[256,-512,300],[-1536,1024,-1792]]){
  const sim=await simulation(cluster(...origin))
  assert.deepEqual(sim.measure(),reference)
  sim.step([0,0,0],0,.32)
  assert.deepEqual(sim.measure(),reference)
 }
})

test('fitting a large span on all axes keeps contacts at both extremes',async()=>{
 const sim=await simulation([...cluster(-800,400,-512),...cluster(512,-700,800)])
 const result=sim.measure()
 assert.equal(result.metrics.contacts,4)
 assert.equal(result.metrics.recorded,4)
 assert.equal(result.metrics.zeroRestLengthHairs,2)
 assert.deepEqual([...result.pairs.values()].map(p=>p.gapMm).sort((a,b)=>a-b),
                  [-1/32,-1/32,4/4096,4/4096])
})

test('a moving tip can cross the original boundary between contact passes',async()=>{
 const x=245.72
 const sim=await simulation([
  {x:[x,0,0,x,2,0],free:1},
  {x:[x,2,.063,x,3,.063]}
 ])
 assert.ok(sim.positions(0)[3]+1/32<245.76)
 assert.equal(sim.measure().metrics.contacts,1)
 for(let i=0;i<6;i++)sim.step([9.81,0,0],0,.32)
 assert.ok(sim.positions(0)[3]+1/32>245.76)
 assert.equal(sim.measure().metrics.contacts,0)
})

test('an entirely empty field advances without phantom contacts',async()=>{
 const pore={x:[1000,-1500,0,1000,-1500,0],r:0,free:1}
 const sim=await simulation([pore,pore])
 sim.step([0,0,-9.81],.1,.32)
 const {metrics}=sim.measure()
 assert.equal(metrics.contacts,0)
 assert.equal(metrics.zeroRestLengthHairs,2)
 assert.equal(metrics.maxShiftMm,0)
})

test('invalid positions and inconsistent pore radii still fail',async()=>{
 for(const x of [[NaN,0,0,0,0,1],[0,0,0,0,0,Infinity],[0,0,0,0,0,0]]){
  await assert.rejects(simulation([{x}]),/Nonfinite geometry or invalid radius/)
 }
 await assert.rejects(simulation([{x:[0,0,0,0,0,1],r:0}]),/Nonfinite geometry or invalid radius/)
})
