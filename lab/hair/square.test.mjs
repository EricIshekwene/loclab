// node --test lab/hair/square.test.mjs   Hair of a square of scalp: from its holes, as long as its clock says, lying as it was solved among its neighbours.
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {surface} from '../grid.js'
import {rootRecords} from '../scalp/follicle.js'
import {hairBase} from '../settings.js'
import {packCrowd,readCrowd,nearestCrowd} from './crowd.js'
import {crowdList} from './crowds/list.js'
import {Loose,holesOf} from './loose.js'
import {valuesOf} from './settings.js'
import {hairsOf,readySquare} from './square.js'

const settings={...hairBase,'hair.on':true},seed=2026,place=(u,v)=>surface(u,v).toArray(),far=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
/** Holes of a square with this side [mm] at u, v. */
const holes=(side,[u,v]=[.05,.3])=>{const w=.2*side/far(place(u-.1,v),place(u+.1,v)),h=.2*side/far(place(u,v-.1),place(u,v+.1)),count=4*Math.round(side*side/100*190/4);return {count,records:rootRecords({slot:{box:[u,v,w,h]},count,settings,seed,day:0})}}
const square=(o={},side=10)=>{const {count,records}=holes(side,o.at);return {count,records,...hairsOf({count,records,settings:{...settings,'square.hairMm':o.mm??50,...o.settings},seed,...o})}}
const at=(q,k,i)=>[0,1,2].map(c=>q.points[3*(k*(q.steps+1)+i)+c]),long=(q,k)=>{let l=0;for(let i=1;i<=q.steps;i++)l+=far(at(q,k,i),at(q,k,i-1));return l},quantile=(list,p)=>[...list].sort((a,b)=>a-b)[Math.min(list.length-1,Math.floor(p*list.length))]
await readySquare(settings)

test('every hair begins at its own hole, in the direction of its hole, and stays above the skin',()=>{
 const q=square(),{position,normal,exit}=q.records,off=[];
 for(let k=0;k<q.count;k++){
  assert.ok(far(at(q,k,0),[0,1,2].map(c=>position[3*k+c]))<1e-3);if(q.lengths[k]<1)continue
  const a=at(q,k,0),b=at(q,k,1),l=far(a,b);off.push(Math.acos(Math.min(1,[0,1,2].reduce((s,c)=>s+(b[c]-a[c])/l*exit[3*k+c],0)))*180/Math.PI)
  for(let i=1;i<=q.steps;i++){const p=at(q,k,i);assert.ok([0,1,2].reduce((s,c)=>s+(p[c]-position[3*k+c])*normal[3*k+c],0)>-.25,`hair ${k} goes into the skin`)}
 }
 assert.ok(quantile(off,.95)<15,`first direction ${quantile(off,.95)} degrees off`)
})
test('every hair is as long as its clock says, on every day, short and long',()=>{
 for(const o of [{},{mm:4},{mm:38},{mm:120},{day:400,cutDay:0,mm:20},{day:90}]){
  const q=square(o),loose=new Loose({seed,values:{...valuesOf(settings),startMm:1e9},count:q.count,who:holesOf(q.records),wide:q.records.wide,thin:q.records.thin,cuts:[{day:o.cutDay??o.day??0,mm:o.mm??50}]}).to(o.day??0),ratio=[]
  for(let k=0;k<q.count;k++){assert.ok(Math.abs(q.lengths[k]-loose.length(k))<1e-3);assert.equal(q.phase[k],loose.phase(k));assert.equal(q.generation[k],loose.generation(k));if(q.lengths[k]>3)ratio.push(long(q,k)/q.lengths[k])}
  assert.ok(quantile(ratio,.05)>.93&&quantile(ratio,.95)<1.07,`${JSON.stringify(o)}: ${quantile(ratio,.05)} to ${quantile(ratio,.95)} of its length`)
 }
})
test('it does not bend sharper near the skin than twice its own coil',()=>{
 const q=square({fine:.5}),turns=[];for(let k=0;k<q.count;k++)if(q.lengths[k]>5)for(let i=1;i<8;i++){const [a,b,c]=[at(q,k,i-1),at(q,k,i),at(q,k,i+1)],l=far(a,b),m=far(b,c);turns.push(Math.acos(Math.max(-1,Math.min(1,[0,1,2].reduce((s,x)=>s+(b[x]-a[x])*(c[x]-b[x])/l/m,0))))*180/Math.PI/((l+m)/2))}
 assert.ok(quantile(turns,.5)<75&&quantile(turns,.95)<120,`${quantile(turns,.5)} and ${quantile(turns,.95)} degrees per mm`)
})
test('a pulled-out hair leaves an empty hole and all others as they are; it comes back by its clock and grows from then on',()=>{
 const before=square({day:30,cutDay:0}),k=[...before.lengths.keys()].find(k=>before.phase[k]===0&&before.lengths[k]>20),lost=[{serial:k,day:30}]
 const now=square({day:30,cutDay:0,lost});assert.equal(now.lengths[k],0);assert.equal(now.phase[k],4);for(let j=0;j<now.count;j++)if(j!==k){assert.equal(now.lengths[j],before.lengths[j]);assert.deepEqual(at(now,j,40),at(before,j,40))}
 let day=30,q;do q=square({day:day+=10,cutDay:0,lost});while(!q.lengths[k]&&day<400);assert.ok(q.lengths[k]>0&&q.lengths[k]<5&&q.generation[k]===before.generation[k]+1,`day ${day}: ${q.lengths[k]} mm`);assert.ok(far(at(q,k,0),at(before,k,0))<1e-3);const later=square({day:day+60,cutDay:0,lost});assert.ok(later.lengths[k]>q.lengths[k]+10)
})
test('the same head gives the same hair, another place or another head other hair',()=>{
 const a=square(),b=square();assert.deepEqual(a.points,b.points);assert.notDeepEqual(square({seed:5}).points,a.points);assert.ok(Math.abs(square({},20).count/a.count/4-1)<.02)
})
test('a solved patch survives its file, and the nearest one is taken',()=>{
 for(const c of crowdList){
  const crowd=readCrowd(readFileSync(new URL('./crowds/'+c.file,import.meta.url)));assert.equal(crowd.count,c.hairs);assert.equal(crowd.wrap,c.wrap);assert.equal(nearestCrowd(c).file,c.file)
  const lines=Array.from({length:crowd.count},(_,j)=>crowd.points.subarray(3*crowd.first[j],3*crowd.first[j+1])),again=readCrowd(packCrowd(crowd.about,Array.from({length:crowd.count},(_,j)=>[crowd.pores[2*j],crowd.pores[2*j+1]]),crowd.group,lines));assert.deepEqual(again.points,crowd.points);assert.deepEqual(again.pores,crowd.pores)
  // Every solved hair is as long as it was made, and none lies under the skin.
  for(const l of lines){let sum=0,low=Infinity;for(let i=0;i<l.length/3;i++){low=Math.min(low,l[3*i+2]);if(i)sum+=Math.hypot(l[3*i]-l[3*i-3],l[3*i+1]-l[3*i-2],l[3*i+2]-l[3*i-1])}assert.ok(low>-.06,`${low} mm`);assert.ok(sum/(crowd.about.step*(l.length/3-1))>.97&&sum/(crowd.about.step*(l.length/3-1))<1.003)}
 }
 assert.throws(()=>readCrowd(new Uint8Array(20)),/no patch/)
})
