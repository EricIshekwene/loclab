// The sections of a case in the growth engine: from the holes of the scalp to the hairs of the loc on this day.
//
// A case uses it when `hair.on` is set. Then nothing about a loc is chosen any more except how it was started: its length, its
// width and every hair of it follow from the days that have passed (loc.js), and the old settings for length, thickness and loose
// hair have no effect. The motion engine still bends the loc and lets it hang; it gets its length and width from here.
//
//   on(settings)                       is the case grown?
//   holesIn(h, settings)               how many hair holes the section has; `holesAt` = each of them with its root
//   grownTo(h, settings)               the loc on the day of the case
//   guideFor(h, settings)              its length and half widths, for the motion engine
//   nameOf(h, settings)                everything that decides what a loc is on that day; `isTold`, `tell` = guides somebody else has made
//   growOn(h, settings, count, day)    a part of the way to that day; `handOver`, `takeOver` = a grown loc on its way to another worker
//   hairsAlong(h, settings, {block}, take)   every hair in head axes [mm], along the guide `h.line` as it hangs now
//   livesOf(h, settings)               what every hole does on any day, for the scalp
//   countedBy(settings)                what the numbers of the holes depend on
//
// What was done to a loc on certain days comes with its section or guide as `h.care` (care.js); without it only the habits count.
// Where the head was parted anew on some day, it also brings `h.was`: the locs that this one was made of (parting.js). They are grown up
// to that day first. `h.near` = its neighbours then.
import {adjacent,evenly,gridKey,partition} from '../grid.js'
import {scalpBase,scalpOf} from '../scalp/settings.js'
import {countHoles,holeRecords,unitField,unitsInside} from '../scalp/follicle.js'
import {countedBy,headOf} from './holes.js'
import {keptAt,keptShort} from './areas.js'
import {Schedule} from './care.js'
import {Clock,phases} from './clock.js'
import {lasting} from './events.js'
import {Life} from './life.js'
import {laws} from './laws.js'
import {Loc,startsOf} from './loc.js'
import {holesOf,speedsOf} from './loose.js'
import {sortedTo} from './newparts.js'
import {regroup} from './regroup.js'
import {fixedIn} from './root-hairs.js'
import {opensTo,plotOf,slide,tools} from './roots.js'
import {rootKeys,valuesOf} from './settings.js'
import {guideOf,hairsOf,runs,shapeOf} from './shape.js'
import {across,cross} from './vectors.js'
import {bent} from './way.js'
const {PI,abs,ceil,floor,hypot,max,min,round,sqrt}=Math

export {countedBy} from './holes.js'
/** Bending stiffness of the mean hair of a case, about its flat side, when it is dry [N mm2]. @equation E pi/4 a b^3, a and b = half of its width and of its thickness */
export const bendOf=s=>{const {hairModulus:E,hairWide:w,hairThin:t}=scalpOf(s);return 1000*E*PI/4*(w/2000)*(t/2000)**3}
/** One dry hair of this head, as the stiffness of a loc needs it, see `guideOf` in shape.js. */
const hairOf=s=>({bend:bendOf(s),modulus:1000*scalpOf(s).hairModulus})
/** How well a tangle of this hair stands up to a squeeze, against one of usual hair. What presses on a wad of fibres bends them between the places where they touch, and a hair bends about its flat side.
 * @equation pressure = K E packing^3 for round fibres, with E x I / (section / 2 pi)^2 in the place of E for others, so E thickness / width @source van Wyk 1946 (04-FEL-025); that it holds for flat hairs in the same way is derived */
const firmOf=s=>{const {hairModulus:E,hairWide:w,hairThin:t}=scalpOf(s);return E*t/w/(ordinary.hairModulus*ordinary.hairThin/ordinary.hairWide)},ordinary=scalpOf(scalpBase)
/** How wet the hair of a case is today: 0 = dry, 1 = soaked. */
export const dampOf=s=>scalpOf(s).wetness
/** Is this a case of the growth engine? */
export const on=s=>s['hair.on']===true
/** Day of the case. */
export const dayOf=s=>s.ageDays??0
/** Longest piece of a guide between two joints of the motion engine, against its half width [mm]. @source sim-engine.js */
const jointMm=r=>min(5,max(3.5,1.35*r))
/** Most joints of one loc in the motion engine. @source sim-engine.js; a loc of more than 1.7 m gets longer pieces, not fewer hairs */
const mostJoints=480

