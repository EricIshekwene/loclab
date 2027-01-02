// Looks for a head that comes out the way somebody wants it: how wide its locs are, how long, how far they are locked.
//
//   const found=await findHead({settings,locks,wants:{width:{value:8,within:.5,every:true},stage:{value:3,every:true}},seed,grow})
//
// A head is a person, drawn at random, and its hairs do what hairs do. So a result cannot be set, it can only be looked for. Nobody
// can grow people until one of them has exactly this result. So the search goes two steps. Out of a small crowd of random
// people it takes one that comes near by itself. Then it moves this person the rest of the way, in all values that are not
// locked, and as little as it takes: every value by a part of the spread that people have in it. For results that follow from the
// values in straight lines, and for values spread like a bell, both steps together give the same people as an endless crowd
// would (to choose by nearness and then to correct along straight lines: Beaumont, Zhang and Balding 2002, Genetics 162,
// 2025-2035). Here that is only nearly so. What decides is always the same thing: the locs are grown, hair by hair, and counted.
//
// Where to move comes from slopes.js, which was read off from 240 random people. First a few locs are grown that stand for the
// head, and the person is corrected until these come out right. When every loc has to fit, the whole head then grows for one
// year only. That is cheap, and tells two things: which locs come out too thin or too wide (their parting gives them more or less
// hair), and which are the slowest to lock (the next rounds look at those too). Last, the whole head grows to its day.
//
// Hair cannot do everything. Then the nearest head that it can do comes back, with what it is off.
import {sectionsOf,varied} from '../design.js'
import {evenly} from '../grid.js'
import {specs} from '../settings.js'
import {scalpSettings} from '../scalp/settings.js'
import {grownTo,keepAtMost} from './grown.js'
import {insideFor} from './inside.js'
import {choices,leverOf,levers,placesOf,straight} from './levers.js'
import {exp,log} from './mathx.js'
import {keptAside,movedTo,worn} from './person.js'
import {bellAt,draw,nameNumber,purposes as P} from './random.js'
import {drawHair,prefix,valuesOf} from './settings.js'
import {keptAt} from './areas.js'
import {ages,apart,frizzAges,lines,middles,scales} from './slopes.js'
import {rules,stageNames} from './stages.js'
import {readLoc} from './summary.js'
const {abs,ceil,floor,max,min,round,sqrt}=Math

/** Results that can be locked. `every` = each loc of the head has to come out so, otherwise the mean of the head; `within` = how far beside it is still right, from the value; `line` = its name in slopes.js; `times` = it is counted in how many times larger it is */
export const results=Object.freeze([
 {key:'stage',label:'Stage',options:stageNames,value:3,every:true,within:()=>0,help:'How far every loc is, counted from its hairs. Mature also takes locs that are rooted.'},
 {key:'width',label:'Width',unit:'mm',value:8,min:1,max:60,step:.1,every:true,within:()=>.5,line:'width',times:true,help:'Mean width of a loc. It is counted from the hairs in it.'},
 {key:'length',label:'Length',unit:'mm',value:200,min:10,max:3000,step:1,every:false,within:x=>max(5,.05*x),line:'length',times:true,help:'From the skin to the end.'},
 {key:'root',label:'Loose at the root',unit:'mm',value:15,min:0,max:300,step:1,every:false,within:()=>2,line:'root',times:false,help:'New growth at the skin without any hold. Nothing holds its hairs within 10 mm.'},
 {key:'since',label:'Since the last retwist',unit:'days',value:30,min:0,max:3650,step:1,every:true,within:()=>0,help:'Days since the whole head was last retwisted. When this person would not wait that long, the retwists end on the day of the last one.'},
 {key:'frizz',label:'Frizz',unit:'mm per mm',value:8,min:0,max:60,step:.5,every:false,within:x=>max(.5,.1*x),line:'frizz',times:true,help:'Hair that stands off from the locs. Its length more than 1 mm outside a loc, for each mm of the loc.'},
])
export const result=Object.freeze(Object.fromEntries(results.map(r=>[r.key,r])))
/** Farthest move of one value, and of all together [standard deviations]. Beyond the second one in three million people would have it: that is called impossible here (assumption). */
export const farthest={one:3.5,all:5}
/** Ages between which a head is drawn when its day is not locked [days], evenly in its logarithm (assumption). A head without a bud is younger. */
export const span=[90,3650]
/** How many people there are to begin with, how many locs stand for a head while its person is looked for, how many slow ones are looked at besides, and the day on which a whole head is read early. */
export const crowd=200,few=6,slow=5,early=365

