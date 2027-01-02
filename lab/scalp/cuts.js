// Locs that were cut, as the running simulator handles them.
//
// The guide of a loc stays whole, also after a cut. Its hairs are made, counted and grown as
// before, and what lies beyond the cut is only hidden. What has weight and can touch something
// is the part that is left (cut.js). Both share the joints up to the cut, so there is one line
// that moves and not two that could drift apart.
//
// Joints beyond the cut belong to nothing any more. They go along with the last piece that is
// left, so that the hair there keeps its direction right up to the cut.
//
// Lengths in mm, places in head axes.
import {sectionOf,wholeOf} from './cut.js'
import {stiffPart} from './rods.js'

const {hypot,max,min,sqrt}=Math

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {above: scissors stay at least this far above the part of a loc that moves with its neck [mm]}
 * @equation none, choices
 * @source this file
 * @limits cuts-first
 */
export const choices={above:5}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'cuts-first',where:'firstCut, choices.above',what:'A whole loc can be cut no closer to the skin than 5 mm above the part that moves with its neck, about 21 mm from the skin.',why:'Below that place its hairs are still on their way into the loc. Scissors there cut hair by hair and leave no loc.',effect:'Cutting a loc off at the skin has to be done hair by hair, or with clippers on a head of real hairs.',evidence:'derived'},
 {id:'cuts-short',where:'leftOf',what:'When a loc has become shorter than what was cut off it, because its length was changed afterwards, the shortest stub is left of it.',why:'A cut is remembered from the tip, because a loc grows at its root.',effect:'On such a loc the cut lies nearer to the tip than it did.',evidence:'derived'},
 {id:'cuts-crossing',where:'hairBelow',what:'A hair of a cut loc ends where it meets the cut for the first time. What of it comes back below the cut further on is no longer there.',why:'That piece hangs on nothing but the tangle of the loc, and nobody has measured how long it stays.',effect:'A cut loc of real hairs has lost the short loops near its end.',evidence:'assumption'},
 {id:'cuts-surface',where:'beyond, Simulation.sever',what:'A hair on the surface of a loc that scissors went through cannot be pulled on its own any more, and hairs on the surface of the part that came off cannot either. Hairs that stood out of their loc before the cut are not cut with it.',why:'They are drawn up to the cut, but the simulator knows such a hair only as a whole.',effect:'Up to about 20 mm below a cut some hairs of the surface do not answer the pointer. A single hair that was pulled out of its loc first stays as long as it was.',evidence:'assumption'},
 {id:'cuts-held',where:'Simulation.sever',what:'A hair of the surface that was pulled before the cut and stays on the head holds in its loc as firmly as before it.',why:'How much of it lies in the loc is worked out when it is taken.',effect:'Close to a cut it can hold too firmly.',evidence:'assumption'},
 {id:'cuts-hidden',where:'trail, spread',what:'The joints of a cut loc beyond its cut follow the last piece that is left, stiff as they lay at rest. In the picture, those before and behind a part that came off go straight on.',why:'They are not there any more. Only hairs that end right at the cut look at the next joint.',effect:'None beyond the cut. Within one piece of the loc before it the curve of its hairs can be off by a few hundredths of a millimetre.',evidence:'derived'},
]

/** Where a loc can be cut first, counted from the skin.
 * @param {object} h - guide of the whole loc; h.rest = its joints at rest [mm]
 * @param {number} stemMm - length that belongs to its neck, see `stemMm` in lab/simulation.js [mm]
 * @returns {number} length along the loc [mm]
 * @equation end of the stiff first part, but at least `stemMm`, + `choices.above`
 * @source `stiffPart` in rods.js
 * @limits cuts-first
 */
export const firstCut=(h,stemMm)=>max(stemMm,stiffPart(h.rest,stemMm).arc)+choices.above

/** How much of a loc is left on the head.
 * @param {object} h - guide of the whole loc: id, L, rest [mm]
 * @param {object[]} cuts - all cuts of the head, {id: loc [none], day: when it was done [day], fromTipMm: how far from the tip that the loc would have without any cut [mm]}
 * @param {number} day - day of the case; cuts of later days have not been done yet [day]
 * @param {number} stemMm - as in `firstCut` [mm]
 * @returns {number} length along the loc; its whole length when nothing was cut off [mm]
 * @equation L - the longest `fromTipMm`, but not below `firstCut`: a loc grows at its root, so a cut keeps its distance from the tip
 * @source this file
 * @limits cuts-short
 */
export function leftOf(h,cuts,day,stemMm){
 let off=0
 for(const cut of cuts)if(cut.id===h.id&&cut.day<=day)off=max(off,cut.fromTipMm)
 return off?min(h.L,max(h.L-off,firstCut(h,stemMm))):h.L
}