/** Every hole in a piece of scalp of this head, those with a hair and those that are empty at the moment, with the root of each. A section, the square of scalp and the scalp under a loc all take their holes from here, so one hole is the same in all of them.
 * @param {number[]} box - middle and size of the piece: u, v, width, height [rad] @param {object} s - settings of the case
 * @param {{day?:number,phaseOf?:Function,refine?:boolean}} [more] - see `holeRecords` in lab/scalp/follicle.js
 */
export const holesAt=(box,s,more={})=>holeRecords({slot:{box},...headOf(s),...more})
/** Which holes of this head stand on a piece of scalp? A group of hairs belongs to the piece in which its middle lies, also where one of its hairs stands beyond the border. @returns {(hole:number)=>boolean} */
function standOn(box,s){const {settings,width,depth,seed}=headOf(s),groups=new Set(unitsInside(unitField({seed,unitDensity:settings.unitDensity,width,depth}),box));return hole=>groups.has(floor(hole/64))}
/** How many holes a section has: `count` of `holesAt`. To count them takes as long as half of a search, so every number is kept that was counted here or came with a guide. */
export function holesIn(h,s){const key=placeOn(h,s);let n=counts.get(key);if(n===undefined){n=countHoles({box:h.box,...headOf(s)});know(key,n)}return n}
const counts=new Map(),mostCounts=5400,know=(key,n)=>{while(counts.size>=mostCounts)counts.delete(counts.keys().next().value);counts.set(key,n)}
/** A piece of scalp of one head, as a text. */
const placeOn=(h,s)=>JSON.stringify([s.seed,countedBy(s),h.box])


/** Half width that a loc of so many hairs has where a hand has just gathered and twisted it [mm]; only used to say how far the hairs of a section run over the scalp before they stand up. @equation r^2 = hairs x section x 1.5 mm hair per mm of loc / `packCoil` / pi */
const usualHalf=(count,section)=>sqrt(count*section*1.5/laws.packCoil/PI)
/** Share of the way to the middle that hair runs flat on the scalp: all of it where the hair is gathered again and again, a third where nobody ever does. @source assumption, read off photos of retwisted and of freeform locs */
const pulled=v=>v.start===5&&!v.retwistEvery?.3:1

const lives=new Map(),kept=new Map()
const lifeOf=(seed,v,care)=>{const own=care.filter(e=>e.head),key=seed+JSON.stringify([v,own]);if(!lives.has(key)){while(lives.size>=8)lives.delete(lives.keys().next().value);lives.set(key,new Life({seed,values:v,care:own}))}return lives.get(key)}

const keyOf=(h,s)=>JSON.stringify([s.seed,h.id,h.box,h.p,h.n,s.width,s.depth,s.count,s.pattern,refined(s),valuesOf(s),rootKeys.map(key=>s[key]),...(h.was?[h.was.key]:s.pattern===evenly&&h.near?[h.near.map(x=>x.box)]:[])]),refined=s=>!!(s.coherentRoots&&s.wearDays>0)
/** How many sections are kept with their holes, their locs and the marks of these: 2 to 4 MB each. */
let room=300
/** Keeps fewer or more sections from now on, for a worker that knows how many it works on. */
export function keepAtMost(n){room=max(2,n);while(kept.size>room)kept.delete(kept.keys().next().value)}
/** Everything about a section that does not change with the days: its holes, flat axes on the skin, and its loc on the day on which it begins. That is day 0, or a later one when it was made of other locs: then `first` is null. The last few hundred are kept.
 * @param {number} [expected] - number of its holes, where somebody has counted them already: a check that both mean the same hairs
 */
