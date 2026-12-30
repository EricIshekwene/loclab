import * as T from 'three'
import {seedGrips,trackGrips,component,site} from './bridges.js'

export const bundlePanel=`
<details id="bundleTrial">
 <summary>Stress test a stuck bundle</summary>
 <p>For an extreme test, impose one grip per touching pair in this scan. Each grip ties two material sites together with a spring. This assumes they stick.</p>
 <div class="row">
  <button type="button" id="bundleSeed">Impose scan grips</button>
  <button type="button" id="bundleReset" hidden>Clear grips</button>
 </div>
 <p id="bundleStatus" role="status"></p>
 <div id="bundleWork" hidden>
  <p>Advance the duration and scan again to carry surviving grips forward. New contacts stay unbound. Slips and manual releases persist until reset.</p>
  <label for="bundleHair">Pull one hair by its exposed end</label>
  <select id="bundleHair"></select>
  <label for="bundleLink">Gripped neighbour</label>
  <select id="bundleLink"></select>
  <div class="partInputs">
   <label>Pull load<input type="number" id="bundleLoad" min="0" max=".2" step="any" required value=".04"></label>
   <label>Slip limit<input type="number" id="bundleLimit" min="0" max=".2" step="any" required value=".05"></label>
  </div>
  <div class="row"><button type="button" id="bundlePull" class="primary">Pull in bundle</button><button type="button" id="bundleRelax">Remove load</button></div>
  <div class="row"><button type="button" id="bundleDrop">Release one grip</button><button type="button" id="bundleFocus">Focus group</button></div>
 </div>
 <p id="bundleMotion" hidden></p>
 <div class="row"><button type="button" id="bundleHide" hidden>Hide bundle marks</button></div>
 <p>Amber marks the selected hair. Blue marks hairs linked to it. The marks show the test pose over the unchanged model. Pores stay pinned. All tips in the test are free of shaft support. Loads and the slip limit use synthetic units.</p>
 <p>The test carries sites by produced length between scans. Grips leave the test when a site moves beyond the displayed root or the strand sheds. There is no collision pass between dates. Changing the case, going back in time or leaving the page clears the test. Save trial data before leaving.</p>
</details>`