/** What is wanted, checked and with everything that was left out. @param {object} wants - by name {value, within?, every?} @returns {object[]} */
export function wanted(wants){
 return Object.entries(wants).map(([key,w])=>{
  const r=result[key];if(!r)throw Error(`There is no result "${key}".`)
  const value=Number(w.value);if(!Number.isFinite(value)||value<(r.min??0)||value>(r.max??r.options.length-1))throw Error(`${r.label} goes from ${r.min??0} to ${r.max??r.options.length-1}.`)
  return {key,value,within:w.within??r.within(value),every:w.every??r.every}
 })
}
const stageFits=(want,stage)=>stage===want||want===3&&stage===4
/** Is a number right? A hair's breadth more than allowed comes from counting in binary numbers. */
const right=(w,x)=>w.key==='stage'?stageFits(w.value,x):x!==null&&abs(x-w.value)<=w.within+1e-9
const mean=list=>list.reduce((a,x)=>a+x,0)/list.length

/** The sections of a case that are looked at: a few that stand for the head, or all. */
export function sectionsFor({settings,edits,events},day,n=0){const v=valuesOf(settings),all=sectionsOf({...settings,ageDays:day},edits,events).filter(({h})=>!keptAt(v,h.box));return n?placesOf(all,n):all}

/** What a head says to the wishes on one day. @param {object[]} wants @param {object[]} rows - of its locs on that day @returns {{good:number,of:number,fits:boolean,spans:object}} good = locs that are right in everything that every loc has to be; spans = by name [least, mean, most] */
export function judge(wants,rows){
 const spans=Object.fromEntries(wants.map(({key})=>{const x=rows.map(r=>r[key]).filter(x=>x!==null);return [key,x.length?[min(...x),mean(x),max(...x)]:[null,null,null]]}))
 const good=rows.filter(r=>wants.every(w=>!w.every||right(w,r[w.key]))).length
 return {good,of:rows.length,spans,fits:good===rows.length&&wants.every(w=>w.every||right(w,spans[w.key][1]))}
}

// ---- The person -----------------------------------------------------------------

const ofScalp=Object.fromEntries(scalpSettings.map(v=>[v.key,v])),thick={'scalp.hairWide':.12,'scalp.hairThin':.12}
/** The head with which a search begins, and how it changes when it is moved. */
function personOf({settings,locks,seed,even}){
 // A width for every loc asks for the same number of hairs in every loc, and for clean parts. Who locks the number of locs wants that many locs, so none of them is cut short.
 const tidy=s=>{if(locks.has('count')&&!locks.has(prefix+'area'))s[prefix+'area']=0;if(even&&!locks.has('pattern'))s.pattern=evenly;if(even&&!locks.has(prefix+'partStray'))s[prefix+'partStray']=0;return s},base=tidy(varied(settings,locks,specs,seed))
 const values=valuesOf(base),names=new Map(levers.map((l,i)=>[l.key,i])),at=levers.map(({key})=>leverOf(levers[names.get(key)],base[key])),tight=(key,x)=>{const {min:a,max:b,step}=ofScalp[key];return min(b,max(a,round(x/step)*step))}
 /** Value of a lever at a move, in the settings. */
 const moved=(key,m)=>!m?base[key]:key==='count'?min(800,max(6,2*round(base.count*exp(worn.spread*m)/2))):thick[key]?tight(key,base[key]*exp(thick[key]*m)):movedTo(key.slice(prefix.length),seed,values,m)
 const free=levers.map((l,i)=>!locks.has(l.key)&&base[l.key]!==undefined?i:-1).filter(i=>i>=0)
 return {base,free,at,
  /** How far a lever has come in its own scale, when it is moved. Steps of the sliders are left out, so that it is smooth. */
  way:(i,m)=>{const {key}=levers[i];return !m?0:key==='count'?worn.spread*m:thick[key]?thick[key]*m:leverOf(levers[i],moved(key,m))-at[i]},
  /** Settings of the moved person. */
  with(moves){
   const s=tidy({...base,...drawHair(settings,locks,seed,Object.fromEntries(Object.entries(moves).filter(([k])=>k.startsWith(prefix)).map(([k,m])=>[k.slice(prefix.length),m])))})
   for(const key of ['count',...Object.keys(thick)])if(moves[key])s[key]=moved(key,moves[key])
   if(s['scalp.hairThin']>s['scalp.hairWide'])s['scalp.hairThin']=s['scalp.hairWide'];return s
  },
 }
}

// ---- Straight lines -------------------------------------------------------------

