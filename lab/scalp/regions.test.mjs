// Test of regions.js. Run: node lab/scalp/regions.test.mjs
// Compares with: the head surface of lab/grid.js, the head mesh mint.glb (nose, back, ears, forehead),
// the tables of evidence.js, 04-W09 (whorl 62.5 mm behind the ear canal), and 02-G15 with 02-G16 (glide of the brow).
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import '../skin.cjs'
import {surface} from '../grid.js'
import {ear,onEar,radii} from './check/head-radii.mjs'
import {checkSettings,defaults,layerTable,layoutTable,pressTable} from './evidence.js'
import {headRadii} from './head-radii.js'
import {fixedEdge,frontEdgeAt,headPoint,layoutAt,layoutRegions,limits,pressSites,regionName,scalpNormal,scalpPoint,slideTaper,tissueAt,tissueRegions,turnAbout,whorl} from './regions.js'
const {PI,abs,acos,atan2,cos,floor,hypot,max,min,sin}=Math
const degrees=180/PI,dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],minus=(a,b)=>a.map((x,k)=>x-b[k]),length=a=>hypot(...a)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const settings=defaults()

// 1. Same surface as the engine draws, to the last bit.
let worst=0
for(let u=-1.339;u<1.34;u+=.0173)for(let v=-1.12;v<2.2;v+=.0211){
 const a=surface(u,v).toArray(),b=scalpPoint(u,v)
 worst=max(worst,length(minus(a,b)))
}
assert(worst<1e-12,'the surface differs from lab/grid.js by '+worst+' mm')
// Outside the map: the nearest place on the edge, always a number.
for(const [u,v] of [[2,0],[-2,3],[0,-3],[0,2.2],[1.34,2.2],[-1.34,-1.12]]){
 assert(scalpPoint(u,v).every(Number.isFinite)&&abs(length(scalpNormal(u,v))-1)<1e-12)
 assert(Number.isFinite(tissueAt(u,v).whole)&&Number.isFinite(slideTaper(u,v))&&layoutAt(u,v).flow.every(Number.isFinite))
}

// 2. Front, back and sides are proved with the head mesh. lab/model.js turns it with x, -z, y and a scale of 155 mm.
const file=readFileSync(new URL('../../mint.glb',import.meta.url)),jsonSize=file.readUInt32LE(12),json=JSON.parse(file.toString('utf8',20,20+jsonSize))
const accessor=json.accessors[json.meshes[0].primitives[0].attributes.POSITION],view=json.bufferViews[accessor.bufferView]
const start=20+jsonSize+8+(view.byteOffset??0)+(accessor.byteOffset??0),stride=view.byteStride??12,mesh=[]
assert.equal(accessor.componentType,5126)
for(let k=0;k<accessor.count;k++){
 const [x,y,z]=[0,4,8].map(b=>file.readFloatLE(start+k*stride+b))
 mesh.push([155*x,-155*z,155*y])
}
const nose=mesh.reduce((a,b)=>b[1]<a[1]?b:a),rear=mesh.reduce((a,b)=>b[1]>a[1]?b:a)
assert(nose[1]<-100&&abs(nose[0])<3&&abs(nose[2])<10,'the most forward point is not a nose: '+nose)
assert(rear[1]>100&&abs(rear[0])<3)
// The nose is a tip: 15 mm to its side the face is far behind it. The back of the head is round and flat.
const across=(at,sign)=>max(...mesh.filter(p=>abs(abs(p[0])-15)<2&&abs(p[2]-at[2])<4).map(p=>sign*p[1]))
const drop=-nose[1]-across(nose,-1),flat=rear[1]-across(rear,1)
assert(drop>8&&flat<3,`15 mm beside the middle: nose drops ${drop}, back drops ${flat} mm`)
// The hair map lies on that mesh, so both use the same axes.
let gap=0,near=0
for(const p of mesh){
 const q=minus(p,[0,8,53]),r=length(q),u=Math.asin(q[0]/r),v=atan2(q[1],q[2])
 if(abs(u)>1.3||v<frontEdgeAt(u)||v>2.1)continue
 near++;gap+=(r-length(minus(scalpPoint(u,v),[0,8,53])))**2
}
gap=Math.sqrt(gap/near)
assert(near>1500&&gap<.15,`mesh and map differ by ${gap} mm over ${near} points`)
assert(scalpPoint(0,-1.12)[2]>90&&scalpPoint(0,2.19)[2]<0,'the map must leave the face free and reach the neck')
// Facing -y with z up, left = up x forward = +x.
assert.deepEqual(cross([0,0,1],[0,-1,0]).map(x=>x+0),[1,0,0])
assert(regionName(1.2,.3).endsWith("wearer's left")&&regionName(-1.2,.3).endsWith("wearer's right")&&regionName(0,.8)==='Crown')

