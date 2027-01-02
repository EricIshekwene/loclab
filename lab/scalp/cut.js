// A cut through a whole loc.
//
// Scissors take the lower part of a loc away. What stays on the head gets lighter and springs up
// a little. What comes off has no root any more: it falls, lies on other locs or on the head, or
// stays in the hand that holds it. Both are still the same loc: the same hairs, the same natural
// bend, the same joints, so nothing of its movement is lost at the moment of the cut.
//
// The joints of a loc stand every 5 mm or so. A cut lies somewhere between two of them, and the
// guide keeps the joint beyond it: `ends` says how much of that last piece is really there. The
// rods (rods.js) count weight, inertia and contact only up to there.
//
// Lengths in mm, angles in rad, forces in N, places in head axes.
import {locLoad,ownStiffness,ownWeight} from './carry.js'
import {push} from './coupling.js'
import {constantsOf} from './evidence.js'
import {apartDrawn,carryAcross,choices as rodChoices,elsewhere,makeup,matrixOf,restPush,Rod,surfaces} from './rods.js'

const {abs,atan2,ceil,floor,max,min,sqrt,PI}=Math
const fixed=constantsOf()

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {least: shortest part of a loc that can be cut off [mm]; long: length of a piece of time in which inertia plays no part [s]; rounds: most pieces of time in the search for the balance [none]; counts: what the head carries of the weight is worked out anew in the first so many of them [none]; inner: most rounds within one of them [none]; tries: how often one of them is made four times shorter [none]; close: no joint moves further than this at the balance [mm]; fine: the slope of the head is read from places that far to each side [mm]; near: the head and other locs are looked for up to this far from the surface of a loc [mm]; leap: longest way of a joint in one round where other locs are in the way [mm]}
 * @equation none, choices
 * @source this file
 * @limits cut-least, cut-search, cut-head, cut-carried
 */
export const choices={least:1,long:10,rounds:200,counts:30,inner:30,tries:12,close:1e-5,fine:1.5,near:4,leap:3}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'cut-skin',where:'Foot',what:'While a shorter loc looks for its rest, the skin under it stays where it is and only its root hairs give way.',why:'The skin is worked out for one place at a time, and a resting pose has to be there for every loc that was ever cut.',effect:'On living skin the neck of a loc that was cut short goes further back than it does here. The 134 locs of a usual head would turn by up to 10 degrees more and stand up to 2.6 mm further away with 85 % cut off, and up to 0.8 mm further away with a quarter cut off.',evidence:'measured'},
 {id:'cut-head',where:'skinUnder, bedOf, balanced, choices.fine, choices.near',what:'While a shorter loc looks for its rest, the head pushes back at its joints where it would come deeper into the skin than the whole loc lay at rest, without friction and with a slope that is taken over 3 mm.',why:'The head comes from a scan with facets of a few millimetres. Its slope jumps from one to the next, and the search would run to and fro between them.',effect:'A facet 4 mm wide lies up to 0.03 mm inside the round of a head of this size, so the loc may come to rest that much too high or too low. Without friction it may also lie further down than a real one would. Once the loc moves, it feels the head with friction like every other loc.',evidence:'derived'},
 {id:'cut-carried',where:'balanced, choices.counts',what:'What the head carries of the weight of a resting loc comes from `locLoad`, as in the running scalp. In the search for a resting pose it is worked out anew in the first 30 steps and then stays. Each time the number of joints that lie on the head changes, a new value counts for less.',why:'A joint counts as lying on the head when it is near enough. One that stands right at that border would come down and go up in turn, without end. The mean is the part that keeps it at the border.',effect:'None when no joint stands at the border. Otherwise the number that the scalp works out for the resting pose is off, and the difference is put on the neck as a constant load, see site-reseat.',evidence:'derived'},
 {id:'cut-balance',where:'balanced',what:'The resting pose of a shorter loc is the one in which it would hang if no other loc were in its way.',why:'What lies beside it can move.',effect:'When another loc is in the way, the loc leans on it and never reaches that pose. Two locs that have grown together lie there as if they had not, and their ties pull them back to each other. The natural bend stays the one of the whole loc; real hair takes on a part of a new pose within days.',evidence:'derived'},
 {id:'cut-search',where:'balanced, choices.long, choices.rounds, choices.inner, choices.tries, choices.close',what:'The search for a resting pose takes at most 200 steps of at most 10 s, with at most 30 rounds in each. A step that does not settle is tried again up to 12 times, four times shorter each time. What it has found by then counts as the resting pose.',why:'A search has to end.',effect:'None: 1,072 cuts at eight places of all 134 locs of the usual head needed at most 32 steps, and no joint moved by more than 0.00001 mm in the last one.',evidence:'measured'},
 {id:'cut-hold',where:'sectionOf',what:'A loc holds together at a cut end as well as before. No hair falls out of the end, and the end does not open up.',why:'How fast the end of a cut loc comes undone was never measured. Hairs of a finished loc are felted over its whole length.',effect:'A cut end stays blunt. On a young loc that is not felted yet short pieces of hair would fall out.',evidence:'assumption'},
 {id:'cut-least',where:'sectionOf, choices.least',what:'A part shorter than 1 mm cannot be cut off.',why:'It would be a slice that is much wider than long, and a loc is worked out as a rod.',effect:'A cut nearer than 1 mm to an end is refused.',evidence:'derived'},
]

