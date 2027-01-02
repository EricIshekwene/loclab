// Shapes, colours and patterns of the scalp. Run: node lab/scalp/geometry.test.mjs
import assert from 'node:assert/strict'
import {limits,layerOrder,layerLook,skinColour,labToRGB,siteReader,skinPatch,cutFrame,cutaway,block,follicleRadius,follicleTubes,floorDepth,rootsNear,resample,poreMap,setHairStates,reliefTile,pigmentTile} from './geometry.js'
import {uniform} from '../cycles.js'
import {scalpPoint,scalpNormal,tissueAt} from './regions.js'
import {rootRecords,folliclePath} from './follicle.js'
import {defaults} from './evidence.js'
import data from '../data.js'
const {PI,sin,cos,hypot,abs,sqrt,min,max,floor}=Math,began=performance.now(),notes=[]
const near=(a,b,eps,what)=>assert.ok(abs(a-b)<=eps,`${what}: ${a} is not within ${eps} of ${b}`)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const at=(list,k)=>[list[3*k],list[3*k+1],list[3*k+2]]

// 1. Colours: published table in 08-look K12, and a grey every colour book lists.
for(const [light,hex] of [[19.3,'#42291C'],[26.7,'#583725'],[30,'#623E2A'],[37.2,'#764F35'],[40,'#7E5539']])assert.equal(skinColour(light).hex,hex)
assert.equal(labToRGB(50,0,0).hex,'#777777');assert.equal(labToRGB(100,0,0).hex,'#FFFFFF')

// A round test head of radius 90 mm with fixed layers, where everything has an exact answer.
const R=90,ball=(u,v,out)=>{out[0]=R*sin(u);out[1]=8+R*sin(v)*cos(u);out[2]=53+R*cos(v)*cos(u)}
const layers={horn:.015,epidermis:.062,dermis:1.5,fat:2.5,galea:.5,loose:1,muscle:0,lining:.15,skull:6.5},total=Object.values(layers).reduce((a,b)=>a+b),flat=()=>layers
const depthOf=p=>R-hypot(p[0],p[1]-8,p[2]-53)
{
 const {normal,bounds}=siteReader(ball,flat,{})(.3,-.4),e=[sin(.3),sin(-.4)*cos(.3),cos(-.4)*cos(.3)]
 near(dot(normal,e),1,1e-9,'normal of a ball');near(bounds[8],total,1e-12,'sum of layers')
}

/** Check that every triangle faces the same way as its point normals.
 * @param {object} shape - position, normal, index [mm]
 * @returns {number} triangles checked [count] */
function facing(shape){
 let seen=0
 for(let k=0;k<shape.index.length;k+=3){
  const [a,b,c]=[0,1,2].map(i=>shape.index[k+i]),n=cross(minus(at(shape.position,b),at(shape.position,a)),minus(at(shape.position,c),at(shape.position,a)))
  if(hypot(...n)<1e-7)continue
  const mean=[0,1,2].map(i=>shape.normal[3*a+i]+shape.normal[3*b+i]+shape.normal[3*c+i])
  assert.ok(dot(n,mean)>0,'triangle '+k/3+' faces inward');seen++
 }
 return seen
}

