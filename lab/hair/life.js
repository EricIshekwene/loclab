// What days and nights do to hair: every wash, every night and every touch as strokes.
//
// A stroke is one movement to and fro over one place. It is described by what matters to the hairs there: how often it
// comes, how hard it presses, how far it goes, how well the thing that moves grips the hair, and whether the hair is wet.
// Where the numbers come from: research 07 (docs/sources.md). None of them was measured on locs.
//
// Two ways to count days. A head that is D days old has lived through the days 0 to D - 1. What an event does "on day D" is done
// when the head is D days old, so it comes at the end of day D - 1. A night on day D is the night that ends then.
import {bell,purposes as P} from './random.js'
import {exp,pow,rise} from './mathx.js'
const {floor,max,min}=Math

/** Days between two separations that are counted for somebody who separates every day. */
const weekly=7
/** Grip of a thing against hair, over the grip of hair against hair. Above about 1 it drags hairs along instead of sliding over them.
 * @source 07-D23, S15: cotton 1.7, silk 1.1 (a seller's test); a wet hand 1.6 is an assumption; a hand that only touches 1.3, assumption
 */
export const grips={cotton:1.7,satin:1.1,hand:1.6,touch:1.3}
/** Share of a stroke that moves hairs against each other, for a grip.
 * @equation smooth step from 0 at 0.8 to 1 at 2.2
 * @source that there is a gate near 1: 04-FEL-004, 005 (wool); its width is an assumption
 */
export const gate=grip=>rise(grip,.8,2.2)

/** How much of the night one place carries: on the side it lies on, at the back, at the front, at the top.
 * @param {number[]} normal - direction out of the skin there, x to the side of the R locs, y to the back, z up @param {{sideShare:number}} v
 * @param {number} [lying] - a night that was mostly spent on the left side (0, that of the L locs), the right side (1), the back (2) or the front (3)
 * @equation share of a side x smooth step of the direction from 0.2 to 0.8; at least 0.02 everywhere, because the head turns 20 times a night
 * @source shares 07-S01 to S03: side 54 %, back 37 %, front 7 %; "mostly" = 80 % of the night, the rest as usual: assumption
 */
export function nightShare([x,y],v,lying){
 const side=v.sideShare,share=[side/2,side/2,max(0,.93-side),.07].map((s,i)=>lying>=0&&lying<4?.2*s+(i===lying?.8:0):s)
 return max(.02,share[0]*rise(-x,.2,.8)+share[1]*rise(x,.2,.8)+share[2]*rise(y,.2,.8)+share[3]*rise(-y,.2,.8))
}

/** The far part of a loc does not lie where it grows but where locs hang: at the sides and at the back. `share` = how much of a night it carries there, the mean of both sides and the back; `at` = way from the skin over which that changes [mm along the loc].
 * @source calculated from the shares above; 60 mm is an assumption: about the way from the top of the head to where it turns steep */
export const hanging={at:60,share:v=>(nightShare([1,0,0],v)+nightShare([-1,0,0],v)+nightShare([0,1,0],v))/3}
/** Strokes of one wash at one place: the fingers rub the scalp, then the lather is squeezed through the length.
 * @param {object} v - values of the person @param {{minutes?:number,pressure?:number}} [o] - rubbing [min], force of each hand [N]
 * @equation rubs = rubs of the usual wash x minutes / 3; pressure = 4.7 kPa x (force / 5 N)^0.82, because a pressed fingertip gets wider
 * @source rubs 07-D13; pressure 07-D14; stroke 07-X02
 */
export function washing(v,{minutes=3,pressure=v.washHand}={}){const rubs=v.washRubs*minutes/3,kPa=4.7*pow(pressure/5,.82);return [{kind:'wash',rubs,kPa,reach:30,grip:grips.hand,wet:true,deep:40},{kind:'squeeze',rubs:.3*rubs,kPa,reach:10,grip:grips.hand,wet:true,deep:Infinity}]}
/** Strokes of one night, for a place that carries all of it.
 * @param {object} v - values of the person @param {{cover?:number,hours?:number,luck?:number}} [o] - 0 cotton, 1 satin or silk, 2 satin bonnet; time in bed [h]; chance of this night
 * @source moves 07-D09, S06 for 7.5 h (S05); pressure S12 to S14; way D10; that a bonnet goes along with half of the moves is an assumption
 */
export function sleeping(v,{cover=v.nightCover,hours=7.5,luck=1}={}){return {kind:'night',rubs:v.nightMoves*v.nightSlip*hours/7.5*luck*(cover===2?.5:1),kPa:4.5,reach:13,grip:cover>0?grips.satin:grips.cotton,wet:false,deep:Infinity}}