/** Gives a guide a note that is not written into files.
 * @param {object} h - the guide, changed in place [none]
 * @param {string} name - name of the note [none]
 * @param {*} value - what it says [none]
 * @returns {undefined} changes h
 * @equation none, bookkeeping
 * @source `_mat` and `_start` in lab/design.js do the same
 * @limits none
 */
const note=(h,name,value)=>{Object.defineProperty(h,name,{value,configurable:true,writable:true})}

/** The guide of the whole loc that a part was cut from.
 * @param {object} h - guide of any loc or part [none]
 * @returns {object} the whole guide; h itself when it was never cut [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
export const wholeOf=h=>h._whole??h // not a limit: a loc without this note is whole

/** Angle between two directions that are both square to a third one.
 * @param {ArrayLike<number>} a - list with the first direction [none]
 * @param {ArrayLike<number>} b - list with the second one [none]
 * @param {number} i - place of both in their lists [none]
 * @param {ArrayLike<number>} x - joints, 3 per joint; the third direction is the piece that ends at place i [mm]
 * @returns {number} turn from a to b, right-handed about the piece [rad]
 * @equation atan2((a x b).t, a.b), t = unit vector along the piece
 * @source geometry
 * @limits none
 */
export function turnAbout(a,b,i,x){
 const dx=x[i]-x[i-3],dy=x[i+1]-x[i-2],dz=x[i+2]-x[i-1],d=sqrt(dx*dx+dy*dy+dz*dz)
 return atan2(((a[i+1]*b[i+2]-a[i+2]*b[i+1])*dx+(a[i+2]*b[i]-a[i]*b[i+2])*dy+(a[i]*b[i+1]-a[i+1]*b[i])*dz)/d,a[i]*b[i]+a[i+1]*b[i+1]+a[i+2]*b[i+2])
}

