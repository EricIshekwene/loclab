// What is left of a drawing when a hand has pulled hairs out of the surface of a loc.
// Run: node lab/scalp/gaps.test.mjs
import assert from 'node:assert/strict'
import '../../sim-engine.js'
import {buildSection} from '../section.js'
import {Simulation} from '../simulation.js'
import {gapsOf,jointOf,limits} from './gaps.js'
import {surfaceOf} from './surface.js'
const {abs,hypot,max,min}=Math,began=performance.now(),notes=[]
const sim=new Simulation(globalThis.LabEngine,'pair').open(),guide=sim.drawnFrom.find(h=>h.id==='L01.06'),surface=surfaceOf(guide,sim.settings)
/** What a stretch says to the page, as `bare` in surface-pull.js.
 * @param {number} k - number of the free stretch [none]
 * @returns {object} {kind, number, from, to, whole} [none] */
const told=k=>{const {from,to,hair,kinds,numbers,joint,starts}=surface,id=hair[k];return {kind:kinds[id],number:numbers[id],from:joint[from[k]],to:joint[to[k]],whole:starts[id]===from[k]&&starts[id+1]===to[k]+1}}
/** Where a piece of hair from one point of a drawing to the next is still drawn: the rule of the graphics card, see `fateCheck` in src/viewer/hair-materials.ts.
 * @param {number[][]} rows - result of `gapsOf` [none]
 * @param {number} i - number of the first of both points [none]
 * @param {boolean} ribbon - drawn as a ribbon, not as a line [none]
 * @returns {number[][]} parts of the way from i to i + 1, each [begin, end] from 0 to 1 [none] */
