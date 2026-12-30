import {packSections} from './storage.js'
import * as T from 'three'
import {makeHair} from './hair-geometry.js'
const pool=[],pending=new Map()
let url=null,noWorker=false,idle=0
function decode({groups,attrs}){
 const a=attrs.map(v=>new T.BufferAttribute(...v))
 return groups.map(({attributes,index,userData})=>{
  const g=new T.BufferGeometry()
  for(const [key,j] of attributes)g.setAttribute(key,a[j])
  if(index!=null)g.setIndex(a[index])
  g.userData=userData
  return g
 })
}
function retire(){
 for(const w of pool){
  pending.get(w)?.()
  w.terminate()
 }
 pool.length=0
 if(url)URL.revokeObjectURL(url)
 url=null
}
function worker(i){
 if(!url)url=URL.createObjectURL(new Blob([document.getElementById('sectionWorker').textContent],{type:'text/javascript'}))
 return pool[i]??=new Worker(url,{name:'LocLab section '+(i+1)})
}
function send(w,input){
 return new Promise((resolve,reject)=>{
  const end=()=>{clearTimeout(timer);pending.delete(w);w.onmessage=w.onerror=w.onmessageerror=null}
  const timer=setTimeout(()=>{end();reject(Error('Geometry worker timed out'))},45000)
  w.onmessage=e=>{end();resolve(e.data)}
  w.onerror=w.onmessageerror=e=>{e.preventDefault();end();reject(Error('Geometry worker unavailable'))}
  pending.set(w,()=>{end();reject(Error('Geometry build cancelled'))})
  try{w.postMessage(input)}catch(error){end();reject(error)}
 })
}
const yieldTask=()=>new Promise(r=>setTimeout(r,0))
export async function buildSections(jobs,progress,stats,stage){
 clearTimeout(idle)
 const count=Math.min(jobs.length,Math.max(1,Math.min(6,(navigator.hardwareConcurrency||4)-1)))
 stats.workers=noWorker?0:count
 let next=0,done=0,stop=false
 async function process(i){
  while(!stop&&next<jobs.length){
   const j=jobs[next++],{h,s,mode,quality,row}=j
   let files,parts,timing={}
   if(!noWorker){
    try{files=await send(worker(i),{h:{...h,_mat:h._mat,_start:h._start},s,mode,quality,row})}
    catch{if(stop)return;noWorker=true;stats.fallback=true}
    if(stop)return
   }
   if(files){
    if(files.error)throw Error(files.error)
    parts=decode(files)
    timing=files.timing
    stats.bytes=(stats.bytes||0)+files.bytes
   }else{
    // Some private-file viewers restrict blob workers. Give the browser
    // time to paint between sections, keeping the identical generator.
    await yieldTask()
    if(stop)return
    parts=packSections(makeHair(h,s,mode,quality,row,timing))
   }
   for(const [k,ms] of Object.entries(timing))stats[k]=(stats[k]||0)+ms
   j.parts=parts
   stage?.(parts,stats)
   progress(++done,jobs.length)
  }
 }
 try{await Promise.all(Array.from({length:count},(_,i)=>process(i)))}
 catch(e){
   stop=true;retire()
   for(const j of jobs)for(const g of j.parts||[])g.dispose()
   throw e
 }
 finally{idle=setTimeout(retire,45000)}
}