/** The neck of a loc on its root hairs, above skin that stays where it is. rods.js moves it like the neck of a loc that nobody holds. */
export class Foot{
 /** Puts the neck in the drawn pose.
  * @param {object} bundle - root hairs of the loc under its resting load, result of `createBundle` in bundle.js; its pose is changed [none]
  * @param {ArrayLike<number>} origin - middle of the neck in the drawn pose [mm]
  * @returns {Foot} the neck
  * @equation none, bookkeeping
  * @source this file
  * @limits cut-skin
  */
 constructor(bundle,origin){
  this.bundle=bundle;this.origin=Array.from(origin);this.alive=bundle.alive.slice()
  // aid: what the head takes off the neck, because the loc lies on it.
  this.shift=[0,0,0];this.turn=[1,0,0,0];this.rest={force:[0,0,0],moment:[0,0,0]};this.aid=new Float64Array(6)
 }
 /** Starts a piece of time: nothing to do, the hairs have no inertia.
  * @returns {undefined} nothing
  * @equation none
  * @source this file
  * @limits none
  */
 begin(){}
 /** Push of the root hairs on the neck in a trial pose.
  * @param {ArrayLike<number>} shift - movement of the middle of the neck since rest [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @param {Float64Array} push - receives three forces and three moments about the middle of the neck where it then is [N, N mm]
  * @param {Float64Array} hold - receives the 6 x 6 stiffness, by rows [N/mm, N, N mm]
  * @param {boolean} careful - true leaves the sideways stiffness of the standing hairs alone, which is never negative [none]
  * @returns {undefined} fills push and hold
  * @equation see `reaction` and `rigidity` in bundle.js; + what the head takes off the neck, see `balanced`
  * @source bundle.js
  * @limits cut-skin, bundle-still-skin, bundle-winding
  */
 push(shift,turn,push,hold,careful){
  const {bundle,alive}=this
  bundle.restore({alive,shift,turn:matrixOf([turn[1],turn[2],turn[3],turn[0]])})
  const own=bundle.reaction()
  for(let i=0;i<6;i++)push[i]=own[i]+this.aid[i]
  const K=careful?bundle.standing:bundle.rigidity()
  for(let r=0;r<6;r++)for(let c=0;c<6;c++)hold[6*r+c]=(K[6*r+c]+K[6*c+r])/2
 }
 /** Ends a piece of time.
  * @param {ArrayLike<number>} shift - movement of the middle of the neck since rest [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @returns {undefined} remembers the pose
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 end(shift,turn){this.shift=Array.from(shift);this.turn=Array.from(turn)}
}

/** Places where a loc can lie on the head, and how far down the head lets it come there.
 * @param {object} whole - guide of the whole loc [see below]
 * @param {number[][]} whole.rest - its joints at rest [mm]
 * @param {number} whole.r - its mean radius [mm]
 * @param {(number[]|undefined)} whole.radii - its radius at every joint; guides of old cases have none [mm]
 * @param {object} rod - what is left of it: {n: number of its last joint [none]; last: how much of the piece before that one is left [share]; solid: joint up to which it is no body yet [none]}
 * @param {Function} height - distance of a point from the skin, height(point, normal, radius), see `skinOf` [mm]
 * @param {(object|null)} bed - what carried the whole loc at rest, see `layBed` in bed.js, or null [N, mm]
 * @returns {object[]} {p: number of the place, see `spotOf` in rods.js [none]; piece, share: where on that piece [none, share]; radius [mm]; low: height of the loc's surface over the skin at which the head begins to push [mm]}
 * @equation 0, or less where the whole loc lay deeper; where the skin carried it, the height from which it pushed as hard as it did. Without a bed only the joints count, with one also the middles of the pieces, as in the moving loc. At a cut in a straight line between both places of the whole loc beside it
 * @source this file
 * @limits cut-head
 */
function landings({rest,r,radii},{n:last,last:share,solid},height,bed){
 const out=[],n=[0,0,0],dents=new Map(bed?.skin.map(({p,dent})=>[p,dent])),step=bed?1:2 // not a limit: without a bed nothing carried the loc
 /** Radius of the whole loc.
  * @param {number} j - piece [none]
  * @param {number} s - share along it [share]
  * @returns {number} radius [mm]
  * @equation straight between both joints
  * @source geometry
  * @limits none
  */
 const wide=(j,s)=>radii?radii[j-1]+s*(radii[j]-radii[j-1]):r
 /** Height at which the head begins to push at a place of the whole loc.
  * @param {number} j - piece [none]
  * @param {number} s - share along it [share]
  * @returns {number} height [mm]
  * @equation - dent where the skin carried it, otherwise min(0, height at rest)
  * @source this file
  * @limits none
  */
 const lowAt=(j,s)=>{
  const dent=dents.get(2*(j-1+s)),radius=wide(j,s)
  return dent===undefined?min(0,height(rest[j].map((x,c)=>rest[j-1][c]+s*(x-rest[j-1][c])),n,radius)-radius):-dent // not a limit: a loc that was drawn in the skin may stay as deep
 }
 for(let p=bed?2*solid+1:2;p<=2*last;p+=step){
  const piece=(p+1)>>1,s=(p&1?.5:1)*(piece===last?share:1),half=2*s-floor(2*s),near=floor(2*s)/2
  out.push({p,piece,share:s,radius:wide(piece,s),low:bed&&half?(1-half)*lowAt(piece,near)+half*lowAt(piece,near+.5):lowAt(piece,s)})
 }
 return out
}

/** Pieces of other locs that a loc could touch soon.
 * @param {Rod} rod - the loc as it is now [none]
 * @param {Rod[]} others - the others, which stay where they are [none]
 * @returns {Array[]} pairs, each [number of its piece, the other loc, number of the other's piece] [none]
 * @equation middles of both pieces closer than half their lengths + their thicker radii + `choices.near`; never two stems, as in `listNear` of rods.js
 * @source this file
 * @limits none: the list is made again as soon as a joint has moved by half of that
 */
function within(rod,others){
 const out=[],low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity],{x,long,r,n,solid}=rod,size=(at,j)=>at.long[j]/2+max(at.r[j],at.r[j-1]),mine=[]
 for(let i=1;i<=n;i++){const m=[0,1,2].map(c=>(x[3*i+c]+x[3*i-3+c])/2),s=size(rod,i)+choices.near;mine.push([...m,s]);for(let c=0;c<3;c++){low[c]=min(low[c],m[c]-s);high[c]=max(high[c],m[c]+s)}} // not a limit: the box round the loc
 for(const other of others)for(let j=1,{x:y}=other;j<=other.n;j++){
  const s=size(other,j),p=(y[3*j]+y[3*j-3])/2,q=(y[3*j+1]+y[3*j-2])/2,w=(y[3*j+2]+y[3*j-1])/2
  if(p<low[0]-s||p>high[0]+s||q<low[1]-s||q>high[1]+s||w<low[2]-s||w>high[2]+s)continue
  for(let i=j<=other.solid?solid+1:1;i<=n;i++){const [a,b,c,t]=mine[i-1];if((a-p)**2+(b-q)**2+(c-w)**2<(s+t)**2)out.push([i,other,j])}
 }
 return out
}
/** How far apart are two poses of a loc?
 * @param {Float64Array} x - joints in the first pose, 3 per joint [mm]
 * @param {Float64Array} y - joints in the second pose [mm]
 * @returns {number} largest change of a coordinate [mm]
 * @equation largest |x - y|
 * @source geometry
 * @limits none
 */
