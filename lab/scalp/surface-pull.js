// A hand pulls a hair on the surface of a loc. Such a hair goes into the loc on one side or
// on both. This file knows
//  - the hair as a thing of its own: its free length, its ends in the loc, its movement;
//  - how the hand, through the hair, pulls the loc along: only when the hair is tight, and
//    never harder than the hair and its hold in the loc allow;
//  - what gives: an end slides out of the loc, or the hair snaps;
//  - what is left afterwards: a loop, a loose end, a stub, a piece in the hand.
// Which hairs there are and how they are held is in surface.js.
//
// Lengths in mm, forces in N, time in s. Points of a part are in the axes of its end: the
// pose for which the hairs of the loc were made. `seat` leads from there to the head.
import {advanceHair} from '../filament-motion.js'
import {filamentFlexure,makeFilament,resetFilament,validateFilament} from '../filament.js'
import {along,movement,turnAfter,turned} from './drawn.js'
import {addPiece,makePiece} from './pieces.js'
import {coilRatio,coilScale,fibreState,stretchAt} from './strand.js'
import {gripRound,holdOf,pullAt,reachOf,rootingOf,snapPlace,surfaceId,wayRound} from './surface.js'

const {abs,ceil,cos,hypot,max,min,round,sin}=Math
/** Point about which the solver of single hairs turns a head.
 * @type {number[]} x, y, z in head axes [mm]
 * @equation none, a choice of that solver
 * @source `pivot` in lab/filament.js
 * @limits none
 */
const middle=[0,8,53]

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {live: how many of the newest pulled hairs move by themselves [none]; least: pull below which a hair counts as loose [N]; outside: a hair that stands off its loc lies on this share of the radius when it is drawn round it [ratio]; loose: how far a hair may be from tight before the hand counts as empty [mm]; patience: steps that it must be loose for that [none]; settle: time after which an unchanged hair goes back into the drawing [s]; swing: time that a changed hair gets to come to rest [s]; step: longest piece between two points of new hair [mm]; flat: smallest share of a movement of the loc that makes a hair longer [ratio]; most: number of pulled hairs that a file may hold [none]}
 * @equation none, choices
 * @source this file
 * @limits pull-live, pull-loose
 */
export const choices={live:6,least:.002,outside:1.05,loose:.05,patience:4,settle:1,swing:1.5,step:.6,flat:.05,most:64}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'pull-straight',where:'PulledHairs.arms',what:'A tight hair goes straight to the hand, or round its own loc where that is in the way. A hand that gets into the loc counts as lying on it.',why:'The hair cannot cut through the loc. The hand would push the loc away, but it has no body here.',effect:'The loc comes along a little later than under a real finger.',evidence:'assumption'},
 {id:'pull-turn',where:'PulledHairs.plan',what:'The pull acts on the middle of the loc next to the place where the hair goes in, with both sides of the hair as one thread. It does not roll the loc.',why:'The rods take the pull of a hand at their middle line only.',effect:'In truth the loc rolls until the place where the hair goes in faces the hand. With the stiffness of rods.js 0.1 N at 60 mm above the scalp would roll a loc of 3.7 mm radius by about 60 degrees.',evidence:'assumption'},
 {id:'pull-live',where:'PulledHairs.step',what:'The six newest pulled hairs swing and spring. Older ones keep their shape and only move with the loc.',why:'Speed.',effect:'An old loop stands still in a shaken loc.',evidence:'assumption'},
 {id:'pull-loose',where:'PulledHairs.plan',what:'A hair pulls when it takes more than 0.002 N to span the way to the hand. Below that the hand counts as empty.',why:'A curl opens with less than that. It is a tenth of the weight of a loc.',effect:'None that can be seen.',evidence:'derived'},
 {id:'pull-back',where:'PulledHairs.step',what:'A hair that was only drawn tight and let go lies exactly as before after one second.',why:'It has not moved in the loc.',effect:'In truth it may lie a little differently.',evidence:'assumption'},
 {id:'pull-alone',where:'PulledHairs.step',what:'Pulled hairs lie on the bodies of the locs. They touch neither the skin nor single hairs.',why:'Speed.',effect:'A long loop near the root can hang into the skin.',evidence:'assumption'},
 {id:'pull-curl',where:'lengthen',what:'Hair that slides out of the loc curls in one plane, with the curl of the head.',why:'How it lay inside the loc is not known.',effect:'The new curl looks more regular than a real one.',evidence:'assumption'},
 {id:'pull-snap-place',where:'PulledHairs.snap',what:'A hair snaps at a random place between loc and hand, on the side that is nearest to its limit. The weakest place counts for both sides until it has snapped.',why:'Weak places are random. It could also snap just inside the loc.',effect:'The stub is as long as it is by chance. A loop snaps a little too early when the weak place is on the slacker side.',evidence:'assumption'},
 {id:'pull-outside',where:'PulledHairs.loosen',what:'A hair that stands off its loc counts as lying 5 % outside of its surface when it is wound round the loc.',why:'How far it stands off changes with every movement. Near the loc it lies on the surface as soon as it is tight.',effect:'Its way round the loc is at most 5 % too long.',evidence:'assumption'},
 {id:'pull-flat',where:'PulledHairs.arms > gain',what:'A movement of the loc across the hair counts as if at least a twentieth of it made the hair longer.',why:'Exactly across, no movement of the loc makes the hair slack, and the way that it has to come would be endless.',effect:'Only for a hand that pulls along the loc while the hair goes round it. Then the loc comes at most 20 times the missing length.',evidence:'assumption'},
 {id:'pull-count',where:'PulledHairs.give',what:'Hairs that snap or slide out of the surface are not written into the diary of the scalp.',why:'The diary counts roots, and the root of such a hair stays where it is.',effect:'The numbers of lost hairs are those of roots only.',evidence:'derived'}
]

/** Difference of two points.
 * @param {number[]} a - point [mm]
 * @param {number[]} b - point [mm]
 * @returns {number[]} a - b [mm]
 * @equation a - b
 * @source geometry
 * @limits none
 */
const less=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
/** Vector of length one.
 * @param {number[]} a - vector [unit of its own]
 * @returns {number[]} a / |a| [none]
 * @equation a / |a|
 * @source geometry
 * @limits a vector of length 0 becomes 0
 */
const unit=a=>{const size=hypot(...a)||1;return a.map(x=>x/size)} // not a limit: guards 0/0
/** Length of a chain up to one of its points.
 * @param {number[]} lengths - distances of neighbours [mm]
 * @param {number} index - number of the point [none]
 * @returns {number} length [mm]
 * @equation sum of the first `index` distances
 * @source geometry
 * @limits none
 */
const upTo=(lengths,index)=>{let sum=0;for(let i=0;i<index;i++)sum+=lengths[i];return sum}
/** A chain with the same directions and exact distances.
 * @param {number[][]} line - points [mm]
 * @param {number[]} lengths - wanted distances of neighbours [mm]
 * @returns {number[][]} points from the same first point on [mm]
 * @equation q_i = q_(i-1) + l_i (p_i - p_(i-1)) / |p_i - p_(i-1)|
 * @source geometry
 * @limits none
 */
function sized(line,lengths){
 const out=[line[0].slice()]
 let way=[0,0,1]
 for(let i=1;i<line.length;i++){
  const next=less(line[i],line[i-1])
  if(hypot(...next)>1e-9)way=unit(next)
  out.push(out[i-1].map((x,k)=>x+lengths[i-1]*way[k]))
 }
 return out
}