// What is left of whole guides after a cut: whole guide -> {feed, by: length and makeup -> guide}.
const stumps=new WeakMap()

/** The guide of what is left of a loc. The same cut of the same loc gives the same object.
 * @param {object} whole - guide of the whole loc [mm]
 * @param {number} left - result of `leftOf` [mm]
 * @param {object} options - what the loc is made of, see `balanced` in cut.js [as named there]
 * @param {object} options.base - gravity, stiffness and density of the resting pose [as named there]
 * @param {object} options.scalp - settings of the scalp [as named there]
 * @param {number} options.stemMm - length that belongs to the neck [mm]
 * @returns {object} result of `sectionOf` in cut.js, or the whole guide when nothing was cut off [mm]
 * @equation none, bookkeeping
 * @source cut.js
 * @limits as `sectionOf` in cut.js
 */
export function stumpOf(whole,left,options){
 if(!(left<whole.L))return whole
 const {patch,patchBoxes,feed}=whole,{base,scalp,stemMm}=options,key=JSON.stringify([left,base,scalp,stemMm,patch?patchBoxes:null])
 // Root hairs that have found their way past those of the next loc hold the loc another way.
 let kept=stumps.get(whole)
 if(!kept||kept.feed!==feed)stumps.set(whole,kept={feed,by:new Map()})
 let stump=kept.by.get(key)
 if(!stump)kept.by.set(key,stump=sectionOf(whole,[0,left],options))
 return stump
}

/** Does a part that is left still share its joints with its whole guide?
 * @param {object} part - guide of the part [none]
 * @returns {boolean} false for a guide that was never cut, and after the whole guide has got another line [none]
 * @equation none, comparison of the two objects
 * @source this file
 * @limits none
 */
export const shares=part=>{const whole=wholeOf(part);return whole!==part&&whole.line[0]===part.line[0]}

/** Lets the part that is left move the whole guide: both have the same joints from now on.
 * @param {object} part - guide of the part that is left, result of `stumpOf`; its line, speed and twist become those of the whole guide [mm]
 * @returns {undefined} changes the part; the whole guide has neither speed nor twist afterwards
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
export function lend(part){
 const whole=wholeOf(part),count=part.rest.length
 part.line=whole.line.slice(0,count)
 for(const [name,each] of [['velocity',3],['roll',1]]){
  if(whole[name])part[name]=whole[name].slice(0,each*count);else delete part[name]
  delete whole[name]
 }
}
/** Gives speed and twist of the part that is left back to the whole guide, before it gets another part.
 * @param {object} part - guide of the part that is left [none]
 * @returns {undefined} changes both guides
 * @equation joints beyond the cut have neither
 * @source this file
 * @limits none
 */
export function giveBack(part){
 const whole=wholeOf(part)
 Object.assign(whole,motionOf(part,whole.line.length))
 for(const name of ['velocity','roll']){if(!whole[name])delete whole[name];delete part[name]}
}
/** Speed and twist of a part as its whole guide would have them, for a saved case.
 * @param {object} part - guide of the part [see below]
 * @param {(number[]|undefined)} part.velocity - speed of its joints, 3 per joint; undefined when it has none [mm/s]
 * @param {(number[]|undefined)} part.roll - twist of its pieces, one per joint; undefined when it has none [rad]
 * @param {number} count - number of joints of the whole guide [none]
 * @returns {object} {velocity, roll}, filled up with zeros, or undefined where there is none [mm/s, rad]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
export function motionOf({velocity,roll},count){
 /** Fills a list up with zeros.
  * @param {(number[]|undefined)} list - the list [as given]
  * @param {number} size - wanted length [none]
  * @returns {(number[]|undefined)} a new list of that length [as given]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 const full=(list,size)=>list&&[...list,...new Array(size-list.length).fill(0)]
 return {velocity:full(velocity,3*count),roll:full(roll,count)}
}

/** Puts a loc that was cut where it hangs at rest, without speed and without twist.
 * @param {object} part - guide of the part that is left [mm]
 * @returns {undefined} moves its joints, also in the whole guide
 * @equation joints = those of its resting pose
 * @source cut.js
 * @limits none
 */
export function layDown(part){
 part.rest.forEach((p,j)=>{for(let k=0;k<3;k++)part.line[j][k]=p[k]})
 delete part.velocity;delete part.roll
 trail(part)
}
/** Does a loc lie exactly in a pose?
 * @param {number[][]} line - its joints now [mm]
 * @param {number[][]} rest - the pose [mm]
 * @returns {boolean} true when no joint of the pose is off by more than 0.000001 mm [none]
 * @equation largest difference over all joints and axes
 * @source this file
 * @limits none
 */