const farthest=(x,y)=>x.reduce((most,v,i)=>max(most,abs(v-y[i])),0)

/** The head as a loc that lies on it feels it, with the same skin as in the running simulator.
 * @param {object} ground - skin contact, result of `ground` in sim-engine.js [none]
 * @returns {Function} height(point, normal, radius): distance of the point from the skin, Infinity when it is further away than radius + `choices.near`; fills normal [mm]
 * @equation distance = reach - depth of a ball with that reach; normal = how the depth changes over `choices.fine` to each side, with length 1
 * @source sim-engine.js
 * @limits cut-head
 */
const skinOf=ground=>(point,normal,radius)=>{
 const reach=radius+choices.near,at=[point[0],point[1],point[2]],deep=ground.rest(at,reach)
 if(!(deep>0))return Infinity
 let size=0
 for(let c=0;c<3;c++){
  at[c]=point[c]-choices.fine;const near=ground.rest(at,reach)
  at[c]=point[c]+choices.fine;const far=ground.rest(at,reach)
  at[c]=point[c];normal[c]=near-far;size+=normal[c]**2
 }
 size=sqrt(size)
 for(let c=0;c<3;c++)normal[c]/=size
 return reach-deep
}

/** Joints of a rod as a guide has them.
 * @param {Float64Array} x - 3 numbers per joint [mm]
 * @returns {number[][]} one point per joint [mm]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
const jointsOf=x=>Array.from({length:x.length/3},(_,j)=>[x[3*j],x[3*j+1],x[3*j+2]])

/** Where a loc comes to rest when everything beyond a place is taken away.
 * @param {object} whole - guide of the whole loc: L, rest, r, radii [mm]
 * @param {number} last - number of the first joint at or beyond the cut [none]
 * @param {number} share - how much of the piece before that joint stays [share]
 * @param {object} options - what the loc is made of and what it hangs on [see below]
 * @param {object} options.base - gravity, stiffness and density of the resting pose [as in `makeup`]
 * @param {object} options.scalp - settings of the scalp [as in `makeup`]
 * @param {number} options.stemMm - length that belongs to the neck [mm]
 * @param {Function} options.stand - stand(guide) gives {neck: middle of the neck [mm], load: what hangs on it at rest [N, N mm], bundle(load): its root hairs under a load, result of `createBundle`, map: the head as the scalp sees it, result of `headMap`}, see `standOf` in index.js [as named there]
 * @param {object} options.ground - skin contact of the resting head, result of `ground` in sim-engine.js [none]
 * @param {(object|null)} options.hold - how firmly its root hairs hold it, see `rootHold` in carry.js; null for stubble, whose stem stands still [mm, N mm/rad]
 * @param {Function} options.others - others() gives the other locs of the head at rest, each a `Rod`; asked only when there is a bed [mm]
 * @param {(object|null)} options.bed - what carries the whole loc at rest: {support, rests, skin}, see `layBed` in bed.js; null for a loc that carries its own weight [N, mm]
 * @returns {object} {rest: joints 0 to `last` [mm]; turn: angle per piece from its own direction across to the one that is carried along this pose without twist [rad]; neck: {shift, turn} of the neck since the whole loc hung there [mm, unit quaternion w, x, y, z]; bed: the same as `options.bed` for what is left; rounds: pieces of time that it took [none]}
 * @equation bending of the joints + push of the head = weight beyond them, push of the root hairs + what the head takes off the neck = weight of the loc; natural bend and root hairs are those of the whole loc. What the head takes off = load of `locLoad` with the head - the same without it, in the pose of the moment. Found by steps of time so long that inertia plays no part; shorter ones while the loc comes off the head or lies down on it
 * @source the same equations as the moving loc, `Rod.gather` in rods.js
 * @limits cut-skin, cut-head, cut-carried, cut-balance, cut-search
 */
