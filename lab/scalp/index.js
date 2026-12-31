// The living scalp of one case. It joins the parts of this folder and is the only
// file the rest of the simulator talks to:
//  - the loc engine asks where the root of a loc is now and how far the skin has moved;
//  - the simulation tells what the hand does and lets time pass;
//  - the viewer gets the movement of the skin, the state of every hair and the numbers.
//
// What happens in one step?
//  1. The weight and the swing of every loc are read from its pose. Only the change
//     against the resting pose moves the scalp.
//  2. The hand holds a loc, one hair, or presses on the skin.
//  3. Skin, hairs, neck and the gliding scalp find their balance together.
//  4. Hairs that carry more than they can bear snap or come out, and the diary keeps them.
//  5. The new place of every root goes back to the loc engine.
//
// Lengths in mm, forces in N, time in s, places in head axes. Nothing here is a
// statement about what is good or bad for a person.
import {Cap} from './cap.js'
import {headMap,locLoad,locStiffness,pullWay,wetDensity} from './carry.js'
import {checkSettings,constantsOf} from './evidence.js'
import {rootRecords} from './follicle.js'
import {createLedger} from './ledger.js'
import {scalpPoint,slideTaper,tissueAt} from './regions.js'
import {pointAt,reachOf,rootsOf} from './roots.js'
import {Site} from './site.js'
import {headMiddle,headReach} from './skin.js'

const {abs,floor,hypot,max,min}=Math
const fixed=constantsOf()

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {tick: step of the loc engine [s]; every: engine steps between two balances [none]; coarse: places of the wide movement grid [none]; fine: places along each side of the fine window [none]; half: half the width of that window [mm]; blade: bluntness at which the force of scissors was measured [um]; above: height over the highest place of the scalp beyond which no contact is looked for [mm]; wake: change of a load that wakes a resting scalp [N]; calm: movement per step below which the scalp counts as at rest [mm]; rest: engine steps between two looks at a place that the hand has left [none]; places: places that go on settling at the same time [none]; twist: stiffness of a hand that turns a loc [N mm/rad]; reach: share of the root hairs that end before the pull takes hold [share]; tip: way of a fingertip in one balance [mm]; pad: stiffness of a fingertip per area [N/mm3]; edge: rounding of its rim [mm]; pull: speed of a hand that plucks a hair [mm/s]; takeOver: way of a hand along which it takes over the weight of a loc [mm]; presses: steps in which a finger comes down in a paused case [none]; bow: length of loc beyond its root hairs whose direction tells how the loc bends [mm]}
 * @equation none, choices
 * @source pad: gives the 16 mm fingertip of the press law about 1 mm of squash at 10 N
 * @limits scalp-every, scalp-asleep, scalp-old-places, scalp-press-speed, scalp-pluck, scalp-take-over, scalp-still, scalp-bow
 */
export const choices={tick:1/90,every:3,coarse:[65,81],fine:97,half:48,wake:2e-4,calm:4e-4,rest:45,places:3,twist:200,reach:.95,tip:.25,pad:.6,edge:3,pull:20,blade:.5,above:20,takeOver:2,presses:40,bow:15}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'scalp-every',where:'Scalp.step',what:'The scalp finds a new balance 30 times per second and moves in straight lines in between. The loc engine runs at 90 steps per second.',why:'One balance takes 10 to 40 ms.',effect:'The skin lags a moving hand by a thirtieth of a second.',evidence:'derived'},
 {id:'scalp-one-loc',where:'Scalp.balance',what:'Hair by hair, only the loc in the hand is solved. Of all other locs the weight and swing act on the scalp as one force each, and their roots follow the skin.',why:'101,000 hairs cannot be solved 30 times per second.',effect:'Under a loc that hangs freely the tension of its single hairs is not shown while it swings.',evidence:'derived'},
 {id:'scalp-old-places',where:'Scalp.leave, Scalp.rest',what:'A place that the hand has left goes on settling twice per second and apart from the glide of the scalp. It is forgotten when it moves less than 0.0004 mm, or when three newer places need the room.',why:'Only one place at a time can be joined with the gliding scalp.',effect:'Leftover dents under about 0.01 mm vanish. After quick work on four places in a row a dent of a tenth of a millimetre can vanish.',evidence:'derived'},
 {id:'scalp-asleep',where:'Scalp.balance',what:'With no hand on it and no load change above 0.0002 N a scalp at rest is not computed. The time is added to the next step.',why:'Speed.',effect:'None above 0.001 mm.',evidence:'derived'},
 {id:'scalp-own-weight',where:'Scalp.balance',what:'The weight of the scalp itself does not make it glide when the head tilts. The weight of the locs does.',why:'How far a scalp sinks under its own weight was not found.',effect:'The glide in a tilted head is a bit too small.',evidence:'assumption'},
 {id:'scalp-tilt',where:'Scalp.balance',what:'How easily the scalp starts to glide is a guess (slideResistance).',why:'Published tests tell how far it can go, not how little force starts it.',effect:'Tilting the head by 20 degrees changes the load of all locs by about 0.8 N and moves the crown by up to 5 mm. Nobody has measured whether that is right.',evidence:'assumption'},
 {id:'scalp-hand-place',where:'Scalp.holdLoc',what:'The pull takes hold of the root hairs at the height where 95 % of them have joined the loc, and the loc below it moves like a rigid piece.',why:'How a pull spreads from the loc to its hairs was never measured.',effect:'Hairs that join higher up get a little too much load.',evidence:'assumption'},
 {id:'scalp-loc-thin',where:'Scalp.holdLoc',what:'A pulled loc gets longer by locPull. The drawn loc does not.',why:'The loc engine keeps every loc at its length.',effect:'At 10 N the hand is about 2.5 % of the free length further away than the drawn loc.',evidence:'assumption'},
 {id:'scalp-press-speed',where:'Scalp.press',what:'A fingertip moves at most 0.25 mm per balance, that is 7.5 mm per second.',why:'The skin solver needs small steps where a finger sticks and slides.',effect:'The finger follows a fast pointer with a delay.',evidence:'derived'},
 {id:'scalp-pluck',where:'Scalp.pluck',what:'A plucked hair is pulled along its own direction at 20 mm per second until something gives.',why:'Lab tests used 5 to 20 mm per second.',effect:'The hold of a root does not change with speed here.',evidence:'assumption'},
 {id:'scalp-take-over',where:'Scalp.takeOver',what:'When a hand takes hold of a loc, the weight below it passes from the root to the hand along the first 2 mm that the hand moves.',why:'A hand that only closes changes nothing, and a hand that has lifted the loc carries it. What happens in between was never measured.',effect:'Forces of up to the weight of the loc (about 0.016 N) change over those 2 mm.',evidence:'assumption'},
 {id:'scalp-still',where:'Scalp.still',what:'In a paused case a finger comes down in at most 40 steps of 0.25 mm.',why:'How deep it must go for the wanted push is only known on the way.',effect:'readings tell the push that was reached.',evidence:'derived'},
 {id:'scalp-bow',where:'Scalp.grasp',what:'How a held loc bends is read from the direction of the 15 mm after its root hairs. From the moment the hand takes hold, the turning load on the root changes only by this bending and by the pull.',why:'The force of a hand on a slack loc is not known, but the shape of the loc is.',effect:'A loc that is bent sharply right at its root turns the root a bit too little.',evidence:'derived'},
 {id:'scalp-turn-hand',where:'choices.twist',what:'A hand turns a loc like a stiff spring of 200 N mm per radian.',why:'The hand sets the angle, and a number is needed.',effect:'None on the balance: the loc stops within a degree of the hand at the loads in question.',evidence:'derived'},
 {id:'scalp-cut-blade',where:'Scalp.cut',what:'Cutting a hair or a loc puts no load on the scalp. The force at the blade is worked out and told.',why:'A hand holds the hair while it is cut.',effect:'The short tug of blunt scissors is not shown.',evidence:'assumption'}
]

/** Rotation matrix of a turn.
 * @param {ArrayLike} q - unit quaternion w, x, y, z [none]
 * @param {Float64Array} M - receives nine numbers by rows [none]
 * @returns {Float64Array} M
 * @equation standard
 * @source geometry
 * @limits none
 */
function turnMatrix(q,M){
 const [w,x,y,z]=q
 M[0]=1-2*(y*y+z*z);M[1]=2*(x*y-w*z);M[2]=2*(x*z+w*y)
 M[3]=2*(x*y+w*z);M[4]=1-2*(x*x+z*z);M[5]=2*(y*z-w*x)
 M[6]=2*(x*z-w*y);M[7]=2*(y*z+w*x);M[8]=1-2*(x*x+y*y)
 return M
}

