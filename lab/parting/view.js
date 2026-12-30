import {mountBundle,bundlePanel} from './bundle-ui.js'
import * as T from 'three'
import {addScan,keyOf} from './contacts.js'
import {scanMaterial,materialPaths} from './material.js'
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
  <summary>Scan contacts across the part</summary>
  <p id="partScope"></p>
  <p>Scan both sections for touching or overlapping root hairs. Advance growth and scan again to follow the same material sites.</p>
  <div class="row"><button type="button" class="primary" id="partScan">Scan contacts</button><button type="button" id="partReset" hidden>Reset trial</button></div>
  <p role="status" id="partStatus"></p>
  <p id="partHistory" hidden></p>
  <div id="partMaterial" hidden>
    <b>Tracked contact sites</b>
    <p id="partCounts" role="status"></p>
    <div class="partInputs">
      <label>Site number<input id="partIndex" type="number" min="1" step="1" value="1" required></label>
      <label>Browse<select id="partFilter">
        <option value="">All sites</option><option value="apart">Apart</option>
        <option value="touching">Touching</option><option value="outside">Outside root</option><option value="shed">Shed</option>
      </select></label>
    </div>
    <p id="partRecord" role="status"></p>
    <div class="row">
      <button type="button" id="partSiteFocus">Focus site</button>
      <button type="button" id="partSiteNext">Next site</button>
      <button type="button" id="partSiteHide" hidden>Hide marks</button>
    </div>
    <p>Amber marks the first hair and blue the second. Dots follow the original sites. One contact can leave several marks. A gap or shed hair leaves the part unresolved.</p>
  </div>
  ${bundlePanel}
  <div id="partControls" hidden>
    <p><b>Isolated two-hair comparison</b></p>
    <label for="partPair">Contact pair</label>
    <select id="partPair"></select>
    <p id="partSite"></p>
    <div class="row">
      <button type="button" id="partFocus">Focus pair</button>
      <button type="button" id="partNext">Next pair</button>
      <button type="button" id="partTrack">Track this site</button>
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
    <p>The pore-pair comparison uses the previous scanned day. Material sites include each scan, even on the same day. Each site moves along its hair by the length produced since contact. Replacement hairs never inherit old sites. Retwist and separation edits keep the observations. Going before the last scan, changing the pair or other settings, or leaving this page resets the history. Save trial data first.</p>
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
 const settings=Object.keys(s).sort().filter(k=>!['ageDays','serviceDay','separationDay','capture'].includes(k)).map(k=>[k,s[k]])
 const owners=pair.map(h=>{
   const start=h._start??h
   return [h.id,h.seed,h.box,h.p,h.offset,h.r,start.history?.baseLoose??start.traits?.growth,
     start.history?.baseLength??start.L,start.history?.rate??s.rate]
 })
 return JSON.stringify([settings,owners,edits])
}