export function balanced(whole,last,share,{base,scalp,stemMm,stand,ground,hold,others,bed=null}){
 const {density,gravity,bending}=makeup({base,scalp}),{neck,bundle,map,load}=stand(whole),radii=whole.radii??whole.rest.map(()=>whole.r),own=ownWeight(whole,scalp),firm=ownStiffness(whole,scalp) // not a limit: guides of old cases have one radius
 const height=skinOf(ground),weigh={radii,gravity:[0,0,-gravity],density:density/1000,own}
 const all=new Rod(whole,stemMm),rod=new Rod({...whole,ends:[0,share],rest:whole.rest.slice(0,last+1)},stemMm)
 // Above its root hairs the stem is a body as well.
 if(bed&&hold)rod.plant(hold)
 all.fit(density,gravity,bending,own,firm,bed?.support);rod.fit(density,gravity,bending,own,firm)
 // The material is the same as before: every joint bends by itself as it did in the whole loc.
 rod.own.set(all.own.subarray(0,rod.own.length))
 const foot=new Foot(bundle(load),neck)
 rod.take(foot)
 const head={matrix:[1,0,0,0,1,0,0,0,1],origin:[0,0,0]},still={from:head,to:head},down=[0,0,-gravity*1000],{long,rounds,counts,inner,tries,close}=choices
 const lands=landings(whole,rod,height,bed),rests=bed?bed.rests.filter(({j,s})=>j<last||j===last&&s<=share):[] // not a limit: without a bed nothing carried the loc
 const n=[0,0,0],force=[0,0,0],K=[0,0,0,0,0,0],gap=[0,0,0,0,0,0,0],state=[rod.x,rod.across,rod.pull,rod.shift,rod.turn],beside=bed?others():[],leap=bed?choices.leap:Infinity // not a limit: see cut-search
 let around=[],listed=null
 /** All that pushes on the loc in the pose that it has now.
  * @param {Function} to - to(piece, share, K, f, place, p) hears of every push: where it is on the loc [none, share], its stiffness [N/mm] and its force [N], where that is [mm], and for the skin the number of the place, otherwise -1 [none]
  * @returns {undefined} nothing
  * @equation skin and other locs: `push` of coupling.js, straight away from them, no friction; what neighbours carried at rest: `restPush`
  * @source the same contacts as in `stand`, `touch` and `carry` of `Rods`
  * @limits cut-head, bed-place
  */
 const pushes=to=>{
  for(const {p,piece,share:s,radius,low} of lands){
   const i=3*piece,at=[0,1,2].map(c=>rod.x[i-3+c]+s*(rod.x[i+c]-rod.x[i-3+c])),dent=low+radius-height(at,n,radius)
   if(!(dent>0))continue
   push(dent,rodChoices.skin,force)
   const [f,k]=force,[x,y,z]=n
   K[0]=k*x*x;K[1]=k*x*y;K[2]=k*y*y;K[3]=k*x*z;K[4]=k*y*z;K[5]=k*z*z
   to(piece,s,K,[f*x,f*y,f*z],at,p)
  }
  for(const one of rests)if(restPush(one,rod.x,force,K))to(one.j,one.s,K,force,one.at,-1)
  if(!beside.length)return
  if(!listed||farthest(rod.x,listed)>choices.near/2){around=within(rod,beside);listed=rod.x.slice()}
  for(const [i,other,j] of around){
   const far=surfaces(rod,i,other,j,gap),[s,u,x,y,z,a,b]=gap
   if(far>=a+b||far<1e-6||elsewhere(rod,i,other,j,far,gap))continue
   const dent=min(a+b,apartDrawn(rod,i,s,other,j,u))-far
   if(!(dent>0))continue
   push(dent,rodChoices.locs,force)
   const f=force[0]/far,k=force[1]/far/far
   K[0]=k*x*x;K[1]=k*x*y;K[2]=k*y*y;K[3]=k*x*z;K[4]=k*y*z;K[5]=k*z*z
   to(i,s,K,[f*x,f*y,f*z],null,-1)
  }
 }
 let most=Infinity,round=0,t=long,lay=-1,turns=0
 for(;round<rounds&&!(most<=min(close,1e-3*gravity*t*t));round++){ // not a limit: a short piece of time proves rest only when the loc moves far less than it would fall
  const before=state.map(list=>list.slice())
  if(!bed&&round<counts){
   const now={...weigh,line:jointsOf(rod.x),neck:neck.map((x,k)=>x+rod.shift[k]),ends:[0,share]},lying=locLoad({...now,map}),free=locLoad(now)
   // A loc that stands right at the border comes down and goes up in turn. Then the head carries the part that keeps it there.
   if(lay>=0&&lying.resting!==lay)turns++
   lay=lying.resting
   for(let k=0;k<3;k++){foot.aid[k]+=(lying.force[k]-free.force[k]-foot.aid[k])/(1+turns);foot.aid[3+k]+=(lying.moment[k]-free.moment[k]-foot.aid[3+k])/(1+turns)}
  }
  t=min(long,2*t)
  for(let again=0;;again++){
   let way=Infinity
   rod.begin(t,down,still,0,()=>0)
   for(let i=0;i<inner&&way>close/10;i++){rod.gather(t,0);pushes((j,s,k,f)=>rod.spring(j,s,k,f));way=rod.move(leap)}
   if(way<=close/10||again===tries)break
   // Too far for one step: from the same pose again, for a shorter time.
   state.forEach((list,k)=>list.set(before[k]));rod.stand();t/=4
  }
  rod.end(t,still);rod.v.fill(0)
  most=farthest(rod.x,rod.o)
 }
 const flat=new Float64Array(rod.x.length),turn=new Float64Array(last+1)
 rod.frame(flat)
 for(let j=1;j<=last;j++)turn[j]=turnAbout(rod.across,flat,3*j,rod.x)
 const out={rest:jointsOf(rod.x),turn,neck:{shift:Array.from(rod.shift),turn:Array.from(rod.turn)},bed:null,rounds:round}
 if(!bed)return out
 // What carries it now. The skin and the neighbours are the same as before, they only push in another way.
 const support=new Float64Array(3*last+3),skin=new Map(lands.map(({p,low})=>[p,{p,at:null,push:[0,0,0],dent:-low}]))
 pushes((j,s,k,f,at,p)=>{
  for(let c=0;c<3;c++){support[3*j-3+c]+=(1-s)*f[c];support[3*j+c]+=s*f[c]}
  if(p>=0)Object.assign(skin.get(p),{at,push:f})
 })
 out.bed={support,rests,skin:[...skin.values()]}
 return out
}