/** Shortest turn from one direction to another.
 * @param {number[]} a - unit direction before [none]
 * @param {number[]} b - unit direction after [none]
 * @returns {number[]} unit quaternion w, x, y, z [none]
 * @equation (1 + a.b, a x b), made unit
 * @source geometry
 * @limits turns round the direction itself are not known; opposite directions give no turn
 */
function turnBetween(a,b){
 const w=1+a[0]*b[0]+a[1]*b[1]+a[2]*b[2],x=a[1]*b[2]-a[2]*b[1],y=a[2]*b[0]-a[0]*b[2],z=a[0]*b[1]-a[1]*b[0],size=hypot(w,x,y,z)
 return size>1e-9?[w/size,x/size,y/size,z/size]:[1,0,0,0]
}

/** One turn after another.
 * @param {ArrayLike} p - later turn, unit quaternion w, x, y, z [none]
 * @param {ArrayLike} q - earlier turn, the same [none]
 * @returns {number[]} p q [none]
 * @equation product of quaternions
 * @source geometry
 * @limits none
 */
function turnAfter(p,q){
 const [a,b,c,d]=p,[w,x,y,z]=q
 return [a*w-b*x-c*y-d*z,a*x+b*w+c*z-d*y,a*y-b*z+c*w+d*x,a*z+b*y-c*x+d*w]
}

/** One living scalp, with everything that happened to it. */
export class Scalp{
 /** Sets up a scalp at rest. The parts are built when they are first needed.
  * @param {object} options - the case [see below]
  * @param {object} options.settings - scalp settings; missing ones take their default [as in evidence.js]
  * @param {number} options.width - factor on the width of the head [ratio]
  * @param {number} options.depth - factor on the length of the head [ratio]
  * @param {number} options.seed - seed of the head [none]
  * @param {number} options.day - day of the case [day]
  * @param {number} options.gravity - weight under which the locs came to rest [m/s2]
  * @param {Function} options.drawn - drawn(h) -> {points, stride, steps, lengths, loose, generation, phaseOf}: hairs of a loc in the resting pose [see roots.js]
  * @param {(object|null)} options.ledger - diary of lost hairs, or null for an empty one [none]
  * @param {object} options.cuts - cut locs, {id: {arcMm, day}} [mm, day]
  * @returns {Scalp} scalp at rest
  * @equation none, it puts the parts together
  * @source this folder
  * @limits scalp-one-loc
  */
 constructor({settings={},width=1,depth=1,seed=2026,day=0,gravity=9.81,drawn,ledger=null,cuts={}}){
  this.settings=checkSettings(settings).settings;this.width=width;this.depth=depth;this.seed=seed;this.day=day;this.restGravity=gravity;this.drawn=drawn
  this.ledger=ledger??createLedger();this.cuts={...cuts}
  /** Point of this head.
   * @param {number} u - side coordinate [rad]
   * @param {number} v - front to back coordinate [rad]
   * @param {number[]} out - receives x, y, z [mm]
   * @returns {number[]} out
   * @equation x width, 8 + (y - 8) depth, z
   * @source `surface` in lab/grid.js and the head factors of the simulator
   * @limits as `scalpPoint`
   */
  this.surface=(u,v,out)=>{scalpPoint(u,v,out);out[0]*=width;out[1]=8+(out[1]-8)*depth;return out}
  this.parts=null;this.boxes=null
  this.locs=new Map();this.sites=new Map();this.active=null
  this.moved=false;this.part=0;this.owed=0;this.solved=0;this.quiet=true
  this.events=[];this.poses=[];this.finger=null
  this.levels=[null,null];this.next=[null,null];this.last=[null,null]
  this.readings=this.blank()
  this.at=[0,0]
 }
 /** Numbers of a scalp at rest.
  * @returns {object} readings, see `tell` [N, mm, none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 blank(){
  return {kind:'none',loc:null,hair:null,pullN:0,rootN:0,liftMm:0,slideMm:0,capMm:0,neckMm:0,turnDeg:0,hairs:0,pulling:0,topTenthShare:0,largestN:0,looseHairs:0,standingN:0,pressN:0,pressMm:0,gripMm:0,slipping:false,balanceN:0,failed:0,
   lost:{release:0,break:0,cut:0}}
 }
 /** Map of the head, gliding scalp and grids, built once.
  * @returns {object} {map, cap}
  * @equation none, bookkeeping
  * @source carry.js, cap.js
  * @limits none
  */
 get built(){
  if(!this.parts){
   const {surface,settings,width,depth}=this
   const map=headMap({surface,middle:headMiddle,reach:headReach,width,depth,boxes:this.boxes})
   this.parts={map,cap:new Cap({surface,slideTaper,settings,reach:headReach,middle:headMiddle})}
   // Further out than this no loc can touch the skin.
   this.far=(map.radius.reduce((a,b)=>max(a,b),0)+choices.above)**2
  }
  return this.parts
 }

 // ---- Locs ----------------------------------------------------------------

 /** Learns which locs stand on this scalp. Everything is at rest after this.
  * @param {object[]} strands - guides of the loc engine: id, p, n, rest, line, radii, r, L [mm]
  * @returns {undefined} fills locs, forgets all movement
  * @equation resting load = load of the resting pose, head upright
  * @source carry.js
  * @limits none
  */
 plant(strands){
  this.locs.clear();this.sites.clear();this.active=null;this.moved=false;this.part=0;this.owed=0;this.quiet=true;this.poses=[];this.finger=null
  this.levels=[null,null];this.next=[null,null];this.last=[null,null];this.readings=this.blank()
  // Only the drawn pieces of scalp are there in the view with two locs.
  this.parts=null;this.boxes=strands[0]?.patch&&strands[0].patchBoxes?.length?strands[0].patchBoxes.map(box=>box.slice()):null
  for(const h of strands)this.locs.set(h.id,{id:h.id,root:h.p,normal:h.n,origin:h.p,strand:h,rest:null,uv:null,shift:[0,0,0],turn:[1,0,0,0],matrix:Float64Array.of(1,0,0,0,1,0,0,0,1),from:null,to:null,moved:false})
 }
 /** Works out the resting load of all locs, once.
  * @returns {undefined} fills rest and uv of every loc
  * @equation see `locLoad`
  * @source carry.js
  * @limits none
  */
 weigh(){
  const {map}=this.built
  for(const loc of this.locs.values()){
   if(loc.rest)continue
   const uv=[0,0];map.placeOf(loc.root,uv);loc.uv=uv
   loc.rest=this.loadOf(loc,loc.strand.rest,[0,0,-this.restGravity],null,0,[0,0,0])
  }
 }
 /** Load of one loc on its root.
  * @param {object} loc - entry of `locs` [none]
  * @param {number[][]} line - its points now [mm]
  * @param {number[]} gravity - weight per mass in head axes [m/s2]
  * @param {(Float64Array|null)} speeding - acceleration of its points in head axes [mm/s2]
  * @param {number} held - number of its point in a hand, 0 for none [none]
  * @param {number[]} shift - movement of the middle of its neck since rest [mm]
  * @returns {object} {force, moment, weightN, resting} about the middle of its neck, where that is now [N, N mm]
  * @equation see `locLoad`
  * @source carry.js
  * @limits carry-touch, carry-other-locs
  */
 loadOf(loc,line,gravity,speeding,held=0,shift=loc.shift){
  const h=loc.strand,radii=h.radii??h.line.map(()=>h.r),neck=loc.origin.map((x,k)=>x+shift[k]) // not a limit: guides of old cases have one radius
  return locLoad({line,radii,neck,gravity,density:wetDensity(this.settings.wetness),speeding,map:this.built.map,held})
 }
 /** Places and forces that the last two balances saw, for the swing of the locs.
  * @param {object[]} strands - guides now [mm]
  * @param {number[]} position - place of the head in the room [mm]
  * @param {Float64Array} R - turn of the head [none]
  * @param {number} dt - time since the last balance [s]
  * @returns {(Map|null)} acceleration per loc in head axes, null until three poses are known [mm/s2]
  * @equation a = R^T (x2 - 2 x1 + x0) / dt^2, x in room axes
  * @source calculus
  * @limits steps of equal length only; the speed of the hair within a step is not seen
  */
 swing(strands,position,R,dt){
  const now=new Map()
  for(const h of strands){
   const x=new Float64Array(3*h.line.length)
   h.line.forEach((p,j)=>{const a=p[0],b=p[1]-8,c=p[2]-53;for(let k=0;k<3;k++)x[3*j+k]=R[3*k]*a+R[3*k+1]*b+R[3*k+2]*c+position[k]+(k===1?8:k===2?53:0)})
   now.set(h.id,x)
  }
  const [one,two]=this.poses
  this.poses=[{now,dt},one]
  if(!one||!two||one.dt!==dt||dt===0)return null
  const out=new Map()
  for(const [id,x] of now){
   const b=one.now.get(id),c=two.now.get(id)
   if(b?.length!==x.length||c?.length!==x.length)continue
   const a=new Float64Array(x.length)
   for(let j=0;j<x.length;j+=3){
    const p=(x[j]-2*b[j]+c[j])/dt/dt,q=(x[j+1]-2*b[j+1]+c[j+1])/dt/dt,r=(x[j+2]-2*b[j+2]+c[j+2])/dt/dt
    for(let k=0;k<3;k++)a[j+k]=R[k]*p+R[3+k]*q+R[6+k]*r
   }
   out.set(id,a)
  }
  return out
 }

