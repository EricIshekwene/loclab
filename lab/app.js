import {sameLinks} from './felting.js'
import {capacity,chooseSize} from './capacity.js'
import {mountSettings} from './controls.jsx'
import {uploader} from './upload.js'
import {loading} from './loading.js'
import {mountField} from './field/view.js'
import {reference,continueGrowth} from './continuation.js'
import {mountParting} from './parting/view.js'
let fieldStudy=null,parting=null
import {drawPlan,firstUnused,checkedViews,trialKey} from './draw-study.js'
import {mountSeries} from './series.js'
import {releasePose} from './release-pose.js'
import {individualScene,sample,free,gripAt,materialLength,checkRecords,closestHair,geometryFor,trace} from './individual.js'
import {footprint,production,hairId,sectionLedger} from './follicles.js'
import {resetFilament,poseFilament,filamentFlexure} from './filament.js'
import {advanceReleased} from './filament-motion.js'
import {mountTimeline} from './timeline.js'
import {rootDefaults,wearBounds} from './wear.js'
import {timeBounds} from './growth.js'
import * as T from 'three'
import {referencePlane, axes} from './navigation.js'
import {draws, extra, fields, makeInventory, makePairInventory, varied, shuffleSeed, plan, splitFor, unusedRound} from './design.js'
import {clearance} from './clearance.js'
import {makeProbes, advance, anchor, poseTip, validateProbes} from './probes.js'
import {partition} from './grid.js'
import {makeModel,pair} from './model.js'
import {adjacent} from './grid.js'
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)], V=T.Vector3,Q=T.Quaternion,E=window.LabEngine
const {min,max,abs,sin,cos,PI,round}=Math,clamp=(x,a,b)=>min(b,max(a,x)),v=a=>new V(...a)
const base={...extra,...rootDefaults,balancedOverhang:true,naturalLocking:true,joinRoots:true,cohesion:1,cycling:true,productionKey:0,fieldGrowth:true,coherentRoots:true,organicShaft:true,refinePose:true,taperRoot:true,arealRoots:true,idlePct:12,hairSpreadPct:24,fibreDensity:194,count:134,stage:3,diameter:8,length:151,growth:9,gravity:9.81,seed:2026,variation:.75,part:.35,bend:.5,patch:false,width:1,depth:1,frizz:.65,cross:false,finish:.7,curl:.3,tip:.45,pattern:0,lengthSpread:.75,diameterSpread:.75,stiffness:.52,damping:.4,density:130}
const independent=document.body.dataset.workspace==='pair'
const workspace=independent?'pair':'head'
const inventoryFor=(settings,pins,pairIDs,legacy=false)=>independent?
 makePairInventory(E,settings,pins,pairIDs,legacy):makeInventory(E,settings,pins,legacy)
const defaults=['gravity','density','damping','stiffness','width','depth'],stages=['Starter','Budding','Teen','Mature','Rooted'],lengths=[42,72,109,151,206]
let s={...base,patch:independent},locks=new Set(defaults),ss=[],inventory=[],ids=pair.slice(),mode='orbit',selected='',shift=[0,0,0],undo=null,action=null
let edits={},probes=[],archive=new Map(),study=null,baseline=null,peaks={},generatedAt=9.81,changed=false,pendingTrial=null
const active=()=>ids.includes(selected)?selected:ids[0], other=()=>ids.find(x=>x!==active())
const headState=()=>({position:pos.toArray(),quaternion:rot.toArray()})
const clone=x=>structuredClone(x)
const canvas=$('viewport'),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.5,4000)
camera.up.set(0,0,1)
// Native MSAA on Mesa llvmpipe leaves bright 64 px tile boundaries in
// dense line passes. Resolve four subpixels in the compositor on that
// driver. Keep native MSAA on other GPUs, including HiDPI Macs.
function tileWorkaround(){
 const probe=document.createElement('canvas')
 probe.width=probe.height=1
 const gl=probe.getContext('webgl2')
 if(!gl)return false
 try{
   const info=gl.getExtension('WEBGL_debug_renderer_info')
   return !!info&&/llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
 }finally{gl.getExtension('WEBGL_lose_context')?.loseContext()}
}
const supersample=tileWorkaround()
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:!supersample,preserveDrawingBuffer:true})
renderer.setPixelRatio(devicePixelRatio*(supersample?2:1));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
const pivot=new T.Group(),content=new T.Group(),C=new V(0,8,53),pos=new V(),rot=new Q(),targetP=new V(),targetQ=new Q()
scene.add(pivot);pivot.add(content);content.position.copy(C).negate()
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
const gate=loading(canvas,renderer),stageBuffers=uploader(renderer)
const ground=referencePlane(scene)
const model=makeModel(content,()=>{renderer.shadowMap.needsUpdate=true;draw()},independent),ray=new T.Raycaster()
scene.add(new T.HemisphereLight(0xfff7ed,0xe9e7f5,1.37))
let released=[],hairIdNow='',hairGrab=null
let hairPreview=null
const drawIndividual=individualScene(content)
const visibleHairs=()=>released.filter(r=>ss.some(h=>h.id===r.owner))
const currentHair=()=>visibleHairs().find(r=>r.id===hairIdNow)
const selectedOwner=()=>inventory.find(h=>h.id===active())
const gripValue=()=>+$('hairGrip').value
function refreshHairGeometry(){
 model.reserve(released)
 const view=visibleHairs()
 if(hairPreview)view.push(hairPreview)
 drawIndividual(view,hairPreview?.id||(mode==='hair'?hairIdNow:''),hairPreview?100:gripValue(),height/canvas.clientHeight)
}
function resetHairFrames(hard=true){
 const frame=headState()
 for(const r of released)if(hard||!equalState(frame,r.state.frame))resetFilament(r.state,frame)
}
// A serial only names a specific follicle within its original seeded grid.
function resetHandling(){
 released=[];hairIdNow='';hairPreview=null;hairGrab=null
 $('hairSerial').dataset.owner=''
 if(mode==='hair'||mode==='pickhair')mode='orbit'
}
function replant(resetIDs){
 if(!released.length)return
 const cache=new Map(),next=[]
 for(const r of released){
   const h=inventory.find(h=>h.id===r.owner)
   if(resetIDs||!h||r.serial>=footprint(h,s).hairs)continue
   const key=h.id+'/'+r.patch
   if(!cache.has(key))cache.set(key,geometryFor(h,s,r.patch))
   const current=production(s,h,r.serial)
   if((current.generation??0)!==(r.generation??0)||current.generation&&!current.activeMm)continue
   try{next.push(free(h,r.serial,cache.get(key),s,headState(),r.material,r.patch))}
   catch{toast('A released hair could not be carried forward. Undo restores the previous case.')}
 }
 for(const g of cache.values())g.dispose()
 if(next.length!==released.length)toast('Changed follicles regrouped · Undo restores them')
 released=next
 if(!currentHair()){hairIdNow='';if(mode==='hair')mode='orbit'}
}
function crossings(){
 return relevant().flatMap((h,i,owners)=>trace(h,model.raw(h.id),owners[1-i],released,s))
}
function hairPanel(){
 if(!ss.length||gate.pending)return
 const h=selectedOwner(),f=currentHair(),list=visibleHairs()
 const g=model.raw(h.id),total=g?.userData.hairs||footprint(h,s).hairs
 const input=$('hairSerial')
 if(input.dataset.owner!==h.id){input.dataset.owner=h.id;input.value=f?.owner===h.id?f.serial+1:1}
 input.max=total;input.value=clamp(round(+input.value),1,total)
 $('hairCount').textContent='of '+total
 $('prevHair').disabled=+input.value===1;$('nextHair').disabled=+input.value===total
 $('strandTitle').textContent=h.id+' · Scalp hair'
 $('strandsPanel').classList.toggle('active',!!f);pressed($('hairTool'),mode==='hair'||mode==='pickhair');pressed($('pickHair'),mode==='pickhair')
 const serial=+input.value-1,stats=production(s,h,serial)
 $('hairInstruction').textContent=hairId(h,serial)+' · '+(stats.phase?stats.phase+' · generation '+(stats.generation+1)+' · ':'')+
   (stats.paused?'Paused':stats.rate.toFixed(3)+' mm/day')+' · '+(stats.activeMm??stats.produced).toFixed(2)+' mm new growth'+
   (stats.generation?' · '+stats.shedMm.toFixed(2)+' mm previously shed':'')
 $('strandInfo').hidden=!list.length||!!hairPreview
 const menu=$('heldHair')
 menu.replaceChildren(...list.map(p=>new Option(p.id,p.id)))
 if(!f&&list.length){
   const empty=new Option('Select a free hair','')
   empty.disabled=true
   menu.prepend(empty)
 }
 menu.value=f?.id||''
 const trips=crossings()
 $('findTrip').disabled=!trips.length
 const range=s.coherentRoots?'the full generated root hair':'the first 10 mm'
 $('findTrip').title='Check '+range+'. Inspect the hair after pulling to see its current position.'
 $('tripScope').textContent='Projected along '+range+'. Candidates remain unresolved after a pull.'
 $('tripExport').disabled=!trips.length
 $('tripPreview').disabled=!trips.length
 $('tripPreview').textContent=!g?'Open Hair or Roots to check crossings':trips.length?trips.length+' hairs project into the other section  →':'No projected entries between these roots'
 if(s.cross)$('tripPreview').textContent+=' · excludes X01'
 $('tripPreview').title=ids.join(' and ')+(g?' · Generated paths only · Click to inspect a candidate':' · Guides do not show individual crossings')
 $('tripLabel').textContent=g?trips.length+' initial candidates':'Hair view required'
 $('takeHair').textContent=released.some(r=>r.id===hairId(h,serial))?'Resume pull':'Pull this hair'
 $('material').disabled=$('putHair').disabled=$('releaseHair').disabled=$('exportHair').disabled=!f
 $('hairGrip').disabled=$('hairGripNum').disabled=!f
 $('hairGripNum').value=$('hairGrip').value;fill($('hairGrip'))
 $('hairMetrics').replaceChildren()
 if(f){
   $('material').value=f.material
   const j=gripAt(f,gripValue())
   rows('hairMetrics',[['Contour',materialLength(f).toFixed(2)+' mm'],['Diameter',(f.diameterMm*1000).toFixed(1)+' µm'],['Grip from scalp',f.state.lengths.slice(0,j).reduce((a,b)=>a+b,0).toFixed(2)+' mm']])
 }
}
function revealPanel(){
 expand(false);document.querySelector('[data-panel=test]').click()
 $('strandsPanel').scrollIntoView({block:'start'})
}
async function enableGather(){
 if(gate.busy&&!await gate.ready)return false
 parting?.clear()
 fieldStudy?.clear()
 pause(false)
 if($('display').value==='guide')$('display').value='hair'
 // Refresh the material buffer at the actual paused guide pose before picking.
 if(!model.raw(active())||changed)paint()
 return gate.ready
}
async function take(k,zoom=true){
 if(!await enableGather())return
 const h=selectedOwner(),g=model.gather(h.id)
 if(!g||!Number.isInteger(k)||k<0||k>=g.userData.hairs){toast('Select a valid hair number');return}
 let f=released.find(r=>r.id===hairId(h,k))
 if(!f){
   if(!g.userData.lengths?.[k]&&s.arealRoots){toast('This pore just shed. Advance time for new growth.');return}
   if(released.length>=32){toast('Regroup one of the 32 free hairs first');return}
   try{f=releasePose(h,k,g,s,headState(),$('material').value,ss.filter(t=>t!==h))}catch(e){toast('Unable to release this hair · check its shape');return}
   mark();released.push(f)
 }
 selected=h.id;hairPreview=null;hairIdNow=f.id;$('hairSerial').value=k+1
 setMode('hair');model.reserve(released)
 if(zoom)frameCurve(f.state.line,h.id)
 revealPanel();hairPanel();draw()
}
function pickOne(e){
 const box=canvas.getBoundingClientRect()
 ray.setFromCamera({x:(e.clientX-box.left)/box.width*2-1,y:1-(e.clientY-box.top)/box.height*2},camera)
 const local=ray.ray.clone().applyMatrix4(content.matrixWorld.clone().invert())
 const h=selectedOwner(),g=model.gather(h.id)
 if(!g)return
 const k=closestHair(g,local,max(.14,height/box.height*5),new Set(released.filter(r=>r.owner===h.id).map(r=>r.serial)))
 if(k<0)toast('Tap a visible scalp hair in '+h.id)
 else take(k,false)
}
$('hairTool').onclick=()=>take(+$('hairSerial').value-1)
$('takeHair').onclick=$('hairTool').onclick
$('pickHair').onclick=async()=>{if(!await enableGather())return;selected=active();focus();setMode('pickhair');toast('Tap a scalp hair in '+selected)}
$('trackHair').onclick=async()=>{
 if(!await enableGather())return
 const h=selectedOwner(),k=+$('hairSerial').value-1,r=released.find(r=>r.id===hairId(h,k))
 if(r){hairIdNow=r.id;setMode('hair');frameCurve(r.state.line,h.id)}
 else{
   setMode('orbit')
   const info=sample(h,k,model.gather(h.id)),points=info.points
   hairPreview={id:hairId(h,k),diameterMm:info.diameterMm,state:{line:points,lengths:points.slice(1).map((p,i)=>v(p).distanceTo(v(points[i])))}}
   frameCurve(points,h.id);hairPanel()
   $('hint').textContent='Preview · Pull this hair frees the highlighted fibre'
 }
}
$('heldHair').onchange=e=>{
 const r=released.find(v=>v.id===e.target.value)
 if(!r)return
 choose(r.owner);take(r.serial)
}
function changeSerial(){
 if(mode==='hair'||hairPreview)setMode('orbit')
 hairPanel()
}
$('hairSerial').onchange=changeSerial
for(const [id,dx] of [['prevHair',-1],['nextHair',1]])$(id).onclick=()=>{$('hairSerial').value=+$('hairSerial').value+dx;changeSerial()}
let lastTrip=''
$('tripExport').onclick=()=>file('LocLab-crossings-'+s.seed+'-day-'+s.ageDays,{
 version:'LocLab.Part.1',pair:ids.slice(),settings:{...s},edits,scope:s.coherentRoots?'generated root paths':'first 10 mm',
 notes:'Angular projection of generated geometry. First sample distance in mm from the pore. Pulls do not certify separation. X01 is a separate optional crossing.',
 status:'unresolved',entries:crossings()})
