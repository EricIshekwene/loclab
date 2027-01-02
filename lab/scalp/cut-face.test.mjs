// The face of a loc that was cut through: it lies square in the body, its hairs fill the share they should, and no piece of hair floats in front of it.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import test from 'node:test'
import {buildSection} from '../section.js'
import {Simulation} from '../simulation.js'
import {bodyAt,bodyOf,bodyRange,cutFace,endsByChance,endsOfHairs,faceAt,hiddenBy,holdOf,looseAt,pointsOf,rimAt,ringSize} from './cut-face.js'
import {jointOf} from './gaps.js'
createRequire(import.meta.url)('../../sim-engine.js')

const {PI,abs,hypot,cos,sin}=Math,dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],minus=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const sim=new Simulation(globalThis.LabEngine,'pair');sim.open()
const h=sim.find('L01.06'),step=h.L/(h.line.length-1),drawn=Object.fromEntries(['near','full'].map(level=>[level,buildSection(h,sim.settings,level)])),area=rim=>{let s=0;for(let i=0,n=rim.length/2;i<n;i++){const j=(i+1)%n;s+=rim[2*i]*rim[2*j+1]-rim[2*j]*rim[2*i+1]}return abs(s)/2}
const places=[14,40,90.3,150].map(mm=>mm/step)

test('the body is cut at the right rings, and no triangle that is needed is missing',()=>{
 for(const [level,{core}] of Object.entries(drawn)){
  // A ring ends where it began, and the way around it is 1 longer there.
  let sides=1;while(abs(core.at[2*sides]-core.at[0]-1)>1e-5)sides++
  assert.equal(ringSize(core.place),sides+1,level)
  const joint=v=>core.place[4*v+3]
  for(const [from,to] of [[0,places[1]],[places[0],places[2]],[places[1],1e5],[places[2],places[2]+.001]]){
   const {start,count}=bodyRange(core.place,from,to);let needed=0
   for(let k=0;k<core.index.length;k+=3){
    const corners=[0,1,2].map(i=>joint(core.index[k+i])),touches=Math.max(...corners)>from&&Math.min(...corners)<to,inside=k>=start&&k<start+count
    if(touches){needed++;assert.ok(inside,level+' misses a triangle at '+[from,to,k])}
   }
   assert.ok(count/3-needed<=4*sides,level+' draws '+(count/3-needed)+' triangles too many')
  }
  assert.equal(bodyRange(core.place,3,3).count,0)
 }
})

test('a face lies square in its loc, looks out of it and is as wide as the loc there',()=>{
 for(const [level,{core}] of Object.entries(drawn)){const body=bodyOf(core)
  for(const joint of places)for(const side of [1,-1]){
   const f=faceAt(core.place,joint,side),along=minus(bodyAt(body,joint+.5,[]).slice(0,3),bodyAt(body,joint-.5,[]).slice(0,3)),[x,y,z,reach]=bodyAt(body,joint,[])
   assert.ok(dot(f.axis,along)*side/hypot(...along)>.97,level+' looks along the loc')
   assert.ok(hypot(...minus(f.middle,[x,y,z]))<.02)
   for(const [a,b] of [[f.axis,f.right],[f.axis,f.up],[f.right,f.up]])assert.ok(abs(dot(a,b))<1e-9)
   assert.ok(dot(cross(f.right,f.up),f.axis)>.999999)
   let most=0;for(let i=0;i<f.rim.length;i+=2)most=Math.max(most,hypot(f.rim[i],f.rim[i+1]))
   assert.ok(abs(most-reach)<.06*reach,level+' '+most+' '+reach)
   // The outline found along a ray is the outline itself.
   for(let i=0;i<f.rim.length;i+=2)assert.ok(abs(rimAt(f.rim,Math.atan2(f.rim[i+1],f.rim[i]))-hypot(f.rim[i],f.rim[i+1]))<1e-9)
  }
 }
})

