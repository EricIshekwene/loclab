// Read one exported case on stdin. Write the browser's physical root
// polylines as little-endian records on stdout. See browser_groom() in
// render_case.py for the corresponding stream reader.
'use strict'
const fs=require('node:fs')
const {endianness}=require('node:os')
const {makeInventory,makePairInventory,fields}=require('./design.js')
const {timeBounds}=require('./growth.js')
const {sample,geometryFor}=require('./individual.js')
const {makeHair}=require('./hair-geometry.js')
const {production,footprint}=require('./follicles.js')
const {shell}=require('./data.js').default
require('../sim-engine.js')

function check(ok,detail){
 if(!ok)throw new Error('Cannot reconstruct scalp geometry: '+detail)
}
const {sameLinks}=require('./felting.js')
function write(array){
 const bytes=Buffer.from(array.buffer,array.byteOffset,array.byteLength)
 for(let n=0;n<bytes.length;)n+=fs.writeSync(1,bytes,n,bytes.length-n)
}
function header(data){
 write(Buffer.from(JSON.stringify(data)+'\n'))
}
function validate(data){
 const s=data.settings
 check(endianness()==='LE','expected a little-endian Node.js installation')
 check(s?.arealRoots===true&&typeof s.patch==='boolean','expected an area-based case')
 const bounded=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi
 check(Number.isInteger(s.count)&&bounded(s.count,24,134),'section count')
 check(Array.isArray(data.strands)&&data.strands.length===(s.patch?2:s.count),'active sections')
 check(!Object.hasOwn(s,'independentPair')&&(!Object.hasOwn(data,'independentPair')||
   typeof data.independentPair==='boolean'),'independent pair flag')
 if(data.independentPair===true){
   check(data.version==='LocLab.3'&&s.patch&&Array.isArray(data.background)&&data.background.length===0,
     'independent pair must have only an active patch')
   check(Array.isArray(data.pair)&&data.pair.length===2&&data.pair.every((id,k)=>data.strands[k]?.id===id),
     'independent section IDs')
 }
 for(const k of ['ageDays','serviceDay','separationDay']){
  if(k!=='ageDays'&&s[k]===undefined)continue // Older files omitted care dates.
  check(Number.isInteger(s[k])&&bounded(s[k],...timeBounds[k]),k)
 }
 for(const [k,a,b] of [['width',.5,2],['depth',.5,2],['growth',3,21],
  ['fibreDensity',80,250],['diameter',4,12],['length',30,250],['stage',0,4],
  ['pattern',0,2],['projection',.1,1],['seed',1,2147483646],['variation',0,1],
  ['lengthSpread',0,1],['diameterSpread',0,1],['bend',0,1],['growthSpread',0,1],
  ['scatter',0,1],['texture',0,1],['frizz',0,1],['curl',0,1],['finish',0,1]]){
  check(bounded(s[k],a,b),k)
 }
 check(bounded(data.generatedAt,0,19.62),'generation gravity')
 for(const edit of Object.values(data.edits||{}))for(const [k,x] of Object.entries(edit)){
  check(Object.hasOwn(fields,k)&&bounded(x,...fields[k]),'section edit')
 }
}

// Use the same generator as the Studio worker. Building one section at a
// time avoids retaining an entire long-haired head in the renderer cache.
function shaftGeometry(h,s){
 const parts=makeHair(h,s,'hair',true,0),gather=parts[1]
 const g=parts.find(part=>part.userData.wrap)
 check(g,'missing winding geometry '+h.id)
 const {count,n}=g.userData,points=n+1
 const pos=g.attributes.position.array,flow=g.attributes.flow.array
 check(pos.length===3*count*points&&flow.length===4*count*points,'winding dimensions '+h.id)
 const rows=new Float32Array(flow.length)
 for(let j=0,i=0;j<rows.length;j+=4,i+=3){
   rows[j]=pos[i];rows[j+1]=pos[i+1];rows[j+2]=pos[i+2]
   // Packed winding curves have one vertex per point. A zero radius is
   // intentional at the hidden end of the wrap near the scalp.
   rows[j+3]=Math.abs(flow[j+3])
 }
 for(const part of parts)if(part!==gather)part.dispose()
 return {gather,wrap:{count,points},rows}
}

