// Every hair of a head is accounted for.
//
//   node lab/hair/proof/books.mjs [day ...]         usual days: 1 90 730 3650
//
// A full head lives through everything the engine can do to hair. On every day two lists are compared, hole by hole:
//   what grew      from the life of the hole alone (clock.js): every hair it ever had, its birth, its end, its speed
//   where it is    counted from the loc: still attached + held in the loc (its own list of hairs) + fallen out + cut or broken off
// The head is shared among processes, each with its own locs, and the sums are joined here.
import {cpus} from 'node:os'
import {footprint,hairId} from '../../follicles.js'
import {grownTo} from '../grown.js'
import {recordOf} from '../record.js'
import {checkEvents} from '../events.js'
import {books} from '../test-tools.mjs'
import {apart,finish,locsOf,mark,round,table,usualCase} from './tools.mjs'

/** What happens to this head. Days above the last one asked for have no effect. */
const events=checkEvents([{kind:'wash',day:12,product:2},{kind:'rain',day:20},{kind:'snap',day:40,hairs:3000,leftMm:12},{kind:'pluck',day:60,hairs:5000},{kind:'interlock',day:75,where:{region:'back'}},{kind:'separate',day:80,force:15},{kind:'cut',day:85,fromTipMm:10},
 {kind:'childbirth',day:120},{kind:'sleep',day:150,cover:0},{kind:'shed',day:200,share:30},{kind:'habits',day:300,washEvery:7,retwistEvery:8,retwistBy:2,nightCover:0,separateBy:2},{kind:'snap',day:600,hairs:8000,leftMm:30},{kind:'cut',day:700,fromTipMm:25},{kind:'pluck',day:1500,hairs:9000},{kind:'cut',day:2500,fromTipMm:60},{kind:'retwist',day:3000}])
const sums=['holes','ever','attached','held','fell','pieces','madeMm','attachedMm','heldMm','fellMm','cutMm']

/** Books of some locs of the head on a day. */
function part(day,from,step){
 const s=usualCase({ageDays:day}),out=Object.fromEntries([...sums,'locs','farMm','farHairs'].map(k=>[k,0]))
 locsOf(s,events).forEach(({h,count},i)=>{
  if(i%step!==from)return
  const {loc:l}=grownTo(h,s,count),c=l.clock,held=new Int32Array(count);let pieces=0;for(const f of l.fallen)if(f.broken)pieces++;else held[f.k]++
  const b=books(l);out.farMm=Math.max(out.farMm,b.far);out.madeMm+=b.made;out.locs++;out.holes+=count;out.pieces+=pieces;let gone=0
  for(let k=0;k<count;k++){
   const ever=c.life(k,day).filter(x=>x.born<=day&&(x.generation>0||l.first[k]>0||x.born>=0)).length,stands=!l.out[k]&&c.generation[k]>=0&&c.born[k]<=day?1:0
   out.ever+=ever;out.attached+=stands;out.held+=held[k];gone+=ever-stands-held[k];if(ever-stands-held[k]<0)out.farHairs=Math.max(out.farHairs,held[k]+stands-ever)
   out.attachedMm+=l.lengthOf(k);out.fellMm+=l.gone[k];out.cutMm+=l.cutOff[k]
  }
  // How many hairs fell away is counted by the loc while they do. It must be the number that is missing on the other side.
  out.fell+=l.lost;out.farHairs=Math.max(out.farHairs,Math.abs(gone-l.lost))
  for(const f of l.fallen)out.heldMm+=(f.old?Math.max(0,Math.min(f.root,l.run[f.k])-f.tip):0)+f.speed*Math.max(0,f.root-Math.max(f.tip,f.old?l.run[f.k]:0))
 });return out
}
if(process.argv[2]==='part')console.log(JSON.stringify(part(...process.argv.slice(3).map(Number))))
else{
 const days=process.argv.length>2?process.argv.slice(2).map(Number):[1,90,730,3650],n=cpus().length,rows=[],metres=[],marks=[]
 for(const day of days){
  const all=await apart(import.meta.url,Array.from({length:n},(_,i)=>['part',day,i,n].map(String))),t=Object.fromEntries(sums.concat('locs').map(k=>[k,all.reduce((a,x)=>a+x[k],0)])),far=Math.max(...all.map(x=>x.farMm)),hairs=Math.max(...all.map(x=>x.farHairs)),m=x=>round(x/1000,1)
  rows.push([day,t.locs,t.holes,t.ever,t.attached,t.held,t.fell,t.ever-t.attached-t.held-t.fell,t.pieces]);metres.push([day,m(t.madeMm),m(t.attachedMm),m(t.heldMm),m(t.fellMm),m(t.cutMm),round(t.madeMm-t.attachedMm-t.heldMm-t.fellMm-t.cutMm,6)+' mm'])
  marks.push([hairs===0&&t.ever===t.attached+t.held+t.fell,`day ${day}: ${t.ever} hairs came from ${t.holes} holes, difference ${t.ever-t.attached-t.held-t.fell} hairs, in no loc more than ${hairs}`],[far<.01,`day ${day}: largest difference of one hole ${far.toExponential(1)} mm`])
 }
 console.log('The usual head with 16 events: washing, rain, hairs broken, plucked and cut, roots interlocked and separated, childbirth, a night on cotton, sudden shedding, new habits.\n')
 table(['Day','Locs','Holes','Hairs made','Attached','Held in a loc','Fallen out','Difference','Broken-off ends in a loc'],rows);console.log('\nThe same in metres of hair\n');table(['Day','Made','Attached','Held in a loc','Fallen out','Cut or broken off','Difference'],metres)
 const day=days.at(-1),s=usualCase({ageDays:day}),{h,count}=locsOf(s,events).find(x=>x.h.id==='L01.06'),of=recordOf(h,s,count),by=new Map();for(const x of of){if(!by.has(x.hole))by.set(x.hole,[]);by.get(x.hole).push(x)}
 const [hole,list]=[...by].sort((a,b)=>b[1].length-a[1].length)[0]
 console.log(`\nOne hole followed on its own: ${hairId(h,hole)}, every hair of it that is still on the head on day ${day}\n`)
 table(['Hair','State','Born, day','Stopped','Fell','Length, mm','Thick, um','End','Held','Grew into'],list.map(x=>[x.generation,x.state,round(x.born??NaN,0),x.stopped===null?'':round(x.stopped,0),x.fell===null?'':round(x.fell,0),round(x.lengthMm,1),`${round(x.wideUm,0)} x ${round(x.thinUm,0)}`,x.cut?'blunt':'own tip',x.held?'yes':'no',x.crosses??'']));console.log()
 for(const m of marks)mark(...m);finish()
}
