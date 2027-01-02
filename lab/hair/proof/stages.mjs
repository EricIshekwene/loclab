// How a loc comes to be, and when: the five words of stages.js read off from locs of random people, with what the trade says beside it.
//
// Nothing in the engine knows a stage or a month. The times of the trade are experience, not measurements ("No study has measured
// locking time", 05-T12), and no number of the engine was set with them.
//
//   node lab/hair/proof/stages.mjs           nine kinds of start and hair, 24 people each, two locs of each, three years; about five minutes
//   node lab/hair/proof/stages.mjs quick     6 people each
import {sectionsOf} from '../../design.js'
import {grownTo} from '../grown.js'
import {Loc} from '../loc.js'
import {budOf,rules,stageNames,stageOf} from '../stages.js'
import {apart,finish,mark,middle,personCase,table} from './tools.mjs'
const {floor,max,min}=Math,quick=process.argv.includes('quick'),month=365.25/12,last=1110
const curl=(turnMm,coilRise)=>({turnMm,coilRise})
/** What is asked: values that are locked for everybody, the rest is drawn. */
const kinds={
 'comb coils, tight coils':{start:0},
 'comb coils, 4B':{start:0,...curl(9,.355)},
 'comb coils, 4A':{start:0,...curl(10.44,.367)},
 'comb coils, 3C':{start:0,...curl(13.03,.272)},
 'comb coils, straight':{start:0,...curl(400,.95)},
 'two-strand twists, tight coils':{start:1},
 'crocheted, tight coils':{start:9},
 'backcombed, straight':{start:8,...curl(400,.95)},
 'left alone, tight coils':{start:5,retwistEvery:0},
}
const days=[];for(let d=0;d<=last;d+=d<60?3:d<240?6:15)days.push(d)
/** Other shares that could have been called mature: how much does the word depend on them? */
const shares=[.6,.65,.7,.75,.8,.85]

/** Two locs of one person: the days on which each stage was reached first, and what was counted on the way. */
function follow(kind,seed){
 const s={...personCase(seed,{locked:kinds[kind]}),ageDays:0},list=sectionsOf(s,{},[]),out=[]
 for(let j=0;j<2;j++){
  const {h}=list[(seed*37+j*floor(list.length/2)+11)%list.length],{given,loc}=grownTo(h,s),l=new Loc({...given,life:loc.life,care:h.care??[]}),first=[0,null,null,null,null],row={first,closed:null,back:0,looks:0}
  let most=0,short=Infinity
  for(const d of days){
   l.to(d);const r=stageOf(l),c=l.counts();for(let q=1;q<=r.stage;q++)first[q]??=d;row.looks++;if(r.stage<most)row.back++;most=max(most,r.stage);if(r.closed)row.closed??=d
   row.at??={};for(const x of shares)if(r.half>=rules.teen&&r.locked>=x&&r.closed)row.at[x]??=d
   if(d===0){
    // The width of the coil itself: the loose pad that it stands on is no part of it.
    const coil=l.body().filter(p=>p.place<l.gathered||l.gathered===-Infinity),all=coil.reduce((a,p)=>a+p.long,0);row.length0=c.length;row.width0=Math.sqrt(coil.reduce((a,p)=>a+p.wide*p.wide*p.long,0)/all);row.grams0=c.grams
   }
   if(c.length<short){short=c.length;row.short=short;row.shortDay=d}
   if(row.long===undefined&&d>row.shortDay&&c.length>1.1*row.length0)row.long=d
   if(r.bud&&row.bud===undefined){
    // Where the first bud is, from the end (0) to the skin (1), and how wide it is against the places a few millimetres beside it.
    const b=l.body(),all=b.reduce((a,p)=>a+p.long,0),bud=budOf(l,b);let z=0;const at=b.map(p=>{const m=z+p.long/2;z+=p.long;return m})
    if(bud){const beside=b.filter((p,i)=>(i<bud.from||i>bud.to)&&Math.min(Math.abs(at[i]-at[bud.from]),Math.abs(at[i]-at[bud.to]))<4).map(p=>p.wide);row.bud={place:(at[bud.from]+at[bud.to])/2/all,wider:beside.length?middle(b.slice(bud.from,bud.to+1).map(p=>p.wide))/middle(beside):null}}
   }
   for(const at of [183,365,730,1095])if(d<=at&&at-d<15){row[`at${at}`]={length:c.length,width:c.width,grams:c.grams,hairs:c.hairs,locked:c.locked,dense:c.grams/(Math.PI/4*c.width*c.width*c.length*1e-3)}}
  }
  out.push(row)
 }
 return out
}
if(process.argv[2]==='do'){const [,,,kind,from,to]=process.argv,out=[];for(let seed=Number(from);seed<=Number(to);seed++)out.push(...follow(kind,seed));console.log(JSON.stringify(out));process.exit(0)}

