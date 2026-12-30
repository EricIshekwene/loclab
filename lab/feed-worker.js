import {advance} from './transport.js'
self.onmessage=({data:{before,after}})=>{
 try{
   const out=advance(before,after)
   self.postMessage(out,out.positions.map(x=>x.buffer))
 }catch(e){self.postMessage({error:e.message})}
}
