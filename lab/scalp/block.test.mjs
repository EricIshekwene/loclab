// In the view of two locs the locs hang from a piece of scalp that is cut out of the head. Is it for them the block that is drawn:
// as thick, with sides and an underside, and do the bone and the skin each move as they are drawn to move?
//
//   node --test lab/scalp/block.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {Simulation} from '../simulation.js'
import {headMap,pullWay} from './carry.js'
import {defaults} from './evidence.js'
import {blocksOf,scalpNormal,scalpPoint,tissueAt} from './regions.js'
import {headMiddle,headReach} from './skin.js'

const {abs,atan2,hypot,max,min,sqrt}=Math
const engine=globalThis.LabEngine,settings=defaults(),sim=new Simulation(engine,'pair',{scalp:false}).open(),{strands}=sim,boxes=strands[0].patchBoxes
const blocks=blocksOf(strands,settings),ground=engine.ground(strands,null,0,blocks),map=headMap({surface:scalpPoint,middle:headMiddle,reach:headReach,boxes,deep:blocks})
/** A place of the block: under a place of the skin, at some depth, on the way to the middle of the head. */
const at=(u,v,depth)=>{const p=scalpPoint(u,v,[0,0,0]),n=scalpNormal(u,v,[0,0,0]),r=p.map((x,c)=>x-headMiddle[c]),far=hypot(...r),lean=r.reduce((s,x,c)=>s+x*n[c],0)/far;return p.map((x,c)=>x-r[c]/far*depth/lean)}
const on=(u,v,but=-1)=>boxes.findIndex(([a,b,wide,long],k)=>k!==but&&abs(u-a)<=abs(wide)/2&&abs(v-b)<=abs(long)/2)
let seed=5;const random=()=>(seed=seed*16807%2147483647)/2147483647

test('the piece is as thick as it is drawn, everywhere on it',()=>{
 assert.equal(blocks.length,boxes.length);assert.equal(blocksOf([{}],settings),null,'a whole head has no pieces')
 for(const [k,[u,v,wide,long]] of boxes.entries())for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){
  const t=tissueAt(u+wide*(i/8-.5),v+long*(j/8-.5),settings),drawn=t.whole+t.skull
  assert.ok(abs(drawn-blocks[k].thick)<.5,`piece ${k}: ${blocks[k].thick} mm, drawn with ${drawn} mm`)
  assert.ok(blocks[k].galea<blocks[k].loose&&blocks[k].loose<blocks[k].thick)
 }
})

test('locs, and the map for the way of a pull, know the nearest of its faces',()=>{
 // Places on all faces, except where the other piece goes on.
 const skin=[],m=60,q=24
 for(const [k,[u,v,wide,long]] of boxes.entries()){
  const {thick}=blocks[k],a=abs(wide)/2,b=abs(long)/2
  for(let i=0;i<=m;i++)for(let j=0;j<=m;j++)for(const depth of [0,thick])skin.push(at(u+a*(2*i/m-1),v+b*(2*j/m-1),depth))
  for(let side=0;side<4;side++)for(let i=0;i<=m;i++){
   const s=side&1?1:-1,x=side<2?u+s*a:u+a*(2*i/m-1),y=side<2?v+b*(2*i/m-1):v+s*b
   if(on(x+(side<2?s*.003:0),y+(side<2?0:s*.003),k)<0)for(let j=0;j<=q;j++)skin.push(at(x,y,thick*j/q))
  }
 }
 const middle=[0,1,2].map(c=>boxes.reduce((s,[u,v],k)=>s+at(u,v,blocks[k].thick/2)[c]/boxes.length,0)),r=30,n=[0,0,0]
 let sum=0,count=0,worst=0,sums=0,counts=0,most=0
 for(let t=0;t<400;t++){
  const p=middle.map((x,c)=>x+(random()*2-1)*(c===2?16:26)),deep=ground.rest(p,r),near=sqrt(skin.reduce((s,f)=>min(s,(f[0]-p[0])**2+(f[1]-p[1])**2+(f[2]-p[2])**2),Infinity))
  // Seen from the middle of the head: over which piece, and how deep under the skin there?
  const y=p[1]-headMiddle[1],z=p[2]-headMiddle[2],u=atan2(p[0],hypot(y,z)),v=atan2(y,z),piece=on(u,v),top=piece<0?null:at(u,v,0),low=piece<0?null:at(u,v,blocks[piece].thick),far=hypot(p[0],y,z),out=w=>hypot(...w.map((x,c)=>x-headMiddle[c])),inside=piece>=0&&far<out(top)&&far>out(low)
  if(deep>0){const off=abs(abs(r-deep)-near);sum+=off;count++;worst=max(worst,off);if(near>1)assert.equal(r-deep<0,inside,'inside or outside, at '+p)}
  if(piece<0)continue
  const high=map.height(p,n),off=abs(abs(high)-near);sums+=off;counts++;most=max(most,off);if(near>1)assert.equal(high<0,inside,'the map: inside or outside, at '+p)
  assert.ok(abs(hypot(...n)-1)<.02,'the way out has no direction')
 }
 assert.ok(count>300&&counts>60,`${count} and ${counts} places`)
 console.log(`locs: ${count} places, off by ${(sum/count).toFixed(3)} mm in the middle, ${worst.toFixed(2)} at most; map: ${counts} places, ${(sums/counts).toFixed(3)} and ${most.toFixed(2)} mm`)
 assert.ok(sum/count<.15&&worst<1.6&&sums/counts<.3&&most<2)
})

