// The clock of every hair hole: a hair grows, rests, falls, the hole stays empty for a while, the next hair comes.
//
// Every hole runs for itself and never ends. A hole asks only `draw(head, purpose, hole, generation)`, so its whole life
// can be written down again at any time, for one hole or for all, for day 5 or day 73,000. There is no last day.
//
//   growing    log-normal, long tail (18 months on average), some very short ones
//   resting    2.5 months, short and regular; includes the two weeks in which the root shrinks and the days it is ready to fall
//   ready      the hair sits loose in the hole until something pulls it: about nine days, or the next wash
//   empty      in 4 of 5 cycles, 2.8 months
//
// What was measured, on whom, and what is assumed: docs/01-clock.md. Lengths in mm, times in days, day 0 = start.
import {tension} from './agents.js'
import {bell,draw,purposes as P} from './random.js'
import {cos,exp,log,pow,rise,sin} from './mathx.js'
const {PI,abs,floor,max,min,sqrt}=Math

export const month=30.4375,year=365.25
/** Phases as numbers, the same as in the scalp code; 4 = no hair in this hole now. */
export const phases={growing:0,shrinking:1,resting:2,ready:3,empty:4}
/** The root shrinks during the first 16 days after growth stops. @source 01-B03, C02: regression 2 to 3 weeks, counted within rest */
export const shrinkDays=16
/** What the clock knows of the present hair of every hole, by name: see the class. */
export const lives=['generation','born','stops','ready','falls','next','speed','white','plan']
/** No hair of this hole is white yet. */
export const never=2**31-1
/** Years from the first white hair of a head to the day on which every new hair is white. */
const greying=35
/** Share of the holes of a head in which a hair that is born on a day is white. @param {object} v - values of the person @param {number} day - what stood on day 0 counts as born then
 * @equation smooth step from `whiteFrom` to `greying` years later, over the age on that day
 * @source `whiteFrom` see variables.js. 35 years are an assumption: with them 13 % of people are at least half gray at 50, and a survey in many countries found 6 to 23 % (08-H02) */
export const whiteAt=(v,day)=>rise(v.age+max(0,day)/year,v.whiteFrom,v.whiteFrom+greying)
/** Age at which the first hair turns white when such a share of the holes is white at an age: `whiteAt` the other way round, by halving. */
export function whiteSince(share,age){let a=0,b=1;for(let i=0;i<40;i++){const m=(a+b)/2;if(rise(m,0,1)<share)a=m;else b=m}return age-greying*a}
/** Whether a hair that is born on a day is white. Every hole has drawn once how early it turns, so a hole that has turned stays white. */
export const isWhite=(seed,who,v,day=0)=>draw(seed,P.look,who)<whiteAt(v,day)

/** m and s of a log-normal with this mean and spread.
 * @equation s^2 = ln(1 + sd^2/mean^2), m = ln mean - s^2/2
 * @source definition of the log-normal
 */
export const logNormal=(mean,sd)=>{const v=log(1+sd*sd/(mean*mean));return {m:log(mean)-v/2,s:sqrt(v),mean}}

/** Rates of one person, ready for use.
 * @param {object} v - values by name, see variables.js
 * @equation growing: share w of the cycles lasts 1 to 4 months, evenly on a log scale; the others are log-normal with
 *  spread s and that mean which brings the mean of all cycles to `growMonths`. Resting until ready = `restMonths` - `fallDays`, with a spread that
 *  brings rest and waiting together to `restSpread`: SD^2 = restSpread^2 - fallDays^2, because the SD of an exponential wait is its mean
 * @source growing 01-J08 (mean, derived from the share of resting hair), 01-B02 (shape chosen by the authors, not proven), CHECK-1 correction 1 (short ones);
 *  rest 01-B03, B06, B09: in photographs of the same place it ends when the hair has fallen, so the days it waits are part of it; empty 01-C06, C07; ready 01-J13
 */