function previewTrip(){
 document.querySelector('[data-panel=test]').click()
 $('findTrip').click()
}
$('findTrip').onclick=()=>{
 const list=crossings(),entry=list[(list.findIndex(e=>e.id===lastTrip)+1)%list.length]
 if(!entry)return
 lastTrip=entry.id
 choose(entry.owner)
 $('hairSerial').value=entry.serial+1;hairPanel();$('trackHair').click()
 toast(entry.id+' · projected excursion · unresolved')
}
$('material').onchange=e=>{
 const r=currentHair();if(!r)return
 pause(false);mark()
 r.material=e.target.value;r.state.effectiveFlexure=filamentFlexure[r.material];resetFilament(r.state,headState())
 hairPanel()
}
$('hairGripNum').onchange=e=>{
 if(e.target.validity.valid)$('hairGrip').value=e.target.value
 hairPanel();draw()
}
$('hairGrip').oninput=()=>{hairPanel();draw()}
$('releaseHair').onclick=()=>{if(playing){pause();return}hairGrab=null;setMode('hair');play()}
$('putHair').onclick=()=>{
 pause(false);mark();released=released.filter(r=>r.id!==hairIdNow)
 hairIdNow=visibleHairs()[0]?.id||''
 model.reserve(released);setMode('orbit');draw()
}
$('exportHair').onclick=()=>{
 const f=currentHair()
 if(f)file(f.id.replace('/','-'),{version:'LocLab.Fibre.1',units:'mm',head:headState(),day:s.ageDays,production:production(s,inventory.find(h=>h.id===f.owner),f.serial),gripPercent:gripValue(),record:f})
}