const spreads=levers.map(l=>scales[l.key][1]),means=levers.map(l=>scales[l.key][0]),optionsFrom=levers.length,buds='days Budding'
/** Two ages of slopes.js and how far a day lies between them. */
function agesAt(list,day){let i=0;while(i<list.length-2&&day>list[i+1])i++;return [i,min(1,max(0,log(day/list[i])/log(list[i+1]/list[i])))]}
/** A line of slopes.js on a day. @returns {{mean:number,b:number[]}} b = change for one spread of each lever, then for the options of the choices */
function lineOf(name,day){
 if(name===buds)return {mean:lines[name][0],b:lines[name][2]}
 const list=name==='frizz'?frizzAges:ages,[i,f]=agesAt(list,day),[a,b]=[lines[`${name} ${list[i]}`],lines[`${name} ${list[i+1]}`]];return {mean:a[0]+f*(b[0]-a[0]),b:a[2].map((x,j)=>x+f*(b[2][j]-x))}
}
/** A person as the lines see it: every lever in spreads from the mean, every choice less its mean. Values that people do not have count like the farthest that they have. */
function columnsOf(at,s){
 const x=at.map((v,i)=>min(3,max(-3,(v-means[i])/spreads[i])));let j=optionsFrom;for(const {key,options} of choices)for(let q=1;q<options;q++,j++)x[j]=(s[key]===q?1:0)-middles[j];return x
}
const dot=(b,x)=>{let s=0;for(let i=0;i<b.length;i++)s+=b[i]*x[i];return s}

/** What a stage asks of the numbers behind it (see `rules` in stages.js), in the scale of `straight`: {name, sign, goal}, sign = 1 for at least and -1 for at most. Coming from above it ends where the next stage begins. */
function partsOf(stage,day){
 const at=(name,sign,x)=>({name,sign,goal:straight[name](x)}),{teen,mature,end,rooted}=rules
 return [[{name:buds,sign:1,goal:log(day)}],[{name:buds,sign:-1,goal:log(day)},at('half',-1,teen)],[at('half',1,teen),at('locked',-1,mature)],[at('half',1,teen),at('locked',1,mature),at('coil',-1,end.order)],[at('half',1,teen),at('locked',1,mature),at('coil',-1,end.order),at('firm',1,rooted.share)]][stage]
}
/** How far the slowest of n locs lies behind their mean [standard deviations], for a bell. @equation sqrt(2 ln n) - (ln ln n + ln 4 pi)/(2 sqrt(2 ln n)) */
const farthestOf=n=>{if(n<2)return 0;const a=sqrt(2*log(n));return n<4?.85:a-(log(log(n))+2.531)/(2*a)}

/** The smallest move that brings every line to its goal.
 * @param {object} person @param {{b:number[],short:number,least?:boolean}[]} asks - slopes; how much is missing at no move; `least` = more than that is as good
 * @equation least |m|^2 with b x(m) = short. Again and again m = J'(J J')^-1 (short - b x(m) + J m), with J = b dx/dm, because x bends; what is at its farthest stays there. A goal with `least` counts only while it is not met without it
 * @returns {{moves:number[],size:number,left:number[]}} moves of the free levers [standard deviations], their length, and what is still missing */
export function leastMove(person,asks){
 const {free,way}=person,n=free.length,part=asks.map(({b})=>free.map(i=>b[i]/spreads[i])),x=m=>free.map((i,q)=>way(i,m[q])),gives=(k,x)=>dot(part[k],x)
 /** The move for some of the goals. `pull` = how hard each of them pulls; a one-sided goal that would push back is not needed. */
 const solve=use=>{
  let m=new Float64Array(n),pull=[]
  if(use.length)for(let turn=0;turn<12;turn++){
   const now=x(m),step=free.map((i,q)=>{const a=max(-farthest.one,m[q]-.05),b=min(farthest.one,m[q]+.05);return (way(i,b)-way(i,a))/(b-a)}),J=use.map(k=>part[k].map((v,q)=>v*step[q])),held=new Uint8Array(n);let next
   for(let again=0;again<4;again++){
    const need=use.map((k,a)=>{let s=asks[k].short-gives(k,now);for(let q=0;q<n;q++)s+=J[a][q]*(held[q]?m[q]-next[q]:m[q]);return s})
    const A=use.map((_,a)=>use.map((_,b)=>{let s=a===b?1e-9:0;for(let q=0;q<n;q++)if(!held[q])s+=J[a][q]*J[b][q];return s})),to=new Float64Array(n);pull=solved(A,need);let more=false
    for(let q=0;q<n;q++){if(held[q]){to[q]=next[q];continue}let s=0;for(let a=0;a<use.length;a++)s+=J[a][q]*pull[a];if(abs(s)>farthest.one){s=Math.sign(s)*farthest.one;held[q]=1;more=true}to[q]=s}
    next=to;if(!more)break
   }
   let moved=0;m=m.map((v,q)=>{const d=(turn<2?1:.7)*(next[q]-v);moved+=d*d;return v+d});if(moved<1e-10)break
  }
  return {m,pull}
 }
 const missing=m=>{const now=x(m);return asks.map(({short,least},k)=>{const d=short-gives(k,now);return least?max(0,d):d})}
 let use=asks.map((a,k)=>a.least?-1:k).filter(k=>k>=0),{m,pull}=solve(use),left=missing(m)
 for(let turn=0;turn<8;turn++){
  let worst=-1;asks.forEach((a,k)=>{if(a.least&&!use.includes(k)&&left[k]>1e-6&&(worst<0||left[k]>left[worst]))worst=k});const idle=use.findIndex((k,a)=>asks[k].least&&pull[a]<-1e-9)
  if(idle>=0)use=use.filter((_,a)=>a!==idle);else if(worst>=0)use=[...use,worst];else break
  ({m,pull}=solve(use));left=missing(m)
 }
 return {moves:[...m],size:sqrt(dot(m,m)),left}
}
/** A few equations with as many unknowns. */
function solved(A,g){const n=g.length,M=A.map((r,i)=>[...r,g[i]]);for(let i=0;i<n;i++){let p=i;for(let k=i+1;k<n;k++)if(abs(M[k][i])>abs(M[p][i]))p=k;[M[i],M[p]]=[M[p],M[i]];for(let k=i+1;k<n;k++){const f=M[k][i]/M[i][i];for(let j=i;j<=n;j++)M[k][j]-=f*M[i][j]}}const y=Array(n);for(let i=n-1;i>=0;i--){let s=M[i][n];for(let j=i+1;j<n;j++)s-=M[i][j]*y[j];y[i]=s/M[i][i]}return y}


