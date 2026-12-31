// One head of any size and shape, made from today's head.
//
// Rule: every head has the same middle and the same angles (u, v). A point of today's head moves along
// its ray from the middle by one smooth factor per direction, p = middle + s (p0 - middle). So ears,
// nose, neck, hairline and textures keep their place, and every table made for today's head can be used
// through `unwarp`. Without settings s is 1 and every number is today's number, bit for bit.
//
// The format of the returned object is agreed with the scalp and the interface (INTERFACE.md, section 1).
import {fitHead,fitKit} from './fit.js'
import {arcOver,measure,shapeNames} from './measure.js'
import {average,follow,groupOf,highest,lowest,presetHead,widest} from './population.js'
import {areaBetween,makeLines} from './lines.js'
import {createBody} from './body.js'
import {earHoles,middle,need,radiusAt,todayMap,todayRing,wideMap} from './template.js'
const {PI,atan2,cos,floor,hypot,max,min,round,sin,sqrt}=Math

export {presets,drawHead,groups} from './population.js'
export {readTemplate} from './template.js'
export {partition} from './partition.js'

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'head-accepted',where:'accepted',what:'Numbers outside `accepted` are refused with an error.',why:'Nothing was measured there and the head would stop looking like one.',effect:'No heads of young children, no heads beyond about 5 SD.',evidence:'assumption'},
 {id:'head-face',where:'headShape',what:'The face keeps the features of today\'s head. Only its size and breadth change.',why:'The task was the scalp.',effect:'Every head looks like a relative of today\'s head.',evidence:'derived'},
 {id:'head-gap-reach',where:'gap',what:'Further than about 16 mm from the skin the distance is not known. The number given there is too small, never too large, and the direction is that of the ray.',
  why:'Today\'s distance volume ends there.',effect:'None for contact.',evidence:'derived'},
 {id:'head-gap-first-order',where:'gap',what:'The distance is that of today\'s head times the stretching at the place.',why:'A new distance volume would take minutes.',effect:'Exact at the skin. Up to 10 mm away it was off by at most 0.15 mm on three heads.',evidence:'derived'},
 {id:'head-whorl',where:'marks.whorl',what:'One whorl at u = 0, v = 0.82, clockwise, on every head.',why:'As in lab/scalp/regions.js.',effect:'No heads with two whorls or with one that turns the other way.',evidence:'assumption'},
 {id:'head-map-edge',where:'surface',what:'A place outside `range` gives the nearest place on its edge.',why:'As `scalpPoint` in lab/scalp/regions.js.',effect:'Ears, face and lower neck are not part of the map.',evidence:'derived'}
]

/** Smallest and largest number that is accepted for each setting.
 * @type {object} name: [low, high] [mm, degrees]
 * @equation mean of all adults -/+ about 5 SD, rounded; lines: what fits on such heads
 * @source spreads in 09-heads
 * @limits see limits: head-accepted
 */
export const accepted=Object.freeze({length:[150,245],breadth:[118,190],earToTop:[92,170],circumference:[450,680],earToBack:[65,135],earBreadth:[105,185],backBulge:[2,50],
 hairlineHeight:[40,135],hairlineWidth:[90,175],templeRecession:[-45,80],napeHeight:[-75,20],neck:[240,560],shoulder:[270,530],shoulderSlope:[5,50],faceBreadth:[105,180],earToShoulder:[90,270]})
const lineNames=['hairlineHeight','hairlineWidth','templeRecession','napeHeight'],bodyNames=['shoulder','shoulderSlope','earToShoulder'],known=[...Object.keys(accepted),'preset','sex']
// Drawn people carry these too. Ears and shoulders do not use them.
const silent=['earLength','earProtrusion','earToNeckBone','shoulderLength']

/** Checks the settings and completes them.
 * @param {object} head - settings, see `headShape` [mm, degrees]
 * @param {object} today - measures of today's head [mm]
 * @returns {object} {shape, line, body}: all nine shape measures, the lines that were asked for, the shoulders [mm, degrees]
 * @equation base = today's head, or the preset, or the average of the sex; the rest follows by the measured links
 * @source `follow` in population.js
 * @limits today's head has no shoulders: they follow from its size as in the group
 */