/** Force that scissors need to go through a whole loc.
 * @param {object} whole - guide of the whole loc: L, line, radii or r [mm]; for a loc that knows its own hairs also inside.area [mm2] and inside.packing [share]
 * @param {number} arcMm - where, along the whole loc [mm]
 * @param {number} density - weight per volume of the dry loc, for a loc that is only known by its thickness [kg/m3]
 * @returns {number} force at the scissors [N]
 * @equation 0.3 + 10 A^0.74, A = area of all hairs in the cut in mm2: area x packing of the loc's own hairs, or pi r^2 x density of the loc / density of hair
 * @source 06-137 and 06-139 through evidence.js
 * @limits scalp-cut-blade; no loc was ever cut in a published test
 */
export function scissorsAt(whole,arcMm,density){
 const n=whole.line.length-1,j=min(n,Math.round(arcMm*n/whole.L)),own=whole.inside,r=whole.radii?.[j]??whole.r // not a limit: a cut at the tip; guides of old cases have one radius
 const area=own?own.area[j]*own.packing[j]:PI*r*r*density/1000/fixed.fibreDensity
 return fixed.bundleCutBase+fixed.bundleCutScale*area**fixed.bundleCutExponent
}

/** The joints round a part of a loc.
 * @param {object} whole - guide of the whole loc: L, rest [mm]
 * @param {number} from - where the part begins, along the whole loc [mm]
 * @param {number} to - where it ends [mm]
 * @returns {object} {n: number of pieces of the whole loc [none]; step: length of each of them [mm]; first, last: joints right before and right after the part [none]; end: where it really ends, at most at the tip [mm]; ends: shares of the first and of the last piece at which it begins and ends [share]}
 * @equation all joints have the same distance along the loc
 * @source this file
 * @limits none
 */