export function sectionOf(h,s,expected){
 const key=keyOf(h,s);let S=kept.get(key)
 if(S){kept.delete(key);kept.set(key,S);return S}
 S={...layOut(h,s,expected),first:null,begun:null,locs:[],marks:[],loc:null,shape:null};if(!h.was)S.first=new Loc(S.given)
 while(kept.size>=room)kept.delete(kept.keys().next().value);kept.set(key,S);return S
}
/** Holes of a section, its axes, and all that `new Loc` asks for about it. */
function layOut(h,s,expected){
 const person=valuesOf(s),short=keptAt(person,h.box),v=short?keptShort(person,short):person,scalp=scalpOf(s),fine=refined(s)
 const records=holesAt(h.box,s,{refine:fine}),{count}=records;if(expected!==undefined&&expected!==count||!count)throw RangeError(`${h.id} has ${count} holes, not ${expected}`)
 know(placeOn(h,s),count)
 const n=h.n,a=across([1,0,0],n)??across([0,1,0],n),b=cross(n,a),at=new Float64Array(2*count),rise=new Float64Array(count)
 for(let k=0;k<count;k++){let x=0,y=0,z=0;for(let c=0;c<3;c++){const d=records.position[3*k+c]-h.p[c];x+=d*a[c];y+=d*b[c];z+=d*n[c]}at[2*k]=x;at[2*k+1]=y;rise[k]=z}
 let area=0;for(let k=0;k<count;k++)area+=PI/4*records.wide[k]*records.thin[k]/1e6/count
 const given={seed:s.seed,id:number(h.id),values:v,count,who:holesOf(records),wide:records.wide,thin:records.thin,run:runs(at,count,usualHalf(count,area),pulled(v)),...speedsOf(records,scalp,v,s.seed),plot:plotOf(records,h.box,besideLocs(h,s)),stiff:bendOf(s)/slide.bend,firm:firmOf(s),normal:n,life:lifeOf(s.seed,v,[])}
 return {records,rows:records,given,at,axes:{side:a,along:b,out:n},dip:bowl(at,rise,count)}
}
/** Number of a section from its name (L01.06, R01.06 …), so that every loc has draws of its own on every parting. */
const number=id=>{let n=0;for(const c of id)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;return n}
/** Best fit of y = a f0 + b f1 + c f2 over all holes; null when the holes do not tell. */
function fit(count,f,y){
 const A=[[0,0,0],[0,0,0],[0,0,0]],r=[0,0,0];for(let k=0;k<count;k++){const g=f(k);for(let i=0;i<3;i++){r[i]+=g[i]*y(k);for(let j=0;j<3;j++)A[i][j]+=g[i]*g[j]}}
 const det=(m)=>m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]),D=det(A);if(!(abs(D)>1e-9))return null
 return [0,1,2].map(i=>det(A.map((row,j)=>row.map((x,q)=>q===i?r[j]:x)))/D)
}
/** Bend of the skin under a section: height over the flat plane = a x^2 + b x y + c y^2. */
const bowl=(at,rise,count)=>fit(count,k=>{const x=at[2*k],y=at[2*k+1];return [x*x,x*y,y*y]},k=>rise[k])??[0,0,0]

/** Sections that share a border with this one, see `adjacent` in lab/grid.js; none when the settings do not say how the head is parted. The parting of the last case is kept. */
let parted={key:'',all:[]}
function around(h,s){if(h.near)return h.near;if(!(s.count>0))return [];const key=gridKey(s);if(parted.key!==key)parted={key,all:partition(s)};return parted.all.filter(x=>adjacent(h,x))}
/** Those of them that are locs. Hair grows over to no section whose hair is kept short, and from none. */
function besideLocs(h,s){const v=valuesOf(s),all=around(h,s);return v.area?all.filter(x=>!keptAt(v,x.box)):all}

const none=Object.freeze([])
/** Goes on with a loc for which more was asked since. Only what is new on its present day has to be done now.
 * @returns {Loc|null} null when something before that day has changed, or when the new act takes the place of a habit that was done on that day already: then the loc starts again from day 0
 */
