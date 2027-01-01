// The hairs on the surface of a loc: those that wind round its body and those that lie
// loosely on it or stand off. They are most of what one sees of a loc. This file knows
//  - where each of them runs, on the same lines as the drawing in lab/section.js;
//  - which stretch of it lies free between two places where it goes into the loc;
//  - which one a pointer touches, and where the body of the loc ends the sight;
//  - how firmly the loc holds a stretch on both sides, and how far it reaches under a pull.
// What happens when somebody pulls one is in surface-pull.js.
//
// Lengths in mm, forces in N, places in head axes. A "joint" is a place along the guide of
// the loc, counted in its points.
import {uniform} from '../cycles.js'
import {looseHairs,openEnds,rng,shaftOf} from '../hair-geometry.js'
import {loose,wound} from '../strands.js'
import {woundHairs,woundRadius,woundWidth} from '../winding.js'
import {choices as pointer,fit,nearest} from './drawn.js'
import {evidence} from './evidence.js'
import {coilRatio,coilScale,hairLaw,rootKeys,stretchAt} from './strand.js'

const {acos,exp,floor,hypot,log,max,min,sqrt}=Math
const fixed=Object.fromEntries(Object.entries(evidence).filter(([,x])=>!x.setting).map(([key,x])=>[key,x.value]))

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {out: mean length of loc along which a hair lies free before it goes in again [mm]; least: shortest such length [mm]; turns: friction times turning angle at which a hair no longer slides [none]; crimp: share by which hair inside the loc gets longer when it is drawn straight [ratio]; core: part of the drawn radius of the loc that nothing can be seen through [ratio]; margin: room for the bending of the loc when hairs near a pointer are looked for [mm]; first, spread: shortest growing time and its range [days]}
 * @equation none, choices
 * @source turns: Warren, Ball and Goldstein 2018, arXiv 1804.07606, their models give 7.3 +- 0.2 and they state at least about 7; first and spread: lab/cycles.js
 * @limits surface-out, surface-hold, surface-crimp, surface-clock
 */
export const choices={out:5,least:1.5,turns:7,crimp:.05,core:.89,margin:1,first:730,spread:1097}
/** Start numbers of the random draws of this file, one per question, so that one answer never depends on another.
 * @type {object} {root: which root lends its size; time: how long the hair grew; age: how much it had grown when it passed the place; place: where it snaps} [none]
 * @equation none, a choice
 * @source arbitrary numbers, used nowhere else
 * @limits none
 */