export function jointsRound(whole,from,to){
 const n=whole.rest.length-1,step=whole.L/n,end=min(to,whole.L) // not a limit: a part that has the tip ends there
 const last=end===whole.L?n:min(n,ceil(end/step-1e-9)),first=min(last-1,floor(from/step+1e-9)) // not a limit: the joints round the part
 return {n,step,first,last,end,ends:[max(0,from/step-first),min(1,end/step-last+1)]} // not a limit: rounding must not go beyond a joint
}

// Resting poses that are known already: whole guide -> {feed, by: key of the cut and of the makeup -> result of `balanced`}. `feed`: how its root hairs lie, see `settleGrowth` in lab/simulation.js.
const known=new WeakMap()

/** The part of a loc between two places, as a guide of its own: what stays on the head, or a part without a root.
 * @param {object} whole - guide of the whole loc [mm]
 * @param {number[]} ends - where the part begins and ends, measured along the whole loc from its root; 0 for what stays on the head, the length of the loc for what has its tip [mm]
 * @param {object} options - what the loc is made of, see `balanced` [as named there]
 * @param {object} options.base - gravity, stiffness and density of the resting pose [as in `makeup`]
 * @param {object} options.scalp - settings of the scalp [as in `makeup`]
 * @param {number} options.stemMm - length that belongs to the neck [mm]
 * @param {(object|null)} options.bed - what carries the whole loc at rest, or null [N, mm]
 * @param {string} id - name of the part; what stays on the head keeps the name of the loc [none]
 * @returns {object} guide at rest: `rest` and `line` = joints round the part, `L` = their whole length [mm], `ends` = where the part begins on its first piece and ends on its last one [share], `cut` = the two places on the whole loc [mm], `drawn` = the pose before any cut [mm], `loose` = true without a root, `neck` = how its neck has moved since the whole loc hung there, {shift, turn} [mm, unit quaternion w, x, y, z], null when nothing was cut off below it, and the whole guide as a note, see `wholeOf`
 * @equation joints from floor(from / step) to ceil(to / step); the resting pose is the one of a loc that ends at `to`, so that a part hangs together with the same natural bend as before
 * @source this file
 * @limits cut-hold, cut-least, cut-skin, cut-head, cut-balance
 */
