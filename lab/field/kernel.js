import {surface,partition} from '../grid.js'
import {skinQuery} from './mesh.js'
import data from '../data.js'
import {surfaceGuard} from '../skin-correction.js'
const {asin,atan2,sqrt,max,min,floor}=Math
export const properties=['contacts','betweenSections','nonlocalSelf','maxOverlapMm','maxBetweenMm','sumBetweenSlipMm','overlaps','over10um','sumOverlapMm','betweenOverlaps','immobileWitnessOverlaps','recorded','maxPoreDriftMm','maxSupportedDriftMm','meanFreeTipShiftMm','meanShiftMm','maxShiftMm','maxEdgeStrain','skinOverPoint1um','maxSkinIntrusionMm','maxHairStrain','freeTips','fixedEndpointOverlaps','maxFixedEndpointOverlapMm','porePairOverlaps','zeroRestLengthHairs']
export const dimensions=(id,g)=>{
 const {hairs,N}=g.userData
 return {id,hairs,N,n:hairs*(N+1)}
}
export function pack(g){
 const {position,flow}=g.attributes
 const step=g.userData.packed?1:2,p=position.array,f=flow.array,n=p.length/(3*step)
 const x=new Float32Array(3*n),r=new Float32Array(n)
 for(let i=0;i<n;i++){
  const j=i*step
  x[3*i]=p[3*j];x[3*i+1]=p[3*j+1];x[3*i+2]=p[3*j+2];r[i]=Math.abs(f[4*j+3])
 }
 return {x,r,free:g.userData.freeMask.slice()}
}
// Linearize the actual radial scalp at the original position of each vertex.
// A new tangent is computed for each point in the near-surface band.
function scalp(planes,x,s,support){
 const {width:w,depth:d}=s,refine=s.coherentRoots&&s.wearDays>0
 let missing=0
 const coord=(u,a)=>{
  const p=surface(u,a,refine);p.x*=w;p.y=8+(p.y-8)*d;return p
 }
 for(let i=0,k=0;i<x.length;i+=3,k+=4){
  let X=x[i]/w,Y=(x[i+1]-8)/d,Z=x[i+2]-53,L=sqrt(X*X+Y*Y+Z*Z)
  let u=asin(X/L),a=atan2(Y,Z)
  if(support.boxes){
   let side=Infinity
   for(const [cu,ca,du,da] of support.boxes){
    const duMm=max(0,Math.abs(u-cu)-Math.abs(du)/2)*L
    const daMm=max(0,Math.abs(a-ca)-da/2)*sqrt(Y*Y+Z*Z)
    side=min(side,duMm*duMm+daMm*daMm)
   }
   // A 0.1 mm rounded margin around the two solid patches.
   if(side>.01){planes[k+3]=10;support.outsidePatch++;continue}
  }
  if(u<=-1.3395||u>=1.3395||a<=-1.1195||a>=2.1995){
   support.mesh??=skinQuery(w,d);support.triangles++
   if(!support.mesh(x[i],x[i+1],x[i+2],planes,k)){planes[k+3]=10;missing++}
   continue
  }
  let A=(u+1.34)*50,B=(a+1.12)*50,l=floor(A),j=floor(B),t=A-l,b=B-j,z=j*135+l,h=data.shell
  const gap=L-((1-b)*((1-t)*h[z]+t*h[z+1])+b*((1-t)*h[z+135]+t*h[z+136]))-(refine?surfaceGuard(u,a):0)
  if(gap>2){planes[k+3]=10;continue}
  const n=coord(u+.0004,a).sub(coord(u-.0004,a)).cross(coord(u,a+.0004).sub(coord(u,a-.0004))).normalize()
  planes[k]=n.x;planes[k+1]=n.y;planes[k+2]=n.z;planes[k+3]=gap*(X*w*n.x+Y*d*n.y+Z*n.z)/L
 }
 return missing
}
export async function field(wasm,sections,s,pair,{mock=false}={}){
 const e=(await WebAssembly.instantiate(wasm)).instance.exports
 const address=k=>e.addr(k)>>>0
 let n=0,h=0,missing=0,loaded=0
 const support={mesh:null,triangles:0,outsidePatch:0}
 if(s.patch&&!mock&&s.count)support.boxes=partition(s).filter(h=>pair.includes(h.id)).map(h=>h.box)
 const cells=sections.map(row=>{const c={...row,offset:n,h0:h};n+=c.n;h+=c.hairs;return c})
 function check(x){
  if(x)throw Error((['','Memory limit. Try a smaller area.','Invalid fibre offsets','Nonfinite geometry or invalid radius','Missing fibres','Contact grid could not cover the material bounds','Unstable displacement'][x]||'Solver failed')+' No partial sample was substituted.')
 }
 check(e.setup(n,h))
 const floats=(k,l,offset=0)=>new Float32Array(e.memory.buffer,address(k)+4*offset,l)
 function load(k,values){
  if(k!==loaded)throw Error('Sections received out of order')
  const {x,r,free}=values
  let {offset,h0,id,N,hairs,n:m}=cells[k]
  if(free.length!==hairs||x.length!==3*m||r.length!==m||m!==(N+1)*hairs)throw Error('Missing material vertices')
  floats(0,3*m,offset*3).set(x);floats(1,m,offset).set(r)
  const planes=floats(3,m*4,offset*4)
  if(mock)planes.fill(10)
  else missing+=scalp(planes,x,s,support)
  const a=new Int32Array(e.memory.buffer,address(2)+24*h0,6*hairs),u=floats(2,6*hairs,6*h0)
  const sign=pair[0]===id?1:pair[1]===id?-1:0
  for(let l=0;l<hairs;l++){
   const j=l*6,i=offset+l*(N+1)
   a[j]=i;a[j+1]=i+N;a[j+2]=k;a[j+3]=free[l];u[j+5]=sign
  }
  loaded++
 }
 function setup(){if(loaded!==cells.length)throw Error('Incomplete field');check(e.reset())}
 function measure(){
  check(e.measure())
  let values=new Float64Array(e.memory.buffer,address(5),properties.length)
  const metrics=Object.fromEntries(properties.map((name,i)=>[name,values[i]]))
  if(!values.every(Number.isFinite))throw Error('Nonfinite observations')
  let pairs=new Map(),edges=new Map(),matrix=new Map()
  const i32=new Int32Array(e.memory.buffer,address(6),8*metrics.recorded),f32=floats(6,i32.length)
  function locate(i){
   let l=0,u=cells.length
   while(u-l>1){const k=(u+l)>>1;if(cells[k].offset<=i)l=k;else u=k}
   const c=cells[l],j=i-c.offset
   return {id:c.id,k:c.h0+floor(j/(c.N+1)),name:c.id+'/H'+String(floor(j/(c.N+1))+1).padStart(4,'0'),edge:j%(c.N+1)}
  }
  for(let j=0;j<i32.length;j+=8){
   const i=i32[j],k=i32[j+1],a=locate(i),b=locate(k)
   const label=a.k*h+b.k,key=i*n+k,gap=f32[j+2]
   const region=a.id+' + '+b.id
   const q=matrix.get(region)||{sections:region,hairPairs:0,edges:0,maxOverlapMm:0}
   q.edges++;q.maxOverlapMm=Math.max(q.maxOverlapMm,-gap)
   const old=pairs.get(label)
   if(!old)q.hairPairs++
   if(!old||gap<old.gapMm)pairs.set(label,{a:a.name,b:b.name,edgeA:a.edge,edgeB:b.edge,alpha:f32[j+3],beta:f32[j+4],gapMm:gap,lastStepSlipMm:f32[j+5]})
   matrix.set(region,q)
   edges.set(key,label)
  }
  if(edges.size!==metrics.recorded||edges.size!==metrics.betweenSections)throw Error('Incomplete or duplicate contact records')
  return {metrics:{...metrics,betweenHairPairs:pairs.size},matrix:[...matrix.values()],pairs,edges}
 }
 function step(g,drive,mu,axis=[1,0,0]){check(e.advance(...g,drive,mu,...axis))}
 function positions(k){const c=cells[k];return floats(4,3*c.n,3*c.offset).slice()}
 function difference(k,x){
  let c=cells[k],a=floats(4,3*c.n,3*c.offset),maxSq=0,sum=0
  for(let i=0;i<a.length;i+=3){
   const d=(a[i]-x[i])**2+(a[i+1]-x[i+1])**2+(a[i+2]-x[i+2])**2
   maxSq=max(maxSq,d);sum+=d
  }
  return {id:c.id,maxMm:sqrt(maxSq),rmsMm:sqrt(sum/c.n)}
 }
 function info(){return {vertices:n,hairs:h,sections:cells.length,unmappedVertices:missing,meshFallbackVertices:support.triangles,outsidePatchVertices:support.outsidePatch,allocatedBytes:e.memory.buffer.byteLength}}
 return {cells,info,load,setup,measure,step,positions,difference}
}
export function trial(sim,config,report,emit=null){
 const {gravity,friction,amplitudeMm,compare,steps=4}=config
 const total=(2*steps+2)*(compare?2:1)+1
 let done=0
 function status(text){report(text,done++,total)}
 const common=(a,b)=>{let count=0;for(const k of a.keys())if(b.has(k))count++;return count}
 function frame({metrics,matrix,pairs}){return {metrics,matrix,pairs:[...pairs.values()]}}
 sim.setup();status('Measuring initial clearances')
 const initial=sim.measure()
 function run(drive,label){
  for(let i=0;i<steps;i++){
   status(label+' · load '+(i+1)+' of '+steps)
   sim.step(gravity,drive*min(1,2*(i+1)/steps),friction,config.axis)
  }
  status(label+' · measuring at hold')
  const held=sim.measure()
  if(emit&&drive)emit("held",sim.cells.map((_,k)=>sim.positions(k)))
  for(let i=0;i<steps;i++){
   status(label+' · release '+(i+1)+' of '+steps)
   sim.step(gravity,0,friction,config.axis)
  }
  status(label+' · checking residuals')
  const end=sim.measure()
  return {held:frame(held),released:frame(end),
    sharedAfterRelease:{hairPairs:common(held.pairs,end.pairs),edgePairs:common(held.edges,end.edges)},
    sharedWithStart:{hairPairs:common(initial.pairs,end.pairs),edgePairs:common(initial.edges,end.edges)}}
 }
 let control=null,base=null
 if(compare){
  control=run(0,'Control')
  base=sim.cells.map((c,k)=>sim.positions(k));sim.setup()
 }
 const loaded=run(amplitudeMm,amplitudeMm?'Press':'Relax')
 const differences=base?.map((x,k)=>sim.difference(k,x))
 if(emit&&base)emit("control",base)
 return {version:'LocLab.Field.1',scope:sim.info(),config,dtMs:.4,releaseTimeMs:steps*.4,stepsPerPhase:steps,initial:frame(initial),control,loaded,differences,
  interpretation:'Discrete exposed-root solve. Gaps ≤1 µm at stored frames. Shared edge pairs do not imply persistent adhesion or knots. Unresolved intersections stay unresolved. Press along the axis between the selected roots. Scalp uses local planes. Bulk guides fixed.'}
}
