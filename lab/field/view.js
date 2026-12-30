import {capacity} from '../capacity.js'
import {dimensions,pack} from './kernel.js'
import * as T from 'three'
const $=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)]
const pct=n=>(n*100).toFixed(n>=.01?2:n>=.0001?3:4)
const fmt=n=>n.toLocaleString('en-US'),um=x=>(x*1000).toFixed(2)+' µm'
function install(g,x){
 const {position,flow}=g.attributes,p=position.array,f=flow.array,N=g.userData.N,step=g.userData.packed?1:2
 for(let j=0,i=0,k=0,t=0;j<x.length;j+=3,i+=3*step,k+=4*step,t++){
  const l=t?j-3:j,h=t<N?j+3:j
  const a=x[h]-x[l],b=x[h+1]-x[l+1],c=x[h+2]-x[l+2],m=1/(Math.sqrt(a*a+b*b+c*c)||1)
  for(let side=0;side<step;side++){
   const q=i+3*side,r=k+4*side
   p[q]=x[j];p[q+1]=x[j+1];p[q+2]=x[j+2]
   f[r]=a*m;f[r+1]=b*m;f[r+2]=c*m
  }
  if(t===N)t=-1
 }
 position.needsUpdate=flow.needsUpdate=true
}
export function mountField({model,read,prepare,draw,content,frameCurve,save,rows,notify,reveal,snapshot}){
 let job=null,result=null,groups=[],frames={},phase='initial',current=[],marked=false
 const focus=new T.Group();content.add(focus)
 const badge=$('fieldBadge')
 const tab=k=>{reveal();document.querySelector('[data-panel='+k+']').click();$('workList').hidden=true;$('workspace').setAttribute('aria-expanded','false')}
 function open(){tab('experiments');$('fieldTray').scrollIntoView({block:'nearest'})}
 $('workspace').onclick=()=>{$('workList').hidden=!$('workList').hidden;$('workspace').setAttribute('aria-expanded',!$('workList').hidden)}
 document.addEventListener('click',ev=>{if(!ev.target.closest('#switcher'))close()})
 function close(){$('workList').hidden=true;$('workspace').setAttribute('aria-expanded','false')}
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!$('workList').hidden){close();$('workspace').focus()}})
 $('workspaceStudio').onclick=()=>tab('shape')
 $('workspaceTrials').onclick=$('checkField').onclick=$('jumpField').onclick=badge.onclick=open
 function scope(){
  const {ids,s,ss}=read()
  const count=ss.reduce((a,h)=>a+(model.rootData(h.id)?.hairs||0),0)
  $('fieldScope').textContent=(s.patch?'Two-loc patch':'Full head')+' · Day '+s.ageDays+' · '+(count?fmt(count)+' hairs':ss.length+' sections')+' · '+s.gravity+' m/s². Press '+ids.join(' + ')+'.'+(s.cross?' X01 is a separate demo strand. It is excluded.':'')
  if(!job&&!result&&!$('fieldStatus').dataset.touched)status(s.patch?'Compare the same hairs with and without a press.':'All sections participate. A full run can take several minutes. You can orbit or cancel while it runs.')
 }
 function status(text,err=false){
  $('fieldStatus').textContent=text;$('fieldStatus').dataset.error=String(err)
 }
 function clearTrace(){
  for(const c of focus.children){c.geometry.dispose();c.material.dispose()}
  focus.clear();marked=false;$('hideContact').hidden=$('fieldTracked').hidden=true;draw()
 }
 function stop(){
  job?.terminate();job=null
  for(const id of ['fieldRun','fieldTwin','fieldAmp','fieldMu','fieldSteps'])$(id).disabled=false
  $('fieldProgress').hidden=$('fieldCancel').hidden=true
 }
 function reset(reason='',silent=false){
  if(!result&&!job&&!groups.length){if(!reason)delete $('fieldStatus').dataset.touched;return}
  stop();clearTrace()
  if(phase!=='initial'&&frames.initial)groups.forEach((g,k)=>install(g,frames.initial[k]))
  groups=[];result=null;frames={};current=[];framePairs=[];phase='initial'
  $('fieldRegion').replaceChildren();$('fieldSearch').value='';$('fieldPair').replaceChildren();$('fieldResults').hidden=badge.hidden=true
  if(reason){status(reason);$('fieldStatus').dataset.touched='true'}
  else{delete $('fieldStatus').dataset.touched;scope()}
  if(reason&&!silent)notify(reason)
  draw()
 }
 function failed(text){reset('',true);status(text,true);$('fieldStatus').dataset.touched='true';badge.hidden=true}
 async function begin(){
  const inputs=[$('fieldMu'),$('fieldAmp')]
  if(inputs.some(i=>i.value===''||!i.reportValidity())){status('Check the press and friction values before running.',true);return}
  const {s,ss,ids,free}=read()
  if(free){status('Regroup individually released hairs first. Their edited poses have a different material history.',true);return}
  if(!s.arealRoots||!s.coherentRoots){status('Use grouped, area-based roots in Growth before running a contact trial.',true);return}
  if(capacity(ss,s).points>42000000){
    status('All root samples exceed the 32-bit field memory. Crop the selected pair to test its full geometry.',true)
    return
  }
  reset('',true)
  if(await prepare()===false)return
  const {gravity}=read()
  const points=ids.map(id=>ss.find(h=>h.id===id).p)
  const axis=new T.Vector3(...points[1]).sub(new T.Vector3(...points[0])).normalize().toArray()
  const config={gravity,axis,amplitudeMm:Number($('fieldAmp').value)/1000,friction:Number($('fieldMu').value),steps:Number($('fieldSteps').value),compare:$('fieldTwin').checked}
  const input=structuredClone(snapshot())
  groups=ss.map(h=>model.raw(h.id))
  if(groups.some(g=>!g?.userData?.freeMask)){failed('Root geometry is unavailable. Switch to Hair and retry.');return}
  const sections=ss.map((h,k)=>dimensions(h.id,groups[k]))
  const total=sections.reduce((a,c)=>a+c.n,0)
  if(total>42000000){failed('This field exceeds the 32-bit solver memory. No sampling applied. Select a smaller area or reduce density.');return}
  for(const id of ['fieldRun','fieldTwin','fieldAmp','fieldMu','fieldSteps'])$(id).disabled=true
  $('fieldProgress').hidden=$('fieldCancel').hidden=badge.hidden=false
  $('fieldProgress').value=0;badge.textContent='Preparing contact trial…'
  status('Building the material field for '+fmt(total)+' points…')
  $('fieldStatus').dataset.touched='true'
  const url=URL.createObjectURL(new Blob([$('fieldWorker').textContent],{type:'text/javascript'}))
  let handle
  try{job=handle=new Worker(url)}catch(e){failed(e.message);return}finally{URL.revokeObjectURL(url)}
  const wasm=Uint8Array.from(atob($('fieldWasm').textContent.trim()),c=>c.charCodeAt(0))
  handle.onerror=e=>{if(handle===job)failed(e.message||'Worker stopped. Reduce the area and retry.')}
  handle.onmessage=({data:m})=>{
   if(handle!==job)return
   try{
    if(m.type==='request'){
     const k=m.index,values=pack(groups[k])
     $('fieldProgress').value=.15*(k+1)/sections.length
     status('Loading '+sections[k].id+' · '+(k+1)+' of '+sections.length+' sections')
     handle.postMessage({type:'section',index:k,values,config},[values.x.buffer,values.r.buffer,values.free.buffer])
    }else if(m.type==='progress'){
     const f=.15+.85*m.done/m.total
     $('fieldProgress').value=f;status(m.text);badge.textContent='Contact trial · '+Math.round(f*100)+'%'
    }else if(m.type==='pose')frames[m.phase]=m.arrays
    else if(m.type==='failure')failed(m.text)
    else if(m.type==='done'){
     frames.initial=groups.map(g=>pack(g).x)
     frames.released=m.positions
     result={...m.result,input}
     stop();$('fieldResults').hidden=false
     show('released')
     if(!$('experiments').hidden)$('fieldResults').scrollIntoView({block:'nearest'})
    }
   }catch(e){failed(e.message)}
  }
  handle.postMessage({type:'start',wasm,sections,settings:s,pair:ids},[wasm.buffer])
 }
 function contact(selected=false,follow=false){
  const item=current[Number($('fieldPair').value)]
  clearTrace()
  if(!item){$('fieldGap').textContent='No match in this frame.';return}
  $('fieldGap').textContent=(item.gapMm<0?'Overlap ':'Gap ')+um(Math.abs(item.gapMm))+' · edges '+item.edgeA+' / '+item.edgeB+' · unresolved'
  if(item.outside)$('fieldGap').textContent='Outside the 1 µm band in this frame. Both paths are still shown.'
  if(!selected)return
  $('fieldTracked').hidden=false
  $('fieldTracked').textContent=item.a+' × '+item.b+' · '+(item.outside?'Outside the 1 µm band':$('fieldGap').textContent)
  let points=[]
  for(const [i,id] of [item.a,item.b].entries()){
   const [root,hair]=id.split('/H'),k=Number(hair)-1,g=model.gather(root)
   const {N}=g.userData,p=g.attributes.position.array
   const line=Array.from({length:N+1},(_,t)=>new T.Vector3().fromArray(p,(k*(N+1)+t)*6))
   points.push(...line.map(q=>q.toArray()))
   const color=i?0x16dbff:0xffae36,material=new T.LineBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true})
   const stem=new T.Line(new T.BufferGeometry().setFromPoints(line),material)
   stem.renderOrder=950;focus.add(stem)
   if(item.outside)continue
   const j=i?item.edgeB:item.edgeA
   const dot=line[j].clone().lerp(line[j+1],i?item.beta:item.alpha)
   const sphere=new T.Mesh(new T.SphereGeometry(.105,12,8),new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true}))
   sphere.position.copy(dot);sphere.renderOrder=951;focus.add(sphere)
  }
  marked=item;$('hideContact').hidden=false
  if(!follow)frameCurve(points,item.a.split('/')[0])
  draw()
 }
 function show(name){
  if(!result||!frames[name])return
  const keep=marked
  phase=name
  groups.forEach((g,k)=>install(g,frames[name][k]))
  const frame=name==='control'?result.control.released:name==='initial'?result.initial:result.loaded[name]
  const m=frame.metrics,{scope:s,config:c}=result
  for(const b of all('[data-frame]')){b.hidden=!frames[b.dataset.frame];b.setAttribute('aria-pressed',b.dataset.frame===phase)}
  const title={initial:'Start',held:'Hold',released:'Release',control:'Control'}[name]
  badge.hidden=false;badge.textContent=title+' · '+fmt(m.betweenHairPairs)+' hair pairs'
  const data=[['Between-section hair pairs',fmt(m.betweenHairPairs)],['All edge overlaps',fmt(m.overlaps)],['Over 10 µm',fmt(m.over10um)],['Deepest overlap',um(m.maxOverlapMm)],['Fixed pore pairs overlapping',fmt(m.porePairOverlaps)],['Scalp intrusion',um(m.maxSkinIntrusionMm)],['Root drift',um(m.maxPoreDriftMm)],['Max hair / edge strain',pct(m.maxHairStrain)+' / '+pct(m.maxEdgeStrain)+'%']]
  if(name==='released'||name==='control'){
   const match=(name==='control'?result.control:result.loaded).sharedAfterRelease
   data.push(['Shared hair / edge pairs',fmt(match.hairPairs)+' / '+fmt(match.edgePairs)])
   if(result.differences)data.push(['Peak press–control difference',um(Math.max(...result.differences.map(a=>a.maxMm)))])
  }
  rows('fieldMetrics',data)
  const controls=result.control?.released.metrics
  $('fieldCompare').textContent=controls&&['released','control'].includes(name)?
    'At release, '+fmt(result.loaded.released.metrics.betweenHairPairs)+' pairs are within 1 µm with the press and '+fmt(controls.betweenHairPairs)+' without it.':''
  $('fieldCompare').hidden=!$('fieldCompare').textContent
  framePairs=frame.pairs
  $('fieldPairRow').hidden=!framePairs.length&&!keep
  const region=$('fieldRegion'),selection=region.value
  const wanted=result.input.pair.slice().sort().join(' + ')
  const plus=frame.matrix.map(t=>({id:t.sections.split(' + ').sort().join(' + '),n:t.hairPairs}))
  plus.sort((a,b)=>a.id===wanted?-1:b.id===wanted?1:a.id.localeCompare(b.id))
  region.replaceChildren(...plus.map(a=>new Option(a.id+' · '+fmt(a.n),a.id)))
  if(keep&&!$('fieldSearch').value.trim()&&!plus.some(a=>a.id===selection))region.add(new Option(selection+' · 0',selection))
  if(plus.some(a=>a.id===selection)||keep&&!$('fieldSearch').value.trim())region.value=selection
  selectPairs(keep)
  status(fmt(s.hairs)+' hairs · '+c.amplitudeMm.toFixed(3)+' mm · μ '+c.friction+' · '+result.releaseTimeMs.toFixed(1)+' ms each phase')
  $('fieldRisk').textContent=(m.overlaps?'Residual overlaps remain. ':'')+(s.unmappedVertices?fmt(s.unmappedVertices)+' points outside the scalp map. ':'')+'No crossing is classified as resolved.'
  draw()
 }
 let framePairs=[]
 function selectPairs(keep=false){
  const was=$('fieldPair').selectedOptions[0]?.textContent
  const region=$('fieldRegion'),query=$('fieldSearch').value.trim().toUpperCase()
  region.disabled=!!query
  current=framePairs.filter(a=>query?a.a.includes(query)||a.b.includes(query):
    [a.a.split('/')[0],a.b.split('/')[0]].sort().join(' + ')===region.value)
  current.sort((a,b)=>a.gapMm-b.gapMm)
  const message=$('fieldTurnover')
  message.hidden=true
  if(result.control&&!query&&region.value){
   const inRegion=q=>[q.a.split('/')[0],q.b.split('/')[0]].sort().join(' + ')===region.value
   const labels=rows=>new Set(rows.filter(inRegion).map(q=>q.a+'|'+q.b))
   const a=labels(result.loaded.released.pairs),b=labels(result.control.released.pairs)
   let shared=0
   for(const label of a)if(b.has(label))shared++
   message.textContent='At release in this region · '+fmt(shared)+' pairs in both runs · '+fmt(a.size-shared)+' press only · '+fmt(b.size-shared)+' control only'
   message.hidden=false
  }
  const note=$('fieldSearchNote')
  note.textContent=query?(current.length>1800?'Type more of the ID':current.length?fmt(current.length)+(current.length===1?' match':' matches'):'No match in frame'):''
  $('fieldSearch').setAttribute('aria-invalid',String(!!query&&!current.length))
  if(query&&document.activeElement===$('fieldSearch'))note.scrollIntoView({block:'nearest'})
  const list=$('fieldPair')
  if(query&&current.length>1800){
   $('fieldPairLabel').textContent=fmt(current.length)+' matches · enter more of the ID'
   list.replaceChildren();list.disabled=$('focusContact').disabled=true
   clearTrace();$('fieldGap').textContent='';return
  }
  $('fieldPairLabel').textContent=fmt(current.length)+' hair pairs · deepest first'
  const outside=keep&&!current.some(a=>a.a===keep.a&&a.b===keep.b)
  if(outside)current.push({a:keep.a,b:keep.b,outside:true})
  list.disabled=$('focusContact').disabled=!current.length
  list.replaceChildren(...current.map((a,k)=>new Option(a.a+' × '+a.b,k)))
  const choice=current.findIndex(a=>keep?a.a===keep.a&&a.b===keep.b:a.a+' × '+a.b===was)
  if(choice>=0)list.value=choice
  contact(keep&&choice>=0,!!keep)
 }
 $('fieldSearch').oninput=()=>selectPairs()
 $('fieldRegion').onchange=()=>selectPairs()
 $('fieldRun').onclick=begin
 $('fieldCancel').onclick=()=>reset('Trial canceled. The case was preserved.',true)
 $('fieldClear').onclick=()=>reset()
 $('fieldExport').onclick=()=>{if(result)save('LocLab-Contact-'+result.input.settings.seed+'-day'+result.input.settings.ageDays,result)}
 $('fieldPair').onchange=()=>contact(true)
 $('focusContact').onclick=()=>contact(true)
 $('hideContact').onclick=()=>{clearTrace();selectPairs()}
 for(const b of all('[data-frame]'))b.onclick=()=>show(b.dataset.frame)
 return {get active(){return !!(job||result)},sync:scope,clear:()=>reset('Trial closed because the model changed.'),inspect:()=>result,
  importTrial(o){
   const c=o.config
   if(!c||typeof c.compare!=='boolean'||!Number.isFinite(c.friction)||c.friction<0||c.friction>1||!Number.isFinite(c.amplitudeMm)||c.amplitudeMm<0||c.amplitudeMm>.24||![4,8,16].includes(c.steps))throw Error('Invalid trial configuration')
   $('fieldMu').value=c.friction;$('fieldAmp').value=Math.round(c.amplitudeMm*1000);$('fieldTwin').checked=c.compare;$('fieldSteps').value=c.steps
   open();status('Trial input restored. Run again to recompute the frames.');notify('Trial input restored')
  }}
}