// 2. The window: right depths, right borders, open side visible, edge on the same line as the hole in the skin.
{
 const cut=cutaway({surface:ball,tissueAt:flat,center:[.2,.1],axis:.5,halfWidth:15,depth:20}),t=cut.tissue,depths=new Set(),n=51,m=35,faces=t.position.length/3-5*2*(n+m),strip=[]
 for(let k=0;k<t.position.length/3;k++){
  const [a,b]=cut.frame.toMm(t.uv[2*k],t.uv[2*k+1]),deep=depthOf(at(t.position,k))
  if(k>=faces){strip.push([a,b,deep]);near(t.cut[3*k+2],.03,1e-6,'the strip is brown');continue}
  near(deep,t.cut[3*k+2],2e-5,'depth of a cut point')
  if(abs(t.cut[3*k+1]-t.cut[3*k+2])<1e-9&&abs(t.cut[3*k])<=15)depths.add(t.cut[3*k+2].toFixed(4))
 }
 for(const mm of [0,.015,.077,1.577,4.077,4.577,5.577,5.727])assert.ok(depths.has(mm.toFixed(4)),'no layer border at '+mm+' mm')
 assert.ok(facing(t)>5000)
 for(let k=0;k<200;k++){
  const u=.2+.5*(uniform(1,k,1)-.5),v=.1+.6*(uniform(1,k,2)-.5),[a,b]=cut.frame.toMm(u,v),m=cut.opening.matrix,du=u-.2,dv=v-.1
  near(m[0]*du+m[1]*dv,a,1e-9,'shader map along');near(m[2]*du+m[3]*dv,b,1e-9,'shader map across')
  const [x,y]=cut.frame.toUV(a,b);near(x,u,1e-12,'way back u');near(y,v,1e-12,'way back v')
 }
 // Points are stored in single precision, 90 mm x 2^-24 = 0.000005 mm, hence the 0.00002 mm below.
 // No hairline gap: a strip under the skin and a hidden wall run all round the opening, and the walls reach under the floor.
 let below=0,sum=0
 const floor0=floorDepth(layerOrder.map(name=>sum+=layers[name]),0)
 for(const [k,[a,b,deep]] of strip.entries()){
  const beyond=max(abs(a)-15,b,-20-b),want=[[0,.015],[.3,.16],[1,.2],[1,.2]][k%5]
  if(want){near(beyond,want[0],2e-5,'place of the strip');near(deep,want[1],2e-5,'depth of the strip')}
  else assert.ok(deep>.29&&(b<.5||deep>floor0+.29),'the hidden wall ends under the floor')
 }
 for(let k=0;k<faces;k++)if(abs(cut.frame.toMm(t.uv[2*k],t.uv[2*k+1])[1])<1e-6&&t.cut[3*k+2]>floor0+.29)below++
 assert.ok(below>=n,'the wall ends at the floor, light can pass')
 // 10 mm on the cut are 10 mm on the head, close to the middle.
 const p=[0,0,0],q=[0,0,0];ball(...cut.frame.toUV(-5,0),p);ball(...cut.frame.toUV(5,0),q);near(hypot(...minus(p,q)),10,.02,'length along the cut')
 assert.deepEqual(cut.labels.map(l=>l.layer),layerOrder.filter(l=>l!=='muscle'))
 for(const l of cut.labels)near(depthOf(l.point),l.depthMm,1e-6,'label depth')
}

// The muscle has the name of the one that lies there: of the temple at the side, of the neck at the nape. Where it fades out between two areas nobody is told about it.
{
 const muscle=(u,v)=>cutaway({surface:scalpPoint,tissueAt,center:[u,v],axis:0,halfWidth:3,depth:4}).labels.find(l=>l.layer==='muscle')
 for(const [u,v] of [[1.2,-.5],[-1.2,-.5],[1.2,0],[-1.1,1.1]])assert.equal(muscle(u,v)?.title,'Temple muscle',`${u}, ${v}`)
 for(const [u,v] of [[0,2.05],[.3,2.1],[-.3,2.1]])assert.equal(muscle(u,v)?.title,'Neck muscles',`${u}, ${v}`)
 for(const [u,v] of [[0,-.9],[0,0],[0,.8],[0,1.5],[.5,1.5]])assert.equal(muscle(u,v),undefined,`${u}, ${v}`)
 assert.ok(muscle(1.2,0).thicknessMm>1.5&&muscle(0,2.1).thicknessMm>5)
}