function goOn(loc,life,care){
 const day=loc.day,done=l=>l.filter(e=>e.day<=day),a=done(loc.care),b=done(care),more=b.slice(a.length),before=day>0?loc.life.on(day-1):null
 if(a.length>b.length||JSON.stringify(a)!==JSON.stringify(b.slice(0,a.length))||more.some(e=>e.day<day||e.kind==='sleep'||before?.washed&&e.kind==='wash'||before?.retwisted&&(e.kind==='retwist'||e.kind==='interlock')))return null
 const next=loc.with({life,care});for(const e of more)if(!lasting[e.kind])next.happen(e);return next
}
/** A section leaves a mark every 30 days, later every twentieth part of its age, when its loc goes on from that day. So the day of the last mark is always near, and no loc stands beside a copy of itself. It keeps so many marks at most, and so many bytes: `mostBytes`, or 1.25 times the newest one when that is more. */
const firstMarks=30,mostMarks=6,mostBytes=2.4e6,weight=({own,clock,off})=>[...own,...Object.values(clock)].reduce((sum,list)=>sum+(list.byteLength??0),off?weight(off.was):0)
const betweenMarks=day=>firstMarks*max(1,floor(day/20/firstMarks))
/** The next day on which a loc of this age leaves a mark. */
export const markAfter=day=>{const every=betweenMarks(day);return (floor(day/every)+1)*every}
/** Care up to a day as a text: two lists that agree so far lead to the same loc on that day. */
const pastOf=(care,day)=>{const list=care.filter(e=>e.day<=day);return list.length?JSON.stringify(list):''}
/** Takes marks away until few enough are left. The first to go is the one without which the days after it get least further away, for each byte that it takes. A day of an old loc is more work than one of a young loc, so the way from day a to day b counts as b² - a². */
function thin(S){
 const bytes=S.marks.map(m=>weight(m.state)),most=max(mostBytes,1.25*bytes.at(-1))
 while(S.marks.length>1&&(S.marks.length>mostMarks||bytes.reduce((a,b)=>a+b)>most)){
  let least=Infinity,at=0;S.marks.forEach(({day},i)=>{const before=S.marks[i-1]?.day??0,after=S.marks[i+1]?.day??1.6*day+30,loss=(after-day)*(day*day-before*before)/bytes[i];if(loss<least){least=loss;at=i}})
  S.marks.splice(at,1);bytes.splice(at,1)
 }
}
/** Grows a loc of a section to a day and leaves marks on the way: copies of itself, from which an earlier day or another past is near. */
function growTo(S,x,day){
 const {loc}=x;if(loc.day<day)x.shape=null
 while(loc.day<day){
  const from=loc.day;if(from>0&&from%betweenMarks(from)===0){S.marks=[...S.marks.filter(m=>m.day!==from),{day:from,past:pastOf(loc.care,from),state:loc.copy()}].sort((a,b)=>a.day-b.day);thin(S)}
  const to=min(day,markAfter(from));loc.to(to);if(loc.day!==to)break
 }
}
/** The loc of a section on `day`. One that is further already stays as it is, up to the day `most`.
 * A section keeps two locs, so that one can grow on while the other is still drawn. The way to the day begins at the nearest of them or at the nearest mark before it, and on day 0 when there is none.
 */
