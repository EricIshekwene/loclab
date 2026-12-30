import {sectionGrowth} from './section-growth.js'
import {wearState,wearBounds} from './wear.js'
import {growthLedger,timeDefaults,timeBounds} from './growth.js'
import {extrapolationNote,mountDuration} from './duration.js'
import {cohortRates,cohortComparison,sectionLedger} from './follicles.js'

const labels={
  rate:['Growth rate','mm/day'],
  wearDays:['Half loosening','days'],mixMm:['Lateral reach','mm'],
  projection:['Axial projection',''],rateSpread:['Between locs',''],
  serviceDay:['Retwist day','days'],separationDay:['Separation day','days'],capture:['Fraction gathered',''],
  idlePct:['Initially paused','%'],hairSpreadPct:['Within each loc','%'],
  fibreDensity:['Hair density','/cm²']
}
function field(key){
  const [title,unit]=labels[key],[low,high,step]=timeBounds[key]||wearBounds[key]
  const limits=`min="${Math.max(0,low)}" max="${high}" step="${step}"`
  return `<div class="field">
    <div class="row">
      <label for="${key}">${title}</label>
      <div class="entry"><input type="number" id="${key}Num" ${limits}
        aria-label="${title} value${unit?' in '+unit:''}" required>${unit}</div>
    </div>
    <input type="range" id="${key}" ${limits}>
  </div>`
}

const style=`
.loc-time{font-variant-numeric:tabular-nums;color:var(--ink)}
.loc-time p{font-size:12.5px;color:#4b5e56;line-height:1.5;margin:7px 0 12px}
.loc-time .entry{display:flex;align-items:center;white-space:nowrap;min-height:30px;border-color:#adbab4;color:#455d53}
.loc-time .entry input{width:55px;height:100%;background:transparent;font-variant-numeric:tabular-nums}
.loc-time .result{border:1px solid #d5e2dc;border-radius:14px;background:#f2f7f4;padding:12px;margin:10px 0 15px}
.loc-time .result h2{margin:0;font-size:14px;color:#075849}
.loc-time .result .row{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:4px}
.loc-time .line-note{font-size:12px;margin-top:0;color:#41574f}
.loc-time .result .line-note{padding-top:8px;border-top:1px solid #d4e2d9}
.loc-time .rates{display:flex;flex-wrap:wrap;align-items:center;gap:6px;justify-content:space-between;margin:4px 0 12px}
.loc-time .rates label{font-size:13px;font-weight:500}
.loc-time .rates select{font-size:12px;min-width:0;width:auto;flex:1;max-width:100%;padding-left:8px}
.loc-time .tableScroll{overflow-x:auto}
.loc-time .bench{font-size:12px}
.loc-time .bench td{white-space:nowrap}
.loc-time .bench th{padding-right:3px}
.loc-time .bench td+td{padding-left:6px}
.loc-time .bench thead th{font-size:11px;line-height:1.25}
.loc-time .plot{margin:8px 0 0}
.loc-time .plot summary{font-size:12px}
.loc-time .result .plot{padding-bottom:0}
.loc-time .plot summary,.loc-time .tog{cursor:pointer}
.loc-time .help{font-size:12px}
.loc-time .footnotes{overflow-wrap:anywhere}
.loc-time #timeService{margin:0 0 5px}

.loc-time .result .row span{font-size:12px;color:#38564c}
.loc-time table{width:100%;border-collapse:collapse;margin-top:8px;text-align:right;font-size:13px}
.loc-time th,.loc-time td{padding:5px 0;border-bottom:1px solid #d4e2d9}
.loc-time th{font-weight:500;color:#3e554d}
.loc-time th:first-child{text-align:left}
.loc-time thead th{font-size:12px}
.loc-time td:last-child{color:#075849;font-weight:700}
.loc-time dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:11px 0 0;gap:4px}
.loc-time dt{color:#41574f;font-size:12px}
.loc-time dd{font-size:13px;font-weight:600;margin:4px 0 0}
.loc-time .result p{font-size:12px;margin:8px 0 0}
.loc-time .trend{display:block;width:100%;height:auto;max-height:92px;margin:10px auto 0}
.loc-time .trend text{font-size:12px;fill:#43584f}
.loc-time .tog{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:10px 0;border-top:1px solid var(--rule);font-weight:600;font-size:13px}
.loc-time .tog input{width:19px;height:19px;cursor:pointer}
.loc-time .service{border-left:2px solid #b1d7c9;padding-left:12px}
.loc-time .field+.field{margin-top:9px}
.loc-time .export{width:100%;margin:3px 0 4px}
.loc-time summary{font-size:13px;font-weight:600}
@media(max-width:810px){.loc-time .entry input{font-size:16px}}
`