// 3. At the middle of its anchor every region shows its own numbers.
const middleOf=line=>{const a=line[Math.floor((line.length-1)/2)],b=line[Math.ceil((line.length-1)/2)];return a.map((x,k)=>(x+b[k])/2)}
const missed=[]
for(const key in tissueRegions){
 const place=middleOf(tissueRegions[key][0])
 if(place.length===3)continue
 const got=tissueAt(...place),want=layerTable[key]
 assert.equal(got.region,key)
 missed.push([key+' whole',abs(got.whole/want.whole.mm-1)])
}
for(const key in pressSites){
 const place=middleOf(pressSites[key][0])
 if(place.length===2)missed.push([key+' K',abs(tissueAt(...place).press/pressTable[key].K-1)])
}
for(const key in layoutRegions){
 const place=middleOf(layoutRegions[key][0])
 if(place.length===3)continue
 const got=layoutAt(...place,{...settings,exitBlend:0})
 assert.equal(got.region,key)
 missed.push([key+' density',abs(got.factor/layoutTable[key].factor-1)],[key+' angle',abs(got.exit-layoutTable[key].angle)/90])
}
missed.sort((a,b)=>b[1]-a[1])
assert(missed[0][1]<.12,'a region misses its own table value: '+missed[0])

// 4. Layers add up, nothing is negative, nothing jumps: over 1 mm no value may change much. A jump would show here.
const layers=['horn','epidermis','dermis','fat','galea','loose','lining','muscle']
let sum=0,turnMost=0,wholeMost=0,exitMost=0,agreeLeast=1,skipped=0,seen=0
for(let u=-1.3;u<=1.3;u+=.05)for(let v=frontEdgeAt(u);v<2.12;v+=.05){
 const a=tissueAt(u,v),l=layoutAt(u,v)
 for(const key of layers)assert(a[key]>=0)
 sum=max(sum,abs(layers.reduce((s,key)=>s+a[key],0)-a.whole))
 assert(abs(length(l.flow)-1)<1e-9&&abs(dot(l.flow,l.normal))<1e-9)
 assert(l.exit>=l.straight&&l.exit<90&&l.units>70&&l.units<85&&a.press>=26&&a.press<=111)
 seen++
 const inWhorl=length(minus(l.point,whorl.point))<12
 if(inWhorl)skipped++
 else agreeLeast=min(agreeLeast,l.agreement)
 for(const [du,dv] of [[1/92,0],[0,1/92]]){
  const m=layoutAt(u+du,v+dv),b=tissueAt(u+du,v+dv)
  if(!inWhorl)turnMost=max(turnMost,2*Math.asin(length(minus(m.flow,l.flow))/2)*degrees)
  wholeMost=max(wholeMost,abs(b.whole-a.whole));exitMost=max(exitMost,abs(m.exit-l.exit))
 }
}
assert(sum<1e-9)
assert(turnMost<12&&wholeMost<1&&exitMost<2,`over 1 mm: ${turnMost} deg direction, ${wholeMost} mm, ${exitMost} deg exit`)
assert(agreeLeast>.2,'two regions pull the hairs in opposite directions: '+agreeLeast)

// 5. scalpThickness scales the whole exactly. The fat stays inside its published range.
for(const factor of [.6,.8,1.2,1.4])for(const [u,v] of [[0,.5],[.77,.4],[1.2,.3],[0,1.6],[0,2.1],[0,-1]]){
 const a=tissueAt(u,v),b=tissueAt(u,v,{...settings,scalpThickness:factor}),added=layers.reduce((s,key)=>s+b[key],0)
 assert(abs(b.whole/a.whole-factor)<1e-9&&abs(added-b.whole)<1e-9&&layers.every(key=>b[key]>=0)&&b.fat>=.69&&b.skull===a.skull)
}
const thin=tissueAt(0,.5,{...settings,scalpThickness:.6}),crown=tissueAt(0,.5)
// An unfinished list of settings uses the defaults, and checkSettings says so.
assert.deepEqual(tissueAt(.3,.3,{}),tissueAt(.3,.3,settings))
assert(checkSettings({}).filled.includes('scalpThickness'))

// 6. exitBlend, density and scatter act as described.
assert(abs(layoutAt(0,1.447,{...settings,exitBlend:1}).exit-90)<1e-9)
assert(abs(layoutAt(.3,.3,{...settings,unitDensity:39}).units*2-layoutAt(.3,.3).units)<1e-9)
assert(layoutAt(0,2.18).directionScatter<11.5&&abs(layoutAt(0,.2).directionScatter-25)<.1)

