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
 {id:'roots-caught',where:'rootsOf',what:'In a loc of the older kind, which is drawn without what lies inside, a hair is either caught at its last drawn point or loose. It never slides along the loc.',why:'How strongly a loc holds its hairs was never measured. The growth engine works it out from windings and length, and only locs that it has grown have them, see hold.js.',effect:'In truth many hairs of such a loc would slip out of it before their root gives way.',evidence:'assumption'},
 {id:'roots-within',where:'rootsOf, joinAt, shortest',what:'A hair that runs further along its loc than the first piece that moves with the neck is tied to the loc at the end of that piece, but never closer to its pore than 5 mm of hair. The rest of the hair counts as a part of the loc.',why:'With new growth the drawn root hairs lie along the loc, after a year for up to 100 mm. There the loc bends. Tied at their far ends to a piece that only turns as a whole, they would hold it like long levers.',effect:'The pull of such a hair reaches the loc at one place about 15 mm from the skin and not spread along it. After one and two years 95 of 100 hairs are tied within 7 mm of the end of that piece. Hairs of a loc that lies along the skin can come to it a little higher up and are tied there, the farthest in 81 locs 24 mm from it.',evidence:'assumption'}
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
 * @param {(number[][]|null)} options.line - points of the loc at rest from pore to tip; only needed with `within` [mm]
 * @param {number} options.within - length along the loc beyond which no hair is tied to it [mm]
 * @param {(object|null)} options.hold - {force, give, hidden} for every hair of the loc and opens, one number, see `Hold` in hold.js; null where nobody knows them [N, mm, mm, N]
 * @returns {object} {count, serial, place, uv 2n, pore 3n, end 3n, contour, generation, neck, left, hold, and an array for everything in `rootKeys`}: serial = number of the hair in its loc; place = place in this list for every hair of the loc, -1 when left out; neck = middle of all ends [mm]; left = {loose, empty, lost} counts; hold = what `Hold` takes, for the hairs of this list, or null [none, rad, mm, um]
 * @equation neck = mean of the ends
 * @source this file
 * @limits roots-drawn-length, roots-caught, roots-within
 */
export function rootsOf({points,stride,steps,lengths,loose,records,placeOf,lost=null,generation=null,hold=null,line=null,within=Infinity}){ // not a limit: without a length every hair is tied where its drawing ends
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
 const course=within<Infinity?courseOf(line):null,top=course&&pointAt(line,within)
 for(let i=0;i<n;i++){
  const k=serials[i],a=k*(steps+1)*stride,b=a+steps*stride
  const joint=course?joinAt(points,a,stride,steps,course,within,top):null
  for(let c=0;c<3;c++){p[c]=pore[3*i+c]=points[a+c];end[3*i+c]=joint?joint.at[c]:points[b+c];neck[c]+=end[3*i+c]/n}
  placeOf(p,at);uv[2*i]=at[0];uv[2*i+1]=at[1]
  contour[i]=joint?lengths[k]*joint.share:lengths[k];born[i]=generation?.[k]??0 // not a limit: without growth cycles every hair is the first of its pore
  for(const key of rootKeys)out[key][i]=records[key][k]
 }
 return out
}

/** The line of a loc, laid out for many searches.
 * @param {number[][]} line - points of the loc from pore to tip [mm]
 * @returns {object} {points, arc, count}: points = x, y and z of every point, arc = length along the loc up to every point, count = number of pieces [mm, mm, none]
 * @equation arc = sum of the pieces before
 * @source none, bookkeeping
 * @limits none
 */
function courseOf(line){
 const count=line.length-1,arc=new Float64Array(count+1)
 for(let j=0;j<count;j++)arc[j+1]=arc[j]+hypot(line[j+1][0]-line[j][0],line[j+1][1]-line[j][1],line[j+1][2]-line[j][2])
 return {points:Float64Array.from(line.flat()),arc,count}
}

/** How far up along a loc a point lies.
 * @param {object} course - the loc, see `courseOf` [as in `courseOf`]
 * @param {number} px - the point, x [mm]
 * @param {number} py - y [mm]
 * @param {number} pz - z [mm]
 * @param {number} from - length along the loc from which on it is looked for [mm]
 * @param {number} to - length along the loc up to which it is looked for [mm]
 * @returns {number} length along the loc to its place that is nearest to the point [mm]
 * @equation nearest place of every piece, t = clamp((p - a) . (b - a) / |b - a|^2); the nearest of all
 * @source geometry
 * @limits none
 */