let keyLight
function lamp(color,p,intensity,cast=false){
 let l=new T.DirectionalLight(color,intensity);l.position.set(...p);scene.add(l);l.castShadow=cast
 if(cast){keyLight=l;scene.add(l.target);l.shadow.mapSize.setScalar(2048);l.shadow.radius=6.2;l.shadow.intensity=.53;Object.assign(l.shadow.camera,{left:-290,right:290,top:290,bottom:-290,near:1,far:1600});l.shadow.normalBias=.37;l.shadow.bias=-.00013;l.shadow.camera.updateProjectionMatrix()}
}
lamp(0xffecdb,[-350,-470,530],2.7,true);lamp(0xffeddd,[200,450,380],3.7);lamp(0xe1eeff,[500,-220,170],.88)
let recording=null,probeGrab=null
function recordStart(){
 recording={format:'LocLab.Motion.3',start:structuredClone(snapshot()),dt:1/90,frames:[]}
 $('motion').disabled=true
}
function recordFrame(){
 if(!recording)return
 
 recording.frames.push([pos.toArray(),rot.toArray(),grab,s.gravity,s.stiffness,s.damping,s.density,probeGrab,hairGrab])
 $('motion').disabled=false;if(recording.frames.length===2700){pause();toast('30 simulated seconds recorded · export under Inspect')}
}
function recordEnd(){
 if(recording?.frames.length&&!recording.end)recording.end=structuredClone(snapshot())
}
const testHairs=Array.from({length:2},(_,i)=>{
 const path=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x291e1b}))
 const tip=new T.Mesh(new T.SphereGeometry(1,12,8),new T.MeshBasicMaterial({color:0x109b87,depthTest:false}))
 path.frustumCulled=false;path.renderOrder=12;tip.renderOrder=13;content.add(path,tip)
 return {path,tip}
})
function showProbes(){
 probes.forEach((p,i)=>{
   let {path,tip}=testHairs[i],on=mode===p.id
   path.visible=on||$('showProbes').checked
   let points=path.geometry.attributes.position
   if(points?.count!==p.line.length)path.geometry.setFromPoints(p.line.map(v))
   else{p.line.forEach((a,k)=>points.setXYZ(k,...a));points.needsUpdate=true}
   path.material.color.setHex(on?0x00ac94:0x291e1b);path.material.depthTest=!on
   tip.visible=on;tip.position.fromArray(p.line.at(-1))
   tip.scale.setScalar(max(.45,min(2,height*.006)))
 })
}
let pitch=.23,yaw=.35,height=430,center=new V(),aspect,dirty=true,solver=null,playing=false,ticks=0,clock=0,grab=null,info,last=0
let staticPose=true
let autoFit=true,look='angle',flight=null,tracking=0
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
function draw(){dirty=true}
function pose(){pivot.position.copy(C).add(pos);pivot.quaternion.copy(rot);pivot.updateMatrixWorld(true)}
// Give the camera room to inspect a long guide end-on as well as side-on.
const maxView=260000,panLimit=200000
function cameraUpdate(){
 let h=height/2,w=h*aspect
 Object.assign(camera,{left:-w,right:w,top:h,bottom:-h})
 const radius=ss.reduce((m,h)=>max(m,h.L),0)+center.distanceTo(C)+pos.length()+210
 const distance=max(1100,radius)
 camera.far=max(4000,2*distance+800)
 camera.position.set(sin(yaw)*cos(pitch),-cos(yaw)*cos(pitch),sin(pitch)).multiplyScalar(distance).add(center)
 camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld()
 axes($('compass'),camera)
 const unit=height/canvas.clientHeight
 const step=[.1,.2,.5,1,2,5,10,20,25,50,100,200,500,1000,2000,5000,10000,20000,50000].filter(n=>n/unit<=78).pop()||.1
 $('ruler').textContent=step+' mm';$('ruler').style.width=step/unit+'px'
 draw()
}
function pressed(el,val){el.classList.toggle('on',val);el.setAttribute('aria-pressed',String(val))}
function camButtons(){
 for(const b of all('[data-look]'))pressed(b,b.dataset.look===look)
 for(const b of all('[data-layer]'))pressed(b,b.dataset.layer===$('display').value)
}
let studyCamera=null
function macroFit(){
 // Keep the 90-day view clear of both rows of tools. At the nominal
 // camera the roots and first bends span roughly 41 mm vertically.
 pitch=.69;yaw=.14
 const h=canvas.clientHeight,compact=innerWidth<=810||innerHeight<=500
 const short=innerWidth>=520&&innerHeight<=500
 const top=short?91:94,bottom=short?55:116
 height=max(57,57/aspect,compact?43*h/max(68,h-top-bottom):0)
 center.copy(v(ss[0].p).lerp(v(ss[1].p),.5));center.z+=7
 cameraUpdate()
 if(compact){
   center.addScaledVector(new V(0,1,0).applyQuaternion(camera.quaternion),4.8+(top-bottom)*height/(2*h))
   cameraUpdate()
 }
 studyCamera={center:center.clone(),height,width:canvas.clientWidth}
}
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const study=studyCamera
 if(study&&(!s.patch||autoFit||pitch!==.69||yaw!==.14||!study.center.equals(center)||height!==study.height))studyCamera=null
 if(studyCamera&&study.width!==w){
   aspect=w/h;renderer.setSize(w,h,false);macroFit();return
 }
 // For a hand-framed macro, preserve the span on the short axis. Folding
 // the inspector must not magnify the crown or cut off the outside edges.
 if(!autoFit&&aspect&&aspect!==w/h){
   const k=min(1,aspect)/min(1,w/h)
   if(k!==1){height=clamp(height*k,12,maxView);flight=null}
 }
 if(studyCamera)studyCamera.height=height
 aspect=w/h;renderer.setSize(w,h,false)
 if(autoFit&&ss.length)frame();else cameraUpdate()
}
function cameraLoad(){
 if(!s.patch&&!playing&&!gate.busy){
   gate.begin('Framing the full head')
   gate.assembled()
 }
}
function fly(fn,animate){
 const a={pitch,yaw,height,center:center.clone()};flight=null
 fn();cameraUpdate();camButtons()
 if(!s.patch)cameraLoad()
 // A single final view avoids queuing many expensive, superseded frames.
 if(!animate||reduce.matches||gate.busy)return
 const b={pitch,yaw,height,center:center.clone()}
 a.yaw=b.yaw+Math.atan2(sin(a.yaw-b.yaw),cos(a.yaw-b.yaw))
 flight={a,b,t:performance.now()};glide(flight.t)
}
function glide(now){
 let {a,b,t}=flight,u=clamp((now-t)/270,0,1);u=u*u*(3-2*u)
 yaw=a.yaw+(b.yaw-a.yaw)*u;pitch=a.pitch+(b.pitch-a.pitch)*u
 height=Math.exp(Math.log(a.height)*(1-u)+Math.log(b.height)*u)
 center.lerpVectors(a.center,b.center,u);cameraUpdate()
 if(u>=1)flight=null
}
function frame(one=null){
 pose();cameraUpdate()
 let B=new T.Box3(),inv=camera.quaternion.clone().invert()
 function include(p){B.expandByPoint(content.localToWorld(v(p)).applyQuaternion(inv))}
 const roots=$('display').value==='roots'
 for(let h of one?[one]:ss){
   let n=roots?Math.ceil((h.traits.growth+4)*h.line.length/h.L)+1:h.line.length
   for(let i=0;i<min(n,h.line.length);i++)include(h.line[i])
 }
 if(!one&&!s.patch&&!roots){
   for(let p of [[0,0,-146],[0,-76,-130],[0,95,-125],[-80,0,0],[80,0,0],[0,-105,0],[0,104,0]])include(p)
 }
 let size=B.getSize(new V()),pad=one?24:s.patch?19:22
 const small=innerWidth<=810,bar=!!(s.patch||selected),short=innerWidth>=520&&innerHeight<=500
 const top=short?(bar?92:54):small?(bar?96:54):60
 const bottom=short?58:small?116:bar?117:102
 const room=max(short?.28:small?.33:.53,1-(top+bottom)/canvas.clientHeight)
 const margins=small?(short?36:120):short?124:184
 height=clamp(max((size.x+pad)/aspect/max(.48,1-margins/canvas.clientWidth),(size.y+pad)/room,one?54:56),20,maxView)
 center.copy(B.getCenter(new V()).applyQuaternion(camera.quaternion)).addScaledVector(new V(0,1,0).applyQuaternion(camera.quaternion),(top-bottom)*.5*height/canvas.clientHeight)
 cameraUpdate()
}
function home(top=false,animate=false){
 const which=top?'top':'angle'
 view(which,animate)
}
function view(which,animate=true){
 autoFit=true;look=which
 fly(()=>{
   if(which){
     pitch=which==='top'?1.566:which==='angle'?(s.patch?.44:.29):.105
     yaw=which==='angle'&&!s.patch?.36:which==='back'?PI:0
   }
   frame()
 },animate)
}
function rayOffset(x,y,z=height){
 const r=canvas.getBoundingClientRect()
 return new V(x-r.x-r.width*.5,r.y+r.height*.5-y,0).multiplyScalar(z/r.height).applyQuaternion(camera.quaternion)
}
function zoom(a,from,to=from){
 flight=null;autoFit=false
 const start=height
 height=clamp(height*a,12,maxView)
 if(from)center.add(rayOffset(from.x,from.y,start)).sub(rayOffset(to.x,to.y)).clampLength(0,panLimit)
 cameraUpdate()
}
function relevant(){return ids.map(id=>inventory.find(h=>id===h.id))}
function changePair(pairIDs){
 if(pairIDs.every(id=>ids.includes(id)))return
 const resume=playing
 if(resume)pause(false)
 if(archive.has(pairIDs.slice().reverse().join()))pairIDs=pairIDs.slice().reverse()
 const key=ids.join()
 if(probes.length)archive.set(key,{shift,probes})
 const saved=archive.get(pairIDs.join())
 ids=pairIDs.slice();archive.delete(ids.join());undo=null
 probes=saved?.probes||makeProbes(relevant());shift=saved?.shift||[0,0,0]
 anchor(probes,relevant(),headState())
 if(mode==='x'||mode[0]==='F'||mode==='hair'||mode==='pickhair')setMode('orbit')
 if(s.cross&&!s.patch){
  model.updateCrossing(ss,s,ids,$('trace').checked,shift)
  renderer.shadowMap.needsUpdate=true;draw()
 }
 if(resume){selected=ids[0];play();toast('New pair · started a new motion recording')}
}
function crop(){
 for(let h of inventory){h.patch=false;delete h.patchBoxes}
 ss=s.patch?relevant():inventory
 if(s.patch)for(let h of ss){h.patch=true;h.patchBoxes=ss.map(t=>t.box)}
 if(!ss.some(h=>h.id===selected))selected=''
 if(mode==='hair'&&!currentHair())mode='orbit'
}
function alignLight(){
 const L=keyLight,focus=s.patch?content.localToWorld(v(ss[0].p).lerp(v(ss[1].p),.5)):new V(0,8,0).add(pos)
 const r=s.patch?112:290
 L.target.position.copy(focus);L.position.copy(focus).add(new V(-350,-470,530))
 L.shadow.radius=s.patch?4.1:6.2;L.shadow.intensity=s.patch?.72:.53
 L.shadow.normalBias=s.patch?.042:.35;L.shadow.bias=s.patch?-.000019:-.00013
 Object.assign(L.shadow.camera,{left:-r,right:r,top:r,bottom:-r})
 L.shadow.camera.updateProjectionMatrix()
}
let working=false,paintQueued=false,pendingFeed=null,feedStats=null
function feedReadout(){
 const el=$('growthAdvance'),a=feedStats
 el.hidden=!s.cycling
 el.textContent=a?('Day '+a.from+' → '+a.day+' · '+a.owners.join(' + ')+'. '+a.carried.toLocaleString()+' paths carried forward, '+(a.previouslyEmpty?a.previouslyEmpty+' previously empty, ':'')+a.renewed+(a.renewed===1?' pore renewed. ':' pores renewed. ')+a.remaining.pairs.toLocaleString()+(a.remaining.pairs===1?' pair touching':' pairs touching')+(a.stop&&Number.isFinite(a.remaining.peakMm)?' after '+a.sweeps+' passes ('+a.stop+'). Peak overlap '+(a.remaining.peakMm*1000).toFixed(1)+' µm.':'.')+' The part remains unresolved.'):
  'Advance time from a still Hair or Roots view to follow the selected pair. Regroup released hairs first. One contact step per date you apply.'
}
let approvedPoints=0
function paint(reuse=false){
 if(!working&&!reuse&&$('display').value!=='guide'&&s.arealRoots){
   const cost=capacity(ss,s)
   if((cost.points>32000000&&cost.points>approvedPoints)||cost.largest>60000000){
     working=true
     if(!gate.busy)gate.begin('Checking memory')
     chooseSize(cost,!s.patch).then(value=>{
       working=false
       if(value==='guide'){$('display').value='guide';pendingFeed=null}
       else if(value==='patch'){s.patch=true;crop();showControls();measure();if(autoFit)frame()}
       else approvedPoints=cost.points
       paint()
     }).catch(gate.fail)
     return
   }
 }
 if(working){paintQueued=true;return}
 parting?.clear()
 fieldStudy?.clear()
 hairPreview=null;renderer.shadowMap.needsUpdate=true;camButtons()
 const title=s.patch?'Preparing the patch':'Updating the view'
 const stats=gate.stats||(!reuse&&!playing&&!action?gate.begin(title):{action:title})
 renderer.renderLists.dispose()
 let work
 try{work=model.strands(ss,s,{chosen:selected,mode:$('display').value,quality:true,pairIDs:ids,
   trace:$('trace').checked,shift,progress:gate.progress,stats,stageBuffers:s.patch?null:stageBuffers})}catch(e){gate.fail(e);return}
 function finish(){
   working=false
   if(paintQueued){paintQueued=false;paint();return}
   gate.assembled();feedReadout();parting?.sync()
   showProbes();hairPanel();fieldStudy?.sync();draw()
 }
 if(pendingFeed){
   const previous=pendingFeed
   pendingFeed=null
   work=Promise.resolve(work).then(async()=>{
     if(paintQueued)return
     $('loadTitle').textContent='Following growth'
     $('loadDetail').textContent='Checking contact between '+ids.join(' and ')+'…'
     feedStats=await continueGrowth(previous,model,s,relevant())
   })
 }
 if(work){
   working=true
   if(!gate.busy)Object.assign(gate.begin(stats.action),stats)
   work.then(()=>{Object.assign(gate.stats,stats);finish()}).catch(gate.fail)
 }else finish()
}
function rows(id,data){
 $(id).replaceChildren(...data.map(([k,x])=>{
  const row=document.createElement('div');row.className='row'
  const a=document.createElement('span'),b=document.createElement('b')
  a.textContent=k;b.textContent=x;row.append(a,b);return row
 }))
}
function measure(){
 const c=clearance(ss)
 info={...E.metrics(ss),clearance:c}
 let {maxDrift,maxLengthError,maxSkinIntrusion,meanDrop}=info
 peaks.overlap=max(peaks.overlap||0,c.overlap)
 peaks.strain=max(peaks.strain||0,c.strain)
 peaks.skin=max(peaks.skin||0,maxSkinIntrusion)
 let warn=c.overlap>.1||maxSkinIntrusion>.1||c.strain>.01
 $('legend').classList.toggle('bad',warn||peaks.overlap>.1||peaks.skin>.1)
 $('stat').textContent=ss.length+' locs · '+(staticPose?'Static pose':s.gravity+' m/s²')+(ticks?' · '+(ticks/90).toFixed(2)+' s':'')+(warn?' · Check contact':peaks.overlap>.1||peaks.skin>.1?' · Earlier contact':'')
 let h=inventory.find(h=>h.id===active()),gap=v(h.p).distanceTo(v(inventory.find(t=>t.id===other()).p))
 rows('stats',[['Root spacing',gap.toFixed(2)+' mm'],[h.id+' length',h.L.toFixed(2)+' mm'],['Nominal diameter',(2*h.r).toFixed(2)+' mm'],['Root drift',maxDrift.toFixed(4)+' mm'],['Max length error',(100*maxLengthError).toFixed(3)+' %'],['Worst segment strain',(c.strain*100).toFixed(3)+' %'],['Mean drop, head axes',meanDrop.toFixed(2)+' mm'],['Nearest shaft gap',c.gap==null?'> 2 mm':c.gap.toFixed(3)+' mm'],...(c.ids.length?[['Nearest pair',c.ids.join(' + ')]]:[]),['Shell intrusion',maxSkinIntrusion.toFixed(3)+' mm'],['Peak overlap sampled',peaks.overlap.toFixed(3)+' mm'],['Peak skin intrusion',peaks.skin.toFixed(3)+' mm'],['Crossing X01',s.cross?'Unresolved':'Disabled'],['Simulation time',(ticks/90).toFixed(3)+' s']])
 rows('summary',[['Seed',s.seed],['Family',splitFor(s.seed)],['Pair',ids.join(' + ')],[independent?'Source grid size':'Locs on head',s.count],['Stage',stages[s.stage]],['Individual overrides',Object.keys(edits).length],['Mean drop',meanDrop.toFixed(2)+' mm'],['Peak skin intrusion',peaks.skin.toFixed(3)+' mm'],['Peak segment strain',(peaks.strain*100).toFixed(3)+' %']])
}
function syncPins(){
 let h=inventory.find(t=>t.id===active()),pins=edits[h.id]||{}
 $('pin').textContent='Apply to '+h.id
 $('which').textContent='Adjust '+h.id+(edits[h.id]?' · pinned':'')
 const values={diameter:2*h.r,length:h.history?.baseLength??h.L,growth:h.history?.baseLoose??h.traits.growth,rate:h.history?.rate??s.rate,u:h.offset[0],v:h.offset[1]}
 for(let k in fields){
  let el=$('pin'+k)
  el.value=pins[k]??'';el.placeholder=values[k].toFixed(k==='rate'?3:2)
 }
 $('unpin').disabled=!edits[h.id]
 $('ownership').textContent='F01 on '+ids[0]+' · F02 on '+ids[1]+'. Both attach at guide sample 1, just above the root.'
}
function showControls(){
 fieldStudy?.sync()
 syncRun();camButtons();syncPreset();hairPanel();syncTimeline(s,inventory,active());syncSeries(s,inventory,active(),edits)
 syncSettings(s,locks)
 $('seed').value=s.seed
 pressed($('full'),!s.patch);pressed($('patch'),s.patch)
 $('cross').checked=s.cross;$('xtool').disabled=$('trace').disabled=!s.cross
 $('idlist').replaceChildren(...ss.map(h=>new Option(h.id,h.id)));$('idlist').value=active()
 $('neighbor').replaceChildren(...ss.filter(h=>adjacent(inventory.find(t=>t.id===active()),h)).map(h=>new Option(h.id,h.id)));$('neighbor').value=other();$('choosePair').hidden=independent
 $('choosePair').textContent=s.patch?'Return to head':'Crop selected pair'
 syncPins();syncTrials()
 $('undo').disabled=!undo;$('locBar').hidden=!selected&&!s.patch&&mode!='x'&&mode[0]!=='F'
 $('selected').textContent=(s.patch?active()+' + '+other():active())+(mode==='x'?'   X01 · unresolved':mode[0]==='F'?'   '+mode+' · free tip':'')
}
function syncRun(){
 pressed($('static'),staticPose);pressed($('earth'),!staticPose&&s.gravity===9.81)
 $('play').title=playing?'Pause the current motion':staticPose?'Start live gravity from the held pose':'Resume live physics'
 $('play').textContent=playing?'Pause':'Play';$('play').dataset.action=playing?'pause':'play'
 $('play').setAttribute('aria-label',playing?'Pause':'Play');$('play').setAttribute('aria-pressed',String(playing))
 $('releaseHair').textContent=playing?'Pause release':'Play release'
 $('legend').classList.toggle('running',playing)
}
function checkpoint(){solver?.checkpoint()}
function pause(rebuild=true){
 let was=playing
 if(was){checkpoint();recordEnd()}
 playing=false;grab=null;probeGrab=null;hairGrab=null;solver=null;targetP.copy(pos);targetQ.copy(rot)
 syncRun()
 if(was)syncOrbit()
 if(was&&rebuild){model.transform(ss);renderer.shadowMap.needsUpdate=true;showProbes();draw();measure()}
}
function play(){
 if(playing)return
 parting?.clear()
 fieldStudy?.clear()
 if(hairPreview)setMode('orbit')
 staticPose=false;recordStart();solver=E.dynamics(ss,s);solver.reset(pos.toArray(),rot.toArray(),true)
 if(s.patch&&autoFit)tracking=ticks+220
 playing=true;changed=true;clock=0;last=performance.now();syncRun();setMode(mode);measure()
}
function generate(fit=true,resetIDs=false,before=null){
 feedStats=null;pendingFeed=before
 tracking=0
 if(s.gravity!==9.81)staticPose=false
 pause(false);ticks=0;shift=[0,0,0];action=null;peaks={};changed=false;generatedAt=s.gravity
 const stats=gate.begin(s.patch?'Updating the patch':'Building the full head')
 const start=performance.now()
 if(independent)s.patch=true
 inventory=inventoryFor(s,edits,resetIDs?pair:ids);archive.clear()
 stats.guides=inventory.length
 stats.inventoryMs=performance.now()-start
 if(resetIDs){ids=pair.slice();selected=''}
 if(mode==='x'||mode[0]==='F')mode='orbit'
 crop();replant(resetIDs);probes=makeProbes(relevant());anchor(probes,relevant(),headState())
 setMode(mode);paint();showControls();measure();if(fit&&autoFit)frame()
}
function mark(){
 checkpoint()
 undo=clone(snapshot());$('undo').disabled=false
}
function update(k,val){
 if(val===s[k]){showControls();return}
 fieldStudy?.clear()
 const dynamic=['gravity','stiffness','damping','density'].includes(k)
 if(dynamic&&(k!=='gravity'||playing||changed)){
  if(k==='gravity')staticPose=false
  s[k]=val;showControls();measure()
  if(!playing&&k==='gravity')toast('Play to apply gravity to this pose')
  return
 }
 pause(false);mark()
 if(k==='stage'){
  if(!locks.has('length'))s.length=lengths[val];else toast('Length stays locked at '+s.length+' mm')
  if(!locks.has('curl'))s.curl=[.8,.63,.46,.3,.21][val]
 }
 let reset=['count','pattern'].includes(k)
 if(reset){edits={};toast('New grid · crown pair restored · Undo returns to the previous case')}
 if(k==='seed')resetHandling()
 if(k==='slack'){s[k]=val;showControls();paint();measure();return}
 s[k]=val;generate(reset||['length','gravity','stage'].includes(k),reset)
}
function zeroMotion(){
 for(const h of ss)delete h.velocity
 changed=true;anchor(probes,relevant(),headState());paint();measure()
}
function integrate(){
 // Bound the input at the fixed solver rate. A jump in a mouse coordinate
 // should never turn into an instantaneous head rotation or a teleport.
 const da=rot.angleTo(targetQ),dp=pos.distanceTo(targetP)
 if(dp<.001)pos.copy(targetP);else pos.lerp(targetP,min(.135,3.2/dp))
 if(da<1e-5)rot.copy(targetQ);else rot.rotateTowards(targetQ,min(.022,da*.12))
 pose()
 solver.step(1/90,pos.toArray(),rot.toArray(),grab)
 advance(probes,relevant(),headState(),s.gravity,probeGrab)
 advanceReleased(released,ss,headState(),s.gravity,hairGrab)
 ticks++;recordFrame()
 if(ticks%15===0)measure()
 else{
  let m=clearance(ss),skin=E.metrics(ss).maxSkinIntrusion
  peaks.overlap=max(peaks.overlap||0,m.overlap);peaks.skin=max(peaks.skin||0,skin)
  peaks.strain=max(peaks.strain||0,m.strain)
 }
}
function tick(now){
 if(gate.failed)return
 if(gate.pending||gate.busy&&gate.stats?.frameMs!=null){
  last=now;requestAnimationFrame(tick);return
 }
 if(flight)glide(gate.busy?flight.t+270:now)
 if(playing&&!gate.busy){
  clock=min(.067,clock+(now-last)/1000)
  while(clock>=1/90&&playing){clock-=1/90;integrate()}
  const turning=action?.type==='orbit'&&action.drive
  if(autoFit&&!flight&&s.patch&&(turning||(!action&&tracking>ticks))&&$('display').value!=='roots'){
   // Fit to the actual free ends during a change in load, even when they swing past the scalp.
   const prior=height;frame()
   height=max(height,prior*.95);cameraUpdate()
  }
  model.transform(ss);renderer.shadowMap.needsUpdate=true;showProbes();draw()
 }
 last=now
 if(dirty){
   if(gate.busy&&!gate.stats.scheduled){
    gate.stats.scheduled=true
    requestAnimationFrame(tick);return
   }
   try{
   const start=performance.now()
   refreshHairGeometry();alignLight();model.prepare(camera,ss,canvas.height/height,ids)
   if(gate.busy)gate.stats.lightingMs=performance.now()-start
   ground.update(pivot,s.patch,pitch,height)
   renderer.render(scene,camera);dirty=false
   if(gate.busy){
    gate.stats.frameMs=performance.now()-start;gate.presented()
   }
   }catch(e){gate.fail(e);return}
 }
 requestAnimationFrame(tick)
}
const paths={panel:'M3 4h18v16H3z M15 4v16',grid:'M4 4h16v16H4z M4 9h16M4 15h16M9 4v16M15 4v16',upright:'M5 11l7-7 7 7M12 4v13M4 20h16',move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',tilt:'M20 10a8 8 0 1 0 0 5M20 4v6h-6 M12 8v5l4 2',help:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20 M9 9a3 3 0 1 1 4 3q-1 0-1 2M12 17v.1',download:'M3 15v5h18v-5M12 3v12m-5-5 5 5 5-5',folder:'M3 5h7l2 2h9v12H3z M3 11h18',camera:'M3 7h5l2-3h4l2 3h5v13H3z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8',home:'M3 9V3h6 M15 3h6v6M21 15v6h-6M9 21H3v-6',top:'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16 M12 2v5m0 10v5M2 12h5m10 0h5',plus:'M4 12h16M12 4v16',minus:'M4 12h16',orbit:'M3 12c0-5 18-5 18 0s-18 5-18 0 M12 3c5 0 5 18 0 18s-5-18 0-18',hand:'M8 12V4a1.5 1.5 0 0 1 3 0v6-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7q0 7-7 7-4 0-6-3l-4-6q-1-4 5-1',pull:'M4 4c11 2 3 14 16 16M4 4v6M4 4h6M20 20v-6M20 20h-6',reset:'M4 10a8 8 0 1 1 1 6M4 4v6h6',undo:'M4 9h11q6 0 6 5t-6 5h-4 M9 4 4 9l5 5',dice:'M3 3h18v18H3z M7 7v1m5 4v1m5 3v1',lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',unlock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0 M12 14v3'}
Object.assign(paths,{
 head:'M9 21v-3.5H6a1 1 0 0 1-1-1v-3L3 13l2-4.2A7 7 0 1 1 17 14v7 M10 9h.1',
 pair:'M6 3c3 2-3 5 0 9s-2 6 0 9 M10 3c3 2-3 5 0 9s-2 6 0 9 M15 3c-3 3 3 6 0 9s2 6 0 9 M19 3c-3 3 3 6 0 9s2 6 0 9',
 thread:'M3 20c9 0 0-16 10-16s7 14 .5 11S18 4 22 3',
 design:'M3 15C9 15 4 5 12 4 M4 20C13 18 7 8 17 5 M10 21c8-4 4-9 11-13 M16 21c3-1 3-5 5-6',
 growing:'M12 21V9m0 6C6 16 3 13 3 8c6 0 9 2 9 7m0-4c0-6 3-8 9-8 0 5-3 8-9 8M6 21h12',
 sliders:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h2m4 0h12M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 inspect:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10h6m-3-3v6',
 flask:'M8 3h8M10 3v6l-6 10q-1 2 2 2h12q3 0 2-2L14 9V3M7 14h10',
 undo:'M4 4v6h6M4 10c6-9 17-5 17 2 0 5-4 8-10 8'
})
for(const k of ['full','patch','open','save']){
 $(k).setAttribute('aria-label',$(k).textContent);$(k).title=$(k).textContent
}
function fold(flag){document.body.classList.toggle('folded',flag);$('sheet').setAttribute('aria-expanded',String(!flag))}
$('sheet').onclick=()=>fold(!document.body.classList.contains('folded'))
function icon(i){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>'}
let timeout
function toast(t){$('toast').classList.toggle('poseNotice',/^(H[0-9]+ ·|Hair draw [0-9]+ ·|Earth gravity ·|Static pose ·|Orientation reset|Model recentered|Already upright|Model is already upright)/.test(t));$('toast').textContent=t;$('toast').hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>$('toast').hidden=true,3200)}
const stock=stage=>({...base,stage,length:lengths[stage],diameter:[6,7,7.5,8,9][stage],curl:[.8,.63,.46,.3,.21][stage],patch:s.patch})
function syncPreset(){
 const stage=+$('presets').value,r=stock(stage)
 $('presetNote').textContent='Preset · '+r.diameter+' mm ⌀  ·  '+r.length+' mm · 134 aligned · Seed 2026'
}
$('presets').onchange=syncPreset
function loadStock(i,reset=false){
 pause(false);mark();staticPose=true;s=stock(i);if(reset)s.patch=independent
 edits={};locks=new Set(defaults);$('display').value='hair';$('trace').checked=false;$('scope').value='unlocked'
 $('presets').value=i
 selected='';mode='orbit';pos.set(0,0,0);rot.identity();pause();pose();generate(false,true);home();$('durationForm').reset()
 if(!reset)toast('Preset loaded · original grid and default locks restored · Undo available')
}
$('applyPreset').onclick=()=>loadStock(+$('presets').value)
$('rollInitial').onclick=()=>{
 const resume=playing
 pause(false);mark()
 if(!locks.has('growth'))s.growthKey=s.growthKey%2147483646+1
 if(!locks.has('length')&&s.lengthSpread>0)s.lengthKey=s.lengthKey%2147483646+1
 generate(false)
 if(resume)play()
 toast('Starting lengths redrawn · Pose reset · Undo available')
}
const specs={},settingRows=[]
function fill(el){el.style.setProperty('--fill',(el.value-el.min)/(el.max-el.min)*100+'%')}
function field(group,k,title,min=0,max=1,step=.01,u=''){
 specs[k]=[min,max,step]
 settingRows.push({group,k,title,min,max,step,unit:u})
}
field('maincontrols','count',independent?'Source grid size':'Loc count',24,134,1)
field('maincontrols','diameter','Diameter',4,12,.1,'mm')
field('maincontrols','length','Start length',30,250,1,'mm')
field('maincontrols','growth','Loose at start',4,18,.5,'mm')
field('maincontrols','gravity','Gravity',0,19.62,.01,'m/s²')
for(let [k,name] of Object.entries({variation:'Shape variation',texture:'Regional texture variation',scatter:'Root offset variation',growthSpread:'Regional growth variation',part:'Part openness',frizz:'Flyaways',curl:'Coil amplitude',tip:'Loose ends',finish:'Root smoothness',bend:'Guide waviness',lengthSpread:'Length variation',diameterSpread:'Width variation'}))field('varcontrols',k,name)
field('varcontrols','slack','X01 control offset',0,18,.5,'mm')
field('headcontrols','width','Width scale',.92,1.08,.01)
field('headcontrols','depth','Depth scale',.92,1.08,.01)
field('physical','stiffness','Bending stiffness');field('physical','damping','Damping');field('physical','density','Bulk density',40,300,1,'kg/m³')
for(let el of all('[data-ico]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.ico))
const syncSettings=mountSettings($('setup'),settingRows,stages,{
 update,notify:toast,
 toggle(key){locks.has(key)?locks.delete(key):locks.add(key);showControls()},
 batch(patch){
  let next
  try{next=validateSettings({...s,...patch})}
  catch{toast('Check the settings and try again');return false}
  const reset=next.count!==s.count||next.pattern!==s.pattern
  pause(false);mark();fieldStudy?.clear()
  s=next
  if(reset)edits={}
  generate(true,reset)
  // Loading briefly makes the toolbar inert, so native dialog close cannot
  // restore focus to the launcher until the replacement frame is ready.
  gate.ready.then(ok=>{
   if(ok&&document.activeElement===document.body)$('editTogether').focus({preventScroll:true})
  })
  return true
 }
})
for(let el of all('[data-panel]'))el.onclick=()=>{fold(false);if(el.dataset.panel!=='test')exitAdvanced();for(let b of all('[data-panel]')){$(b.dataset.panel).hidden=b!==el;b.classList.toggle('on',b===el)}$('deskName').textContent=el.dataset.panel==='experiments'?'Trials':'Studio';$('panels').scrollTop=0;document.querySelector("aside").scrollTop=0;}
$('seed').onchange=e=>{if(!e.target.value||!e.target.validity.valid){toast('Use a positive whole seed up to 2147483646');showControls()}else{
 const next=+e.target.value
 if(next!==s.seed&&splitFor(next)==='evaluation')toast('Evaluation seed · entering it records this seed as opened')
 update('seed',next)
}}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(String(s.seed));toast('Seed copied')}catch{$('seed').select();document.execCommand('copy');toast('Seed selected')}}
const lockNames=()=>['stage','pattern',...Object.keys(specs)]
function equalState(x,y){
 if(x===y)return true
 if(!x||!y||typeof x!=='object'||typeof y!=='object')return false
 return Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(k=>Object.hasOwn(y,k)&&equalState(x[k],y[k]))
}
const openedDraws=new Set(),openedSeeds=new Set(),planLabels={unlocked:'Unlocked settings',seeds:'Seed only',growth:'Growth only'}
const sameLocks=keys=>equalState([...locks].sort(),[...keys].sort())
function matchesCase(t){
 return sameLocks(t.locks)&&equalState(t.edits,edits)&&equalState(t.pair,ids)&&equalState(t.settings,s)
}
function matchesPlan(){
 return study&&study.scope===$('scope').value&&(matchesCase({...study.source,settings:study.input})||study.cases.some(matchesCase))
}
const historyFor=study=>study.scope==='growth'?openedDraws:openedSeeds
const trialSeen=t=>historyFor(study).has(trialKey(study,t))
const seenInPlan=()=>study.cases.filter(trialSeen).map(t=>trialKey(study,t))
const gridLabel=b=>independent?'grid size '+b.count:b.count+' locs'
function describePlan(){
 if(!study)return ''
 const b=study.input
 return 'Plan source · '+planLabels[study.scope]+' · seed '+b.seed+' · day '+b.ageDays+' · '+b.diameter+' mm · '+gridLabel(b)+' · H'+b.productionKey+' · '+study.source.locks.length+' locked'
}
function syncTrials(){
 openedDraws.add(s.productionKey);openedSeeds.add(s.seed)
 pendingTrial=null;$('conflict').hidden=true;$('exportChoice').hidden=true
 const scope=$('scope').value,n=locks.size,growth=scope==='growth'
 $('status').textContent=(s.productionKey?'H'+s.productionKey+' · ':'')+n+' locked'
 $('startingKeys').textContent='Length draw '+s.lengthKey+' · Loose draw '+s.growthKey
 $('status').title='Individual hair draw '+s.productionKey+' · '+planLabels[scope]+' · '+splitFor(s.seed)+' seed'
 $('shuffle').textContent=scope==='seeds'?'Randomize seed':'Randomize unlocked'
 $('shuffle').title=scope==='seeds'?'Change only the head seed':'Change the seed and unlocked settings'
 $('rollInitial').disabled=(locks.has('length')||s.lengthSpread===0)&&locks.has('growth')
 $('rollInitial').title=$('rollInitial').disabled?'Unlock Loose at start or allow length variation':'Redraw starting lengths and loose roots without changing the production draw.'
 $('locknote').textContent=growth?'This plan holds every setting, local edit and head seed fixed. Only hair production and pauses vary.':scope==='seeds'?'Only the head seed changes. All settings and local edits stay fixed.':n+' of '+lockNames().length+' settings locked. '+(!locks.has('count')||!locks.has('pattern')?'New grids clear assigned IDs and edits.':'Section IDs stay fixed. Root positions can vary.')
 $('trialHint').textContent=growth?
   (!s.arealRoots?'This older case has no individual root model. Apply a preset to enable growth trials.':
    !s.ageDays?'Day 0 shows the starting lengths. Choose a later day in Growth to see the differences.':
    s.idlePct===100?'All hairs are paused. These draws will produce no new length.':
    !s.hairSpreadPct&&s.idlePct===0?'All hairs share their assigned rates. Set a spread or pause fraction in Growth to get variation.':
    'Compare on day '+s.ageDays+' with one starting head. Each H number identifies one draw. A new trial resets pulls.'):
   'Each trial starts upright. New head seeds change the local variation.'
 $('plan').disabled=growth&&!s.arealRoots
 $('batch').disabled=!study&&$('plan').disabled
 $('planStatus').hidden=!study
 $('trialReading').hidden=true
 if(study?.scope==='growth'&&matchesPlan()){
  const h=inventory.find(item=>item.id===active())
  if(h){
   const f=sectionLedger(h,s)
   $('trialReading').textContent='Now · '+h.id+'  ·  H'+s.productionKey+'  ·  '+f.growing+'/'+f.hairs+' growing. Mean new length '+(f.productionMm/f.hairs).toFixed(3)+' mm per hair.'
   $('trialReading').hidden=false
  }
 }
 if(study){
  const stale=!matchesPlan(),title=describePlan()
  $('planStatus').classList.toggle('stale',stale)
  $('planTitle').textContent=title
  const seen=study.cases.filter(t=>t.split==='evaluation'&&trialSeen(t)).length
  const sourceNote=study.legacySupport?'Older study · source support unknown. ':''
  const historyNote=study.legacyHistory?'Older file · earlier views unknown. ':''
  const current='Current · seed '+s.seed+' · '+gridLabel(s)+' · H'+s.productionKey+'. '
  const count=seenInPlan().length+' of 12 opened, including '+seen+' of 6 reserved.'
  $('planMessage').textContent=sourceNote+historyNote+current+count+(stale?' Rebuild for the current settings.':'')
 }
 $('compare').disabled=!baseline
 for(const el of all('[data-trial]')){
  const rec=study.cases[Number(el.dataset.trial)],same=matchesCase(rec)
  const viewed=trialSeen(rec),held=rec.split==='evaluation'
  el.classList.toggle('on',same);el.setAttribute('aria-pressed',String(same))
  const status=same?'Current':viewed?'Opened':held?'Reveal…':'Open'
  el.querySelector('small').textContent=status
  const title=stages[rec.settings.stage]+' · '+gridLabel(rec.settings)
  el.title=title
  el.setAttribute('aria-label',(study.scope==='growth'?'Hair draw ':'Seed ')+trialKey(study,rec)+' · '+status+' · '+title)
 }
}
function applyTrial(t){
 // A study stores inputs. A posed case, including released hairs, lives in
 // Save case or Undo. Trial results must be independent of the last pull.
 pause(false);mark()
 const same=s.count===t.settings.count&&s.pattern===t.settings.pattern
 if(study?.cases.includes(t))$('scope').value=study.scope
 s={...t.settings};locks=new Set(t.locks);ids=t.pair.slice();edits=clone(t.edits);selected=''
 resetHandling();mode='orbit';staticPose=s.gravity===9.81
 pos.set(0,0,0);rot.identity();pause();pose();generate()
 home();if(!same)toast('Repartitioned · previous edits available with Undo')
}
function promptTrial(t,messages,confirmLabel){
 pendingTrial=t;$('mismatch').textContent=messages.join(' ')
 $('override').textContent=confirmLabel;$('replan').disabled=$('plan').disabled
 $('conflict').hidden=false
 $('cancelTrial').focus({preventScroll:true});$('conflict').scrollIntoView({block:'start'})
}
function selectTrial(t){
 syncTrials()
 const messages=[],isGrowth=study.scope==='growth'
 const savedDifferent=$('scope').value!==study.scope
 const aligned=isGrowth?matchesCase({...t,settings:{...t.settings,productionKey:s.productionKey}}):matchesPlan()
 if(!aligned||savedDifferent)messages.push('This will restore the saved plan’s settings, local edits, pair and locks. '+describePlan()+'.')
 if(study.legacySupport)messages.push('This older file omits its original support. Run it here as '+(independent?'an independently settled pair?':'a crop supported by the head?'))
 const unseen=t.split==='evaluation'&&!trialSeen(t)
 const label=(isGrowth?'H':'Seed ')+trialKey(study,t)
 if(unseen)messages.push(label+' is reserved for evaluation. Reveal it after tuning. This will mark it as opened.')
 if(messages.length){promptTrial(t,messages,unseen?'Reveal '+label:'Open saved trial');return}
 applyTrial(t)
}
$('override').onclick=()=>{if(pendingTrial)applyTrial(pendingTrial)}
$('replan').onclick=()=>$('plan').click()
$('cancelTrial').onclick=()=>{const i=study.cases.indexOf(pendingTrial);syncTrials();document.querySelector('[data-trial="'+i+'"]')?.focus()}
function showStudy(){
 $('trialCards').replaceChildren()
 study.cases.forEach((t,i)=>{
  if(i%6===0){let h=document.createElement('strong');h.textContent=i===0?'Development':'Evaluation · reserved';$('trialCards').append(h)}
  let b=document.createElement('button'),line=document.createElement('small')
  b.dataset.trial=i;b.textContent=study.scope==='growth'?'H'+t.settings.productionKey:String(t.settings.seed)
  b.append(line);b.onclick=()=>selectTrial(t)
  $('trialCards').append(b)
 })
 syncTrials()
}
$('lockAll').onclick=()=>{locks=new Set(lockNames());showControls()}
$('unlock').onclick=()=>{locks=new Set();showControls()}
$('pinBase').onclick=()=>{baseline=clone(snapshot());syncTrials();toast('Baseline held until this tab closes')}
$('compare').onclick=()=>{let previous=clone(snapshot());restore(baseline);baseline=previous;syncTrials()}
$('jumpPlans').onclick=()=>{
 $('scope').focus({preventScroll:true})
 $('planControls').scrollIntoView({block:'start'})
}
$('scope').onchange=syncTrials
function buildTrials(){
 const scope=$('scope').value
 if(scope==='growth'&&!s.arealRoots)return false
 study=scope==='growth'?drawPlan(s,locks,ids,edits,firstUnused(s.productionKey,openedDraws)):plan(s,locks,specs,scope==='seeds',ids,edits,unusedRound(s.seed,openedSeeds))
 if(!baseline)baseline=clone(snapshot())
 showStudy()
 return true
}
$('plan').onclick=()=>{if(buildTrials())$('planStatus').scrollIntoView({block:'nearest'})}
function studyRecord(){
 return study?{...study,workspace,opened:seenInPlan()}:null
}
function exportStudy(){
 const growth=study.scope==='growth',data=studyRecord()
 file('LocLab-study-'+study.input.seed+'-'+study.scope+(growth?'-B'+study.block:'-R'+(study.round||0))+'-'+workspace,data)
 $('exportChoice').hidden=true
 toast('Study saved · '+planLabels[study.scope]+' · 12 cases')
}
$('batch').onclick=()=>{
 if(!study&&!buildTrials())return
 if(matchesPlan()){exportStudy();return}
 syncTrials()
 $('exportSummary').textContent='Existing · '+describePlan()+'. Current · '+planLabels[$('scope').value]+' · seed '+s.seed+' · day '+s.ageDays+' · '+s.diameter+' mm · '+gridLabel(s)+' · H'+s.productionKey+' · '+locks.size+' locked.'
 $('exportChoice').hidden=false;$('currentPlan').disabled=$('plan').disabled
 $('cancelSave').focus({preventScroll:true});$('exportChoice').scrollIntoView({block:'start'})
}
$('priorPlan').onclick=exportStudy
$('currentPlan').onclick=()=>{if(buildTrials())exportStudy()}
$('cancelSave').onclick=()=>{$('exportChoice').hidden=true;$('batch').focus()}
$('shuffle').onclick=()=>{
 const r=varied(s,locks,specs,shuffleSeed(s.seed),$('scope').value==='seeds')
 let same=s.count===r.count&&s.pattern===r.pattern
 applyTrial({settings:r,edits:same?edits:{},pair:same?ids:pair,locks:[...locks]})
}
for(const [k,title] of Object.entries({diameter:'Diameter · mm',length:'Length · mm',growth:'Loose at start · mm',rate:'Growth · mm/day',u:'Root across · %',v:'Root along · %'})){
 const label=document.createElement('label'),input=document.createElement('input')
 label.textContent=title;Object.assign(input,{id:'pin'+k,type:'number',min:fields[k][0],max:fields[k][1],step:'any'})
 label.append(input);$('pins').append(label)
}
function editPins(pins){
 pause(false);mark()
 if(Object.keys(pins).length){
  edits[active()]=pins;locks.add('count');locks.add('pattern')
 }else delete edits[active()]
 generate(false)
 toast(active()+(edits[active()]?' · grid locked for randomization':' · using generated values'))
}
$('pin').onclick=()=>{
 let pins={}
 for(const k in fields){
   const el=$('pin'+k)
   if(!el.reportValidity())return
   if(el.value!=='')pins[k]=+el.value
 }
 editPins(pins)
}
$('unpin').onclick=()=>editPins({})
$('display').onchange=()=>{
 paint();hairPanel()
 if(autoFit)frame()
}
for(const b of all('[data-layer]'))b.onclick=()=>{$('display').value=b.dataset.layer;$('display').onchange()}
$('trace').onchange=()=>paint(true)
$('cross').onchange=()=>{pause(false);mark();s.cross=$('cross').checked;if(!s.cross){setMode('orbit');$('trace').checked=false};showControls();paint();measure()}
function castShadows(on){
 renderer.shadowMap.enabled=on
 renderer.shadowMap.needsUpdate=true
 const dirtyMaterials=new Set()
 scene.traverse(obj=>{if(obj.material&&obj.receiveShadow)dirtyMaterials.add(obj.material)})
 for(const mat of dirtyMaterials)mat.needsUpdate=true
 draw()
}
$('shadows').onchange=()=>{
 if(!playing&&!gate.busy){gate.begin('Updating shadows');gate.assembled()}
 castShadows($('shadows').checked)
}
function choose(id,b){
 if((mode==='hair'||hairPreview)&&id!==active())setMode('orbit')
 let h=inventory.find(t=>t.id===id)
 if(!h)return
 let near=inventory.filter(o=>adjacent(h,o))
 let second=near.find(t=>t.id===b)||near.find(t=>ids.includes(t.id))||near[0]
 const same=ids.includes(id)&&ids.includes(second.id)
 if(!same)changePair([id,second.id])
 selected=id;showControls()
 // A selection changes only the inspector on a resting full head without
 // the X01 demo. No geometry, lighting or camera has changed.
 if(action?.type==='pull'){parting?.clear();draw()}
 else if($('display').value==='guide'||(!same&&s.patch))paint(same)
 else{parting?.clear();parting?.sync()}
 measure()
}
$('idlist').onchange=e=>choose(e.target.value)
$('neighbor').onchange=e=>choose(active(),e.target.value)
function switchPatch(flag){
 if(independent)return
 if(s.patch===flag)return
 pause(false);s.patch=flag;peaks={};crop();resetHairFrames(false);paint();showControls();measure();home()
 toast(flag?'Exact crop · Play to settle in isolation':'Full head · pair edits preserved')
}
// Standalone documents share code and seed definitions only. The separate
// crop command is the only way to retain a full head's neighbouring guides.
function openWorkspace(file){window.open(file,'_blank','noopener')}
$('patch').onclick=()=>{if(!independent)openWorkspace('TwoLocs.html')}
$('full').onclick=()=>{if(independent)openWorkspace('LocLab.html');else switchPatch(false)}
if(independent){
 $('full').title='Open Full head in its own tab'
 $('patch').title='Two locs · independent test'
 canvas.setAttribute('aria-label','Interactive two-loc patch. Drag to orbit or double-click to focus.')
}else $('patch').title='Open a separate two-loc test in its own tab'

