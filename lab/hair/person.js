// A person: one value for every variable, drawn from the spreads that were measured, or locked.
import {bellAt,draw,nameNumber,purposes as P,shareBelow} from './random.js'
import {exp} from './mathx.js'
import {alone,variable,variables} from './variables.js'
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

/** Can a value of this row be a little larger or smaller? Choices can't, and neither can a number that is the same for everybody. */
export const movable=v=>!v.options&&v.spread.law!=='shares'&&!(v.spread.law==='even'&&v.spread.high<=v.spread.low)
/** One draw for a row. Every row has draws of its own, so locking one never moves another that does not depend on it.
 * @param {object} v - row of `variables` @param {number} seed - number of the person @param {object} values - values of the rows before it
 * @param {number} [move] - so many standard deviations this person lies above its draw, see `moves` in `drawPerson`. Choices stay as they were drawn
 * @equation bell: value + sd z; logbell: value exp(sd z - sd^2/2) x given; even: low + (high - low) u; a value outside min and max is drawn again, up to 40 times. A moved value: z + move, and u from that z; it ends at min and max
 */
function drawn(v,seed,values,move=0){
 const {spread:s}=v,who=nameNumber(v.key),plain=n=>draw(seed,P.person,who,n),factor=s.given?s.given(values):1
 const once=(n,m)=>{
  const z=()=>bellAt(plain(n))+m,u=()=>m?shareBelow(z()):plain(n)
  return s.law==='bell'?v.value*factor+s.sd*z():s.law==='logbell'?v.value*factor*exp(s.sd*z()-s.sd*s.sd/2):s.law==='even'?s.low+(s.high-s.low)*u()
   :s.law==='mix'?(plain(1000)<s.share?s.low+(s.high-s.low)*u():s.else[0]+(s.else[1]-s.else[0])*u()):s.of(values,{bell:z,even:u})
 }
 if(s.law==='shares'){let x=plain(0)*s.shares.reduce((a,b)=>a+b,0),i=0;while(i<s.shares.length-1&&x>=s.shares[i])x-=s.shares[i++];return i}
 if(v.options)return min(v.options.length-1,floor(plain(0)*v.options.length)) // every choice equally often
 let n=0,x=once(0,0);while(n<40&&(x<v.min||x>v.max))x=once(++n,0)
 if(move)x=once(n,move);x=max(v.min,min(v.max,x));return v.step===1&&v.kind==='input'?round(x):x
}

/** How many locs people wear. Makers of locs count 20 to 50 thick ones on a head, 51 to 100 middle ones, up to 150 small ones and 150 to more than 400 thin ones. How many people wear which, nobody has counted. `freely` = share of those who leave their hair alone that also have no parts (assumption, nobody has counted it). */
export const worn=Object.freeze({locs:110,spread:.45,least:5,most:800,freely:.75})
/** Number of locs on the head of a random person.
 * @equation 110 exp(.45 z), a whole number from 5 to 800 @param {number} seed - number of the person @returns {number} locs
 */
export const wornLocs=seed=>max(worn.least,min(worn.most,round(worn.locs*exp(worn.spread*bellAt(draw(seed,P.person,nameNumber('count'),0))))))
/** Has a random person no parts? Only somebody who leaves the hair alone. @param {number} seed - number of the person @param {number} start - how the locs begin, see `start` in variables.js */
export const partless=(seed,start)=>start===alone&&draw(seed,P.person,nameNumber('pattern'),0)<worn.freely

/** The value of one row at a move of so many standard deviations, for a person whose other values are known. @param {string} key @param {number} seed @param {object} values - of the person @param {number} move */
export const movedTo=(key,seed,values,move)=>drawn(variable[key],seed,values,move)

/** Draws a person.
 * @param {number} seed - number of the person, a whole number
 * @param {object} [o]
 * @param {object} [o.locked] - values that are fixed, by name; `head` may hold measures of the head (lab/shape)
 * @param {boolean} [o.checking] - true only in the final check, see `keptAside`
 * @param {object} [o.moves] - by name, how many standard deviations a value lies above the one that was drawn. For a row with a formula of its own (`of` in variables.js) it is the draw that goes into the formula. Somebody who looks for a head with a certain result moves it as little as possible (search.js)
 * @returns {object} one value for every variable, `seed`, and `head` with the measures of the head [mm, degrees]
 */
export function drawPerson(seed,{locked={},checking=false,moves={}}={}){
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw new Error('The number of a head is a whole number from 0 to 4294967295.')
 if(keptAside(seed)&&!checking)throw new Error(`Head ${seed} is kept aside for the final check. Please take another number.`)
 for(const [k,x] of Object.entries(locked))if(k!=='head'){const bad=wrong(k,x);if(bad)throw new Error(bad)}
 const out={seed};for(const v of variables)out[v.key]=locked[v.key]??drawn(v,seed,out,moves[v.key])
 const {sex,...measures}=locked.head??{}
 out.head=drawHead(seed,{...measures,sex:sex??(out.sex===1?'male':'female')},undefined,(text,n=0)=>draw(seed,P.shape,nameNumber(text),n))
 return out
}