const salt={root:0x3f84d5b5,time:0x27220a95,age:0x12835b01,place:0x243185be}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'surface-waist',where:'surfaceOf',what:'A loc of the older kind is drawn with 58 % of its thickness where its root hairs run into it, and is full five radii further on (`waist` in hair-geometry.js). Its weight and its touching with other locs still go by the full thickness there.',why:'The root hairs of a loc fill less room than the loc. It gets its thickness from fallen hairs that stay in it, and those gather further on. 58 % is where the drawing lets the root hairs end, not a measurement.',effect:'The drawn loc has 2 to 4 % less volume than the weight counts. Locs of the growth engine take their thickness from their own hairs.',evidence:'assumption'},
 {id:'surface-out',where:'surfaceOf',what:'A hair that runs along the loc lies free over 2.5 to 7.5 mm of the loc, 5 in the mean. At both ends of such a stretch it goes into the loc.',why:'The drawing shows such hairs as one line along the whole loc. In a real loc every hair dives in and comes out again. How often was never measured.',effect:'It decides how long a loop the hand can lift before the loc comes along.',evidence:'assumption'},
 {id:'surface-hold',where:'holdOf',what:'What holds a hair in the loc grows by a factor of 1100 over the length locHold. Beyond that length the hair snaps before it slides.',why:'Fibres in a thread lock when friction times the sum of all turns reaches about 7 (a calculation, no test). For tightly coiled hair that is 14 to 47 mm if every coil turns round other hairs. Nobody ever pulled one hair out of a loc and measured the force.',effect:'It decides whether a hair slides out or snaps.',evidence:'assumption'},
 {id:'surface-clock',where:'rootingOf',what:'How much of a hair lies on both sides in the loc, and whether it still sits in its root, is drawn from the growing time and speed of the case. It is not followed from hair to hair.',why:'The drawing does not know which root a hair on the surface belongs to. The growth engine will.',effect:'Right for the crowd, by chance for the single hair.',evidence:'assumption'},
 {id:'surface-root',where:'holdOf',what:'A hair on the surface that still sits in its root never comes out by the root, and the root does not feel the pull.',why:'Friction in the loc takes up the pull within a few millimetres. Only within about 2 mm of the scalp would the root feel it.',effect:'Hairs on the lowest 2 mm of a loc hold a little too well.',evidence:'derived'},
 {id:'surface-crimp',where:'reachOf',what:'Hair inside the loc gets 5 % longer where the pull draws it straight.',why:'It lies in small bends there. How strong they are was never measured.',effect:'A pulled hair comes 1 to 2 mm out of the loc before it slides, and goes back when it is let go.',evidence:'assumption'},
 {id:'surface-core',where:'coreOnRay',what:'The body of the loc hides what lies behind 89 % of its drawn radius.',why:'The surface of the body is uneven by up to 11 %.',effect:'At the very edge of a loc a hair on its far side can be taken.',evidence:'derived'},
 {id:'surface-round',where:'wayRound, gripRound',what:'For a tight hair the loc is a round post, straight and as thick as at the place where the hair goes in. The hair takes the shortest way round it and rubs on it like a rope on a post.',why:'A short way round a loc hardly notices that the loc is bent or uneven. How a hair rubs along the fuzz of a loc was never measured, so the friction of hair on hair is used.',effect:'With a quarter turn round the loc the hand can pull 27 % harder before the hair slides out.',evidence:'assumption'},
 {id:'surface-most',where:'pullAt',what:'A pull is looked for between 0.01 micronewton and 5 N, in 50 halvings.',why:'The law of the hair gives the distance for a pull, not the pull for a distance.',effect:'None: the strongest hair snaps far below 5 N, and 50 halvings are exact to the last digit.',evidence:'derived'},
 {id:'surface-painted',where:'surfaceUnder',what:'From afar the wound hairs are only painted on the loc. They can be taken all the same.',why:'They are thinner than a pixel there.',effect:'A hair that was taken stays in the painting until one comes closer.',evidence:'derived'}
]

/** Shortest way of a tight hair from the place where it leaves the loc to the hand. Where the body of the loc is in between, the hair lies round it.
 * @param {number[]} from - place where it leaves the loc [mm]
 * @param {number[]} to - place of the hand [mm]
 * @param {object} body - the loc there
 * @param {number[]} body.at - a point on its middle line [mm]
 * @param {number[]} body.axis - its direction there, unit vector [none]
 * @param {number} body.radius - radius of the part that a hair does not get through [mm]
 * @returns {object} {long, way, turn}: length of the way [mm]; unit vector in which the hair arrives at the hand [none]; angle by which it bends round the loc, 0 for a straight way [rad]
 * @equation the loc is a cylinder of radius b. Seen along it the hair is straight when the angle between both places is at most acos(b / r1) + acos(b / r2). Else P = sqrt(r1^2 - b^2) + b a + sqrt(r2^2 - b^2), a = what the angle has more. Unrolled, the hair is a straight line: long = sqrt(P^2 + h^2), h = distance along the loc; it bends by a P / long
 * @source geometry: shortest line on a cylinder
 * @limits surface-round
 */