const fixed=x=>x.toFixed(2)
const count=x=>x.toLocaleString('en-US')
const rateText=x=>x==null?'—':x.toFixed(3)
function signed(x,digits){
  if(x==null)return '—'
  const value=Math.abs(x).toFixed(digits)
  if(Number(value)===0&&Math.abs(x)>1e-10)return '≈0'
  return (Number(value)===0?'':x<0?'−':'+')+value
}
const text=(node,value)=>{if(node.textContent!==value)node.textContent=value}
function section(s,h){
  const history=h.history??{...growthLedger(s,h,h.traits.growth),baseLength:h.L}
  return {id:h.id,...(s.cycling?{seed:h.seed,box:h.box}:{}),...history,currentLength:h.L}
}

// The active section can change without regenerating the inventory. Keep
// the per-section display summary while its production inputs are unchanged.
// During export always recompute every hair from the actual settings.
const cached=new WeakMap()
function readSection(h,s,withSamples){
  if(withSamples)return sectionLedger(h,s)
  const key=[s.cycling,s.serviceDay,s.arealRoots,s.width,s.depth,s.fibreDensity,s.growthKey,s.productionKey,s.ageDays,
    s.rate,h.history?.rate,s.idlePct,s.hairSpreadPct,h.seed,...h.box].join('|')
  const prior=cached.get(h)
  if(prior?.key===key)return prior.summary
  const {samples,...summary}=sectionLedger(h,s)
  cached.set(h,{key,summary})
  return summary
}

export function growthReport(s,all,selected,withSamples=true){
  const sections=all.map(h=>({...section(s,h),follicles:readSection(h,s,withSamples)}))
  const total={areaMm2:0,hairs:0,paused:0,growing:0,productionMm:0}
  if(s.cycling)Object.assign(total,{activeMm:0,shedMm:0,renewals:0,anagen:0,catagen:0,telogen:0,pinned:0})
  const fields=Object.keys(total)
  for(const {follicles} of sections)for(const k of fields)total[k]+=follicles[k]
  const daily=sections.reduce((n,{follicles:f})=>n+f.meanRate*f.hairs,0)
  const meanProducingRate=total.growing?daily/total.growing:null
  const hairTotals={...total,meanProducingRate,meanRate:total.hairs?daily/total.hairs:null,
    meanProductionMm:total.hairs?total.productionMm/total.hairs:null,
    densityPerCm2:total.areaMm2?100*total.hairs/total.areaMm2:null}
  const comparison=cohortComparison(all,s,meanProducingRate)
  return {
    version:'LocLab.Growth.1',units:{length:'mm',rate:'mm/day',time:'days'},
    settings:{...s},rootLay:wearState(s),sections,
    selected:sections.find(row=>row.id===selected)?.id??sections[0]?.id??null,
    hairTotals,comparison,
    notes:{
      wear:'Relaxation and lateral reach are synthetic controls. The spread parameter is not a crossing count. Root ID and pore positions remain fixed.',
      coverage:all.length===2?'Only the two independently simulated sections.':'All sections of the designed head, including those outside the current crop.',
      area:s.arealRoots?'Curved cell area in mm², sampled on a 10 × 10 grid. Counts rounded in groups of four.':'Legacy width × height approximation in mm². Fixed legacy sampling.',
      production:s.cycling?'Each follicle has a seeded cycle. Produced is cumulative. Active and shed lengths are separate. No automatic shaft transfer.':'Fixed individual rates, including paused hairs. No renewal.',
      projection:s.cycling?'The extra guide length is the projection of the mean currently attached new contour. Detached portions are tracked separately.':'Guide growth uses the representative section rate before projection. No measured law links that projection to loc length.',
      duration:extrapolationNote,
      comparison:'Model minus published mean. The guide rate averages sections equally. The producing rate averages positive-rate hairs. Linear differences assume constant production over elapsed days.',
      study:'Loussouarn et al. (2016), DOI 10.1684/ejd.2015.2726. West Africa denotes participants recruited in Paris. Brazil VI–VIII subset size unspecified. Group data do not validate a loc or a person.'
    }
  }
}