// ---- The search -----------------------------------------------------------------

/** Days on which the whole head is retwisted, by habit or because somebody asked for it. */
function retwistDays(h,s,until){
 const asked=(h.care??[]).filter(e=>(e.kind==='retwist'||e.kind==='interlock')&&e.head&&e.day<=until).map(e=>e.day)
 return [...grownTo(h,{...s,ageDays:0}).loc.life.before(until,true).retwists.map(d=>d+1).filter(d=>!asked.includes(d)),...asked].sort((a,b)=>a-b)
}
/** On which days can a head be read so that its last retwist lies `wait` days back, and what has to be done for that? A retwist is set where this person has none, and the habit ends with it. @returns {{events:object[],days:number[]}} */
function calendar({settings:s,events,day,days,wait,free}){
 if(wait===undefined)return {events,days:free?days:[day]}
 const until=free?max(...days,day):day,{h}=sectionsOf({...s,ageDays:until},{},events)[0],all=retwistDays(h,s,until+400),last=all.filter(d=>d<=day-wait).at(-1)
 const number=max(0,...events.map(e=>e.id))+1,v=valuesOf(s),end=d=>({id:number,kind:'habits',day:d+1,washEvery:min(3650,max(1,v.washEvery)),retwistEvery:0,retwistBy:v.retwistBy,nightCover:v.nightCover,separateBy:v.separateBy}),twist=d=>({id:number+1,kind:'retwist',day:d,where:{}})
 if(free){
  const good=all.filter((d,i)=>d+wait<(all[i+1]??Infinity)).map(d=>d+wait).filter(d=>d<=until);if(good.some(d=>abs(log(d/day))<.25))return {events,days:good}
  const d=last??all[0]??max(1,day-wait);return {events:[...events,...(all.includes(d)?[]:[twist(d)]),end(d)],days:[d+wait]}
 }
 const d=day-wait;if(d<1)return {events,days:[day]}
 return {events:[...events,...(all.includes(d)?[]:[twist(d)]),...(all.some(x=>x>d&&x<=day)?[end(d)]:[])],days:[day]}
}
/** Days from a to b, each a little later than the one before by a part of itself. */
const scan=(a,b,part)=>{const out=[];for(let d=a;d<b;d=max(d+(a<30?2:7),round(d*part)))out.push(d);out.push(b);return out}

/** Looks for a head with the results that are wanted.
 * @param {object} o
 * @param {object} o.settings - settings of the case; those that are locked stay @param {Set<string>} [o.locks] - their names, `ageDays` among them when the day has to stay
 * @param {object} o.wants - results by name, see `results`: {value, within?, every?} @param {number} o.seed - number of the head with which it begins
 * @param {object[]} [o.events] - what is done on certain days, see events.js
 * @param {(a:{settings:object,edits:object,events:object[]},days:number[],o:{few?:number,ids?:string[],frizz?:boolean})=>Promise<{id:string,rows:object[]}[]>} o.grow - grows locs of a case, a few that stand for the head, some by name or all, and reads them on these days (`readLoc` in summary.js)
 * @param {(o:object)=>void} [o.onRound] - after every round: {step: 'few', 'year', 'slow' or 'head', round, day, good, of, spans, size} @param {()=>boolean} [o.stopped] - asked before every round
 * @returns {Promise<object|null>} null when it was stopped. Else the nearest head: {settings, edits, events, day, good, of, fits, spans, rows; moves = how far the person was moved, by name [standard deviations]; size = all of them together; rounds = {few, year, slow, head}} */