// 3. The free block is closed and holds the right volume (divergence theorem against the exact ball sector).
{
 const box=[.1,.2,.2,.24],cut=cutaway({surface:ball,tissueAt:flat,style:'block',box,center:[.1,.2],step:.4})
 let volume=0
 for(const s of [cut.tissue,cut.skin])for(let k=0;k<s.index.length;k+=3)volume+=dot(at(s.position,s.index[k]),cross(at(s.position,s.index[k+1]),at(s.position,s.index[k+2])))/6
 const exact=(R**3-(R-total)**3)/3*box[3]*(sin(box[0]+box[2]/2)-sin(box[0]-box[2]/2))
 near(volume/exact,1,.004,'volume of the block');facing(cut.tissue);facing(cut.skin);notes.push(`block volume off by ${(100*abs(volume/exact-1)).toFixed(2)} %`)
}

// 4. Roots: real records, first ring at the exact opening, widths as published, nothing lost silently.
const settings=defaults(),slot=data.slots.find(h=>h.id==='L01.06'),records=rootRecords({slot,count:712,settings,width:1,depth:1,seed:slot.seed,day:0})
{
 const cut=cutaway({surface:scalpPoint,tissueAt,settings,records,path:folliclePath,center:[slot.box[0],slot.box[1]],halfWidth:9,depth:18,roots:20}),r=cut.roots
 assert.equal(r.hairs.length,20);assert.ok(r.skipped>0,'left-out roots are counted');facing(cut.tissue)
 let start=0
 for(const k of r.hairs){
  const p=[0,1,2].map(i=>r.position[3*start+i]-r.offset[3*start+i]);near(hypot(...minus(p,at(records.position,k))),0,2e-5,'root starts at its opening')
  const [a,b]=cut.frame.toMm(records.u[k],records.v[k]);assert.ok(b>-.9&&b<.1&&abs(a)<9);assert.ok(!cut.removes(records.u[k],records.v[k]),'hair of a standing root stays')
  start++;while(start<r.part.length&&!(r.along[2*start]===0&&r.part[start]%3===0&&!(r.part[start-1]%3===0&&r.along[2*start-2]===0)))start++
 }
 for(let k=0;k<r.part.length;k++)if(r.part[k]%3===0)assert.ok(r.core[k]<=hypot(...at(r.offset,k))+1e-6,'hair stays inside its root')
 // A window over the border of two sections shows the roots of both, all of them, each at its own opening.
 const next=data.slots.find(h=>h.id==='L01.07'),sets=[records,rootRecords({slot:next,count:700,settings,width:1,depth:1,seed:next.seed,day:0})],middle=[(slot.box[0]+next.box[0])/2,(slot.box[1]+next.box[1])/2]
 const wide=cutaway({surface:scalpPoint,tissueAt,settings,records:sets,path:folliclePath,center:middle,halfWidth:12,depth:18,roots:500}),wanted=sets.map(set=>rootsNear(set,wide.frame,12,[-.9,.1]))
 assert.ok(wanted.every(list=>list.length>0),'the window reaches both sections');assert.equal(wide.roots.skipped,0)
 for(const s of [0,1])assert.deepEqual(wide.roots.hairs.filter((k,i)=>wide.roots.owner[i]===s),wanted[s],'roots of section '+s)
 assert.ok(wide.roots.index.every(i=>i<wide.roots.position.length/3),'every triangle has its points');assert.equal(wide.roots.part.length,wide.roots.position.length/3)
 const starts=[];for(let k=0;k<wide.roots.part.length;k++)if(wide.roots.part[k]%3===0&&wide.roots.along[2*k]===0)starts.push([0,1,2].map(i=>wide.roots.position[3*k+i]-wide.roots.offset[3*k+i]))
 for(const [i,k] of wide.roots.hairs.entries())assert.ok(starts.some(p=>hypot(...minus(p,at(sets[wide.roots.owner[i]].position,k)))<2e-5),'root of the right section')
 // The same roots come out when the sections are cut one by one.
 const alone=cutaway({surface:scalpPoint,tissueAt,settings,records:sets[0],path:folliclePath,center:middle,halfWidth:12,depth:18,roots:500}).roots
 assert.deepEqual(wide.roots.position.slice(0,alone.position.length),alone.position)
 near(2*follicleRadius(1.5,3,.04)[0],.28,.001,'width of the root (03 W23)')
 let bulb=0;for(let s=2.5;s<3;s+=.01)bulb=max(bulb,2*follicleRadius(s,3,.04)[0])
 assert.ok(bulb>.2&&bulb<=.345,'width of the bulb (03 W21, W28): '+bulb)
 const {arc}=resample([[0,0,0],[0,0,-1],[1,0,-1]],30);near(arc[29],2,1e-12,'length of a bent line')
}