// ---- From the loc to the head and back ---------------------------------------

/** Where an end of a hair is now.
 * @param {object} end - end of a hair in its loc
 * @param {number} end.joint - place along the guide [none]
 * @param {number[]} end.place - where the hair goes in, in the pose of the drawing [mm]
 * @param {object} move - result of `movement` in drawn.js [none]
 * @returns {object} {at, turn}: place now [mm], turn of the loc there since the drawing, x, y, z, w [none]
 * @equation see `near` and `turnAt` in drawn.js
 * @source drawn.js
 * @limits as `movement`
 */
function seat({joint,place},move){
 const at=[0,0,0]
 move.near(place[0],place[1],place[2],joint,at,1)
 return {at,turn:move.turnAt(joint)}
}
/** A point in the axes of an end.
 * @param {object} end - end of a hair in its loc
 * @param {number[]} end.place - where the hair goes in, in the pose of the drawing [mm]
 * @param {object} now - result of `seat`
 * @param {number[]} now.at - place of the end now [mm]
 * @param {number[]} now.turn - turn of the loc there since the drawing, x, y, z, w [none]
 * @param {number[]} p - point in head axes [mm]
 * @returns {number[]} the point [mm]
 * @equation A + Q^-1 (p - A'), A and A' = place of the end in the drawing and now
 * @source geometry
 * @limits none
 */
function inward({place},{at,turn:[x,y,z,w]},p){
 const out=[0,0,0]
 turned([-x,-y,-z,w],p[0]-at[0],p[1]-at[1],p[2]-at[2],out)
 return [out[0]+place[0],out[1]+place[1],out[2]+place[2]]
}
/** A point in head axes.
 * @param {object} end - end of a hair in its loc
 * @param {number[]} end.place - where the hair goes in, in the pose of the drawing [mm]
 * @param {object} now - result of `seat`
 * @param {number[]} now.at - place of the end now [mm]
 * @param {number[]} now.turn - turn of the loc there since the drawing, x, y, z, w [none]
 * @param {number[]} p - point in the axes of the end [mm]
 * @returns {number[]} the point [mm]
 * @equation A' + Q (p - A)
 * @source geometry, inverse of `inward`
 * @limits none
 */
function outward({place},{at,turn},p){
 const out=[0,0,0]
 turned(turn,p[0]-place[0],p[1]-place[1],p[2]-place[2],out)
 return [out[0]+at[0],out[1]+at[1],out[2]+at[2]]
}
/** The end of a hair as the solver of single hairs sees it: as if it sat on a small head of its own.
 * @param {object} end - end of a hair in its loc
 * @param {number[]} end.place - where the hair goes in, in the pose of the drawing [mm]
 * @param {object} now - result of `seat`
 * @param {number[]} now.at - place of the end now [mm]
 * @param {number[]} now.turn - turn of the loc there since the drawing, x, y, z, w [none]
 * @param {object} head - {position, quaternion} of the head in the room [mm, none]
 * @returns {object} {position, quaternion} [mm, none]
 * @equation turn = R Q; position = head + R (Q (c - A) + A' - c), c = (0, 8, 53)
 * @source geometry; c is the point about which the solver turns
 * @limits none
 */
function carrier({place},{at,turn},head){
 const a=[0,0,0],b=[0,0,0]
 turned(turn,middle[0]-place[0],middle[1]-place[1],middle[2]-place[2],a)
 turned(head.quaternion,a[0]+at[0]-middle[0],a[1]+at[1]-middle[1],a[2]+at[2]-middle[2],b)
 return {position:head.position.map((x,k)=>x+b[k]),quaternion:unit(turnAfter(head.quaternion,turn))}
}

// ---- One free length of hair -------------------------------------------------

/** Makes the hair between an end and its other end or its tip longer, at the end.
 * @param {object} state - see lab/filament.js; changed in place [mm]
 * @param {number} more - new length [mm]
 * @param {number} radius - radius of the curl of the hair [mm]
 * @returns {undefined} nothing
 * @equation the first piece grows; beyond `choices.step` it is parted into equal pieces, and each of them is turned against the next one by its length / radius
 * @source this file
 * @limits pull-curl
 */
export function lengthen(state,more,radius){
 const {lengths,velocity,rest,line}=state
 for(const list of [rest,line]){
  const way=unit(less(list[1],list[0]))
  for(let i=1;i<list.length;i++)for(let k=0;k<3;k++)list[i][k]+=more*way[k]
 }
 lengths[0]+=more
 const parts=ceil(lengths[0]/choices.step-1e-9)
 if(parts<2)return
 const size=lengths[0]/parts,old=unit(less(rest[1],rest[0])),next=rest[2]?unit(less(rest[2],rest[1])):[1,0,0]
 // Axis of the curl: across the bend that is there, or any axis across the hair when it is straight.
 let axis=[old[1]*next[2]-old[2]*next[1],old[2]*next[0]-old[0]*next[2],old[0]*next[1]-old[1]*next[0]]
 if(hypot(...axis)<1e-3)axis=abs(old[2])<.9?[-old[1],old[0],0]:[0,-old[2],old[1]]
 axis=unit(axis)
 const across=[axis[1]*old[2]-axis[2]*old[1],axis[2]*old[0]-axis[0]*old[2],axis[0]*old[1]-axis[1]*old[0]],fresh=[rest[0]]
 for(let i=1;i<parts;i++){const angle=(i-parts)*size/radius,c=cos(angle),s=sin(angle);fresh.push(fresh[i-1].map((x,k)=>x+size*(c*old[k]+s*across[k])))}
 const shift=fresh.at(-1).map((x,k)=>x+size*old[k]-rest[1][k])
 for(let i=1;i<rest.length;i++)for(let k=0;k<3;k++)rest[i][k]+=shift[k]
 rest.splice(1,0,...fresh.slice(1))
 /** Even steps between two points, one for every new point.
  * @param {number[]} a - first point, or its speed [mm, mm/s]
  * @param {number[]} b - second one [mm, mm/s]
  * @returns {number[][]} parts - 1 values between them [mm, mm/s]
  * @equation a + (b - a) i / parts, i = 1 ... parts - 1
  * @source geometry
  * @limits none
  */
 const between=(a,b)=>fresh.slice(1).map((_,i)=>a.map((x,k)=>x+(i+1)/parts*(b[k]-x)))
 line.splice(1,0,...between(line[0],line[1]))
 velocity.splice(1,0,...between([0,0,0],velocity[1]))
 lengths.splice(0,1,...Array(parts).fill(size))
}
/** Parts a free length of hair.
 * @param {object} state - see lab/filament.js; keeps the piece at its end [mm]
 * @param {number} arc - length from the end to the cut [mm]
 * @returns {object} {line, rest, lengths, velocity} of the other piece, from the cut on [mm, mm/s]
 * @equation one new point at the cut
 * @source geometry
 * @limits the cut stays at least a hundredth of a millimetre away from both ends of the piece
 */