export function mountBundle({container,content,draw,focus,read,hidePair}){
 const el=id=>container.querySelector('#bundle'+id)
 const panel=el('Trial'),menu=el('Hair'),near=el('Link')
 let grips=[],history=[],original=[],overlay,frame,job,sourceDay,day,scan,revision=0
 const status=(text,bad=false)=>{el('Status').textContent=text;el('Status').style.color=bad?'#922d24':''}
 function hide(){
   if(overlay){
     for(const c of overlay.children){c.geometry.dispose();c.material.dispose()}
     content.remove(overlay);overlay=null;draw()
   }
   el('Hide').hidden=true
 }
 function stop(){
   revision++
   if(job){job.terminate();job=null}
   el('Work').inert=false
 }
 function clear(){
   stop();hide();scan=frame=null
   el('Work').hidden=el('Motion').hidden=true
   el('Seed').disabled=true
   if(history.length)status('Scan again to follow the bundle.')
 }
 function reset(){
   const old=scan
   clear();history=[];grips=[];original=[];sourceDay=day=undefined
   el('Reset').hidden=true;scan=old
   el('Seed').disabled=!scan?.pairs.length;status('')
 }
 function inspect(){
   if(!history.length)return null
   return {status:'unresolved',sourceDay,initial:original,active:grips.map(x=>x.id),history,frame,
    method:'Imposed compliant grip per initially touching pair. Material arc is advanced by individual production between scans. Free tips, pinned pores. New contacts do not bind. No collision detection in between scans. No part clearance inferred.'}
 }
 function show(zoom=false,which=menu.value){
   hide()
   if(!panel.open||!frame||!which)return
   hidePair()
   const {result,links}=frame
   const nodes=component(links,which)
   const lines=new Map(result.hairs.map(h=>[h.id,h.points]))
   const points=[]
   overlay=new T.Group()
   for(const id of nodes){
     const pts=lines.get(id)
     if(!pts)continue
     const geom=new T.BufferGeometry().setFromPoints(pts.map(p=>new T.Vector3(...p)))
     const mesh=new T.Line(geom,new T.LineBasicMaterial({color:id===which?0xffad29:0x00c6ff,depthTest:false,depthWrite:false,transparent:true}))
     mesh.renderOrder=id===which?944:943
     overlay.add(mesh);points.push(...pts)
   }
   const link=links.find(l=>l.id===near.value)
   if(link){
     for(const p of [site(lines.get(link.a),link.edgeA,link.alpha),site(lines.get(link.b),link.edgeB,link.beta)]){
       const dot=new T.Mesh(new T.SphereGeometry(.115,10,10),new T.MeshBasicMaterial({color:0xff5533,transparent:true,depthTest:false,depthWrite:false}))
       dot.position.fromArray(p);dot.renderOrder=945;overlay.add(dot)
     }
   }
   content.add(overlay);el('Hide').hidden=false;draw()
   if(zoom&&points.length)focus(points,which.split('/')[0])
 }
 function neighbors(){
   const current=near.value
   const choices=grips.filter(x=>x.a===menu.value||x.b===menu.value)
   near.replaceChildren(...choices.map(g=>new Option(g.a===menu.value?g.b:g.a,g.id)))
   if(choices.some(c=>c.id===current))near.value=current
 }
 function controls(want){
   const counts=new Map()
   for(const g of grips)for(const id of [g.a,g.b])counts.set(id,(counts.get(id)||0)+1)
   const ids=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)||a.localeCompare(b))
   menu.replaceChildren(...ids.map(id=>new Option(id+' · '+counts.get(id)+(counts.get(id)===1?' grip':' grips'),id)))
   if(counts.has(want))menu.value=want
   neighbors()
   el('Work').hidden=!grips.length
   el('Reset').hidden=false;el('Seed').disabled=true
 }
 function run(action){
   if(!scan||job)return
   const state=read()
   if(!state||!el('Limit').reportValidity()||!el('Load').reportValidity())return
   const start=performance.now(),token=++revision
   function fail(message){
     stop()
     status(message+' No grips changed. Retry or clear the test.',true)
     el('Seed').disabled=!!history.length||!scan.pairs.length
     el('Reset').hidden=!history.length
   }
   try{
     const today=state.s.ageDays
     const first=action==='impose'
     const dropped=action==='release'?near.value:null
     const initial=first?seedGrips(state,scan):grips
     const remaining=initial.filter(l=>l.id!==dropped)
     const {hairs,links,departed,shed}=trackGrips(state,remaining)
     const driver=action==='pull'?menu.value:null,chosen=menu.value
     const [a,b]=state.pair
     const axis=new T.Vector3(...a.p).sub(new T.Vector3(...b.p)).normalize()
     if(driver?.startsWith(b.id+'/'))axis.negate()
     const options={driver,axis:driver?axis.toArray():null,load:driver?el('Load').valueAsNumber:0,limit:el('Limit').valueAsNumber}
     el('Seed').disabled=true;el('Work').inert=true;el('Reset').hidden=false
     status('Solving '+links.length+' grips…')
     function finish(result){
       if(token!==revision)return
       stop();hide()
       if(first){sourceDay=today;original=initial}
       day=today
       const gone=new Set([...departed,...result.slipped])
       grips=remaining.filter(g=>!gone.has(g.id))
       const row={day,action,dropped,departed,shed,...options,slipped:result.slipped,remaining:grips.length,
          maxEdgeErrorMm:result.maxEdgeErrorMm,maxPinDriftMm:result.maxPinDriftMm,residual:result.residual,
          iterations:result.iterations,ms:performance.now()-start,status:'unresolved'}
       history.push(row)
       frame={day,links,result,options}
       controls(chosen)
       status('Day '+day+' · '+grips.length+' of '+original.length+' grips remain. This step had '+result.slipped.length+' slips, '+shed.length+' shed grips and '+(departed.length-shed.length)+' outside the root. Part unresolved.')
       el('Motion').hidden=!driver
       if(driver){
         const componentIDs=component(links,driver)
         const neighbors=result.hairs.filter(h=>h.id!==driver&&componentIDs.has(h.id))
         const travel=result.hairs.find(h=>h.id===driver)?.tipMotionMm
         const largest=neighbors.reduce((n,h)=>Math.max(n,h.tipMotionMm),0)
         el('Motion').textContent='Last pull · '+driver+' · '+(travel*1000).toFixed(1)+' µm at the tip. Largest other tip displacement in this group was '+(1000*largest).toFixed(1)+' µm. Both include any growth preload.'
       }
       if(grips.length||driver)show(false,driver||menu.value)
     }
     if(!links.length){
       finish({hairs:[],links:[],slipped:[],maxEdgeErrorMm:0,maxPinDriftMm:0,residual:0,iterations:0,status:'unresolved'})
       return
     }
     const uri=URL.createObjectURL(new Blob([document.getElementById('bundleWorker').textContent],{type:'text/javascript'}))
     try{job=new Worker(uri,{name:'LocLab bundle'})}finally{URL.revokeObjectURL(uri)}
     job.onmessage=e=>{if(token===revision){if(e.data.error)fail(e.data.error);else finish(e.data.result)}}
     job.onerror=job.onmessageerror=e=>{e.preventDefault();if(token===revision)fail('Bundle worker failed.')}
     job.postMessage({hairs,links,options})
   }catch(e){fail(e.message)}
 }
 function update(next){
   scan=next
   if(history.length&&grips.length){run('scan');return}
   el('Seed').disabled=!next.pairs.length||!!history.length
   status(history.length?'No surviving grips. The part is still unresolved.':next.pairs.length?next.pairs.length+' candidate grips.':'No candidates in this scan.')
 }
 el('Seed').onclick=()=>run('impose')
 el('Reset').onclick=reset
 el('Relax').onclick=()=>run('relax')
 el('Pull').onclick=()=>run('pull')
 el('Drop').onclick=()=>run('release')
 el('Focus').onclick=()=>show(true)
 el('Hide').onclick=hide
 menu.onchange=()=>{neighbors();show()}
 near.onchange=()=>show()
 panel.ontoggle=()=>{if(!panel.open)hide()}
 clear()
 return {update,clear,reset,hide,inspect}
}
