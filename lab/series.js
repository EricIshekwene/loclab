// Repeated measurements on one synthetic anatomy. Changing a production
// draw never enters the partition, length, styling or shaft random streams.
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
export const scenarios=[
 [0,-1,'0'],[30,-1,'30'],[60,-1,'60'],[90,-1,'90'],[90,90,'90 + retwist']
]
export function arm([ageDays,serviceDay]){
 return {ageDays,serviceDay,separationDay:-1}
}
const header='revision,head_seed,seed_group,start_length_draw,start_loose_draw,production_draw,draw_group,loc_id,day,retwist_day,separation_day,guide_rate_mm_day,guide_start_mm,guide_now_mm,start_loose_mm,loose_mm,gathered_mm,guide_axial_gain_mm,follicles,producing,paused,zero_unpaused,rate_capped,mean_all_mm_day,mean_producing_mm_day,mean_new_per_hair_mm,projection,capture_fraction,density_per_cm2,paused_pct,within_pct,between_fraction,grid_count,pattern,stage,organic_winding,configured_rate_mm_day,rate_pinned,fully_paused'
export function matchedRows(s,inventory,pins={}){
 const rows=[header],cells=new Map(partition(s).map(cell=>[cell.id,cell]))
 for(const h of inventory){
  const f=sectionLedger(h,s),clipped=f.samples.reduce((a,v)=>a+Number(v.clipped),0)
  const start=h.history?.baseLength??h.L
  const loose=h.history?.baseLoose??h.traits.growth
  const configured=growthLedger(s,cells.get(h.id),loose,pins[h.id]).rate
  for(const scenario of scenarios){
   const t=arm(scenario)
   const r=growthLedger({...s,...t},h,loose,{rate:h.history?.rate??s.rate})
   rows.push(['G4.1',s.seed,splitFor(s.seed),s.lengthKey,s.growthKey,s.productionKey,reserved(s.productionKey)?'reserved':'development',h.id,
    t.ageDays,t.serviceDay,t.separationDay,r.rate,start,start+r.added,r.baseLoose,r.loose,r.bound,r.added,
    f.hairs,f.growing,f.paused,f.hairs-f.growing-f.paused,clipped,f.meanRate,f.meanProducingRate??'',f.meanRate*t.ageDays,
    s.projection,s.capture,s.fibreDensity,s.idlePct,s.hairSpreadPct,s.rateSpread,s.count,s.pattern,
    ['Starter','Budding','Teen','Mature','Rooted'][s.stage],Number(s.organicShaft),configured,Number(pins[h.id]?.rate!=null),Number(f.paused===f.hairs)].join(','))
  }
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
 <p>Compare untreated days or a day 90 retwist. These choices reset care dates and the pose.</p>
 <div class="seriesDays" role="group" aria-label="Compare elapsed days"></div>
 <div id="seriesReport"></div>
 <div class="row"><button id="seriesCSV">All locs · CSV</button><button id="editRate">Edit loc rate</button></div>
 <p>CSV contains five scenarios for each section. Save case stores the exact model. All rates stay constant within each scenario.</p>
 </div>`
 $('time').querySelector('.steps').after(panel)
 let s,all,current,pins,pending=null
 const days=panel.querySelector('.seriesDays')
 for(const [i,scenario] of scenarios.entries()){
  const b=document.createElement('button')
  b.textContent=scenario[2];b.dataset.scenario=i
  b.onclick=()=>apply(arm(scenario),'Growth day '+scenario[0]+(scenario[1]<0?' · No care':' · Retwisted')+' · Undo available')
  days.append(b)
 }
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
  download('Growth-'+s.seed+'-L'+s.lengthKey+'-S'+s.growthKey+'-H'+s.productionKey+'.csv',url)
  setTimeout(()=>URL.revokeObjectURL(url),5000)
  notify(all.length*5+' scenario rows · Save case to reopen the model')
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
 $('organicShaft').onchange=e=>apply({organicShaft:e.target.checked},'Winding changed · Pose reset · Undo available')
 function render(){
  if(!panel.open||!s)return
  const h=all.find(h=>h.id===current),f=sectionLedger(h,s)
  const base=h.history?.baseLoose??h.traits.growth,rate=h.history?.rate??s.rate
  const at=serviceDay=>growthLedger({...s,ageDays:90,serviceDay},h,base,{rate}).loose.toFixed(2)
  $('seriesReport').textContent=h.id+' · '+rate.toFixed(3)+' mm/day'+(h.history?.inactive?' (fully paused)':pins[h.id]?.rate!=null?' (pinned)':'')+' · '+f.growing+'/'+f.hairs+' growing. Mean new fibre at day '+s.ageDays+' is '+(f.meanRate*s.ageDays).toFixed(3)+' mm. Day 90 loose length is '+at(-1)+' mm untreated or '+at(90)+' mm retwisted.'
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
  $('organicShaft').checked=s.organicShaft
  $('drawNum').value=s.productionKey
  $('drawLabel').textContent=(reserved(s.productionKey)?'Reserved ':'Draw ')+s.productionKey
  const controls=$('growthRoll')
  const noRate=all.every(h=>!(h.history?.inactive||((h.history?.rate??s.rate)>0)))
  const reason=!s.arealRoots?'Load a current preset for individual growth.':
    s.idlePct===100?'All hairs are paused.':
    noRate?'All section rates are zero.':
    !s.hairSpreadPct&&!s.idlePct?'Increase Paused hairs or Within each loc to vary production.':''
  controls.disabled=!!reason
  controls.title=reason||'Redraw individual rates and paused hairs. Keep starting lengths and settings. Entirely paused locs have no guide growth.'
  const idleCount=all.filter(h=>h.history?.inactive).length
  $('seriesState').textContent=(reason||'Individual rates and paused hairs vary. Day 0 is fixed. Entirely paused locs have no guide growth.')+
   (idleCount?' Fully paused sections on head · '+idleCount+' of '+all.length+'.':'')
  $('setDraw').disabled=$('drawNum').disabled=$('seriesCSV').disabled=!s.arealRoots
  for(const [i,b] of [...days.children].entries()){
   const [d,r]=scenarios[i]
   b.setAttribute('aria-pressed',String(s.ageDays===d&&s.serviceDay===r&&s.separationDay===-1))
   b.disabled=!s.arealRoots
  }
  render()
 }
}