export function mountParting({container,read,draw,content,focus,save}){
 container.innerHTML=markup
 const node=id=>container.querySelector('#part'+id)
 const panel=container.querySelector('#partingTrial'),buttons=[...container.querySelectorAll('button[data-part]')]
 const status=(msg,bad=false)=>{node('Status').textContent=msg;node('Status').dataset.error=String(bad)}
 const dates=[],runs=[]
 let material=null,siteId=null
 let signature,lastDay,pending=0,current=null,hit=null,input=null,result=null,overlay=null,selected='',pullSide='0'
 function hide(){
   if(overlay){
     for(const c of overlay.children){c.geometry.dispose();c.material.dispose()}
     content.remove(overlay)
     overlay=null
     draw()
   }
   node('SiteHide').hidden=node('Hide').hidden=node('Legend').hidden=true
   for(const b of buttons)b.setAttribute('aria-pressed','false')
 }
 function clear(){
   pending++
   bundle.clear()
   if(!current&&!overlay)return
   hide()
   current=hit=input=result=null
   node('Material').hidden=node('Controls').hidden=node('Results').hidden=node('Save').hidden=node('History').hidden=true
   node('Pair').replaceChildren();node('Side').replaceChildren()
   status('Scan this pose to update the trial.')
 }
 function reset(){
   clear();bundle.reset();dates.length=runs.length=0;selected='';pullSide='0'
   material=siteId=null;node('Filter').value=''
   signature=lastDay=undefined
   node('Reset').hidden=true
   status('')
 }
 function sync(){
   if(!panel.open&&!dates.length&&!current)return
   const state=read(),error=unavailable(state),day=state.s?.ageDays
   if(error){clear();node('Scope').textContent='';status(error);return}
   const key=caseKey(state)
   if(signature!=null&&(key!==signature||day<dates.at(-1)?.day)){
     reset();status('History reset. Scan the new case.')
   }
   if(current&&(day!==lastDay||['serviceDay','separationDay','capture'].some(k=>state.s[k]!==current.settings[k])||state.geometry.some((g,i)=>current.geometry[i]!==g||
       g.attributes.position.version!==current.versions[i])))clear()
   signature=key;lastDay=day
   node('Scope').textContent=state.pair.map(h=>h.id).join(' + ')+' · Day '+day
   if(!current&&dates.length)status('Last scan on day '+dates.at(-1).day+' · '+material.sites.length+' sites saved. Scan this day to compare.')
   else if(!current&&node('Status').textContent&&!node('Status').textContent.includes('reset'))status('')
   return state
 }
 function inspect(){
   if(current)sync()
   if(!current)return null
   return structuredClone({version:'LocLab.Parting.1',status:'unresolved',settings:current.settings,edits:current.edits,
     units:{length:'mm',time:'days',load:'dimensionless',limit:'dimensionless'},
     bundle:bundle.inspect(),scan:current.scan,material:{...material,selected:siteId},history:dates,runs,selected:hit,input,result,
     notes:'Scans of two generated root sections. Tapered segment contacts can be initial overlaps. Repeated IDs in the pair history identify pores. Material records follow individual sites and distinguish generations. The two marked sites in a pull share displacement until a synthetic limit is exceeded. Pinned roots, fixed edge lengths and free tips. No other contacts, scalp, shaft attachments, X01 or biological calibration. All parts remain unresolved.'})
 }
 function highlight(paths,owner,frame){
   bundle.hide();hide()
   if(!paths.length)return
   overlay=new T.Group()
   const points=[]
   for(const {points:path,side,at} of paths){
     const options={color:side?0x25dbff:0xffb536,depthWrite:false,depthTest:false,transparent:true}
     const line=path.map(p=>new T.Vector3(...p))
     const trace=new T.Line(new T.BufferGeometry().setFromPoints(line),new T.LineBasicMaterial(options))
     trace.renderOrder=940;overlay.add(trace);points.push(...path)
     if(!at)continue
     const site=new T.Mesh(new T.SphereGeometry(.15,12,10),new T.MeshBasicMaterial(options))
     site.position.fromArray(at)
     site.renderOrder=941;overlay.add(site)
   }
   content.add(overlay)
   if(frame)focus(points,owner)
   draw()
 }
 function show(which,frame=false){
   if(!sync()||!input)return
   const side=Number(node('Side').value)
   const paths=input.map((hair,i)=>{
     const loaded=result?.[which]?.hairs[i],points=loaded?.points??hair.points
     const at=loaded?.mark??new T.Vector3(...points[hair.edge]).lerp(new T.Vector3(...points[hair.edge+1]),hair.fraction).toArray()
     return {points,side:i!==side,at}
   })
   highlight(paths,input[side].owner,frame)
   node('Hide').hidden=node('Legend').hidden=false
   for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.part===which))
 }
 function selectSite(id,zoom=false){
   if(!current)return
   const site=material.sites[id-1]
   if(!site)return
   const {A,B,state,gapMm}=site.current
   siteId=id;node('Index').value=id
   const filter=node('Filter')
   if(filter.value!==state)filter.value=''
   node('SiteNext').disabled=(filter.value?material.counts[state]:material.sites.length)<2
   node('SiteFocus').disabled=A.state==='shed'&&B.state==='shed'
   function describe(hair,original,now){
     const where=now.state==='shed'?'shed':now.state==='outside'?'outside root':now.arcMm.toFixed(3)+' mm'
     return hair+' · '+original.arcMm.toFixed(3)+' mm → '+where
   }
   const gap=gapMm==null?'Gap unknown':gapMm>1e-9?um(gapMm)+' µm gap':um(Math.max(0,-gapMm))+' µm overlap'
   node('Record').textContent='Day '+site.day+' → '+material.day+' · '+gap+'. '+
     describe(site.a,site.A,A)+'. '+describe(site.b,site.B,B)+'.'
   if(!zoom)return
   const pose=sync()
   if(!pose||!current)return
   const paths=materialPaths(pose,site)
   highlight(paths,paths[0]?.owner,true)
   node('SiteHide').hidden=!paths.length
 }
 function browseSite(next){
   if(!current)return
   const filter=node('Filter').value,{sites}=material
   const start=next?siteId:0
   for(let i=0;i<sites.length;i++){
     const site=sites[(start+i)%sites.length]
     if(!filter||site.current.state===filter){selectSite(site.id,true);return}
   }
 }
 function showMaterial(){
   const {sites,counts,scans}=material
   if(!sites.length)return
   node('Material').hidden=false
   node('Counts').textContent=sites.length+' unresolved · '+scans.at(-1).added+' new this scan. '+
     counts.touching+' touching · '+counts.apart+' apart · '+counts.outside+' outside root · '+counts.shed+' shed.'
   node('Index').max=sites.length
   for(const option of node('Filter').options)option.disabled=!!option.value&&!counts[option.value]
   selectSite(siteId??current.scan.pairs[0]?.siteId??1)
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
   node('Site').textContent='Site '+hit.siteId+' · Initial overlap '+(hit.overlapMm*1000).toFixed(2)+' µm. '+
     (row.successiveScans>1?'Same pore IDs in '+row.successiveScans+' scans since day '+row.firstDay+'.':'')
   if(zoom){selectSite(hit.siteId);show('start',true)}
 }
 function summary(){
   const {pairs,hairs}=current.scan
   const total=hairs.reduce((a,b)=>a+b,0).toLocaleString('en-US')
   const tested=new Set(runs.filter(r=>r.day===lastDay).map(r=>keyOf(r.contact)))
   const details=pairs.length?pairs.length+' contacting '+(pairs.length===1?'pair':'pairs')+
     (tested.size?' · '+tested.size+' tested on day '+lastDay+'.':'.'):
     'No current contacts found. The part remains unresolved.'
   const empty=current.scan.emptyPores.reduce((n,v)=>n+v,0)
   status(total+' hairs scanned · '+empty+' empty pores · '+details)
 }
 function scan(){
   clear()
   const state=sync()
   if(!state)return
   const {s,pair,geometry,edits}=state
   try{
     const {scan:data,material:next}=scanMaterial(state,material)
     const row=addScan(dates,s.ageDays,data),count=data.pairs.length
     material=next
     current={settings:{...s},edits:structuredClone(edits??{}),geometry:geometry.slice(),versions:geometry.map(g=>g.attributes.position.version),scan:data}
     node('Save').hidden=node('Reset').hidden=false
     summary();showMaterial();bundle.update(data)
     if(dates.length>1){
       node('History').hidden=false
       node('History').textContent='Since day '+dates.at(-2).day+' · '+row.repeated+' pore pairs seen again · '+
         (count-row.repeated)+' new · '+row.absent+' no longer seen.'
     }
     if(!count)return
     node('Controls').hidden=false
     node('Next').disabled=count===1
     const list=node('Pair')
     list.replaceChildren(...data.pairs.map((h,i)=>new Option(h.a+' × '+h.b+(row.pairs[i].successiveScans>1?' · seen again':''),String(i))))
     const idx=data.pairs.findIndex(h=>keyOf(h)===selected)
     if(idx>=0)list.value=String(idx)
     else if(selected&&dates.length>1)node('History').textContent+=' The earlier site remains tracked. Pull controls show a current contact.'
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
 node('Track').onclick=()=>{if(hit){selectSite(hit.siteId,true);node('Record').scrollIntoView({block:'nearest'})}}
 node('Index').onchange=()=>{if(node('Index').reportValidity())selectSite(node('Index').valueAsNumber,true)}
 node('Filter').onchange=()=>browseSite(false)
 node('SiteNext').onclick=()=>browseSite(true)
 node('SiteFocus').onclick=()=>selectSite(siteId,true)
 node('SiteHide').onclick=hide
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