/** The habits of a person, day by day. The days are drawn one after the other from the number of the head, so every day can be asked for again. */
export class Life{
 #lists=[null,{days:[],n:0,given:[],g:0},{days:[],n:0,given:[],g:0}];#kept=new Map()
 /** @param {{seed:number,values:object,care?:object[]}} o - `care` = checked events of the whole head: after a wash or a retwist of the whole head the next one is counted from there; `habits` changes the habits from its day on */
 constructor({seed,values,care=[]}){
  this.seed=seed;this.values=values;this.spans=[{from:0,values}]
  for(const e of care){
   if(e.kind==='habits'){const {washEvery,retwistEvery,retwistBy,nightCover,separateBy}=e,now={...this.spans.at(-1).values,washEvery,retwistEvery,retwistBy,nightCover,separateBy};if(this.spans.at(-1).from===e.day)this.spans.pop();this.spans.push({from:e.day,values:now})}
   else if(e.kind==='wash')this.#lists[1].given.push(e.day-1);else if(e.kind==='retwist'||e.kind==='interlock')this.#lists[2].given.push(e.day-1)
  }
 }
 /** Values of the person on a day, with the habits of that time. */
 at(day){let i=this.spans.length-1;while(i&&this.spans[i].from>day)i--;return this.spans[i].values}
 /** Days of a habit up to `day`: the first one, then one after every interval, which changes by 15 % from time to time (assumption). `own` = it comes from the habit, not from an event.
  * When habits change, the interval that is running takes the new length; what is overdue then is done on that day. */
 #to(which,day){
  const l=this.#lists[which],{days}=l
  while(!l.over&&!(days.length&&days.at(-1).day>day)){
   const last=days.at(-1)?.day;let due=Infinity
   for(let i=0;i<this.spans.length;i++){
    const {from,values:v}=this.spans[i],end=this.spans[i+1]?.from??Infinity,every=which===1?v.washEvery:7*v.retwistEvery;if(end<=(last??0)||!(every>0))continue
    const next=max(from,last===undefined?max(1,Math.round(which===1?v.firstWash:every)):last+max(1,Math.round(every*(1+.15*bell(this.seed,P.day,which,l.n)))));if(next<end){due=next;break}
   }
   const given=l.given[l.g]??Infinity
   if(given<=due&&given<Infinity){days.push({day:given,own:false});l.g++}else if(due<Infinity){days.push({day:due,own:true});l.n++}else l.over=true
  }
  return days
 }
 /** Life-day after `day` on which a habit comes next, Infinity when it never does. @param {1|2} which - wash, retwist */
 #next(which,day){for(let until=day+64;;until*=2){const list=this.#to(which,until),d=list.find(d=>d.day>day&&d.own);if(d)return d.day;if(this.#lists[which].over||until>1e7)return Infinity}}
 /** Next age of the head after `day` at which the roots may be separated by habit, see `separateBy` in variables.js: in the morning of a day with a retwist, after a wash, or once a week for somebody who does it every day (`weekly`). Days on which habits change are among them.
  * @source that a week is short enough is an assumption: what has crossed in seven days slides out as easily as what has crossed in one */
 nextParting(day){
  const by=this.at(day).separateBy,change=this.spans.find(s=>s.from>day)?.from??Infinity
  return min(change,by>0?this.#next(2,day):Infinity,by===2?this.#next(1,day-1)+1:by===3?(floor(day/weekly)+1)*weekly:Infinity)
 }
 /** Are the roots separated by habit in the morning of this day, because it brings a retwist? */
 partedBefore(day){return this.at(day).separateBy>0&&this.retwisted(day)}
 /** Were the roots separated by habit in the evening before the head was so many days old: after a wash, or because somebody does it every day? */
 partedAfter(day){const by=day>0?this.at(day-1).separateBy:0;return by===2?this.washed(day-1):by===3&&day%weekly===0}
 washed(day){return this.#to(1,day).some(d=>d.day===day&&d.own)}
 retwisted(day){return this.#to(2,day).some(d=>d.day===day&&d.own)}
 /** Days before `day` on which the hair of the whole head was washed, and on which it was retwisted. `habits` = only those that no event asked for. */
 before(day,habits=false){const past=which=>this.#to(which,day).filter(d=>d.day<day&&(d.own||!habits)).map(d=>d.day);return {washes:past(1),retwists:past(2)}}
 /** Strokes of one day, the same list for every loc of the head. The night stroke still has to be multiplied by `nightShare` of the place. */
 on(day){let d=this.#kept.get(day);if(!d){d=this.day(day,1);this.#kept.set(day,d)}return d}
 /** Chance of one night: some are more restless than others. @source 30 % is an assumption */
 luck(day){return exp(.3*bell(this.seed,P.noise,1,0,day)-.045)}
 /** Strokes of one day at one place.
  * @param {number} day @param {number} night - result of `nightShare`
  * @returns {{washed:boolean,retwisted:boolean,by:number,strokes:{kind:string,rubs:number,kPa:number,reach:number,grip:number,wet:boolean,deep:number}[]}} rubs per place; `deep` [mm] = way from the skin along the hair over which it fades, Infinity = whole length; `by` = way of retwisting
  * @source touches 07-T01 spread over 650 cm2 with 20 cm2 per touch and two strokes each (assumption)
  */
 day(day,night){
  const v=this.at(day),washed=this.washed(day),strokes=washed?washing(v):[];strokes.push(sleeping(v,{luck:night*this.luck(day)}))
  strokes.push({kind:'touch',rubs:2*16*v.touches*20/650,kPa:1,reach:20,grip:grips.touch,wet:false,deep:Infinity})
  return {washed,retwisted:this.retwisted(day),by:v.retwistBy,strokes}
 }
}
