// Chance without memory.
//
// A usual random generator hands out one number after the other, so the result depends on who asks first. Here every
// number belongs to a question: "this head, growing time, hair 4711, generation 3". The same question always gets the
// same answer, whatever was asked before, in which order, on how many threads, and however the days are cut.
import {exp,log} from './mathx.js'
const {imul,sqrt}=Math

const word=(h,k)=>{k=imul(k,0xcc9e2d51);k=imul(k<<15|k>>>17,0x1b873593);h^=k;return imul(h<<13|h>>>19,5)+0xe6546b64|0}
const last=(h,bytes)=>{h^=bytes;h=imul(h^h>>>16,0x85ebca6b);h=imul(h^h>>>13,0xc2b2ae35);return (h^h>>>16)>>>0}
/** MurmurHash3 (x86, 32 bit) of whole numbers. Its published test numbers are in random.test.mjs.
 * @param {number} seed - 32-bit whole number @param {...number} words - 32-bit whole numbers
 * @returns {number} 0 to 4294967295
 * @source Austin Appleby, SMHasher, public domain
 */
export const hash=(seed,...words)=>{let h=seed|0;for(const k of words)h=word(h,k|0);return last(h,4*words.length)}

/** What a number is drawn for. Never change or reuse a value: every head would change. */
export const purposes={person:1,habit:2,phase:3,total:4,age:5,grow:6,rest:7,gap:8,hasGap:9,wait:10,speed:11,short:12,start:13,lost:14,curl:15,curlAlong:16,hand:17,flip:18,flipAt:19,
 lean:20,clump:21,width:22,shape:23,tip:24,pull:25,area:26,loc:27,day:28,wind:29,partner:30,place:31,hold:32,creep:33,break:34,side:35,noise:36,search:37,twist:38,look:39,season:40,square:41,cut:42,pick:43,later:44,cross:45,tangle:46,plot:47,tight:48,added:49,lengths:50,parts:51}

/** A number between 0 and 1, never exactly 0 or 1.
 * @param {number} seed - number of the head @param {number} purpose - one of `purposes`
 * @param {number} who - hair, hole, loc or person @param {number} which - generation, piece, coil turn @param {number} when - day or count
 * @equation (hash + 0.5) / 2^32
 */
export const draw=(seed,purpose,who=0,which=0,when=0)=>(last(word(word(word(word(seed|0,purpose),who),which),when),16)+.5)/4294967296

/** Value of the bell curve (mean 0, SD 1) below which the share p lies.
 * @equation ratio of two polynomials of degree 7, in three ranges
 * @source Wichura 1988, algorithm AS 241 (PPND16), relative error about 1e-16
 */
export function bellAt(p){
 const q=p-.5
 if(q>=-.425&&q<=.425){const r=.180625-q*q
  return q*(((((((r*2.5090809287301226727e3+3.3430575583588128105e4)*r+6.7265770927008700853e4)*r+4.5921953931549871457e4)*r+1.3731693765509461125e4)*r+1.9715909503065514427e3)*r+1.3314166789178437745e2)*r+3.387132872796366608)/
   (((((((r*5.226495278852854561e3+2.8729085735721942674e4)*r+3.9307895800092710610e4)*r+2.1213794301586595867e4)*r+5.3941960214247511077e3)*r+6.8718700749205790830e2)*r+4.2313330701600911252e1)*r+1)}
 let r=sqrt(-log(q<0?p:1-p)),x
 if(r<=5){r-=1.6
  x=(((((((r*7.74545014278341407640e-4+.0227238449892691845833)*r+.24178072517745061177)*r+1.27045825245236838258)*r+3.64784832476320460504)*r+5.7694972214606914055)*r+4.6303378461565452959)*r+1.42343711074968357734)/
   (((((((r*1.05075007164441684324e-9+5.475938084995344946e-4)*r+.0151986665636164571966)*r+.14810397642748007459)*r+.68976733498510000455)*r+1.6763848301838038494)*r+2.05319162663775882187)*r+1)
 }else{r-=5
  x=(((((((r*2.01033439929228813265e-7+2.71155556874348757815e-5)*r+.0012426609473880784386)*r+.026532189526576123093)*r+.29656057182850489123)*r+1.7848265399172913358)*r+5.4637849111641143699)*r+6.6579046435011037772)/
   (((((((r*2.04426310338993978564e-15+1.4215117583164458887e-7)*r+1.8463183175100546818e-5)*r+7.868691311456132591e-4)*r+.0148753612908506148525)*r+.13692988092273580531)*r+.59983220655588793769)*r+1)}
 return q<0?-x:x
}
/** Share of the bell curve (mean 0, SD 1) that lies below a value: the way back from `bellAt`.
 * @equation 1/2 + e^(-z^2/2) / sqrt(2 pi) x (z + z^3/3 + z^5/(3 5) + z^7/(3 5 7) + ...), until a term no longer counts
 */
export function shareBelow(z){if(z<=-8)return 0;if(z>=8)return 1;let term=z,sum=z;for(let k=3;sum+term!==sum;k+=2){term*=z*z/k;sum+=term}return .5+sum*exp(-z*z/2)/2.5066282746310002}
/** Bell curve draw with mean 0 and SD 1. The largest possible is 6.4. */
export const bell=(seed,purpose,who=0,which=0,when=0)=>bellAt(draw(seed,purpose,who,which,when))

/** Whole number that stands for a text (name of a loc, name of a setting).
 * @equation MurmurHash3 over the character codes
 */
export const nameNumber=text=>{let h=0;for(let k=0;k<text.length;k++)h=word(h,text.charCodeAt(k));return last(h,4*text.length)}