export function wayRound(from,to,{at,axis,radius}){
 const e=[0,0,0],n=[0,0,0],way=[0,0,0]
 let rise=0,first=0,second=0
 for(let k=0;k<3;k++){e[k]=from[k]-at[k];n[k]=to[k]-at[k];way[k]=to[k]-from[k];first+=e[k]*axis[k];second+=n[k]*axis[k]}
 rise=second-first
 const straight=hypot(...way),size=max(1e-9,straight) // not a limit: guards 0/0
 for(let k=0;k<3;k++){e[k]-=first*axis[k];n[k]-=second*axis[k];way[k]/=size}
 const near=hypot(...e),far=hypot(...n)
 if(near<1e-6||far<1e-6)return {long:straight,way,turn:0}
 // A hand cannot be inside the loc. There it counts as lying on it.
 const b=min(radius,near),r=max(far,b),turn=acos(max(-1,min(1,(e[0]*n[0]+e[1]*n[1]+e[2]*n[2])/(near*far))))-acos(b/near)-acos(b/r)
 if(!(turn>0))return {long:straight,way,turn:0}
 const free=sqrt(r*r-b*b),flat=sqrt(near*near-b*b)+b*turn+free,long=hypot(flat,rise)
 // At the hand: n points away from the middle line, m across it towards the place where the hair comes from.
 let m=[0,0,0],along=0
 for(let k=0;k<3;k++){n[k]/=far;along+=e[k]*n[k]}
 for(let k=0;k<3;k++)m[k]=e[k]-along*n[k]
 // Right behind the loc both ways round are equally long.
 if(hypot(...m)<1e-6*near)m=[axis[1]*n[2]-axis[2]*n[1],axis[2]*n[0]-axis[0]*n[2],axis[0]*n[1]-axis[1]*n[0]]
 const wide=hypot(...m)
 for(let k=0;k<3;k++)way[k]=flat/long*(free*n[k]-b*m[k]/wide)/r+rise/long*axis[k]
 return {long,way,turn:turn*flat/long}
}
/** How much harder the hand can pull than the place where the hair goes into the loc feels, because the hair lies round the loc.
 * @param {number} turn - angle by which it bends round the loc [rad]
 * @param {object} settings - scalp settings
 * @param {number} settings.wetness - 0 dry to 1 soaked [share]
 * @returns {number} pull of the hand over pull at the loc, at least 1 [ratio]
 * @equation exp(mu turn), mu from dry to wet hair with the wetness
 * @source Euler and Eytelwein for a rope round a post; mu from evidence.js, hairFriction and hairFrictionWet
 * @limits surface-round
 */
export const gripRound=(turn,{wetness=0})=>exp((fixed.hairFriction+wetness*(fixed.hairFrictionWet-fixed.hairFriction))*turn)

/** Every hair on the surface of a loc, in the pose for which the loc was drawn.
 * @param {object} h - guide of the loc, as given to `buildSection` in lab/section.js [mm]
 * @param {object} s - settings of the case [as in lab/settings.js]
 * @returns {object} {points: x, y, z of all points [mm]; joint: their places along the guide; starts: first point of every hair, and the end; kinds, numbers: kind of every hair as in lab/strands.js, its number in that kind; from, to: first and last point of every free stretch; hair: the hair it belongs to; open: 1 when its last point is a free end; ball: middle and size of every stretch [mm]; middle: its joint; around: reach of the hairs round every joint [mm]; core: x, y, z and radius of the body [mm]; coreJoint: their joints} [none where no unit is given]
 * @equation the same curves as the drawing; a stretch of a hair along the loc covers `choices.out` x (0.5 to 1.5) of the loc
 * @source lab/winding.js, lab/hair-geometry.js; a test compares every point with the drawing
 * @limits surface-out
 */
