'use strict'
// Run with node --no-warnings lab/root-bounds.test.cjs
const T=require('three')
const assert=require('node:assert/strict')
const {rootBounds,rootPlanes,rootVisible,sameCentres}=require('./root-bounds.js')
const {packSections,unpackSections}=require('./storage.js')
const joints=512,row=1,offset=4*joints,start=row*offset*3
const view=new T.Matrix4(),ortho=()=>new T.OrthographicCamera(-1,1,1,-1)
const screen=rootPlanes(ortho(),view,new T.Scene(),100)
function ribbon(points,width=.03){
 const g=new T.BufferGeometry(),stroke=new T.BufferGeometry(),n=points.length
 g.userData={N:n-1,hairs:1,packed:true}
 stroke.userData={...g.userData,stroke:true}
 function attribute(name,buf,size){
   const attr=new T.BufferAttribute(new Float32Array(buf),size)
   for(const part of [g,stroke])part.setAttribute(name,attr)
 }
 attribute('position',points.flatMap(([x,y,z])=>[x,y,z]),3)
 attribute('labIndex',points.flatMap(p=>[p[3],row]),2)
 attribute('flow',points.flatMap(()=>[0,0,1,-width]),4)
 attribute('color',points.flatMap(()=>[1,1,1]),3)
 stroke.setIndex(Array.from({length:n-1},(_,i)=>[i,i+1]).flat())
 return [new T.BufferGeometry(),g,stroke]
}
const profile=points=>rootBounds(ribbon(points)[1],joints)
const visible=(b,t=null,planes=screen)=>rootVisible(b,planes,t,row,joints)
const spot=(x,y=0,t=0)=>profile([[x,y,0,t],[x,y,.5,t]])
assert(visible(spot(1.02))) // edge falls in the ribbon
assert(!visible(spot(1.1)))
assert(visible(spot(20,20,-1))) // unknown layout must draw
assert(visible(profile([[-20,0,0,0],[20,0,0,6]])))
assert(!visible(profile([[-20,0,0,7],[-20,-20,0,0],[20,-20,0,8],[20,0,0,2]])))
const parts=ribbon([[20,0,0,0],[19,0,1,1],[18,0,2,2.5]])
const [_,g,stroke]=parts
const original=Object.fromEntries(Object.entries(g.attributes).map(([k,v])=>[k,v.array.slice()]))
const b=rootBounds(g,joints)
assert(!visible(b))
unpackSections(parts)
sameCentres(g,b)
assert.equal(rootBounds(g,joints),b)
assert.equal(g.attributes.position.count,6)
assert.deepEqual([...stroke.index.array],[0,2,2,4])
assert.equal(g.attributes.flow.getW(0),-g.attributes.flow.getW(1))
g.userData.hidden=new Map([[0,true]])
packSections(parts)
assert(!g.userData.packed)
g.userData.hidden.clear()
packSections(parts)
sameCentres(g,b)
assert.equal(rootBounds(g,joints),b)
for(const [k,v] of Object.entries(original))assert.deepEqual(g.attributes[k].array,v)
assert.deepEqual([...stroke.index.array],[0,1,1,2])
g.attributes.position.setXYZ(1,0,0,0)
g.attributes.position.needsUpdate=true
assert(visible(rootBounds(g,joints)))

const light=new T.DirectionalLight()
const scene=new T.Scene(),content=new T.Group()
scene.add(content,light,light.target)
light.position.set(5,0,2)
light.castShadow=true
const cast=rootPlanes(ortho(),view,content,100)
assert(visible(spot(20),null,cast)) // offscreen caster
assert(!visible(spot(-20),null,cast))
assert(!visible(spot(20,10),null,cast))
assert(visible(spot(20,10),null,rootPlanes(new T.PerspectiveCamera(),view,content,100)))

const table=new Float32Array(start+3*offset)
function guides(a,b,q=a.map(()=>new T.Quaternion())){
 for(let i=0;i<a.length;i++){
   const j=start+4*i,flag=i===0?0:i>=a.length-2?1:.5
   table.set([...a[i],flag],j)
   table.set([...b[i],flag],j+offset)
   q[i].toArray(table,j+2*offset)
 }
}
const axis=[8,8,8,8].map(x=>[x,0,0])
guides(axis,[10,1.5,1.5,10].map(x=>[x,0,0]))
assert(!visible(spot(8,0,1.5)))
assert(visible(spot(8,0,1.5),table)) // cubic overshoot between offscreen joints
assert(visible(spot(-2,0,0),table)) // pin translated into view
assert(!visible(spot(2,0,0),table))
const turn=new T.Quaternion(0,0,1,0)
guides(axis,axis,axis.map(()=>turn))
assert(visible(spot(16,0,2),table))
assert(!visible(spot(16,0,0),table))

// Compare against a direct evaluation of individual shader samples including
// the guide interpolation, quaternion rotation and camera projection.
let seed=2026
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const xyz=size=>Array.from({length:3},()=>(random()-.5)*size)
function sample(j,t){
 const a=new T.Vector3().fromArray(table,j),c=new T.Vector3().fromArray(table,j+4)
 const f=table[j+3]>0?c.clone().sub(new T.Vector3().fromArray(table,j-4)).multiplyScalar(.5):c.clone().sub(a)
 const h=table[j+3]<.999?new T.Vector3().fromArray(table,j+8).sub(a).multiplyScalar(.5):c.clone().sub(a)
 return a.lerp(c,t*t*(3-2*t)).addScaledVector(f,t*(1-t)**2).addScaledVector(h,-t*t*(1-t))
}
function shader(g,n){
 const p=new T.Vector3().fromBufferAttribute(g.attributes.position,n)
 const u=g.attributes.labIndex.getX(n),i=Math.floor(u),t=u-i,j=start+4*i
 const q=new T.Vector4().fromArray(table,j+2*offset).lerp(new T.Vector4().fromArray(table,j+2*offset+4),t).normalize()
 const delta=p.sub(sample(j,t))
 return sample(j+offset,t).add(delta.clone().lerp(delta.applyQuaternion(new T.Quaternion(...q)),T.MathUtils.smoothstep(u,0,1.75)))
}
let hits=0,misses=0
for(let round=0;round<500;round++){
 const a=Array.from({length:8},()=>xyz(45))
 const live=a.map(()=>xyz(60)),quats=[]
 for(let i=0;i<a.length;i++){
   const q=new T.Quaternion().setFromEuler(new T.Euler(...xyz(6)))
   if(i&&q.dot(quats[i-1])<0)q.set(-q.x,-q.y,-q.z,-q.w)
   quats.push(q)
 }
 guides(a,live,quats)
 const h=ribbon(Array.from({length:6},(_,i)=>[...xyz(60),i===0?0:random()*6.999]))[1]
 const measured=rootBounds(h,joints)
 const camera=ortho(),M=new T.Matrix4().makeRotationFromEuler(new T.Euler(...xyz(6)))
 camera.zoom=3
 camera.setViewOffset(600,450,29,139,250,200)
 const target=shader(h,round%6).applyMatrix4(M)
 for(const shift of [0,350]){
   const rotated=M.clone().setPosition(-target.x+shift,-target.y,0)
   const planes=rootPlanes(camera,rotated,new T.Scene(),200)
   const drawn=visible(measured,table,planes)
   if(!shift){assert(drawn);hits++}
   else{assert(!drawn);misses++}
 }
}
console.log({visibleCases:hits,distantCases:misses,maxRssKiB:process.resourceUsage().maxRSS})