export const liesAt=(line,rest)=>rest.every((p,j)=>p.every((x,k)=>Math.abs(x-line[j][k])<1e-6))

/** Lets the joints beyond the cut follow the last piece that is left.
 * @param {object} part - guide of the part that is left [mm]
 * @param {number[][]} line - joints of the whole loc in some pose; the present one if missing [mm]
 * @returns {undefined} moves the joints of this line beyond the part
 * @equation x = end + R (x at rest - end at rest), R = smallest turn from the direction of the last piece at rest to its direction now: R y = c y + a x y + a (a.y) / (1 + c), with a = t0 x t1 and c = t0.t1
 * @source Rodrigues' formula
 * @limits cuts-hidden
 */
export function trail(part,line=wholeOf(part).line){
 const whole=wholeOf(part),last=part.rest.length-1,{rest}=whole
 if(whole===part||last>=line.length-1)return
 const p=line[last],q=line[last-1],u=rest[last],v=rest[last-1],s=[0,0,0],t=[0,0,0]
 let long=0,now=0
 for(let k=0;k<3;k++){s[k]=u[k]-v[k];t[k]=p[k]-q[k];long+=s[k]*s[k];now+=t[k]*t[k]}
 long=sqrt(long);now=sqrt(now)
 for(let k=0;k<3;k++){s[k]/=long;t[k]/=now}
 const a=[s[1]*t[2]-s[2]*t[1],s[2]*t[0]-s[0]*t[2],s[0]*t[1]-s[1]*t[0]],c=s[0]*t[0]+s[1]*t[1]+s[2]*t[2],share=1/max(1e-9,1+c) // not a limit: a piece that points straight back has no smallest turn, and the joints beyond it are hidden
 for(let j=last+1;j<line.length;j++){
  const x=rest[j][0]-u[0],y=rest[j][1]-u[1],z=rest[j][2]-u[2],along=share*(a[0]*x+a[1]*y+a[2]*z),to=line[j]
  to[0]=p[0]+c*x+a[1]*z-a[2]*y+along*a[0]
  to[1]=p[1]+c*y+a[2]*x-a[0]*z+along*a[1]
  to[2]=p[2]+c*z+a[0]*y-a[1]*x+along*a[2]
 }
}

/** The joints of a part that came off, in the numbering of the whole loc. For a picture that has all hairs of the whole loc and shows only those of the part.
 * @param {object} part - guide of a part without a root [mm]
 * @returns {number[][]} one joint for each joint of the whole loc; what lies before and behind the part goes straight on [mm]
 * @equation x_j = x_0 + j (x_1 - x_0) with the two outermost joints of the part at this end
 * @source this file
 * @limits cuts-hidden
 */
export function spread(part){
 const {line,skip:first,_whole:whole}=part,last=first+line.length-1,end=line.length-1,all=[]
 for(let j=0;j<whole.line.length;j++){
  const [i,k,far]=j<first?[0,1,first-j]:j>last?[end,end-1,j-last]:[j-first,j-first,0]
  all.push(far?line[i].map((x,c)=>x+far*(x-line[k][c])):line[i])
 }
 return all
}

/** The outline of a part: its guide with joints exactly where it begins and ends. For everything that asks where hair is, and not how it moves.
 * @param {object} h - guide of any loc or part [mm]
 * @returns {object} the same guide for a loc that was never cut, otherwise a copy whose first and last joint lie at the cuts, L = length between them [mm]
 * @equation end = inner joint + share x way to the outer one; radius the same way
 * @source this file
 * @limits none
 */
export function outlined(h){
 if(!h.ends||h.ends[0]===0&&h.ends[1]===1)return h
 const {line:x,ends:[a,b]}=h,n=x.length-1,r=h.radii??x.map(()=>h.r),line=x.slice(),radii=r.slice() // not a limit: guides of old cases have one radius
 /** A place on a piece.
  * @param {number} j - outer joint of the piece [none]
  * @param {number} s - share along it [share]
  * @returns {number[]} the place [mm]
  * @equation straight between both joints
  * @source geometry
  * @limits none
  */
 const at=(j,s)=>x[j].map((v,k)=>x[j-1][k]+s*(v-x[j-1][k]))
 line[0]=at(1,a);radii[0]=r[0]+a*(r[1]-r[0])
 line[n]=at(n,b);radii[n]=r[n-1]+b*(r[n]-r[n-1])
 return {...h,line,radii,L:h.L*(n-a-1+b)/n}
}

