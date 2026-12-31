// The sections of a case in the growth engine: from the holes of the scalp to the hairs of the loc on this day.
//
// A case uses it when `hair.on` is set. Then nothing about a loc is chosen any more except how it was started: its length, its
// width and every hair of it follow from the days that have passed (loc.js), and the old settings for length, thickness and loose
// hair have no effect. The motion engine still bends the loc and lets it hang; it gets its length and width from here.
//
//   on(settings)                       is the case grown?
//   holesIn(h, settings)               how many hair holes the section has
//   grownTo(h, settings)               the loc on the day of the case
//   guideFor(h, settings)              its length and half widths, for the motion engine
//   hairsAlong(h, settings, {block}, take)   every hair in head axes [mm], along the guide `h.line` as it hangs now
//   livesOf(h, settings)               what every hole does on any day, for the scalp
//   countedBy(settings)                what the numbers of the holes depend on
//
// What was done to a loc on certain days comes with its section or guide as `h.care` (care.js); without it only the habits count.
import {scalpOf} from '../scalp/settings.js'
import {rootRecords} from '../scalp/follicle.js'
import {areaAt,emptyShare} from './areas.js'
import {Clock,phases} from './clock.js'
import {Life} from './life.js'
import {Loc} from './loc.js'
import {holesOf} from './loose.js'
import {valuesOf} from './settings.js'
import {guideOf,hairsOf,runs,shapeOf} from './shape.js'
import {across,cross} from './vectors.js'
import {bent} from './way.js'
const {PI,ceil,max,min,round,sqrt}=Math

/** Is this a case of the growth engine? */
export const on=s=>s['hair.on']===true
/** Day of the case. */
export const dayOf=s=>s.ageDays??0
/** Longest piece of a guide between two joints of the motion engine, against its half width [mm]. @source sim-engine.js */
const jointMm=r=>min(5,max(3.5,1.35*r))
/** Most joints of one loc in the motion engine. @source sim-engine.js; a loc of more than 1.7 m gets longer pieces, not fewer hairs */
const mostJoints=480

/** Hair holes of a section: those with a hair and those that are empty at the moment. Always groups of four, as the scalp counts them.
 * @param {{box:number[]}} h - section @param {object} s - settings of the case @param {number} area - of the section [mm^2]
 * @equation density of the person x density of the area against the mean head x area / (1 - share of empty holes)
 */
export function holesIn(h,s,area){const v=valuesOf(s),[u,w]=h.box;return 4*max(1,round(area/100*v.density*areaAt(u,w).density/(1-emptyShare(v))/4))}

/** What decides how many holes a section has, and so which hair a number names: two cases of the same head with the same list count their hairs alike. */
export const countedBy=s=>{const v=valuesOf(s);return [s.width,s.depth,v.density,emptyShare(v)]}

/** Half width a locked loc of so many hairs has [mm]; only used to say how far the hairs of a section run over the scalp before they stand up. @equation r^2 = hairs x section x 1.5 mm hair per mm of loc / 0.17 / pi */
const usualHalf=(count,section)=>sqrt(count*section*1.5/.17/PI)
/** Share of the way to the middle that hair runs flat on the scalp: all of it where the hair is gathered again and again, a third where nobody ever does. @source assumption, read off photos of retwisted and of freeform locs */
const pulled=v=>v.start===5&&!v.retwistEvery?.3:1

const lives=new Map(),kept=new Map()
const lifeOf=(seed,v,care)=>{const own=care.filter(e=>e.head),key=seed+JSON.stringify([v,own]);if(!lives.has(key)){while(lives.size>=8)lives.delete(lives.keys().next().value);lives.set(key,new Life({seed,values:v,care:own}))}return lives.get(key)}