 // ---- Places under a hand -------------------------------------------------

 /** Options that all places share.
  * @param {number[]} center - middle of the window [rad]
  * @returns {object} options of `Site`
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 frame(center){
  const {surface,settings}=this
  return {surface,tissueAt,slideTaper,settings,center,middle:headMiddle,reach:headReach}
 }
 /** The place under the hand, built when the hand comes to it for the first time.
  * @param {object} hand - what the hand does, see `step` [none]
  * @returns {object} {key, kind, site, ...} entry of `sites`
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-old-places
  */
 placeUnder(hand){
  const kind=hand.kind==='twist'?'loc':hand.kind
  let key=kind+':'+hand.id
  if(kind==='press'){
   // A finger stays in its window as long as the pressed place is near the middle.
   const now=this.sites.get(this.active)
   if(now?.kind==='press'){
    const a=[0,0,0],b=[0,0,0];this.surface(...now.center,a);this.surface(...hand.at,b)
    if(hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<10)key=this.active
   }
   if(key!==this.active)key='press:'+hand.at.map(x=>x.toFixed(4)).join()
  }
  if(this.active!==key)this.leave()
  let place=this.sites.get(key)
  if(!place){
   place=kind==='loc'?this.buildLoc(hand.id):kind==='hair'?this.buildHair(hand):{kind,center:hand.at.slice(),site:new Site(this.frame(hand.at))}
   place.key=key
   this.sites.set(key,place)
  }
  if(this.active!==key){
   place.site.sheet.cap=this.built.cap;place.site.sheet.evaluate();place.owed=0
   this.active=key;this.window(place)
  }
  return place
 }
 /** Roots of a loc, with the losses of the diary taken out.
  * @param {object} h - guide of the loc [none]
  * @param {(number[]|null)} gone - numbers of the hairs that were lost when the place was built, or null to ask the diary [none]
  * @returns {object} result of `rootsOf`, with `id` and `gone`
  * @equation none, bookkeeping
  * @source roots.js, follicle.js, ledger.js
  * @limits roots-drawn-length, roots-caught
  */
 rootsUnder(h,gone=null){
  const {points,stride,steps,lengths,loose,generation=null,phaseOf=null}=this.drawn(h),count=lengths.length
  const {settings,width,depth,seed,day,ledger}=this,records=rootRecords({slot:h,count,settings,width,depth,seed,day,phaseOf}),lost=new Set(gone??[]) // not a limit: no list given, so the diary is asked
  if(!gone)for(let k=0;k<count;k++)if(ledger.eventsOf(this.nameOf(h.id,k),day).length)lost.add(k)
  return {id:h.id,gone:Array.from(lost),...rootsOf({points,stride,steps,lengths,loose,records,lost,generation,placeOf:this.built.map.placeOf})}
 }
 /** Name of a hair, the same as everywhere in the simulator.
  * @param {string} id - name of the loc [none]
  * @param {number} serial - number of the hair in it, from 0 [none]
  * @returns {string} for example L01.06/H0034
  * @equation none
  * @source `hairId` in lab/follicles.js
  * @limits none
  */
 nameOf(id,serial){return id+'/H'+String(serial+1).padStart(4,'0')}
 /** Prepares the place under a loc: a window of skin and all its root hairs.
  * @param {string} id - name of the loc [none]
  * @param {(number[]|null)} gone - hairs that were lost before, or null to ask the diary [none]
  * @returns {object} entry {kind, id, center, site, roots, top, topArc}
  * @equation the pull takes hold where 95 % of the root hairs have joined
  * @source roots.js, site.js
  * @limits scalp-hand-place
  */
 buildLoc(id,gone=null){
  const loc=this.locs.get(id),h=loc.strand,roots=this.rootsUnder(h,gone)
  if(!roots.count)throw RangeError('No hair of '+id+' holds it to the scalp')
  const topArc=reachOf(h.rest,roots.end,choices.reach),top=pointAt(h.rest,topArc),center=[0,0]
  this.built.map.placeOf(roots.neck,center)
  // From now on this loc is counted about the middle of its neck.
  loc.origin=roots.neck;loc.rest=this.loadOf(loc,h.rest,[0,0,-this.restGravity],null,0,[0,0,0])
  const middle=[0,1].map(a=>{let sum=0;for(let i=0;i<roots.count;i++)sum+=roots.uv[2*i+a];return sum/roots.count})
  // The piece of the loc in which its root hairs end is stiff and moves with the neck.
  const measured=x=>x.map((v,k)=>v-roots.neck[k]),radius=h.radii?.[Math.round(topArc*(h.line.length-1)/h.L)]??h.r // not a limit: guides of old cases have one radius
  const site=new Site({...this.frame(middle),loc:{roots,neck:roots.neck,load:loc.rest,bar:{from:measured(pointAt(h.rest,reachOf(h.rest,roots.end,1-choices.reach))),to:measured(top),radius}}})
  return {kind:'loc',id,center:middle,site,roots,top,topArc}
 }
 /** Prepares the place under one single hair.
  * @param {object} hand - {id, owner, serial, pore, end, contour}: name, loc and number of the hair, its pore and grip at rest [mm], length between them [mm]
  * @returns {object} entry {kind, id, owner, serial, center, site, pore}
  * @equation none, bookkeeping
  * @source site.js
  * @limits site-one-hair
  */
 buildHair({id,owner,serial,pore,end,contour}){
  const h=this.locs.get(owner).strand,{lengths,generation=null,phaseOf=null}=this.drawn(h),{settings,width,depth,seed,day}=this
  const records=rootRecords({slot:h,count:lengths.length,settings,width,depth,seed,day,phaseOf}),uv=[0,0]
  this.built.map.placeOf(pore,uv)
  const root={uv,end,contour,generation:generation?.[serial]??0} // not a limit: without growth cycles every hair is the first of its pore
  for(const key of ['wide','thin','holdFactor','phase','weak'])root[key]=records[key][serial]
  return {kind:'hair',id,owner,serial,center:uv,pore:pore.slice(),site:new Site({...this.frame(uv),hair:root})}
 }
 /** Takes the hand away from the active place. The place goes on settling.
  * @returns {undefined} changes active and sites
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-old-places
  */
 leave(){
  const place=this.sites.get(this.active)
  this.active=null;this.finger=null;this.next[1]=this.last[1]=this.levels[1]=null
  if(!place)return
  this.free(place)
  // Without the cap the sheet moves as seen from the gliding scalp. Its own movement stays what it was.
  place.site.sheet.cap=null;place.site.sheet.evaluate()
  place.owed=0
  // The place that was left first is forgotten first.
  while(this.sites.size>choices.places)this.sites.delete(this.sites.keys().next().value)
 }
 /** Opens the hand at a place.
  * @param {object} place - entry of `sites` [none]
  * @returns {undefined} no leash, no twist, no fingertip and no clamp any more
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 free(place){
  const {site}=place
  place.took=null
  if(site.bundle){site.hold(null);site.body.twist=null;site.body.bow=null}
  if(site.hair)site.hair.held=false
  site.sheet.tip=null
 }

 // ---- What the hand does --------------------------------------------------

 /** A hand holds a loc and pulls or turns it.
  * @param {object} place - entry of `sites` [none]
  * @param {object} hand - what the hand does [see below]
  * @param {string} hand.id - name of the loc [none]
  * @param {number} hand.index - number of the point of the guide in the hand [none]
  * @param {(number[]|null)} hand.target - place of the hand, or null when it only turns the loc [mm]
  * @param {number} hand.angle - turn of the loc about itself [rad]
  * @param {boolean} hand.noSlip - true for a clamp that never slips [none]
  * @param {object} h - guide of the loc now [mm]
  * @param {number[]} g - weight per mass in head axes [m/s2]
  * @returns {object} {way, share, maxN} of the pull for the readings; way null when nothing is pulled
  * @equation free length = length along the loc from the hair ends to the hand; stiffness = 100 locPull / free length
  * @source carry.js for the way round the head; locPull is an assumption
  * @limits scalp-hand-place, scalp-loc-thin, scalp-turn-hand, carry-way
  */
 holdLoc(place,{id,index=0,target=null,angle=0,noSlip=false},now,g){
  const {site,roots,top,topArc}=place,{strand:h}=this.locs.get(id),{settings}=this,{body}=site,{map}=this.built
  const local=top.map((x,a)=>x-roots.neck[a])
  let way=null,out={way,share:1,maxN:0}
  if(target){
   const arc=index*h.L/(h.line.length-1),held=max(arc,topArc),free=held-topArc,near=[0,0,0] // not a limit: a hand below the hair ends holds the loc right there
   site.sheet.bodyShift(0,local,near)
   way=pullWay(near.map((x,a)=>x+top[a]),target,map,h.r,settings.locFriction)
   const stiffness=100*settings.locPull/max(free,10)*way.share,maxN=(noSlip?Infinity:settings.gripLimit)*way.share // not a limit: a held piece shorter than 10 mm is as stiff as 10 mm of loc
   site.hold({local,point:way.first,length:free-way.beyond,stiffness,maxN})
   out={way,share:way.share,maxN}
   this.grasp(place,now,index,g)
  }else{site.hold(null);body.bow=null;place.took=null}
  if(angle){
   const e=pointAt(h.rest,topArc+4),axis=e.map((x,a)=>x-top[a]),size=hypot(...axis)
   body.twist={axis:axis.map(x=>x/size),angle,stiffness:choices.twist}
   if(body.bow)body.bow.turn=turnAfter(body.bow.turn,[Math.cos(angle/2),...body.twist.axis.map(x=>x*Math.sin(angle/2))])
  }else body.twist=null
  return out
 }
 /** Lets a held loc bend like a bow between its root and the hand.
  * @param {object} place - entry of `sites` [none]
  * @param {object} h - guide of the loc now [mm]
  * @param {number} index - number of the point in the hand [none]
  * @param {number[]} g - weight per mass in head axes [m/s2]
  * @returns {undefined} fills took of the place, once, and bow of its neck
  * @equation bow moment = K (turn of the loc beyond its root hairs - turn of the neck), both since the hand took hold; K = 2 B / l, B from `locStiffness`, l = length of the piece whose direction is read
  * @source a beam of length l that carries one moment all along turns its chord by M l / (2 B) against its end (established)
  * @limits scalp-bow, carry-soft-loc
  */
 grasp(place,h,index,g){
  const {site,roots,topArc}=place,{body}=site,loc=this.locs.get(place.id),step=h.L/(h.line.length-1)
  const long=place.took?.long??max(5,min(choices.bow,index*step-topArc)) // not a limit: a hand right at the root bends the 5 mm next to it
  const a=pointAt(h.line,topArc),way=pointAt(h.line,topArc+long).map((x,k)=>x-a[k]),size=hypot(...way)
  for(let k=0;k<3;k++)way[k]/=size
  place.took??={point:h.line[min(h.line.length-1,Math.round(index))].slice(),moment:this.loadOf(loc,h.line,g,null).moment,turn:Array.from(body.turn),way,long} // not a limit: the first touch counts, and the hand cannot hold a point behind the tip
  body.bow={stiffness:2*locStiffness({radius:h.r,wide:roots.wide,thin:roots.thin},this.settings)/long,turn:turnAfter(turnBetween(place.took.way,way),place.took.turn)}
 }
 /** Load on the root of a loc that a hand holds.
  * @param {object} place - entry of `sites` [none]
  * @param {object} loc - entry of `locs` [none]
  * @param {object} h - guide of the loc now [mm]
  * @param {object} load - its load if no hand were there, result of `loadOf` [N, N mm]
  * @param {object} hand - {index, target}: point of the guide in the hand [none], place of the hand [mm]
  * @param {number[]} g - weight per mass in head axes [m/s2]
  * @param {(Float64Array|null)} speed - acceleration of its points in head axes [mm/s2]
  * @returns {object} {force, moment} [N, N mm]
  * @equation force = mix of the free loc and the held loc, share of the held one = way of the hand since it took hold / `choices.takeOver`; moment = the one at the moment of taking hold, what changes it since then is in the bow
  * @source assumption
  * @limits scalp-take-over, scalp-bow
  */
 takeOver(place,loc,h,load,{index=0,target},g,speed){
  const {point,moment}=place.took,held=this.loadOf(loc,h.line,g,speed,index),way=hypot(target[0]-point[0],target[1]-point[1],target[2]-point[2]),share=min(1,way/choices.takeOver)
  return {force:held.force.map((x,k)=>load.force[k]+share*(x-load.force[k])),moment}
 }
 /** A clamp holds one single hair.
  * @param {object} place - entry of `sites` [none]
  * @param {object} hand - {target, contour}: place of the grip [mm], hair length between pore and grip [mm]
  * @returns {object} {way} for the readings
  * @equation see `tieHair` and `moveHair` in site.js
  * @source site.js
  * @limits site-one-hair, site-hand-hair
  */
 holdHair(place,{target,contour}){
  const {site,pore}=place,shift=[0,0,0]
  site.sheet.shift(...place.center,shift)
  const way=pullWay(pore.map((x,a)=>x+shift[a]),target,this.built.map,.05,this.settings.locFriction)
  const left=contour-way.beyond
  if(abs(left-site.hair.contour)>1e-9)site.gripHair(max(left,.5)) // not a limit: a hair cannot be gripped inside the skin
  site.moveHair(way.first)
  return {way}
 }
 /** A fingertip presses on the skin and may drag it.
  * @param {object} place - entry of `sites` [none]
  * @param {object} hand - {at, forceN, width}: pressed place on the resting head [rad], push [N], width of the tip [mm]
  * @returns {undefined} moves the tip of the sheet
  * @equation push ~ (depth - soft)^1.5 beyond the soft first tenth of the skin, push ~ depth within it; so depth = soft + (depth - soft)(wanted push / push)^(2/3), at most `choices.tip` per balance
  * @source PLAN.md L4, the law of pressed skin solved for the depth
  * @limits scalp-press-speed, skin-tip-shape
  */
 press(place,{at,forceN,width=this.settings.padWidth}){
  const {sheet}=place.site,{settings}=this,point=[0,0,0],a=[0,0,0],b=[0,0,0]
  this.surface(...at,point)
  const s=.01;this.surface(at[0]+s,at[1],a);this.surface(at[0],at[1]+s,b)
  const x=a.map((v,k)=>v-point[k]),y=b.map((v,k)=>v-point[k]),n=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]],size=hypot(...n)
  for(let k=0;k<3;k++)n[k]/=size
  let finger=this.finger
  if(!finger||!sheet.tip){
   finger=this.finger={point:point.slice(),depth:0,reached:false}
   sheet.tip={point:point.slice(),axis:n.slice(),radius:width/2,round:min(choices.edge,width/2),stiffness:choices.pad,frictionStart:settings.skinFrictionStart,friction:settings.skinFriction} // not a limit: a thin tip is round all over
   place.site.tipBefore=null
  }
  const push=-(sheet.report.tipForce[0]*n[0]+sheet.report.tipForce[1]*n[1]+sheet.report.tipForce[2]*n[2])
  const {depth}=finger,now=abs(push),soft=.1*tissueAt(...at,settings).whole,over=depth-soft
  // Deep in the skin the law of pressing gives the depth for the wanted push. Without a push yet, the tip simply goes on.
  const wish=now<.02*forceN?depth+choices.tip:over>.02?soft+over*(forceN/now)**(2/3):depth*forceN/now
  const step=max(-choices.tip,min(choices.tip,wish-depth))
  finger.depth=max(0,depth+step) // not a limit: a finger that lets go stops at the skin
  // Along the skin the tip follows the asked place.
  const gap=point.map((v,k)=>v-finger.point[k]),far=hypot(...gap),part=far>choices.tip?choices.tip/far:1
  for(let k=0;k<3;k++)finger.point[k]+=gap[k]*part
  finger.reached=far<=choices.tip&&abs(forceN-now)<.02*forceN+.01
  sheet.tip.axis=n;sheet.tip.point=finger.point.map((v,k)=>v-finger.depth*n[k])
 }

 // ---- Time ----------------------------------------------------------------

 /** Lets one step of the loc engine pass.
  * @param {object} world - {strands, head: {position, quaternion}, gravity, hand}: guides now [mm]; head in the room [mm, none]; weight [m/s2]; hand = null or one of {kind: 'loc', id, index, target}, {kind: 'twist', id, angle, index, target}, {kind: 'hair', id, owner, serial, pore, end, contour, target}, {kind: 'press', at, forceN, width} [mm, rad, N]
  * @returns {boolean} true when any root or the skin has moved since the last step
  * @equation a balance every third step, straight lines in between
  * @source this file
  * @limits scalp-every
  */
 step(world){
  let changed=false
  if(this.part===0){
   this.from()
   changed=this.balance(world,choices.every*choices.tick)
  }
  this.part++
  const part=this.part/choices.every
  if(this.part===choices.every)this.part=0
  if(this.quiet&&!changed)return false
  this.blend(part)
  return true
 }
 /** Finds the balance at once, for a paused case.
  * @param {object} world - as in `step`
  * @returns {boolean} true when any root or the skin has moved
  * @equation as `step`, with no time passing: nothing eases and nothing swings
  * @source this file
  * @limits scalp-still
  */
 still(world){
  this.from();this.part=0;this.poses=[]
  let changed=this.balance(world,0)
  const {hand}=world
  // A finger comes down in small steps.
  for(let k=0;k<choices.presses&&hand?.kind==='press'&&this.finger&&!this.finger.reached;k++)changed=this.balance(world,0)||changed
  this.blend(1)
  return changed
 }
 /** Remembers where everything was before a balance.
  * @returns {undefined} fills from of every loc, and last
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 from(){
  for(const loc of this.locs.values())loc.from=loc.to??{shift:[0,0,0],turn:[1,0,0,0]} // not a limit: a loc starts at rest
  this.last=this.next.map(level=>level&&{...level,data:level.data.slice()})
 }
 /** One balance of the scalp.
  * @param {object} world - as in `step`
  * @param {number} dt - time since the last one; 0 = at once [s]
  * @returns {boolean} false when nothing had to be done
  * @equation loads - resting loads, hand, skin, hairs, neck and cap in balance; then failing hairs
  * @source this folder
  * @limits scalp-one-loc, scalp-asleep, scalp-own-weight, scalp-tilt
  */
 balance(world,dt){
  const {strands,head,gravity,hand=null}=world
  this.owed+=dt;this.solved++
  // Direction of the weight in head axes.
  const [x,y,z,w]=head.quaternion,R=turnMatrix([w,x,y,z],new Float64Array(9)),g=[-gravity*R[6],-gravity*R[7],-gravity*R[8]]
  this.weigh()
  const speeding=this.swing(strands,head.position,R,dt)
  if(this.quiet&&!hand&&!this.stirred(strands,g,speeding))return false
  // A scalp that was at rest first lives through the time that it slept, under its old load.
  const slept=this.owed-dt,sleeper=this.sites.get(this.active)
  if(this.quiet&&slept>dt&&this.kept){if(sleeper)sleeper.site.solve(slept);else this.built.cap.solve(slept)}
  this.owed=0
  const place=hand?this.placeUnder(hand):this.sites.get(this.active)??null // not a limit: no place, no hand
  const {cap}=this.built,site=place?.site
  if(place&&!hand)this.free(place)
  let pull=null
  if(hand?.kind==='loc'||hand?.kind==='twist')pull=this.holdLoc(place,hand,strands.find(h=>h.id===hand.id),g)
  else if(hand?.kind==='hair')pull=this.holdHair(place,hand)
  else if(hand?.kind==='press')this.press(place,hand)
  // Weight and swing of every loc.
  cap.load.fill(0)
  if(site)site.clearLoads()
  let stirN=0
  const by=new Map(strands.map(h=>[h.id,h]))
  for(const loc of this.locs.values()){
   const h=by.get(loc.id)
   if(!h)continue
   const mine=place?.kind==='loc'&&place.id===loc.id,speed=speeding?.get(loc.id)??null,load=this.loadOf(loc,h.line,g,speed) // not a limit: without three poses nothing is known of the swing
   loc.now=load.force
   if(mine){
    const {force,moment}=pull?.way?this.takeOver(place,loc,h,load,hand,g,speed):load
    site.setLoad(force,moment);continue
   }
   const more=load.force.map((v,k)=>v-loc.rest.force[k]);loc.more=more
   stirN+=abs(more[0])+abs(more[1])+abs(more[2])
   if(!site||!site.sheet.loadAt(loc.uv[0],loc.uv[1],more))cap.loadAt(loc.uv[0],loc.uv[1],more)
  }
  // Where the pulled loc runs over the head, it presses on the skin.
  if(pull?.way&&site.bundle){
   const T=site.sheet.report.leashN/pull.share,uv=[0,0]
   for(const {point,normal,share,along} of pull.way.press){
    const f=normal.map((v,k)=>-v*share*T+along[k]*T)
    this.built.map.placeOf(point,uv)
    if(!site.sheet.loadAt(uv[0],uv[1],f))cap.loadAt(uv[0],uv[1],f)
   }
  }
  const events=[]
  if(site){
   site.solve(dt)
   for(const e of site.breakHairs())events.push(this.lose(place,e))
  }else cap.solve(dt)
  this.settle(dt)
  const most=this.reach(place)
  this.tell(place,hand,pull)
  this.quiet=!hand&&most<choices.calm&&dt>0
  if(this.quiet)this.kept=new Map(Array.from(this.locs.values(),loc=>[loc.id,loc.now]))
  this.events.push(...events)
  return true
 }
 /** Has any load changed since the scalp came to rest?
  * @param {object[]} strands - guides now [mm]
  * @param {number[]} g - weight per mass in head axes [m/s2]
  * @param {(Map|null)} speeding - result of `swing` [mm/s2]
  * @returns {boolean} true when a loc pulls differently by more than `choices.wake`
  * @equation largest change of the force on one root
  * @source this file
  * @limits scalp-asleep
  */
 stirred(strands,g,speeding){
  for(const h of strands){
   const loc=this.locs.get(h.id)
   if(!loc)continue
   const {force}=this.loadOf(loc,h.line,g,speeding?.get(h.id)??null),old=this.kept?.get(h.id)??loc.rest.force // not a limit: before the first balance the loc is at rest
   if(abs(force[0]-old[0])+abs(force[1]-old[1])+abs(force[2]-old[2])>choices.wake)return true
  }
  return false
 }
 /** Lets the places that the hand has left settle on.
  * @param {number} dt - time that has passed [s]
  * @returns {undefined} changes sites
  * @equation one balance of skin and hairs every `choices.rest` engine steps
  * @source this file
  * @limits scalp-old-places
  */
 settle(dt){
  for(const place of this.sites.values()){
   if(place.key===this.active)continue
   place.owed+=dt
   if(dt>0&&place.owed<choices.rest*choices.tick)continue
   const {site}=place
   site.clearLoads()
   if(site.bundle)site.setLoad(this.locs.get(place.id).rest.force,this.locs.get(place.id).rest.moment)
   site.solve(place.owed);place.owed=0
   if(dt>0&&site.stir()<25*choices.calm)this.sites.delete(place.key)
  }
 }
 /** Writes a lost hair into the diary.
  * @param {object} place - entry of `sites` [none]
  * @param {object} event - {type, hair, forceN, arcMm} from site.js [none, none, N, mm]
  * @returns {object} {type, loc, serial, hair, forceN, arcMm, day, point}: hair by name; place of its pore at rest [mm]
  * @equation none, bookkeeping
  * @source ledger.js
  * @limits none
  */
 lose(place,{type,hair,forceN,arcMm}){
  const loc=place.kind==='loc'?place.id:place.owner,serial=place.kind==='loc'?place.roots.serial[hair]:place.serial,name=this.nameOf(loc,serial)
  const point=place.kind==='loc'?Array.from(place.roots.pore.subarray(3*hair,3*hair+3)):place.pore.slice()
  this.ledger.record({type,hair:name,arcMm,forceN},this.day)
  return {type,loc,serial,hair:name,forceN,arcMm,day:this.day,point}
 }

 // ---- Where everything is now ---------------------------------------------

 /** Movement of the skin at a place, right after a balance.
  * @param {number} u - side coordinate [rad]
  * @param {number} v - front to back coordinate [rad]
  * @param {number[]} out - receives x, y, z [mm]
  * @returns {number[]} out
  * @equation glide of the scalp + own movement of the skin at the places under or after a hand
  * @source skin.js, cap.js
  * @limits scalp-old-places
  */
 shiftAt(u,v,out){
  const place=this.sites.get(this.active),q=[0,0,0]
  if(place)place.site.sheet.shift(u,v,out);else this.built.cap.slide(u,v,out)
  for(const old of this.sites.values())if(old!==place&&old.site.sheet.shift(u,v,q))for(let k=0;k<3;k++)out[k]+=q[k]
  return out
 }
 /** Reads the new place of every root and of the skin after a balance.
  * @param {(object|null)} place - active place [none]
  * @returns {number} largest movement since the balance before [mm]
  * @equation loc with its own neck: shift and turn of the neck; all others: shift of the skin at the root, and the turn of its normal
  * @source this file
  * @limits scalp-one-loc
  */
 reach(place){
  let most=0
  const {cap}=this.built,d=[0,0,0],step=.02
  for(const loc of this.locs.values()){
   const own=this.sites.get('loc:'+loc.id),[u,v]=loc.uv
   let shift,turn
   if(own){
    const {body}=own.site
    shift=Array.from(body.shift);turn=Array.from(body.turn)
    if(own!==place){cap.slide(u,v,d);for(let k=0;k<3;k++)shift[k]+=d[k]}
   }else{
    // How has the skin round the root turned?
    if(!loc.around)loc.around=[[step,0],[-step,0],[0,step],[0,-step]].map(([a,b])=>({u:u+a,v:v+b,point:this.surface(u+a,v+b,[0,0,0])}))
    const ends=loc.around.map(({u:a,v:b,point})=>{this.shiftAt(a,b,d);return {rest:point,now:point.map((x,k)=>x+d[k])}})
    const normal=key=>{
     const x=ends[0][key].map((t,k)=>t-ends[1][key][k]),y=ends[2][key].map((t,k)=>t-ends[3][key][k]),n=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]],size=hypot(...n)
     return n.map(t=>t/size)
    }
    turn=turnBetween(normal('rest'),normal('now'))
    this.shiftAt(u,v,d)
    const M=turnMatrix(turn,new Float64Array(9)),r=loc.root.map((x,k)=>x-loc.origin[k])
    shift=d.map((x,k)=>x+r[k]-M[3*k]*r[0]-M[3*k+1]*r[1]-M[3*k+2]*r[2])
   }
   const old=loc.from??{shift:[0,0,0],turn:[1,0,0,0]} // not a limit: a loc starts at rest
   most=max(most,hypot(shift[0]-old.shift[0],shift[1]-old.shift[1],shift[2]-old.shift[2]),20*hypot(turn[1]-old.turn[1],turn[2]-old.turn[2],turn[3]-old.turn[3]))
   loc.to={shift,turn}
  }
  this.next[0]=this.wide()
  this.next[1]=place?this.fine(place):null
  const now=this.next[1],before=this.last[1]
  if(now&&before&&now.u0===before.u0&&now.v0===before.v0)for(let k=0;k<now.data.length;k++)if((k&3)<3)most=max(most,abs(now.data[k]-before.data[k]))
  return most
 }
 /** Movement of the whole scalp on a wide grid.
  * @returns {object} {u0, v0, du, dv, nu, nv, data}: grid of the head map; four numbers per place: movement [mm] and 0
  * @equation glide of the scalp + own movement of places that the hand has left
  * @source cap.js
  * @limits the places are about 3 mm apart
  */
 wide(){
  const [nu,nv]=choices.coarse,{cap}=this.built,u0=headReach.u[0],v0=headReach.v[0],du=(headReach.u[1]-u0)/(nu-1),dv=(headReach.v[1]-v0)/(nv-1),data=new Float32Array(4*nu*nv)
  let S=this.parts.glide
  if(!S){
   // How every place glides when the cap turns by one radian.
   S=this.parts.glide=new Float64Array(9*nu*nv)
   for(let j=0,n=0;j<nv;j++)for(let i=0;i<nu;i++,n+=9)cap.matrixAt(u0+i*du,v0+j*dv,S,n)
  }
  const [x,y,z]=cap.turn,old=Array.from(this.sites.values()).filter(p=>p.key!==this.active),q=[0,0,0]
  for(let n=0;n<nu*nv;n++){
   const s=9*n,k=4*n
   data[k]=S[s]*x+S[s+1]*y+S[s+2]*z;data[k+1]=S[s+3]*x+S[s+4]*y+S[s+5]*z;data[k+2]=S[s+6]*x+S[s+7]*y+S[s+8]*z
   for(const p of old)if(p.site.sheet.shift(u0+(n%nu)*du,v0+floor(n/nu)*dv,q)){data[k]+=q[0];data[k+1]+=q[1];data[k+2]+=q[2]}
  }
  return {u0,v0,du,dv,nu,nv,data}
 }
 /** Prepares the fine grid of a place: which skin cell every grid point lies in.
  * @param {object} place - entry of `sites` [none]
  * @returns {undefined} fills grid of the place and the start of the fine level
  * @equation even steps in u and v that span 2 `choices.half` at the middle of the window
  * @source this file
  * @limits none
  */
 window(place){
  if(!place.grid){
   const [u,v]=place.center,n=choices.fine,p=[0,0,0],a=[0,0,0],b=[0,0,0],s=.01,{surface}=this
   surface(u,v,p);surface(u-Math.sign(u||1)*s,v,a);surface(u,v+s,b) // not a limit: at the middle line either side will do
   const across=hypot(a[0]-p[0],a[1]-p[1],a[2]-p[2])/s,along=hypot(b[0]-p[0],b[1]-p[1],b[2]-p[2])/s
   const du=2*choices.half/across/(n-1),dv=2*choices.half/along/(n-1),u0=u-du*(n-1)/2,v0=v-dv*(n-1)/2,cell=new Int32Array(n*n),weight=new Float32Array(4*n*n),spot=[0,0],w=[0,0,0,0]
   const {mesh,sheet}=place.site
   for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k++){
    mesh.find(u0+i*du,v0+j*dv,spot);cell[k]=sheet.locate(spot[0],spot[1],w,0)
    for(let c=0;c<4;c++)weight[4*k+c]=w[c]
   }
   place.grid={u0,v0,du,dv,nu:n,nv:n,cell,weight}
  }
  this.last[1]=this.fine(place)
 }
 /** Movement and stretch of the skin on the fine grid of a place.
  * @param {object} place - entry of `sites` [none]
  * @returns {object} {u0, v0, du, dv, nu, nv, data}: four numbers per place: movement [mm] and stretch [ratio]
  * @equation straight-line mix of the four nodes of the skin cell; outside the skin window the wide grid
  * @source skin.js
  * @limits skin-mesh
  */
 fine(place){
  const {u0,v0,du,dv,nu,nv,cell,weight}=place.grid,{sheet,mesh}=place.site,{d}=sheet,data=new Float32Array(4*nu*nv),row=mesh.nu,out=[0,0,0],old=Array.from(this.sites.values()).filter(p=>p!==place)
  for(let n=0;n<cell.length;n++){
   const c=cell[n],k=4*n
   if(c<0){
    this.built.cap.slide(u0+(n%nu)*du,v0+floor(n/nu)*dv,out)
    data[k]=out[0];data[k+1]=out[1];data[k+2]=out[2];continue
   }
   const a=3*c,b=a+3*row,w0=weight[k],w1=weight[k+1],w2=weight[k+2],w3=weight[k+3]
   for(let i=0;i<3;i++)data[k+i]=w0*d[a+i]+w1*d[a+3+i]+w2*d[b+i]+w3*d[b+3+i]
   data[k+3]=w0*sheet.strain(c)+w1*sheet.strain(c+1)+w2*sheet.strain(c+row)+w3*sheet.strain(c+row+1)
   for(const p of old)if(p.site.sheet.shift(u0+(n%nu)*du,v0+floor(n/nu)*dv,out)){data[k]+=out[0];data[k+1]+=out[1];data[k+2]+=out[2]}
  }
  return {u0,v0,du,dv,nu,nv,data}
 }
 /** Sets everything to a time between the last two balances.
  * @param {number} part - 0 at the balance before, 1 at the last one [share]
  * @returns {undefined} fills shift, turn and matrix of every loc, and levels
  * @equation straight lines; turns are mixed and made unit again
  * @source this file
  * @limits scalp-every
  */
 blend(part){
  let moved=false
  for(const loc of this.locs.values()){
   const {from,to}=loc
   if(!to)continue
   const same=from.turn[0]*to.turn[0]+from.turn[1]*to.turn[1]+from.turn[2]*to.turn[2]+from.turn[3]*to.turn[3]<0?-1:1
   for(let k=0;k<3;k++)loc.shift[k]=from.shift[k]+part*(to.shift[k]-from.shift[k])
   for(let k=0;k<4;k++)loc.turn[k]=from.turn[k]+part*(same*to.turn[k]-from.turn[k])
   const size=hypot(...loc.turn)
   for(let k=0;k<4;k++)loc.turn[k]/=size
   turnMatrix(loc.turn,loc.matrix)
   loc.moved=hypot(...loc.shift)>1e-9||hypot(loc.turn[1],loc.turn[2],loc.turn[3])>1e-12
   if(loc.moved)moved=true
  }
  for(let i=0;i<2;i++){
   const a=this.last[i],b=this.next[i]
   if(!b){this.levels[i]=null;continue}
   if(!a||a.u0!==b.u0||a.v0!==b.v0||a.du!==b.du){this.levels[i]=b;continue}
   const data=new Float32Array(b.data.length)
   for(let k=0;k<data.length;k++)data[k]=a.data[k]+part*(b.data[k]-a.data[k])
   this.levels[i]={...b,data}
  }
  this.moved=moved
 }
 /** Movement of the skin under a point, for the contact of locs with the head.
  * @param {number[]} p - x, y, z in head axes [mm]
  * @param {number[]} out - receives the movement [mm]
  * @returns {boolean} false when the skin there has not moved
  * @equation the same mix of wide grid and fine window as `scalpField` in shader-chunks.js
  * @source shader-chunks.js
  * @limits shift-fade-outside, shift-window-blend, shift-linear
  */
 lift(p,out){
  if(!this.moved)return false
  const {levels,at}=this,x=p[0],y=p[1]-8,z=p[2]-53
  if(x*x+y*y+z*z>this.far||!levels[0])return false
  this.built.map.placeOf(p,at)
  let a=0,b=0,c=0
  for(let level=0;level<2;level++){
   const g=levels[level]
   if(!g)continue
   const s=(at[0]-g.u0)/g.du,t=(at[1]-g.v0)/g.dv
   let weight=1
   if(level){
    const e=min(1,max(0,min(s,g.nu-1-s,t,g.nv-1-t)/2)) // not a limit: outside the window the wide grid counts
    weight=e*e*(3-2*e)
    if(weight===0)continue
   }else{
    const e=min(1,hypot(max(0,-s,s-g.nu+1)*g.du,max(0,-t,t-g.nv+1)*g.dv)/.2) // not a limit: see shift-fade-outside
    weight=1-e*e*(3-2*e)
   }
   const i=min(g.nu-2,max(0,floor(s))),j=min(g.nv-2,max(0,floor(t))),m=min(1,max(0,s-i)),n=min(1,max(0,t-j)),k=4*(j*g.nu+i),q=k+4*g.nu,w0=(1-m)*(1-n),w1=m*(1-n),w2=(1-m)*n,w3=m*n,{data}=g // not a limit: keeps the reading inside the grid
   const e=w0*data[k]+w1*data[k+4]+w2*data[q]+w3*data[q+4],f=w0*data[k+1]+w1*data[k+5]+w2*data[q+1]+w3*data[q+5],h=w0*data[k+2]+w1*data[k+6]+w2*data[q+2]+w3*data[q+6]
   if(level){a+=weight*(e-a);b+=weight*(f-b);c+=weight*(h-c)}else{a=weight*e;b=weight*f;c=weight*h}
  }
  out[0]=a;out[1]=b;out[2]=c
  return a!==0||b!==0||c!==0
 }
 /** How the root of a loc has moved.
  * @param {string} id - name of the loc [none]
  * @returns {(object|null)} {origin, shift, matrix}: a point p of the resting loc is now at origin + shift + matrix (p - origin) [mm, none]; null when it has not moved
  * @equation rigid movement
  * @source this file
  * @limits scalp-hand-place
  */
 rootOf(id){
  const loc=this.moved?this.locs.get(id):null
  return loc?.moved?loc:null
 }

 // ---- What it tells -------------------------------------------------------

 /** Works out the numbers that are shown.
  * @param {(object|null)} place - active place [none]
  * @param {(object|null)} hand - what the hand does [none]
  * @param {(object|null)} pull - result of `holdLoc` or `holdHair` [none]
  * @returns {undefined} fills readings: {kind, loc, hair, pullN: pull of the hand [N], rootN: pull that arrives at the root [N], liftMm: highest rise of the skin [mm], slideMm: movement along the skin at the middle of the place [mm], capMm: glide of the whole scalp there [mm], neckMm: rise of the loc over the skin [mm], turnDeg: turn of the neck [deg], hairs: hairs that hold [none], pulling: hairs under tension [none], topTenthShare: share of the pull in the tenth of hairs that pull most [share], largestN: largest tension of one hair [N], looseHairs: hairs whose end is not caught [none], standingN: push of the standing roots [N], pressN: push of the fingertip [N], pressMm: dent under it [mm], gripMm: way that the hand slipped in this step [mm], slipping, balanceN: force that is missing in the balance [N], failed: balances that were not found [none], lost: {release, break, cut} [none]}
  * @equation bookkeeping of the balance
  * @source this file
  * @limits none
  */
 tell(place,hand,pull){
  const out=this.readings=this.blank(),count=this.ledger.counts(this.day)
  out.lost={release:count.release,break:count.break,cut:count.cut+Object.keys(this.cuts).length}
  out.kind=hand?.kind??'none'
  if(!place)return
  const {site,center}=place,{sheet}=site,{report,e,mesh}=sheet,{normal}=mesh,d=[0,0,0],s=[0,0,0]
  for(let a=0;a<e.length;a+=3)out.liftMm=max(out.liftMm,e[a]*normal[a]+e[a+1]*normal[a+1]+e[a+2]*normal[a+2])
  const mid=3*(mesh.count>>1),n=normal.subarray(mid,mid+3)
  sheet.shift(...center,d);this.built.cap.slide(...center,s)
  const up=d[0]*n[0]+d[1]*n[1]+d[2]*n[2]
  out.slideMm=hypot(d[0]-up*n[0],d[1]-up*n[1],d[2]-up*n[2]);out.capMm=hypot(...s)
  out.balanceN=report.balanceN;out.failed=site.failed
  if(place.kind==='loc'){
   const {bundle,body,patch}=site,share=bundle.loadShare()
   out.loc=place.id;out.hairs=share.hairs;out.pulling=share.pulling;out.topTenthShare=share.topTenth;out.largestN=share.largest
   out.looseHairs=place.roots.left.loose;out.rootN=report.leashN;out.pullN=pull?report.leashN/pull.share:0
   out.standingN=hypot(body.springForce[0],body.springForce[1],body.springForce[2])
   out.neckMm=[0,1,2].reduce((sum,k)=>sum+(body.shift[k]-patch.shift[k])*n[k],0)
   out.turnDeg=2*Math.acos(min(1,abs(body.turn[0])))*180/Math.PI // not a limit: keeps rounding out of acos
   out.gripMm=report.leashSlipMm;out.slipping=report.leashSlipMm>0
  }else if(place.kind==='hair'){
   out.loc=place.owner;out.hair=this.nameOf(place.owner,place.serial);out.pullN=out.rootN=out.largestN=site.hair.tension
   out.hairs=Number(site.hair.alive);out.pulling=Number(site.hair.tension>0)
  }else if(this.finger){
   out.pressN=hypot(...report.tipForce);out.pressMm=-min(0,up);out.slipping=report.tipSlipShare>.5 // not a limit: a lifted place has no dent
  }
 }
 /** Takes the events since the last call.
  * @returns {Array} events, oldest first, see `lose` and `cut` [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 takeEvents(){return this.events.splice(0)}
 /** Tension of every hair of the loc in the hand.
  * @returns {(object|null)} {loc, tensionN: one per hair of the loc, 0 for hairs that do not hold}; null when no loc is held [N]
  * @equation bookkeeping of the balance
  * @source bundle.js
  * @limits none
  */
 tensions(){
  const place=this.sites.get(this.active)
  if(place?.kind!=='loc')return null
  const {roots,site}=place,tensionN=new Float32Array(roots.place.length)
  for(let i=0;i<roots.count;i++)if(site.bundle.alive[i])tensionN[roots.serial[i]]=max(0,site.sheet.tieForce[i])
  return {loc:place.id,tensionN}
 }

 // ---- Cutting and plucking ------------------------------------------------

 /** Cuts one hair or a whole loc.
  * @param {object} at - {kind: 'hair', loc, serial, arcMm} or {kind: 'loc', loc, arcMm}: what is cut, and how far from the skin along it [none, mm]
  * @returns {object} event {type: 'cut', loc, serial, hair, forceN, arcMm, day}; forceN is the force at the scissors [N]
  * @equation hair: 0.048 N + 0.0018 N per um of bluntness over 0.5 um; loc: 0.3 + 10 A^0.74 N, A = hair area in mm2
  * @source 06-134 to 06-139 through evidence.js
  * @limits scalp-cut-blade; no loc was ever cut in a published test
  */
 cut({kind,loc,serial=null,arcMm}){
  const entry=this.locs.get(loc)
  if(!entry)throw RangeError('No such loc: '+loc)
  if(!(arcMm>=0&&Number.isFinite(arcMm)))throw RangeError('Cut at '+arcMm+' mm')
  let event
  if(kind==='hair'){
   const hair=this.nameOf(loc,serial),forceN=fixed.scissorForce+fixed.scissorBluntness*max(0,this.settings.bladeEdge-choices.blade) // not a limit: sharper blades than the tested ones were not measured
   event={type:'cut',loc,serial,hair,forceN,arcMm,day:this.day}
   this.ledger.record({type:'cut',hair,arcMm,forceN},this.day)
   const place=this.sites.get('loc:'+loc),i=place?.roots.place[serial]??-1 // not a limit: not a root of the place under the hand
   if(i>=0)place.site.bundle.drop(i)
  }else{
   const h=entry.strand
   if(arcMm>=h.L)throw RangeError(loc+' is only '+h.L.toFixed(1)+' mm long')
   const step=h.L/(h.line.length-1),r=h.radii?.[min(h.line.length-1,Math.round(arcMm/step))]??h.r // not a limit: guides of old cases have one radius
   const area=Math.PI*r*r*fixed.locDensity/fixed.fibreDensity,forceN=fixed.bundleCutBase+fixed.bundleCutScale*area**fixed.bundleCutExponent
   event={type:'cut',loc,serial:null,hair:null,forceN,arcMm,day:this.day}
   this.cuts={...this.cuts,[loc]:{arcMm,day:this.day}}
  }
  this.events.push(event);this.quiet=false
  return event
 }
 /** Pulls one hair along its own direction until something gives.
  * @param {object} world - as in `step`, without a hand
  * @param {object} hair - {id, owner, serial, pore, end, contour}: as the hand of kind 'hair' [mm]
  * @returns {object} {event, curve}: what gave, or null when nothing did within the length of the hair plus 12 mm; pairs of travel and pull [mm, N]
  * @equation the grip moves at `choices.pull` along the line from pore to grip
  * @source this file
  * @limits scalp-pluck, site-hand-hair
  */
 pluck(world,hair){
  const {pore,end,contour}=hair,way=end.map((x,k)=>x-pore[k]),far=hypot(...way),step=choices.pull*choices.every*choices.tick,curve=[]
  let event=null
  for(let k=1;k*step<contour-far+12&&!event;k++){
   const travel=k*step,target=end.map((x,a)=>x+way[a]/far*travel)
   this.from()
   this.balance({...world,hand:{...hair,kind:'hair',target}},choices.every*choices.tick)
   event=this.events.find(e=>e.type!=='cut'&&e.serial===hair.serial&&e.loc===hair.owner)??null
   curve.push([travel,event?event.forceN:this.readings.pullN])
  }
  this.part=0;this.blend(1)
  return {event,curve}
 }

 // ---- Saving --------------------------------------------------------------

 /** Everything that the next step depends on.
  * @returns {object} plain data; typed arrays are copies [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none; the hand is stored as well, so a run goes on exactly, but the next step decides whether it still holds
  */
 snapshot(){
  const {parts,locs,sites,active,moved,part,owed,solved,quiet,kept,poses,last,next,cuts,ledger,readings,finger}=this
  if(!parts)return {ledger:ledger.toJSON(),cuts:{...cuts}}
  const copy=level=>level&&{...level,data:level.data.slice()}
  return {ledger:ledger.toJSON(),cuts:{...cuts},active,moved,part,owed,solved,quiet,finger:structuredClone(finger),readings:structuredClone(readings),kept:kept?Array.from(kept,([id,f])=>[id,f.slice()]):null,
   poses:poses.map(p=>p&&{dt:p.dt,now:Array.from(p.now,([id,x])=>[id,x.slice()])}),cap:parts.cap.snapshot(),last:last.map(copy),next:next.map(copy),
   locs:Array.from(locs.values(),({id,origin,rest,from,to,now})=>({id,origin:Array.from(origin),rest:structuredClone(rest),from:structuredClone(from),to:structuredClone(to),now:now?.slice()??null})), // not a limit: before the first balance nothing is known
   sites:Array.from(sites.values(),({key,kind,id,owner,serial,center,pore,site,roots,took=null,owed:late})=>({key,kind,id,owner,serial,center,pore,gone:roots?.gone??null,took:structuredClone(took),end:site.hair?.end,contour:site.hair?.contour,owed:late,state:site.snapshot()}))}
 }
 /** Goes back to a stored state of the same case.
  * @param {object} saved - result of `snapshot` [none]
  * @returns {undefined} nothing
  * @equation none, bookkeeping
  * @source this file
  * @limits needs the same locs, settings and head
  */
 restore(saved){
  const strands=Array.from(this.locs.values(),loc=>loc.strand)
  this.ledger=createLedger(saved.ledger);this.cuts={...saved.cuts};this.plant(strands)
  if(!saved.cap)return
  const {cap}=this.built,copy=level=>level&&{...level,data:Float32Array.from(level.data)}
  this.weigh()
  for(const s of saved.sites){
   const place=s.kind==='loc'?this.buildLoc(s.id,s.gone):s.kind==='hair'?this.buildHair(s):{kind:s.kind,center:s.center.slice(),site:new Site(this.frame(s.center))}
   place.key=s.key;place.owed=s.owed;place.took=structuredClone(s.took);this.sites.set(s.key,place)
   if(s.key===saved.active)place.site.sheet.cap=cap
   place.site.restore(s.state)
  }
  cap.restore(saved.cap)
  Object.assign(this,{active:saved.active,moved:saved.moved,part:saved.part,owed:saved.owed,solved:saved.solved,quiet:saved.quiet,finger:structuredClone(saved.finger),readings:structuredClone(saved.readings),kept:saved.kept&&new Map(saved.kept.map(([id,f])=>[id,f.slice()])),
   poses:saved.poses.map(p=>p&&{dt:p.dt,now:new Map(p.now.map(([id,x])=>[id,Float64Array.from(x)]))}),last:saved.last.map(copy),next:saved.next.map(copy)})
  for(const {id,origin,rest,from,to,now} of saved.locs){const loc=this.locs.get(id);if(loc)Object.assign(loc,{origin:origin.slice(),rest:structuredClone(rest),from:structuredClone(from),to:structuredClone(to),now:now&&now.slice()})}
  const place=this.sites.get(this.active)
  if(place){const before=this.last[1];this.window(place);this.last[1]=before}
  this.blend(this.part?this.part/choices.every:1)
 }
 /** The same as `snapshot`, as text-friendly data for a file.
  * @returns {object} plain data without typed arrays: lists of numbers are packed as text, bit by bit [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits as `snapshot`
  */
 toJSON(){return packed(this.snapshot())}
}

