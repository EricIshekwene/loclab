// Loose hair: every hole of a piece of scalp with its clock, the length its hair has today, and what was cut or pulled.
import {Clock,phases} from './clock.js'
import {thickness} from './fibre.js'
import {pow} from './mathx.js'
import {draw,purposes as P} from './random.js'
const {max,min}=Math

/** Number of a hole that stays the same whatever piece of the scalp is asked for: hair group times 64 plus place in the group, as in lab/scalp/follicle.js.
 * @param {{unit:Int32Array,count:number}} records - result of `rootRecords`
 */
export function holesOf({unit,count}){const seen=new Map(),out=new Int32Array(count);for(let k=0;k<count;k++){const n=seen.get(unit[k])??0;seen.set(unit[k],n+1);out[k]=unit[k]*64+n}return out}

/** Loose hair of some holes from day 0 on.
 * @param {object} o
 * @param {number} o.seed - number of the head @param {object} o.values - values of the person @param {number} o.count - how many holes
 * @param {Int32Array} o.who - number of each hole @param {ArrayLike<number>} [o.wide] - width of the hair of each hole [um] @param {ArrayLike<number>} [o.thin] - its thickness [um]
 * @param {ArrayLike<number>} [o.area] - speed of the area against the mean of the head
 * @param {{who:number,day:number,kind:string}[]} [o.touched] - hairs that were plucked or shocked @param {{day:number,share:number}[]} [o.pulls] - washing and combing
 * @param {{day:number,mm:number}[]} [o.cuts] - days on which all hair was cut to a length; day 0 with `values.startMm` comes by itself
 * @param {object[]} [o.care] - events of this hair, see events.js: `cutloose`, `pluck`, `snap`, `shed` and `childbirth` work on it; the others only move hair that lies together
 */
export class Loose{
 #cut;#acts;#left
 constructor({seed,values,count,who,wide,thin,area,touched=[],pulls=[],cuts=[],care=[]}){
  this.values=values;this.count=count;this.who=who;let thick
  if(wide){thick=new Float64Array(count);let sum=0;for(let k=0;k<count;k++)sum+=thick[k]=(wide[k]*(thin?thin[k]:wide[k]))**.5;for(let k=0;k<count;k++)thick[k]*=count/sum}
  // White hairs grow 10 % faster (01-A33). Which holes are white comes from one draw per hole, so a hole turns white once and stays so.
  this.white=Uint8Array.from({length:count},(_,k)=>draw(seed,P.look,who[k])<values.whiteShare?1:0);const speed=Float64Array.from({length:count},(_,k)=>(area?area[k]:1)*(this.white[k]?1.1:1))
  this.clock=new Clock({seed,values,count,who,area:speed,thick,touched,pulls});this.#acts=[{day:0,mm:values.startMm,broken:true},...cuts,...care.filter(e=>['cutloose','pluck','snap','shed','childbirth'].includes(e.kind))].sort((a,b)=>a.day-b.day)
  /** Share of the first cut that is left of the hair of each hole, because its end broke off. The same draw as in loc.js. */
  this.#left=Float64Array.from({length:count},(_,k)=>pow(draw(seed,P.cut,who[k]),values.startUneven))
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