/** Everything about a section that does not change with the days: its holes, flat axes on the skin, and its loc on day 0. The last few hundred are kept. */
export function sectionOf(h,s,count){
 const v=valuesOf(s),scalp=scalpOf(s),fine=!!(s.coherentRoots&&s.wearDays>0),key=JSON.stringify([s.seed,h.id,h.box,h.p,h.n,s.width,s.depth,count,fine,v,scalp.unitDensity,scalp.hairWide,scalp.hairThin,scalp.hairSpread,scalp.follicleTurn]);let S=kept.get(key)
 if(S){kept.delete(key);kept.set(key,S);return S}
 const records=rootRecords({slot:h,count,settings:scalp,width:s.width,depth:s.depth,seed:s.seed,refine:fine}),n=h.n,a=across([1,0,0],n)??across([0,1,0],n),b=cross(n,a),at=new Float64Array(2*count),rise=new Float64Array(count),speed=new Float64Array(count)
 for(let k=0;k<count;k++){let x=0,y=0,z=0;for(let c=0;c<3;c++){const d=records.position[3*k+c]-h.p[c];x+=d*a[c];y+=d*b[c];z+=d*n[c]}at[2*k]=x;at[2*k+1]=y;rise[k]=z;speed[k]=areaAt(records.u[k],records.v[k]).speed}
 let area=0;for(let k=0;k<count;k++)area+=PI/4*records.wide[k]*records.thin[k]/1e6/count
 const given={seed:s.seed,id:number(h.id),values:v,count,who:holesOf(records),wide:records.wide,thin:records.thin,run:runs(at,count,usualHalf(count,area),pulled(v)),area:speed,normal:n,life:lifeOf(s.seed,v,[])}
 S={records,given,at,axes:{side:a,along:b,out:n},dip:bowl(at,rise,count),first:new Loc(given),loc:null,shape:null,care:''}
 while(kept.size>=300)kept.delete(kept.keys().next().value);kept.set(key,S);return S
}
/** Number of a section from its name (L01.06, R01.06 …), so that every loc has draws of its own on every parting. */
const number=id=>{let n=0;for(const c of id)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;return n}
/** Bend of the skin under a section: height over the flat plane = a x^2 + b x y + c y^2, best fit to the holes. */
function bowl(at,rise,count){
 const A=[[0,0,0],[0,0,0],[0,0,0]],r=[0,0,0];for(let k=0;k<count;k++){const x=at[2*k],y=at[2*k+1],f=[x*x,x*y,y*y];for(let i=0;i<3;i++){r[i]+=f[i]*rise[k];for(let j=0;j<3;j++)A[i][j]+=f[i]*f[j]}}
 const det=(m)=>m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]),D=det(A);if(!(Math.abs(D)>1e-9))return [0,0,0]
 return [0,1,2].map(i=>det(A.map((row,j)=>row.map((x,q)=>q===i?r[j]:x)))/D)
}

const none=Object.freeze([])
/** Goes on with a loc for which more was asked since. Only what is new on its present day has to be done now.
 * @returns {Loc|null} null when something before that day has changed, or when the new act takes the place of a habit that was done on that day already: then the loc starts again from day 0
 */
function goOn(loc,life,care){
 const day=loc.day,done=l=>l.filter(e=>e.day<=day),a=done(loc.care),b=done(care),more=b.slice(a.length),before=day>0?loc.life.on(day-1):null
 if(a.length>b.length||JSON.stringify(a)!==JSON.stringify(b.slice(0,a.length))||more.some(e=>e.day<day||e.kind==='sleep'||before?.washed&&e.kind==='wash'||before?.retwisted&&(e.kind==='retwist'||e.kind==='interlock')))return null
 const next=loc.with({life,care});for(const e of more)if(e.kind!=='habits')next.happen(e);return next
}
/** The loc of a section on the day of the case. Going on from the last day is quick, also when something new is asked for on that day; an earlier day or a changed past starts again from day 0. */
export function grownTo(h,s,count){
 const S=sectionOf(h,s,count),day=dayOf(s),care=h.care??none,key=care.length?JSON.stringify(care):'';let life=S.loc?.life
 if(S.care!==key||!S.loc){life=lifeOf(s.seed,S.given.values,care);S.care=key;S.shape=null;if(S.loc)S.loc=S.loc.day<=day?goOn(S.loc,life,care):null}
 if(!S.loc||S.loc.day>day){S.loc=new Loc({...S.given,life,care,same:S.first});S.shape=null}
 if(S.loc.day<day){S.loc.to(day);S.shape=null}
 S.shape??=shapeOf(S.loc,{at:S.at});return S
}
const named=['anagen','catagen','telogen','telogen','empty'],lifeAt=new WeakMap()
/** What the holes of a section do, for any day, with everything that was done to them up to that day.
 * @param {object} h - section or guide with its `care` @param {object} s - settings @param {number} count - holes of the section
 * @returns {(k:number,day?:number)=>object} life of hole k on a day (that of the case when none is given), with the names of lab/follicles.js:
 *  generation = number of the hair, -1 while the hole has not had one yet; phase = anagen, catagen, telogen or empty; stage = the same as a number, see `phases`, with 3 for a hair that only waits to fall;
 *  activeMm = what this hair has grown since day 0 or since its birth [mm]; startMm = its length on day 0 [mm]; rate = its growth on that day [mm/day]
 */
