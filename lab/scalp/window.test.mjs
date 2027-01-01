// The window in the scalp of the whole head: it opens to the right side, takes out exactly the hairs over it, and its roots belong to hairs that stay.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import test from 'node:test'
import data from '../data.js'
import {Simulation} from '../simulation.js'
import {scalpPoint,scalpNormal,tissueAt} from './regions.js'
import {rootRecords,folliclePath} from './follicle.js'
import {cutFrame,glandSeed,layerOrder,siteReader} from './geometry.js'
import {headReach} from './skin.js'
import {cutAngle,fitWindow,freeSide,funnel,hangsOver,lightThrough,openWindow,reachesSection,windowSize} from './window.js'
import {defaults} from './evidence.js'
createRequire(import.meta.url)('../../sim-engine.js')

const settings=defaults(),find=id=>data.slots.find(h=>h.id===id),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],minus=(a,b)=>a.map((x,i)=>x-b[i]),size=a=>Math.hypot(...a)
const recordsOf=(slot,count=700)=>rootRecords({slot,count,settings,width:1,depth:1,seed:slot.seed,day:0})
const spot=(u,v)=>{const p=[0,0,0],n=[0,0,0];scalpPoint(u,v,p);scalpNormal(u,v,n);return {p,n}}

test('the window opens to the side it is told to, everywhere on the head',()=>{
 const read=siteReader(scalpPoint,tissueAt,settings)
 for(const [u,v] of [[.1,.2],[-.9,.3],[1.1,-.2],[.2,-.9],[0,1.6],[-.4,2]])for(let k=0;k<8;k++){
  const {n}=spot(u,v),any=[Math.cos(k*Math.PI/4),Math.sin(k*Math.PI/4),.3],flat=minus(any,n.map(x=>x*dot(any,n)))
  if(size(flat)<.2)continue
  const {view,opening}=openWindow({surface:scalpPoint,tissueAt,settings,center:[u,v],toward:any,sideMm:12})
  assert.ok(dot(view.toward,flat)/size(flat)>.97,'opens to the wanted side at '+[u,v,k])
  assert.ok(Math.abs(size(view.toward)-1)<1e-9);assert.equal(opening.halfWidth,6)
  // The same answer as the map that the shader uses: 3 mm towards that side lies inside the window, 3 mm behind it and a third of its length beyond its end do not.
  const inside=step=>{
   const q=spot(u,v).p.map((x,a)=>x+step*view.toward[a]),uv=[Math.atan2(q[0],Math.hypot(q[1]-8,q[2]-53)),Math.atan2(q[1]-8,q[2]-53)],d=[uv[0]-u,uv[1]-v],[a,b,c,e]=opening.matrix
   const x=a*d[0]+b*d[1],y=c*d[0]+e*d[1]
   return Math.abs(x)<opening.halfWidth&&y<0&&y>-opening.depth
  }
  assert.deepEqual([3,-3,1.35*opening.depth].map(inside),[true,false,false],'the opening lies in front of the cut face at '+[u,v,k])
 }
 assert.equal(cutAngle(read,[.1,.2],spot(.1,.2).n.map(x=>x*1e3)),0)
})