function frameCurve(points,rootId,axis=null){
 cameraLoad()
 autoFit=false;flight=null;look='';camButtons()
 const h=ss.find(h=>h.id===rootId)||ss[0],n=(axis||v(h.n)).applyQuaternion(rot)
 pitch=Math.asin(clamp(n.z,-.99999,.99999));yaw=Math.atan2(n.x,-n.y)
 cameraUpdate()
 const inv=camera.quaternion.clone().invert(),bounds=new T.Box3()
 for(const p of points)bounds.expandByPoint(content.localToWorld(v(p)).applyQuaternion(inv))
 const size=bounds.getSize(new V())
 center.copy(bounds.getCenter(new V()).applyQuaternion(camera.quaternion))
 height=max(39,(size.x+14)/aspect*1.30,(size.y+15)*1.42)
 cameraUpdate()
}
function focus(index=0){
 cameraLoad()
 flight=null;autoFit=false;look="";camButtons()
 const h=inventory.find(t=>t.id===active());center.copy(content.localToWorld(v(h.line[index])));let n=v(h.n).applyQuaternion(rot)
 pitch=Math.asin(clamp(n.z,-.99999,.99999));yaw=Math.atan2(n.x,-n.y);height=index?min(height,86):min(height,52);cameraUpdate()
}
$('focus').onclick=()=>{choose(active(),other());focus()}
$('pairfocus').onclick=()=>{pause(false)
 if(independent&&!pair.every(id=>ids.includes(id))){mark();generate(false,true);focus();return}
 changePair(pair);selected=ids[0];crop();paint();showControls();measure();focus()}
