import {solveBundle} from './network.js'
self.onmessage=({data:{hairs,links,options}})=>{
 try{self.postMessage({result:solveBundle(hairs,links,options)})}
 catch(e){self.postMessage({error:e.message||'The bundle could not be solved.'})}
}
