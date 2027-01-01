// A person: one value for every variable, drawn from the spreads that were measured, or locked.
import {bellAt,draw,nameNumber,purposes as P} from './random.js'
import {exp} from './mathx.js'
import {variable,variables} from './variables.js'
import {drawHead} from '../shape/population.js'
const {floor,max,min,round}=Math

/** Heads that were kept aside before the engine was written. They are looked at once, at the very end (docs: "Checks"). */
export const keptAside=seed=>seed>=9001&&seed<=9112

/** Checks one value.
 * @returns {string|null} what is wrong, in words
 */
export function wrong(key,value){
 const v=variable[key];if(!v)return `There is no variable "${key}".`
 if(typeof value!=='number'||!Number.isFinite(value))return `${v.label} has to be a number.`
 return value<v.min||value>v.max?`${v.label} goes from ${v.min} to ${v.max}${v.unit?' '+v.unit:''}, not ${value}.`:null
}

/** One draw for a row. Every row has draws of its own, so locking one never moves another that does not depend on it.
 * @param {object} v - row of `variables` @param {number} seed - number of the person @param {object} values - values of the rows before it
 * @equation bell: value + sd z; logbell: value exp(sd z - sd^2/2) x given; even: low + (high - low) u; a value outside min and max is drawn again, up to 40 times
 */
function drawn(v,seed,values){
 const {spread:s}=v,who=nameNumber(v.key),u=n=>draw(seed,P.person,who,n),z=n=>bellAt(u(n)),factor=s.given?s.given(values):1
 const once=n=>s.law==='bell'?v.value*factor+s.sd*z(n):s.law==='logbell'?v.value*factor*exp(s.sd*z(n)-s.sd*s.sd/2):s.law==='even'?s.low+(s.high-s.low)*u(n)
  :s.law==='mix'?(u(1000)<s.share?s.low+(s.high-s.low)*u(n):s.else[0]+(s.else[1]-s.else[0])*u(n)):s.of(values,{bell:()=>z(n),even:()=>u(n)})
 if(s.law==='shares'){let x=u(0)*s.shares.reduce((a,b)=>a+b,0),i=0;while(i<s.shares.length-1&&x>=s.shares[i])x-=s.shares[i++];return i}
 if(v.options)return min(v.options.length-1,floor(u(0)*v.options.length)) // every choice equally often
 let x=once(0);for(let n=1;n<=40&&(x<v.min||x>v.max);n++)x=once(n)
 x=max(v.min,min(v.max,x));return v.step===1&&v.kind==='input'?round(x):x
}

/** Draws a person.
 * @param {number} seed - number of the person, a whole number
 * @param {object} [o]
 * @param {object} [o.locked] - values that are fixed, by name; `head` may hold measures of the head (lab/shape)
 * @param {boolean} [o.checking] - true only in the final check, see `keptAside`
 * @returns {object} one value for every variable, `seed`, and `head` with the measures of the head [mm, degrees]
 */
export function drawPerson(seed,{locked={},checking=false}={}){
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw new Error('The number of a head is a whole number from 0 to 4294967295.')
 if(keptAside(seed)&&!checking)throw new Error(`Head ${seed} is kept aside for the final check. Please take another number.`)
 for(const [k,x] of Object.entries(locked))if(k!=='head'){const bad=wrong(k,x);if(bad)throw new Error(bad)}
 const out={seed};for(const v of variables)out[v.key]=locked[v.key]??drawn(v,seed,out)
 const {sex,...measures}=locked.head??{}
 out.head=drawHead(seed,{...measures,sex:sex??(out.sex===1?'male':'female')},undefined,(text,n=0)=>draw(seed,P.shape,nameNumber(text),n))
 return out
}