export function surfaceOf(h,s){
 const shaft=shaftOf(h,s),{n,frames,phase,swirl}=shaft,last=h.line.length-1,hi=h.radii.length-1,count={[wound]:0,[loose]:0}
 let room=1<<16,points=new Float32Array(3*room),joint=new Float32Array(room),total=0
 const starts=[0],kinds=[],numbers=[],from=[],to=[],hair=[],open=[],R=rng(h.seed^0x2b7e1516)
 /** Adds a point to the hair that is being written.
  * @param {number} x - place [mm]
  * @param {number} y - second number [mm]
  * @param {number} z - third number [mm]
  * @param {number} at - joint that it belongs to [none]
  * @returns {undefined} nothing
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 const add=(x,y,z,at)=>{
  if(total===room){room*=2;const p=new Float32Array(3*room),j=new Float32Array(room);p.set(points);j.set(joint);points=p;joint=j}
  points[3*total]=x;points[3*total+1]=y;points[3*total+2]=z;joint[total++]=at
 }
 /** Ends a hair and finds its free stretches.
  * @param {number} kind - wound or loose [none]
  * @param {string} way - long, loop or open, see `looseHairs` [none]
  * @returns {undefined} nothing
  * @equation see `surfaceOf`
  * @source this file
  * @limits surface-out
  */
 const end=(kind,way)=>{
  const first=starts.at(-1),number=count[kind]++
  if(total-first<2){total=first;return}
  const id=kinds.length,stop=total-1
  starts.push(total);kinds.push(kind);numbers.push(number)
  let begin=first,arc=0,goal=choices.out*(.5+(way==='long'?R():0))
  // Measured along the loc, so that the same stretches come out in every pose.
  if(way==='long')for(let i=first+1;i<stop;i++){
   arc=(joint[i]-joint[begin])/last*h.L
   if(arc<goal)continue
   from.push(begin);to.push(i);hair.push(id);open.push(0)
   begin=i;goal=choices.out*(.5+R())
  }
  // The rest at the tip of the loc ends in the open. A very short one stays with the stretch before it.
  if(way==='long'&&(joint[stop]-joint[begin])/last*h.L<choices.least&&begin>first){to[to.length-1]=stop;open[open.length-1]=1}
  else{from.push(begin);to.push(stop);hair.push(id);open.push(way==='loop'?0:1)}
 }
 const {hairs,places}=woundHairs(h,shaft.s,frames,phase,rng(h.seed^0x7931)),turned=Float64Array.from(places,swirl)
 for(const each of hairs){
  for(let f=0;f<=n;f++){
   const {center:c,u,v,r,x:dist}=frames[f]
   if(!(woundWidth(each,h,shaft.s,dist,r)>0))continue
   const x=places[f],a=each.angle(f),radius=woundRadius(each,shaft.s,phase,turned[f],x,r,a),A=radius*Math.cos(a),B=radius*Math.sin(a)
   add(c.x+A*u.x+B*v.x,c.y+A*u.y+B*v.y,c.z+A*u.z+B*v.z,min(f/n*last,last+1-1.0001)) // not a limit: the drawing keeps the last point just before the last joint
  }
  end(wound,'long')
 }
 let way=null
 const path={
  /** Begins the next loose hair and ends the one before it.
   * @param {number} _ - width of the hair, not used here [mm]
   * @param {string} next - long, loop or open, see `looseHairs` [none]
   * @returns {undefined} nothing
   * @equation none, bookkeeping
   * @source `looseHairs` in lab/hair-geometry.js calls it
   * @limits none
   */
  start:(_,next)=>{if(way)end(loose,way);way=next},
  /** Goes on to the next point of the loose hair.
   * @param {number} x - place [mm]
   * @param {number} y - second number [mm]
   * @param {number} z - third number [mm]
   * @param {number} t - its place along the loc, 0 at the scalp and 1 at the tip [share]
   * @returns {undefined} nothing
   * @equation joint = t x last joint
   * @source lab/section.js, the drawing does the same
   * @limits none
   */
  to:(x,y,z,t)=>add(x,y,z,min(hi-.0001,max(0,t*hi))) // not a limit: as in lab/section.js
 }
 looseHairs(shaft,path);openEnds(shaft,path)
 if(way)end(loose,way)
 // A ball round every stretch and the reach round every joint, for a quick search.
 const m=from.length,ball=new Float32Array(4*m),middle=new Float32Array(m),around=new Float32Array(last+1)
 for(let k=0;k<m;k++){
  let lx=Infinity,ly=Infinity,lz=Infinity,hx=-Infinity,hy=-Infinity,hz=-Infinity,far=0
  for(let i=from[k];i<=to[k];i++){
   const x=points[3*i],y=points[3*i+1],z=points[3*i+2],j=floor(joint[i]),a=h.line[j]
   if(x<lx)lx=x;if(x>hx)hx=x;if(y<ly)ly=y;if(y>hy)hy=y;if(z<lz)lz=z;if(z>hz)hz=z
   around[j]=max(around[j],hypot(x-a[0],y-a[1],z-a[2]))
  }
  const x=(lx+hx)/2,y=(ly+hy)/2,z=(lz+hz)/2
  for(let i=from[k];i<=to[k];i++)far=max(far,hypot(points[3*i]-x,points[3*i+1]-y,points[3*i+2]-z))
  ball.set([x,y,z,far],4*k);middle[k]=joint[(from[k]+to[k])>>1]
 }
 const core=new Float32Array(4*(n+1)),coreJoint=new Float32Array(n+1)
 frames.forEach(({center:c,r},f)=>{core.set([c.x,c.y,c.z,choices.core*r],4*f);coreJoint[f]=min(f/n*last,last-.0001)}) // not a limit: a place beyond the tip counts as the tip
 return {id:h.id,seed:h.seed,points:points.slice(0,3*total),joint:joint.slice(0,total),starts:Uint32Array.from(starts),kinds:Uint8Array.from(kinds),numbers:Uint32Array.from(numbers),
  from:Uint32Array.from(from),to:Uint32Array.from(to),hair:Uint32Array.from(hair),open:Uint8Array.from(open),ball,middle,around,core,coreJoint}
}