export function ratesOf(v){
 const w=v.shortShare,a=1*month,b=4*month,short=(b-a)/log(b/a),s=v.growSpread,wait=v.fallDays,rest=v.restMonths*month,sd=v.restSpread*month
 /** Mean of the growing times that are not short, where hair grows `time` times as long as on the whole head. */
 const meanOf=time=>max((v.growMonths*time*month-w*short)/(1-w),short),mean=meanOf(1)
 return {w,a,b,short,grow:{m:log(mean)-s*s/2,s,mean},meanOf,rest:logNormal(max(.25*rest,rest-wait),sqrt(max(0,sd*sd-wait*wait))),gap:logNormal(v.gapMonths*month,v.gapMonths*v.gapSpread*month),hasGap:v.gapChance,wait,
  season:v.season,summer:v.startDayOfYear,loss:v.holeLoss/100/year,hair:v.speedSpread}
}

/** Growth of an average hair of this person since day 0 [mm], for any day, also before 0.
 * One number per day is stored and the days between are joined by straight lines, so the length of any hair is one subtraction.
 * @equation mm per day = speed at the age of 30 x f(age) / f(30), f = (1 - 0.03 rise(age, 22, 30)) x (1 - old (age - 50)) for ages over 50, held from 100 on
 * @source speed 01-J01 (298 +- 49 um a day, 427 people); -3 % above 26 years 01-A16; slowing after 50 is an assumption (0 to 0.4 % a year)
 */