export async function findHead({settings,locks=new Set(),wants:asked,seed,events=[],grow,onRound=()=>{},stopped=()=>false}){
 const wants=wanted(asked),of=key=>wants.find(w=>w.key===key),stage=of('stage'),since=of('since'),frizz=!!of('frizz'),same=!!of('width')?.every,free=!locks.has('ageDays'),[from,to]=stage?.value<2?[stage.value?10:1,span[1]]:span
 // The day is drawn like every other value, and moving it costs as much.
 const place=day=>bellAt(min(1-1e-4,max(1e-4,log(day/from)/log(to/from)))),drawnDay=seed=>free?round(from*exp(log(to/from)*draw(seed,P.person,nameNumber('ageDays')))):settings.ageDays
 const equal=wants.filter(w=>result[w.key].line).map(w=>({name:w.key,goal:straight[w.key](w.value),want:w})),partsAt=day=>stage?partsOf(stage.value,day):[],names=[...new Set([...equal.map(e=>e.name),...partsAt(100).map(p=>p.name)])],sloped=names.length>0
 /** Typical spread between the locs of a head. */
 const typical=(name,day)=>{if(name===buds)return .5;if(!apart[name])return 0;const [i,f]=agesAt(ages,day);return apart[name][i]+f*(apart[name][i+1]-apart[name][i])}

 // ---- Out of the crowd
 const begin=seed=>personOf({settings,locks,seed,even:same}),days0=free?scan(from,to,1.3):[settings.ageDays]
 const grid=days0.map(day=>{
  const use=[...equal.map(e=>({...e,sign:0})),...partsAt(day)].map(a=>({...a,line:lineOf(a.name,day),gap:a.sign&&stage.every?farthestOf(settings.count)*typical(a.name,day):0}));return {day,use}
 })
 /** How unusual would this person have to be, by the lines alone? */
 const nearness=(person,z0)=>{
  const x=columnsOf(person.at,person.base);let least=Infinity
  for(const {day,use} of grid){
   const asks=[];for(const {line,goal,sign,gap} of use){const short=sign?sign*(goal-line.mean-dot(line.b,x))+gap:goal-line.mean-dot(line.b,x);if(!sign||short>0)asks.push({short,b:sign?line.b.map(v=>sign*v):line.b})}
   let size=0;if(asks.length){const G=asks.map(a=>asks.map(c=>{let s=a===c?1e-6:0;for(const i of person.free)s+=a.b[i]*c.b[i];return s})),y=solved(G,asks.map(a=>a.short));size=max(0,y.reduce((s,v,k)=>s+v*asks[k].short,0))}
   least=min(least,size+(free?(place(day)-z0)**2:0))
  }
  return least
 }
 let person=begin(seed),number=seed
 if(sloped){
  const people=[];for(let i=0;i<crowd;i++){const n=i?1+floor(4294967294*draw(seed,P.person,nameNumber('crowd'),i)):seed;if(i&&keptAside(n))continue;const p=i?begin(n):person;people.push({n,p,size:nearness(p,place(drawnDay(n)))})}
  const best=min(...people.map(p=>p.size)),chance=people.map(p=>exp(-(p.size-best)/2));let left=draw(seed,P.person,nameNumber('pick'))*chance.reduce((a,x)=>a+x,0),i=0;while(i<people.length-1&&left>=chance[i])left-=chance[i++]
  ;({p:person,n:number}=people[i])
 }
 const even=person.base.pattern===evenly,z0=free?place(drawnDay(number)):0,strange=day=>free?(place(day)-z0)**2:0,own=columnsOf(person.at,person.base)

 // ---- What is known about this person: the lines, corrected by what has grown
 const off={},gap={},count={few:0,year:0,slow:0,head:0},shiftOf=(b,x)=>{let s=0;person.free.forEach((i,q)=>{s+=b[i]/spreads[i]*x[q]});return s},wayOf=moves=>person.free.map((i,q)=>person.way(i,moves[q]))
 const asksAt=day=>[...equal.map(e=>({...e,sign:0})),...partsAt(day)].map(({name,goal,sign,want})=>{
  const line=lineOf(name,day),now=line.mean+dot(line.b,own)+(off[name]??0);if(!sign)return {name,want,b:line.b,short:goal-now}
  // All locs have to get there, so what counts is the slowest of them, and a hair's breadth more.
  const behind=stage.every?(sign>0?gap[name]?.low:gap[name]?.high)??farthestOf(settings.count)*typical(name,day):0;return {name,b:line.b.map(v=>sign*v),short:sign*(goal-now)+behind+.03,least:true}
 })
 /** The cheapest move for a day, and what it costs: how seldom such a person is, how seldom the day, and above all what is still missing. */
 const costOf=day=>{const move=leastMove(person,asksAt(day)),missing=move.left.reduce((s,d)=>s+abs(d),0);return {...move,day,cost:move.size**2+strange(day)+400*missing+100*max(0,move.size-farthest.all)}}
 const cheapest=days=>days.map(costOf).reduce((a,b)=>b.cost<a.cost?b:a),within=m=>m.size>farthest.all?m.moves.map(x=>x*farthest.all/m.size):m.moves
 const named=moves=>Object.fromEntries(person.free.map((i,q)=>[levers[i].key,moves[q]]).filter(([,m])=>abs(m)>1e-4)),sizeOf=moves=>sqrt([...moves,...Object.values(person.fixed??{})].reduce((s,x)=>s+x*x,0))
 const rowsAt=(list,day)=>list.map(x=>({id:x.id,...x.rows.find(r=>r.day===day)}))
 /** A result of every loc in the scale of its line. First bud: the day from which on a loc stayed at least at that stage; later than the last day when it had none. */
 const valuesAt=(list,name,day)=>{
  if(name!==buds)return list.map(l=>l.rows.find(r=>r.day===day)[name]).filter(x=>x!==null&&(name!=='frizz'||x>0)).map(straight[name])
  return list.map(({rows})=>{let i=rows.length;while(i&&rows[i-1].stage>=1)i--;return log(i<rows.length?rows[i].day:1.3*rows.at(-1).day)})
 }
 /** Takes what has grown as the truth about this person: how far the lines are off, and how far the slowest loc is behind. @param {object} [o] - whole: it is the whole head; aside = more locs, slow ones, which say nothing about the mean; bias = how far the mean of the head lies beside the mean of these locs */
 const learn=(list,moves,day,{whole=false,aside=[],bias={}}={})=>{
  const x=wayOf(moves)
  for(const name of names){
   const got=valuesAt(list,name,day);if(!got.length)continue
   const line=lineOf(name,day),m=mean(got)+(bias[name]??0),every=[...got,...valuesAt(aside,name,day)],low=m-min(...every),high=max(...every)-m
   off[name]=m-line.mean-dot(line.b,own)-shiftOf(line.b,x)
   if(whole||aside.length)gap[name]={low,high};else{const n=got.length,own=got.reduce((s,v)=>s+(v-mean(got))**2,0),d=farthestOf(settings.count)*sqrt((own+3*typical(name,day)**2)/(n+2));gap[name]={low:max(low,d),high:max(high,d)}}
  }
 }
 /** Is the head right with these moves on this day, as far as is known? `part` = how much of what is allowed the mean may use up. */
 const isRight=(moves,day,part)=>{const x=wayOf(moves);return asksAt(day).every(a=>{const d=a.short-shiftOf(a.b,x);if(a.least)return d<=.031;const {value,within}=a.want,f=straight[a.name];return d<=f(value)-f(value-part*within)+1e-9&&-d<=f(value+part*within)-f(value)+1e-9})}
 const closer=w=>({...w,every:w.key==='stage'||w.key==='since'?w.every:false}),looks=wants.map(closer)

 // ---- A few locs
 let first=free?cheapest([...new Set([...scan(from,to,1.17),drawnDay(number)])]):costOf(settings.ageDays),moves=within(first),day=first.day,edits={}
 const settingsAt=m=>{const s=person.with({...person.fixed,...named(m)});return person.fixed?{...s,count:person.fixedCount}:s}
 /** Grows some locs with a person and reads them until about a day. */
 const readings=(s,day,long)=>{const plan=calendar({settings:s,events,day,days:scan(min(from<30?from:60,day),round(long),1.06),wait:since?.value,free}),last=max(...plan.days);return {...plan,read:[...new Set([...(stage?scan(min(from<30?from:60,last),last,1.06):[]),...plan.days])].sort((a,b)=>a-b)}}
 /** Of all days on which these locs were read: one that is right, or the one from which it costs least to go on. */
 const choose=(list,moves,plan,o)=>{
  let right=null,next=null;const all=plan.days.filter(d=>!free||d>=from||d===plan.days.at(-1)),use=all.filter((_,i)=>all.length<=24||i%ceil(all.length/24)===0||i===all.length-1)
  for(const d of use){learn(list,moves,d,o);if(isRight(moves,d,.5)){if(!right||strange(d)<strange(right.d))right={d,off:{...off},gap:{...gap}};continue}if(!right){const c=costOf(d);if(!next||c.cost<next.c.cost)next={c,d,off:{...off},gap:{...gap}}}}
  const take=right??next;Object.assign(off,take.off);Object.assign(gap,take.gap);return {right,next}
 }
 const tell=(step,d,rows)=>onRound({step,round:count[step],day:d,...judge(looks,rows),size:sizeOf(moves)})
 for(let turn=1;turn<=6&&sloped;turn++){
  if(stopped())return null
  const s=settingsAt(moves),plan=readings(s,day,min(to,(turn===1?1.3:1.15)*day)),list=await grow({settings:s,edits,events:plan.events},plan.read,{few,frizz});if(stopped())return null
  count.few++;const {right,next}=choose(list,moves,plan);tell('few',(right??next).d,rowsAt(list,(right??next).d));if(right){day=right.d;break}
  // Too young on every day that was read: a later day may cost less than another person.
  let goal=next.c;if(free&&stage&&!since){const c=cheapest(scan(from,to,1.1));if(c.cost<goal.cost)goal=c}
  const goes=within(goal),stays=sqrt(goes.reduce((s,x,q)=>s+(x-moves[q])**2,0))<.02&&abs(log(goal.day/day))<.01;moves=goes;day=goal.day;if(stays)break
 }

 // ---- The whole head after one year
 // The number of locs stays from here on, so that a name goes on meaning the same loc.
 const at=person.free.findIndex(i=>levers[i].key==='count');person.fixedCount=settingsAt(moves).count;person.fixed={};if(at>=0){person.fixed={[levers[person.free[at]].key]:moves[at]};person.free.splice(at,1);moves=moves.filter((_,q)=>q!==at)}
 /** Gives every loc as much hair around it as its width asks for. Only as much as there is: the mean does not change. */
 const share=rows=>{const w=of('width').value,raw=rows.map(r=>[r.id,(edits[r.id]?.share??1)*(w/r.width)**2]),m=mean(raw.map(([,x])=>x));edits=Object.fromEntries(raw.map(([id,x])=>[id,{share:Number(min(4,max(.25,x/m)).toFixed(4))}]))}
 let slowest=[],bias={}
 if(day>=2*early&&(same&&even||stage?.every)&&sloped){
  if(stopped())return null
  const s=settingsAt(moves),list=await grow({settings:s,edits,events:events.filter(e=>e.day<=early)},[early],{});if(stopped())return null
  count.year++;const rows=rowsAt(list,early);tell('year',early,rows)
  const some=new Set(sectionsFor({settings:s,edits,events:[]},0,few).map(({h})=>h.id));for(const name of names)if(name!==buds&&name!=='frizz')bias[name]=mean(valuesAt(list,name,early))-mean(valuesAt(list.filter(l=>some.has(l.id)),name,early))
  if(same&&even){share(rows);bias.width=0}
  // How far behind, added up over everything that the stage asks for.
  const behind=new Map(list.map(l=>[l.id,0]));for(const {name,sign} of partsAt(day)){if(name===buds)continue;const got=valuesAt(list,name,early),m=mean(got),d=max(1e-6,sqrt(mean(got.map(v=>(v-m)**2))));list.forEach((l,i)=>behind.set(l.id,behind.get(l.id)+max(0,sign*(m-got[i])/d)))}
  slowest=[...behind].filter(([id])=>!some.has(id)).sort((a,b)=>b[1]-a[1]).slice(0,slow).map(([id])=>id)
  for(let turn=1;turn<=4;turn++){
   if(stopped())return null
   const s=settingsAt(moves),plan=readings(s,day,min(to,1.15*day)),a={settings:s,edits,events:plan.events},[list,aside]=[await grow(a,plan.read,{few,frizz}),slowest.length&&stage?.every?await grow(a,plan.read,{ids:slowest}):[]];if(stopped())return null
   count.slow++;const {right,next}=choose(list,moves,plan,{aside,bias});tell('slow',(right??next).d,rowsAt([...list,...aside],(right??next).d));if(right){day=right.d;break}
   let goal=next.c;if(free&&stage&&!since){const c=cheapest(scan(from,to,1.1));if(c.cost<goal.cost)goal=c}
   const goes=within(goal),stays=sqrt(goes.reduce((s,x,q)=>s+(x-moves[q])**2,0))<.02&&abs(log(goal.day/day))<.01;moves=goes;day=goal.day;if(stays)break
  }
 }

 // ---- The whole head on its day
 let best=null
 for(let turn=1;turn<=3;turn++){
  if(stopped())return null
  const s=settingsAt(moves),plan=calendar({settings:s,events,day,days:scan(max(1,round(.85*day)),day,1.05),wait:since?.value,free}),a={settings:s,edits,events:plan.events};let days=plan.days.filter(d=>d<=1.02*day);if(!days.length)days=[plan.days[0]]
  const list=await grow(a,days,{frizz});if(stopped())return null
  count.head++;let last=days.at(-1)
  // Some are not there yet, and the day is free: they grow on until they are. Then all others follow to that day.
  if(free&&stage?.value>=3&&stage.every){
   const young=()=>list.filter(l=>l.rows.at(-1).stage<stage.value).map(l=>l.id);let far=last
   for(let step=0;step<8&&far<to&&young().length&&young().length<list.length/2;step++){
    const more=min(to,round(1.07*far)),later=calendar({settings:s,events,day:more,days:[more],wait:since?.value,free}),e=later.days.reduce((x,y)=>abs(log(y/more))<abs(log(x/more))?y:x);if(e<=far||JSON.stringify(later.events)!==JSON.stringify(plan.events))break
    for(const g of await grow(a,[e],{ids:young(),frizz}))list.find(l=>l.id===g.id).rows.push(...g.rows);far=e;if(stopped())return null
   }
   if(far>last&&!young().length){const late=list.filter(l=>l.rows.at(-1).day<far).map(l=>l.id);if(late.length)for(const g of await grow(a,[far],{ids:late,frizz}))list.find(l=>l.id===g.id).rows.push(...g.rows);if(stopped())return null;last=far;days.push(far)}
  }
  // Of all days that were read the one on which most locs are right, and of those the one that is the least far from the day that was drawn.
  const beside=rows=>wants.reduce((x,w)=>{if(w.key==='stage')return x;if(w.every)return x+mean(rows.map(r=>r[w.key]===null?9:max(0,abs(r[w.key]-w.value)/max(1e-6,w.within)-1)));const m=mean(rows.map(r=>r[w.key]??0));return x+max(0,abs(m-w.value)/max(1e-6,w.within)-1)},0)
  const read=days.map(d=>{const rows=rowsAt(list,d);return {d,rows,now:judge(wants,rows),far:beside(rows),strange:strange(d)}}),{d,rows,now,far}=read.reduce((x,y)=>{const better=(y.now.fits-x.now.fits)||(y.now.good-x.now.good)||(x.far-y.far)||(x.strange-y.strange);return better>0?y:x})
  const size=sizeOf(moves),head={settings:{...s,ageDays:d},edits,events:plan.events,day:d,rows,...now,far,moves:{...person.fixed,...named(moves)},size};if(!best||head.good>best.good||head.good===best.good&&far<best.far)best=head
  onRound({step:'head',round:turn,day:d,...now,size});if(now.fits||!sloped)break
  learn(list,moves,d,{whole:true});if(same&&even)share(rows);const goes=within(costOf(d)),stays=sqrt(goes.reduce((s,x,q)=>s+(x-moves[q])**2,0))<.02;day=d;moves=goes
  // Nothing more to gain: hair does not do it.
  if(stays&&!(same&&even&&isRight(moves,d,1)))break
 }
 return {...best,seed:number,rounds:count,wants}
}