/** Name of a free stretch of hair on the surface of a loc.
 * @param {string} owner - name of the loc [none]
 * @param {number} k - number of the stretch, from 0 [none]
 * @returns {string} for example L01.06/S0124
 * @equation none, bookkeeping
 * @source this file
 * @limits the numbers change with the length and the settings of the loc
 */
export const surfaceId=(owner,k)=>owner+'/S'+String(k+1).padStart(4,'0')
/** The free stretch that a name stands for.
 * @param {string} id - result of `surfaceId`, or any other text [none]
 * @returns {(object|null)} {owner, stretch}: loc, number of the stretch from 0; null when it is no such name [none]
 * @equation inverse of `surfaceId`
 * @source this file
 * @limits whether there is such a stretch is not checked
 */
export function stretchOf(id){
 const [,owner,number]=/^(.+)\/S(\d{4,})$/.exec(id)??[],stretch=Number(number)-1 // not a limit: a text of another form is no such name
 return owner&&stretch>=0&&surfaceId(owner,stretch)===id?{owner,stretch}:null
}

/** Which joints of a loc a pointer passes closely enough to touch a hair there.
 * @param {object} surface - result of `surfaceOf`
 * @param {Float32Array} surface.around - reach of the hairs round every joint [mm]
 * @param {number[][]} to - points of the guide now [mm]
 * @param {object} ray - the pointer as a ray in head axes
 * @param {number[]} ray.origin - where it starts [mm]
 * @param {number[]} ray.direction - unit vector [none]
 * @param {number} tolerance - how far beside the ray a hair may be [mm]
 * @returns {(Uint8Array|null)} 1 for such a joint; null when there is none [none]
 * @equation distance of the joint from the ray <= reach of the hairs round it + tolerance + `choices.margin`
 * @source geometry
 * @limits none
 */
export function jointsOnRay({around},to,{origin:o,direction:w},tolerance){
 const out=new Uint8Array(to.length)
 let any=false
 for(let j=0;j<to.length;j++){
  const x=to[j][0]-o[0],y=to[j][1]-o[1],z=to[j][2]-o[2],s=x*w[0]+y*w[1]+z*w[2],far=sqrt(max(0,x*x+y*y+z*z-s*s)) // not a limit: guards against rounding
  if(around[j]>0&&far<=around[j]+tolerance+choices.margin){out[j]=1;any=true}
 }
 return any?out:null
}

/** Where a pointer meets the body of a loc.
 * @param {object} surface - result of `surfaceOf`
 * @param {Float32Array} surface.core - x, y, z and radius of the body, point after point [mm]
 * @param {Float32Array} surface.coreJoint - places of these points along the guide, counted in joints [none]
 * @param {object} move - result of `movement` in drawn.js for this loc [none]
 * @param {object} ray - the pointer as a ray in head axes
 * @param {number[]} ray.origin - where it starts [mm]
 * @param {number[]} ray.direction - unit vector [none]
 * @param {Uint8Array} joints - result of `jointsOnRay` [none]
 * @returns {number} distance along the ray; Infinity when it passes the body [mm]
 * @equation nearest entry into the balls of radius 0.89 r round the points of the centre line
 * @source geometry
 * @limits surface-core
 */