$('choosePair').onclick=()=>switchPatch(!s.patch)
$('legend').onclick=()=>{expand(false);document.querySelector('[data-panel=test]').click();$('stats').scrollIntoView({block:'nearest'})}
$('legend').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('legend').click()}}
$('up').onclick=()=>zoom(.78);$('down').onclick=()=>zoom(1.28)
$('home').onclick=()=>view(look)
for(const b of all('[data-look]'))b.onclick=()=>view(b.dataset.look)
$('floor').onclick=()=>{ground.toggle(!ground.enabled);pressed($('floor'),ground.enabled);draw()}
// An instant change of the inertial frame must not launch the suspended rods.
function resetOrientation(recenter=false){
 if(action||$('info').open)return
 if(!recenter&&!playing&&rot.angleTo(new Q())<1e-10){toast(matchMedia('(pointer: coarse)').matches?'Already upright · Tap Fit for the whole view':'Model is already upright · F fits the view');return}
 pause(false);mark();tracking=0;flight=null
 if(recenter)pos.set(0,0,0)
 rot.identity();targetQ.identity();targetP.copy(pos);pose();resetHairFrames()
 for(const h of inventory)delete h.velocity
 anchor(probes,relevant(),headState())
 model.transform(ss);renderer.shadowMap.needsUpdate=true
 showProbes();draw();measure()
 setMode('orbit');if(recenter)home();else if(s.patch&&autoFit)frame()
 toast((recenter?'Model recentered':'Orientation reset')+(staticPose?'':' · Paused')+' · Undo available')
}
$('stand').onclick=()=>resetOrientation()
function expand(on){
 if(on)exitAdvanced()
 document.body.classList.toggle('wide',on)
 $('expand').innerHTML=icon('panel')
 $('expand').title=on?'Show controls':'Hide controls'
 $('expand').setAttribute('aria-label',on?'Show controls':'Expand view')
 $('expand').setAttribute('aria-expanded',!on)
}
expand(false)
$('expand').onclick=()=>expand(!document.body.classList.contains('wide'))
$('selected').onclick=()=>{expand(false);document.querySelector('[data-panel=test]').click()}
$('jumpRoot').onclick=()=>$('focus').click()
$('fitLoc').onclick=()=>{
 const h=ss.find(h=>h.id===active())
 if($('display').value==='roots'){$('display').value='hair';paint()}
 autoFit=false;fly(()=>frame(h),true)
}
$('deselect').onclick=()=>{selected='';setMode('orbit');if($('display').value==='guide')paint(true);$('locBar').hidden=true}
// The original gravity-loaded guide set is a static inspection fixture.
$('static').onclick=()=>{
 if(staticPose&&!changed){setMode('orbit');toast('Static pose · hair stays fixed');return}
 pause(false);mark()
 staticPose=true;s.gravity=9.81;mode='orbit'
 generate(false)
 if(autoFit)frame()
 toast('Static pose · settled shape restored · Undo available')
}
$('earth').onclick=()=>{
 s.gravity=9.81;s.freeHang=true
 if(s.patch&&autoFit)tracking=ticks+220
 if(!playing)play()
 setMode('orbit')
 showControls();measure()
 toast($('cameraOnly').checked?'Earth gravity · Camera only':'Earth gravity · Orbit turns the model')
}
$('play').onclick=()=>playing?pause():play()
$('upright').onclick=()=>resetOrientation(true)
$('help').onclick=()=>$('info').showModal();$('close').onclick=()=>$('info').close()
$('reset').onclick=()=>loadStock(3,true)
$('relax').onclick=()=>{pause(false);mark();generate(false)}
$('settle').onclick=()=>{pause(false);mark();E.settle(ss,s);zeroMotion();toast('Local contact relaxation · inspect residuals')}
$('undo').onclick=()=>{if(undo)restore(undo)}
$('pass').onclick=()=>{
 pause();mark()
 let [a,b]=relevant(),d=v(a.p).sub(v(b.p)).normalize()
 for(let [h,f] of [[a,1],[b,-1]]){
  let i=min(h.line.length-1,Math.ceil(28*(h.line.length-1)/h.L))
  E.pull(ss,h.id,i,v(h.line[i]).addScaledVector(d,13*f).toArray(),s)
 }
 E.settle(ss,s);$('trace').checked=s.cross;zeroMotion();toast('Spread attempted · no part certified')
}
function drivenOrbit(){return playing&&!$('cameraOnly').checked}
function syncOrbit(){
 const b=document.querySelector('[data-mode=orbit]'),live=drivenOrbit()
 b.title=live?'Turn the model under gravity':'Orbit the camera'
 b.classList.toggle('driven',live)
 if(mode==='orbit')$('hint').textContent=live?'Drag to turn the model under gravity · Pause to orbit the camera':matchMedia('(pointer:coarse)').matches?'Drag to orbit · Double-tap a loc to focus · Pinch to zoom':'Drag to orbit · Double-click a loc to focus · Scroll to zoom'
}
function exitAdvanced(){if(mode==='tilt'||mode==='move')setMode('orbit')}
$('advanced').ontoggle=()=>{if(!$('advanced').open)exitAdvanced()}
$('returnOrbit').onclick=()=>setMode('orbit')
$('cameraOnly').onchange=()=>{
 if($('cameraOnly').checked)targetQ.copy(rot)
 setMode('orbit')
}
function turnModel(start,dx,dy){
 const right=new V(1,0,0).applyQuaternion(camera.quaternion)
 // Rotate about the world vertical and screen horizontal, maintaining world down.
 targetQ.copy(start).premultiply(new Q().setFromAxisAngle(new V(0,0,1),dx)).premultiply(new Q().setFromAxisAngle(right,-dy)).normalize()
}
function setMode(m){
 if(!['orbit','pan'].includes(m))fieldStudy?.clear()
 hairPreview=null;mode=m
 for(let b of all('[data-mode]'))pressed(b,b.dataset.mode===m)
 canvas.classList.toggle('pull',['pull','x','F01','F02','hair','pickhair'].includes(m))
 $('hint').textContent={hair:'Drag to pull the amber grip · White marks the root',pickhair:'Tap a scalp hair in the selected loc',orbit:matchMedia('(pointer:coarse)').matches?'Drag to orbit · Double-tap a loc to focus · Pinch to zoom':'Drag to orbit · Double-click a loc to focus · Scroll to zoom',pan:'Drag to pan the camera',pull:'Drag a loc · Pause to keep the pose',move:staticPose?'Drag the head · Hair stays fixed': 'Drag the head in the screen plane · Starts physics',tilt:staticPose?'Tilt the head · Hair stays fixed':'Drag to tilt the head · Orbit moves only the camera',F01:'Drag anywhere to pull F01 · Press Release for physics',F02:'Drag anywhere to pull F02 · Press Release for physics',x:'Drag anywhere to bend X01 · Fixed endpoints'}[m]
 syncOrbit()
 if(ss.length){showControls();showProbes();draw()}
}
for(let b of all('[data-mode]'))b.onclick=()=>{
 let m=b.dataset.mode
 if(m[0]==='F'){
   pause(false);selected=ids[m==='F01'?0:1];paint();frameCurve(probes.find(p=>p.id===m).line,selected);measure()
 }
 setMode(m)
}
$('letgo').onclick=()=>{probeGrab=null;play()}
$('xtool').onclick=async()=>{pause();setMode('x');$('trace').checked=true;paint(true);if(await gate.ready&&model.crossing)frameCurve(model.crossing.line,ids[0])}
const pointers=new Map()
function pick(e){
 let r=canvas.getBoundingClientRect()
 ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2},camera)
 let limit=s.patch?Infinity:(ray.intersectObject(model.head)[0]?.distance||Infinity)+1
 let local=ray.ray.clone().applyMatrix4(content.matrixWorld.clone().invert())
 let best,score=Infinity,closest=new V(),shaftPoint=new V()
 for(let h of ss)for(let i=1;i<h.line.length;i++){
  if($('display').value==='roots'&&i>1+(h.traits.growth+2)*h.line.length/h.L)break
  let r=h.radii[i],d=Math.sqrt(local.distanceSqToSegment(v(h.line[i-1]),v(h.line[i]),closest,shaftPoint))
  let z=closest.distanceTo(local.origin)
  if(z>limit||d>r+max(1,7*height/canvas.clientHeight))continue
  let val=z+max(0,d-r)*60
  if(val<score){score=val;best={h,i,point:shaftPoint.clone()}}
 }
 return best
}
function pinch(){
 const [a,b]=[...pointers.values()]
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,length:max(2,Math.hypot(a.x-b.x,a.y-b.y))}
}
canvas.onpointerdown=e=>{
 flight=null;canvas.setPointerCapture(e.pointerId)
 let x=e.clientX,y=e.clientY;pointers.set(e.pointerId,{x,y})
 if(pointers.size>1){action=null;grab=null;probeGrab=null;hairGrab=null;return}
 let type=e.button||e.shiftKey?'pan':mode
 action={x,y,type,yaw,pitch,center:center.clone(),p:pos.clone(),q:rot.clone(),shift:v(shift),started:false}
}
function startDrag(){
 let {type,x,y}=action
 action.started=true
 if(type==='hair'){
   const f=currentHair()
   if(!f){action=null;setMode('orbit');return}
   mark();action.index=gripAt(f,gripValue());action.start=v(f.state.line[action.index])
 }else if(type[0]==='F'){
  mark();action.start=v(probes.find(p=>p.id===type).line.at(-1))
 }else if(type==='pull'){
  let hit=pick({clientX:x,clientY:y});if(!hit){action=null;toast('Grab a shaft or switch to Guides');return}
  choose(hit.h.id);mark()
  Object.assign(action,{hit,start:v(hit.h.line[hit.i])})
 }else if(type==='x'){pause();mark()}
 else if(type==='move'||type==='tilt'){mark();if(!staticPose)play()}
 else if(type==='pan'||type==='orbit'){
  // Turning a fitted two-loc view must preserve the load-change framing.
  // A zoom, a pan or a focused close-up still owns its framing.
  if(type==='pan'||!s.patch)autoFit=false
  if(type==='orbit'){
    action.drive=drivenOrbit()
    if(action.drive){mark();action.q.copy(targetQ)}
    look='';camButtons()
  }
 }
}
function carryStill(){
 pos.copy(targetP);rot.copy(targetQ).normalize()
 pose();resetHairFrames();anchor(probes,relevant(),headState());renderer.shadowMap.needsUpdate=true;draw()
}
canvas.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 let x=e.clientX,y=e.clientY
 if(pointers.size>1){let old=pinch();pointers.set(e.pointerId,{x,y});let p=pinch();zoom(old.length/p.length,old,p);return}
 pointers.set(e.pointerId,{x,y})
 let a=action;if(!a)return
 let dx=x-a.x,dy=y-a.y,d=new V(dx,-dy,0).multiplyScalar(height/canvas.clientHeight).applyQuaternion(camera.quaternion)
 if(!a.started){
   if(Math.hypot(dx,dy)<(e.pointerType==='touch'?6:3))return
   startDrag();if(!action)return
 }
 const sensitivity=clamp(4.65/canvas.clientHeight,.0048,.0095)
 switch(a.type){
 case 'orbit':
  if(a.drive){if(drivenOrbit())turnModel(a.q,dx*sensitivity,dy*sensitivity);break}
  yaw=(a.yaw-dx*sensitivity)%(2*PI);pitch=clamp(a.pitch+dy*sensitivity,-1.566,1.566);cameraUpdate();break
 case 'pan':center.copy(a.center).sub(d).clampLength(0,panLimit);cameraUpdate();break
 case 'tilt':targetQ.copy(a.q).premultiply(new Q().setFromAxisAngle(new V(1,0,0).applyQuaternion(camera.quaternion),-dy*.009)).premultiply(new Q().setFromAxisAngle(new V(0,0,1),dx*.009));if(staticPose)carryStill();break
 case 'move':targetP.copy(a.p).add(d).clampLength(0,240);if(staticPose)carryStill();break
 case 'hair':{
  const f=currentHair();if(!f)break
  const target=a.start.clone().add(d.applyQuaternion(rot.clone().invert())).toArray()
  if(playing)hairGrab={id:f.id,index:a.index,target}
  else {poseFilament(f.state,a.index,target,ss.filter(h=>h.id!==f.owner));resetFilament(f.state,headState());changed=true;draw()}
  break
 }
 case 'F01':case 'F02':{
  const target=a.start.clone().add(d.applyQuaternion(rot.clone().invert())).toArray()
  if(playing)probeGrab={id:a.type,target}
  else {changed=true;poseTip(probes,relevant(),headState(),a.type,target);showProbes();draw()}
  break
 }
 case 'x':changed=true;shift=a.shift.clone().addScaledVector(d.applyQuaternion(rot.clone().invert()),2).clampLength(0,60).toArray();paint(true);break
 case 'pull':
  let {h,i}=a.hit,target=a.start.clone().add(d.applyQuaternion(rot.clone().invert())).toArray()
  if(playing)grab={id:h.id,index:i,target}
  else{E.pull(ss,h.id,i,target,s);measure();anchor(probes,relevant(),headState());showProbes();model.transform(ss);renderer.shadowMap.needsUpdate=true;draw()}
 }
}
let tap=null
canvas.onpointerup=canvas.onpointercancel=e=>{
 pointers.delete(e.pointerId);grab=null;probeGrab=null;hairGrab=null
 if(action?.type==='pickhair'&&e.type==='pointerup')pickOne(e)
 if(action?.started&&action.type==='pull'&&!playing){E.settle(ss,s);zeroMotion()}
 if(action?.started&&action.type[0]==='F'){measure();toast('Tip posed · Release lets it move under gravity')}
 if(action?.type==='orbit'&&action.started&&s.patch&&autoFit&&playing)tracking=ticks+220
 if(action?.type==='orbit'&&!action.started&&e.type==='pointerup'){
  let hit=pick(e)
  if(hit){
   const time=e.timeStamp
   if(tap&&time-tap.t<490&&Math.hypot(tap.x-e.clientX,tap.y-e.clientY)<18){
    autoFit=false;flight=null;look=''
    fly(()=>{center.copy(content.localToWorld(hit.point));height=clamp(height*.36,12,87)},true)
    tap=null
   }else tap={t:time,x:e.clientX,y:e.clientY}
   if(hit.h.id!==selected)choose(hit.h.id)
  }else tap=null
 }
 action=null;draw()
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.addEventListener('wheel',e=>{
 e.preventDefault()
 let delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1)
 zoom(Math.exp(clamp(delta*(e.ctrlKey?.0058:.00115),-.45,.45)),{x:e.clientX,y:e.clientY})
},{passive:false})
window.addEventListener('keydown',e=>{
 if(gate.busy)return
 if(e.target.matches('input,select,textarea')||e.metaKey||e.altKey||e.ctrlKey||document.querySelector('dialog[open]'))return
 const k=e.key.toLowerCase()
 if(['r','f','1','2','3','+','=','-','escape'].includes(k)){
   ({r:$('stand'),f:$('home'),'1':$('front'),'2':$('topview'),'3':$('back'),'+':$('up'),'=':$('up'),'-':$('down'),escape:$('deselect')})[k].click()
 }else if(k.startsWith('arrow')&&e.target===canvas){
   if(!s.patch)autoFit=false
   flight=null;look='';camButtons()
   if(drivenOrbit()){
     if(!e.repeat)mark()
     turnModel(targetQ.clone(),(k==='arrowleft'?1:k==='arrowright'?-1:0)*.12,(k==='arrowdown'?-1:k==='arrowup'?1:0)*.12)
     e.preventDefault();return
   }
   yaw+=(k==='arrowleft'?-1:k==='arrowright'?1:0)*.12
   pitch=clamp(pitch+(k==='arrowdown'?-1:k==='arrowup'?1:0)*.12,-1.566,1.566)
   cameraUpdate()
 }else return
 e.preventDefault()
})
function download(name,url){let a=document.createElement('a');a.download=name;a.href=url;a.click()}
function file(name,data){let url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));download(name+'.json',url);setTimeout(()=>URL.revokeObjectURL(url),2000)}
function snapshot(){
 checkpoint()
 for(let [key,group] of archive)anchor(group.probes,key.split(',').map(id=>inventory.find(h=>h.id===id)),headState())
 return {version:'LocLab.3',...(feedStats?{feedStats}:{}),...(independent?{independentPair:true}:{}),released,hairIdNow,gripPercent:gripValue(),showProbes:$('showProbes').checked,staticPose,settings:{...s},scope:$('scope').value,generatedAt,changed,locks:[...locks],edits,pair:ids.slice(),shift,selected,strands:ss,background:s.patch?inventory.filter(h=>!ids.includes(h.id)):[],head:headState(),ticks,camera:{cameraOnly:$('cameraOnly').checked,yaw,pitch,height,center:center.toArray(),aspect,autoFit,look,shadows:$('shadows').checked,grid:ground.enabled},crossing:model.crossing,probes,archive:[...archive],metrics:{...E.metrics(ss),clearance:clearance(ss)},peaks,display:$('display').value,trace:$('trace').checked}
}
$('save').onclick=()=>{pause();file('LocLab-'+s.seed+(s.patch?'-crop':''),snapshot());toast('Case saved · pose and velocity preserved')}
$('motion').onclick=()=>{pause();if(recording?.end)file('Motion-'+recording.start.settings.seed,recording)}
function replaceGrowth(partial,message){
 const next={...s,...partial}
 if(equalState(s,next))return
 const validated=validateSettings(next)
 const carry=s.cycling&&s.arealRoots&&s.coherentRoots&&!changed&&!playing&&
   !released.length&&Object.keys(partial).length===1&&partial.ageDays>s.ageDays&&
   $('display').value!=='guide'&&ids.every(id=>model.raw(id)?.userData?.hairs)
 const before=carry?reference(model,s,relevant()):null
 pause(false);mark();s=validated
 generate(false,false,before)
 if(autoFit&&('ageDays' in partial||'serviceDay' in partial||'separationDay' in partial))frame()
 toast(message||'Day '+s.ageDays+' · Growth updated · Undo available')
}
function frameJoin(a,b,extent){
 // Show the fork from the side of the part. Looking straight down a
 // converged guide hides the seam behind the first overlying shaft.
 const n=v(a.n).add(v(b.n)).normalize()
 const axis=v(b.p).sub(v(a.p)).cross(n).normalize()
 if(axis.y>0)axis.negate()
 axis.addScaledVector(n,.57).normalize()
 const visible=h=>h.line.slice(0,2+Math.ceil((extent+12)*(h.line.length-1)/h.L))
 frameCurve([...visible(a),...visible(b)],a.id,axis)
}
function inspectJoin(a,b){
 if(working||gate.busy)return
 const first=inventory.find(h=>h.id===a)
 const joint=first?.links?.find(l=>l.id===b&&l.loading?.stations)
 if(!joint)return
 pause(false)
 if(!s.patch){
   changePair([a,b]);selected=a
   $('display').value='hair'
   switchPatch(true)
 }else if($('display').value!=='hair'){
   $('display').value='hair';paint()
 }
 frameJoin(first,inventory.find(h=>h.id===b),joint.loading.extentMm)
}
const syncTimeline=mountTimeline({container:$('time'),download:file,apply:replaceGrowth,inspectJoin})
$('tripPreview').onclick=previewTrip
const syncSeries=mountSeries({apply:replaceGrowth,download,notify:toast})
$('shot').onclick=()=>{renderer.render(scene,camera);download('LocLab-'+s.seed+'.png',canvas.toDataURL())}
$('open').onclick=()=>$('file').click()
function check(t){if(!t)throw Error('Invalid case')}
function vec(a,n=3,limit=3000){check(Array.isArray(a)&&a.length===n&&a.every(x=>Number.isFinite(x)&&abs(x)<=limit));return a}
function validateSettings(r){
 r={...draws,balancedOverhang:false,naturalLocking:false,joinRoots:true,cohesion:1,cycling:false,wearDays:7,mixMm:6,productionKey:0,fieldGrowth:false,coherentRoots:false,organicShaft:false,refinePose:false,taperRoot:false,arealRoots:false,...r}
 let newSettings={}
 for(let [k,val] of Object.entries(base)){
  let x=r[k];check(typeof x===typeof val)
  if(typeof val==='number'){
   let [a,b,d]=specs[k]||timeBounds[k]||wearBounds[k]||({cohesion:[0,2,.05],stage:[0,4,1],pattern:[0,2,1],lengthKey:[0,2147483646,1],growthKey:[0,2147483646,1],productionKey:[0,2147483646,1],seed:[1,2147483646,1]})[k]
   check(x>=a&&x<=b&&abs((x-a)/d-round((x-a)/d))<1e-6)
  }
  newSettings[k]=x
 }
 return newSettings
}
function validated(o,legacy=false){
 const r=validateSettings(legacy?{...extra,texture:0,...o.settings}:o.settings)
 const grid=partition(r),pins=legacy?{}:o.edits
 check(pins&&typeof pins==='object'&&!Array.isArray(pins))
 for(let [id,values] of Object.entries(pins)){
   check(grid.some(h=>h.id===id)&&values&&typeof values==='object'&&!Array.isArray(values))
   for(let [k,n] of Object.entries(values)){
     check(Object.hasOwn(fields,k)&&Number.isFinite(n)&&n>=fields[k][0]&&n<=fields[k][1])
   }
 }
 check(Array.isArray(o.locks)&&new Set(o.locks).size===o.locks.length&&o.locks.every(k=>lockNames().includes(k)))
 check(Array.isArray(o.pair)&&o.pair.length===2&&adjacent(...o.pair.map(id=>grid.find(h=>h.id===id))))
 return {settings:r,edits:pins,locks:o.locks,pair:o.pair}
}
function studyLoad(o){
 const growth=o.version==='LocLab.Study.2'
 check((growth?o.scope==='growth':o.version==='LocLab.Study.1'&&['seeds','unlocked'].includes(o.scope))&&Array.isArray(o.cases)&&o.cases.length===12)
 const input=validateSettings(o.input)
 const tagged=Object.hasOwn(o,'workspace')
 if(tagged)check(o.workspace==='head'||o.workspace==='pair')
 if(o.workspace==='pair')check(input.patch)
 // Old files may contain a cropped view without identifying the support.
 const legacySupport=(!tagged&&input.patch)||o.legacySupport===true
 const legacyHistory=(!growth&&!Object.hasOwn(o,'opened'))||o.legacyHistory===true
 const origin=tagged?o.workspace:input.patch?workspace:'head'
 if(origin!==workspace){
  toast('Open this study in '+(origin==='pair'?'Two locs.':'Full head.'))
  return
 }
 const source=validated({settings:input,locks:o.source.locks,edits:o.source.edits,pair:o.source.pair})
 if(growth)check(input.arealRoots&&Number.isSafeInteger(o.block))
 const expected=growth?drawPlan(input,new Set(source.locks),source.pair,source.edits,o.block):plan(input,new Set(source.locks),specs,o.scope==='seeds',source.pair,source.edits,Object.hasOwn(o,'round')?o.round:0)
 const opened=checkedViews(expected,!growth&&!Object.hasOwn(o,'opened')?[]:o.opened)
 const cases=o.cases.map((c,i)=>{
  const t=validated(c)
  check(equalState({...t,split:c.split},expected.cases[i]))
  return {...t,split:c.split}
 })
 if(!baseline)baseline=clone(snapshot())
 for(const key of opened)historyFor(expected).add(key)
 study={...expected,cases,...(legacySupport?{legacySupport:true}:{}),...(legacyHistory?{legacyHistory:true}:{})};$('scope').value=o.scope
 document.querySelector('[data-panel=experiments]').click();showStudy();$('planStatus').scrollIntoView({block:'start'});toast('Study loaded · choose a trial')
}
function restore(o){
 const legacy=o.version==='LocLab.2'
 check(legacy||o.version==='LocLab.3')
 let {settings:r,edits:pins}=validated(o,legacy),c=o.camera
 vec(c.center,3,panLimit);check(Number.isFinite(c.height)&&c.height>=10&&c.height<=maxView&&Number.isFinite(c.pitch)&&abs(c.pitch)<PI/2&&Number.isFinite(c.yaw)&&abs(c.yaw)<1e6)
 vec(o.head.position,3,241);check(abs(new Q(...vec(o.head.quaternion,4,1.001)).length()-1)<1e-5);vec(o.shift,3,61)
 check(Number.isSafeInteger(o.ticks)&&o.ticks>=0&&o.ticks<1e12)
 for(const key of ['grid','shadows','autoFit','cameraOnly'])check(c[key]==null||typeof c[key]==='boolean')
 check(o.staticPose==null||typeof o.staticPose==='boolean'&&(!o.staticPose||r.gravity===9.81&&o.ticks===0))
 const g=legacy?r.gravity:o.generatedAt
 check(Number.isFinite(g)&&g>=0&&g<=19.62)
 check(['unlocked','seeds','growth'].includes(o.scope??'unlocked'))
 check((o.independentPair===true)===independent&&(!independent||r.patch))
 let inv=inventoryFor({...r,gravity:g},pins,o.pair)
 check(Array.isArray(o.strands)&&Array.isArray(o.background)&&o.strands.length===(r.patch?2:r.count)&&o.background.length===inv.length-o.strands.length)
 let map=new Map([...o.strands,...o.background].map(h=>[h.id,h]))
 const same=(a,b)=>Number.isFinite(a)&&abs(a-b)<1e-6
 const equal=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((x,k)=>same(x,b[k]))
 // Older saved scenes may contain a formerly accepted sharp bend. Only
 // accept legacy geometry if the complete reference inventory matches it.
 if(r.arealRoots&&!legacy&&inv.some(h=>{
  const r=map.get(h.id)?.rest
  return Array.isArray(r)&&h.rest.some((p,i)=>!equal(p,r[i]))
 }))inv=inventoryFor({...r,gravity:g},pins,o.pair,true)
 for(let h of inv){
  let a=map.get(h.id)
  check(a&&a.seed===h.seed&&a.line.length===h.line.length&&same(a.L,h.L)&&same(a.r,h.r))
  for(let key of ['p','n','box','radii'])check(equal(a[key],h[key]))
  for(let p of a.line)vec(p,3,max(3000,h.L+700))
  check(equal(a.line[0],h.p)&&(!r.patch||o.pair.includes(h.id)===o.strands.includes(a)))
  for(let i=1;i<a.line.length;i++){
    const len=v(a.line[i]).distanceTo(v(a.line[i-1]))
    check(len>.0001&&len<max(20,2*h.L/(h.line.length-1)))
  }
  if(!legacy){
   check((!h.history&&!a.history)||equalState(h.history,a.history))
   check(sameLinks(h.links??[],a.links??[]))
   check(equal(a.offset,h.offset)&&Object.keys(h.traits).every(k=>same(a.traits[k],h.traits[k])))
   check(a.rest.length===h.rest.length&&a.rest.every((p,i)=>equal(p,h.rest[i])))
   if(a.velocity!=null)h.velocity=vec(a.velocity,3*a.line.length,2251)
  }
  if(a.feed){
    check(r.cycling&&r.arealRoots&&a.feed.version===1&&a.feed.day===r.ageDays&&Number.isInteger(a.feed.from)&&
      a.feed.from>=0&&a.feed.from<a.feed.day&&typeof a.feed.xyz==='string'&&a.feed.xyz.length<=240000000)
    h.feed={version:1,from:a.feed.from,day:a.feed.day,xyz:a.feed.xyz}
    const test=geometryFor(h,r,r.patch)
    test.dispose()
  }
  h.line=a.line
 }
 const owners=o.pair.map(id=>inv.find(h=>h.id===id))
 let saved=new Map()
 if(!legacy){
  check(validateProbes(o.probes,owners)&&Array.isArray(o.archive)&&o.archive.length<=512)
  for(let [k,item] of o.archive){
   let arr=k.split(',').map(id=>inv.find(h=>h.id===id))
   check(arr.length===2&&adjacent(...arr)&&!saved.has(k)&&k!==o.pair.join())
   vec(item.shift,3,61);check(validateProbes(item.probes,arr));saved.set(k,item)
  }
  for(let k of ['overlap','strain','skin'])check(Number.isFinite(o.peaks[k])&&o.peaks[k]>=0&&o.peaks[k]<1e4)
 }
 check(!o.selected||o.pair.includes(o.selected))
 checkRecords(o.released??[],inv,r,check)
 check(o.hairIdNow==null||o.hairIdNow===''||(o.released||[]).some(f=>f.id===o.hairIdNow))
 check(o.gripPercent==null||Number.isInteger(o.gripPercent)&&o.gripPercent>=1&&o.gripPercent<=100)
 check(o.showProbes==null||typeof o.showProbes==='boolean')
 const stored=o.feedStats
 if(stored)check(stored.day===r.ageDays&&Array.isArray(stored.owners)&&stored.owners.length===2&&
   stored.owners.every(id=>inv.find(h=>h.id===id)?.feed?.from===stored.from)&&
   [stored.carried,stored.renewed,stored.remaining?.pairs].every(x=>Number.isSafeInteger(x)&&x>=0))
 feedStats=stored||null;pendingFeed=null
 pause(false);undo=null;action=null;inventory=inv;s=r;staticPose=o.staticPose??(!o.changed&&o.ticks===0&&r.gravity===9.81);ids=o.pair;shift=o.shift;ticks=o.ticks;locks=new Set(o.locks);selected=o.selected||''
 $('scope').value=o.scope??'unlocked';edits=pins;generatedAt=g;changed=legacy?true:!!o.changed;peaks=legacy?{}:o.peaks;archive=saved
 pos.fromArray(o.head.position);rot.fromArray(o.head.quaternion);pause();pose();crop()
 released=o.released||[];hairIdNow=o.hairIdNow||'';$('hairGrip').value=o.gripPercent??100;$('showProbes').checked=o.showProbes??false
 $('hairSerial').dataset.owner=''
 probes=legacy?makeProbes(relevant()):o.probes
 if(legacy)anchor(probes,relevant(),headState())
 $('display').value=['hair','roots','guide'].includes(o.display)?o.display:'hair';$('trace').checked=s.cross&&!!o.trace
 $('cameraOnly').checked=c.cameraOnly===true
 flight=null;autoFit=c.autoFit??(s.patch&&c.height>100);look=['front','top','back','angle'].includes(c.look)?c.look:'';$('shadows').checked=c.shadows??true;castShadows($('shadows').checked);ground.toggle(c.grid??true);pressed($('floor'),ground.enabled);setMode('orbit');center.fromArray(c.center);yaw=c.yaw;pitch=c.pitch;height=c.height;cameraUpdate();paint();measure();showControls();$('durationForm').reset()
}
function ingest(o){if(o.version==='LocLab.Field.1'){restore(o.input);fieldStudy.importTrial(o);return}if(['LocLab.Study.1','LocLab.Study.2'].includes(o.version))studyLoad(o);else{restore(o);toast('Restored · paused')}}
$('file').onchange=async e=>{
 try{let f=e.target.files[0];check(f.size<=268435456);const data=JSON.parse(await f.text())
  const model=data.version==='LocLab.Field.1'?data.input:data
  if(model?.strands&&(model.independentPair===true)!==independent){
    toast(independent?'Open this case in Full head.':'Open this case in Two locs.');return
  }
  ingest(data)}
 catch(err){toast('Invalid case or study · keeping your current model')}
 finally{e.target.value=''}
}
$('showProbes').onchange=()=>{showProbes();draw()}
fieldStudy=mountField({
 model,content,frameCurve,save:file,rows,notify:toast,snapshot,reveal:()=>expand(false),
 draw:()=>{renderer.shadowMap.needsUpdate=true;draw()},
 read:()=>({ss,s,ids,gravity:new V(0,0,-s.gravity).applyQuaternion(rot.clone().invert()).toArray(),free:visibleHairs().length}),
 prepare:async()=>{parting?.clear();pause(false);setMode('orbit');if($('display').value==='guide')$('display').value='hair';if(!model.raw(active())||changed)paint();showControls();return gate.ready}
})
const partMount=document.createElement('div')
$('time').querySelector('.rootWear').after(partMount)
parting=mountParting({container:partMount,content,focus:frameCurve,draw,save:file,
 read:()=>({s,edits,changed,playing,field:fieldStudy?.active,released,
   pair:relevant(),geometry:ids.map(id=>model.gather(id))})})