export function cutOff(state,arc){
 const {line,rest,lengths,velocity}=state
 let i=0,left=max(.01,min(upTo(lengths,lengths.length)-.01,arc)) // not a limit: a piece needs a length
 while(i<lengths.length-1&&left>=lengths[i])left-=lengths[i++]
 left=max(.005,min(lengths[i]-.005,left)) // not a limit: as above
 const t=left/lengths[i]
 /** Value at the cut, between those of the two points beside it.
  * @param {number[]} a - point before the cut, or its speed [mm, mm/s]
  * @param {number[]} b - point behind it [mm, mm/s]
  * @returns {number[]} the value [mm, mm/s]
  * @equation a + t (b - a), t = share of the piece before the cut
  * @source geometry
  * @limits none
  */
 const mix=(a,b)=>a.map((x,k)=>x+t*(b[k]-x))
 const at=[line,rest,velocity].map(list=>mix(list[i],list[i+1])),long=lengths[i]
 const far={line:[at[0].slice(),...line.slice(i+1)],rest:[at[1].slice(),...rest.slice(i+1)],velocity:[at[2].slice(),...velocity.slice(i+1)],lengths:[(1-t)*long,...lengths.slice(i+1)]}
 state.line=[...line.slice(0,i+1),at[0]];state.rest=[...rest.slice(0,i+1),at[1]];state.velocity=[...velocity.slice(0,i+1),at[2]];state.lengths=[...lengths.slice(0,i),t*long]
 return far
}
/** Hangs more hair on the far side of a free length of hair.
 * @param {object} state - see lab/filament.js; changed in place [mm]
 * @param {object} more - {line, rest, lengths, velocity}: hair that starts where `state` stops, in its axes [mm, mm/s]
 * @returns {undefined} nothing
 * @equation the points of `more` follow those of `state`, moved so that both meet
 * @source geometry
 * @limits none
 */
function append(state,more){
 for(const key of ['line','rest']){
  const list=state[key],end=list.at(-1),shift=less(end,more[key][0])
  for(const p of more[key].slice(1))list.push(p.map((x,k)=>x+shift[k]))
 }
 state.lengths.push(...more.lengths)
 state.velocity.push(...more.velocity.slice(1).map(v=>v.slice()))
}
/** A piece of hair with its points in the opposite order.
 * @param {object} piece - length of hair
 * @param {number[][]} piece.line - its points [mm]
 * @param {number[][]} piece.rest - its natural shape [mm]
 * @param {number[]} piece.lengths - distances of neighbours [mm]
 * @param {number[][]} piece.velocity - speed of its points [mm/s]
 * @returns {object} the same, from its last point on [mm, mm/s]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
const turnedRound=({line,rest,lengths,velocity})=>({line:line.toReversed(),rest:rest.toReversed(),lengths:lengths.toReversed(),velocity:velocity.toReversed()})

// ---- All pulled hairs of a case -----------------------------------------------

/** The hairs that a hand has pulled out of the surface of the locs of one case. */
export class PulledHairs{
 /** Starts without any.
  * @returns {PulledHairs} no hairs
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 constructor(){this.records=[];this.revision=0;this.slack=0;this.told=null;this.pullN=0;this.peakN=0}
 /** Starts the numbers of a new hold.
  * @returns {undefined} pull and highest pull start at zero
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 begin(){this.slack=0;this.pullN=0;this.peakN=0}
 /** Is there still something going on after the hand has opened?
  * @returns {boolean} true while a hair is held, swings after it was let go, or is on its way back to where it was drawn [none]
  * @equation age < `choices.swing`, or `choices.settle` for a hair that has not changed
  * @source this file
  * @limits a hair that swings for longer stops where it is when the case comes to rest
  */
 get busy(){return this.records.some(r=>r.held||r.age<(r.changed?choices.swing:choices.settle))}
 /** Is any hair no longer as it was drawn?
  * @returns {boolean} true when one is held, has slid out of its loc or has snapped [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits a hair that was only looked at does not count
  */
 get altered(){return this.records.some(r=>r.held||r.changed)}
 /** Forgets all of them: every hair is again where it was drawn.
  * @returns {undefined} nothing
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 clear(){if(this.records.length)this.revision++;this.records=[];this.told=null}
 /** The entry of one hair.
  * @param {string} id - its name [none]
  * @returns {(object|null)} record, or null [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 find(id){return this.records.find(r=>r.id===id)??null}
 /** Takes one hair back, or puts one in. The one that comes in is the last one that a hand had. It stays out of the drawing until a hand takes another one, also when nothing about it has changed.
  * @param {string} id - its name [none]
  * @param {(object|null)} record - what replaces it, or null [none]
  * @returns {undefined} changes records
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 put(id,record=null){
  this.records=this.records.filter(r=>r.id!==id)
  if(record){for(const r of this.records)r.last=false;record.last=true;this.records.push(record)}
  this.revision++
 }
 /** Lays a hair that has not changed where it was drawn.
  * @param {object} record - pulled hair, see `loosen`
  * @param {object[]} record.parts - its free lengths; their points change in place [mm]
  * @returns {undefined} places as at the start, no speed
  * @equation line = natural shape, which is the drawn one
  * @source this file
  * @limits pull-back
  */
 lay({parts}){for(const {state} of parts){state.line=state.rest.map(p=>p.slice());resetFilament(state,state.frame)}}

 // ---- Taking hold ----------------------------------------------------------

