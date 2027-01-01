// The fast engine beside strand physics: the same patch of wet coils, rubbed 300 times.
//
//   node lab/hair/proof/strands.mjs ['{"wind":.1}' = other numbers of laws.js]
//
// In the study "hold" (../strands/studies/hold.md) 64 coils of 4C hair between skin and loc were rubbed wet, every hair solved as an elastic rod. After 0, 30, 100
// and 300 rubs somebody counted how often each hair is wound round others. Here the same patch is made in the fast engine, which knows no shapes, only strokes and
// chances, and the same things are counted. The mark is that of the plan: within 30 %.
import {laws} from '../laws.js'
import {Loc} from '../loc.js'
import {cellsOf} from '../roots.js'
import {usual} from '../variables.js'
import {finish,mark,round,table,within} from './tools.mjs'
const {PI,cos,floor,imul,log,max,min,sqrt}=Math

/** Windings per held hair, per young hair with a loose tip and per fallen hair with a loose root end, mean of two seeds of the study. */
const study={0:{held:.4,tip:1,root:1.8},30:{held:.63,tip:1.72,root:2.4},100:{held:.845,tip:1.72,root:4.05},300:{held:1.045,tip:2.28,root:4.65}}
/** Holds per mm of hair after 300 rubs when every end is held: pulled apart sideways, and lifted. */
const loops=[.03,.107]
const side=8,spacing=.72,length=19,free=.3,seeds=12