function locOn(h,s,count,day,most=day){
 const S=sectionOf(h,s,count),care=h.care??none,key=care.length?JSON.stringify(care):'',life=()=>lifeOf(s.seed,S.given.values,care);let x=null
 for(const y of S.locs)if(y.loc.day<=most&&(!x||y.loc.day>x.loc.day)){
  if(y.care===key)x=y;else{const loc=goOn(y.loc,life(),care);if(loc)x={loc,care:key,shape:null}}
 }
 for(const m of S.marks)if(m.day<=most&&m.day>(x?.loc.day??0)&&m.past===pastOf(care,m.day))x={loc:new Loc({...S.given,life:life(),care,state:m.state}),care:key,shape:null}
 x??={loc:h.was?begin(S,h,s,life(),care):new Loc({...S.given,life:life(),care,same:S.first}),care:key,shape:null}
 growTo(S,x,day);use(S,x);return S
}
/** A loc that was made of others, on the day on which that happened, with everything else that was done on it later that day. */
function begin(S,h,s,life,care){
 const {day,heard}=h.was;S.begun??=remade(S,h,s).copy();const loc=new Loc({...S.given,life,care,state:S.begun})
 for(const e of new Schedule(care.slice(heard)).on(day))loc.happen(e);return loc
}
/** What a loc was right after it was made of others, as plain lists: goes to `beginWith` in another worker. @param {boolean} [keep] - is it needed here as well? */
export function beginningOf(h,s,keep=true){const S=sectionOf(h,s),state=S.begun??=remade(S,h,s).copy();if(!keep)kept.delete(keyOf(h,s));return state}
/** Takes the beginning of a loc that was made somewhere else. */
export function beginWith(h,s,state){sectionOf(h,s).begun=state}
/** Is that known here already? */
export const hasBegun=(h,s)=>!h.was||!!kept.get(keyOf(h,s))?.begun
/** Makes the loc of a section out of those that were there before. All of them are grown up to that day, each with what was done to it until then. */
function remade(S,h,s){
 const {day,event:e,from,parts,heard}=h.was,old=from.map(p=>({loc:locOn(p,s,undefined,day).loc,id:p.id,box:p.box,near:p.near,to:p.to,body:true})),given=T=>({...T.given,life:old[0].loc.life,care:[]})
 if(old.some(p=>p.to))return sortedTo({given:given(S),box:h.box,near:besideLocs(h,s),parents:old,stands:box=>standOn(box,s),day,event:e,heard:h.care?.slice(0,heard)??none})
 if(!parts)return regroup({given:given(S),box:h.box,near:besideLocs(h,s),parents:old,takes:()=>true})
 // Two halves of one loc. Each gets the hairs of its own holes, and the hand pulls them apart as far as it gets. Both are needed to see how far that is. Hair without a hole in the old section goes with the half on whose side it lies.
 const [P]=old,sides=parts.map(x=>x.id===h.id?S:layOut({...x,was:h.was},s)),whose=sides.map(T=>new Set(T.given.who)),{over,cuts}=tools[e.tool],{holes,who,across,along,plot}=P.loc
 const near=k=>{const u=P.box[0]+across[k]*abs(P.box[2])/plot.width,v=P.box[1]+along[k]*P.box[3]/plot.depth,far=parts.map(({box:[p,q,w,l]})=>hypot(max(0,abs(u-p)-abs(w)/2),max(0,abs(v-q)-l/2)));return far[1]<far[0]?1:0}
 const halves=parts.map((x,i)=>regroup({given:given(sides[i]),box:x.box,near:x.near,parents:[{...P,body:!i}],takes:(j,p)=>{const k=p.holeOf(j);return k<holes?whose[i].has(who[k]):near(k)===i},keeps:k=>near(k)===i,split:true}))
 const hand={force:e.force,damp:e.damp,over,cuts},upTo=Math.min(e.upToMm||Infinity,opensTo(halves,parts.map(x=>x.id),hand))
 halves.forEach((l,i)=>l.part([parts[1-i].id],{...hand,force:Infinity,upTo,torn:true}));return halves[parts.findIndex(x=>x.id===h.id)]
}
function use(S,x){S.locs=[x,...S.locs.filter(y=>y!==x)].slice(0,2);S.loc=x.loc;S.shape=x.shape}
/** Places and roots for the hair that lies in a loc without a hole in its section (`noGuests` in lists.js), behind those of its holes. Such a hair is never drawn into the skin. Where it lies close to it, it begins over the hole nearest to it, and so it has the root of that hole, with its own thickness; `hole` = the one that it grew in on this head, or -1.
 * @equation place on the flat axes = a + b x + c y with its place x, y on the plan of the section, best fit to all holes
 */