 /** Takes one free stretch of hair out of the drawing. It stays where it is.
  * @param {object} surface - result of `surfaceOf` [mm]
  * @param {number} stretch - number of the stretch [none]
  * @param {object} world - what it needs to know [see below]
  * @param {object} world.guide - guide for which the hairs were made [mm]
  * @param {number} world.end - where a cut has left the loc, see `endOf` in cuts.js; Infinity for a whole loc [none]
  * @param {object} world.grown - {rate, share}, see `rootingOf` [mm/day, ratio]
  * @param {object} world.records - root records of the loc [none]
  * @param {object} world.settings - scalp settings [as in evidence.js]
  * @returns {object} record: {id, owner, kind, serial, number, from, to, hair, girth: distance of its deepest point from the middle line of the loc, as a share of the radius, diameterMm, line: guide for which the points were made [mm], parts: [{end, other, state}], held: null, changed, last: true for the one that a hand had last, age}
  * @equation none, it puts the parts together
  * @source surface.js for hold and strength
  * @limits as `rootingOf`
  */
 loosen(surface,stretch,{guide,end:cut=Infinity,grown,records,settings}){
  const {points,joint,from,to,hair,kinds,numbers,id:owner,seed}=surface,first=from[stretch],last=to[stretch],which=hair[stretch]
  // Beyond a cut nothing of it lies in the loc any more.
  const n=guide.line.length-1,joints=min(n,cut),{ends,root,widthMm,areaMm2,bending,breakN,soundN}=rootingOf(surface,stretch,{length:joints<n?guide.L*joints/n:guide.L,joints},grown,records,settings)
  const list=[]
  for(let i=first;i<=last;i++){const p=[points[3*i],points[3*i+1],points[3*i+2]];if(!list.length||hypot(...less(p,list.at(-1)))>1e-4)list.push(p)}
  // The hand needs a point between both ends.
  if(list.length<3)list.splice(1,0,list[0].map((x,k)=>(x+list[1][k])/2))
  const [end,other]=ends.map(e=>e&&{joint:joint[e.point],place:[points[3*e.point],points[3*e.point+1],points[3*e.point+2]],buriedMm:e.buriedMm,rooted:e.rooted,slidMm:0})
  end.place=list[0].slice();if(other)other.place=list.at(-1).slice()
  // The part of the loc that it lies on: nothing of it is deeper than this.
  let girth=choices.outside
  for(let i=first;i<=last;i++)girth=min(girth,this.depth([points[3*i],points[3*i+1],points[3*i+2]],guide).share) // the deepest one counts, see pull-outside
  const state=makeFilament(list,this.outOf(guide.line,end),0,filamentFlexure.illustrative,max(.01,min(.3,widthMm)),false) // not a limit: the range of the solver, far beyond any hair
  return {id:surfaceId(owner,stretch),owner,kind:kinds[which],serial:stretch,number:numbers[which],from:joint[first],to:joint[last],whole:surface.starts[which]===first&&surface.starts[which+1]===last+1,seed,root,
   hair:{areaMm2,bending,breakN,soundN},girth,diameterMm:widthMm,line:guide.line.map(p=>p.slice()),parts:[{end,other,state}],main:0,held:null,snaps:0,changed:false,last:false,age:0}
 }
 /** Radius of a loc at a place along it.
  * @param {number[]} radii - radius at every point of its guide [mm]
  * @param {number} joint - place along the guide [none]
  * @returns {number} radius [mm]
  * @equation straight between two points
  * @source geometry
  * @limits none
  */
 radiusAt(radii,joint){const i=min(radii.length-2,Math.floor(joint));return radii[i]+(joint-i)*(radii[i+1]-radii[i])} // not a limit: the tip lies on the last piece of the guide
 /** The locs as a pulled hair meets them.
  * @param {object[]} strands - guides now, or what cuts have left of them: {id, line, radii} [mm]
  * @param {object} record - see `loosen` [none]
  * @param {object} end - end of the part whose axes are wanted [mm]
  * @param {object} here - where that end is now, result of `seat` [mm, none]
  * @returns {object[]} entries {line, radii} in the axes of the end: other locs with their full radius, its own one with the radius on which this hair lies [mm]
  * @equation radius of the own loc = girth x r - half the width of the hair
  * @source geometry
  * @limits pull-alone
  */
 bodies(strands,record,end,here){
  return strands.map(({id,line,radii})=>({line:line.map(p=>inward(end,here,p)),radii:id===record.owner?radii.map(r=>max(0,record.girth*r-record.diameterMm/2)):radii})) // not a limit: a radius
 }
 /** How deep a point lies in a loc.
  * @param {number[]} p - the point [mm]
  * @param {object} h - guide of the loc
  * @param {number[][]} h.line - its points [mm]
  * @param {number[]} h.radii - its radius at each of them [mm]
  * @returns {object} {share: distance from the middle line over the radius there [ratio], out: vector from the middle line to the point [mm]}
  * @equation the piece of the guide for which the share is smallest
  * @source geometry; the solver of single hairs sees a loc in the same way
  * @limits the guide is straight between two of its points
  */
 depth(p,{line,radii}){
  let share=Infinity,out=[0,0,0]
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=p[0]-a[0],v=p[1]-a[1],w=p[2]-a[2],t=max(0,min(1,(u*x+v*y+w*z)/(x*x+y*y+z*z))),c=u-t*x,d=v-t*y,e=w-t*z,now=hypot(c,d,e)/max(1e-6,radii[i-1]+t*(radii[i]-radii[i-1])) // not a limit: a place on this piece of the guide, and no radius is 0
   if(now<share){share=now;out=[c,d,e]}
  }
  return {share,out}
 }
 /** Moves a point that got into the loc out to where the hair lies on it.
  * @param {number[]} p - point in head axes [mm]
  * @param {object} h - guide of the loc now, {line, radii} [mm]
  * @param {number} girth - share of the radius on which the hair lies [ratio]
  * @returns {number[]} the point, or one straight outside of it [mm]
  * @equation p + d (girth / share - 1), d = vector from the middle line to p
  * @source `depth`
  * @limits a point right on the middle line stays there
  */
 lifted(p,h,girth){
  const {share,out}=this.depth(p,h)
  return share<girth&&share>1e-6?p.map((x,k)=>x+out[k]*(girth/share-1)):p
 }
 /** Direction in which a hair leaves the loc at an end.
  * @param {number[][]} line - guide of the drawing [mm]
  * @param {object} end - end of a hair in its loc
  * @param {number} end.joint - place along the guide [none]
  * @param {number[]} end.place - where the hair goes in, in the pose of the drawing [mm]
  * @returns {number[]} unit vector [none]
  * @equation from the middle of the loc to the place
  * @source geometry
  * @limits a hair in the very middle of the loc gets (0, 0, 1)
  */
 outOf(line,{joint,place}){const way=less(place,along(line,joint)),size=hypot(...way);return size>1e-6?way.map(x=>x/size):[0,0,1]}
 /** Puts a hair together that a hand has let go and takes again before a step has passed, in which it would have opened.
  * @param {object} record - see `loosen`; changed in place [none]
  * @param {number} part - number of the part at which the hand closes [none]
  * @param {number} index - number of the point in it [none]
  * @param {number[][]} now - guide of the loc now [mm]
  * @returns {number[]} part and point of the same place in the hair that is put together [none]
  * @equation the point that lies nearest to where the old one was
  * @source this file
  * @limits none
  */
 together(record,part,index,now){
  const move=movement({from:record.line,to:now}),{end,state}=record.parts[part],place=outward(end,seat(end,move),state.line[index])
  this.open(()=>now,[record])
  let best=Infinity,at=null
  for(const [k,{end:own,state:{line}}] of record.parts.entries()){
   const here=seat(own,move)
   for(const [i,p] of line.entries()){const far=hypot(...less(outward(own,here,p),place));if(far<best){best=far;at=[k,i]}}
  }
  return at
 }
 /** Closes the hand on a point of a pulled hair.
  * @param {object} record - see `loosen`; changed in place: a loop becomes two lengths that meet in the hand; sets held [none]
  * @param {number} part - number of the part [none]
  * @param {number} index - number of the point in it [none]
  * @param {number[][]} now - guide of the loc now [mm]
  * @returns {object} {arcMm, place}: length from the end of the part to the hand, place of the hand [mm]
  * @equation the points from the hand to the other end are taken in the opposite order and in the axes of that end
  * @source this file
  * @limits none
  */
 grab(record,part,index,now){
  if(record.held)[part,index]=this.together(record,part,index,now)
  const one=record.parts[part],{end,other,state}=one,last=state.line.length-1,at=max(1,min(other?last-1:last,index)),move=movement({from:record.line,to:now}),here=seat(end,move) // not a limit: the ends themselves are in the loc
  const out={arcMm:upTo(state.lengths,at),place:outward(end,here,state.line[at])}
  record.main=part;record.age=0
  if(!other){record.held=[{part,index:at}];return out}
  const there=seat(other,move)
  const far=turnedRound({line:state.line.slice(at).map(p=>inward(other,there,outward(end,here,p))),rest:state.rest.slice(at),lengths:state.lengths.slice(at),velocity:state.velocity.slice(at)})
  const shift=less(other.place,far.rest[0])
  far.rest=far.rest.map(p=>p.map((x,k)=>x+shift[k]))
  far.line[0]=other.place.slice()
  const rest=sized(far.rest,far.lengths),second={...state,rest,line:sized(far.line,far.lengths),lengths:far.lengths,normal:this.outOf(record.line,other),velocity:far.velocity.map((v,i)=>i?v.slice():[0,0,0]),frame:null}
  for(const key of ['line','rest','velocity'])state[key]=state[key].slice(0,at+1)
  state.lengths=state.lengths.slice(0,at)
  one.other=null
  record.parts.push({end:other,other:null,state:second})
  record.held=[{part,index:at},{part:record.parts.length-1,index:far.lengths.length}]
  return out
 }
 /** Opens the hand. A hair with both ends in the loc is one loop again.
  * @param {Function} lineOf - lineOf(owner): guide of a loc now, or nothing [mm]
  * @param {object[]} records - the hairs that it lets go; all of them when left out [none]
  * @returns {boolean} true when a hair was held
  * @equation inverse of `grab`
  * @source this file
  * @limits a hair that was stretched in the hand has its true length again
  */
 open(lineOf,records=this.records){
  let any=false
  for(const record of records){
   if(!record.held)continue
   any=true
   const [a,b]=record.held,now=lineOf(record.owner)
   record.held=null;record.age=0
   if(!b)continue
   const one=record.parts[a.part],two=record.parts[b.part],move=movement({from:record.line,to:now??record.line}),here=seat(one.end,move),there=seat(two.end,move) // not a limit: without its loc the hair is only put together again, in the pose of the drawing
   const far=turnedRound({line:two.state.line.map(p=>inward(one.end,here,outward(two.end,there,p))),rest:two.state.rest,lengths:two.state.lengths,velocity:two.state.velocity})
   append(one.state,far)
   one.state.line=sized(one.state.line,one.state.lengths)
   one.state.rest=sized(one.state.rest,one.state.lengths)
   one.other=two.end
   record.parts=record.parts.filter(p=>p!==two);record.main=record.parts.indexOf(one)
  }
  return any
 }

 // ---- Pulling --------------------------------------------------------------

 /** The lengths of hair between the loc and the hand.
  * @param {object} record - held hair [none]
  * @param {object} h - guide of the loc now
  * @param {number[][]} h.line - its points [mm]
  * @param {number[]} h.radii - its radius at each of them [mm]
  * @param {number[]} hand - place of the hand [mm]
  * @returns {object[]} entries {part, index, beyond, end, at, long, buried, rest, distance, turn, straight, along, toward}: part, number of the held point in it, points behind the hand, end; where it leaves the loc [mm]; its length; hair hidden in the loc [mm]; distance over length without a pull [ratio]; way of the hair to the hand [mm]; angle by which it lies round the loc on that way [rad]; straight distance to the hand [mm]; how much longer the way and the straight distance get when the loc moves away from the hand by 1 [ratio]
  * @equation along = max(0.05, w . u), w = direction in which the hair arrives at the hand, u = direction from the middle of the ends to the hand; the same for the straight line. A small step of the hand by d makes the shortest way longer by w . d
  * @source `wayRound` in surface.js
  * @limits pull-straight
  */
 arms(record,{line:now,radii},hand){
  const move=movement({from:record.line,to:now}),last=now.length-1
  /** One length of hair between the loc and the hand.
   * @param {object} side - side of the held hair
   * @param {number} side.part - number of its part [none]
   * @param {number} side.index - number of the held point in it [none]
   * @returns {object} entry of the list, still without along and toward [mm, ratio]
   * @equation see `wayRound`; rest = distance of both ends in the natural shape / length
   * @source `wayRound` in surface.js
   * @limits pull-straight
   */
  const arm=({part,index})=>{
   const {end,state}=record.parts[part],{at}=seat(end,move),long=upTo(state.lengths,index),direct=less(hand,at)
   const {long:distance,way,turn}=wayRound(at,hand,{at:along(now,end.joint),axis:unit(less(along(now,min(last,end.joint+.5)),along(now,max(0,end.joint-.5)))),radius:record.girth*this.radiusAt(radii,end.joint)}) // not a limit: at both ends of the loc its direction is that of the last piece
   return {part:record.parts[part],index,beyond:state.line.length-1-index,end,at,long,buried:end.buriedMm,rest:max(.05,min(.995,hypot(...less(state.rest[index],state.rest[0]))/long)),distance,way,turn,straight:hypot(...direct),direct:unit(direct)} // not a limit: a hair is never quite straight, and a full circle still has a width
  }
  const list=record.held.map(arm),u=unit(less(hand,[0,1,2].map(k=>list.reduce((sum,a)=>sum+a.at[k],0)/list.length)))
  /** How much shorter a way gets when the loc comes towards the hand.
   * @param {number[]} w - direction of the way at the hand [none]
   * @returns {number} shortening per movement of the loc [ratio]
   * @equation max(0.05, w . u), u = direction from the middle of the ends to the hand
   * @source geometry
   * @limits pull-flat
   */
  const gain=w=>max(choices.flat,w[0]*u[0]+w[1]*u[1]+w[2]*u[2])
  for(const a of list){a.along=gain(a.way);a.toward=gain(a.direct)}
  return list
 }
 /** How hard the hand can pull at a hair, and how the pull is shared by its two sides.
  * @param {object} record - held hair [none]
  * @param {object[]} arms - result of `arms` [mm, ratio]
  * @param {object} settings - scalp settings [as in evidence.js]
  * @param {number} pullN - pull of the hand [N]
  * @returns {object} {shift: way that the loc has to come towards the hand so that the hair carries just this pull [mm]; give: how much less that is for a larger pull [mm/N]; limitN: pull at which the first side gives [N]; first: that side, counted as in `arms`; snaps: true when it snaps, false when it slides [none]; pulls: pull in every side [N]; most: shift at `limitN` [mm]; spanN: pull that the present distance from the loc to the hand says [N]}
  * @equation sum over the sides of T_i a_i = pull, T_i = `pullAt`(distance_i - shift a_i), a_i = along; solved by halving
  * @source surface.js
  * @limits pull-straight
  */
 share(record,arms,settings,pullN){
  const {hair}=record,world={fibre:fibreState(settings),lock:settings.locHold,radius:settings.curlRadius}
  /** One side in the words of surface.js.
   * @param {object} a - entry of `arms` [mm, ratio]
   * @returns {object} {longMm, rest, buriedMm}: free length, natural distance over length, hidden length [mm, ratio]
   * @equation none, bookkeeping
   * @source `pullAt` in surface.js
   * @limits none
   */
  const side=a=>({longMm:a.long,rest:a.rest,buriedMm:a.buried})
  /** Pull in each side when the loc has come some way towards the hand.
   * @param {number} shift - that way [mm]
   * @returns {number[]} pull in each side [N]
   * @equation T_i = pullAt(distance_i - shift a_i)
   * @source `pullAt` in surface.js
   * @limits none
   */
  const pullsAt=shift=>arms.map(a=>pullAt(side(a),hair,world,a.distance-shift*a.along))
  /** What the hand feels of the pulls in the sides.
   * @param {number[]} pulls - pull in each side [N]
   * @returns {number} pull of the hand [N]
   * @equation sum over the sides of T_i a_i
   * @source balance of forces at the hand
   * @limits none
   */
  const sumOf=pulls=>pulls.reduce((sum,T,i)=>sum+T*arms[i].along,0)
  let most=-Infinity,first=0,snaps=false
  for(const [i,a] of arms.entries()){
   const hold=holdOf({buriedMm:a.buried,rooted:a.end.rooted},hair,settings.locHold)*gripRound(a.turn,settings),gives=min(hold,hair.breakN),shift=(a.distance-reachOf(side(a),hair,world,gives))/a.along // not a limit: the weaker of both gives first
   if(shift>most){most=shift;first=i;snaps=hair.breakN<=hold}
  }
  const limitN=sumOf(pullsAt(most)),loose=max(...arms.map(a=>(a.distance-reachOf(side(a),hair,world,0))/a.along))
  /** Way that the loc has to come towards the hand for a given pull.
   * @param {number} pull - pull of the hand [N]
   * @returns {number} the way [mm]
   * @equation sumOf(pullsAt(way)) = pull, by halving; where the first side gives it stops
   * @source this file
   * @limits none
   */
  const solve=pull=>{
   if(pull>=limitN)return most
   let low=most,high=loose
   for(let k=0;k<26;k++){const mid=(low+high)/2;if(sumOf(pullsAt(mid))>pull)low=mid;else high=mid} // not a limit: after 26 halvings even 300 mm are known to 0.00001 mm
   return (low+high)/2
  }
  const shift=solve(pullN),more=solve(pullN*1.1+1e-4)
  return {shift,give:max(0,(shift-more)/(pullN*.1+1e-4)),limitN,first,snaps,pulls:pullsAt(shift),most,spanN:sumOf(pullsAt(0))} // not a limit: a hair does not get shorter when it is pulled harder
 }
 /** What the hand does to the loc and to the scalp in the next step.
  * @param {object} record - held hair [none]
  * @param {number[]} hand - place of the hand [mm]
  * @param {object} world - the case [see below]
  * @param {object} world.h - guide of the loc now [mm]
  * @param {object} world.settings - scalp settings [as in evidence.js]
  * @param {Function} world.lifts - lifts(index): weight that a hand carries when it holds the loc at this point [N]
  * @param {object} world.readings - readings of the scalp after its last balance [N]
  * @returns {object} {loc, hand, snag}: for the solver of the locs {id, index, target, rope}, rope as in `springOf` of grip.js, or null when the hair is too weak to carry the loc; the same for the scalp as a hand of kind loc, or null when the hair hangs loose; for this file {id, target, slide}
  * @equation the hair as a straight spring that is right at the pull of now: length of the rope = distance of the loc from the hand - shift - give x pull, so it carries just this pull when the loc has come `shift` towards the hand
  * @source this file
  * @limits pull-turn, pull-loose
  */
 plan(record,hand,{h,settings,lifts,readings}){
  const arms=this.arms(record,h,hand),last=h.line.length-1,joint=arms.reduce((sum,a)=>sum+a.end.joint,0)/arms.length,index=max(1,min(last,round(joint))),at=h.line[index] // not a limit: the root itself stays in the scalp
  const weight=lifts(index),mine=readings.kind==='loc'&&readings.loc===h.id,pull=max(choices.least,mine?readings.handN:weight),{shift,give,limitN,first,most}=this.share(record,arms,settings,pull) // not a limit: see pull-loose
  const snag={id:record.id,target:hand.slice()}
  // A hair that is not strong enough to carry the loc slides instead of lifting it.
  if(limitN<=weight){
   this.slack=0
   return {loc:null,hand:null,snag:most>0?{...snag,slide:[first,most*arms[first].along]}:snag}
  }
  const loc={id:h.id,index,target:hand.slice(),rope:{length:max(0,hypot(...less(hand,at))-shift-give*pull),give,limitN:max(1e-4,limitN)}} // not a limit: a length; no hair is weaker than a hundredth of a gram
  this.slack=shift<-choices.loose?this.slack+1:0
  return {loc,hand:this.slack>choices.patience||shift<-choices.loose&&!mine?null:{kind:'loc',...structuredClone(loc)},snag}
 }
 /** Reads the pull after the balance of the scalp, and lets the hair give: slide out of the loc, or snap.
  * @param {object} snag - {id, target, slide}, see `plan` [none, mm, mm]
  * @param {object} world - the case after the balance [see below]
  * @param {object} world.h - guide of the loc now [mm]
  * @param {object} world.settings - scalp settings [as in evidence.js]
  * @param {object} world.readings - readings of the scalp [N]
  * @param {number} world.slipMm - way by which the pull was too long for the hair [mm]
  * @param {object} world.host - Host of host.js, for loose pieces [none]
  * @returns {object[]} what gave: {type: 'snap' or 'slide', hair, owner, forceN, longMm: length that came off or out [mm], stubMm, piece: loose piece that came of it, or null}; sets pullN and peakN [N]
  * @equation pull = pull of the hand on the loc with what it carries; while the hair does not yet pull at the scalp, the pull that its length says; the side that is nearest to its limit gives, and gets longer by the way x `along`
  * @source this file
  * @limits pull-snap-place, pull-count
  */
 give(snag,{h,settings,readings,slipMm,host}){
  const record=this.find(snag.id),out=[]
  if(!record?.held||!h)return out
  const arms=this.arms(record,h,snag.target),{limitN,first,snaps,spanN}=this.share(record,arms,settings,Infinity),[which,way]=snag.slide??[first,slipMm*arms[first].along]
  this.pullN=snag.slide?limitN:readings.kind==='loc'&&readings.loc===h.id?readings.handN:min(spanN,limitN) // not a limit: a hair that has given carries no more than that
  if(way>0&&arms[which])out.push(...(snaps&&first===which?this.snap(record,arms,which,limitN,h,host):this.slide(record,arms,which,way,limitN,h,settings,host)))
  for(const {forceN} of out)this.pullN=forceN
  this.peakN=max(this.peakN,this.pullN)
  if(out.length)this.revision++
  return out
 }
 /** One side slides out of the loc by some way.
  * @param {object} record - held hair; changed in place [none]
  * @param {object[]} arms - result of `arms` [mm, ratio]
  * @param {number} which - number of the side [none]
  * @param {number} way - how far [mm]
  * @param {number} forceN - pull of the hand [N]
  * @param {object} h - guide of the loc now [mm]
  * @param {object} settings - scalp settings [as in evidence.js]
  * @param {object} host - for loose pieces [none]
  * @returns {object[]} an event when the end has come out, see `give`
  * @equation the free length grows by the way, the hidden one shrinks by it
  * @source this file
  * @limits none
  */
 slide(record,arms,which,way,forceN,h,settings,host){
  const {part,end}=arms[which],more=min(way,end.buriedMm) // not a limit: no more can slide out than is hidden in the loc
  record.changed=true
  end.buriedMm-=more;end.slidMm+=more
  if(more>0)lengthen(part.state,more,settings.curlRadius)
  // New points came in at the end, so the held one has another number.
  record.held[which].index=part.state.line.length-1-arms[which].beyond
  if(end.buriedMm>1e-3)return [] // not a limit: its end is still in the loc, so nothing has come off
  const far={line:part.state.line,rest:part.state.rest,lengths:part.state.lengths,velocity:part.state.velocity}
  return [this.free(record,which,far,'slide',forceN,0,h,host)]
 }
 /** One side snaps between the loc and the hand.
  * @param {object} record - held hair; changed in place [none]
  * @param {object[]} arms - result of `arms` [mm, ratio]
  * @param {number} which - number of the side [none]
  * @param {number} forceN - pull of the hand [N]
  * @param {object} h - guide of the loc now [mm]
  * @param {object} host - for loose pieces [none]
  * @returns {object[]} one event, see `give`
  * @equation place = random share of the length between loc and hand
  * @source `snapPlace` in surface.js
  * @limits pull-snap-place
  */
 snap(record,arms,which,forceN,h,host){
  const {part,long}=arms[which],stub=long*snapPlace(record,record.serial,record.snaps++)
  record.changed=true
  // Its weak place is gone. What is left holds what a sound hair holds.
  record.hair={...record.hair,breakN:record.hair.soundN}
  const far=cutOff(part.state,stub)
  return [this.free(record,which,far,'snap',forceN,upTo(part.state.lengths,part.state.lengths.length),h,host)]
 }
 /** What a side leaves in the hand when it no longer hangs on the loc.
  * @param {object} record - held hair; changed in place [none]
  * @param {number} which - number of the side in `held` [none]
  * @param {object} far - {line, rest, lengths, velocity} of the piece in the hand, from the break to the hand and beyond, in the axes of its old end [mm, mm/s]
  * @param {string} type - 'snap' or 'slide' [none]
  * @param {number} forceN - pull of the hand [N]
  * @param {number} stubMm - what still stands on the loc; 0 for none [mm]
  * @param {object} h - guide of the loc now [mm]
  * @param {object} host - for loose pieces [none]
  * @returns {object} event, see `give`
  * @equation with the other side still in the loc the piece becomes its free tail; else it is a loose piece in the hand
  * @source this file
  * @limits none
  */
 free(record,which,far,type,forceN,stubMm,h,host){
  const {part}=record.held[which],{end}=record.parts[part],move=movement({from:record.line,to:h.line}),here=seat(end,move),longMm=upTo(far.lengths,far.lengths.length),event={type,hair:record.id,owner:record.owner,forceN,longMm,stubMm,piece:null}
  const mate=record.held[1-which]??null,keep=stubMm>0
  if(mate){
   const other=record.parts[mate.part],there=seat(other.end,move),tail=turnedRound(far)
   append(other.state,{...tail,line:tail.line.map(p=>inward(other.end,there,outward(end,here,p)))})
   other.state.line=sized(other.state.line,other.state.lengths);other.state.rest=sized(other.state.rest,other.state.lengths)
   record.held=[mate];record.main=mate.part
  }else{
   const line=far.line.map(p=>outward(end,here,p))
   event.piece=addPiece(host.pieces,makePiece({id:'P'+(++host.count),kind:'hair',owner:record.owner,serial:null,line,radius:record.diameterMm/2,speed:far.velocity}))
   record.held=null;record.age=0
  }
  if(!keep){
   const gone=record.parts[part],main=record.parts[record.main]
   record.parts=record.parts.filter(p=>p!==gone)
   if(record.held)record.held[0].part=record.parts.indexOf(main)
   record.main=max(0,record.parts.indexOf(main)) // not a limit: without the main part the first one takes its place
  }
  return event
 }

 // ---- Time -----------------------------------------------------------------

 /** Lets one step pass for all pulled hairs.
  * @param {object} world - the case [see below]
  * @param {object[]} world.strands - guides now [mm]
  * @param {object[]} world.around - everything that a hair can touch: the same, or what cuts have left of them and the parts that came off [mm]
  * @param {object} world.head - {position, quaternion} of the head in the room [mm, none]
  * @param {number} world.gravity - weight per mass [m/s2]
  * @param {number} world.dt - length of the step [s]
  * @param {(object|null)} snag - {id, target}: hair in the hand and place of the hand, or null [mm]
  * @returns {boolean} true when there are any
  * @equation see `advanceHair` in lab/filament-motion.js; the second end of a loop is a hand that never lets go
  * @source lab/filament.js
  * @limits pull-live, pull-back, pull-alone
  */
 step({strands,around=strands,head,gravity,dt},snag=null){
  if(!this.records.length)return false
  // A hand can take the next hair before a step has passed without the one it had.
  if(this.records.some(r=>r.held&&r.id!==snag?.id))this.open(id=>strands.find(h=>h.id===id)?.line,this.records.filter(r=>r.id!==snag?.id))
  const live=this.records.length-choices.live
  /** Lets the step pass for one of them.
   * @param {object} record - pulled hair, see `loosen`; moves [none]
   * @param {number} rank - its place in the list, the oldest one first [none]
   * @returns {boolean} true while it stays a pulled hair, false when it has gone back into the drawing [none]
   * @equation see `advanceHair`; an old or resting one keeps its shape
   * @source lab/filament-motion.js
   * @limits pull-live, pull-back
   */
  const pass=(record,rank)=>{
   const h=strands.find(t=>t.id===record.owner)
   if(!h)return true
   const move=movement({from:record.line,to:h.line}),home=!record.held&&!record.changed&&record.age>=choices.settle
   for(const [k,{end,other,state}] of record.parts.entries()){
    const here=seat(end,move),frame=carrier(end,here,head),arm=record.held?.find(a=>a.part===k)
    if((rank<live||home)&&!record.held){resetFilament(state,frame);continue}
    const held=arm?{index:arm.index,target:inward(end,here,snag.target)}:other?{index:state.line.length-1,target:inward(end,here,seat(other,move).at)}:null
    advanceHair(state,frame,gravity,held,this.bodies(around,record,end,here),dt)
   }
   if(record.held||home)return !home||record.last||this.gone()
   record.age+=dt
   if(record.changed||record.age<choices.settle)return true
   this.lay(record)
   return record.last||this.gone()
  }
  this.records=this.records.filter(pass)
  return true
 }
 /** Notes that a hair has gone back into the drawing.
  * @returns {boolean} false: it is no longer one of the pulled hairs [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 gone(){this.revision++;return false}
 /** Puts the hairs in order when the clock stops.
  * @param {Function} lineOf - lineOf(owner): guide of a loc now, or nothing [mm]
  * @param {boolean} still - true when their movement ends as well, false when it goes on later [none]
  * @returns {undefined} hairs that have not changed lie where they were drawn; all but the last one that a hand had go back into the drawing
  * @equation none, bookkeeping
  * @source this file
  * @limits pull-back
  */
 rest(lineOf,still){
  if(!this.records.length)return
  this.open(lineOf)
  const kept=this.records.filter(r=>r.changed||r.last)
  if(kept.length!==this.records.length)this.revision++
  this.records=kept
  for(const r of kept)if(!r.changed){this.lay(r);r.age=choices.settle}
  if(still)for(const {parts} of kept)for(const {state} of parts)resetFilament(state,null)
 }

 // ---- What it tells ---------------------------------------------------------

 /** Every pulled hair as it is drawn now.
  * @param {object[]} strands - guides now [mm]
  * @param {(object|null)} snag - {id, target}: hair in the hand and place of the hand, or null [mm]
  * @returns {object[]} entries {id, owner, kind, serial, line, diameterMm, held, record, spots}: name; loc; wound or loose, see lab/strands.js; number of the stretch; points in head axes [mm]; width [mm]; true for the one in the hand; its record; for every point the part and the number of the point in it [none]
  * @equation a tight side is drawn stretched evenly between loc and hand
  * @source `lineOf` in host.js, the same rule as for hairs from the scalp
  * @limits pull-straight
  */
 lines(strands,snag=null){
  const out=[]
  for(const record of this.records){
   const h=strands.find(t=>t.id===record.owner)
   if(!h)continue
   const move=movement({from:record.line,to:h.line}),{id,owner,kind,serial,diameterMm}=record,mine=snag?.id===id&&!!record.held,done=new Set()
   /** Points of one part in head axes, drawn out to the hand when it is held.
    * @param {number} k - number of the part [none]
    * @returns {number[][]} points [mm]
    * @equation p + gap min(1, arc / arc of the held point), then out of the loc, see `lifted`
    * @source host.js
    * @limits pull-straight
    */
   const shown=k=>{
    const {end,state}=record.parts[k],here=seat(end,move),line=state.line.map(p=>outward(end,here,p)),arm=mine&&record.held.find(a=>a.part===k)
    if(!arm)return line
    const gap=less(snag.target,line[arm.index]),long=upTo(state.lengths,arm.index)
    let arc=0
    return line.map((p,i)=>{if(i)arc+=state.lengths[i-1];const w=min(1,arc/long),q=p.map((x,a)=>x+w*gap[a]);return i&&i!==arm.index?this.lifted(q,h,record.girth):q})
   }
   /** Puts one line of hair into the list.
    * @param {string} name - its name [none]
    * @param {number[][]} line - its points [mm]
    * @param {number[][]} spots - part and number of each of them [none]
    * @param {boolean} held - true for the one in the hand [none]
    * @returns {undefined} the list gets longer
    * @equation none, bookkeeping
    * @source this file
    * @limits none
    */
   const add=(name,line,spots,held)=>{out.push({id:name,owner,kind,serial,line,diameterMm,held,record,spots})}
   if(record.held?.length===2){
    const [a,b]=record.held,one=shown(a.part),two=shown(b.part)
    done.add(a.part).add(b.part)
    add(id,[...one,...two.slice(0,-1).toReversed()],[...one.map((_,i)=>[a.part,i]),...two.slice(0,-1).map((_,i)=>[b.part,i]).toReversed()],mine)
   }
   for(const k of record.parts.keys()){
    if(done.has(k))continue
    const line=shown(k)
    add(k===record.main?id:id+'#'+(k+1),line,line.map((_,i)=>[k,i]),mine&&k===record.main)
   }
  }
  return out
 }
 /** Which stretches of hair are no longer where they were drawn.
  * @returns {object[]} entries {owner, kind, number, from, to, whole}: loc; wound or loose; number of the hair in its kind; first and last joint of the stretch; true when it is the whole hair. The same list is returned until something changes [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 get bare(){
  if(this.told?.revision!==this.revision)this.told={revision:this.revision,list:this.records.map(({owner,kind,number,from,to,whole})=>({owner,kind,number,from,to,whole}))}
  return this.told.list
 }
 /** What the pull does to the hair in the hand.
  * @param {string} id - name of the hair [none]
  * @param {number[]} hand - place of the hand [mm]
  * @param {object} world - the case
  * @param {object} world.h - guide of the loc now [mm]
  * @param {object} world.settings - scalp settings [as in evidence.js]
  * @param {number} world.pullN - pull of the hand [N]
  * @returns {(object|null)} {coilMm, stretchMm, slipMm, holdN, snapN}: how much the curl has opened, how much longer the fibre is, how far the hair has slid out of the loc [mm]; pull of the hand at which it slides and at which it snaps, Infinity for the one that comes later [N]
  * @equation sums over both sides
  * @source surface.js, strand.js
  * @limits none
  */
 readings(id,hand,{h,settings,pullN}){
  const record=this.find(id)
  if(!record?.held||!h)return null
  const arms=this.arms(record,h,hand),{pulls,limitN,snaps}=this.share(record,arms,settings,pullN),{hair}=record,fibre=fibreState(settings)
  /** Pull that opens the curl of this hair.
   * @param {number} rest - natural distance of its ends over its length [ratio]
   * @returns {number} the pull [N]
   * @equation see `coilScale` in strand.js
   * @source `coilScale` in strand.js
   * @limits none
   */
  const scale=rest=>max(1e-7,coilScale(hair.bending,rest,settings.curlRadius)) // not a limit: guards a straight hair against 0/0
  let coilMm=0,stretchMm=0
  arms.forEach(({long,rest},i)=>{const ratio=coilRatio(pulls[i],rest,scale(rest));coilMm+=long*(ratio-rest);stretchMm+=long*ratio*stretchAt(pulls[i]/hair.areaMm2,fibre)})
  return {coilMm,stretchMm,slipMm:record.parts.reduce((sum,{end,other})=>sum+end.slidMm+(other?.slidMm??0),0),holdN:snaps?Infinity:limitN,snapN:snaps?limitN:Infinity} // not a limit: a loose end has not slid
 }

 // ---- Saving ----------------------------------------------------------------

 /** Copies of all pulled hairs, for undo and for files.
  * @returns {object[]} plain data [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 snapshot(){return structuredClone(this.records)}
 /** Brings back a copy.
  * @param {object[]} records - result of `snapshot` or of `readPulled` [none]
  * @returns {undefined} replaces all pulled hairs
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 restore(records){this.records=structuredClone(records);this.revision++;this.told=null}
}

/** Checks pulled hairs that come from a file.
 * @param {*} list - what the file says [none]
 * @param {object[]} inventory - guides of the case [mm]
 * @returns {object[]} the same list
 * @equation none, bookkeeping
 * @source `PulledHairs`
 * @limits checks shapes and numbers; whether this hair exists in the drawing is not checked
 */
