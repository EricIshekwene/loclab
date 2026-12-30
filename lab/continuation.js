import {frame,install,encode,advance} from './transport.js'

async function solve(before,after){
 if(typeof Worker==='undefined')return advance(before,after)
 const url=URL.createObjectURL(new Blob([document.getElementById('feedWorker').textContent],{type:'text/javascript'}))
 let job
 try{
   try{job=new Worker(url,{name:'LocLab · growth contact'})}
   catch{return advance(before,after)}
   return await new Promise((resolve,reject)=>{
     job.onerror=job.onmessageerror=e=>reject(Error(e.message||'Growth contact worker stopped'))
     job.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data)
     const buffers=[...before,...after].flatMap(row=>Object.values(row).filter(ArrayBuffer.isView).map(a=>a.buffer))
     job.postMessage({before,after},buffers)
   })
 }finally{job?.terminate();URL.revokeObjectURL(url)}
}
export const reference=(model,s,pair)=>pair.map(h=>frame(h,s,model.raw(h.id)))
export async function continueGrowth(before,model,s,pair){
 const gs=pair.map(h=>model.raw(h.id))
 const after=pair.map((h,k)=>frame(h,s,gs[k],true))
 const {positions,stats}=await solve(before,after)
 stats.errorMm=0
 for(let k=0;k<2;k++){
   const h=pair[k],g=gs[k]
   stats.errorMm=Math.max(stats.errorMm,install(g,h,s,positions[k]))
   h.feed={version:1,from:stats.from,day:stats.day,xyz:encode(positions[k])}
   model.remember(h)
 }
 return stats
}