const wider=new WeakMap()
function withGuests(S){
 const {guests:g,plan:{x,y}}=S.loc,{count}=S.records,n=g.count;if(!n)return S;let more=wider.get(g)
 if(!more){
  const [across,along]=[0,1].map(c=>fit(count,k=>[1,x[k],y[k]],k=>S.at[2*k+c])??[0,1-c,c]),at=new Float64Array(2*(count+n)),rows={...S.records};at.set(S.at)
  const near=Int32Array.from({length:n},(_,q)=>{let best=0,least=Infinity;for(let k=0;k<count;k++){const d=(x[k]-g.x[q])**2+(y[k]-g.y[q])**2;if(d<least){least=d;best=k}}return best})
  for(let q=0;q<n;q++){at[2*(count+q)]=across[0]+across[1]*g.x[q]+across[2]*g.y[q];at[2*(count+q)+1]=along[0]+along[1]*g.x[q]+along[2]*g.y[q]}
  for(const name in rows){const list=rows[name],each=list.length/count;if(!ArrayBuffer.isView(list))continue;const out=new list.constructor(each*(count+n));out.set(list);near.forEach((k,q)=>out.set(list.subarray(each*k,each*(k+1)),each*(count+q)));rows[name]=out}
  for(const [name,list] of [['wide',g.wide],['thin',g.thin],['hole',g.from]])rows[name].set(list,count);rows.count=count+n;wider.set(g,more={at,rows})
 }
 return {...S,...more}
}
/** The loc of a section on the day of the case, with its hairs laid. `records` = roots of its holes, `rows` = the same for every row of the loc, also those of hair without a hole here; `at` has as many. */
export function grownTo(h,s,count){const S=locOn(h,s,count,dayOf(s)),T=withGuests(S);S.shape=S.locs[0].shape??=shapeOf(S.loc,{at:T.at});return T===S?S:{...T,shape:S.shape}}
/** Goes a part of the way to the day of the case. What is further already stays where it is. Before the day on which a loc was made of others, those grow. @returns {number} the day the loc has reached */
export function growOn(h,s,count,day,most=dayOf(s)){
 const to=min(day,most);if(!h.was||to>=h.was.day)return locOn(h,s,count,to,most).loc.day
 for(const p of h.was.from)growOn(p,s,undefined,to,h.was.day);return to
}
/** Everything a loc is on the day of the case, as plain lists: goes to `takeOver` in another worker. */
export const handOver=(h,s,count)=>locOn(h,s,count,dayOf(s)).loc.state
/** Takes a loc that was grown somewhere else. Section, settings and day must be those it was handed over with. */
export function takeOver(h,s,count,state){
 const S=sectionOf(h,s,count),care=h.care??none;use(S,{loc:new Loc({...S.given,life:lifeOf(s.seed,S.given.values,care),care,state}),care:care.length?JSON.stringify(care):'',shape:null})
}
const named=['anagen','catagen','telogen','telogen','empty'],lifeAt=new WeakMap()
/** What the holes of a section do, for any day, with everything that was done to them up to that day. The guide of a loc tells what befell its holes (`_touched`); for a section without it the loc has to grow.
 * @param {object} h - section or guide with its `care` @param {object} s - settings @param {number} count - holes of the section
 * @returns {(k:number,day?:number)=>object} life of hole k on a day (that of the case when none is given), with the names of lab/follicles.js:
 *  generation = number of the hair, -1 while the hole has not had one yet; phase = anagen, catagen, telogen or empty; stage = the same as a number, see `phases`, with 3 for a hair that only waits to fall;
 *  activeMm = what this hair has grown since day 0 or since its birth [mm]; startMm = its length on day 0 [mm]; rate = its growth on that day [mm/day]
 */