const dice=seed=>{let a=imul(seed,2654435761)>>>0;return ()=>{a=a+0x6D2B79F5>>>0;let t=a;t=imul(t^t>>>15,t|1);t^=t+imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
const bell=r=>sqrt(-2*log(1-r()))*cos(2*PI*r())
/** The patch as a loc of the fast engine. A standing hair reaches from -length to 0. A fallen one is held at its tip, which lies in the loc.
 * What is switched off did not exist in the study either: packing, drawing in, the twist, differences from place to place, knots (the study counts windings only), grease, lint. */
function patch(seed,values,loose){
 const n=side*side,r=dice(seed),kinds=Array.from({length:n},(_,i)=>i<Math.round(loose*n)?(i%2?'tip':'root'):'held');for(let i=n-1;i>0;i--){const j=floor(r()*(i+1));[kinds[i],kinds[j]]=[kinds[j],kinds[i]]}
 const mid=(side-1)/2,w=side*spacing,inside=x=>max(-w/2,min(w/2,x)),x=Float64Array.from({length:n},(_,i)=>inside((floor(i/side)-mid)*spacing+.12*bell(r))),y=Float64Array.from({length:n},(_,i)=>inside((i%side-mid)*spacing+.12*bell(r)))
 const first=Float64Array.from(kinds,k=>k==='held'?length:5+(length-5)*r()),plot={ids:[],x,y,width:w,depth:w,sides:[],cells:cellsOf(x,y,w,w)}
 const o={seed,id:seed,values:{...usual,start:5,emptyPct:0,idlePct:0,startMm:length,startUneven:.001},count:n,plot,wear:{grease:0,films:0,sticks:0,oiled:0,flakes:0},laws:{...values,pack:0,drawIn:0,endFree:0,stir:0,packLoose:.022,luckPiece:0,luckLoc:0,knots:0}}
 o.same={first,clock:new Loc(o).clock,plot};const l=new Loc(o),roots=kinds.flatMap((k,i)=>k==='root'?[i]:[]);if(roots.length)l.happen({kind:'pluck',holes:roots,away:2})
 // The loc holds its end of every hair but the loose tips: a knot far outside ties them in pairs, and it can't come open.
 const state=l.copy(),tied=[...kinds.flatMap((k,i)=>k==='held'?[i]:[]),...Array.from({length:l.fallenCount},(_,q)=>n+q)],words=[],place=new Float32Array(1),bits=new Uint32Array(place.buffer)
 for(let i=0;i<tied.length;i++){if(i%2&&i!==tied.length-1)continue;place[0]=-length-5-(tied.length-i)*.01;words.push((tied[i]|1<<31)>>>0,tied[(i+1)%tied.length],1,bits[0],0)}
 state.own[5]=Uint32Array.from(words);return Object.assign(new Loc({...o,state}),{kinds})
}
const rub=(l,n)=>{for(;n>0;n-=5)l.act({wet:0,strokes:[{kind:'rub',rubs:min(5,n),kPa:20,reach:30,grip:3,wet:true,deep:Infinity}]})}
function count(l){
 const out={held:[0,0],tip:[0,0],root:[0,0]};let mm=0,hooks=0
 for(let h=0;h<l.count+l.fallenCount;h++){if(h<l.count&&(l.out[h]||l.clock.generation[h]<0))continue;const list=l.tanglesOn(h).filter(t=>!t.knot),winds=list.filter(t=>t.kind!=='hook').length,sum=out[h<l.count?l.kinds[h]:'root'];sum[0]+=winds;sum[1]++;mm+=l.mmOn(h,-1e9,1e9);hooks+=list.length-winds}
 return {...Object.fromEntries(Object.entries(out).map(([k,[a,b]])=>[k,b?a/b:0])),hooks:hooks/mm}
}
/** Mean of all patches at the steps of the study. */
function course(values,loose,before){
 const all=Array.from({length:seeds},(_,i)=>patch(i+1,values,loose))
 // The study was put together from coils that shrank into each other: its loose ends were wound before the first rub. Here the patch is rubbed until its loose ends have as many windings.
 const level=()=>{const c=all.map(count);return c.reduce((a,x)=>a+9*x.tip+10*x.root,0)/19/seeds},goal=(9*study[0].tip+10*study[0].root)/19
 if(before===undefined)for(before=0;level()<goal&&before<60;before++)for(const l of all)rub(l,1);else for(const l of all)rub(l,before)
 let at=0;const rows=Object.keys(study).map(Number).map(rubs=>{for(const l of all)rub(l,rubs-at);at=rubs;const c=all.map(count),mean=key=>c.reduce((a,x)=>a+x[key],0)/seeds;return {rubs,held:mean('held'),tip:mean('tip'),root:mean('root'),hooks:mean('hooks')}})
 return {before,rows}
}

const values={...laws,...JSON.parse(process.argv[2]??'{}')},one=course(values,free),two=course(values,0,one.before),kinds={held:'hair held at both ends',tip:'young hair with a loose tip',root:'fallen hair with a loose root end'}
console.log(`Windings per hair in ${seeds} patches of ${side*side} wet 4C coils, 3 of 10 with a loose end. ${one.before} rubs came before the first count.\n`)
table(['kind of hair','rubs','strand physics','fast engine','difference'],Object.entries(kinds).flatMap(([key,label])=>one.rows.map(r=>[label,r.rubs,round(study[r.rubs][key]),round(r[key]),`${round(100*(r[key]/study[r.rubs][key]-1),0)} %`])))
console.log(`\nHolds of loops alone, every end held, after 300 rubs: ${round(two.rows.at(-1).hooks,3)} per mm; the study says ${loops[0]} (pulled apart) to ${loops[1]} (lifted)\n`)
// Two patches of the study hold 90 held hairs, 18 loose tips and 20 loose root ends, so the study itself is off by chance: about the root of what was counted.
const many={held:90,tip:18,root:20},all=r=>(45*r.held+9*r.tip+10*r.root)/64,far=Object.keys(kinds).flatMap(key=>one.rows.map(r=>({key,rubs:r.rubs,off:100*(r[key]/study[r.rubs][key]-1),luck:100/sqrt(many[key]*study[r.rubs][key])}))).sort((a,b)=>Math.abs(b.off)-Math.abs(a.off))[0]
console.log(`Largest single difference: ${round(far.off,0)} % (${kinds[far.key]}, ${far.rubs} rubs). By chance alone the study is off there by about ${round(far.luck,0)} %.\n`)
mark(one.rows.every(r=>within(all(r),all(study[r.rubs]),30)),`windings per hair, all kinds together, within 30 % at every count: ${one.rows.map(r=>`${round(100*(all(r)/all(study[r.rubs])-1),0)} %`).join(', ')}`)
for(const [key,label] of Object.entries(kinds)){const off=one.rows.reduce((a,r)=>a+r[key]/study[r.rubs][key]/4,0);mark(within(off,1,30),`${label}: within 30 % over the whole course (${round(100*(off-1),0)} %)`)}
mark(two.rows.at(-1).hooks>=loops[0]&&two.rows.at(-1).hooks<=loops[1],'holds of loops between the two tests of the study');mark(two.rows.every(r=>r.held===0),'hairs held at both ends are never wound round each other')
finish()