test('the ends on a closed face cover the share that is hair, and none lies outside',()=>{
 const {core}=drawn.near,stuff={long:.098,thin:.058}
 for(const share of [.1,.174,.3]){
  let hair=0,all=0
  for(const joint of places)for(let seed=1;seed<=4;seed++){
   const face=faceAt(core.place,joint),ends=endsByChance(face,{...stuff,share,seed});all+=area(face.rim)
   for(const {x,y,a,b,tone} of ends){hair+=PI*a*b;assert.ok(hypot(x,y)<=rimAt(face.rim,Math.atan2(y,x)));assert.ok(a>=b&&a<=stuff.long/2/.499&&tone.every(t=>t>=1&&t<=255))}
  }
  assert.ok(abs(hair/all/share-1)<.05,'share '+share+' became '+hair/all)
 }
 const face=faceAt(core.place,places[1]),same=()=>JSON.stringify(endsByChance(face,{...stuff,share:.17,seed:3}));assert.equal(same(),same());assert.deepEqual(endsByChance(face,{...stuff,share:0}),[])
})

// Every hair of a drawing as a list of its points.
const hairsOf=({pack,place,points,slots})=>{const words=place?2:4,tail=place?0:2,list=[],pores=new Set();for(let k=0;k<slots.length;k+=2)if(slots[k+1])pores.add(slots[k]);for(let first=0;first<points;){let last=first;while(!(pack[words*last+tail+1]>>>31))last++;list.push({first,last,root:pores.has(first)});first=last+1}return list}

test('no piece of hair floats in front of a cut, and nothing else is hidden',()=>{
 for(const [level,{core,strands}] of Object.entries(drawn)){const body=bodyOf(core),read=pointsOf(strands),hairs=hairsOf(strands)
  assert.ok(hairs.filter(x=>x.root).length>600,level)
  for(const [from,to] of [[0,5/step],[0,places[0]],[0,places[2]],[places[1],1e5],[8/step,1e5]]){
   const rows=looseAt(strands,body,h.r/2,from,to),hidden=hiddenBy(rows);let floating=0,kept=0,cut=0
   for(let i=1;i<rows.length;i++)assert.ok(rows[i-1][1]<=rows[i][0],'rows in order')
   for(const {first,last,root} of hairs){
    const there=v=>{const j=jointOf(strands,v);return j>=from&&j<=to};let whole=true;for(let v=first;v<=last;v++)if(!there(v))whole=false
    for(let v=first;v<=last;v++){
     if(!there(v)||(v>first&&there(v-1)))continue
     let end=v;while(end<last&&there(end+1))end++
     // Held by the loc: close to its middle line, at a place where it is closed.
     let near=Infinity;for(let k=v;k<=end;k++){const m=bodyAt(body,jointOf(strands,k),[]);if(m[3]>=h.r/2)near=Math.min(near,hypot(...minus(read(k,[]),m))/m[3])}
     const stays=whole||(root&&v===first)||near<1,goes=!whole&&!(root&&v===first)&&near>1.2
     let gone=0;for(let k=v;k<end;k++)if(hidden(k,.5))gone++
     if(end===v)continue
     if(stays){kept++;assert.equal(gone,0,level+' hides a hair that is held, '+[from,to,v,end,near])}
     if(goes){floating++;assert.equal(gone,end-v,level+' leaves a floating piece, '+[from,to,v,end,near])}
     if(!whole)cut++
    }
   }
   assert.ok(kept>400,level+' keeps '+kept+' at '+[from,to]);if(to<6/step)assert.ok(floating>20,level+' had '+floating+' floating pieces at '+[from,to]);assert.ok(cut>100)
  }
 }
})