export function coreOnRay({core,coreJoint},move,{origin:o,direction:w},joints){
 const q=[0,0,0]
 let best=Infinity
 for(let f=0;f<coreJoint.length;f++){
  const r=core[4*f+3]
  if(!(r>0)||!joints[floor(coreJoint[f])])continue
  move.near(core[4*f],core[4*f+1],core[4*f+2],coreJoint[f],q,1)
  const x=q[0]-o[0],y=q[1]-o[1],z=q[2]-o[2],s=x*w[0]+y*w[1]+z*w[2],left=r*r-(x*x+y*y+z*z-s*s)
  if(left>0&&s>0)best=min(best,s-sqrt(left))
 }
 return best
}

/** The stretch of hair on the surface of a loc that lies under a pointer.
 * @param {object} surface - result of `surfaceOf` [mm]
 * @param {object} move - result of `movement` in drawn.js for this loc [none]
 * @param {object} ray - the pointer as a ray in head axes
 * @param {number[]} ray.origin - where it starts [mm]
 * @param {number[]} ray.direction - unit vector [none]
 * @param {object} reach - how near a hair has to be
 * @param {number} reach.tolerance - how far beside the ray a hair may be [mm]
 * @param {number} reach.pixel - size of a pixel of the screen at that distance [mm]
 * @param {Uint8Array} joints - result of `jointsOnRay` [none]
 * @param {(Set|null)} gone - numbers of stretches that are no longer where they were drawn [none]
 * @param {number} sight - how far along the ray one can see [mm]
 * @returns {(object|null)} {stretch, index, at, score}: number of the stretch; its point nearest to the pointer, counted from its start; the place there [mm]; the smaller the score, the better, see `fit` [none]; null when no hair is near
 * @equation the place with the least `fit` wins
 * @source drawn.js, the same rule as for hairs from the scalp
 * @limits surface-painted
 */
export function surfaceUnder(surface,move,{origin:o,direction:w},{tolerance,pixel=0},joints,gone=null,sight=Infinity){
 const {points:p,joint,from,to,ball,middle}=surface,a=[0,0,0],b=[0,0,0],hit={far:0,along:0,t:0}
 let best=null,score=Infinity,beside=tolerance
 for(let k=0;k<from.length;k++){
  if(!joints[floor(middle[k])]&&!joints[floor(joint[from[k]])]&&!joints[floor(joint[to[k]])]||gone?.has(k))continue
  move.near(ball[4*k],ball[4*k+1],ball[4*k+2],middle[k],a,1)
  const x=a[0]-o[0],y=a[1]-o[1],z=a[2]-o[2],s=x*w[0]+y*w[1]+z*w[2],room=ball[4*k+3]+beside+choices.margin
  if(x*x+y*y+z*z-s*s>room*room||s-room>sight)continue
  for(let i=from[k];i<=to[k];i++){
   move.near(p[3*i],p[3*i+1],p[3*i+2],joint[i],b,1)
   if(i>from[k]){
    nearest(o,w,a,b,hit)
    if(hit.far<=beside&&hit.along>0&&hit.along<sight){
     const value=fit(hit,pixel)
     if(value<score){
      score=value;best={stretch:k,index:(hit.t>.5?i:i-1)-from[k],at:a.map((v,c)=>v+hit.t*(b[c]-v)),score}
      if(score<pointer.missed)beside=max(pointer.half,pixel)
     }
    }
   }
   a[0]=b[0];a[1]=b[1];a[2]=b[2]
  }
 }
 return best
}

// ---- How the loc holds it ----------------------------------------------------