test('a loc that got into the piece comes out of it on the nearest side',()=>{
 const middle=[0,1,2].map(c=>boxes.reduce((s,[u,v],k)=>s+at(u,v,blocks[k].thick/2)[c]/boxes.length,0));let pushed=0,sides=0,under=0
 for(let t=0;t<300;t++){
  const p=middle.map((x,c)=>x+(random()*2-1)*(c===2?8:18)),from=p.slice(),r=4,deep=ground.touch(p,r,-1)
  if(!(deep>0))continue
  pushed++;const way=p.map((x,c)=>x-from[c]);if(abs(way[2])<.5*hypot(...way))sides++;else if(way[2]<0)under++
  assert.ok(abs(hypot(...way)-deep)<1e-6*deep+1e-9,'it is moved by its depth');assert.ok(ground.rest(p,r)<.6,`still ${ground.rest(p,r)} mm deep after the push, from ${from}`)
 }
 assert.ok(pushed>100&&sides>20&&under>10,`${pushed} pushed out, ${sides} through a side, ${under} downwards`)
})

test('the skin of the piece moves with the scalp, its bone stays',()=>{
 // The open side with the largest x, in the middle of its length. The whole scalp glides 6 mm in that direction.
 const k=boxes.reduce((best,box,n)=>box[0]+abs(box[2])/2>boxes[best][0]+abs(boxes[best][2])/2?n:best,0),[u,v,wide]=boxes[k],edge=u+abs(wide)/2,{galea,loose,thick}=blocks[k],glide=[6,0,0],r=3
 const scalp={most:6,swept:6,lift:(p,out)=>{out[0]=6;out[1]=out[2]=0;return true}},moved=engine.ground(strands,scalp,1,blocks),deepAt=(where,p)=>{let deep=0;where.run(()=>{deep=where.touch(p.slice(),r,-1)});return deep}
 const beside=(depth,x)=>{const p=at(edge,v,depth);p[0]+=x;return p}
 for(const depth of [.5,galea/2,galea-.3]){
  const rest=deepAt(ground,beside(depth,1));assert.ok(rest>1.5&&rest<2.3,`1 mm beside the side a loc of 3 mm is ${rest} mm deep`)
  const along=deepAt(moved,beside(depth,7));assert.ok(abs(along-rest)<.1,`${depth} mm deep the side goes along: ${along} against ${rest}`)
  assert.equal(deepAt(moved,beside(depth,10)),0)
 }
 for(const depth of [loose+.3,(loose+thick)/2,thick-.5])assert.ok(abs(deepAt(moved,beside(depth,1))-deepAt(ground,beside(depth,1)))<.1,`${depth} mm deep is bone, it stays`)
})

test('a hand under the piece does not pull round a head that is not there',()=>{
 const whole=headMap({surface:scalpPoint,middle:headMiddle,reach:headReach}),h=strands[1],from=h.rest[3]
 for(const [hand,most] of [[[10,10,130],4],[[0,20,120],5],[[10,30,125],1],[[40,21,130],.1]]){
  const straight=hypot(...hand.map((x,c)=>x-from[c])),way=pullWay(from,hand,map,h.r,settings.locFriction),old=pullWay(from,hand,whole,h.r,settings.locFriction)
  assert.ok(way.length-straight<=most,`to ${hand}: ${way.length.toFixed(1)} mm for a straight way of ${straight.toFixed(1)}`)
  assert.ok(old.length-straight>5,'round a whole head it is longer');assert.ok(way.share>.5)
  if(most<=1)assert.equal(way.share,1,'nothing rubs where nothing is in the way')
 }
})
