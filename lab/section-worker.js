import {packSections} from './storage.js'
import {makeHair} from './hair-geometry.js'
// Transfer ownership of each numeric buffer once. Preserve the shared root
// attributes used by the physical ribbon and subpixel line renderers.
self.onmessage=({data:{h,s,mode,quality,row}})=>{
 try{
  const timing={},parts=packSections(makeHair(h,s,mode,quality,row,timing))
  const attrs=[],ids=new Map(),buffers=new Set()
  function encode(a){
   if(!a)return null
   if(!ids.has(a)){
    ids.set(a,attrs.length)
    attrs.push([a.array,a.itemSize,a.normalized])
    buffers.add(a.array.buffer)
   }
   return ids.get(a)
  }
  const groups=parts.map(g=>{
   for(const v of Object.values(g.userData))if(ArrayBuffer.isView(v))buffers.add(v.buffer)
   return {index:encode(g.index),attributes:Object.entries(g.attributes).map(([k,a])=>[k,encode(a)]),userData:g.userData}
  })
  const bytes=[...buffers].reduce((n,b)=>n+b.byteLength,0)
  self.postMessage({groups,attrs,timing,bytes},[...buffers])
 }catch(e){self.postMessage({error:String(e.message||e)})}
}