function complete(head,today){
 const given={}
 for(const [name,value] of Object.entries(head)){
  if(value===undefined||value===null||name==='preset'||name==='sex'||silent.includes(name))continue
  if(!known.includes(name))throw Error(`A head has no setting called "${name}". Known: ${known.join(', ')}.`)
  const [low,high]=accepted[name]
  if(typeof value!=='number'||!(value>=low&&value<=high))throw RangeError(`${name} must be a number from ${low} to ${high}, not ${value}.`)
  given[name]=value
 }
 if(head.sex!==undefined&&head.sex!==null&&head.sex!=='male'&&head.sex!=='female')throw Error('sex must be male or female.')
 let base,group,lines=[]
 if(head.preset&&head.preset!=='today'){({person:base,group}=presetHead(head.preset,head.sex));lines=['hairlineHeight','hairlineWidth','templeRecession']}
 else if(head.sex){group=groupOf(head.sex);base=average(head.sex);lines=['hairlineHeight','hairlineWidth','templeRecession']}
 else{
  group=groupOf('male');const mean=average('male'),ours=Object.fromEntries(shapeNames.map(n=>[n,today[n]]))
  base={...follow(mean,ours,group),...ours}
 }
 const all=follow(base,given,group)
 // A line that merely follows must fit on the head. One that was asked for is kept, and listed in `missed` if it cannot be.
 if(given.hairlineWidth===undefined)all.hairlineWidth=min(all.hairlineWidth,widest*all.breadth)
 if(given.hairlineHeight===undefined)all.hairlineHeight=min(all.hairlineHeight,all.earToTop-highest)
 if(given.templeRecession===undefined)all.templeRecession=max(all.templeRecession,lowest-all.hairlineHeight)
 const pick=list=>Object.fromEntries(list.map(n=>[n,all[n]]))
 return {shape:pick(shapeNames),line:pick(lineNames.filter(n=>given[n]!==undefined||lines.includes(n))),body:pick(bodyNames),slope:given.shoulderSlope}
}

/** Makes a head.
 * @param {object} head - all optional: preset, sex, length, breadth, earToTop, circumference, earToBack, earBreadth, backBulge, hairlineHeight, hairlineWidth, templeRecession, napeHeight, neck, shoulder, shoulderSlope; also faceBreadth and earToShoulder, which else follow [mm, degrees]
 * @param {object} template - {positions, normals, uv, index, face, volume} of today's head, see `readTemplate` [mm]
 * @returns {object} frozen, see INTERFACE.md section 1; parts that cost time (mesh, face, ring, body, measures.scalpArea, arcs) are made when they are first read. On top of the agreed fields: `field` (coefficients or null), `missed` (measures that could not be met)
 * @equation p = middle + s(d) (p0 - middle), s = exp(sum of smooth waves), see field.js and fit.js
 * @source INTERFACE.md section 1; 09-heads
 * @limits see limits
 */
export function headShape(head={},template){
 const none=Object.entries(head).every(([k,v])=>v===undefined||v===null||(k==='preset'&&v==='today'))
 if(!none)need(template,['positions','index'])
 const wanted=none?null:complete(head,fitKit(template).today)
 const fit=none?{field:null,missed:[]}:fitHead(wanted.shape,template)
 return assemble(template,fit,wanted,none)
}

/** Builds the returned object from a field.
 * @param {object} template - today's head [mm]
 * @param {object} fit - {field, coefficients, missed} [none]
 * @param {object} wanted - {shape, line, body}, null for today's head [mm, degrees]
 * @param {boolean} usual - true for today's head [none]
 * @returns {object} the head [none]
 * @equation see each part
 * @source INTERFACE.md section 1
 * @limits see limits
 */
