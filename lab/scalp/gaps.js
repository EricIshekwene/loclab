// A hair on the surface of a loc that a hand has pulled out is drawn on its own. The stretch
// where it lay must then disappear from the drawing of the loc. This file finds that stretch
// among the points of a drawing. The graphics card leaves it out, see `fateCheck` in
// src/viewer/hair-materials.ts.
const {max,min}=Math
const tiny=1e-3

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'gaps-short',where:'gapsOf',what:'Between two gaps in one hair a rest that has no point of the drawing in it is hidden as well. Of a gap that lies between two neighbouring points of a drawing made of ribbons only the hair before it is still drawn.',why:'The graphics card draws a hair from point to point.',effect:'None up close, where every generated point is drawn. From further away up to 5 mm of one hair can be missing.',evidence:'derived'}
]

/** Place of a drawn point along its loc.
 * @param {object} strands - hairs of one loc, result of `packHairs` in lab/strands.js
 * @param {(Uint32Array|undefined)} strands.pack - points packed into four words of 32 bits, used when `place` is missing [none]
 * @param {(Float32Array|undefined)} strands.place - points as four plain numbers, the fourth is the joint [mm, none]
 * @param {number} strands.joints - number of the last joint of the guide [none]
 * @param {number} v - number of the point [none]
 * @returns {number} joint of the guide, with a fraction [none]
 * @equation packed: (a / 32767 / 2 + 1 / 2) x joints, a = fourth number of the point in 16 bits
 * @source `packHairs` in lab/strands.js
 * @limits packed drawings: to 1/65534 of the loc
 */
export const jointOf=({pack,place,joints},v)=>place?place[4*v+3]:((pack[4*v+1]>>16)/32767*.5+.5)*joints

/** Which points of a drawing lie in a stretch of hair that was pulled out.
 * @param {object} strands - hairs of one loc, result of `packHairs` in lab/strands.js [none]
 * @param {object[]} list - entries {kind, number, from, to, whole}, see `bare` in lab/scalp/surface-pull.js: which hair; first and last joint of the stretch; true when it is the whole hair [none]
 * @returns {number[][]} entries [a, b, stop, go], sorted: number of the first point in the gap; number after the first point behind it; place where the hair stops before the gap, as number of a point with a fraction, a - 1 when nothing of it is drawn before; place where it goes on, with a minus sign, -(last + 1) when nothing comes behind [none]
 * @equation stop = i + (from - j_i) / (j_(i+1) - j_i), the same for the other end, j = joint of a point
 * @source geometry
 * @limits gaps-short; along a hair that is only free in part the joints must grow, as they do for all hairs that run along the loc
 */
export function gapsOf(strands,list){
 const {parts}=strands,wanted=new Map(),rows=[]
 for(const {kind,number,from,to,whole} of list){
  const key=4*number+kind,all=wanted.get(key)??[]
  all.push(whole?[-Infinity,Infinity]:[from,to]);wanted.set(key,all)
 }
 if(!wanted.size)return rows
 // Stretches that follow each other are one gap.
 for(const [key,all] of wanted){
  const joined=[]
  for(const [from,to] of all.sort((a,b)=>a[0]-b[0])){const last=joined.at(-1);if(last&&from<=last[1]+tiny)last[1]=max(last[1],to);else joined.push([from,to])}
  wanted.set(key,joined)
 }
 /** Place of a joint between a point and the one before it.
  * @param {number} v - number of the point [none]
  * @param {number} joint - the joint [none]
  * @returns {number} number of a point, with a fraction [none]
  * @equation see `gapsOf`
  * @source geometry
  * @limits none
  */
 const between=(v,joint)=>{const a=jointOf(strands,v-1),b=jointOf(strands,v);return v-1+min(1,max(0,(joint-a)/max(1e-9,b-a)))} // not a limit: the place is between the two points, and two points at one joint are no reason to divide by 0
 for(let q=0;q<parts.length;q+=3){
  const gaps=wanted.get(parts[q]),first=parts[q+1],last=first+parts[q+2]-1
  if(!gaps)continue
  let before=null
  for(const [from,to] of gaps){
   if(to<=jointOf(strands,first)+tiny&&to<Infinity)continue
   let a=first
   while(a<=last&&jointOf(strands,a)<=from+tiny)a++
   if(a>last)continue
   let b=a
   while(b<last&&jointOf(strands,b)<to-tiny)b++
   const stop=a===first?first-1:between(a,from),go=jointOf(strands,b)<to-tiny?last+1:between(b,to)
   if(before&&a<before[1]){before[1]=b+1;before[3]=-go}
   else rows.push(before=[a,b+1,stop,-go])
  }
 }
 return rows.sort((a,b)=>a[0]-b[0])
}
