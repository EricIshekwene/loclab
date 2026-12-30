import {mountBundle,bundlePanel} from './bundle-ui.js'
import * as T from 'three'
import {scanContacts,addScan,keyOf} from './contacts.js'
import {extractPair,pull} from './pull.js'

const style=`
#partingTrial{font-size:13px;font-variant-numeric:tabular-nums;margin:8px 0 12px;padding:0 10px;border:1px solid #cedecf;border-radius:10px;background:#f8fbf7}
#partingTrial>summary{padding:10px 0;font-weight:650}
#partingTrial p{font-size:12px;line-height:1.45;margin:6px 0 10px;color:#41594d;overflow-wrap:anywhere}
#partingTrial .row{gap:6px;flex-wrap:wrap;margin:6px 0}
#partingTrial .row>button{flex:1}
#partingTrial button{padding:6px 8px;font-size:12px}
#partingTrial button[aria-pressed=true]{background:#deecdf;color:#204e32;border-color:#8ca891}
#partingTrial select{width:100%;margin:4px 0;min-width:0;font-size:12px}
#partingTrial .partInputs{display:grid;gap:8px;grid-template-columns:1fr 1fr;font-size:12px}
#partingTrial input[type=number]{display:block;width:100%;padding:7px;margin:3px 0}
#partingTrial table{width:100%;text-align:right;font-size:12px;border-collapse:collapse}
#partingTrial th,#partingTrial td{padding:5px 0;border-bottom:1px solid var(--rule)}
#partingTrial th:first-child{text-align:left}
#partingTrial #partStatus{font-weight:600;color:#285333}
#partingTrial #partStatus[data-error=true]{color:#8d3521}
#partingTrial #partResults{border-block:1px solid #cedecf;padding:8px 0}
#partingTrial #partDetails{padding:8px 0;margin:8px 0 0}
#partingTrial #partDetails summary{font-size:12px}
@media(max-width:810px){#partingTrial input[type=number]{font-size:16px}}
`
const markup=`<style>${style}</style>
<details id="partingTrial">
  <summary>Test a strand across the part</summary>
  <p id="partScope"></p>
  <p>Scan both sections for touching or overlapping root hairs. Advance growth and scan again to compare hair IDs.</p>
  <div class="row"><button type="button" class="primary" id="partScan">Scan contacts</button><button type="button" id="partReset" hidden>Reset trial</button></div>
  <p role="status" id="partStatus"></p>
  <p id="partHistory" hidden></p>
  ${bundlePanel}
  <div id="partControls" hidden>
    <p><b>Isolated two-hair comparison</b></p>
    <label for="partPair">Contact pair</label>
    <select id="partPair"></select>
    <p id="partSite"></p>
    <div class="row">
      <button type="button" id="partFocus">Focus pair</button>
      <button type="button" id="partNext">Next pair</button>
      <button type="button" id="partHide" hidden>Hide marks</button>
    </div>
    <label for="partSide">Hair to pull</label>
    <select id="partSide"></select>
    <div class="partInputs">
      <label>Pull load<input type="number" id="partTravel" required min="0" max="0.2" step="any" value="0.04"></label>
      <label>Grip limit<input type="number" id="partLimit" required min="0" max="0.2" step="any" value="0.05"></label>
    </div>
    <p>Synthetic scales from 0 to 0.2. A grip limit of 0 uncouples the hairs. Each pull starts from the scanned pose.</p>
    <div class="row"><button type="button" class="primary" id="partPull">Pull one hair</button></div>
    <div id="partResults" hidden>
      <p id="partResponse" role="status"></p>
      <table aria-label="Motion at the marked sites in micrometres">
        <thead><tr><th scope="col">Motion · µm</th><th scope="col">No grip</th><th scope="col">Trial</th></tr></thead>
        <tbody>
          <tr><th scope="row">Along pull</th><td id="partFree"></td><td id="partLoaded"></td></tr>
          <tr><th scope="row">Neighbour</th><td id="partStill"></td><td id="partMoved"></td></tr>
        </tbody>
      </table>
      <div class="row" role="group" aria-label="Overlay pose">
        <button type="button" data-part="start">Start</button><button type="button" data-part="isolated">No grip</button>
        <button type="button" data-part="held" hidden>Before slip</button><button type="button" data-part="end">Trial</button>
      </div>
    </div>
    <p id="partLegend" hidden>Amber marks the pulled hair and blue its neighbour. Dots show the two sites. Enlarged marks show through hair.</p>
  </div>
  <div class="row"><button type="button" id="partSave" hidden>Save trial · JSON</button></div>
  <p>Simulated grip applies only to this test. The main groom stays unchanged and the part remains unresolved.</p>
  <details id="partDetails"><summary>What the test assumes</summary>
    <p>Only the two selected sections’ exposed root paths are searched. Their tapered widths are treated as round. An overlap can be a geometry error. A contact does not establish a knot or a real grip.</p>
    <p>Dates are separate poses. Repeated IDs may touch at different sites. The trial records only dates you scan. Only the optional stress test carries imposed grips. Going back or changing the pair or settings resets the history.</p>
    <p>One marked hair is pulled toward its own section. The synthetic grip holds the two sites together until the reaction exceeds the limit. On slip the neighbour springs back. The roots stay pinned and the sampled edge lengths stay fixed. This two-hair test omits the scalp, shaft supports, other contacts, X01 and motion over time.</p>
  </details>
</details>`
const um=x=>(x*1000).toFixed(1)