/** Turns typed arrays into text, without losing a bit.
 * @param {*} x - plain data [none]
 * @returns {*} the same, with {typed, text} in place of every typed array and {number} in place of an endless number [none]
 * @equation base64 of the bytes
 * @source this file
 * @limits little-endian machines only, as all browsers are
 */
export function packed(x){
 if(ArrayBuffer.isView(x)){
  const bytes=new Uint8Array(x.buffer,x.byteOffset,x.byteLength)
  let text=''
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return {typed:x.constructor.name,text:btoa(text)}
 }
 if(typeof x==='number'&&!Number.isFinite(x))return {number:String(x)}
 if(Array.isArray(x))return x.map(packed)
 if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([key,value])=>[key,packed(value)]))
 return x
}

/** Turns the text back into typed arrays.
 * @param {*} x - result of `packed` [none]
 * @returns {*} the data as it was [none]
 * @equation inverse of `packed`
 * @source this file
 * @limits only the array types named here are accepted; anything else in a file is refused
 */
export function unpacked(x){
 if(Array.isArray(x))return x.map(unpacked)
 if(x&&typeof x==='object'){
  if(typeof x.number==='string'&&Object.keys(x).length===1)return Number(x.number)
  if(typeof x.typed==='string'){
   const kind={Float64Array,Float32Array,Int32Array,Uint8Array}[x.typed]
   if(!kind)throw TypeError('Unknown list in the file: '+x.typed)
   const text=atob(x.text),bytes=new Uint8Array(text.length)
   for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i)
   if(bytes.length%kind.BYTES_PER_ELEMENT)throw TypeError('A list in the file is cut off')
   return new kind(bytes.buffer)
  }
  return Object.fromEntries(Object.entries(x).map(([key,value])=>[key,unpacked(value)]))
 }
 return x
}

/** Makes a scalp for a case.
 * @param {object} options - see the constructor of `Scalp` [none]
 * @returns {Scalp} scalp at rest
 * @equation none
 * @source this file
 * @limits see `limits`
 */
export const createScalp=options=>new Scalp(options)