window.LocLab={workspace,transport:()=>clone(feedStats),parting:()=>parting.inspect(),timing:gate.history,ready:()=>gate.ready,field:()=>fieldStudy.inspect(),excursions:()=>clone(crossings()),hairCounts:()=>ss.map(h=>{const m=model.rootData(h.id);return {id:h.id,hairs:m?.hairs,reserved:m?.hidden?.size,freeEnds:m?.freeEnds,partExcursions:m?.excursions.length,maxMismatch:m?.maxMismatch}}),snapshot:()=>clone(snapshot()),restore:o=>ingest(clone(o)),study:()=>clone(studyRecord()),inspect:()=>({playing,staticPose,mode,flight:!!flight,detail:model.detail(),grid:ground.enabled,metrics:info,geometries:renderer.info.memory.geometries,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}),screen:(id,i)=>content.localToWorld(v(ss.find(h=>h.id===id).line[i])).project(camera).toArray()}
// Share an unmaintained baseline at any whole elapsed day. The hash
// initializes only the clock, with the same solver and memory checks.
const dateMatch=/^#growth-(\d{1,5})$/.exec(location.hash)
const dated=dateMatch&&Number(dateMatch[1])<=timeBounds.ageDays[1]
if(dated)s.ageDays=Number(dateMatch[1])
const durationRoute=dated||independent||location.hash==='#growth'||location.hash==='#pair-growth'
const headTrial=!independent&&location.hash==='#head7',fieldRoute=location.hash==='#contact',trialRoute=location.hash==='#trials',matched=location.hash==='#series'||location.hash==='#week'||trialRoute
if(fieldRoute||matched||location.hash==='#pair-growth'||location.hash==='#pair'||location.hash==='#growth90')s.patch=true
if(fieldRoute||matched||location.hash==='#growth90')s.ageDays=location.hash==='#week'?7:90
if(headTrial)s.ageDays=7
resize();generate();home()
if(headTrial)$('jumpField').click()
if(durationRoute)document.querySelector('[data-panel=time]').click()
if(fieldRoute||matched||location.hash==='#growth90'||dated&&independent){
 flight=null;look='';autoFit=false
 const load=dated&&independent&&ss[0]?.links?.[0]?.loading
 if(load?.stations)frameJoin(ss[0],ss[1],load.extentMm)
 else macroFit()
 camButtons()
 document.querySelector('[data-panel=time]').click()
 if(fieldRoute)$('jumpField').click()
 if(matched)$('growthSeries').open=true
 if(trialRoute){
  $('scope').value='growth'
  document.querySelector('[data-panel=experiments]').click()
  buildTrials()
  requestAnimationFrame(()=>$('planStatus').scrollIntoView({block:'start'}))
 }
}
new ResizeObserver(resize).observe(canvas)
requestAnimationFrame(tick)