/** What the loc hides of a hair that shows on its surface, and how strong the hair is.
 * @param {object} surface - result of `surfaceOf` [mm]
 * @param {number} stretch - number of the free stretch [none]
 * @param {object} loc - the loc
 * @param {number} loc.length - its length [mm]
 * @param {number} loc.joints - number of the last point of its guide [none]
 * @param {object} grown - how the loc has grown
 * @param {number} grown.rate - growth of a hair [mm/day]
 * @param {number} grown.share - length of loc made of one mm of hair [ratio]
 * @param {object} records - root records of the hairs of the loc, see `rootRecords` in follicle.js [none]
 * @param {object} settings - scalp settings [as in evidence.js]
 * @returns {object} {root: number of the root hair that lends its size and strength; ends: one entry per place where the hair goes into the loc, {point: number of the point in `surface`, buriedMm: hair in the loc beyond it [mm], rooted: true when it ends in its root}, second null for a free end; widthMm; areaMm2; bending [N mm2]; breakN: pull at which its weakest place snaps [N]; soundN: the same for the rest of it [N]}
 * @equation time of growth T = 730 + 1097 a days, G = T rate; g = b G hair had grown when it passed here; so min(g, hair up to the tip of the loc) lies towards the tip, min(G - g, hair down to the scalp) towards the root, and it still sits in its root when G - g reaches the scalp; a, b are random draws
 * @source growing times of lab/cycles.js; the rest follows from growth at a steady speed
 * @limits surface-clock
 */
export function rootingOf(surface,stretch,{length,joints},{rate,share},records,settings){
 const {seed,from,to,joint,open,points}=surface,count=records.wide.length
 /** Random number for one question about this stretch of hair.
  * @param {number} trait - one of `salt` [none]
  * @returns {number} evenly spread between 0 and 1, never 0 [none]
  * @equation see `uniform` in lab/cycles.js, half a step up
  * @source this file
  * @limits none
  */
 const draw=trait=>uniform(seed,stretch,trait)+2**-33
 const k=min(count-1,floor(draw(salt.root)*count)) // not a limit: a draw of 1 would be one too many
 const hairPerMm=1/max(.1,share),down=joint[from[stretch]]/joints*length*hairPerMm,up=max(0,1-joint[to[stretch]]/joints)*length*hairPerMm // not a limit: a loc cannot be made of more than ten times its length of hair; the last joint is the tip
 let out=0
 for(let i=from[stretch]+1;i<=to[stretch];i++)out+=hypot(points[3*i]-points[3*i-3],points[3*i+1]-points[3*i-2],points[3*i+2]-points[3*i-1])
 const grown=(choices.first+choices.spread*draw(salt.time))*rate,before=open[stretch]?0:draw(salt.age)*grown,rest=max(0,grown-before-out),rooted=rest>=down // not a limit: a hair is not shorter than what shows of it
 const ends=[{point:from[stretch],buriedMm:min(rest,down),rooted},open[stretch]?null:{point:to[stretch],buriedMm:min(before,up),rooted:false}]
 const one={};for(const key of ['u','v',...rootKeys])one[key]=[records[key][k]]
 // A weak place counts when it lies in the free stretch or where the pull reaches into the loc.
 const contour=out+ends.reduce((sum,end)=>sum+(end?min(end.buriedMm,settings.locHold):0),0),law=hairLaw(one,settings,{contour:[contour]}),sound=hairLaw(one,{...settings,weakShare:0},{contour:[contour]})
 return {root:k,ends,widthMm:sqrt(one.wide[0]*one.thin[0])*1e-3,areaMm2:law.area[0],bending:law.bending[0],breakN:law.breakN[0],soundN:max(law.breakN[0],sound.breakN[0])}
}

/** Pull at which a hair starts to slide out of the loc on one side.
 * @param {object} end - the side of the hair
 * @param {number} end.buriedMm - hair that still lies in the loc there [mm]
 * @param {boolean} end.rooted - true when it ends in its root [none]
 * @param {object} hair - the hair
 * @param {number} hair.soundN - pull at which it snaps where it has no weak place [N]
 * @param {number} lock - setting locHold: length that holds as firmly as the hair is strong [mm]
 * @returns {number} pull; Infinity for a hair that still sits in its root [N]
 * @equation N = soundN exp(7 (b / lock - 1))
 * @source rope friction N = N0 exp(mu angle) (established); 7 from Warren, Ball and Goldstein 2018, arXiv 1804.07606; the length from the coil of 4C hair, a hypothesis
 * @limits surface-hold, surface-root
 */