export function sectionOf(whole,[from,to],options,id=whole.id){
 const {n,step,first,last,end,ends}=jointsRound(whole,from,to)
 if(!(from>=0&&end-from>=choices.least))throw RangeError('A part of a loc has to be at least '+choices.least+' mm long')
 const key=JSON.stringify([end,options.base,options.scalp,options.stemMm,!!options.bed])
 let poses=known.get(whole)
 if(!poses||poses.feed!==whole.feed)known.set(whole,poses={feed:whole.feed,by:new Map()})
 if(end<whole.L&&!poses.by.has(key))poses.by.set(key,balanced(whole,last,ends[1],options))
 const {rest,turn,neck=null,bed=null}=end<whole.L?poses.by.get(key):{rest:whole.rest,turn:null} // not a limit: a part with the tip hangs where the whole loc did
 /** Copies the joints round the part.
  * @param {number[][]} line - joints of the whole loc or of a pose of it [mm]
  * @returns {number[][]} those round the part [mm]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 const own=line=>line.slice(first,last+1).map(p=>p.slice())
 const h={...whole,id,p:rest[first].slice(),L:(last-first)*step,cut:[from,end],skip:first,ends,rest:own(rest),line:own(rest),drawn:own(whole.rest)}
 if(whole.radii)h.radii=whole.radii.slice(first,last+1)
 if(whole.inside&&first)h.inside=Object.fromEntries(Object.entries(whole.inside).map(([name,list])=>[name,list?.length===n+1?list.slice(first,last+1):list]))
 for(const name of ['velocity','roll','spin'])delete h[name]
 for(const name of ['_mat','_start','_beside'])if(name in whole)note(h,name,whole[name])
 note(h,'_whole',whole)
 h.neck=neck
 // Only what stays on the head lies on it.
 if(!from)note(h,'_bed',bed)
 // How its directions across lie against those of the whole loc, see `inherit`.
 const at=new Float64Array(3*(last-first+1)),across=new Float64Array(at.length),kept=new Float64Array(last-first+1)
 if(from>0){
  // A part without a root has directions of its own, from its first piece on.
  h.loose=true
  const rod=new Rod(h,0),line=Float64Array.from(rest.flat()),flat=new Float64Array(line.length)
  new Rod({...whole,rest},options.stemMm).frame(flat)
  at.set(line.subarray(3*first,3*(last+1)));across.set(flat.subarray(3*first,3*(last+1)))
  const more=turnAbout(across,rod.home,3,at)
  for(let j=1;j<kept.length;j++)kept[j]=(turn?.[first+j]??0)+more // not a limit: a whole loc is not twisted at rest
 }else if(turn)kept.set(turn)
 note(h,'_turn',kept)
 return h
}

/** Gives a loc that a cut has just made the twist that this part of it had before.
 * @param {Rod} rod - the new loc, in the pose that it had before the cut [none]
 * @param {Rod} old - the loc that was cut, in the same pose [none]
 * @param {number} skip - number of joints of the old loc before the first joint of the new one [none]
 * @returns {undefined} changes the directions across the pieces of the new loc
 * @equation every piece keeps the direction of its material; the two guides only name it from different directions across, see `sectionOf`
 * @source geometry
 * @limits none
 */
export function inherit(rod,old,skip){
 const now=rod.strand._turn,was=old.strand._turn,way=[0,0,0]
 for(let j=rod.loose?1:rod.stem+1;j<=rod.n;j++){
  const a=3*j,b=a+3*skip,dx=rod.x[a]-rod.x[a-3],dy=rod.x[a+1]-rod.x[a-2],dz=rod.x[a+2]-rod.x[a-1],d=sqrt(dx*dx+dy*dy+dz*dz)
  way[0]=dx/d;way[1]=dy/d;way[2]=dz/d
  for(let c=0;c<3;c++)rod.across[a+c]=old.across[b+c]
  carryAcross(rod.across,a,way,way,(now?.[j]??0)-(was?.[j+skip]??0)) // not a limit: a loc that was never cut has no such note
 }
}
