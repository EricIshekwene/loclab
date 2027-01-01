// What each free number of the laws does to a loc.
//
// 1. Every number is moved by 10 % up and down. No result may then move by more than 20 %: a law that reacts so strongly would be a fault.
// 2. Every number is moved over the whole range that its evidence leaves open. The ten that change the results most are those that are drawn
//    at random for random heads (`unknowns` in laws.js).
//
//   node lab/hair/proof/laws.mjs            both, in about five minutes
//   node lab/hair/proof/laws.mjs quick      the first on fewer locs, in about one minute
import {sectionsOf} from '../../design.js'
import {grownTo} from '../grown.js'
import {lawList,laws} from '../laws.js'
import {Loc} from '../loc.js'
import {apart,finish,mark,mean,personCase,table} from './tools.mjs'
const {abs,max,min}=Math,quick=process.argv.includes('quick')
const days=[90,180,365,730],heads=quick?6:12,each=2

/** The locs on which everything is tried: two of each head, from all over the heads. */
const sample=()=>Array.from({length:heads*each},(_,i)=>{const seed=201+i%heads,s={...personCase(seed),ageDays:0},list=sectionsOf(s,{},[]),{h}=list[(seed*37+Math.floor(i/heads)*61)%list.length],g=grownTo(h,s);return {given:g.given,life:g.loc.life,care:h.care??[]}})
/** Results over all of them, as means: length, width, weight, share that is locked, hairs that came out and stayed, pull that a loc bears 30 mm from the skin; and the day on which half of a loc is locked. */
function results(locs,change){
 const out={},add=(name,x)=>(out[name]??=[]).push(x),L={...laws,...change}
 for(const {given,life,care} of locs){
  const l=new Loc({...given,life,care,laws:L});let half=NaN
  for(let d=15;d<=730;d+=d<240?15:35){if(isNaN(half)){l.to(d);if(l.counts().locked>=.5)half=d}const at=days.find(x=>d<=x&&d+(d<240?15:35)>x);if(at){l.to(at);const c=l.counts();add(`length, day ${at}`,c.length);add(`width, day ${at}`,c.width);add(`weight, day ${at}`,c.grams);add(`locked share, day ${at}`,c.locked);add(`fallen hairs held, day ${at}`,c.held)
   const bears=l.strength(),i=l.pieceAt(l.placeFromSkin(30));if(i>=0&&i<bears.length)add(`pull it bears, day ${at}`,bears[i])}}
  add('day on which half is locked',isNaN(half)?800:half)
 }
 return Object.fromEntries(Object.entries(out).map(([k,l])=>[k,mean(l)]))
}
const task=process.argv[2]==='do'?JSON.parse(process.argv[3]):null
if(task){const locs=sample();console.log(JSON.stringify(task.map(change=>results(locs,change))))}
else{
 const ten=lawList.flatMap(l=>[.9,1.1].map(f=>({key:l.key,f,change:{[l.key]:f>1&&l.high<=l.value?l.value:l.value*f}}))),far=quick?[]:lawList.flatMap(l=>['low','high'].map(end=>({key:l.key,end,change:{[l.key]:l[end]}})))
 const all=[{change:{}},...ten,...far],size=quick?8:3,lists=Array.from({length:Math.ceil(all.length/size)},(_,i)=>all.slice(i*size,(i+1)*size)),got=await apart(import.meta.url,lists.map(l=>['do',JSON.stringify(l.map(x=>x.change)),...(quick?['quick']:[])]),{cores:+process.env.CORES||4,keep:true})
 lists.forEach((l,i)=>l.forEach((x,j)=>{x.out=got[i][j]}));const base=all[0].out
 // A share near 0 or 1 is no good measure of change: what is under 5 % today is left out.
 const change=(x,name)=>base[name]<(name.startsWith('locked')?.05:1e-9)?0:100*(x.out[name]/base[name]-1)
 console.log(`${heads*each} locs of ${heads} random heads. Today:`);for(const [k,v] of Object.entries(base))console.log(`  ${k}: ${v<1?v.toFixed(3):v.toFixed(1)}`)
 const names=Object.keys(base),worst=list=>{let best=['',0];for(const x of list)for(const n of names){const c=change(x,n);if(abs(c)>abs(best[1]))best=[n,c,x]}return best}
 console.log('\nMoved by 10 %');const rows=lawList.map(l=>{const [n,c,x]=worst(ten.filter(t=>t.key===l.key));return {l,n,c,f:x?.f}}).sort((a,b)=>abs(b.c)-abs(a.c))
 table(['free number','value','largest change','of','when it is'],rows.map(({l,n,c,f})=>[l.key,l.value,`${c.toFixed(1)} %`,n,f===undefined?'':f<1?'10 % less':'10 % more']))
 mark(rows.every(r=>abs(r.c)<=20),`no result moves by more than 20 % when a free number moves by 10 %; the largest: ${rows[0].l.key}, ${rows[0].c.toFixed(1)} % (${rows[0].n})`)
 if(far.length){
  console.log('\nMoved over the whole range that the evidence leaves open');const wide=lawList.map(l=>{const [low,high]=['low','high'].map(e=>far.find(x=>x.key===l.key&&x.end===e));let best=['',0];for(const n of names){const c=change(high,n)-change(low,n);if(abs(c)>abs(best[1]))best=[n,c]}return {l,n:best[0],c:best[1]}}).sort((a,b)=>abs(b.c)-abs(a.c))
  table(['free number','from','to','largest change','of'],wide.map(({l,n,c})=>[l.key,l.low,l.high,`${c.toFixed(0)} %`,n]))
  console.log('the ten that matter most: '+wide.slice(0,10).map(w=>w.l.key).join(', '))
 }
 finish()
}