test('exactly the hairs over the window go away, and the roots in the cut face belong to hairs that stay',()=>{
 const slot=find('L01.06'),next=find('L01.07'),sets=[slot,next].map(s=>({id:s.id,records:recordsOf(s)})),center=slot.box.slice(0,2)
 const got=openWindow({surface:scalpPoint,tissueAt,settings,center,toward:[-1,0,0],sideMm:20,sets,path:folliclePath})
 const here=spot(...center),{view,opening}=got,gone=new Map(got.gone.map(g=>[g.id,new Set(g.serials)]))
 let over=0,kept=0
 for(const {id,records} of sets)for(let k=0;k<records.count;k++){
  // Measured in space, not through the map of the cut.
  const p=[0,1,2].map(a=>records.position[3*k+a]),d=minus(p,here.p),front=dot(d,view.toward),side=Math.sqrt(Math.max(0,dot(d,d)-front*front-dot(d,here.n)**2)),away=gone.get(id)?.has(k)??false
  if(front>1.6&&front<opening.depth-1.5&&side<opening.halfWidth-1.2){assert.ok(away,'a hair without skin stays: '+id+' '+k);over++}
  if(front<-.6||front>opening.depth+1.5||side>opening.halfWidth+1.2){assert.ok(!away,'a hair with skin goes: '+id+' '+k);kept++}
 }
 assert.ok(over>150&&kept>300,over+' over the window, '+kept+' beside it')
 assert.ok(got.roots.hairs.length>30,'roots in the face: '+got.roots.hairs.length)
 for(const [i,k] of got.roots.hairs.entries())assert.ok(!gone.get(sets[got.roots.owner[i]].id)?.has(k),'a root in the face has its hair')
 const names=got.labels.map(l=>l.layer);assert.deepEqual(names,layerOrder.filter(x=>names.includes(x)),'layers from the skin down');for(const name of ['epidermis','dermis','fat','galea','loose','skull'])assert.ok(names.includes(name),name)
 for(const l of got.labels)assert.ok(l.title&&l.words&&l.point.every(Number.isFinite)&&l.thicknessMm>0)
})

test('light falls into the window as through a hole',()=>{
 const rim=[[-10,-8,0],[10,-8,0],[10,8,0],[-10,8,0]]
 // The middle of the floor of a box: the closed form for a rectangle right above a small piece of floor, four corners together.
 const quarter=(a,b,h)=>{const x=a/h,y=b/h,X=Math.sqrt(1+x*x),Y=Math.sqrt(1+y*y);return (x/X*Math.atan(y/X)+y/Y*Math.atan(x/Y))/(2*Math.PI)}
 for(const h of [.5,5.7,20])assert.ok(Math.abs(lightThrough([0,0,-h],[0,0,1],rim)-4*quarter(10,8,h))<1e-9,'floor at '+h)
 // Against counting rays, also where the horizon of a wall cuts through the opening.
 let seed=7;const draw=()=>(seed=(seed*16807)%2147483647)/2147483647
 for(const [p,n] of [[[9.99,0,-3],[-1,0,0]],[[0,-7.99,-.3],[0,1,0]],[[-4,5,-5.7],[0,0,1]],[[3,2,-2],[.6,0,.8]]]){
  let inside=0;const N=60000,side=Math.abs(n[2])<.9?[0,0,1]:[1,0,0],a=[side[1]*n[2]-side[2]*n[1],side[2]*n[0]-side[0]*n[2],side[0]*n[1]-side[1]*n[0]],l=size(a),u=a.map(x=>x/l),v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]]
  for(let i=0;i<N;i++){
   const r=Math.sqrt(draw()),f=2*Math.PI*draw(),z=Math.sqrt(1-r*r),d=[0,1,2].map(k=>r*Math.cos(f)*u[k]+r*Math.sin(f)*v[k]+z*n[k])
   if(d[2]<=0)continue
   const s=-p[2]/d[2];if(Math.abs(p[0]+s*d[0])<10&&Math.abs(p[1]+s*d[1])<8)inside++
  }
  assert.ok(Math.abs(lightThrough(p,n,rim)-inside/N)<.008,'rays at '+p+': '+lightThrough(p,n,rim).toFixed(3)+' and '+(inside/N).toFixed(3))
 }
 assert.equal(lightThrough([0,0,-3],[0,0,-1],rim),0)
 // In a real window: the rim of the cut face sees about half of the room, the floor in a corner much less than the middle.
 const slot=find('L01.06'),{tissue}=openWindow({surface:scalpPoint,tissueAt,settings,center:slot.box.slice(0,2),toward:[-1,0,0],sideMm:20})
 assert.equal(tissue.light.length,tissue.position.length/3)
 const floor=[],top=[]
 for(let k=0;k<tissue.light.length;k++){const [a,b,d]=tissue.cut.slice(3*k,3*k+3);if(Math.abs(a)<=10&&b<=0&&b>=-16&&d>5)floor.push(tissue.light[k]);if(Math.abs(a)<8&&b===0&&d===0)top.push(tissue.light[k])}
 assert.ok(top.length>10&&top.every(x=>x>.35&&x<.55),'rim '+top.slice(0,3));assert.ok(Math.max(...floor)>.6&&Math.max(...floor)<.95&&Math.min(...floor)<.5,'floor '+Math.min(...floor)+' to '+Math.max(...floor))
})