function unavailable({s,pair,geometry,released,changed,playing,field}){
 if(playing||changed)return 'Use a fresh growth pose before scanning. A live pull changes the displayed paths.'
 if(field)return 'Close the contact trial in Trials before scanning.'
 if(!s?.arealRoots)return 'Apply a hair preset to use individual roots.'
 if(pair?.length!==2||!pair.every(h=>h?.id)||geometry?.length!==2||!geometry.every(g=>g?.userData?.hairs))
   return 'Select a neighbouring pair and switch to Hair or Roots.'
 if(Array.isArray(released)?released.some(r=>pair.some(h=>h.id===r.owner)):released)
   return 'Regroup the released hairs in this pair under Inspect first.'
 return ''
}
export function caseKey({s,pair,edits}){
 const settings=Object.keys(s).sort().filter(k=>k!=='ageDays').map(k=>[k,s[k]])
 const owners=pair.map(h=>[h.id,h.seed,h.box,h.p,h.offset,h.r,h.history?.baseLoose??h.traits?.growth,
   h.history?.baseLength??h.L,h.history?.rate??s.rate])
 return JSON.stringify([settings,owners,edits])
}

export function mountParting({container,read,draw,content,focus,save}){
 container.innerHTML=markup
 const node=id=>container.querySelector('#part'+id)
 const panel=container.querySelector('#partingTrial'),buttons=[...container.querySelectorAll('button[data-part]')]
 const status=(msg,bad=false)=>{node('Status').textContent=msg;node('Status').dataset.error=String(bad)}
 const dates=[],runs=[]
 let signature,lastDay,pending=0,current=null,hit=null,input=null,result=null,overlay=null,selected='',pullSide='0'
 function hide(){
   if(overlay){
     for(const c of overlay.children){c.geometry.dispose();c.material.dispose()}
     content.remove(overlay)
     overlay=null
     draw()
   }
   node('Hide').hidden=node('Legend').hidden=true
   for(const b of buttons)b.setAttribute('aria-pressed','false')
 }
 function clear(){
   pending++
   bundle.clear()
   if(!current&&!overlay)return
   hide()
   current=hit=input=result=null
   node('Controls').hidden=node('Results').hidden=node('Save').hidden=node('History').hidden=true
   node('Pair').replaceChildren();node('Side').replaceChildren()
   status('Scan this pose to update the trial.')
 }
 function reset(){
   clear();bundle.reset();dates.length=runs.length=0;selected='';pullSide='0'
   signature=lastDay=undefined
   node('Reset').hidden=true
   status('')
 }
 function sync(){
   if(!panel.open&&!dates.length&&!current)return
   const state=read(),error=unavailable(state),day=state.s?.ageDays
   if(error){reset();node('Scope').textContent='';status(error);return}
   const key=caseKey(state)
   if(signature!=null&&(key!==signature||day<lastDay)){
     reset();status('History reset. Scan the new case.')
   }
   if(current&&(day!==lastDay||state.geometry.some((g,i)=>current.geometry[i]!==g||
       g.attributes.position.version!==current.versions[i])))clear()
   signature=key;lastDay=day
   node('Scope').textContent=state.pair.map(h=>h.id).join(' + ')+' · Day '+day
   if(!current&&dates.length)status('Last scan on day '+dates.at(-1).day+'. Scan this day to compare.')
   else if(!current&&node('Status').textContent&&!node('Status').textContent.includes('reset'))status('')
   return state
 }
 function inspect(){
   if(current)sync()
   if(!current)return null
   return structuredClone({version:'LocLab.Parting.1',status:'unresolved',settings:current.settings,edits:current.edits,
     units:{length:'mm',time:'days',load:'dimensionless',limit:'dimensionless'},
     bundle:bundle.inspect(),scan:current.scan,history:dates,runs,selected:hit,input,result,
     notes:'Independent snapshots of two generated root sections. Tapered segment contacts can be initial overlaps. Repeating hair IDs do not establish the same site or continuous grip. The two marked sites in a pull share displacement until a synthetic limit is exceeded. Pinned roots, fixed edge lengths and free tips. No other contacts, scalp, shaft attachments, X01 or biological calibration. All parts remain unresolved.'})
 }
 function show(which,frame=false){
   if(!sync()||!input)return
   bundle.hide();hide()
   overlay=new T.Group()
   const points=[]
   input.forEach((hair,i)=>{
     const loaded=result?.[which]?.hairs[i],path=loaded?.points??hair.points
     const color=i===Number(node('Side').value)?0xffb536:0x25dbff
     const options={color,depthWrite:false,depthTest:false,transparent:true}
     const line=path.map(p=>new T.Vector3(...p))
     const trace=new T.Line(new T.BufferGeometry().setFromPoints(line),new T.LineBasicMaterial(options))
     trace.renderOrder=940;overlay.add(trace);points.push(...path)
     const site=new T.Mesh(new T.SphereGeometry(.15,12,10),new T.MeshBasicMaterial(options))
     if(loaded)site.position.fromArray(loaded.mark)
     else site.position.copy(line[hair.edge]).lerp(line[hair.edge+1],hair.fraction)
     site.renderOrder=941;overlay.add(site)
   })
   content.add(overlay)
   node('Hide').hidden=node('Legend').hidden=false
   for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.part===which))
   if(frame)focus(points,input[Number(node('Side').value)].owner)
   draw()
 }
 function invalidate(){
   hide();result=null;node('Results').hidden=true
 }
 function choose(zoom=false){
   const state=sync()
   if(!state||!current)return
   invalidate()
   hit=current.scan.pairs[Number(node('Pair').value)]
   if(!hit)return
   try{input=extractPair(state.pair,state.geometry,hit)}
   catch(e){clear();status(e.message,true);return}
   selected=keyOf(hit)
   const side=pullSide
   node('Side').replaceChildren(...input.map((h,i)=>new Option(h.id,String(i))))
   node('Side').value=side
   const row=dates.at(-1).pairs[Number(node('Pair').value)]
   node('Site').textContent='Initial overlap '+(hit.overlapMm*1000).toFixed(2)+' µm. '+
     (row.successiveScans>1?'Same pair in '+row.successiveScans+' scans since day '+row.firstDay+'.':'')
   if(zoom)show('start',true)
 }
 function summary(){
   const {pairs,hairs}=current.scan
   const total=hairs.reduce((a,b)=>a+b,0).toLocaleString('en-US')
   const tested=new Set(runs.filter(r=>r.day===lastDay).map(r=>keyOf(r.contact)))
   const details=pairs.length?pairs.length+' contacting '+(pairs.length===1?'pair':'pairs')+
     (tested.size?' · '+tested.size+' tested on day '+lastDay+'.':'.'):
     'No sampled contacts. The part is unresolved. Try the crown pair on day 7 or 90.'
   status(total+' hairs · '+details)
 }
 function scan(){
   clear()
   const state=sync()
   if(!state)return
   const {s,pair,geometry,edits}=state
   try{
     const data=scanContacts(pair,geometry),row=addScan(dates,s.ageDays,data),count=data.pairs.length
     current={settings:{...s},edits:structuredClone(edits??{}),geometry:geometry.slice(),versions:geometry.map(g=>g.attributes.position.version),scan:data}
     node('Save').hidden=node('Reset').hidden=false
     summary();bundle.update(data)
     if(dates.length>1){
       node('History').hidden=false
       node('History').textContent='Since day '+dates.at(-2).day+' · '+row.repeated+' pairs seen again · '+
         (count-row.repeated)+' new · '+row.absent+' no longer seen.'
     }
     if(!count)return
     node('Controls').hidden=false
     node('Next').disabled=count===1
     const list=node('Pair')
     list.replaceChildren(...data.pairs.map((h,i)=>new Option(h.a+' × '+h.b+(row.pairs[i].successiveScans>1?' · seen again':''),String(i))))
     const idx=data.pairs.findIndex(h=>keyOf(h)===selected)
     if(idx>=0)list.value=String(idx)
     else if(selected&&dates.length>1)node('History').textContent+=' The previous pair is absent. Showing another.'
     choose()
   }catch(e){clear();status(e.message,true)}
 }
 const bundle=mountBundle({container,content,draw,focus,read:()=>current?sync():null,hidePair:hide})
 panel.ontoggle=()=>{if(panel.open)sync();else{hide();bundle.hide()}}
 const tab=container.closest?.('#time')
 if(tab)new MutationObserver(()=>{
   if(tab.hidden){hide();bundle.hide()}
   else if(panel.open)sync()
 }).observe(tab,{attributeFilter:['hidden']})
 node('Scan').onclick=()=>{
   const id=++pending
   status('Checking tapered paths…')
   setTimeout(()=>{if(id===pending&&panel.open)scan()},0)
 }
 node('Reset').onclick=()=>{reset();sync()}
 node('Pair').onchange=()=>choose(true)
 node('Next').onclick=()=>{
   if(!sync()||!current?.scan.pairs.length)return
   const menu=node('Pair')
   menu.selectedIndex=(menu.selectedIndex+1)%menu.options.length
   choose(true)
 }
 node('Focus').onclick=()=>show('start',true)
 node('Hide').onclick=hide
 node('Travel').oninput=node('Limit').oninput=invalidate
 node('Side').onchange=()=>{pullSide=node('Side').value;invalidate()}
 node('Pull').onclick=()=>{
   if(!sync()||!input||!node('Travel').reportValidity()||!node('Limit').reportValidity())return
   invalidate()
   try{
     const side=Number(node('Side').value),load=node('Travel').valueAsNumber,limit=node('Limit').valueAsNumber
     result=pull(input,{side,load,limit})
     const {state,isolated,held,end,resistanceMm}=result
     runs.push({day:lastDay,contact:hit,side,load,limit,state,status:'unresolved',resistanceMm,
       heldLoad:held.load,heldReaction:held.reactionMagnitude,heldNeighbourMm:held.neighbourMotionMm,
       isolatedMm:isolated.driverAlongPullMm,alongPullMm:end.driverAlongPullMm,neighbourMm:end.neighbourMotionMm})
     summary()
     node('Results').hidden=false
     const labels={held:'Imposed grip held. Travel change from no grip '+um(-resistanceMm)+' µm.',
       slipped:'Imposed grip slipped at load '+held.load.toFixed(4)+'. The neighbour moved '+um(held.neighbourMotionMm)+' µm before returning.',
       off:'Grip off. This run matches the control.',idle:'Zero load. Both hairs stayed at rest.'}
     node('Response').textContent=labels[state]+' Part unresolved.'
     node('Free').textContent=um(isolated.driverAlongPullMm)
     node('Loaded').textContent=um(end.driverAlongPullMm)
     node('Still').textContent=um(isolated.neighbourMotionMm)
     node('Moved').textContent=um(end.neighbourMotionMm)
     buttons.find(b=>b.dataset.part==='held').hidden=state!=='slipped'
     show('end',true)
   }catch(e){status(e.message,true)}
 }
 for(const b of buttons)b.onclick=()=>show(b.dataset.part)
 node('Save').onclick=()=>{
   const data=inspect()
   if(data)save('LocLab-Parting-'+data.settings.seed+'-day'+lastDay,data)
 }
 return {sync,clear,inspect}
}