function assemble(template,fit,wanted,usual){
 const {field}=fit,[mx,my,mz]=middle,turn=[0,0,0]
 const lazy=make=>{let made=false,value;return ()=>{if(!made){value=make();made=true}return value}}

 // The factor, and the way from today's head to this one and back.
 const scaleAt=(x,y,z)=>{if(!field)return 1;const a=x-mx,b=y-my,c=z-mz,r=sqrt(a*a+b*b+c*c);return r?field.scale(a/r,b/r,c/r):field.scale(0,0,1)}
 const warp=(x,y,z,out=[0,0,0])=>{if(!field){out[0]=x;out[1]=y;out[2]=z;return out}const s=scaleAt(x,y,z);out[0]=mx+s*(x-mx);out[1]=my+s*(y-my);out[2]=mz+s*(z-mz);return out}
 const unwarp=(x,y,z,out=[0,0,0])=>{if(!field){out[0]=x;out[1]=y;out[2]=z;return out}const s=1/scaleAt(x,y,z);out[0]=mx+s*(x-mx);out[1]=my+s*(y-my);out[2]=mz+s*(z-mz);return out}

 // The scalp as radii over two angles.
 const base=usual?todayMap:wideMap,map={...base,radii:base.radii}
 if(field){
  map.radii=new Float64Array(base.radii.length)
  for(let j=0,k=0;j<base.rows;j++)for(let i=0;i<base.columns;i++,k++){const u=base.startU+i/50,v=base.startV+j/50;map.radii[k]=base.radii[k]*field.scale(sin(u),sin(v)*cos(u),cos(v)*cos(u))}
 }
 const {startU,startV,endU,endV}=map
 const surface=(u,v,out=[0,0,0])=>{
  const r=radiusAt(map,u,v),a=min(max(u,startU),endU),b=min(max(v,startV),endV)
  out[0]=r*sin(a);out[1]=my+r*sin(b)*cos(a);out[2]=mz+r*cos(b)*cos(a);return out}
 const near=[0,0,0],far=[0,0,0]
 const normal=(u,v,out=[0,0,0],reach=.02)=>{
  const side=min(max(u,startU),endU),back=min(max(v,startV),endV)
  surface(side+reach,back,far);surface(side-reach,back,near)
  const ax=far[0]-near[0],ay=far[1]-near[1],az=far[2]-near[2]
  surface(side,back+reach,far);surface(side,back-reach,near)
  const bx=far[0]-near[0],by=far[1]-near[1],bz=far[2]-near[2],x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,size=sqrt(x*x+y*y+z*z)
  out[0]=x/size;out[1]=y/size;out[2]=z/size;return out}
 const place=(x,y,z,out=[0,0,0])=>{const a=x-mx,b=y-my,c=z-mz,q=sqrt(b*b+c*c),u=atan2(a,q),v=atan2(b,c);out[0]=u;out[1]=v;out[2]=sqrt(a*a+b*b+c*c)-radiusAt(map,u,v);return out}

 // Distance to the skin of the head alone, from today's volume.
 const inside=[0,0,0]
 const headGap=(x,y,z,out,level=false)=>{
  const {d,size,min:lo,step}=need(template,['volume']).volume,n=size[0],b=n*size[1];unwarp(x,y,z,inside)
  const X=(inside[0]-lo[0])/step,Y=(inside[1]-my+my-lo[1])/step,Z=(inside[2]-lo[2])/step,i=floor(X),j=floor(Y),k=floor(Z),ox=x-mx,oy=y-my,oz=z-mz,r=sqrt(ox*ox+oy*oy+oz*oz)||1
  if(!(i>=0&&j>=0&&k>=0&&i<n-1&&j<size[1]-1&&k<size[2]-1)){if(out){out[0]=ox/r;out[1]=oy/r;out[2]=oz/r}return 127*.125*(field?scaleAt(x,y,z):1)}
  const l=i+n*j+b*k,u=X-i,t=Y-j,w=Z-k,a=d[l],e=d[l+n],c=d[l+b],f=d[l+n+b],da=d[l+1]-a,de=d[l+n+1]-e,dc=d[l+b+1]-c,df=d[l+n+b+1]-f
  const A=a+u*da,B=e+u*de,C=c+u*dc,D=f+u*df,low=A+t*(B-A),high=C+t*(D-C),value=(low+w*(high-low))*.125
  // Without the correction for the slope the value has no jumps where two parts of the skin are equally near. The body melts with this one.
  if(level)return value*(field?scaleAt(x,y,z):1)
  let gx=(1-w)*((1-t)*da+t*de)+w*((1-t)*dc+t*df),gy=(1-w)*(B-A)+w*(D-C),gz=high-low;const before=sqrt(gx*gx+gy*gy+gz*gz)
  if(before<1e-6){if(out){out[0]=ox/r;out[1]=oy/r;out[2]=oz/r}return value*(field?scaleAt(x,y,z):1)}
  if(!field){if(out){out[0]=gx/before;out[1]=gy/before;out[2]=gz/before}return value}
  // Slope of today's distance at the place it came from, turned into the slope here.
  const s=field.at(ox/r,oy/r,oz/r,turn),along=(ox*gx+oy*gy+oz*gz)/r;gx-=along*turn[0];gy-=along*turn[1];gz-=along*turn[2]
  const after=sqrt(gx*gx+gy*gy+gz*gz)||1;if(out){out[0]=gx/after;out[1]=gy/after;out[2]=gz/after}
  // Far out today's distance is cut off at 15.9 mm and has no slope any more, so the correction fades out before.
  return value*s*(1+(before/after-1)*min(1,max(0,(15.5-value)/3)))}

 // Corners of the mesh, moved; directions turned with them.
 const mesh=lazy(()=>{
  const {positions:P,normals:N,uv,index}=need(template,['positions','normals','uv','index'])
  if(!field)return Object.freeze({positions:P,normals:N,uv,index})
  const positions=new Float32Array(P.length),normals=new Float32Array(N.length)
  for(let i=0;i<P.length;i+=3){
   const x=P[i]-mx,y=P[i+1]-my,z=P[i+2]-mz,r=hypot(x,y,z),s=field.at(x/r,y/r,z/r,turn),a=(x*N[i]+y*N[i+1]+z*N[i+2])/r,p=N[i]-a*turn[0],q=N[i+1]-a*turn[1],w=N[i+2]-a*turn[2],l=hypot(p,q,w)||1
   positions[i]=mx+s*x;positions[i+1]=my+s*y;positions[i+2]=mz+s*z;normals[i]=p/l;normals[i+1]=q/l;normals[i+2]=w/l}
  return Object.freeze({positions,normals,uv,index})})
 const face=lazy(()=>{const F=need(template,['face']).face;if(!field)return F;const out=new Float32Array(F.length),p=[0,0,0];for(let i=0;i<F.length;i+=3){warp(F[i],F[i+1],F[i+2],p);out.set(p,i)}return out})
 const ring=lazy(()=>{
  if(!field)return todayRing
  const out=new Uint16Array(todayRing.length)
  for(let j=0,k=0;j<41;j++)for(let i=0;i<80;i++,k++){const u=i*PI/40,v=j*PI/40;out[k]=round(todayRing[k]*field.scale(cos(u)*sin(v),sin(u)*sin(v),cos(v)))}
  return out})

 // Landmarks. They sit on corners of the mesh or move with their ray.
 const kit=lazy(()=>fitKit(need(template,['positions','index'])).kit)
 const spot=name=>{const P=template.positions,i=3*kit().spot[name];return warp(P[i],P[i+1],P[i+2])}
 const lines=lazy(()=>makeLines({surface,range:{u:[startU,endU],v:[startV,endV]},notch:template?.positions?spot('tragionRight'):[-69.9149398803711,6.354003429412842,17.794292449951172]},wanted?.line))
 const marks=lazy(()=>{
  const whorl=Object.assign(surface(0,.82),{sense:1,place:Object.freeze([0,.82])})
  return Object.freeze({earHoleLeft:warp(...earHoles.earHoleLeft),earHoleRight:warp(...earHoles.earHoleRight),tragionLeft:spot('tragionLeft'),tragionRight:spot('tragionRight'),top:spot('top'),back:spot('back'),noseBridge:spot('noseBridge'),napePoint:spot('nape'),whorl})})
 const finished=lazy(()=>field?measure(mesh().positions,kit()):fitKit(need(template,['positions','index'])).today)
 const body=lazy(()=>usual||!template?.volume?null:createBody({positions:mesh().positions,spot:kit().spot,notch:spot('tragionRight'),gap:headGap,level:(x,y,z)=>headGap(x,y,z,null,true)},wanted.body))
 const bodyMesh=lazy(()=>body()?.mesh()??null),area=lazy(()=>areaBetween(surface,lines().lines))
 const arc=over=>()=>arcOver(mesh().positions,mesh().index,spot('tragionRight'),spot('tragionLeft'),over())
 const arcTop=lazy(arc(()=>{const [,y]=spot('tragionRight'),[,,z]=spot('top');return [0,y,z]})),arcHairline=lazy(arc(()=>surface(0,lines().lines.front(0))))
 const measures=lazy(()=>{
  const m=finished(),l=lines().measures,out={}
  for(const name of shapeNames)out[name]=m[name]
  Object.assign(out,l,body()?.measures)
  Object.defineProperties(out,{scalpArea:{enumerable:true,get:area},arcTop:{enumerable:false,get:arcTop},arcHairline:{enumerable:false,get:arcHairline}})
  return Object.freeze(out)})
 // A slope that does not go together with the height of the shoulders.
 const slope=lazy(()=>{const got=wanted?.slope===undefined?undefined:body()?.measures.shoulderSlope;return got===undefined||Math.abs(got-wanted.slope)<=1?[]:[{name:'shoulderSlope',wanted:wanted.slope,got}]})
 const list=wanted?[...Object.values(wanted.shape),...lineNames.map(n=>wanted.line[n]),...Object.values(wanted.body)]:null

 return Object.freeze({
  key:usual?'today':'head '+list.map(x=>x===undefined?'-':x.toFixed(4)).join(' '),usual,middle:[mx,my,mz],range:Object.freeze({u:Object.freeze([startU,endU]),v:Object.freeze([startV,endV])}),
  shell:Object.freeze({columns:map.columns,rows:map.rows,perRadian:50,startU,startV,radii:usual?Float64Array.from(map.radii):map.radii}),
  get ring(){return ring()},surface,normal,place,scaleAt,warp,unwarp,
  gap:usual?headGap:(x,y,z,out)=>(body()??{gap:headGap}).gap(x,y,z,out),
  get lines(){return lines().lines},get marks(){return marks()},get measures(){return measures()},get mesh(){return mesh()},get face(){return face()},get body(){return bodyMesh()},
  field:fit.coefficients??null,get missed(){return [...fit.missed,...lines().missed,...slope()]}
 })
}
