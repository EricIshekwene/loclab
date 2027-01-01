// One number that stands for a loc or a whole head, the same in Node and in every browser. If a single bit of a single
// hair differs, the number differs.
import {footprint} from '../follicles.js'
import {grownTo} from './grown.js'
const {imul}=Math

/** Running checksum over numbers and texts: 64 bits in two halves. */
export class Checksum{
 #a=0x9e3779b9|0;#b=0x7f4a7c15|0;#n=0
 #word(k){
  this.#a=imul(this.#a^k,0x85ebca6b);this.#a=this.#a<<13|this.#a>>>19;this.#b=imul(this.#b+k|0,0xc2b2ae35);this.#b=this.#b<<17|this.#b>>>15;this.#a=this.#a+this.#b|0;this.#n++
 }
 /** Adds every bit of a list of numbers. @param {ArrayLike<number>} list */
 numbers(list){const f=list instanceof Float64Array?list:Float64Array.from(list),w=new Uint32Array(f.buffer,f.byteOffset,2*f.length);for(let i=0;i<w.length;i++)this.#word(w[i]);this.#word(f.length);return this}
 text(t){for(let i=0;i<t.length;i++)this.#word(t.charCodeAt(i));this.#word(t.length);return this}
 get value(){let a=this.#a^this.#n,b=this.#b;const mix=()=>{a=imul(a^a>>>16,0x85ebca6b);a^=a>>>13;b=imul(b^b>>>15,0xc2b2ae35);b^=b>>>16};mix();a=a+b|0;mix();return ((a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0'))}
}
/** Everything a grown loc is today: its pieces, its holes, every hair that it still holds, and the clock of every hole.
 * The first setting of the last call (day from which the fast program counted) is no property of the loc and stays out. */
export function locSum(loc,sum=new Checksum()){
 const {own,clock,apart}=loc.copy(),[settings,...lists]=own;settings[8]=0;sum.numbers(settings);for(const l of lists)sum.numbers(l)
 for(const name of ['generation','born','stops','ready','falls','next','speed'])sum.numbers(clock[name]);sum.text(JSON.stringify(apart,(_,x)=>x instanceof Set?[...x]:x instanceof Map?[...x]:ArrayBuffer.isView(x)?[...x]:x));return sum
}
/** Checksum of all grown locs of a case, with the shape in which they hang.
 * @param {object[]} guides - locs with their `line`, or sections @param {object} s - settings of the case
 * @returns {{all:string,locs:Record<string,string>}}
 */
export function headSum(guides,s){
 const all=new Checksum(),locs={};for(const h of guides){const one=locSum(grownTo(h,s,footprint(h,s).hairs).loc);if(h.line)for(const p of h.rest??h.line)one.numbers(p);if(h.radii)one.numbers(h.radii);locs[h.id]=one.value;all.text(h.id).text(one.value)}
 return {all:all.value,locs}
}