const people=quick?6:24,per=3,lists=Object.keys(kinds).flatMap(kind=>Array.from({length:people/per},(_,i)=>['do',kind,String(301+i*per),String(300+(i+1)*per)])),got=await apart(import.meta.url,lists,{cores:Number(process.env.CORES??4),keep:true})
const of=Object.fromEntries(Object.keys(kinds).map(k=>[k,got.flatMap((g,i)=>lists[i][1]===k?g:[])])),far=last+1
/** Day by which a share of the locs was there; later than the last day = `far`. */
const when=(rows,f,q=.5)=>middle(rows.map(r=>f(r)??far),q),say=d=>d>=last?`over ${Math.round(last/month)}`:(d/month).toFixed(1),spanOf=(rows,f)=>`${say(when(rows,f))} (${say(when(rows,f,.1))} to ${say(when(rows,f,.9))})`
console.log(`Months from the start until half of ${people*2} locs of ${people} random people are there, and the middle 80 % of them`)
table(['hair and start',...stageNames.slice(1),'end closed'],Object.entries(of).map(([k,rows])=>[k,...[1,2,3,4].map(q=>spanOf(rows,r=>r.first[q])),spanOf(rows,r=>r.closed)]))
console.log(`\nThe same for "Mature" if another share of the loc had to be locked (the rule says ${rules.mature})`)
table(['hair and start',...shares.map(x=>`${100*x} %`)],Object.entries(of).map(([k,rows])=>[k,...shares.map(x=>spanOf(rows,r=>r.at[x]))]))
const tight=of['comb coils, tight coils'],steps=tight.reduce((a,r)=>a+r.looks,0),back=tight.reduce((a,r)=>a+r.back,0)
console.log(`\nA loc is read anew on every day, so near a border the word can go back: ${(100*back/steps).toFixed(1)} % of the readings are lower than one before.`)
console.log('\nWhat comb coils of tight hair go through (middle of the locs)')
table(['','start','6 months','1 year','2 years','3 years'],[['length, mm','length',1],['width, mm','width',1],['weight, g','grams',2],['g of hair per cm³','dense',3],['hairs','hairs',0],['locked share','locked',2]].map(([name,key,n])=>[name,key+'0' in tight[0]?middle(tight.map(r=>r[key+'0'])).toFixed(n):'',...[183,365,730,1095].map(at=>middle(tight.map(r=>r[`at${at}`][key])).toFixed(n))]))
const q=(f,x=.5)=>middle(tight.map(f).filter(v=>v!==null&&v!==undefined),x),budded=tight.filter(r=>r.bud)
console.log(`\nshortest ${(100*(1-q(r=>r.short/r.length0))).toFixed(0)} % shorter than on the first day, in month ${say(q(r=>r.shortDay))}; 10 % longer than at the start from month ${say(when(tight,r=>r.long))}`)
console.log(`first bud: ${middle(budded.map(r=>r.bud.place)).toFixed(2)} of the way from the end to the skin (${middle(budded.map(r=>r.bud.place),.1).toFixed(2)} to ${middle(budded.map(r=>r.bud.place),.9).toFixed(2)}), ${middle(budded.map(r=>r.bud.wider??1)).toFixed(2)} times as wide as the loc beside it`)

console.log('\nBeside what the trade says: does the middle loc come inside the span of the sources?')
const inside=(kind,f,low,high,text)=>{const d=when(of[kind],f)/month;mark(d>=low&&d<=high,`${text}: ${low} to ${high} months, here ${say(d*month)}`)}
inside('comb coils, tight coils',r=>r.first[1],.7,6,'first bud, tight coils (05-S01, five sources)')
inside('comb coils, tight coils',r=>r.first[2],6,18,'survives a wash (05-S07)')
inside('comb coils, tight coils',r=>r.closed,6,18,'ends closed (05-S08)')
inside('comb coils, tight coils',r=>r.first[3],6,24,'mature, tight coils (05-S10, eight sources; most say 10 to 16.5)')
inside('comb coils, tight coils',r=>r.first[4],18,24,'rooted (05-S13)')
inside('comb coils, 4B',r=>r.first[1],3,4,'first bud, 4A and 4B (05-T38), here 4B')
inside('comb coils, 4A',r=>r.first[1],3,4,'first bud, 4A and 4B (05-T38), here 4A')
inside('comb coils, 3C',r=>r.first[1],5,12,'first bud, 3C and looser (05-S03)')
inside('comb coils, 4B',r=>r.first[3],8,12,'mature, 4A and 4B (05-T38), here 4B')
inside('comb coils, 4A',r=>r.first[3],8,12,'mature, 4A and 4B (05-T38), here 4A')
inside('comb coils, 3C',r=>r.first[3],12,36,'mature, 3C: "12 to 18 months or longer" (05-T39)')
inside('left alone, tight coils',r=>r.first[1],.7,6,'first bud, left alone (05-T47, T48)')
inside('left alone, tight coils',r=>r.first[3],12,36,'mature, left alone (05-S12)')
inside('two-strand twists, tight coils',r=>r.first[3],6,24,'mature, two-strand twists (05-T38, T43)')
inside('backcombed, straight',r=>r.first[3],12,36,'mature, straight hair (05-T48: up to 36)')
mark(when(tight,r=>r.closed)>=when(tight,r=>r.first[2]),'the ends close last: after the loc holds in the wash')
mark(q(r=>r.short/r.length0)<1&&when(tight,r=>r.long)<far,'locs get shorter first and longer later')
finish()