test('a loc does not hang over the window under it',()=>{
 // A loc that rises and then falls to the right.
 const line=[];for(let i=0;i<=40;i++)line.push(2*i*Math.min(1,i/10),0,Math.max(-40,8-.1*(i-9)**2))
 const side=freeSide(line,[0,0,1]);assert.ok(side[0]<-.999&&Math.abs(side[2])<1e-9)
 const straight=[];for(let i=0;i<=40;i++)straight.push(.01*i,0,2*i)
 assert.equal(freeSide(straight,[0,0,1]),null);assert.equal(freeSide([0,0,0,0,0,5],[0,0,1]),null)
})

test('no loc hangs between the eye and a window, and the locs around it stay whole',()=>{
 const sim=new Simulation(globalThis.LabEngine,'head');sim.open()
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mix=(a,x,b,y)=>a.map((v,i)=>x*v+y*b[i]),{cos,sin,hypot,min,max}=Math
 // Least way between a line of sight from o along d and the piece of a loc from a to b.
 const apart=(o,d,a,b)=>{
  const u=minus(b,a),w=minus(o,a),uu=dot(u,u),ud=dot(u,d),det=uu-ud*ud;let t=det>1e-9?min(1,max(0,(dot(u,w)-ud*dot(d,w))/det)):0,s=max(0,t*ud-dot(d,w))
  t=min(1,max(0,(dot(u,w)+s*ud)/uu));s=max(0,t*ud-dot(d,w));return hypot(...[0,1,2].map(k=>w[k]+s*d[k]-t*u[k]))
 }
 const locs=sim.strands.map(h=>({id:h.id,r:h.r,L:h.L,line:h.line,flat:h.line.flat(),step:h.L/(h.line.length-1)}))
 for(const [id,hung] of [['L01.06',0],['R01.01',0],['L04.08',.8],['R06.02',.8],['L06.03',.8],['R06.04',.8],['L03.13',.8]]){
  const own=locs.find(h=>h.id===id),center=find(id).box.slice(0,2),{view}=openWindow({surface:scalpPoint,tissueAt,settings,center,toward:freeSide(own.flat,spot(...center).n)??[0,-1,0],sideMm:20})
  const {point,normal,toward,halfWidth,reach}=view,along=cross(normal,toward),eye=mix(normal,1,toward,1).map(x=>x/hypot(...mix(normal,1,toward,1)))
  const shown=new Map(locs.map(h=>[h.id,hangsOver(h.flat,h.r,view,h.id===id)])),place=(x,y,z)=>point.map((p,k)=>p+x*along[k]+y*toward[k]+z*normal[k]),sights=[]
  for(let i=-4;i<=4;i++){for(let k=0;k<4;k++)sights.push(place(2.2*i,.05,-.3-1.6*k));for(let k=1;k<4;k++)sights.push(place(2.2*i,4*k,-5.5))}
  // The first 12 mm are a flat fan of root hairs that one sees through. The last piece counts as far as it is drawn.
  const tip=(h,j,end)=>mix(h.line[j],max(0,1-(end-j*h.step)/h.step),h.line[j+1],min(1,(end-j*h.step)/h.step))
  const blocked=end=>sights.filter(o=>locs.some(h=>h.line.some((p,j)=>j+1<h.line.length&&(j+1)*h.step>12&&j*h.step<end(h)&&apart(o,eye,p,tip(h,j,end(h)))<h.r))).length/sights.length
  assert.ok(blocked(h=>h.L)>=hung,id+' was free before');assert.ok(blocked(h=>shown.get(h.id))<.02,id+' is still covered: '+blocked(h=>shown.get(h.id)))
  // The same space once more, by the way to each of its walls.
  const walls=[[[0,0],mix(toward,cos(funnel.back),normal,-sin(funnel.back)),0],[[0,reach],mix(toward,-cos(funnel.front),normal,sin(funnel.front)),1],[[halfWidth,0],mix(along,-cos(funnel.side),normal,sin(funnel.side)),1],[[-halfWidth,0],mix(along,cos(funnel.side),normal,sin(funnel.side)),1]].map(([[x,y],n,wide])=>({from:place(x,y,0),n,wide}))
  const inFront=(p,r)=>dot(minus(p,point),normal)>0&&walls.every(w=>dot(minus(p,w.from),w.n)>-r*w.wide)
  let whole=0
  for(const h of locs){
   const end=shown.get(h.id),stub=h.id===id?funnel.own:funnel.stub;let first=Infinity,walked=0
   for(let j=0;j+1<h.line.length&&first===Infinity;j++){const d=size(minus(h.line[j+1],h.line[j]));for(let k=0;k<50;k++){const s=walked+d*k/50;if(s>=stub&&inFront(mix(h.line[j],1-k/50,h.line[j+1],k/50),h.r)){first=s;break}}walked+=d}
   if(end===0){const d=minus(h.line[0],point);assert.ok(h.id!==id&&dot(d,toward)>0&&dot(d,toward)<reach&&Math.abs(dot(d,along))<halfWidth,h.id+' stands on skin')}
   else if(end===Infinity){assert.equal(first,Infinity,h.id+' hangs over '+id);whole++}
   else assert.ok(Math.abs(end-first)<.3,h.id+' over '+id+': '+end+' '+first)
  }
  assert.ok(whole>110,whole+' whole locs around '+id)
 }
})

