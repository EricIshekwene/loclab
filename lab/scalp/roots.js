// From the drawn hairs of a loc to the list of roots that hold it. A hair holds the
// loc when its root is in the skin and its other end is caught in the loc. Hairs
// with a loose end, empty pores and hairs that were cut, snapped or pulled out
// before are left out, and are counted.

import {rootKeys} from './strand.js'

const {hypot}=Math

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'roots-drawn-length',where:'rootsOf',what:'The length of a hair between pore and loc is the length of the drawn hair.',why:'The growth module draws every hair with the length it has produced. There is no second book of lengths.',effect:'Slack, and with it the order in which hairs take up a pull, follows the drawing.',evidence:'derived'},
 {id:'roots-caught',where:'rootsOf',what:'In a loc of the older kind, which is drawn without what lies inside, a hair is either caught at its last drawn point or loose. It never slides along the loc.',why:'How strongly a loc holds its hairs was never measured. The growth engine works it out from windings and length, and only locs that it has grown have them, see hold.js.',effect:'In truth many hairs of such a loc would slip out of it before their root gives way.',evidence:'assumption'}
]

/** Collects the roots of one loc.
 * @param {object} options - the drawn hairs and what is known about each root [see below]
 * @param {ArrayLike} options.points - drawn points, hair after hair [mm]
 * @param {number} options.stride - numbers from one point to the next in that list: 3 or 6 [none]
 * @param {number} options.steps - pieces per hair; a hair has one point more [none]
 * @param {ArrayLike} options.lengths - length of every hair, 0 for an empty pore [mm]
 * @param {ArrayLike} options.loose - 1 for hairs whose end is not caught in the loc [none]
 * @param {object} options.records - result of `rootRecords` for the same hairs [um, none]
 * @param {Function} options.placeOf - placeOf(point, out) -> scalp angles [rad]
 * @param {(Set|null)} options.lost - numbers of the hairs that no longer hold [none]
 * @param {(ArrayLike|null)} options.generation - number of the hair in its pore [none]
 * @param {(object|null)} options.hold - {force, give, hidden} for every hair of the loc and opens, one number, see `Hold` in hold.js; null where nobody knows them [N, mm, mm, N]
 * @returns {object} {count, serial, place, uv 2n, pore 3n, end 3n, contour, generation, neck, left, hold, and an array for everything in `rootKeys`}: serial = number of the hair in its loc; place = place in this list for every hair of the loc, -1 when left out; neck = middle of all ends [mm]; left = {loose, empty, lost} counts; hold = what `Hold` takes, for the hairs of this list, or null [none, rad, mm, um]
 * @equation neck = mean of the ends
 * @source this file
 * @limits roots-drawn-length, roots-caught
 */
export function rootsOf({points,stride,steps,lengths,loose,records,placeOf,lost=null,generation=null,hold=null}){
 const all=lengths.length,serials=[],left={loose:0,empty:0,lost:0},place=new Int32Array(all).fill(-1)
 for(let k=0;k<all;k++){
  if(lost?.has(k))left.lost++
  else if(!(lengths[k]>0))left.empty++
  else if(loose[k])left.loose++
  else{place[k]=serials.length;serials.push(k)}
 }
 const n=serials.length,uv=new Float64Array(2*n),pore=new Float64Array(3*n),end=new Float64Array(3*n),contour=new Float64Array(n),neck=[0,0,0],at=[0,0],p=[0,0,0],born=new Float64Array(n)
 const out={count:n,serial:Int32Array.from(serials),place,uv,pore,end,contour,generation:born,neck,left,hold:hold&&{opens:hold.opens,force:Float64Array.from(serials,k=>hold.force[k]),give:Float64Array.from(serials,k=>hold.give[k]),hidden:Float64Array.from(serials,k=>hold.hidden[k])}}
 for(const key of rootKeys)out[key]=new Float64Array(n)
 for(let i=0;i<n;i++){
  const k=serials[i],a=k*(steps+1)*stride,b=a+steps*stride
  for(let c=0;c<3;c++){p[c]=pore[3*i+c]=points[a+c];end[3*i+c]=points[b+c];neck[c]+=points[b+c]/n}
  placeOf(p,at);uv[2*i]=at[0];uv[2*i+1]=at[1]
  contour[i]=lengths[k];born[i]=generation?.[k]??0 // not a limit: without growth cycles every hair is the first of its pore
  for(const key of rootKeys)out[key][i]=records[key][k]
 }
 return out
}

/** How far along the loc its root hairs reach.
 * @param {number[][]} line - points of the loc from pore to tip [mm]
 * @param {Float64Array} end - ends of the root hairs, 3 per hair [mm]
 * @param {number} share - share of the hairs that end before the answer [share]
 * @returns {number} length along the loc [mm]
 * @equation nearest place of every end on the line; the value at `share` of the sorted list
 * @source geometry
 * @limits none
 */
export function reachOf(line,end,share){
 const n=end.length/3,arcs=new Float64Array(n)
 for(let i=0;i<n;i++){
  let best=Infinity,at=0
  for(let j=1,arc=0;j<line.length;j++){
   const a=line[j-1],b=line[j],x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],long=hypot(x,y,z),p=end[3*i]-a[0],q=end[3*i+1]-a[1],r=end[3*i+2]-a[2]
   const t=Math.min(1,Math.max(0,(p*x+q*y+r*z)/(long*long||1))),far=hypot(p-t*x,q-t*y,r-t*z) // not a limit: the nearest place of a piece lies between its two ends; a piece without length has only one
   if(far<best){best=far;at=arc+t*long}
   arc+=long
  }
  arcs[i]=at
 }
 arcs.sort()
 return n?arcs[Math.floor(share*(n-1))]:0 // not a limit: a loc without root hairs is reached by none
}

/** Point of a line at a length from its start.
 * @param {number[][]} line - points [mm]
 * @param {number} arc - length from the first point [mm]
 * @returns {number[]} point; beyond the end the last piece runs on [mm]
 * @equation straight between points
 * @source geometry
 * @limits none
 */
export function pointAt(line,arc){
 let left=arc
 for(let j=1;j<line.length;j++){
  const a=line[j-1],b=line[j],long=hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
  if(left<=long||j===line.length-1)return a.map((x,c)=>x+(b[c]-x)*left/(long||1)) // not a limit: guards 0/0
  left-=long
 }
 return line[0].slice()
}