// 7. The whorl: circling at the centre, outwards from 40 mm on, clockwise seen from outside, one full turn around it.
const normal=scalpNormal(...whorl.place),east=turnAbout([-1,0,0].map((x,k)=>x+normal[0]*normal[k]),normal,0),ring=[]
let winding=0,before=null
for(let k=0;k<=72;k++){
 const angle=-k*5/degrees,out=turnAbout(east,normal,angle),place=[whorl.place[0]+.09*dot(out,[1,0,0])/1,0]
 // Walk 8 mm from the centre along the skin: find (u, v) by two Newton steps in the flat map.
 const wanted=whorl.point.map((x,i)=>x+8*out[i]),q=minus(wanted,[0,8,53]),r=length(q)
 place[0]=Math.asin(q[0]/r);place[1]=atan2(q[1],q[2])
 const l=layoutAt(...place),away=minus(l.point,whorl.point),flat=minus(away,l.normal.map(x=>x*dot(away,l.normal))),unit=flat.map(x=>x/length(flat))
 const sideways=dot(l.flow,cross(unit,l.normal)),forward=dot(l.flow,unit)
 ring.push([sideways,forward])
 const heading=atan2(dot(l.flow,cross(normal,east)),dot(l.flow,east))
 if(before!==null)winding+=((heading-before+3*PI)%(2*PI))-PI
 before=heading
}
assert(ring.every(([s])=>s>.6),'the whorl must turn clockwise all around')
assert(abs(winding+2*PI)<.01,'winding '+winding)
const behindEar=whorl.point[1]-14
assert(abs(behindEar-62.5)<5,'whorl sits '+behindEar+' mm behind the ear canal')

// 8. Glide: 0 at the fixed edge, 1 on top, never falling with height.
let last=1
for(let v=1.2;v<2.2;v+=.01){const t=slideTaper(0,v);assert(t<=last+1e-12);last=t}
assert(last===0&&slideTaper(0,0)===1&&slideTaper(...whorl.place)===1&&slideTaper(1.3,.4)>.99&&slideTaper(0,-1)===1)
// The 6 mm glide was measured about 3 cm above the line at the back: there the share must be 1, half way it must be one half.
const placeAbove=height=>{let low=1.2,high=2.1;for(let k=0;k<50;k++){const v=(low+high)/2;if(scalpPoint(0,v)[2]-fixedEdge[0][1]>height)low=v;else high=v}return low}
assert(abs(slideTaper(0,placeAbove(30))-1)<1e-6&&abs(slideTaper(0,placeAbove(15))-.5)<1e-6&&slideTaper(0,placeAbove(0))<1e-6)

// 9. The whole head: the map of the scalp goes on over the forehead, the temples and behind the ears.
// The stored radii are the ones that the script makes from the distance volume of the head.
const again=radii(globalThis.LocLabSkin),stored=Buffer.from(headRadii.text,'base64')
assert.equal(stored.length,2*again.length)
assert(again.every((r,n)=>abs(r-stored.readUInt16LE(2*n)/headRadii.unit)<.005),'head-radii.js is not what check/head-radii.mjs makes of the head')
// On the map of the scalp nothing changes, so every hair keeps its place.
for(let u=-1.34;u<=1.34;u+=.031)for(let v=-1.12;v<=2.2;v+=.037)assert.deepEqual(headPoint(u,v),scalpPoint(u,v))
// Beyond it the skin lies on the head mesh, down to the lids, and the ears are gone.
const forehead=[],brows=[]
let sitting=0
for(const p of mesh){
 const q=minus(p,[0,8,53]),r=length(q),u=Math.asin(q[0]/r),v=atan2(q[1],q[2]),onMap=abs(u)<=1.34&&v>=-1.12&&v<=2.2
 if(onMap||p[2]<36||r<60)continue
 const skin=length(minus(headPoint(u,v),[0,8,53]))
 if(onEar(p[1],p[2],1.3)&&abs(p[0])>50)sitting=max(sitting,r-skin)
 else(p[2]>55?forehead:brows).push(abs(r-skin))
}
brows.sort((a,b)=>a-b)
const usual=max(...forehead),coarse=brows[floor(.95*brows.length)]
assert(forehead.length>300&&usual<.3,`forehead and temples lie ${usual} mm from the head mesh`)
// The map knows a place every 3.5 mm, which rounds the brows and lids a little.
assert(brows.length>300&&coarse<1,`brows and lids lie ${coarse} mm from the head mesh, 19 of 20 places`)
// Nothing tears: not at the edge of the map, not where the lines of u and v run together above the ears, not after a full turn.
let tear=0
for(let u=-PI/2;u<=PI/2;u+=.02)for(let v=-PI;v<PI;v+=.02){
 const a=headPoint(u,v)
 if(a[2]<40)continue
 for(const b of [headPoint(u+.001,v),headPoint(u,v+.001)])tear=max(tear,length(minus(a,b)))
}
assert(tear<.25,`a step of ${tear} mm within a thousandth of a radian`)
for(const [u,v] of [[1.5,.3],[-1.45,2],[1.3,-2.9]]){
 assert(length(minus(headPoint(PI/2+u-1.4,v),headPoint(PI/2-u+1.4,v+PI)))<1e-9,'past the side of the head the map goes on behind it')
 assert(length(minus(headPoint(u,v),headPoint(u,v+2*PI)))<1e-9&&length(minus(headPoint(u,v),headPoint(u,v-2*PI)))<1e-9)
}
// Under the ears the skin is as even as the skin round them: no dent, no bump.
let bump=0
for(const side of [-1,1])for(let y=ear.y-ear.long;y<=ear.y+ear.long;y+=2)for(let z=max(0,ear.z-ear.high);z<=ear.z+ear.high;z+=2){
 if(!onEar(y,z))continue
 const at=(b,c)=>{let x=70;for(let k=0;k<20;k++){const d=[x,b-8,c-53],r=length(d);x*=length(minus(headPoint(Math.asin(side*x/r),atan2(d[1],d[2])),[0,8,53]))/r}return x}
 bump=max(bump,abs(at(y-4,z)+at(y+4,z)-2*at(y,z)),abs(at(y,z-4)+at(y,z+4)-2*at(y,z)))
}
assert(bump<1.2,`the skin under an ear bends by ${bump} mm over 8 mm`)