/** Ties between locs that grow into each other, after cuts: every tie holds on to the part that it lies on, and ties of parts that are gone are gone.
 * @param {object[]} links - ties between whole locs, result of `links` in sim-engine.js: {a, i, s, b, j, u, stiff, ref}: number of a loc, number of a piece and share along it, for both sides [none, share]
 * @param {object[]} strands - the whole guides, in the order of these numbers [mm]
 * @param {object[]} bodies - what is left of each of them on the head, in the same order [mm]
 * @param {object[]} loose - parts without a root, which come after them [mm]
 * @returns {object[]} ties with the numbers of the parts, in the order [...bodies, ...loose] [as in links]
 * @equation piece of the part = piece of the whole loc - joints before the part
 * @source this file
 * @limits none
 */
export function tiesOf(links,strands,bodies,loose){
 if(!loose.length&&bodies.every((h,k)=>h===strands[k]))return links
 /** Finds the part that a place lies on.
  * @param {number} a - number of the loc [none]
  * @param {number} i - number of the piece [none]
  * @param {number} s - share along it [share]
  * @returns {(number[]|null)} number of the part and of the piece in it; null when that part is gone [none]
  * @equation from <= place <= to, along the whole loc
  * @source this file
  * @limits none
  */
 const place=(a,i,s)=>{
  const h=strands[a],arc=(i-1+s)*h.L/(h.line.length-1),parts=[[a,bodies[a]],...loose.map((part,k)=>[strands.length+k,part]).filter(([,part])=>wholeOf(part)===h)]
  for(const [number,part] of parts){
   const [from,to]=part.cut??[0,h.L] // not a limit: a loc that was never cut is whole
   if(arc>=from&&arc<=to)return [number,i-(part.skip??0)] // not a limit: a loc that was never cut begins at its root
  }
  return null
 }
 const left=[]
 for(const link of links){
  const A=place(link.a,link.i,link.s),B=place(link.b,link.j,link.u)
  if(A&&B)left.push({...link,a:A[0],i:A[1],b:B[0],j:B[1]})
 }
 return left
}

// ---- Single hairs near a cut -------------------------------------------------

/** Place where a loc on the head ends now.
 * @param {object} body - what cuts have left of the loc, or the loc itself [mm]
 * @returns {number} counted in joints of the whole loc; Infinity for a loc that was never cut [none]
 * @equation cut / step of the whole loc
 * @source cut.js
 * @limits none
 */
export function endOf(body){const whole=wholeOf(body);return body.cut?body.cut[1]*(whole.line.length-1)/whole.L:Infinity} // not a limit: a loc that was never cut has no end that a hair could meet

/** What a cut through a loc has left of one of its root hairs.
 * @param {object} g - hairs of the whole loc, one point after the other from the pore on, each with its place along the loc, see `shapeOf` in lab/simulation.js [mm, none]
 * @param {number} serial - number of the hair [none]
 * @param {number} end - result of `endOf` [none]
 * @returns {{pieces:number,mm:number}} pieces: how many of its straight pieces lie below the cut as a whole [none]; mm: hair from the pore to the cut, Infinity for a hair that does not reach it [mm]
 * @equation the hair ends where it meets the cut for the first time; within that piece at (end - a) / (b - a), a and b = places of both its ends along the loc
 * @source geometry
 * @limits cuts-crossing
 */
export function hairBelow(g,serial,end){
 const {N,packed}=g.userData,p=g.attributes.position.array,at=g.attributes.labIndex.array,stride=packed?3:6,turn=packed?1:4,first=serial*(N+1)
 let mm=0
 for(let i=0;i<N;i++){
  const a=(first+i)*stride,b=a+stride,low=at[(first+i)*turn],high=at[(first+i+1)*turn],long=hypot(p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2])
  if(high>end)return {pieces:i,mm:mm+long*max(0,(end-low)/(high-low))} // not a limit: a hair that begins above the cut has nothing below it
  mm+=long
 }
 return {pieces:N,mm:Infinity}
}

// Stretches of hair on the surface that a cut went through or took along: surface -> {end, gone}.
const taken=new WeakMap()
/** Pieces of hair on the surface of a loc that are no longer on the part on the head.
 * @param {object} surface - result of `surfaceOf` in surface.js for the whole loc [none]
 * @param {number} end - result of `endOf` [none]
 * @returns {Set<number>} their numbers; empty for a loc that was never cut [none]
 * @equation every stretch of which at least one point lies beyond the cut
 * @source this file
 * @limits cuts-surface
 */
export function beyond(surface,end){
 let known=taken.get(surface)
 if(known?.end!==end){
  const gone=new Set(),{from,to,joint}=surface
  if(end<Infinity)for(let k=0;k<from.length;k++)for(let i=from[k];i<=to[k];i++)if(joint[i]>end){gone.add(k);break}
  taken.set(surface,known={end,gone})
 }
 return known.gone
}