/** Settings of a case on the last of some days, and its sections with what is done to them until then. */
const lotOf=(a,days,{few=0,ids})=>({s:{...a.settings,ageDays:days.at(-1)},all:sectionsFor(a,days.at(-1),few).map(({h},place)=>({h,place})).filter(({h})=>!ids||ids.includes(h.id))})
/** A `grow` that does it here, one loc after the other. */
export async function growHere(a,days,{frizz=false,...o}={}){
 const {s,all}=lotOf(a,days,o),block=frizz?await insideFor(valuesOf(s)):null;keepAtMost(max(24,all.length+8,kept));kept=max(kept,all.length+8)
 return all.map(({h})=>({id:h.id,rows:readLoc(h,s,days,{frizz,block})}))
}
let kept=0
/** A `grow` that spreads the locs over several workers. Each loc of a case goes to the same hand every time, and is still there when it has to grow on.
 * @param {((message:object)=>Promise<object>)[]} hands - each sends a message to its `helper` in crew.js @param {()=>boolean} [stopped] - asked between two locs. Then the rest stays out, and the search has to ask too */
export const growWith=(hands,stopped=()=>false)=>async(a,days,{frizz=false,...o}={})=>{
 const {s,all}=lotOf(a,days,o),out=[],n=hands.length,room=ceil(sectionsFor(a,0).length/n)+8
 await Promise.all(hands.map(async(hand,i)=>{for(const {h,place} of all)if(place%n===i){if(stopped())return;out[place]=await hand({settings:s,read:h,days,frizz,room})}}));return out.filter(Boolean)
}