test('sizes stay in the range that can be drawn, and no section near a window is missed',()=>{
 assert.deepEqual(windowSize(20),{halfWidth:10,reach:16});assert.deepEqual(windowSize(1),{halfWidth:2,reach:3.2});assert.deepEqual(windowSize(900),{halfWidth:20,reach:32});assert.deepEqual(windowSize(NaN),{halfWidth:10,reach:16})
 let asked=0,all=0
 for(const [u,v] of [[.1,.2],[-.9,.3],[1.1,-.2],[.2,-.9],[0,1.6]])for(const side of [10,20,40]){
  const near=data.slots.filter(s=>reachesSection(s.box,[u,v],side)),names=new Set(near.map(s=>s.id)),{halfWidth,reach}=windowSize(side),here=spot(u,v).p
  asked+=near.length;all+=data.slots.length
  // Every corner and the middle of a section that lies within reach must be in the list.
  for(const s of data.slots)for(const [i,j] of [[0,0],[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]){
   const p=spot(s.box[0]+i*s.box[2],s.box[1]+j*s.box[3]).p
   if(size(minus(p,here))<Math.hypot(halfWidth,reach))assert.ok(names.has(s.id),s.id+' is missing at '+[u,v,side])
  }
 }
 assert.ok(asked<.35*all,'only the sections close by are asked: '+(asked/all).toFixed(2))
})

test('near the edge of the scalp a window turns or moves only as far as it must, and off the scalp it becomes the nearest one on it',()=>{
 const read=siteReader(scalpPoint,tissueAt,settings),{halfWidth,reach}=windowSize(20),{abs,cos,PI,hypot,min,max}=Math,sides=[[0,-1,.2],[1,0,.2],[0,1,.2],[-1,0,.2]]
 // How far the corners of a window and its rim reach past the edge, in mm.
 const over=(center,angle)=>{const {toUV}=cutFrame(read,center,angle),r=hypot(...minus(read(...center).point,[0,8,53]));return max(...[[-halfWidth-1,1],[halfWidth+1,1],[halfWidth+1,-reach-1],[-halfWidth-1,-reach-1]].flatMap(([a,b])=>{const [u,v]=toUV(a,b);return [(headReach.u[0]-u)*r,(u-headReach.u[1])*r,(headReach.v[0]-v)*r*cos(center[0]),(v-headReach.v[1])*r*cos(center[0])]}))}
 let same=0,changed=0
 for(const slot of data.slots)for(const toward of sides){
  const center=slot.box.slice(0,2),want=cutAngle(read,center,toward),{center:at,angle}=fitWindow(read,center,toward,{halfWidth,reach}),moved=size(minus(read(...at).point,read(...center).point)),turned=abs(angle-want)
  assert.ok(over(at,angle)<1e-6,slot.id+' reaches past the edge by '+over(at,angle))
  if(over(center,want)<=0){assert.deepEqual([at,angle],[center,want],slot.id+' fits as it is');same++}
  else{changed++;assert.ok(moved+12*turned/PI<6.5&&turned<=PI/2+1e-9,slot.id+': '+moved.toFixed(1)+' mm, '+(turned*180/PI).toFixed(0)+' degrees')
   // No smaller turn alone would do, and no smaller move alone.
   for(let k=1;5*k*PI/180<moved*PI/12+turned-.01;k++)for(const s of [-1,1])assert.ok(over(center,want+s*5*k*PI/180)>0,slot.id+' could turn by '+5*k*s+' degrees')}
 }
 assert.ok(same>500&&changed>10,same+' as wished, '+changed+' changed')
 // Everything that is drawn has real numbers, at the corners of the scalp, on the face, on the neck and beside the ears, with or without a loc.
 const sets=data.slots.map(s=>({id:s.id,box:s.box,records:rootRecords({slot:s,count:700,settings,width:1,depth:1,seed:5,day:0}),seed:glandSeed(s.box)})),equal=(a=[],b=[])=>a.length===b.length&&a.every((x,i)=>x===b[i])
 assert.equal(new Set(sets.map(s=>s.seed)).size,sets.length,'every section draws its glands from its own number')
 for(const [center,toward,under] of [[find('R06.05').box.slice(0,2),[0,-1,.2],true],[find('L06.01').box.slice(0,2),[0,-1,0],true],[[.2,-2.1],[0,-1,.2],false],[[0,-3],[.3,-1,0],false],[[.1,3],[0,1,0],false],[[-1.5,.3],[-1,0,0],false],[[1.5,-1.5],[1,-1,0],false],[[-1.34,2.2],[-1,1,-1],false]]){
  const got=openWindow({surface:scalpPoint,tissueAt,settings,center,toward,sideMm:20,under,sets,path:folliclePath}),name='at '+center.map(x=>x.toFixed(2))
  for(const shape of [got.tissue,got.roots].filter(Boolean))for(const [key,list] of Object.entries(shape))if(ArrayBuffer.isView(list))assert.ok(list.every(Number.isFinite),key+' '+name)
  for(const list of [got.view.point,got.view.normal,got.view.toward,got.opening.matrix,got.opening.center??[0]])assert.ok([...list].every(Number.isFinite),'view '+name)
  const near=[min(headReach.u[1],max(headReach.u[0],center[0])),min(headReach.v[1],max(headReach.v[0],center[1]))],moved=size(minus(got.view.point,read(...near).point))
  assert.ok(moved<(under?6.5:1.1*(halfWidth+reach)),name+' moved '+moved.toFixed(1)+' mm')
  // The sections that the page sends along are enough: with those of the whole head the same hairs go.
  const some=openWindow({surface:scalpPoint,tissueAt,settings,center,toward,sideMm:20,under,sets:sets.filter(s=>reachesSection(s.box,center,20)),path:folliclePath})
  assert.ok(some.gone.length===got.gone.length&&some.gone.every((g,i)=>g.id===got.gone[i].id&&equal(g.serials,got.gone[i].serials)),'hairs '+name);assert.ok(equal(some.roots?.position,got.roots?.position),'roots '+name)
 }
})