export function livesOf(h,s,count){
 const known=lifeAt.get(h);if(known?.s===s&&known.count===count)return known.life
 const S=sectionOf(h,s,count),touched=(h._touched??touchedIn(locOn(h,s,count,dayOf(s)).loc)).flatMap(([,list])=>list),{seed,values,who,area,thick,time}=S.given,today=dayOf(s);count=S.records.count
 const clock=new Clock({seed,values,count,who:who.subarray(0,count),area,thick,time,touched}),first=startsOf(S.given,clock)
 const life=(k,day=today)=>{
  const c=clock.day===day?clock:clock.to(day),g=c.growth,stage=c.phase(k),speed=c.speed[k],made=c.generation[k]<0?0:speed*max(0,g.at(min(day,c.stops[k]))-g.at(max(0,c.born[k])))
  return {generation:c.generation[k],phase:named[stage],stage,activeMm:stage===phases.empty?0:made,startMm:first[k],rate:stage===phases.growing?speed*(g.at(day+1)-g.at(day)):0}
 }
 lifeAt.set(h,{s,count,life});return life
}
/** What befell the holes of a loc so far, for its guide. @returns {[number,object[]][]} number of the hole on the head, and the list as in clock.js */
const touchedIn=loc=>loc.clock.state.touched
/** Everything that decides what a loc is on the day of the case. Two cases with the same name have the same loc. What is planned for later days is not in it. */
export function nameOf(h,s){const day=dayOf(s),care=(h.care??none).filter(e=>e.day<=day);return `${keyOf(h,s)} ${day} ${care.length?JSON.stringify(care):''}`}
/** Guides by name: about 2 kB each, the last 40 heads. */
const told=new Map(),mostTold=5400
export const isTold=name=>told.has(name)
/** Puts a guide away that `guideFor` gives out from now on, wherever it was made. */
export function tell(name,guide){told.delete(name);while(told.size>=mostTold)told.delete(told.keys().next().value);told.set(name,guide)}
export function forgetTold(){told.clear()}
/** Number of holes, length of the loc, mean half width, the locs that it has grown together with, how far up its root hairs are fixed (`fixed`, see `fixedIn` in root-hairs.js), what hangs on it (`beads`, see beads.js), and at every joint of the motion engine half width, hair in the cut, packing, holds, weight and stiffness, see `guideOf` in shape.js. */
export function guideFor(h,s,count){
 const name=nameOf(h,s);let g=told.get(name)
 if(!g){
  const S=grownTo(h,s,count),{shape}=S,long=max(2,shape.length),wide=shape.wide.reduce((a,w)=>max(a,w),0)/2,n=max(3,min(mostJoints,ceil(long/jointMm(wide))));g=guideOf(shape,n,hairOf(s));g={...g,holes:S.records.count,length:long,half:mean(g.radii),touched:touchedIn(S.loc),fixed:fixedIn(S),beads:shape.beads}
 }
 tell(name,g);know(placeOn(h,s),g.holes);return copied(g)
}
/** A guide belongs to its case, which may change it. */
const copied=g=>Object.fromEntries(Object.entries(g).map(([key,x])=>[key,typeof x==='object'&&x?x.slice():x]))
const mean=l=>{let s=0,n=0;for(let i=1;i<l.length-1;i++){s+=l[i];n++}return n?s/n:l[0]}

/** Every hair of a loc in head axes, along its guide as it hangs in `h.line`.
 * @param {object} h - guide: line, L, box, p, n @param {object} s - settings @param {number} count - holes of the section
 * @param {object} o - `block` = solved hair (inside.js), `every` = distance of the points [mm], `want` and `stubs` = which hairs are needed whole or only near the skin, `ties` = hairs that cross to a neighbour (`crossersOf` in ties.js) @param {Function} take - see `hairsOf` in shape.js
 */
export function hairsAlong(h,s,count,{block,every,want,stubs,ties},take){
 const S=grownTo(h,s,count);hairsOf(S.shape,{block,every,want,stubs,ties,...poseOf(h,S),holes:S.rows.position,exit:S.rows.exit},take);return S
}
/** How a loc hangs over its section: axes along its guide, and the skin under it, as `hairsOf` and `middles` in shape.js take them. @param {object} h - guide: line, L, p @param {object} S - its section, see `grownTo` */
export function poseOf(h,{axes:{side,along,out},dip}){
 const [A,B,C]=dip,p=h.p,above=(x,y,z)=>{const a=x-p[0],b=y-p[1],c=z-p[2],q=a*side[0]+b*side[1]+c*side[2],r=a*along[0]+b*along[1]+c*along[2];return a*out[0]+b*out[1]+c*out[2]-(A*q*q+B*q*r+C*r*r)}
 return {way:bent(h.line,h.L,side,out),ground:{side,along,out,dip,above},part:h.part??null}
}