// Draw both sides of a care event. Sampling the plot never alters the solver.
export function looseTrend(s,row){
  const end=row.day,steps=Math.min(64,end)
  const days=new Set([0,end])
  if(s.serviceDay>=0){
    days.add(s.serviceDay)
  }
  for(let i=1;i<steps;i++)days.add(Math.round(end*i/steps))
  const at=(ageDays,serviceDay)=>s.cycling?
    sectionGrowth({...s,ageDays,serviceDay},row,row.baseLoose,row.rate,row.follicles.hairs).loose:
    growthLedger({...s,ageDays,serviceDay},row,row.baseLoose,{rate:row.rate}).loose
  const points=[]
  for(const day of [...days].sort((a,b)=>a-b)){
    if(day>end)break
    if(day===s.serviceDay)points.push([day,at(day,-1)])
    points.push([day,at(day,s.serviceDay)])
  }
  return points
}

function trend(s,row,svg){
  const key=JSON.stringify([s,row.id,row.seed,row.baseLoose,row.rate,row.follicles.hairs])
  if(svg._key===key)return svg._event
  const points=looseTrend(s,row)
  svg._key=key
  const peak=Math.max(...points.map(([,v])=>v))
  const ceiling=Math.max(5,Math.ceil(peak/5)*5)
  const x=d=>row.day?32+230*d/row.day:147,y=v=>57-46*v/ceiling
  svg.querySelector('polyline').setAttribute('points',points.map(([d,v])=>x(d)+','+y(v)).join(' '))
  const dot=svg.querySelector('circle')
  dot.setAttribute('cx',x(row.day))
  dot.setAttribute('cy',y(row.loose))
  text(svg.querySelector('text'),String(ceiling))
  const ticks=[...new Set([0,Math.round(row.day/3),Math.round(2*row.day/3),row.day])]
  svg.querySelectorAll('.ticks text').forEach((tick,i)=>{
    tick.setAttribute('x',x(ticks[i]??0))
    text(tick,ticks[i]==null?'':String(ticks[i]))
  })
  const event=points.findIndex(([day])=>day===s.serviceDay)
  const care=event<0?'':` Retwist on day ${s.serviceDay} changed loose length from ${fixed(points[event][1])} to ${fixed(points[event+1][1])} mm.`
  const end=row.day?` Day ${row.day}, ${fixed(row.loose)} mm.`:''
  svg.setAttribute('aria-label',`Loose length at the start, ${fixed(points[0][1])} mm.${care}${end}`)
  svg._event=care
  return care
}

const bases=[{group:'2001 study',rate:timeDefaults.rate},...cohortRates]
const options=bases.map(({group,rate})=>
  `<option value="${rate}">${group} · ${rateText(rate)}</option>`).join('')
const comparisonRows=cohortRates.map(({group,rate},i)=>
  `<tr><th scope="row">${group}</th><td>${rateText(rate)}</td><td id="diff${i}"></td><td id="totalDiff${i}"></td></tr>`).join('')