// 4b. A cut block: at its corners roots, glands and muscles end where the knife went, instead of sticking out into the air.
{
 const {box}=slot,worst=[0,0,0,0],free=[0,0,0,0]
 for(const [i,j,size] of [[0,0,.09],[.2,.1,.09],[-.2,.15,.1],[.1,-.2,.08],[-.1,-.1,.11]]){
  const part=[box[0]+i*box[2],box[1]+j*box[3],size,size],options={surface:scalpPoint,tissueAt,settings,box:part,records,path:folliclePath}
  /** How far growing roots, glands, muscles and resting roots reach out of the block, over all four cut faces.
   * @param {object} shape - result of `block` [mm]
   * @param {number[]} far - receives the largest distances in front of a face [mm]
   * @returns {undefined} changes far */
  const out=({roots},far)=>{
   for(let side=0;side<4;side++){
    const h=.01,edge=[[0,-.5],[.5,0],[0,.5],[-.5,0]][side],uv=[part[0]+edge[0]*size,part[1]+edge[1]*size],p=scalpPoint(...uv,[0,0,0]),n=scalpNormal(...uv,[0,0,0]),d=minus(scalpPoint(uv[0]+2*h*edge[0],uv[1]+2*h*edge[1],[0,0,0]),p),l=dot(d,n),o=d.map((x,a)=>x-l*n[a]),s=hypot(...o)
    for(let k=0;k<roots.part.length;k++)far[roots.part[k]]=max(far[roots.part[k]],dot(minus(at(roots.position,k),p),o)/s)
   }
  }
  const whole=block(options);facing(whole.tissue);assert.ok(whole.roots.hairs.length>8,'a block with roots at its faces')
  assert.ok(whole.roots.position.every(Number.isFinite)&&whole.roots.index.every(k=>k<whole.roots.position.length/3))
  out(whole,worst);for(let side=0;side<4;side++)out(block({...options,open:[0,1,2,3].map(s=>s===side)}),free)
 }
 // In front of their own face muscles show half their width, glands the width of their lobes, and curved roots a quarter of their way out of it.
 assert.ok(worst[2]<.3&&worst[1]<.6&&max(worst[0],worst[3])<1,'roots, glands, muscles stick out of the block by '+worst)
 // Where the tissue goes on beside a face, the muscle goes on too.
 assert.ok(free[2]>1.5,'the places of this test have no muscle at a corner: '+free[2])
 notes.push(`muscles reach ${worst[2].toFixed(2)} mm out of a block, ${free[2].toFixed(1)} mm without the cut`)
}

