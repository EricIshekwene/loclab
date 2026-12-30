import {sectionGrowth} from './section-growth.js'
import {bridges,distribute,feltEnabled} from './felting.js'
// Repeated measurements on one synthetic anatomy. Changing a production
// draw never enters the partition, length, styling or shaft random streams.
import {wearState} from './wear.js'
import {growthLedger} from './growth.js'
import {sectionLedger} from './follicles.js'
import {splitFor} from './design.js'
import {partition} from './grid.js'
export const limit=2147483646
export const reserved=k=>k>0&&k%5===0
export function nextDraw(k){
 const next=k>=limit?1:k+1
 return reserved(next)?next+1:next
}
// Frozen schedules for existing benchmark scripts. The interactive report
// and its export compare the user's own elapsed time and care settings.
export const scenarios=[
 [0,-1,'0'],[30,-1,'30'],[60,-1,'60'],[90,-1,'90'],[90,90,'90 + retwist'],[7,-1,'7']
]
export function arm([ageDays,serviceDay]){
 return {ageDays,serviceDay,separationDay:-1}
}
function comparison(s,h,count){
 const {ageDays,serviceDay=-1,separationDay=-1}=s
 const base=h.history?.baseLoose??h.traits.growth,rate=h.history?.rate??s.rate
 return [
  ['selected',{ageDays,serviceDay,separationDay}],
  ['untreated',arm([ageDays,-1])],
  ['retwist',arm([ageDays,ageDays])]
 ].map(([scenario,dates])=>{
  const settings={...s,...dates}
  const selected=dates.serviceDay===serviceDay&&dates.separationDay===separationDay
  const ledger=selected&&h.history?h.history:sectionGrowth(settings,h,base,rate,count)
  return {scenario,dates,ledger,lay:wearState(settings),selected}
 })
}
const header='revision,head_seed,seed_group,start_length_draw,start_loose_draw,production_draw,draw_group,loc_id,day,retwist_day,separation_day,guide_rate_mm_day,guide_start_mm,guide_now_mm,start_loose_mm,loose_mm,gathered_mm,guide_axial_gain_mm,follicles,producing,paused,zero_unpaused,rate_capped,mean_all_mm_day,mean_producing_mm_day,mean_new_per_hair_mm,projection,capture_fraction,density_per_cm2,paused_pct,within_pct,between_fraction,grid_count,pattern,stage,organic_winding,configured_rate_mm_day,rate_pinned,fully_paused,root_grouping,half_loosening_days,lateral_reach_mm,modeled_loosening,lateral_target_mm,field_growth,separate_demo_x01,scenario,shaft_gain_mm,root_gathered_mm,cycles,mean_attached_growth_mm,mean_shed_mm,renewals'
const lockColumns=',natural_locking,locking_active,cohesion,allow_shared_roots,mean_retained_shed_mm,modeled_link_count,modeled_link_ids,modeled_link_spans_mm,modeled_link_strengths'
export function matchedRows(s,inventory,pins={}){
 const extended=s.naturalLocking!=null,active=feltEnabled(s)
 const rows=[header+(extended?lockColumns:'')],cells=new Map(partition(s).map(cell=>[cell.id,cell]))
 const arms=new Map(),results=[]
 for(const h of inventory){
  const f=sectionLedger(h,s),clipped=f.samples.reduce((a,v)=>a+Number(v.clipped),0)
  const start=h.history?.baseLength??h.L
  const loose=h.history?.baseLoose??h.traits.growth
  const configured=growthLedger(s,cells.get(h.id),loose,pins[h.id]).rate
  for(const {scenario,dates:t,ledger:r,lay,selected} of comparison(s,h,f.hairs)){
   // A different care schedule can change both participating sections.
   // Recompute their links together only on export. Never copy the selected
   // result to the other arms or mutate a live strand.
   let strand=selected?h:null
   if(!selected&&active&&s.joinRoots&&s.mixMm>0&&s.ageDays){
     if(!arms.has(scenario))arms.set(scenario,{settings:{...s,...t},strands:[]})
     strand={...h,L:start+r.added,history:r,links:[]}
     arms.get(scenario).strands.push(strand)
   }
   const row=[extended?'G6.1':'G6.0',s.seed,splitFor(s.seed),s.lengthKey,s.growthKey,s.productionKey,reserved(s.productionKey)?'reserved':'development',h.id,
    t.ageDays,t.serviceDay,t.separationDay,r.rate,start,start+r.added,r.baseLoose,r.loose,r.bound,r.added,
    f.hairs,f.growing,f.paused,f.hairs-f.growing-f.paused,clipped,f.meanRate,f.meanProducingRate??'',f.productionMm/f.hairs,
    s.projection,s.capture,s.fibreDensity,s.idlePct,s.hairSpreadPct,s.rateSpread,s.count,s.pattern,
    ['Starter','Budding','Teen','Mature','Rooted'][s.stage],Number(s.organicShaft),configured,Number(pins[h.id]?.rate!=null),Number(f.paused===f.hairs),+!!s.coherentRoots,s.wearDays??'',s.mixMm??'',lay.wear,lay.reach,+!!s.fieldGrowth,+!!s.cross,
    scenario,r.natural??0,r.bound,+!!s.cycling,(f.activeMm??f.productionMm)/f.hairs,(f.shedMm??0)/f.hairs,f.renewals??0]
   if(extended)row.push(+!!s.naturalLocking,+active,s.cohesion,+!!s.joinRoots,r.retained??0)
   results.push({row,strand})
  }
 }
 for(const {settings,strands} of arms.values()){
  bridges(strands,settings)
  distribute(strands)
 }
 for(const {row,strand} of results){
  if(extended){
   const links=strand?.links??[]
   row.push(links.length,...['id','span','strength'].map(key=>links.map(l=>l[key]).join('|')))
  }
  rows.push(row.join(','))
 }
 return rows.join('\r\n')+'\r\n'
}
export function mountSeries({apply,download,notify}){
 const $=id=>document.getElementById(id)
 const panel=document.createElement('details')
 panel.id='growthSeries'
 panel.innerHTML=`<summary>Matched growth <span id="drawLabel"></span></summary>
 <div class="series-body">
 <div class="row"><label for="drawNum">Hair draw</label>
 <input id="drawNum" inputmode="numeric" type="number" min="0" max="2147483646" required step="1">
 <button id="setDraw">Open</button></div>
 <p id="seriesState"></p>
 <div id="reserveNote" hidden><p>Every fifth draw is reserved. Treat a draw used for tuning as exposed. All days share the same head.</p>
 <div class="row"><button id="reveal">View reserved draw</button><button id="cancelDraw">Cancel</button></div></div>
 <div id="seriesReport">
  <div id="seriesSummary"></div>
  <div class="tableScroll"><table>
   <caption id="matchedDay"></caption>
   <thead><tr><th scope="col">Care</th><th scope="col">Loose</th><th scope="col" id="matchedNatural">Locked</th><th scope="col">Retwisted</th><th scope="col">Guide</th></tr></thead>
   <tbody id="matchedCare"></tbody>
  </table></div>
  <p id="matchedNote"></p>
 </div>
 <div class="row"><button id="seriesCSV">All locs · CSV</button><button id="editRate">Edit loc rate</button></div>
 <p>The CSV includes all three comparisons per loc. Shared roots appear in both sections. Save case stores the model.</p>
 </div>`
 $('time').querySelector('.rootWear').after(panel)
 let s,all,current,pins,pending=null
 const setKey=key=>{
  pending=null;$('reserveNote').hidden=true
  if(key===s.productionKey)return
  apply({productionKey:key},'Hair draw '+key+(s.ageDays?' · Same starting lengths':' · Day 0 stays identical')+' · Pose reset')
 }
 $('setDraw').onclick=()=>{
  const input=$('drawNum')
  if(!input.reportValidity())return
  const value=input.valueAsNumber
  pending=null;$('reserveNote').hidden=true
  if(reserved(value)&&s.productionKey!==value){
   pending=value;$('reserveNote').hidden=false;return
  }
  setKey(value)
 }
 $('drawNum').oninput=()=>{pending=null;$('reserveNote').hidden=true}
 $('drawNum').onkeydown=e=>{if(e.key==='Enter')$('setDraw').click()}
 $('reveal').onclick=()=>{if(pending!==null&&$('drawNum').valueAsNumber===pending)setKey(pending)}
 $('growthRoll').onclick=()=>setKey(nextDraw(s.productionKey))
 $('seriesCSV').onclick=()=>{
  const csv=matchedRows(s,all,pins)
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  download('Growth-'+s.seed+'-L'+s.lengthKey+'-S'+s.growthKey+'-H'+s.productionKey+'-D'+s.ageDays+'.csv',url)
  setTimeout(()=>URL.revokeObjectURL(url),5000)
  notify(all.length*3+' scenario rows · Day '+s.ageDays+' · Save case to reopen the model')
 }
 $('editRate').onclick=()=>{
  document.querySelector('[data-panel=test]').click()
  $('adjust').open=true
  $('pinrate').focus({preventScroll:true})
  $('adjust').scrollIntoView({block:'start'})
  if($('panels').clientHeight<250)$('pinrate').scrollIntoView({block:'center'})
 }
 $('seriesTab').onclick=()=>{
  document.querySelector('[data-panel=time]').click();panel.open=true
  panel.scrollIntoView({block:'start'})
 }
 $('coherentRoots').onchange=e=>apply({coherentRoots:e.target.checked},'Root paths changed · Pose reset · Undo available')
 $('organicShaft').onchange=e=>apply({organicShaft:e.target.checked},'Winding changed · Pose reset · Undo available')
 function render(){
  if(!panel.open||!s)return
  const h=all.find(h=>h.id===current),f=sectionLedger(h,s)
  const start=h.history?.baseLength??h.L,rate=h.history?.rate??s.rate
  $('seriesSummary').textContent=h.id+' · '+rate.toFixed(3)+' mm/day'+(h.history?.inactive?' (fully paused)':pins[h.id]?.rate!=null?' (pinned)':'')+' · '+f.growing+'/'+f.hairs+' growing. Mean new fibre at day '+s.ageDays+' is '+(f.productionMm/f.hairs).toFixed(3)+' mm.'
  $('matchedDay').textContent='Day '+s.ageDays+' · lengths in mm'
  const names={selected:'Selected',untreated:'Untreated',retwist:'Retwist'}
  const natural=feltEnabled(s)
  $('matchedNatural').hidden=!natural
  $('matchedCare').innerHTML=comparison(s,h,f.hairs).map(({scenario,ledger:r})=>
    `<tr><th scope="row">${names[scenario]}</th><td>${r.loose.toFixed(2)}</td>${natural?'<td>'+(r.natural??0).toFixed(2)+'</td>':''}<td>${r.bound.toFixed(2)}</td><td>${(start+r.added).toFixed(2)}</td></tr>`).join('')
  $('matchedNote').textContent='Selected uses your care dates. Retwist models one retwist on day '+s.ageDays+' without a separation event.'+
    (natural?' Locked measures natural incorporation. All rows keep the same shared-root setting.':'')
 }
 function cancelPending(){
  if(pending===null)return
  pending=null;$('reserveNote').hidden=true
  $('drawNum').value=s.productionKey
 }
 $('cancelDraw').onclick=cancelPending
 panel.ontoggle=()=>panel.open?render():cancelPending()
 panel.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&pending!==null){
   e.preventDefault();e.stopPropagation();cancelPending();$('drawNum').focus()
  }
 })
 document.querySelectorAll('[data-panel]').forEach(el=>el.addEventListener('click',cancelPending))
 return function sync(settings,inventory,id,edits){
  s=settings;all=inventory;current=id;pins=edits;pending=null
  $('reserveNote').hidden=true
  $('coherentRoots').checked=s.coherentRoots
  $('organicShaft').checked=s.organicShaft
  $('drawNum').value=s.productionKey
  $('drawLabel').textContent=(reserved(s.productionKey)?'Reserved ':'Draw ')+s.productionKey
  const controls=$('growthRoll')
  const noRate=all.every(h=>!(h.history?.inactive||((h.history?.rate??s.rate)>0)))
  const reason=!s.arealRoots?'Load a current preset for individual growth.':
    s.idlePct===100?'All hairs are paused.':
    noRate?'All section rates are zero.':
    !s.cycling&&!s.hairSpreadPct&&!s.idlePct?'Increase Paused hairs or Within each loc to vary production.':''
  controls.disabled=!!reason
  controls.title=reason||'Redraw individual rates and paused hairs. Keep starting lengths and settings. A 100% pause holds every pore.'
  const idleCount=all.filter(h=>h.history?.inactive).length
  $('seriesState').textContent=(reason||'Individual rates and paused hairs vary. Day 0 is fixed. A 100% pause holds every pore.')+
   (idleCount?' Fully paused sections · '+idleCount+' of '+all.length+'.':'')
  $('setDraw').disabled=$('drawNum').disabled=$('seriesCSV').disabled=!s.arealRoots
  render()
 }
}