export function mountTimeline({container,apply,download}){
  container.innerHTML=`<style>${style}</style>
  <div class="loc-time">
    <form id="durationForm" novalidate></form>
    <section class="rootWear">
      <h2>Growth and parting</h2>
      <button class="link" id="tripPreview" disabled>Inspect part</button>
      <p id="weekSummary"></p>
      <label class="tog" for="cycling">Follicle cycles<input type="checkbox" id="cycling"></label>
      <p id="growthAdvance" class="line-note" role="status" hidden></p>
      <p id="cycleNote"></p>
      <label class="tog" for="fieldGrowth">Vary coil and loosening by tuft<input type="checkbox" id="fieldGrowth"></label>
      <p id="growthMode"></p>
      <div class="field-links"><button class="link" id="jumpField">Open the contact trial in Trials</button></div>
      <details id="wearOptions">
       <summary>Adjust rate and root spread</summary>
       ${field('rate')}
       <div class="rates">
        <label for="studyRate">Rate preset</label>
        <select id="studyRate"><option value="" disabled>Custom rate</option>${options}</select>
       </div>
       <p>These rates describe individual scalp hairs. The VI–VIII example comes from a Brazilian subgroup in a 2016 study.</p>
       <label class="tog" for="rootModel">Model loosening<input type="checkbox" id="rootModel"></label>
       <div id="wearFields">
        ${field('wearDays')}
        ${field('mixMm')}
        <p>Half loosening sets when the root sweep relaxes halfway. Lateral reach sets how far a loose tuft tries to spread. Material length limits reach. Both settings are assumptions.</p>
       </div>
      </details>
    </section>
    <label class="tog" for="enableService">Retwist once<input type="checkbox" id="enableService" aria-controls="serviceInputs"></label>
    <div class="service" id="serviceInputs" hidden>
      ${field('serviceDay')}
      ${field('capture')}
      <p id="captureNote"></p>
    </div>
    <label class="tog" for="enableSeparation">Separate roots once<input type="checkbox" id="enableSeparation" aria-controls="separationInputs"></label>
    <div class="service" id="separationInputs" hidden>
      ${field('separationDay')}
      <p>Reduces spread across the part. Loose length stays the same. A crossing still needs inspection.</p>
    </div>
    <p id="timeService" role="status"></p>
    <section id="growthReadout" class="result" aria-label="Selected loc growth">
      <div class="row"><h2 id="timeLoc"></h2><span id="localRate"></span></div>
      <table aria-label="Starting and current guide lengths in millimetres">
        <thead><tr><th scope="col">Length · mm</th><th scope="col">Start</th><th id="timeNow" scope="col"></th></tr></thead>
        <tbody>
          <tr><th scope="row">Loose at root</th><td id="baseLoose"></td><td id="currentLoose"></td></tr>
          <tr><th scope="row">Total guide</th><td id="baseLength"></td><td id="currentLength"></td></tr>
        </tbody>
      </table>
      <dl>
        <div><dt>Production</dt><dd id="rawGrowth"></dd></div>
        <div><dt>Axial gain</dt><dd id="axialGain"></dd></div>
        <div><dt>Gathered</dt><dd id="boundGrowth"></dd></div>
      </dl>
      <p id="attachedSummary" hidden></p>
      <p id="hairCounts" class="line-note"></p>
      <p id="meanGrowth"></p>
      <details class="plot">
        <summary id="trendTitle">Loose length at root</summary>
        <svg viewBox="0 0 286 78" class="trend" role="img" aria-label="Loose length at root">
          <path d="M32 11H262 M32 34H262 M32 57H262" fill="none" stroke="#c1d4cb"/>
          <g text-anchor="end"><text x="25" y="15"></text><text x="25" y="61">0</text></g>
          <g class="ticks" text-anchor="middle" transform="translate(0 74)">
            <text></text><text></text><text></text><text></text></g>
          <polyline fill="none" stroke="#096956" stroke-width="2" stroke-linejoin="round"/>
          <circle r="4.5" stroke="white" stroke-width="1.5" fill="#075849"/>
        </svg>
        <p id="timeTrend"></p>
      </details>
    </section>
    <details id="follicleControls">
      <summary>Individual growth and density</summary>
      <p>Set the initial resting fraction. At 100% all pores stay paused. The pore ID stays fixed. A replacement starts a new generation.</p>
      ${field('idlePct')}
      ${field('hairSpreadPct')}
      <p id="hairFactors"></p>
      ${field('fibreDensity')}
      <p id="densityNote"></p>
      <p id="wholeCounts"></p>
    </details>
    <details id="guideControls">
      <summary>Guide length and variation</summary>
      <p>With cycles, guide length follows the projected mean of attached growth. Each hair retains its own contour before coiling.</p>
      ${field('projection')}
      ${field('rateSpread')}
      <p id="timeFactors"></p>
    </details>
    <details id="rateComparison">
      <summary>Compare with published rates</summary>
      <p id="rateSummary"></p>
      <div class="tableScroll">
        <table class="bench" aria-label="Simulated producing hair mean minus study group mean">
          <thead><tr><th scope="col">Group</th><th scope="col">Study<br>mm/day</th><th scope="col">Gap<br>mm/day</th><th scope="col" id="gapDay"></th></tr></thead>
          <tbody>${comparisonRows}</tbody>
        </table>
      </div>
      <p class="help">The gap is the mean for growing hairs on this head minus the study mean. The last column projects today’s gap at constant rates. The ledger integrates actual model rates over time. A dash means no hair is growing.</p>
      <p class="help">These studies measured scalp hair. They cannot establish how much of a loc will be retained or how it will move.</p>
      <details class="footnotes">
        <summary>Sources and assumptions</summary>
        <p>Loussouarn (2001) reported 0.256 ± 0.044 mm/day for 38 adults. DOI 10.1046/j.1365-2133.2001.04350.x</p>
        <p>Loussouarn et al. (2016) reported rates for South Africa (114), Western Africa in Paris (152) and Chicago (64). All three groups averaged 12% in a resting phase at observation. The initial resting fraction is adjustable. Phase lengths and individual rate drift are illustrative, independent of the rate preset.</p>
        <p>Their Brazilian curl types VI–VIII averaged 0.339 ± 0.054 mm/day and 194 ± 66 hairs/cm². The subgroup size was unspecified. DOI 10.1684/ejd.2015.2726</p>
        <p>Rate variation, projection, retwist capture and root spreading are model assumptions. A rate preset changes only the base growth rate. Individual loc overrides stay in place.</p>
      </details>
    </details>
    <button class="primary export" id="saveLedger">Save growth ledger</button>
    <p class="line-note">The JSON file includes all modeled sections, hair IDs and the study comparison.</p>
  </div>`
  const node=id=>container.querySelector('#'+id)
  const show=(id,value)=>text(node(id),value)
  const syncDuration=mountDuration(node('durationForm'),apply)
  let s=timeDefaults,all=[],selected
  function commit(key,value){
    if(s[key]!==value)apply({[key]:value})
  }
  function display(key,value){
    const slider=node(key),box=node(key+'Num')
    slider.value=value
    slider.style.setProperty('--fill',100*(value-slider.min)/(slider.max-slider.min)+'%')
    box.value=value
  }
  for(const key of Object.keys(labels)){
    const slider=node(key),box=node(key+'Num')
    slider.oninput=()=>display(key,slider.valueAsNumber)
    slider.onchange=()=>commit(key,slider.valueAsNumber)
    box.onchange=()=>{
      if(!box.reportValidity())display(key,+slider.value)
      else commit(key,box.valueAsNumber)
    }
    box.onkeydown=e=>{if(e.key==='Enter')box.blur()}
  }
  node('cycling').onchange=e=>commit('cycling',e.target.checked)
  node('fieldGrowth').onchange=e=>commit('fieldGrowth',e.target.checked)
  node('rootModel').onchange=e=>commit('coherentRoots',e.target.checked)
  node('studyRate').onchange=e=>{
    if(e.target.value!=='')commit('rate',Number(e.target.value))
  }
  node('enableService').onchange=e=>commit('serviceDay',e.target.checked?s.ageDays:-1)
  node('enableSeparation').onchange=e=>commit('separationDay',e.target.checked?s.ageDays:-1)
  node('saveLedger').onclick=()=>download(`LocLab-growth-${s.seed}-day-${s.ageDays}`,growthReport(s,all,selected))

  return function sync(settings,inventory,activeId){
    s={...timeDefaults,...settings}
    all=inventory
    const service=s.serviceDay>=0,separation=s.separationDay>=0
    syncDuration(s.ageDays)
    // Keep sliders precise for short spans. Numeric care dates can also be
    // entered in the future and survive scrubbing back before the event.
    for(const key of ['serviceDay','separationDay'])node(key).max=Math.max(1,s.ageDays,s[key])
    for(const key of Object.keys(labels))display(key,s[key]<0?s.ageDays:s[key])
    node('cycling').checked=!!s.cycling
    node('cycling').disabled=!s.arealRoots
    show('cycleNote',s.cycling?'Each follicle grows, pauses and renews on a seeded schedule. Shed length is tracked separately.':'Fixed-rate comparison. The same hairs stay paused. No shedding or renewal.')
    node('enableService').checked=service
    node('serviceInputs').hidden=!service
    node('enableSeparation').checked=separation
    node('separationInputs').hidden=!separation
    node('studyRate').value=bases.some(x=>x.rate===s.rate)?String(s.rate):''
    show('saveLedger',`Save ledger · ${all.length} locs · JSON`)
    node('saveLedger').disabled=!all.length
    const variation=s.rateSpread?`Loc rates vary by up to ${Math.round(s.rateSpread*100)}% either way, capped at 0.600 mm/day.`:'No random variation between loc rates.'
    show('timeFactors',`Each guide gains ${Math.round(s.projection*100)}% of ${s.cycling?"mean attached growth":"the base fibre length"}. ${variation}`)
    show('captureNote',`Gather ${Math.round(s.capture*100)}% of loose length above 3 mm on day ${service?s.serviceDay:s.ageDays}. The retwist only gathers hair at the root on that day.`)
    show('hairFactors',s.cycling?`Starting rates vary by ±${s.hairSpreadPct}%. Active rates also drift by up to 8% with a 0.600 mm/day ceiling.`:s.hairSpreadPct?`Growing hairs vary by up to ${s.hairSpreadPct}% either side of their loc rate. The upper limit is 0.600 mm/day.`:'Growing hairs follow their loc rate.')
    for(const key of ['fibreDensity','idlePct','hairSpreadPct','separationDay']){
      node(key).disabled=node(key+'Num').disabled=!s.arealRoots
    }
    node('enableSeparation').disabled=!s.arealRoots
    show('densityNote',s.arealRoots?'Counts follow curved scalp area and round to groups of four. Changing density rebuilds the hair map.':'Legacy case with fixed sampling. Apply a new hair preset for individual variation, density and separation.')
    const {sections,selected:id,hairTotals:t,comparison}=growthReport(s,all,activeId,false)
    selected=id
    const row=sections.find(r=>r.id===id)
    node('growthReadout').hidden=!row
    if(!row)return
    show('timeLoc','Loc '+row.id)
    show('localRate',row.rate.toFixed(3)+' mm/day')
    show('timeNow','Day '+row.day)
    show('baseLoose',fixed(row.baseLoose))
    show('currentLoose',fixed(row.loose))
    show('baseLength',fixed(row.baseLength))
    show('currentLength',fixed(row.currentLength))
    show('rawGrowth',fixed(row.produced)+' mm')
    show('axialGain',fixed(row.added)+' mm')
    show('boundGrowth',fixed(row.bound)+' mm')
    node('attachedSummary').hidden=!s.cycling
    if(s.cycling)show('attachedSummary',`Per pore · ${fixed(row.follicles.activeMm/row.follicles.hairs)} mm attached growth · ${fixed(row.follicles.shedMm/row.follicles.hairs)} mm shed. ${count(row.follicles.renewals)} renewals in this section.`)
    show('trendTitle',row.day?'Loose length through day '+row.day:'Loose length on day 0')
    const event=trend(s,row,container.querySelector('.trend'))
    show('timeTrend','Loose length in mm. The dot marks day '+row.day+'.'+event)
    const care=[]
    if(service)care.push(row.serviceDay<0?`Retwist planned for day ${s.serviceDay}.`:`Retwist on day ${row.serviceDay} · ${fixed(row.bound)} mm still gathered.`)
    if(separation)care.push(s.separationDay>s.ageDays?`Separation planned for day ${s.separationDay}.`:!s.coherentRoots&&s.serviceDay===s.separationDay&&row.added<=row.bound?'The retwist already gathers all projected new length. Separation adds no effect in this case.':`Separation requested on day ${s.separationDay}. Check the part for remaining crossings.`)
    show('timeService',(care.join(' ')||'No maintenance scheduled.')+
      (s.arealRoots?'':' Apply a new preset for individual growth and separation.'))
    const rootLay=wearState(s)
    node('fieldGrowth').checked=!!s.fieldGrowth
    node('fieldGrowth').disabled=!s.coherentRoots||!s.wearDays
    show('growthMode',node('fieldGrowth').disabled?'Enable grouped roots and loosening to vary the set.':s.fieldGrowth?'Loosening and spread above are nominal. Curl and release timing vary by tuft. New length enters at the pore.':'Uniform timing from the previous model. The part remains unresolved.')
    node('rootModel').checked=!!s.coherentRoots
    node('wearFields').hidden=!s.coherentRoots
    show('weekSummary',rateText(row.rate)+' mm/day'+(row.rate===.339?' (VI–VIII example)':'')+' · '+fixed(row.produced)+' mm new fibre · '+fixed(row.added)+' mm axial gain. '+(s.coherentRoots?'Loosening '+Math.round(100*rootLay.wear)+'% · spread target '+fixed(rootLay.reach)+' mm.':'Earlier root model.'))
    const f=row.follicles
    const zeroRate=f.hairs-f.growing-f.paused
    show('hairCounts',`${count(f.hairs)} pores · ${count(f.growing)} growing · ${count(f.paused)} paused`+(zeroRate?' · '+count(zeroRate)+' at zero rate':''))
    show('meanGrowth',`${fixed(f.productionMm/f.hairs)} mm added per hair on average, including paused hairs.`)
    show('wholeCounts',`${all.length===2?'Two locs':'Whole head'} · ${count(t.hairs)} pores at ${t.densityPerCm2.toFixed(1)}/cm². ${count(t.growing)} growing · ${count(t.paused)} paused`+
      (t.growing+t.paused===t.hairs?'':' · '+count(t.hairs-t.growing-t.paused)+' at zero rate'))
    const rate=t.meanProducingRate==null?'No hairs are growing.':`Growing hairs average ${rateText(t.meanProducingRate)} mm/day.`
    show('rateSummary',`${rate} Mean section rate across ${all.length===2?'this pair':'the whole head'} is ${rateText(comparison.meanSectionRate)} mm/day.`)
    show('gapDay',`${s.ageDays} d · mm`)
    comparison.studies.forEach((study,i)=>{
      show('diff'+i,signed(study.producingDifferenceMmDay,3))
      show('totalDiff'+i,signed(study.producingLinearDifferenceMm,2))
    })
  }
}