// 5. Openings: the map names the nearest hair group, checked against a full search, and stores exact places.
{
 const second=data.slots.find(h=>h.id==='L01.07'),sets=[records,rootRecords({slot:second,count:700,settings,width:1,depth:1,seed:second.seed,day:0})],map=poreMap({sets}),[u0,v0,du,dv]=map.bounds
 assert.equal(map.count,1412);let wrong=0,asked=0
 for(let q=0;q<1500;q++){
  const u=slot.box[0]+.18*(uniform(9,q,1)-.5),v=slot.box[1]+.4*(uniform(9,q,2)-.1),p=scalpPoint(u,v,[0,0,0]);let best=1e9,owner=null
  for(const [s,set] of sets.entries())for(let k=0;k<set.count;k++){const d=hypot(...minus(at(set.position,k),p));if(d<best){best=d;owner=s+':'+set.unit[k]}}
  if(best>.95)continue
  const cell=4*(floor((v-v0)/dv)*map.width+floor((u-u0)/du)),first=map.index[cell]+256*map.index[cell+1]+65536*map.index[cell+2],n=map.index[cell+3];asked++
  assert.ok(n>0,'no group at a place '+best+' mm from a hair')
  const found=map.ownerSet[first]+':'+sets[map.ownerSet[first]].unit[map.order[first]]
  if(found!==owner){let d=1e9;for(let i=first;i<first+n;i++)d=min(d,hypot(...minus([0,1,2].map(a=>map.hairs[8*i+a]),p)));assert.ok(d-best<.26,'wrong group, off by '+(d-best));wrong++}
 }
 assert.ok(asked>500);assert.ok(wrong/asked<.12,'share at the border '+wrong/asked)
 for(const k of [0,17,711]){const i=map.place[0][k];for(let a=0;a<3;a++){assert.equal(map.hairs[8*i+a],Math.fround(records.position[3*k+a]));assert.equal(map.hairs[8*i+4+a],Math.fround(records.exit[3*k+a]))}near(map.hairs[8*i+7]%1*2000,records.wide[k]+records.thin[k],.001,'hair width')}
 const state=new Uint8Array(712).fill(2);setHairStates(map,0,state);assert.equal(floor(map.hairs[8*map.place[0][5]+7]),2);assert.equal(setHairStates(map,0,state),0)
 // Whole head: about 101,000 hairs.
 const many=Array.from({length:134},(_,s)=>{const c=scalpPoint(...data.slots[s].box.slice(0,2),[0,0,0]);return {...records,position:records.position.map((x,i)=>x-slot.p[i%3]+c[i%3]),u:records.u.map(x=>x-slot.box[0]+data.slots[s].box[0]),v:records.v.map(x=>x-slot.box[1]+data.slots[s].box[1])}}),t=performance.now(),all=poreMap({sets:many})
 notes.push(`map of ${all.count} openings ${(performance.now()-t).toFixed(0)} ms, ${((all.index.length+all.hairs.byteLength)/1e6).toFixed(1)} MB`);assert.ok(performance.now()-t<4000)
}

// 6. Patterns: they repeat without a seam and hold the published counts and sizes.
{
 const t=performance.now(),relief=reliefTile(),net=pigmentTile();notes.push(`patterns ${(performance.now()-t).toFixed(0)} ms`)
 for(const {data:d,size} of [relief,net]){
  let seam=0,normal=0
  for(let x=0;x<size;x++)for(let c=0;c<2;c++){seam+=abs(d[4*x+c]-d[4*((size-1)*size+x)+c]);normal+=abs(d[4*(500*size+x)+c]-d[4*(501*size+x)+c])}
  assert.ok(seam<1.6*normal,`seam ${seam} against ${normal}`)
 }
 let sx=0,power=0;const n=relief.size**2;for(let k=0;k<n;k++){sx+=relief.data[4*k]/255-.5;power+=relief.data[4*k+2]/255*relief.wall}
 near(sx/n,0,.003,'mean slope of a level pattern');near(power/n,relief.variance,.001,'mean squared slope')
 assert.ok(relief.variance>.03&&relief.variance<.0529,'relief must stay below the measured highlight width 0.23^2: '+relief.variance)
 near(net.dots/(net.period/10)**2,195,1,'white dots per cm2 (08 T30)');near(net.period/Math.round(net.period/.112),.11,.005,'net spacing (08 M01)')
 let dark=0;for(let k=0;k<n;k++)dark+=net.data[4*k]/255;near(dark/n,net.meanTone,.004,'mean tone')
}
assert.ok(skinPatch({surface:scalpPoint,box:slot.box}).position.every(Number.isFinite))
for(const l of limits){for(const key of ['id','where','what','why','effect','evidence'])assert.ok(l[key],l.id+' lacks '+key);assert.match(l.evidence,/^(measured|derived|assumption)$/)}
for(const name of layerOrder)assert.ok(layerLook[name].source)
console.log(`geometry: colours, window, block, roots, openings and patterns correct (${notes.join(', ')}; ${((performance.now()-began)/1000).toFixed(1)} s)`)
