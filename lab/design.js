import {feltEnabled,bridges,distribute,neighbours} from './felting.js'
import {sectionGrowth} from './section-growth.js'
// Synthetic parameter sampling. Survey ranges describe coverage, not prevalence.
import {relaxExtremes} from './guide-bend.js'
import {production,footprint} from './follicles.js'
import {clearance} from './clearance.js'
import {timeDefaults,growthLedger} from './growth.js'
import {adjacent,evenly,partition,sameLocs,surface,unparted,withShares} from './grid.js'
import {Vector3 as V} from 'three'
import {drawScalp,hasScalp} from './scalp/settings.js'
import {until} from './hair/care.js'
import {dayOf,guideFor,isTold,nameOf,on as grown} from './hair/grown.js'
import {beside,gridAt,stillRight,told} from './hair/parting.js'
import {contentKey} from './section-key.js'
import {partless,wornLocs} from './hair/person.js'
import {drawHair,hasHair} from './hair/settings.js'
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const quant=(x,d)=>(Math.round(x/d)*d)
export const presets=[42,72,109,151,206]
export const draws={...timeDefaults,growthKey:0,lengthKey:0,freeHang:true}
export const extra={...draws,scatter:0,texture:.72,growthSpread:0,slack:7}
export const fields={diameter:[4,12],length:[30,250],growth:[3,21],rate:[0,.6],u:[-28,28],v:[-28,28],share:[.25,4]}
function generator(k){
 return ()=>{
   k=(k+0x6d2b79f5)|0
   let n=Math.imul(k^(k>>>15),k|1)
   n^=n+Math.imul(n^n>>>7,n|61)
   return ((n^n>>>14)>>>0)/4294967296
 }
}
// `events` = what is done to the head on certain days (lab/hair/events.js). Only locs of the growth engine take notice of it. Some of them part the
// head anew (lab/hair/parting.js): `cells` are sections of the day of the case, all of them when they are left out.
export function describe(s,local={},cells,events=[],body=guideFor){
 s=withShares(s,local)
 const care=grown(s)&&(events.length||s['hair.area'])?told(s,until(events,dayOf(s)),h=>footprint(h,s).hairs):null
 let all=null;const grid=()=>all??=care?[...care.values()].map(x=>x.cell):partition(s)
 cells??=grid()
 const global=generator(s.seed^0x6afe4a2)
 const phase=global()*6.2832, drift=global()*6.2832
 // Where a loc stands on the scalp, and the direction out of the skin there. Its own values belong to the section it had on day 0.
 const standing=cell=>{
   let [x,y,w,b]=cell.box
   const edit=!cell.cut&&local[cell.id]||{},draw=generator(s.seed^Math.imul(cell.seed,2654435761))
   const noise=()=>draw()*2-1
   const field=.55*Math.sin(3*x+phase)*Math.cos(2.7*y+drift)+.45*Math.cos(1.4*x-3.5*y+phase)
   const off=s.scatter||0
   const dx=noise(),dy=noise()
   const offset=[edit.u??(off*23*(dx*.67+field*.33)),edit.v??(off*23*(dy*.67-field*.33))]
   let p=cell.p,n=cell.n
   if(offset[0]||offset[1]){
     const u=x+Math.abs(w)*offset[0]/100,v=y+b*offset[1]/100
     p=surface(u,v).toArray()
     n=surface(u+.006,v).sub(surface(u-.006,v)).cross(surface(u,v+.006).sub(surface(u,v-.006))).normalize().toArray()
   }
   return {edit,noise,field,offset,p,n,y,onHead:{p:[p[0]*s.width,(p[1]-8)*s.depth+8,p[2]],n:new V(n[0]/s.width,n[1]/s.depth,n[2]).normalize().toArray()}}
 }
 // The locs that one was made of, as they were on that day, and how it came about. Locs that came from the same ones share them.
 // `key` = all of it as a short name.
 const older=new Map(),past=({event:{order,where,...event},heard,from,parts})=>{
   const was={day:event.day,event,heard,from:from.map(({cell,care,was,near,to})=>{
     if(!older.has(cell))older.set(cell,{id:cell.id,...standing(cell).onHead,box:cell.box,near,...(to&&{to}),...(care.length&&{care}),...(was&&{was:past(was)})})
     return older.get(cell)
   }),...(parts&&{parts:parts.map(c=>({id:c.id,...standing(c).onHead,box:c.box,near:c.near}))})}
   return {...was,key:contentKey(JSON.stringify({...was,from:was.from.map(x=>({...x,was:x.was?.key}))}))}
 }
 return cells.map(cell=>{
   const {edit,noise,field,offset,p,n,y,onHead}=standing(cell),texture=s.texture||0
   let loose=clamp(s.growth*(1+(s.growthSpread||0)*(.31*field+.23*noise())),3,21)
   // Counter-based draws leave the original random stream and every other trait alone.
   const growthNoise=key=>2*generator(s.seed^Math.imul(cell.seed,1597334677)^Math.imul(key,3812015801))()-1
   if(s.growthKey)loose=clamp(loose+s.growth*.22*growthNoise(s.growthKey),3,21)
   let growthLength
   if(s.lengthKey)growthLength=s.length*(1+s.lengthSpread*(.22*growthNoise(s.lengthKey^0x36ae61)+.052*Math.cos(y)+.045*field-.12*Math.max(-y-.12,0)))
   const tufts=field*.62+noise()*.38
   const vary=(x,t)=>clamp(x+texture*4*x*(1-x)*t)
   const traits={growth:edit.growth??loose,texture,
    frizz:vary(s.frizz,tufts*.4+noise()*.16),
    curl:vary(s.curl,tufts*.39+noise()*.23),
    tip:vary(s.tip,noise()*.46+tufts*.20),
    finish:vary(s.finish,-tufts*.42+noise()*.11)}
   // The growth engine makes the length and the width of a loc itself (lab/hair/grown.js).
   if(grown(s)){
     const slot={id:cell.id,seed:cell.seed,...onHead,box:cell.box,traits,offset,local:edit},known=care?.get(cell.id)
     if(known?.care.length)slot.care=known.care
     if(known?.was){slot.near=cell.near;slot.was=past(known.was)}
     // In the even parting the borders of the neighbours can move while those of this loc stay.
     else if(cell.even)slot.near=cell.near??beside(cell,grid())
     return {...slot,body:body(slot,s)}
   }
   let history=growthLedger(s,cell,traits.growth,edit)
   const follicleCell={seed:(cell.seed+Math.imul(s.seed-2026,0x9e3779b1))>>>0}
   const record={}
   if(s.arealRoots&&(s.cycling||feltEnabled(s))&&s.idlePct!==100){
     history=sectionGrowth(s,{...cell,...follicleCell,traits,local:edit},traits.growth,history.rate,undefined,record)
   }else if(s.arealRoots&&s.idlePct>0&&production(s,follicleCell,0).paused){
     let i=1,n=footprint(cell,s).hairs
     while(i<n&&production(s,follicleCell,i).paused)i++
     if(i===n)history={...growthLedger(s,cell,traits.growth,{rate:0}),inactive:true}
   }
   // Preserve the original day-zero guides byte for byte.
   const tracked=history.inactive||history.day>0||history.serviceDay>=0||s.rateSpread>0||
     (s.rate!=null&&s.rate!==timeDefaults.rate)||edit.rate!=null
   return {_mat:record.active,id:cell.id,growthLength,history:tracked?history:undefined,seed:cell.seed,...onHead,box:cell.box,traits,offset,local:edit}
 })
}
// `lay` lets the locs hang to rest, see `hang` in lab/scalp/hang.js. Without it, and in cases from before, they keep the lines that the generator drew.
export function makeInventory(E,s,edits,legacyRest=false,events=[],lay=null){
 return inOneGo(building(E,s,edits,legacyRest,undefined,events,!!lay),lay)
}
// The section grid supplies addresses and seeded traits. Only these two
// sections enter either the current or the day-zero mechanical solve.
export function makePairInventory(E,s,edits,ids=['L01.06','R01.06'],legacyRest=false,events=[],lay=null){
 return inOneGo(building(E,{...s,patch:true},edits,legacyRest,cellsOf(withShares(s,edits),ids,events),events,!!lay),lay)
}
// The same with pauses: whoever goes through it gets the drawn locs with their settings, and lays them before asking for the next ones. After those of the case come, for older locs, those of its first day. The guides are the last answer. `ids` = the two locs, or null for the whole head.
export function *makingInventory(E,s,edits,ids=null,legacyRest=false,events=[]){
 return yield* ids?building(E,{...s,patch:true},edits,legacyRest,cellsOf(withShares(s,edits),ids,events),events,true):building(E,s,edits,legacyRest,undefined,events,true)
}
function inOneGo(steps,lay){
 for(;;){
  const {done,value}=steps.next()
  if(done)return value
  lay(...value)
 }
}
function cellsOf(s,ids,events=[]){
 if(!Array.isArray(ids)||ids.length!==2)throw Error('Select two neighbouring sections.')
 const grid=grown(s)?gridAt(s,events,dayOf(s)):partition(s),cells=ids.map(id=>grid.find(h=>h.id===id))
 if(!cells[0]||!cells[1]||!adjacent(...cells))throw Error('Select two neighbouring sections on the current grid.')
 return cells
}
// Locs of a case that have to grow before it can be generated, because nobody has
// made their guides yet: section with its care, name, place in the list of
// sections. Whoever grows them (hair/crew.js) tells their guides. How many holes
// they have comes with the guide, so nobody has to search the scalp here.
export function ungrown(s,edits={},ids=null,events=[]){
 if(!grown(s))return []
 return sectionsOf(s,edits,events,ids?cellsOf(withShares(s,edits),ids,events):undefined).map(({h},place)=>({h,name:nameOf(h,s),place})).filter(({name})=>!isTold(name))
}
// Sections of a grown head as the growth engine gets them, each with what was
// done to it up to today. Nothing is grown for it. `count` = number of its
// holes, which are searched only when somebody asks.
export function sectionsOf(s,edits={},events=[],cells=undefined){
 const all=[];describe(s,edits,cells,events,h=>{all.push({h,get count(){return footprint(h,s).hairs}});return null});return all
}
function *building(E,s,edits,legacyRest,cells,events=[],hangs=false){
 s=withShares(s,edits)
 const options=cells?{...s,patchBoxes:cells.map(c=>c.box.slice())}:{...s,patch:false}
 const slots=describe(s,edits,cells,events)
 const inv=E.generate(slots,options)
 for(const h of inv){
   const {_mat:mat,care,near,was,body}=slots.find(t=>t.id===h.id)??{}
   // What befell the holes of a grown loc. It is no part of the saved case, because it follows from it.
   if(body?.touched)Object.defineProperty(h,'_touched',{value:body.touched})
   if(mat)Object.defineProperty(h,'_mat',{value:mat})
   if(care)h.care=care
   if(near)h.near=near
   if(was)h.was=was
 }
 if(!grown(s))bridges(inv,s)
 distribute(inv)
 if(inv.some(h=>h.links?.length))E.join(inv,s)
 // New controls keep the same unsupported-arm gravity law in both arms.
 // Preserve stored poses of cases made before this option existed.
 if(cells&&(s.balancedOverhang||feltEnabled(s))&&(s.ageDays||grown(s)))E.settleOverhang(inv,options)
 if(s.freeHang&&s.refinePose&&(clearance(inv).overlap>.05||E.metrics(inv).maxSkinIntrusion>.05)){
   const solver=E.dynamics(inv,s)
   for(let i=0;i<3;i++){
     solver.resolve()
     if(clearance(inv).overlap<.05&&E.metrics(inv).maxSkinIntrusion<.05)break
   }
 }
 if(s.arealRoots&&!legacyRest)relaxExtremes(inv,E,s)
  // Locs that somebody combined are one body. That comes after everything that keeps locs apart.
  const bodies=grown(s)?E.unite(inv,slots,options):[]
  // So far the locs have drawn shapes. Now each of them hangs down from its root by its own weight and stiffness, over the head and the other locs, and those of one body hang together.
  if(s.hangs&&hangs&&!legacyRest){
   yield [inv,options]
   E.comeDown(bodies)
  }
 for(let h of inv)h.rest=h.line.map(p=>p.slice())
 neighbours(inv,E.jointStats?.(inv,s))
 // Hairs grow from one loc into the next, so the drawing of a loc has to know the locs beside it.
 if(grown(s))for(const h of inv)Object.defineProperty(h,'_beside',{value:inv.filter(g=>g!==h&&adjacent(h,g)).map(({id,box,p,n,care,near,was,part,rest,L})=>({id,box,p,n,...(care&&{care}),...(near&&{near}),...(was&&{was}),...(part&&{part}),line:rest,L}))})
 // Day-zero contours use the same support, active sections and edits.
 // Omit the temporary geometry from the serialized case.
 if(s.arealRoots&&!grown(s)&&(s.ageDays>0||s.serviceDay===0)){
   const start=yield* building(E,{...s,ageDays:0,serviceDay:-1,separationDay:-1},edits,legacyRest,cells,[],hangs)
   inv.forEach((h,i)=>Object.defineProperty(h,'_start',{value:start[i]}))
 }
 return inv
}
// What was done on certain days still counts on another head. A loc is known there
// as long as it stands on the same piece of scalp, and a single hair only on its
// own head. Locs of the older kind keep the list without taking notice of it: the
// hair of the square does, and so do the locs as soon as they are made of their
// own hairs. `before` = the list as it was, when something on it has changed.
export function eventsFor(events,s,next,before=events){
 if(!events.some(e=>e.where?.locs))return events.slice()
 const same=s.seed===next.seed&&grown(s)&&grown(next),holes=(box,s)=>footprint({box},s).hairs
 return stillRight(events,next,s,before,box=>same&&holes(box,s)===holes(box,next))
}
// The same seed never switches between the evaluation pool and development.
export const splitFor=seed=>seed%5===4?'evaluation':'development'
// `thick`: usual thickness of each stage [mm]. Then a short loc is a thin one too. Without it any length can have any thickness, which is what trials over many heads ask for.
export function varied(s,locks,specs,key,onlySeed=false,thick=null){
 const rand=generator(key^0x4a51bef),r={...s,seed:key}
 if(onlySeed)return r
 // The even parting came later, and a head of older locs stays the one that its seed has always made.
 const stage=Math.floor(rand()*5),pattern=Math.floor(rand()*(grown(s)?evenly+1:evenly))
 if(!locks.has('stage'))r.stage=stage
 if(!locks.has('pattern'))r.pattern=pattern
 for(let [k,[a,b,d]] of Object.entries(specs)){
   let t=rand();if(locks.has(k))continue
   const n=k==='length'?presets[r.stage]*(.84+.32*t):thick&&k==='diameter'?thick[r.stage]*(.84+.32*t):a+(b-a)*(.05+.90*t)
   r[k]=+clamp(quant(n,d),a,b).toFixed(3)
 }
 // The scalp of another person, from draws of its own.
 const own=hasHair(s)?{...r,...drawHair(s,locks,key)}:r
 // How many locs people wear, for heads that are grown, and whose hair gathers without parts.
 if(grown(s)){if(!locks.has('count'))own.count=wornLocs(key);else if(!locks.has('hair.area'))own['hair.area']=0;if(!locks.has('pattern')&&partless(key,own['hair.start']))own.pattern=unparted}
 return hasScalp(s)?{...own,...drawScalp(s,locks,key)}:own
}
export function nextSeed(seed){return 1+Math.floor(generator(seed^0x1a367a)()*2147483645)}
export function shuffleSeed(seed){
 let key=nextSeed(seed)
 while(splitFor(key)!=='development'||key===seed)key=nextSeed(key)
 return key
}
// Round zero regenerates historical seed plans. Later rounds start a new
// deterministic stream, leaving the actual source head untouched.
function seedRows(source,round){
 if(!Number.isSafeInteger(round)||round<0||round>2147483645)throw Error('Invalid seed round')
 const seen=new Set([source]),rows=[]
 let key=1+(source-1+round*104729)%2147483646
 for(let i=0;i<12;i++){
   const split=i<6?'development':'evaluation'
   do{key=nextSeed(key)}while(seen.has(key)||splitFor(key)!==split)
   seen.add(key)
   rows.push({key,split})
 }
 return rows
}
// The next round without a head that somebody has seen, from `first` on. Any round can be the first: a head is only unseen
// for the last check when it isn't the same one after every start.
export function unusedRound(source,viewed,first=0){
 for(let k=0;k<2147483646;k++){
   const round=(first+k)%2147483646
   if(seedRows(source,round).every(({key})=>!viewed.has(key)))return round
 }
 throw Error('No unused seed round')
}
export function plan(s,locks,specs,onlySeed,ids,edits,round=0,events=[]){
 const care=other=>events.length?{events:structuredClone(other?eventsFor(events,s,other):events)}:{}
 const cases=seedRows(s.seed,round).map(({key,split})=>{
   const r=varied(s,locks,specs,key,onlySeed)
   const same=sameLocs(s,r)
   return {split,settings:r,locks:[...locks],edits:same?structuredClone(edits):{},pair:same?ids.slice():['L01.06','R01.06'],...care(r)}
 })
 return {version:'LocLab.Study.1',...(round?{round}:{}),input:{...s},source:{locks:[...locks],pair:ids.slice(),edits:structuredClone(edits),...care()},scope:onlySeed?'seeds':'unlocked',cases}
}