function exportCase(data){
 validate(data)
 const {settings:s,strands,generatedAt,edits}=data
 // The day-zero root budgets depend on which support and neighbours
 // were present in the original solve. A legacy crop uses the full head.
 const initial={...s,gravity:generatedAt}
 const inventory=data.independentPair===true?
   makePairInventory(globalThis.LabEngine,initial,edits||{},data.pair):
   makeInventory(globalThis.LabEngine,initial,edits||{})
 const sections=new Map(inventory.map(h=>[h.id,h]))
 const surface=s.patch?Float64Array.from(shell):new Float64Array()
 header({format:'LocLab.Gather.1',sections:strands.length,depths:surface.length})
 write(surface)
 for(const saved of strands){
   const h=sections.get(saved.id)
   check(h&&h.seed===saved.seed&&saved.line.length===h.line.length,'guide '+saved.id)
   check(Number.isFinite(saved.L)&&Math.abs(h.L-saved.L)<1e-6,'guide length '+saved.id)
   for(const key of ['p','box','n']){
     check(h[key].every((v,i)=>Math.abs(v-saved[key][i])<1e-6),key+' of '+saved.id)
   }
   // A spread copy discards the non-enumerable day-zero reference. Keep the
   // regenerated object and swap in the saved, possibly hand-posed guide.
   if(s.patch)h.patchBoxes=strands.map(r=>sections.get(r.id).box)
   h.line=saved.line
   if(saved.feed)h.feed=saved.feed
   if(s.naturalLocking){
     check(sameLinks(h.links??[],saved.links??[]),'shared roots '+h.id)
   }
   if((s.cycling||s.naturalLocking)&&h.history){
     for(const key of ['day','rate','produced','added','bound','loose','attached','shed','renewals','retained','natural','manualRetained','encounters']){
       const n=h.history[key]
       if(n!=null)check(Number.isFinite(saved.history?.[key])&&Math.abs(saved.history[key]-n)<1e-6,'growth '+key+' '+h.id)
     }
   }
   if(s.ageDays>0)check(h._start&&h._start.id===h.id,'missing day-zero geometry')
   const omitted=new Map((data.released||[]).filter(r=>r.owner===h.id).map(r=>[r.serial,r]))
   const total=footprint(h,s).hairs
   for(const k of omitted.keys())check(Number.isInteger(k)&&k>=0&&k<total,'unknown follicle')
   const extra=s.organicShaft===true?shaftGeometry(h,s):null
   const g=extra?.gather??geometryFor(h,s,s.patch)
   const {hairs,N,area,excursions,lengths,maxMismatch}=g.userData
   check(total===hairs&&N>0&&N<8192,'geometry dimensions')
   const exits=new Map(excursions.map(e=>[e.serial,e.mm]))
   const empty=[]
   for(let k=0;k<hairs;k++)if(lengths[k]===0)empty.push(k)
   const n=hairs-omitted.size-empty.length,points=N+1,flow=g.attributes.flow.array
   const generations=s.cycling?new Uint32Array(n):null
   const metadata=new Float64Array(n*9)
   const xyzw=new Float32Array(n*points*4)
   for(let k=0,row=0;k<hairs;k++){
     const a=sample(h,k,g),free=omitted.get(k)
     if(free){
       check(a.diameterMm===free.diameterMm&&
         a.points[0].every((v,i)=>Math.abs(v-free.state.line[0][i])<1e-6),'released follicle '+free.id)
       continue
     }
     if(!lengths[k])continue
     const {paused,rate,generation}=production(s,h,k)
     if(generations)generations[row]=generation
     metadata.set([k,a.diameterMm,rate,+paused,lengths[k],exits.get(k)??-1,...a.normal],row*9)
     for(let i=0;i<points;i++){
       const j=4*(row*points+i),p=a.points[i]
       xyzw[j]=p[0];xyzw[j+1]=p[1];xyzw[j+2]=p[2]
       // flow.w is a signed half-width at each side of a camera-facing strip.
       xyzw[j+3]=Math.abs(flow[8*(k*points+i)+3])
     }
     row++
   }
   header({id:h.id,total,n,points,area,maxMismatch,empty,generations:!!generations,hasStart:!!h._start,wrap:extra?.wrap})
   write(metadata)
   if(generations)write(generations)
   write(xyzw)
   if(extra)write(extra.rows)
   g.dispose()
 }
}
if(require.main===module)exportCase(JSON.parse(fs.readFileSync(0,'utf8')))
module.exports={validate}