export class Growth{
 #sum=new Float64Array(1024);#to=0
 constructor(v){this.v=v;this.first=this.rate(0)}
 rate(day){const age=min(100,this.v.age+max(0,day)/year);return this.v.growthSpeed/1000*(1-.03*rise(age,22,30))/(1-.03)*(1-this.v.oldSlowing/100*max(0,age-50))}
 at(day){
  if(day<=0)return day*this.first
  const d=floor(day);if(d>=this.#to){
   if(d+2>this.#sum.length){const more=new Float64Array(2*(d+2));more.set(this.#sum);this.#sum=more}
   for(let k=this.#to;k<=d;k++)this.#sum[k+1]=this.#sum[k]+this.rate(k+.5);this.#to=d+1
  }
  return this.#sum[d]+(day-d)*(this.#sum[d+1]-this.#sum[d])
 }
}

/** All holes of a head, or of a part of it.
 * @param {object} o
 * @param {number} o.seed - number of the head
 * @param {object} o.values - values of the person by name
 * @param {number} o.count - how many holes
 * @param {Int32Array} [o.who] - number of each hole on the head; the same hole must always get the same number
 * @param {Float32Array|number[]} [o.area] - speed of the area over the mean of the head
 * @param {Float32Array|number[]} [o.thick] - thickness of the hair of this hole over the mean of the head
 * @param {ArrayLike<number>} [o.time] - growing time at this place over the mean of the head
 * @param {{day:number, share:number}[]} [o.pulls] - days on which hands, comb or water pull at all hairs: share of the ready hairs that come out
 * @param {{who:number, day:number, kind:string}[]} [o.touched] - single hairs that were pulled out (`pluck`) or sent to rest (`shock`)
 * @param {Clock|object} [o.same] - a clock of the same holes, or its `state`: it is copied instead of being drawn again
 */
export class Clock{
 #given
 constructor({seed,values,count,who,area,thick,time,pulls=[],touched=[],growth,same}){
  this.seed=seed|0;this.values=values;this.count=count;this.rates=ratesOf(values);this.growth=growth??new Growth(values)
  this.who=who??Int32Array.from({length:count},(_,k)=>k);this.pulls=pulls
  this.factor=new Float64Array(count).fill(1);for(let k=0;k<count;k++)this.factor[k]=(area?area[k]:1)*(thick?pow(thick[k],values.speedThickness):1)
  this.time=Float64Array.from({length:count},(_,k)=>time?.[k]??1)
  this.touched=new Map();for(const t of touched){if(!this.touched.has(t.who))this.touched.set(t.who,[]);this.touched.get(t.who).push(t)}for(const l of this.touched.values())l.sort((x,y)=>x.day-y.day);this.#given=[...this.touched].map(([w,l])=>[w,[...l]])
  /** Number of the hair in its hole; day of birth, end of growth, ready, fall, next birth; own speed [mm per mm of the average hair]. */
  this.generation=new Int32Array(count);this.born=new Float64Array(count);this.stops=new Float64Array(count);this.ready=new Float64Array(count);this.falls=new Float64Array(count);this.next=new Float64Array(count);this.speed=new Float64Array(count)
  /** Number of the first white hair of each hole. */
  this.white=new Int32Array(count).fill(never)
  /** Day on which the present hair would stop growing by itself, whatever hands or illness did to it. */
  this.plan=new Float64Array(count)
  this.day=0;if(same){this.factor.set(same.factor);this.time.set(same.time);for(const list of lives)this[list].set(same[list]);this.day=same.day;for(const [w,l] of same.touched)this.touched.set(w,[...l])}else for(let k=0;k<count;k++)this.#start(k)
 }
 /** Everything that is known of these holes today, as plain lists: goes into another clock as `same`, also in another worker. */
 get state(){const {day,factor,time,touched}=this;return {day,factor,time,touched:[...touched],...Object.fromEntries(lives.map(list=>[list,this[list]]))}}
 /** Forgets what events did and goes back to day 0, so that they can be done again in their order. */
 forget(){this.touched=new Map(this.#given.map(([w,l])=>[w,[...l]]));return this.to(-1).to(0)}
 /** Season: growth that is due to end in summer ends a little sooner.
  * @equation S(t) = t + a (365.25/2 pi) sin(2 pi (t + d0 - 180)/365.25), growth ends when S has gone on by the drawn time
  * @source 01-J16: the rate of going to rest swings by a = 0.25 (0 to 0.35), highest in summer
  */
 #season(t){const a=this.rates.season;return a?t+a*year/(2*PI)*sin(2*PI*(t+this.rates.summer-180)/year):t}
 #when(from,span){ // day on which the season clock has gone on by span
  const a=this.rates.season;if(!a)return from+span
  const goal=this.#season(from)+span;let t=from+span
  for(let i=0;i<12;i++){const f=this.#season(t)-goal;if(abs(f)<1e-9)break;t-=f/(1+a*cos(2*PI*(t+this.rates.summer-180)/year))}
  return t
 }
 #growing(k,g,biased){ // drawn growing time; biased: of a hair that is seen growing at a random moment
  const {seed,rates:r}=this,w=this.who[k],u=draw(seed,P.short,w,g),z=bell(seed,P.grow,w,g),mean=r.meanOf(this.time[k])
  const share=biased?r.w*r.short/(r.w*r.short+(1-r.w)*mean):r.w
  if(u<share){const q=draw(seed,P.total,w,g);return biased?r.a+(r.b-r.a)*q:r.a*pow(r.b/r.a,q)}
  return exp(r.grow.m+(biased?r.grow.s*r.grow.s:0)+r.grow.s*z)*mean/r.grow.mean
 }
 /** Colour and speed of hair number g of hole k, which is born on the day `born`. @source 01-A33: white hair grows 10 % faster */
 #own(k,g,born=this.born[k]){
  const s=this.rates.hair,w=this.who[k];if(this.white[k]>=g)this.white[k]=isWhite(this.seed,w,this.values,born)?g:never
  this.speed[k]=this.factor[k]*(g<this.white[k]?1:1.1)*exp(s*bell(this.seed,P.speed,w,g)-s*s/2)
 }
 /** Rest, wait and gap after growth has stopped. */
 #after(k,g){
  const {seed,rates:r}=this,w=this.who[k]
  this.ready[k]=this.stops[k]+exp(r.rest.m+r.rest.s*bell(seed,P.rest,w,g));this.#leave(k,g)
 }
 /** Day on which a ready hair comes out, and the birth of the next one. */
 #leave(k,g){
  const {seed,rates:r,pulls}=this,w=this.who[k],from=this.ready[k];let out=from-r.wait*log(draw(seed,P.wait,w,g))
  if(pulls.length){let a=0,b=pulls.length;while(a<b){const m=a+b>>1;if(pulls[m].day<from)a=m+1;else b=m}
   for(;a<pulls.length&&pulls[a].day<out;a++)if(draw(seed,P.pull,w,g,pulls[a].day)<pulls[a].share){out=pulls[a].day;break}}
  this.falls[k]=out;this.#empty(k,g)
 }
 #empty(k,g){
  const {seed,rates:r}=this,w=this.who[k],gap=draw(seed,P.hasGap,w,g)<r.hasGap?exp(r.gap.m+r.gap.s*bell(seed,P.gap,w,g)):0
  this.next[k]=this.#lost(k,this.falls[k]+gap)
 }
 /** A hole that closes for good gets no further hair.
  * @source 01-I01: 0.22 % of the holes a year, a very weak trend
  */
 #lost(k,day){return this.rates.loss&&day>-log(draw(this.seed,P.lost,this.who[k]))/this.rates.loss?Infinity:day}
 /** Day 0 in the middle of life: every phase with its share, long phases more likely, the running one at a random point.
  * @equation share of a phase = its mean / sum of means; total length of the running phase from the length-biased law (log-normal: m + s^2); age even between 0 and total
  * @source renewal theory; 01-B35: if all holes start together, false waves of shedding run for years
  */
 #start(k){
  const {seed,rates:r}=this,w=this.who[k],means=[r.w*r.short+(1-r.w)*r.meanOf(this.time[k]),r.rest.mean,r.wait,r.hasGap*r.gap.mean],sum=means[0]+means[1]+means[2]+means[3]
  let u=draw(seed,P.phase,w)*sum,phase=0;while(phase<3&&u>=means[phase])u-=means[phase++]
  const q=draw(seed,P.age,w),z=bell(seed,P.start,w);this.white[k]=never
  if(phase===0){const total=this.#growing(k,0,true),age=q*total;this.born[k]=this.#before(age);this.stops[k]=this.#when(this.born[k],total)
   if(this.stops[k]<0)this.stops[k]=0;this.#after(k,0)}
  else if(phase===3){ // empty: the coming hair is number 0
   const total=exp(r.gap.m+r.gap.s*r.gap.s+r.gap.s*z);this.generation[k]=-1;this.born[k]=this.stops[k]=this.ready[k]=this.falls[k]=-q*total;this.next[k]=this.#lost(k,(1-q)*total)
  }else{ // growth is over: its length comes from the unbiased law
   const total=this.#growing(k,0,false),rest=phase===1?exp(r.rest.m+r.rest.s*r.rest.s+r.rest.s*z):0
   this.stops[k]=phase===1?-q*rest:-exp(r.rest.m+r.rest.s*z);this.born[k]=this.stops[k]-total
   if(phase===1){this.ready[k]=(1-q)*rest;this.#leave(k,0)}
   else{this.ready[k]=min(-1e-3,this.stops[k]*.1);this.falls[k]=-r.wait*log(draw(seed,P.wait,w,0));this.#empty(k,0)}
  }
  this.plan[k]=this.stops[k];this.#own(k,0,phase===3?this.next[k]:this.born[k])
  this.#touch(k)
 }
 #before(age){ // birthday of a hair whose season clock shows `age` on day 0
  const a=this.rates.season;if(!a)return -age
  const goal=this.#season(0)-age;let t=-age;for(let i=0;i<12;i++){const f=this.#season(t)-goal;if(abs(f)<1e-9)break;t-=f/(1+a*cos(2*PI*(t+this.rates.summer-180)/year))}
  return t
 }
 #birth(k){const g=++this.generation[k];this.born[k]=this.next[k];this.#own(k,g);this.stops[k]=this.plan[k]=this.#when(this.born[k],this.#growing(k,g,false));this.#after(k,g)}
 /** Which hairs an event of the present day takes: those of the `holes` it names, or `hairs` of them by chance. @param {(k:number)=>boolean} [able] - further condition */
 pick(e,able=()=>true){
  const {seed,day}=this,fit=k=>this.generation[k]>=0&&this.born[k]<=day&&day<this.falls[k]&&able(k);if(e.holes)return e.holes.filter(k=>k<this.count&&fit(k))
  const u=k=>draw(seed,P.pick,this.who[k],e.id??0,day);return Array.from({length:this.count},(_,k)=>k).filter(fit).map(k=>[u(k),k]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).slice(0,e.hairs).map(l=>l[1])
 }
 /** What an event of the present day does to the hairs of these holes. Which ones it hits is drawn.
  *  pluck       pulls `hairs` of them out, or those of `holes`; they come back as after every plucking, see `#touch`
  *  shed        sends `share` % of the growing ones to rest at once; they fall two to three months later
  *  childbirth  sends so many more to rest during the next four months that `share` points more of all hairs rest at their end
   *  medicine    `share` % of the growing hairs come off two to four weeks after its first day, and their holes stay empty while it is taken, `weeks` long; one to three months later the next hair comes out
  *  tension     the roots have been pulled, in sum with `load`, see `tension` in agents.js: every growing hair whose hole stands less goes to rest at once, and some of these holes never grow a hair again
  *  bald        `share` % of the holes lose their hair within `months` and never grow another one: a scar, a bald patch, hair loss in a pattern. With `backMonths` each of them grows one again when it has been empty for half to one and a half times as long
  * @equation childbirth: share x 4 months / (0.95 x (rest + waiting)) / share of growing hairs; 0.95 of a rest lies within four months on average
  * @source shed 01-C01: hair rests 3 ± 1 months and then falls; childbirth 01-I07: 18.6 % at rest before, 21.5 % four months after it (116 women)
  *  medicine https://dermnetnz.org/topics/anagen-effluvium: up to 90 % of the hair within 2 to 4 weeks, all of it back 3 to 6 months after the end. A new hair needs some weeks until it can be seen, so 1 to 3 months for the first are an assumption
  * @returns {number[]} the holes whose life changed
  */
 happen(e){
  const {seed,day,rates:r}=this,months=4*month,u=k=>draw(seed,P.pick,this.who[k],e.id??0,day),standing=k=>this.generation[k]>=0&&this.born[k]<=day&&day<this.falls[k],growing=k=>standing(k)&&day<this.stops[k],all=Array.from({length:this.count},(_,k)=>k);let hit
  const after=(k,n=0)=>draw(seed,P.later,this.who[k],e.id??0,day+n)
  if(e.kind==='pluck')hit=this.pick(e)
  else if(e.kind==='tension')hit=all.filter(k=>growing(k)&&tension.stands*(this.values.rootHold??1)*exp(tension.spread*bell(seed,P.tight,this.who[k]))<e.load)
  else if(e.kind==='medicine'||e.kind==='bald')hit=all.filter(k=>this.next[k]<Infinity||standing(k)).filter(k=>u(k)<e.share/100)
  else{const wait=r.rest.mean+r.wait,mean=r.w*r.short+(1-r.w)*r.grow.mean,share=e.share/100*(e.kind==='childbirth'?months/(.95*wait)*(mean+wait)/mean:1);hit=all.filter(k=>growing(k)&&u(k)<share)}
  const bare=(who,day,days)=>days>0?{who,day,kind:'drop',until:day+days}:{who,day,kind:'close'}
  for(const k of hit){
   const w=this.who[k],t=e.kind==='medicine'?{who:w,day:day+14+14*after(k),kind:'drop',until:day+7*e.weeks+month*(1+2*after(k,.5))}:e.kind==='bald'?bare(w,day+month*(e.months??0)*after(k),e.backMonths>0?month*e.backMonths*(.5+after(k,.5)):0)
    :e.kind==='tension'?{who:w,day,kind:draw(seed,P.tight,w,1,this.generation[k])<tension.lost?'scar':'shock'}:{who:w,day:e.kind==='childbirth'?day+months*after(k):day,kind:e.kind==='pluck'?'pluck':'shock'};if(!this.touched.has(w))this.touched.set(w,[]);const l=this.touched.get(w);l.push(t);l.sort((a,b)=>a.day-b.day);this.#touch(k)
  }
  return hit
 }
 /** What hands or illness did to this hole while the present hair or gap lasts.
  * pluck: the hair comes out with its root, the next one after about 3 months (9 of 10 within 129 days).
  * shock: a growing hair goes to rest at once. scar: the same, and the hole closes when it has fallen. close: the hair is gone at once and the hole closes.
  * drop: a growing hair comes off at once; until the day `until` the hole stays empty, also when its hair was at rest and falls in that time.
  * @source pluck 05-95 of the scalp notes (second-hand); shock 01-C01: sudden shedding comes when the hairs that went to rest together have rested, 2 to 3 months later
  */
 #touch(k){
  const list=this.touched.get(this.who[k]);if(!list)return
  for(const {day,kind,until} of list){
   if(day<this.born[k]||day>=this.next[k])continue
   if(kind==='pluck'&&day<this.falls[k]){this.stops[k]=min(this.stops[k],day);this.ready[k]=min(this.ready[k],day);this.falls[k]=day;this.next[k]=this.#lost(k,day+exp(log(92)+.26*bell(this.seed,P.gap,this.who[k],this.generation[k],1)))}
   else if(kind==='shock'&&day<this.stops[k]){this.stops[k]=day;this.#after(k,this.generation[k])}
   else if(kind==='scar'){if(day<this.stops[k]){this.stops[k]=day;this.#after(k,this.generation[k])}this.next[k]=Infinity}
   else if(kind==='close'){if(day<this.falls[k]){this.stops[k]=min(this.stops[k],day);this.ready[k]=min(this.ready[k],day);this.falls[k]=day}this.next[k]=Infinity}
   else if(kind==='drop'){if(day<this.stops[k]){this.stops[k]=this.ready[k]=this.falls[k]=day;this.next[k]=this.#lost(k,until)}else if(this.next[k]<until)this.next[k]=this.#lost(k,until)}
  }
 }
 /** Goes to a day. Forward it only works on holes where something happens; backward it starts again from day 0, which gives the same.
  * @param {number} day @param {(k:number)=>void} [seen] - called for every hair that is gone, before its hole gets the next one
  */
 to(day,seen){
  if(day<this.day){this.generation.fill(0);for(let k=0;k<this.count;k++)this.#start(k)}
  this.day=day;for(let k=0;k<this.count;k++)while(this.next[k]<=day){if(seen)seen(k);this.#birth(k);this.#touch(k)}
  return this
 }
 /** Phase of hole k on the present day. */
 phase(k){const d=this.day;return d<this.born[k]||d>=this.falls[k]?phases.empty:d<this.stops[k]?phases.growing:d<this.stops[k]+min(shrinkDays,.5*(this.ready[k]-this.stops[k]))?phases.shrinking:d<this.ready[k]?phases.resting:phases.ready}
 /** Share of its growing time that each mm of the hair of hole k takes [1/mm]: a hair gets thinner on the way. */
 ageing(k){const all=this.speed[k]*(this.growth.at(this.plan[k])-this.growth.at(this.born[k]));return this.generation[k]<0||!(all>0)?0:1/all}
 /** Length of the hair of hole k as if nothing had ever been cut from it, on the present day [mm]. */
 made(k,day=this.day){return this.generation[k]<0?0:this.speed[k]*(this.growth.at(min(day,this.stops[k]))-this.growth.at(this.born[k]))}
 /** The whole life of one hole from day 0 to `day`: one entry per hair {generation, born, stops, ready, falls, speed, plan}.
  * @equation the same calls as `to`, for a single hole
  */
 life(k,day){
  const one=new Clock({seed:this.seed,values:this.values,count:1,who:Int32Array.of(this.who[k]),area:[this.factor[k]],time:[this.time[k]],pulls:this.pulls,touched:this.touched.get(this.who[k])??[],growth:this.growth})
  const list=[],note=()=>{if(one.generation[0]>=0)list.push({generation:one.generation[0],born:one.born[0],stops:one.stops[0],ready:one.ready[0],falls:one.falls[0],speed:one.speed[0],plan:one.plan[0]})}
  one.to(day,note);if(one.generation[0]>=0)note();return list
 }
}