export const holdOf=({buriedMm,rooted},{soundN},lock)=>rooted?Infinity:soundN*exp(min(60,choices.turns*(buriedMm/lock-1))) // not a limit: 60 keeps the number finite, by then the hair has long snapped

/** How far one side of a pulled hair reaches: distance from the place where it leaves the loc to the hand.
 * @param {object} side - the side of the hair
 * @param {number} side.longMm - hair between loc and hand [mm]
 * @param {number} side.rest - distance over length when nothing pulls [ratio]
 * @param {number} side.buriedMm - hair that lies in the loc there [mm]
 * @param {object} hair - the hair
 * @param {number} hair.areaMm2 - its cross-section [mm2]
 * @param {number} hair.bending - its stiffness against bending [N mm2]
 * @param {number} hair.soundN - pull at which it snaps where it has no weak place [N]
 * @param {object} world - what holds for all hairs of the case
 * @param {object} world.fibre - result of `fibreState` in strand.js [MPa]
 * @param {number} world.lock - setting locHold [mm]
 * @param {number} world.radius - setting curlRadius [mm]
 * @param {number} force - pull in it [N]
 * @returns {number} distance [mm]
 * @equation c = l x(F) (1 + stretch(F)) + 0.05 min(b, lock / 7 ln(1 + F / N0)), x = opening of the curl, N0 = soundN exp(-7)
 * @source strand.js for curl and stretch; the second term is the hair in the loc that the pull has reached, times its bends
 * @limits surface-crimp
 */
export function reachOf({longMm,rest,buriedMm},{areaMm2,bending,soundN},{fibre,lock,radius},force){
 const scale=max(1e-7,coilScale(bending,rest,radius)),reached=min(buriedMm,lock/choices.turns*log(1+force/(soundN*exp(-choices.turns)))) // not a limit: guards a straight hair against 0/0
 return longMm*coilRatio(force,rest,scale)*(1+stretchAt(force/areaMm2,fibre))+choices.crimp*reached
}

/** Pull in one side of a hair when loc and hand are a given distance apart.
 * @param {object} side - the side of the hair, as in `reachOf` [as in `reachOf`]
 * @param {object} hair - the hair, as in `reachOf` [as in `reachOf`]
 * @param {object} world - what holds for all hairs, as in `reachOf` [as in `reachOf`]
 * @param {number} distance - from the place where the hair leaves the loc to the hand [mm]
 * @returns {number} pull; 0 when the hair hangs loose [N]
 * @equation `reachOf`(F) = distance, solved by 50 halvings between 0.01 uN and 5 N
 * @source this file
 * @limits surface-most
 */
export function pullAt(side,hair,world,distance){
 if(distance<=reachOf(side,hair,world,0))return 0
 let low=log(1e-8),high=log(5)
 if(distance>=reachOf(side,hair,world,5))return 5
 for(let k=0;k<50;k++){const mid=(low+high)/2;if(reachOf(side,hair,world,exp(mid))<distance)low=mid;else high=mid}
 return exp((low+high)/2)
}

/** Where along the pulled side a hair snaps.
 * @param {object} surface - result of `surfaceOf`, or anything with its seed
 * @param {number} surface.seed - start number of the loc for random draws [none]
 * @param {number} stretch - number of the free stretch [none]
 * @param {number} turn - 0 for the first time it snaps, 1 for the second [none]
 * @returns {number} place between loc and hand, as a share of the length between them [ratio]
 * @equation a random draw between 0.05 and 0.95
 * @source strand.js: a hair snaps at one of its weak places, and these lie at random
 * @limits none
 */
export const snapPlace=({seed},stretch,turn=0)=>.05+.9*uniform(seed,stretch,salt.place+turn)

/** What is left of the coil of a hair that comes out of the loc.
 * @returns {number} distance over length without pull [ratio]
 * @equation none
 * @source evidence.js, coilRest
 * @limits none
 */
export const slackRatio=fixed.coilRest