function arcAt(course,px,py,pz,from=0,to=Infinity){ // not a limit: without a range the whole loc is searched
 const {points,arc,count}=course
 let best=Infinity,at=0,j=0
 while(j<count-1&&arc[j+1]<from)j++
 for(;j<count&&arc[j]<=to;j++){
  const a=3*j,x=points[a+3]-points[a],y=points[a+4]-points[a+1],z=points[a+5]-points[a+2],p=px-points[a],q=py-points[a+1],r=pz-points[a+2]
  const t=Math.min(1,Math.max(0,(p*x+q*y+r*z)/(x*x+y*y+z*z||1))),far=(p-t*x)**2+(q-t*y)**2+(r-t*z)**2 // not a limit: the nearest place of a piece lies between its two ends; a piece without length has only one
  if(far<best){best=far;at=arc[j]+t*(arc[j+1]-arc[j])}
 }
 return at
}

/** Shortest piece of a hair between its pore and the place where it is tied to the loc, when it is tied before its drawn end.
 * @returns {number} length [mm]
 * @equation none, a choice
 * @source a much shorter hair would hold the loc like a stiff wire; the shortest pieces that the drawn hairs of a usual head have are 6 to 8 mm long
 * @limits roots-within
 */
export const shortest=5

/** Where a drawn hair passes the height up to which hairs are tied to their loc.
 * @param {ArrayLike<number>} points - drawn points, hair after hair [mm]
 * @param {number} a - place of the first number of the hair in that list [none]
 * @param {number} stride - numbers from one point to the next [none]
 * @param {number} steps - pieces of the hair [none]
 * @param {object} course - the loc, see `courseOf` [as in `courseOf`]
 * @param {number} within - that height, as a length along the loc [mm]
 * @param {number[]} top - the point of the loc at that height [mm]
 * @returns {(object|null)} {at, share}: the place [mm], and the share of the drawn hair that lies before it [share]; null for a hair that ends below
 * @equation the hair is followed from its far end, which lies in the loc, down to the first piece that begins lower, see `arcAt`; straight between both ends of this piece. Every further place on the loc is looked for near the last one, within 10 mm and three times the piece of hair between them. Not followed from the pore, and not looked for along the whole loc: a loc that bends over and hangs down comes close to some of its own pores again. A hair that came less than half as close to that point of the loc within the last 10 mm above has left the loc there, and is tied there
 * @source geometry
 * @limits roots-within
 */
function joinAt(points,a,stride,steps,course,within,top){
 const arcs=new Float64Array(steps+1),long=Float64Array.from({length:steps},(_,i)=>{const b=a+i*stride,c=b+stride;return hypot(points[c]-points[b],points[c+1]-points[b+1],points[c+2]-points[b+2])}),whole=long.reduce((sum,x)=>sum+x,0)
 /** Distance of a drawn point of the hair from the height up to which hairs are tied.
  * @param {number} i - number of the point [none]
  * @param {number} t - share of the way to the next point [share]
  * @returns {number} distance [mm]
  * @equation |p - top|
  * @source geometry
  * @limits none
  */
 const away=(i,t=0)=>{const b=a+i*stride,c=b+(t>0?stride:0);return hypot(points[b]+t*(points[c]-points[b])-top[0],points[b+1]+t*(points[c+1]-points[b+1])-top[1],points[b+2]+t*(points[c+2]-points[b+2])-top[2])} // not a limit: at a drawn point itself
 let k=steps+1,near=Infinity,left=0
 // From the far end down to the first point that lies lower.
 while(k>0){
  const b=a+--k*stride,last=arcs[k+1],span=k<steps?10+3*long[k]:0 // not a limit: the far end is looked for along the whole loc
  arcs[k]=span?arcAt(course,points[b],points[b+1],points[b+2],last-span,last+span):arcAt(course,points[b],points[b+1],points[b+2])
  if(arcs[k]<within){k++;break}
  if(arcs[k]<within+10){const far=away(k);if(far<near){near=far;left=k}}
 }
 if(k>steps)return null
 let i=k?k-1:0,t=k?(within-arcs[i])/(arcs[k]-arcs[i]):0 // not a limit: a hair that lies above all the way passes the height at its pore
 if(near<away(i,t)/2){i=left;t=0}
 let below=t>0?t*long[i]:0 // not a limit: a hair that is tied at its far end has no piece behind that end
 for(let j=0;j<i;j++)below+=long[j]
 below=Math.min(whole,Math.max(shortest,below))
 let j=0,rest=below
 while(j<steps-1&&rest>long[j])rest-=long[j++]
 const b=a+j*stride,s=long[j]?rest/long[j]:0 // not a limit: two drawn points in the same place
 return {at:[0,1,2].map(c=>points[b+c]+s*(points[b+stride+c]-points[b+c])),share:below/whole}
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
 const n=end.length/3,course=courseOf(line),arcs=Float64Array.from({length:n},(_,i)=>arcAt(course,end[3*i],end[3*i+1],end[3*i+2])).sort()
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
