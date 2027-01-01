// Loose hair: every hole of a piece of scalp with its clock, the length its hair has today, and what was cut or pulled.
import {defaults} from '../scalp/evidence.js'
import {areaAt,lengthAt} from './areas.js'
import {Clock,phases} from './clock.js'
import {thickness} from './fibre.js'
import {exp,pow} from './mathx.js'
import {draw,purposes as P} from './random.js'
const {max,min,sqrt}=Math,usualScalp=defaults()

/** Number of a hole that stays the same whatever piece of the scalp is asked for: hair group times 64 plus place in the group, as in lab/scalp/follicle.js.
 * @param {{hole:Int32Array}} records - result of `holeRecords`
 */
export const holesOf=records=>records.hole

/** What makes the hair of every hole grow faster or slower than the average hair of this head. Every number belongs to the hole, not to the piece of scalp that is asked for, so a hair grows alike in a loc and in the square.
 * @param {{u:ArrayLike<number>,v:ArrayLike<number>,wide:ArrayLike<number>,thin:ArrayLike<number>,count:number}} records - result of `holeRecords` @param {{hairWide?:number,hairThin?:number,hairSpread?:number}} given - settings of the scalp they were made with; the usual ones where nothing is given @param {object} values - values of the person @param {number} seed - number of the head
 * @returns {{area:Float64Array,thick:Float64Array,time:Float64Array}} speed by place and colour, thickness, and growing time by place, all against the mean of the head
 * @equation thick = sqrt(width x thickness) / (sqrt(W T) exp(0.8 spread^2 / 2)): four fifths of the spread are common to width and thickness of a hair; area = speed of the place, x 1.1 for a white hair
 * @source 01-J03, J04 (places), 01-A33 (white hair grows 10 % faster), lab/scalp/follicle.js (how width and thickness are drawn)
 */
export function speedsOf(records,given,values,seed){
 const n=records.count,who=holesOf(records),scalp={...usualScalp,...given},mean=sqrt(scalp.hairWide*scalp.hairThin)*exp(.4*scalp.hairSpread*scalp.hairSpread),area=new Float64Array(n),thick=new Float64Array(n),time=new Float64Array(n),long=new Float64Array(n)
 for(let k=0;k<n;k++){const here=areaAt(records.u[k],records.v[k]);area[k]=here.speed*(isWhite(seed,who[k],values)?1.1:1);time[k]=here.time;long[k]=lengthAt(seed,records.u[k],records.v[k],values.startAreas??0);thick[k]=sqrt(records.wide[k]*records.thin[k])/mean}
 return {area,thick,time,long}
}
/** Which holes are white comes from one draw per hole, so a hole turns white once and stays so. */
export const isWhite=(seed,who,values)=>draw(seed,P.look,who)<values.whiteShare

/** Loose hair of some holes from day 0 on.
 * @param {object} o
 * @param {number} o.seed - number of the head @param {object} o.values - values of the person @param {number} o.count - how many holes
 * @param {Int32Array} o.who - number of each hole @param {ArrayLike<number>} [o.area] - speed of its place and colour @param {ArrayLike<number>} [o.thick] - thickness of its hair @param {ArrayLike<number>} [o.time] - growing time at its place, all against the mean of the head, see `speedsOf` @param {ArrayLike<number>} [o.long] - length of its hair on day 0 against the longest of the head
 * @param {{who:number,day:number,kind:string}[]} [o.touched] - hairs that were plucked or shocked @param {{day:number,share:number}[]} [o.pulls] - washing and combing
 * @param {{day:number,mm:number}[]} [o.cuts] - days on which all hair was cut to a length; day 0 with `values.startMm` comes by itself
 * @param {object[]} [o.care] - events of this hair, see events.js: `cutloose`, `pluck`, `snap`, `shed` and `childbirth` work on it; the others only move hair that lies together
 */
export class Loose{
 #cut;#acts;#left
 constructor({seed,values,count,who,area,thick,time,long,touched=[],pulls=[],cuts=[],care=[]}){
  this.values=values;this.count=count;this.who=who
  this.clock=new Clock({seed,values,count,who,area,thick,time,touched,pulls});this.#acts=[{day:0,mm:values.startMm,broken:true},...cuts,...care.filter(e=>['cutloose','pluck','snap','shed','childbirth'].includes(e.kind))].sort((a,b)=>a.day-b.day)
  /** Share of the first cut that is left of the hair of each hole, because its end broke off. The same draw as in loc.js. */
  this.#left=Float64Array.from({length:count},(_,k)=>(long?long[k]:1)*pow(draw(seed,P.cut,who[k]),values.startUneven))
  /** Hair that was cut off the present hair of each hole [mm]. */
  this.#cut=new Float64Array(count);this.day=-1;this.to(0)
 }
 /** Goes to a day. What happens on a day happens before the hairs grow on, in the order of the list. */
 to(day){
  if(day<this.day){this.#cut.fill(0);this.day=-1;this.clock.forget()}
  for(const c of this.#acts)if(c.day>this.day&&c.day<=day){this.#move(c.day);if(c.kind==='snap'){const left=k=>Array.isArray(c.leftMm)?c.leftMm[c.holes.indexOf(k)]:c.leftMm;for(const k of this.clock.pick(c,k=>this.length(k)>left(k)+1e-6))this.#cut[k]=this.clock.made(k)-left(k)}else if(c.mm===undefined)this.clock.happen(c);else for(let k=0;k<this.count;k++)this.#cut[k]=max(this.#cut[k],this.clock.made(k)-c.mm*(c.broken?this.#left[k]:1))}
  this.#move(day);this.day=day;return this
 }
 #move(day){const before=this.clock.generation.slice();this.clock.to(day);for(let k=0;k<this.count;k++)if(this.clock.generation[k]!==before[k])this.#cut[k]=0}
 /** Length that stands out of the skin today [mm], 0 for an empty hole. */
 length(k){const c=this.clock;return c.phase(k)===phases.empty?0:max(0,c.made(k)-this.#cut[k])}
 /** Hair that was made before the present tip [mm]: 0 for a hair that was never cut. */
 tipAt(k){return this.#cut[k]}
 phase(k){return this.clock.phase(k)}
 generation(k){return max(0,this.clock.generation[k])}
 /** Thickness at a place `m` [mm made before it] against the full thickness of this hair. */
 thick(k,m){const c=this.clock,made=c.made(k);return thickness(this.values,m,min(1,(c.stops[k]>c.born[k]?(min(this.day,c.stops[k])-c.born[k])/(c.stops[k]-c.born[k]):0)*(made>0?m/made:0)))}
}