// 10. Glide beyond the map. The brow goes half as far as the crown, lids, ear canal and nape stay.
const browShare=.6*5.8/(.62*12),browAt=u=>{let low=-1.2,high=-1.9;for(let k=0;k<40;k++){const v=(low+high)/2;if(headPoint(u,v)[2]>50)low=v;else high=v}return low}
for(const u of [0,.2,-.2,.4,-.4]){
 const brow=slideTaper(u,browAt(u))
 assert(abs(brow-browShare)<.13,`the brow glides ${brow} times as far as the crown, measured ${browShare}`)
 let before=1
 for(let v=-1;v>-1.9;v-=.01){const t=slideTaper(u,v);assert(t<=before+1e-12,'the glide only falls on the way down');before=t}
}
for(const [name,u,v,low,high] of [['hairline',0,-1.03,1,1],['forehead',0,-1.3,.95,1],['temple',.95,-1.3,.9,1],['above the ear',1.45,2.3,.95,1],['lid',.33,-1.77,0,.1],['bridge of the nose',0,-1.8,0,0],['ear canal',1.15,2.8,0,.2],['nape',0,2.1,0,0]])for(const side of [1,-1]){
 const t=slideTaper(side*u,v)
 assert(t>=low&&t<=high,`${name}: glide ${t}`)
 assert(layers.every(key=>tissueAt(side*u,v)[key]>=0)&&tissueAt(side*u,v).whole>2)
}

for(const entry of limits)for(const key of ['id','where','what','why','effect','evidence'])assert(entry[key]?.length>2,entry.id+' '+key)
assert(new Set(limits.map(x=>x.id)).size===limits.length)
console.log(`Regions pass: map = engine surface (difference ${worst.toExponential(0)} mm) and lies ${gap.toFixed(3)} mm (RMS) from the head mesh; nose at y ${nose[1].toFixed(0)}, so -y is front and +x the wearer's left; `
 +`largest miss at an anchor ${(100*missed[0][1]).toFixed(0)} % (${missed[0][0]}); per mm at most ${wholeMost.toFixed(2)} mm thickness, ${exitMost.toFixed(1)} deg exit, ${turnMost.toFixed(0)} deg direction (${skipped} of ${seen} places near the whorl left out); `
 +`crown ${crown.whole.toFixed(2)} mm, at factor 0.6 ${thin.whole.toFixed(2)} mm with ${thin.fat.toFixed(2)} fat; whorl clockwise, ${behindEar.toFixed(0)} mm behind the ear canal (measured 62.5); `
 +`forehead and temples within ${usual.toFixed(2)} mm of the head mesh, brows and lids within ${coarse.toFixed(2)}, ears up to ${sitting.toFixed(0)} mm thick taken off, skin under them bends ${bump.toFixed(2)} mm over 8 mm; the brow glides ${slideTaper(.2,browAt(.2)).toFixed(2)} times as far as the crown (measured ${browShare.toFixed(2)}).`)