test('the ends of followed hairs lie where the hairs cross the cut',()=>{
 for(const [level,{core,strands}] of Object.entries(drawn))for(const joint of [5/step,...places]){
  const face=faceAt(core.place,joint),ends=endsOfHairs(strands,joint,face),read=pointsOf(strands);let count=0
  for(const {first,last} of hairsOf(strands))for(let v=first;v<last;v++){
   const a=jointOf(strands,v)-joint,b=jointOf(strands,v+1)-joint,words=strands.place?2:4,tail=strands.place?0:2
   if(a<0===b<0||!((strands.pack[words*v+tail]>>24)>0))continue
   const p=read(v,[]),q=read(v+1,[]),f=a/(a-b),e=ends[count++],o=minus(p.map((x,c)=>x+f*(q[c]-x)),face.middle)
   assert.ok(e&&abs(dot(o,face.right)-e.x)+abs(dot(o,face.up)-e.y)+abs(dot(o,face.axis)-e.z)<1e-6)
   assert.ok(e.a>=e.b&&e.a<=4.001*e.b&&e.b>0&&e.b<=.1)
  }
  assert.equal(ends.length,count,level);assert.ok(count>60,level+' '+count)
  // A hair that was taken out has no end.
  const all=[[0,strands.points,-1,0]];assert.equal(endsOfHairs(strands,joint,face,all).length,0);assert.equal(endsOfHairs(strands,joint,face,[[0,strands.points,-1,1]]).length,count)
  assert.equal(endsOfHairs(strands,joint,face,[[0,strands.points,-1,-strands.points]]).length,0)
 }
})

test('the shape of a face has the right size and looks outwards',()=>{
 const {core}=drawn.full
 for(const side of [1,-1]){
  const face=faceAt(core.place,places[1],side),ends=endsByChance(face,{long:.098,thin:.058,share:.17,seed:2}).slice(0,50),shape=cutFace(face,places[1],ends),only=cutFace(face,places[1],ends,false)
  let ground=0,hair=0;const at=v=>[shape.place[4*v],shape.place[4*v+1],shape.place[4*v+2]]
  for(let k=0;k<shape.index.length;k+=3){const [a,b,c]=[0,1,2].map(i=>shape.index[k+i]),n=cross(minus(at(b),at(a)),minus(at(c),at(a))),size=dot(n,face.axis)/2;assert.ok(size>-1e-9,'looks out');if(shape.tone[4*a])hair+=size;else ground+=size}
  assert.ok(abs(ground/area(face.rim)-1)<1e-4);const wanted=ends.reduce((s,e)=>s+PI*e.a*e.b,0);assert.ok(abs(hair/wanted-1)<1e-3,hair+' '+wanted)
  assert.equal(only.index.length,shape.index.length-3*face.rim.length/2);assert.ok(only.tone.every((t,i)=>t>0),'no ground');for(let v=0;v<shape.place.length/4;v++)assert.ok(abs(shape.place[4*v+3]-places[1])<1e-5)
 }
})

test('of a loc of real hairs no end stands in front of a cut without its hair',async()=>{
 const [{insideAll},{drawGrown,endsAt},{footprint},{endsFor,endsOn}]=await Promise.all([import('../hair/inside.js'),import('../hair/drawing.js'),import('../follicles.js'),import('../../src/viewer/ends.ts')]),block=await insideAll()
 const real=new Simulation(globalThis.LabEngine,'pair');real.open({'hair.on':true,ageDays:200})
 const loc=real.find('L01.06'),count=footprint(loc,real.settings).hairs,joints=loc.radii.length-1,heights=[40],options={block,count,shade:()=>null},{core,strands}=drawGrown(loc,real.settings,'full',options),body=bodyOf(core)
 const lists=endsAt(loc,real.settings,heights,{block,count});let gone=0,far=0
 heights.forEach((mm,i)=>{
  const joint=mm/loc.L*joints,hold=holdOf(bodyAt(body,joint,[])[3]),all=endsOn(lists[i],faceAt(core.place,joint))
  for(const [from,to,side] of [[0,joint,1],[joint,1e5,-1]]){
   const face=faceAt(core.place,joint,side),seen=endsOfHairs(strands,joint,face,looseAt(strands,body,loc.r/2,from,to)),shown=endsFor(endsOn(lists[i],face),seen,hold)
   // Full detail draws every hair, so every end that is shown has a hair there that is drawn up to the cut.
   for(const e of shown)assert.ok(Math.min(...seen.map(d=>hypot(d.x-e.x,d.y-e.y)))<.01,`an end stands ${hypot(e.x,e.y).toFixed(2)} mm from the middle without its hair`)
   assert.ok(shown.length>.8*all.length);gone+=all.length-shown.length;far+=shown.filter(e=>hypot(e.x,e.y)>hold).length
  }
 })
 assert.ok(gone>0,'some hairs are only touched by the cut and fall');assert.ok(far>20,'ends of hairs that stand off are still shown')
})