const seen=(rows,i,ribbon)=>{
 const row=rows.findLast(r=>r[0]<=i+1);if(!row||i+1>=row[1])return [[0,1]]
 const stop=min(1,max(0,row[2]-i)),go=min(1,max(0,-row[3]-i)),out=[]
 if(!ribbon)return [[0,stop],[go,1]].filter(([a,b])=>b>a)
 if(i<=row[2])out.push([0,stop]);else if(i+1>-row[3])out.push([go,1])
 return out.filter(([a,b])=>b>a)
}
let rows=0
for(const level of ['near','mid','full']){
 const strands=buildSection(guide,sim.settings,level).strands,{parts,pack,place,low,size}=strands,bytes=new Uint8Array(pack.buffer),shorts=new Int16Array(pack.buffer),stride=place?8:16
 const at=v=>place?[place[4*v],place[4*v+1],place[4*v+2]]:[0,1,2].map(k=>low[k]+size[k]*(shorts[8*v+k]/32767*.5+.5))

 // 1. The list of parts names every point of a wound or loose hair once, with the right kind, and no other.
 const owner=new Map();let points=0
 for(let q=0;q<parts.length;q+=3){
  const kind=parts[q]&3,first=parts[q+1],last=first+parts[q+2]-1;assert.ok(kind===1||kind===2)
  for(let v=first;v<=last;v++){assert.equal(bytes[stride*v+stride-1]&127,kind);assert.equal(bytes[stride*v+stride-1]>127,v===last);assert.ok(!owner.has(v));owner.set(v,parts[q]);points++}
 }
 let others=0;for(let v=0;v<strands.points;v++)others+=(bytes[stride*v+stride-1]&127)!==0
 assert.equal(points,others,level+': points without a name')

 // 2. The numbers are those of the list of surface hairs: every hair has its drawn points on the line that the list gives.
 for(let id=0;id<surface.kinds.length;id+=11){
  const key=4*surface.numbers[id]+surface.kinds[id],line=[];for(let i=surface.starts[id];i<surface.starts[id+1];i++)line.push([...surface.points.subarray(3*i,3*i+3)])
  let n=0
  for(let q=0;q<parts.length;q+=3)if(parts[q]===key)for(let v=parts[q+1];v<parts[q+1]+parts[q+2];v++){if(!bytes[stride*v+stride-5])continue;const p=at(v);let far=Infinity;for(const x of line)far=min(far,hypot(x[0]-p[0],x[1]-p[1],x[2]-p[2]));assert.ok(far<.02,`${level}: hair ${id} is drawn ${far.toFixed(3)} mm beside its line`);n++}
  assert.ok(n>1,level+': hair '+id+' is not drawn')
 }

 // 3. Joints grow along every hair that is only free in part.
 const partly=new Set();for(let k=0;k<surface.from.length;k++){const b=told(k);if(!b.whole)partly.add(4*b.number+b.kind)}
 for(let q=0;q<parts.length;q+=3)if(partly.has(parts[q]))for(let v=parts[q+1]+1;v<parts[q+1]+parts[q+2];v++)assert.ok(jointOf(strands,v)>=jointOf(strands,v-1)-1e-3,level+': a hair runs back along the loc')

 // 4. Without its stretch a hair is drawn exactly up to it and from its end on. All other hairs stay whole. Also for two stretches one after the other, for two with one between them, and for a whole hair.
 const count=surface.from.length,picks=[]
 for(let n=0;n<40;n++){const k=Math.floor((n+.5)/40*count);picks.push([k]);if(k+2<count&&surface.hair[k]===surface.hair[k+2])picks.push([k,k+1],[k+2,k])}
 let least=Infinity,worst=0,short=0
 for(const ks of picks){
  const list=ks.map(told),gaps=gapsOf(strands,list),keys=new Set(list.map(b=>4*b.number+b.kind)),hidden=j=>list.some(b=>b.whole||j>b.from&&j<b.to)
  rows+=gaps.length;assert.ok(gaps.length,level+': no gap for '+ks)
  gaps.forEach((r,i)=>assert.ok(r[0]<r[1]&&(!i||r[0]>=gaps[i-1][1]),'gaps overlap'))
  for(const ribbon of [false,true])for(let q=0;q<parts.length;q+=3){
   if(!keys.has(parts[q])){if(gaps.some(r=>r[1]>parts[q+1]&&r[0]<parts[q+1]+parts[q+2]))assert.fail(level+': another hair has a gap');continue}
   for(let v=parts[q+1];v<parts[q+1]+parts[q+2]-1;v++){
    const a=jointOf(strands,v),b=jointOf(strands,v+1),shown=seen(gaps,v,ribbon),mm=hypot(...at(v).map((x,k)=>x-at(v+1)[k]))
    let wrong=0
    for(let s=0;s<50;s++){const t=(s+.5)/50,is=shown.some(([c,d])=>t>=c&&t<=d);if(is===hidden(a+(b-a)*t))wrong++}
    wrong*=mm/50
    // A gap inside one piece of a ribbon takes the end of that piece along, and a short rest between two gaps is hidden.
    if(wrong>max(.03,mm*.045)){short++;worst=max(worst,wrong)}
   }
  }
 }
 assert.ok(level==='full'?short===0:short<=picks.length/4&&worst<5.5,`${level}: ${short} pieces wrong, up to ${worst.toFixed(2)} mm`)
 notes.push(`${level}: ${parts.length/3} pieces of hair, ${short} of ${picks.length} gaps up to ${worst.toFixed(1)} mm too long`)
}

// 5. Two gaps between the same two points of the drawing become one, from the start of the first to the end of the second. Others stay two.
{
 const five={joints:4,place:new Float32Array([0,1,2,3,4].flatMap(j=>[0,0,j,j])),parts:new Uint32Array([4*7+2,0,5])},of=(...list)=>gapsOf(five,list.map(([from,to])=>({kind:2,number:7,from,to,whole:false}))).map(r=>r.map(x=>+x.toFixed(6)))
 assert.deepEqual(of([1.2,1.4],[1.6,1.8]),[[2,3,1.2,-1.8]]);assert.deepEqual(of([1.6,2.5],[1.2,1.4]),[[2,4,1.2,-2.5]]);assert.deepEqual(of([.5,.7],[2.5,2.7]),[[1,2,.5,-.7],[3,4,2.5,-2.7]])
}

// 6. No hairs out, no gaps. A hair that this drawing only shows as a picture has none either.
{const strands=buildSection(guide,sim.settings,'far').strands;assert.deepEqual(gapsOf(strands,[]),[]);assert.deepEqual(gapsOf(strands,[{kind:1,number:3,from:2,to:3,whole:false}]),[])}
for(const {id,where,what,why,effect,evidence} of limits)assert.ok(id.startsWith('gaps-')&&where&&what&&why&&effect&&['measured','derived','assumption'].includes(evidence))
console.log('Gaps in the drawing of a loc passed.',notes.join('; '),((performance.now()-began)/1000).toFixed(1)+' s')