export function readPulled(list,inventory){
 /** Stops the reading with a message.
  * @param {string} what - what is wrong [none]
  * @returns {undefined} never, it throws
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 const fail=what=>{throw Error('A pulled hair in this file is damaged: '+what)}
 /** Is this a number within bounds?
  * @param {*} x - what the file says [unit of its own]
  * @param {number} [low=0] - lowest number allowed [same unit as x]
  * @param {number} [high=1e6] - highest one, far beyond any length or force here [same unit as x]
  * @returns {boolean} true when it is [none]
  * @equation low <= x <= high
  * @source this file
  * @limits none
  */
 const number=(x,low=0,high=1e6)=>Number.isFinite(x)&&x>=low&&x<=high
 /** Is this a place in the room?
  * @param {*} p - what the file says [mm]
  * @returns {boolean} true for three numbers of less than 3 m [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits a hair more than 3 m away from the head is taken for a damaged file
  */
 const place=p=>Array.isArray(p)&&p.length===3&&p.every(x=>Number.isFinite(x)&&abs(x)<3000)
 /** Is this an end of a hair in a loc?
  * @param {*} e - what the file says [none, mm]
  * @returns {boolean} true when it is [none]
  * @equation none, bookkeeping
  * @source `loosen`
  * @limits none
  */
 const sound=e=>!!e&&number(e.joint,0,4096)&&place(e.place)&&number(e.buriedMm)&&number(e.slidMm)&&typeof e.rooted==='boolean'
 const seen=new Set()
 if(!Array.isArray(list)||list.length>choices.most)fail('the list')
 for(const r of list){
  const h=inventory.find(t=>t.id===r?.owner)
  if(!h||!Number.isSafeInteger(r.serial)||r.serial<0||r.id!==surfaceId(r.owner,r.serial)||seen.has(r.id))fail('its name')
  seen.add(r.id)
  if((r.kind!==1&&r.kind!==2)||!Number.isSafeInteger(r.number)||!number(r.from,0,4096)||!number(r.to,0,4096)||typeof r.whole!=='boolean'||!Number.isSafeInteger(r.seed)||!Number.isSafeInteger(r.root)||!Number.isSafeInteger(r.snaps)||typeof r.changed!=='boolean'||typeof r.last!=='boolean'||!number(r.age)||!number(r.girth,0,choices.outside))fail('its numbers')
  if(!number(r.diameterMm,.005,.3)||!r.hair||!['areaMm2','bending','breakN','soundN'].every(key=>number(r.hair[key])&&r.hair[key]>0))fail('its strength')
  if(!Array.isArray(r.line)||r.line.length!==h.line.length||!r.line.every(place))fail('its loc')
  if(!Array.isArray(r.parts)||!r.parts.length||r.parts.length>8||!r.parts.every(p=>p&&sound(p.end)&&(p.other===null||sound(p.other))&&p.state?.wall===false&&validateFilament(p.state)))fail('its shape')
  if(!Number.isSafeInteger(r.main)||!r.parts[r.main])fail('its parts')
  if(r.held!==null&&(!Array.isArray(r.held)||r.held.length<1||r.held.length>2||!r.held.every(a=>r.parts[a?.part]&&Number.isSafeInteger(a.index)&&a.index>0&&a.index<r.parts[a.part].state.line.length)))fail('the hand')
 }
 return list
}
