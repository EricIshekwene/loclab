import {footprint} from './follicles.js'

export function resolution(h,s){
 const extent=(h.traits?.growth??s.growth)+(s.coherentRoots&&s.wearDays?(h.history?.bound||0):0)
 const base=s.patch||s.arealRoots&&!s.legacyHeadRecord?104:39
 const live=h.history?.maxLive||0
 // Resolve the inherited contour as well as the new turns. Sparse
 // sampling causes the bend limiter to inflate a peri-root loop just to
 // recover arc length. The short turns need about four samples/mm while
 // the longer, carried turns can use the material floor below.
 const turns=s.naturalLocking&&s.coherentRoots&&s.cohesion>0&&s.arealRoots?Math.min((live+26)*3.8,104+2.15*live):0
 return Math.ceil(Math.max(base*Math.max(1,extent/17),live*2.65,turns))
}
export function capacity(rows,s){
 let points=0,largest=0
 for(const h of rows){
   const count=footprint(h,s).hairs*(resolution(h,s)+1)
   points+=count;largest=Math.max(largest,count)
 }
 return {points,largest}
}
export function chooseSize(cost,canCrop){
 const mount=document.getElementById('largeMount')
 if(!mount.childElementCount)mount.innerHTML=`<dialog id="largeBuild" aria-labelledby="largeTitle">
   <h2 id="largeTitle">Choose how to inspect this growth</h2>
   <p id="largeText"></p>
   <p>All options keep the same day, lengths and follicle settings. Guides show the support paths only. Return to Hair for individual fibres.</p>
   <button id="largeCrop" class="primary">Inspect the selected pair</button>
   <button id="largeGuides">Show guides</button>
   <button id="largeFull">Render all fibres</button>
 </dialog>`
 const dialog=document.getElementById('largeBuild')
 const $=id=>dialog.querySelector('#'+id)
 const {points,largest}=cost
 const limit=largest>60000000
 $('largeText').textContent=points.toLocaleString()+' root points. Packed roots alone need about '+(points*47/1e9).toFixed(1)+' GB. The browser needs additional memory to build and display them.'+
   (limit?' One section exceeds the array limit.':' Rendering all fibres may exhaust memory.')+
   (points>42000000?' The contact trial also exceeds its memory budget.':'')
 $('largeFull').hidden=limit
 $('largeCrop').hidden=!canCrop
 return new Promise(resolve=>{
   const finish=value=>{dialog.close();resolve(value)}
   $('largeFull').onclick=()=>finish('all')
   $('largeGuides').onclick=()=>finish('guide')
   $('largeCrop').onclick=()=>finish('patch')
   dialog.oncancel=e=>{e.preventDefault();finish('guide')}
   dialog.showModal()
 })
}
