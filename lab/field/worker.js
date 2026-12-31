import {field,trial} from './kernel.js'
import {useHead} from './mesh.js'
let sim
onmessage=async({data:m})=>{
 try{
  if(m.type==='start'){
   if(m.head)useHead(m.head)
   sim=await field(m.wasm,m.sections,m.settings,m.pair)
   postMessage({type:'request',index:0});return
  }
  if(m.type==='section'){
   sim.load(m.index,m.values)
   if(m.index+1<sim.cells.length){postMessage({type:'request',index:m.index+1});return}
   const result=trial(sim,m.config,(text,done,total)=>postMessage({type:'progress',text,done,total}),(phase,arrays)=>postMessage({type:'pose',phase,arrays},arrays.map(a=>a.buffer)))
   const positions=sim.cells.map((_,k)=>sim.positions(k))
   postMessage({type:'done',result,positions},positions.map(a=>a.buffer))
  }
 }catch(error){postMessage({type:'failure',text:error.message||'Worker error'})}
}