export function livesOf(h,s,count){
 const known=lifeAt.get(h);if(known?.s===s&&known.count===count)return known.life
 const S=sectionOf(h,s,count),acts=(h.care??none).filter(e=>e.kind==='pluck'||e.kind==='shed'||e.kind==='childbirth'),{seed,values,who}=S.given,today=dayOf(s);let clock=null,done=0
 const on=day=>{
  if(!clock||clock.day>day){clock=new Clock({seed,values,count,who,growth:S.first.clock.growth,same:S.first.clock});done=0}
  if(clock.day===day&&!(done<acts.length&&acts[done].day<=day))return clock
  for(;done<acts.length&&acts[done].day<=day;done++){clock.to(acts[done].day);clock.happen(acts[done])}
  return clock.to(day)
 }
 const life=(k,day=today)=>{
  const c=on(day),g=c.growth,stage=c.phase(k),speed=c.speed[k],made=c.generation[k]<0?0:speed*max(0,g.at(min(day,c.stops[k]))-g.at(max(0,c.born[k])))
  return {generation:c.generation[k],phase:named[stage],stage,activeMm:stage===phases.empty?0:made,startMm:S.first.first[k],rate:stage===phases.growing?speed*(g.at(day+1)-g.at(day)):0}
 }
 lifeAt.set(h,{s,count,life});return life
}
/** Length of the loc, mean half width, and at every joint of the motion engine half width, hair in the cut, packing and holds, see `guideOf` in shape.js. */
export function guideFor(h,s,count){
 const {shape}=grownTo(h,s,count),long=max(2,shape.length),wide=shape.wide.reduce((a,w)=>max(a,w),0)/2,n=max(3,min(mostJoints,ceil(long/jointMm(wide)))),g=guideOf(shape,n);return {...g,length:long,half:mean(g.radii)}
}
const mean=l=>{let s=0,n=0;for(let i=1;i<l.length-1;i++){s+=l[i];n++}return n?s/n:l[0]}

/** Every hair of a loc in head axes, along its guide as it hangs in `h.line`.
 * @param {object} h - guide: line, L, box, p, n @param {object} s - settings @param {number} count - holes of the section
 * @param {object} o - `block` = solved hair (inside.js), `every` = distance of the points [mm], `want` and `stubs` = which hairs are needed whole or only near the skin @param {Function} take - see `hairsOf` in shape.js
 */
export function hairsAlong(h,s,count,{block,every,want,stubs},take){
 const S=grownTo(h,s,count),{side,along,out}=S.axes,[A,B,C]=S.dip,p=h.p,above=(x,y,z)=>{const a=x-p[0],b=y-p[1],c=z-p[2],q=a*side[0]+b*side[1]+c*side[2],r=a*along[0]+b*along[1]+c*along[2];return a*out[0]+b*out[1]+c*out[2]-(A*q*q+B*q*r+C*r*r)}
 hairsOf(S.shape,{block,every,want,stubs,way:bent(h.line,h.L,side,out),holes:S.records.position,exit:S.records.exit,ground:{side,along,out,above}},take);return S
}
