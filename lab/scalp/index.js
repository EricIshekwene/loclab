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
import {pointPull,pushesBack,springOf,Taut} from './grip.js'
import {Cap} from './cap.js'
import {hairSquare,headMap,locLoad,locStiffness,ownStiffness,ownWeight,pullWay,wetDensity} from './carry.js'
import {chartAbout,crown,movementAt,placesOf,sameMap,spotOn,wayOn} from './chart.js'
import {scissorsAt,wholeOf} from './cut.js'
import {checkSettings,constantsOf} from './evidence.js'
import {rootRecords} from './follicle.js'
import {createLedger} from './ledger.js'
import {blocksOf,headPoint,slideTaper,tissueAt} from './regions.js'
import {pointAt,reachOf,rootsOf} from './roots.js'
import {Neck} from './neck.js'
import {Site,bundleOf,hairTies} from './site.js'
import {rootKeys} from './strand.js'
import {headMiddle,headReach,wholeReach} from './skin.js'
import {afterTurn} from './turn.js'

const {abs,floor,hypot,max,min}=Math
const fixed=constantsOf()

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {tick: step of the loc engine [s]; every: engine steps between two balances [none]; coarse: places along each side of the movement grid of the whole head [none]; rim: half the width of that grid on its map, see chart.js [none]; fine: places along each side of the fine window [none]; half: half the width of that window [mm]; blade: bluntness at which the force of scissors was measured [um]; above: height over the highest place of the scalp beyond which no contact is looked for [mm]; unknown: square of the movement that counts when the new field of the skin lies on another grid than the one before [mm2]; wake: change of a load that wakes a resting scalp [N]; calm: movement per 1/30 s below which the scalp counts as at rest [mm]; rest: engine steps between two looks at a place that the hand has left, and between two balances while only the skin creeps back [none]; slow: movement per 1/30 s below which the skin only creeps back [mm]; places: places that go on settling at the same time [none]; rouse: change of the push on the neck of a loc that sleeps away from its place at which it wakes, {force [N], moment [N mm]}; twist: stiffness of a hand that turns a loc [N mm/rad]; reach: share of the root hairs that end before the pull takes hold [share]; tip: way of a fingertip in one balance [mm]; pad: stiffness of a fingertip per area [N/mm3]; edge: rounding of its rim [mm]; pull: speed of a hand that plucks a hair [mm/s]; takeOver: way of a hand along which it takes over the weight of a loc [mm]; share: distance from the middle of a window within which it serves single hairs [mm]; close: half the width of the fine window round a single hair [mm]; peak: width of the small tent round a pulled hair, where it has fallen to 37 % [mm]; settles: rounds in which a stopped case looks for its balance [none]; hurry: change of the pull of a hand after which the next balance comes at once, {leastN: at least so much [N], share: and at least this part of the pull [share]}; full: part of the largest hold of a hand from which on a loc may slip through it [share]; stock: built places that wait for another use [none]; bow: length of loc beyond its root hairs whose direction tells how the loc bends [mm]}
 * @equation none, choices
 * @source pad: gives the 16 mm fingertip of the press law about 1 mm of squash at 10 N
 * @limits scalp-every, scalp-hurry, scalp-asleep, scalp-old-places, scalp-press-speed, scalp-pluck, scalp-take-over, scalp-still, scalp-bow, scalp-hair-window, scalp-tent
 */
export const choices={tick:1/90,every:3,coarse:97,rim:1.85,fine:97,half:54,wake:2e-4,calm:1e-4,slow:.01,rest:45,places:8,rouse:{force:3e-4,moment:1e-3},hurry:{leastN:.5,share:.25},full:.999,twist:200,reach:.95,tip:.25,pad:.6,edge:3,pull:20,blade:.5,above:20,unknown:1e6,takeOver:2,share:14.2,close:20,peak:.9,settles:12,stock:8,bow:15,still:1e-4,looks:4,near:.01}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'scalp-every',where:'Scalp.step',what:'The scalp finds a new balance 30 times per second and moves in straight lines in between. The loc engine runs at 90 steps per second.',why:'One balance takes 10 to 40 ms.',effect:'The skin lags a moving hand by a thirtieth of a second, in a jerk by a ninetieth, see scalp-hurry.',evidence:'derived'},
 {id:'scalp-hurry',where:'Scalp.step, Scalp.hurries, Scalp.cutShort, choices.hurry',what:'When the pull of a hand on a loc changes by more than 0.5 N and by more than a quarter, or when a root hair of that loc carries more than it can hold, the scalp finds its next balance at the next step of the loc engine, and not three steps after the last one. The skin has then eased for up to two steps more than have passed.',why:'A hand can move 11 mm in one step. A skin that comes after it two steps late lets the loc slip through the fingers, and what has slipped does not come back.',effect:'In a jerk the skin eases 0.02 s too early. Its fast part takes about 4 s to ease.',evidence:'derived'},
 {id:'scalp-one-loc',where:'Scalp.balance',what:'Hair by hair, only the loc in the hand is solved. Of all other locs the weight and swing act on the scalp as one force each, and their roots follow the skin.',why:'101,000 hairs cannot be solved 30 times per second.',effect:'Under a loc that hangs freely the tension of its single hairs is not shown while it swings.',evidence:'derived'},
 {id:'scalp-old-places',where:'Scalp.leave, Scalp.rest',what:'A place that the hand has left goes on settling twice per second and apart from the glide of the scalp. It is forgotten when it moves less than 0.0004 mm, or when eight newer places need the room.',why:'Only one place at a time can be joined with the gliding scalp, and every place takes about 16 MB.',effect:'Leftover dents under about 0.01 mm vanish. After quick work on nine places in a row a dent of a tenth of a millimetre can vanish. When all nine locs still lie elsewhere, the neck of the first one keeps its pose, and the skin under it goes flat.',evidence:'derived'},
 {id:'scalp-asleep',where:'Scalp.balance, choices.calm',what:'With no hand on it, no load change above 0.0002 N and no root or skin that moves faster than 0.003 mm per second the scalp is not worked out any more. The time is added to the next step.',why:'Speed. In a case that stands still the clock can stop then.',effect:'Skin that still creeps back stops there and goes on when something moves again. After a pull of 0.16 N on one hair 0.03 mm are left when the hand held for a third of a second, 0.08 mm when it held for 13 seconds.',evidence:'derived'},
 {id:'scalp-own-weight',where:'Scalp.balance',what:'The weight of the scalp itself does not make it glide when the head tilts. The weight of the locs does.',why:'How far a scalp sinks under its own weight was not found.',effect:'The glide in a tilted head is a bit too small.',evidence:'assumption'},
 {id:'scalp-tilt',where:'Scalp.balance',what:'How easily the scalp starts to glide is a guess (slideResistance).',why:'Published tests tell how far it can go, not how little force starts it.',effect:'Tilting the head by 20 degrees changes the load of all locs by about 0.8 N and moves the crown by up to 5 mm. Nobody has measured whether that is right.',evidence:'assumption'},
 {id:'scalp-hand-place',where:'Scalp.tether, Scalp.holdLoc',what:'The first piece of a loc, up to the place where its root hairs end, moves with its neck. A hand further out pulls at the end of that piece, a hand on the piece itself at the place where its fingers are.',why:'How a pull spreads from the loc to its hairs was never measured.',effect:'Hairs that join higher up get a little too much load.',evidence:'assumption'},
 {id:'scalp-loc-thin',where:'Scalp.tether, Scalp.holdLoc',what:'A pulled loc gets longer by locPull. The drawn loc does not.',why:'The loc engine keeps every loc at its length.',effect:'At 10 N the hand is about 2.5 % of the free length further away than the drawn loc.',evidence:'assumption'},
 {id:'scalp-press-speed',where:'Scalp.press',what:'A fingertip moves at most 0.25 mm per balance, that is 7.5 mm per second.',why:'The skin solver needs small steps where a finger sticks and slides.',effect:'The finger follows a fast pointer with a delay.',evidence:'derived'},
 {id:'scalp-pluck',where:'Scalp.pluck',what:'A plucked hair is pulled along its own direction at 20 mm per second until something gives.',why:'Lab tests used 5 to 20 mm per second.',effect:'The hold of a root does not change with speed here.',evidence:'assumption'},
 {id:'scalp-take-over',where:'Scalp.takeOver',what:'When a hand takes hold of a loc to turn it, the weight below the hand passes from the root to the hand along the first 2 mm that it moves. A loc that is pulled finds out by itself what the hand carries (rods.js).',why:'A hand that only closes changes nothing, and a hand that has lifted the loc carries it. What happens in between was never measured.',effect:'Forces of up to the weight of the loc (about 0.016 N) change over those 2 mm.',evidence:'assumption'},
 {id:'scalp-still',where:'Scalp.still',what:'When a case is stopped, skin and roots go at once to where they would come to rest in the end. The balance is looked for in at most 12 rounds, until no root moves by more than 0.01 mm.',why:'The clock stands still from then on, and nothing may hang halfway. Each round takes the push of the standing hairs from the round before.',effect:'After a hard pull the skin sinks back at once instead of within half a minute.',evidence:'derived'},
 {id:'scalp-neck-swing',where:'Scalp.takeOver',what:'When a hand turns a loc on the stiff piece where its root hairs join it, the swinging of the free loc pulls at the neck, but does not turn it. Its weight does both.',why:'Turned by a swing that is known only from the last three poses, neck and loc would shake each other.',effect:'While such a loc swings in the hand, its neck turns a little less than it should.',evidence:'assumption'},
 {id:'scalp-bow',where:'Scalp.grasp',what:'How a loc bends that a hand turns is read from the direction of the 15 mm after its root hairs. From the moment the hand takes hold, the turning load on the root changes only by this bending, by the twist and by the pull.',why:'The force of such a hand on a slack loc is not known, but the shape of the loc is.',effect:'A loc that is bent sharply right at its root turns the root a bit too little.',evidence:'derived'},
 {id:'scalp-under',where:'Scalp.lift',what:'Which piece of skin now lies under a point is searched in at most 4 steps, until it changes by less than 0.01 mm.',why:'The movement is known for the places of the resting skin, not for the places where the skin has gone.',effect:'Below 0.05 mm where neighbouring places move by less than 60 % of their distance differently. Folded skin is not covered.',evidence:'derived'},
 {id:'scalp-back-home',where:'Scalp.blend',what:'A root that has come back to within 0.0001 mm counts as being home.',why:'An easing movement never ends in numbers.',effect:'None that can be seen.',evidence:'derived'},
 {id:'scalp-creep',where:'Scalp.step, choices.slow',what:'When no loc moves and the skin creeps back by less than 0.3 mm per second, its balance is worked out twice per second, and it goes there in a straight line.',why:'After a hard pull the skin needs about half a minute to sink back.',effect:'Up to half a second of creep may be drawn too early: less than 0.15 mm.',evidence:'derived'},
 {id:'scalp-snap',where:'Scalp.choose, Scalp.leftTo',what:'When a hand lets go of a loc that it has turned, skin and neck find one balance under the resting load of the loc. From then on, 1/30 s later, the loc moves its neck by itself. A loc that was pulled moves its neck all the time.',why:'Hairs under a hard pull are hundreds of times stiffer than the skin. Loc and skin would then creep towards each other instead of snapping back.',effect:'For 1/30 s after a turn the root does not feel how the loc is bent.',evidence:'derived'},
 {id:'scalp-away',where:'Neck.sleep, Scalp.listen',what:'A loc that comes to rest away from its place, on other locs or on the head, holds its neck where it is. It wakes when the push of its neck has changed by 0.0003 N or 0.001 N mm.',why:'What holds it there is friction and support from other locs, not a load that stays the same whatever the neck does.',effect:'While the skin creeps, the loc follows in steps of about 0.02 mm.',evidence:'derived'},
 {id:'scalp-turn-hand',where:'choices.twist',what:'A hand turns a loc like a stiff spring of 200 N mm per radian.',why:'The hand sets the angle, and a number is needed.',effect:'None on the balance: the loc stops within a degree of the hand at the loads in question.',evidence:'derived'},
 {id:'scalp-hair-window',where:'Scalp.hairWindow',what:'One window of skin serves all single hairs within 14 mm of its middle. Taking the next hair keeps the state of the skin and lets go of the hair before.',why:'Building a window takes a few tenths of a second.',effect:'None beyond the size of the skin cells, which are 1.4 mm wide in that part.',evidence:'derived'},
 {id:'scalp-tent',where:'Scalp.fine',what:'The small tent round a pulled hair is drawn as a point that falls off with the distance r as exp(-r / 0.9 mm). Its height comes from the law of the hair.',why:'The skin sheet cannot show it, and only its height was measured.',effect:'The outline of the tent in the picture is a guess. Forces do not use it.',evidence:'assumption'},
 {id:'scalp-cut-blade',where:'Scalp.cut',what:'Cutting a hair or a loc puts no load on the scalp. The force at the blade is worked out and told.',why:'A hand holds the hair while it is cut.',effect:'The short tug of blunt scissors is not shown.',evidence:'assumption'}
]

/** Rotation matrix of a turn.
 * @param {ArrayLike} q - unit quaternion w, x, y, z [none]
 * @param {Float64Array} M - receives nine numbers by rows [none]
 * @returns {Float64Array} M [none]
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
  * @param {number} options.density - density of the dry locs when they came to rest, which also says how much hair is in them [kg/m3]
  * @param {Function} options.drawn - drawn(h) -> {points, stride, steps, lengths, loose, generation, phaseOf, holes, hold}: hairs of a loc in the resting pose and how it holds them, see `rootsOf` in roots.js; `phaseOf` and `holes` see `recordsOf` [mm, none]
  * @param {(object|null)} options.ledger - diary of lost hairs, or null for an empty one [none]
  * @param {(Function|null)} options.stemOf - stemOf(h) -> length of the first piece of a loc that moves with its neck in the loc engine; root hairs end there. null when they end where they are drawn to end [mm]
  * @param {(Function|null)} options.borne - borne(h) -> what carries a loc at rest, as a force at every point of its line, 3 numbers each, or null for a loc of which nothing is known; left out without a loc engine [N]
  * @returns {Scalp} scalp at rest
  * @equation none, it puts the parts together
  * @source this folder
  * @limits scalp-one-loc
  */
 constructor({settings={},width=1,depth=1,seed=2026,day=0,gravity=9.81,density=1000*fixed.locDensity,drawn,ledger=null,stemOf=null,borne=null}){
  this.settings=checkSettings(settings).settings;this.width=width;this.depth=depth;this.seed=seed;this.day=day;this.restGravity=gravity;this.restDensity=this.dense=density;this.drawn=drawn
  this.ledger=ledger??createLedger();this.stemOf=stemOf;this.borne=borne
  /** Point of this head.
   * @param {number} u - side coordinate [rad]
   * @param {number} v - front to back coordinate [rad]
   * @param {number[]} out - receives x, y, z [mm]
   * @returns {number[]} out [mm]
   * @equation x width, 8 + (y - 8) depth, z
   * @source `surface` in lab/grid.js and the head factors of the simulator
   * @limits as `headPoint`
   */
  this.surface=(u,v,out)=>{headPoint(u,v,out);out[0]*=width;out[1]=8+(out[1]-8)*depth;return out}
  this.parts=null;this.boxes=null
  this.locs=new Map();this.plots=new Map();this.sites=new Map();this.ready=[];this.records=new Map();this.active=null
  this.moved=false;this.most=0;this.swept=0;this.part=0;this.span=choices.every;this.slow=false;this.rising=false;this.owed=0;this.solved=0;this.quiet=true
  this.events=[];this.poses=[];this.finger=null
  this.levels=[null,null];this.next=[null,null];this.last=[null,null]
  this.readings=this.blank()
  this.at=[0,0,0,0];this.spot=[0,0,0];this.slid=0
 }
 /** Numbers of a scalp at rest.
  * @returns {object} readings, see `tell` [N, mm, none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 blank(){
  return {kind:'none',loc:null,hair:null,pullN:0,handN:0,rootN:0,liftMm:0,slideMm:0,capMm:0,neckMm:0,turnDeg:0,hairs:0,pulling:0,topTenthShare:0,largestN:0,looseHairs:0,standingN:0,pressN:0,pressMm:0,gripMm:0,coilMm:0,stretchMm:0,slipMm:0,holdN:0,snapN:0,slipping:false,balanceN:0,failed:0,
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
   const map=headMap({surface,middle:headMiddle,reach:headReach,width,depth,boxes:this.boxes,deep:this.boxes&&blocksOf([{patch:true,patchBoxes:this.boxes}],settings)})
   const cap=new Cap({surface,slideTaper,settings,reach:wholeReach,middle:headMiddle})
   this.parts={map,cap,fresh:cap.snapshot()}
   // Further out than this no loc can touch the skin.
   this.far=(map.radius.reduce((a,b)=>max(a,b),0)+choices.above)**2 // not a limit: the place of the scalp that is furthest from the middle
  }
  return this.parts
 }

 // ---- Locs ----------------------------------------------------------------

 /** Learns which locs stand on this scalp. Everything is at rest after this.
  * @param {object[]} strands - guides of the loc engine: id, p, n, rest, line, radii, r, L [mm]
  * @param {object[]} plots - pieces of scalp with single hairs and no loc: id, box = middle and size in u and v [rad]
  * @param {(Function|null)} reach - reach(h) -> guide of what cuts have left of a loc, or h itself, see cuts.js; null when nothing was cut [mm]
  * @returns {undefined} fills locs and plots, forgets all movement
  * @equation resting load = load of the resting pose, head upright
  * @source carry.js
  * @limits none
  */
 plant(strands,plots=[],reach=null){
  this.locs.clear();this.plots=new Map(plots.map(plot=>[plot.id,plot]));this.sites.clear();this.born=null
  this.still0()
  // Only the drawn pieces of scalp are there in the view with two locs.
  const boxes=strands[0]?.patch&&strands[0].patchBoxes?.length?strands[0].patchBoxes.map(box=>box.slice()):null,same=JSON.stringify(boxes)===JSON.stringify(this.boxes)
  if(this.parts&&!same)this.parts=null
  if(this.parts)this.parts.cap.restore(this.parts.fresh)
  this.boxes=boxes
  // A place made for a loc fits only that loc in that shape. Bare skin fits every case on this head. The roots of a loc are the same before and after a cut.
  const slots=new Set([...strands.map(wholeOf),...plots])
  for(const [id,{slot}] of this.records)if(!slots.has(slot))this.records.delete(id)
  for(const h of strands)this.locs.set(h.id,{id:h.id,root:h.p,normal:h.n,origin:h.p,strand:h,rest:null,uv:null,shift:[0,0,0],turn:[1,0,0,0],matrix:Float64Array.of(1,0,0,0,1,0,0,0,1),from:null,to:null,moved:false,stays:null,held:null})
  // What is left of a loc finds its rest on the roots of the whole one, so all of them have to be here first.
  if(reach)for(const loc of this.locs.values())loc.strand=reach(loc.strand)
  const here=new Set([...this.locs.values()].map(loc=>loc.strand))
  this.ready=this.ready.filter(({kind,strand,feed})=>kind==='hair'||same&&here.has(strand)&&strand.feed===feed)
 }
 /** Numbers of a scalp that nobody has touched yet.
  * @returns {undefined} no active place, no movement, no time owed
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 still0(){
  this.swept+=Math.sqrt(choices.unknown)
  this.active=null;this.moved=false;this.most=0;this.part=0;this.span=choices.every;this.slow=false;this.rising=false;this.owed=0;this.quiet=true;this.poses=[];this.finger=null;this.kept=null
  this.levels=[null,null];this.next=[null,null];this.last=[null,null];this.readings=this.blank();this.slid=0
 }
 /** Puts skin, roots and the gliding scalp back to rest at once. Lost hairs stay lost, and built places wait for another use.
  * @returns {undefined} forgets all movement
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 rest(){
  for(const place of this.sites.values())this.shelve(place)
  this.sites.clear();this.still0()
  if(this.parts)this.parts.cap.restore(this.parts.fresh)
  for(const loc of this.locs.values()){loc.shift=[0,0,0];loc.turn=[1,0,0,0];turnMatrix(loc.turn,loc.matrix);loc.from=loc.to=null;loc.moved=false;loc.now=loc.before=loc.stays=loc.held=null}
 }
 /** Takes over from an older scalp what does not depend on its history: the map of the head, windows of skin, roots.
  * @param {Scalp} old - scalp of the case before [none]
  * @returns {boolean} true when it is the same head with the same skin
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 inherit(old){
  if(old.width!==this.width||old.depth!==this.depth||JSON.stringify(old.settings)!==JSON.stringify(this.settings))return false
  for(const place of old.sites.values())old.shelve(place)
  old.sites.clear()
  this.ready=old.ready;this.parts=old.parts;this.boxes=old.boxes;this.far=old.far
  // Roots also depend on the seed and the day, and a place made for a loc on its resting weight.
  const sameRoots=old.seed===this.seed&&old.day===this.day
  if(sameRoots)this.records=old.records
  if(!sameRoots||old.restGravity!==this.restGravity||old.restDensity!==this.restDensity)this.ready=this.ready.filter(place=>place.kind==='hair')
  return true
 }
 /** Works out the resting load of all locs, once.
  * @returns {undefined} fills rest and uv of every loc
  * @equation see `restOf`
  * @source carry.js
  * @limits none
  */
 weigh(){
  const {map}=this.built
  for(const loc of this.locs.values()){
   if(loc.rest)continue
   const uv=[0,0];map.placeOf(loc.root,uv);loc.uv=uv
   loc.rest=this.restOf(loc.strand,loc.origin)
  }
 }
 /** Load of one loc on its root.
  * @param {object} loc - entry of `locs` [none]
  * @param {number[][]} line - its points now [mm]
  * @param {number[]} gravity - weight per mass in head axes [m/s2]
  * @param {number} density - density of the dry loc [kg/m3]
  * @param {(Float64Array|null)} speeding - acceleration of its points in head axes [mm/s2]
  * @param {number} held - number of its point in a hand, 0 for none [none]
  * @param {number[]} shift - movement of the middle of its neck since rest [mm]
  * @returns {object} {force, moment, weightN, resting} about the middle of its neck, where that is now [N, N mm]
  * @equation see `locLoad`; a loc that nobody holds keeps the difference between that and `restOf` in every pose
  * @source carry.js
  * @limits carry-touch, carry-other-locs
  */
 loadOf(loc,line,gravity,density,speeding,held=0,shift=loc.shift){
  const h=loc.strand,radii=h.radii??h.line.map(()=>h.r),neck=loc.origin.map((x,k)=>x+shift[k]) // not a limit: guides of old cases have one radius
  const load=locLoad({line,radii,neck,gravity,density:wetDensity(this.settings.wetness,density/1000),speeding,map:this.built.map,held,own:ownWeight(h,this.settings),ends:h.ends}),more=held?null:loc.rest?.more
  if(more)for(let k=0;k<3;k++){load.force[k]+=more.force[k];load.moment[k]+=more.moment[k]}
  return load
 }
 /** Load of a loc on its root while it lies at rest: its weight, less what the head and the locs beside it carry.
  * @param {object} h - guide of the loc [mm]
  * @param {number[]} origin - middle of its neck at rest [mm]
  * @returns {object} {force, moment, weightN, resting} as from `loadOf`; known: is it known what carries it [none]; more: {force, moment} by which that one is wrong for this loc at rest, null where nothing is known [N, N mm]
  * @equation F = weight + sum f, M = sum (x - origin) x (weight + f), f = force that carries the loc at every joint; without these forces the result of `loadOf`
  * @source `layBed` in bed.js
  * @limits bed-fit, carry-touch, carry-other-locs
  */
 restOf(h,origin){
  const gravity=[0,0,-this.restGravity],guess=this.loadOf({strand:h,origin},h.rest,gravity,this.restDensity,null,0,[0,0,0]),f=this.borne?.(h)
  if(!f)return {...guess,known:false,more:null}
  const {force,moment,weightN}=locLoad({line:h.rest,radii:h.radii??h.line.map(()=>h.r),neck:origin,gravity,density:wetDensity(this.settings.wetness,this.restDensity/1000),own:ownWeight(h,this.settings),ends:h.ends}) // not a limit: guides of old cases have one radius
  let resting=0
  h.rest.forEach((p,j)=>{
   const x=p[0]-origin[0],y=p[1]-origin[1],z=p[2]-origin[2],u=f[3*j],v=f[3*j+1],w=f[3*j+2]
   if(u||v||w)resting++
   force[0]+=u;force[1]+=v;force[2]+=w;moment[0]+=y*w-z*v;moment[1]+=z*u-x*w;moment[2]+=x*v-y*u
  })
  return {force,moment,weightN,resting,known:true,more:{force:force.map((x,k)=>x-guess.force[k]),moment:moment.map((x,k)=>x-guess.moment[k])}}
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
  return {surface,tissueAt,slideTaper,settings,center,middle:headMiddle,reach:wholeReach}
 }
 /** The place under the hand, built when the hand comes to it for the first time.
  * @param {object} hand - what the hand does, see `step` [none]
  * @returns {object} {key, kind, site, ...} entry of `sites`
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-old-places, scalp-hair-window
  */
 placeUnder(hand){
  const kind=hand.kind==='twist'?'loc':hand.kind
  let key=kind+':'+hand.id
  if(kind==='press'){
   // A finger stays in its window as long as the pressed place is near the middle.
   const now=this.sites.get(this.active)
   if(now?.kind==='press'&&this.apart(now.center,hand.at)<10)key=this.active
   if(key!==this.active)key='press:'+hand.at.map(x=>x.toFixed(4)).join()
  }
  const root=kind==='hair'?this.hairRoot(hand):null
  if(root)key=this.hairWindow(root.uv)
  if(this.active!==key)this.leave()
  let place=this.sites.get(key)
  if(!place){
   place=kind==='press'?{kind,key,center:hand.at.slice(),site:new Site(this.frame(hand.at))}:this.takeReady(key)
   this.sites.set(key,place)
   if(kind==='loc')this.enter(place)
  }
  if(root&&!(place.id===hand.id&&place.site.hair?.alive&&place.site.hair.held)){
   Object.assign(place,{id:hand.id,owner:hand.owner,serial:hand.serial,pore:hand.pore.slice(),root})
   place.site.tieHair(root)
  }
  if(this.active!==key){
   place.site.sheet.cap=this.built.cap;place.site.sheet.evaluate();place.owed=0
   this.active=key;this.window(place)
  }
  return place
 }
 /** Puts a loc into the place that was made for it, as it lies and with the hairs that it still has.
  * @param {object} place - entry of `sites` for a loc, at rest [none]
  * @returns {undefined} changes the place and the entry of the loc
  * @equation the neck goes on from where it lies at this moment: the gliding scalp has carried it along, and the way to the last balance may not be walked to its end yet
  * @source this file
  * @limits scalp-away
  */
 enter(place){
  this.seat(place);this.thin(place)
  const loc=this.locs.get(place.id)
  if(loc.stays){place.site.put(loc.shift,loc.turn);loc.stays=null}
  // Its hairs hang in it as the last hand has left them.
  if(loc.held){place.site.bundle.ties.relax(loc.held);loc.held=null}
 }
 /** Distance between two places of the resting scalp.
  * @param {number[]} a - one place, u and v [rad]
  * @param {number[]} b - the other [rad]
  * @returns {number} straight distance [mm]
  * @equation |P(a) - P(b)|
  * @source geometry
  * @limits none
  */
 apart(a,b){
  const p=this.surface(a[0],a[1],[0,0,0]),q=this.surface(b[0],b[1],[0,0,0])
  return hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
 }
 /** Name of the window of skin that serves a single hair.
  * @param {number[]} uv - place of its pore [rad]
  * @returns {string} key of a window that is there or prepared, or of a new one round this pore [none]
  * @equation the nearest window whose middle lies within `choices.share`
  * @source this file
  * @limits scalp-hair-window
  */
 hairWindow(uv){
  let key='skin:'+uv.map(x=>x.toFixed(5)).join(),best=choices.share
  for(const place of [...this.sites.values(),...this.ready])if(place.kind==='hair'){
   const far=this.apart(place.center,uv)
   if(far<best){best=far;key=place.key}
  }
  return key
 }
 /** Takes a prepared place, or builds it now.
  * @param {string} key - 'loc:' and the name of a loc, or the result of `hairWindow` [none]
  * @returns {object} entry {kind, key, center, site, ...} at rest, see `buildLoc`; no single hair is tied to it yet
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 takeReady(key){
  const at=this.ready.findIndex(place=>place.key===key),known=at>=0?this.ready.splice(at,1)[0]:null
  if(known?.site&&(known.kind==='hair'||known.feed===known.strand.feed))return known
  let place
  if(key.startsWith('loc:'))place=this.buildLoc(key.slice(4))
  else{const center=key.slice(5).split(',').map(Number);place={kind:'hair',center,site:new Site(this.frame(center))}}
  // A window that a file names without its skin is built again when it is needed.
  if(known?.give)place.site.give=known.give
  place.key=key;place.fresh=place.site.snapshot()
  if(place.kind==='loc'){
   const {strand}=this.locs.get(place.id)
   if(place.strand!==strand){this.fit(place,strand);place.site.restore(place.fresh)}
  }
  return place
 }
 /** Gives the place of a loc to what a cut has left of it. Skin and root hairs stay as they are, only the load and the place of rest change.
  * @param {object} place - its place, made for the whole loc or for what an earlier cut had left [none]
  * @param {object} h - guide of the part that is left, result of `sectionOf` in cut.js [mm]
  * @returns {undefined} changes strand, feed, load, origin and fresh of the place, and what its skin and its neck are counted from
  * @equation see `reseat` in site.js
  * @source cut.js, site.js
  * @limits cut-skin, site-tilt
  */
 fit(place,h){
  const {neck}=h,origin=place.roots.neck.map((x,k)=>x+neck.shift[k]),load=this.restOf(h,origin)
  place.fresh=place.site.reseat(neck,load,place.fresh)
  Object.assign(place,{strand:h,feed:h.feed,load,origin})
 }
 /** Puts a place aside at rest, for another use.
  * @param {object} place - entry of `sites` [none]
  * @returns {undefined} fills ready
  * @equation none, bookkeeping
  * @source this file
  * @limits none; places under a fingertip are dropped
  */
 shelve(place){
  if(!place.fresh)return
  const {site}=place
  site.sheet.cap=null
  if(place.kind==='hair'){site.untieHair();place.id=place.owner=place.serial=place.pore=place.root=null}
  site.regain();site.restore(place.fresh);place.owed=0
  // Nothing of the hand that held it last stays, or the next hand would start from where that one was.
  place.took=place.carried=place.pulled=place.known=null;place.full=false
  place.lead=place.asked=place.calls=place.snap=place.home=false;place.sleeps=place.neck=null
  this.ready.push(place)
  const alike=this.ready.filter(other=>other.kind===place.kind)
  if(alike.length>choices.stock)this.ready.splice(this.ready.indexOf(alike[0]),1)
 }
 /** From now on a loc is counted about the middle of its neck, where its own place has it.
  * @param {object} place - entry of `sites` for a loc [none]
  * @returns {undefined} changes origin, resting load, shift, from and to of the loc
  * @equation o' + s' + M (p - o') = o + s + M (p - o) for every p, so s' = s + (M - 1)(o' - o)
  * @source geometry
  * @limits none
  */
 seat(place){
  const loc=this.locs.get(place.id),r=place.origin.map((x,k)=>x-loc.origin[k]),M=new Float64Array(9)
  for(const at of new Set([loc.from,loc.to,loc]))if(at){
   turnMatrix(at.turn,M)
   at.shift=at.shift.map((x,k)=>x+M[3*k]*r[0]+M[3*k+1]*r[1]+M[3*k+2]*r[2]-r[k])
  }
  loc.origin=place.origin;loc.rest=place.load
 }
 /** Takes the hairs that the diary knows as lost out of the place of a loc.
  * @param {object} place - entry of `sites`, at rest [none]
  * @returns {undefined} changes the bundle of the place
  * @equation none, bookkeeping
  * @source ledger.js
  * @limits a hair that has grown again in a lost place does not hold the loc
  */
 thin(place){
  const {roots,site,id}=place
  for(let i=0;i<roots.count;i++)if(site.bundle.alive[i]&&this.ledger.eventsOf(this.nameOf(id,roots.serial[i]),this.day).length)site.bundle.drop(i)
 }
 /** Prepares a window of skin before a hand comes, so that the first pull does not wait for it.
  * @param {(number[]|null)} uv - middle of the window, or null for the root of the loc `owner` [rad]
  * @param {(string|null)} owner - loc or plot whose hairs will be pulled there, to work out its roots as well; null for the skin alone [none]
  * @returns {boolean} true when something was built
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-hair-window
  */
 prepare(uv,owner=null){
  this.weigh()
  const roots=owner!==null&&!this.records.has(owner)
  if(roots)this.learn(owner)
  const key=this.hairWindow(uv??this.locs.get(owner).uv)
  if(this.sites.has(key)||this.ready.some(place=>place.key===key))return roots
  const place=this.takeReady(key)
  this.gridOf(place)
  place.site.give=place.site.giveAt(hairTies(place.center,this.surface))
  this.ready.push(place)
  return true
 }
 /** Prepares the place of a loc before a hand comes.
  * @param {string} id - name of the loc [none]
  * @returns {boolean} true when something was built; a call that returns false costs nothing
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 prepareLoc(id){
  const key='loc:'+id
  if(!this.locs.has(id)||this.sites.has(key)||this.ready.some(place=>place.key===key))return false
  this.weigh()
  if(!this.records.has(id)){this.learn(id);return true}
  const place=this.takeReady(key)
  this.gridOf(place);this.ready.push(place)
  return true
 }
 /** Roots of a loc, as if no hair had ever been lost and nothing had ever been cut off.
  * @param {object} h - guide of the loc [none]
  * @returns {object} result of `rootsOf`, with `id`
  * @equation none, bookkeeping
  * @source roots.js, follicle.js
  * @limits roots-drawn-length, roots-caught, roots-within
  */
 rootsUnder(h){
  const whole=wholeOf(h),{points,stride,steps,lengths,loose,generation=null,phaseOf=null,holes=null,hold=null}=this.drawn(whole),records=this.recordsOf(whole,lengths.length,phaseOf,holes) // not a limit: null means that nobody counts them, see recordsOf
  return {id:h.id,...rootsOf({points,stride,steps,lengths,loose,records,generation,hold,placeOf:this.built.map.placeOf,line:whole.rest,within:this.stemOf?.(whole)??Infinity})} // not a limit: without a loc engine the hairs end where they are drawn to end
 }
 /** What a name of the scalp stands for, as far as its roots go.
  * @param {string} owner - name of a loc or of a plot [none]
  * @returns {(object|undefined)} guide of the whole loc, or the plot: id and box [none, rad]; undefined when nothing has that name
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 slotOf(owner){
  const loc=this.locs.get(owner)
  return loc?wholeOf(loc.strand):this.plots.get(owner)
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
 /** The piece of a loc in which its root hairs end. It is stiff and moves with the neck.
  * @param {object} h - guide of the whole loc [mm]
  * @param {object} roots - its roots, result of `rootsUnder` [as named there]
  * @returns {object} {topArc: where it ends along the loc [mm]; top: that place at rest [mm]; bar: {from, to, radius}, both ends from the middle of the neck, and how thick the loc is there [mm]; middle: mean of the pores, u and v [rad]}
  * @equation from where 5 % of the root hairs have joined to where 95 % have
  * @source roots.js
  * @limits scalp-hand-place
  */
 pieceOf(h,roots){
  const topArc=reachOf(h.rest,roots.end,choices.reach),top=pointAt(h.rest,topArc)
  /** A place as seen from the middle of the neck.
   * @param {number[]} x - the place [mm]
   * @returns {number[]} vector from the neck to it [mm]
   * @equation x - neck
   * @source geometry
   * @limits none
   */
  const measured=x=>x.map((v,k)=>v-roots.neck[k])
  const radius=h.radii?.[Math.round(topArc*(h.line.length-1)/h.L)]??h.r // not a limit: guides of old cases have one radius
  const middle=[0,1].map(a=>{let sum=0;for(let i=0;i<roots.count;i++)sum+=roots.uv[2*i+a];return sum/roots.count})
  return {topArc,top,bar:{from:measured(pointAt(h.rest,reachOf(h.rest,roots.end,1-choices.reach))),to:measured(top),radius},middle}
 }
 /** What a loc stands on when its skin does not move: the middle of its neck and its root hairs.
  * @param {object} h - guide of the loc [mm]
  * @returns {object} {neck: middle of the neck at rest [mm], load: what hangs on it at rest, see `restOf` [N, N mm], bundle(load): its root hairs when a load {force [N], moment [N mm]} hangs on them, result of `createBundle`, map: the head, result of `headMap` [mm]}
  * @equation the same hairs, ties and directions as in `buildLoc`, without the sheet of skin
  * @source roots.js, bundle.js
  * @limits cut-skin
  */
 standOf(h){
  const whole=wholeOf(h),roots=this.rootsUnder(h),{neck}=roots,{bar,middle:[u,v]}=this.pieceOf(whole,roots),axis=bar.to.map((x,k)=>x-bar.from[k])
  const s=.01,[p,a,b]=[[u,v],[u+s,v],[u,v+s]].map(([x,y])=>this.surface(x,y,[0,0,0])),x=a.map((t,k)=>t-p[k]),y=b.map((t,k)=>t-p[k]),out=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]],{settings}=this
  /** Root hairs under a load.
   * @param {object} load - {force [N], moment [N mm]} that hangs on the neck in the drawn pose [see there]
   * @returns {object} result of `createBundle` [as named there]
   * @equation none, it only passes things on
   * @source bundle.js
   * @limits none
   */
  const bundle=load=>bundleOf({roots,neck,load,settings,axis,out}).bundle
  return {neck,load:this.restOf(whole,neck),bundle,map:this.built.map}
 }
 /** Prepares the place under a loc: a window of skin and all its root hairs.
  * @param {string} id - name of the loc [none]
  * @returns {object} entry {kind, id, strand, feed, center, site, roots, top, topArc, load, origin} for the whole loc: strand and feed = what it was made for; load = resting load about the middle of the neck, which lies at origin
  * @equation the pull takes hold where 95 % of the root hairs have joined
  * @source roots.js, site.js
  * @limits scalp-hand-place
  */
 buildLoc(id){
  const h=wholeOf(this.locs.get(id).strand),roots=this.rootsUnder(h)
  if(!roots.count)throw RangeError('No hair of '+id+' holds it to the scalp')
  const {topArc,top,bar,middle}=this.pieceOf(h,roots)
  const load=this.restOf(h,roots.neck)
  return {kind:'loc',id,strand:h,feed:h.feed,center:middle,site:new Site({...this.frame(middle),loc:{roots,neck:roots.neck,load,bar}}),roots,top,topArc,load,origin:roots.neck}
 }
 /** Root records of a loc or of a plot, worked out once.
  * @param {object} slot - guide of the loc, or the plot: id and box [none, rad]
  * @param {number} count - number of its hairs [none]
  * @param {(Function|null)} phaseOf - phase of a hair on a day, or null for the draw of follicle.js [none]
  * @param {(Function|null)} holes - ({day, phaseOf}) gives the records themselves where the holes belong to the head, see `holeRecords`; null in cases where the simulator has a fixed number of hairs for a loc [none]
  * @returns {object} result of `rootRecords` or `holeRecords`
  * @equation none, bookkeeping
  * @source follicle.js
  * @limits none
  */
 recordsOf(slot,count,phaseOf=null,holes=null){
  const known=this.records.get(slot.id)
  if(known)return known.records
  const {settings,width,depth,seed,day}=this,records=holes?holes({day,phaseOf}):rootRecords({slot,count,settings,width,depth,seed,day,phaseOf})
  if(records.count!==count)throw RangeError(slot.id+' has '+records.count+' holes, but '+count+' hairs are drawn')
  this.records.set(slot.id,{slot,records})
  return records
 }
 /** Everything the law of one single hair needs.
  * @param {object} hand - the hair and where it is held
  * @param {string} hand.owner - loc or plot on which it stands [none]
  * @param {number} hand.serial - its number there [none]
  * @param {number[]} hand.pore - its pore at rest [mm]
  * @param {number[]} hand.end - the held point when the hand took hold [mm]
  * @param {number} hand.contour - length of hair between them [mm]
  * @returns {object} {uv, end, contour, generation} and everything in `rootKeys` [rad, mm, none, um]
  * @equation none, bookkeeping
  * @source roots.js, follicle.js
  * @limits none
  */
 hairRoot({owner,serial,pore,end,contour}){
  const {records,generation}=this.learn(owner),uv=[0,0],root={uv,end:end.slice(),contour,generation:generation?.[serial]??0} // not a limit: without growth cycles every hair is the first of its pore
  this.built.map.placeOf(pore,uv)
  for(const key of rootKeys)root[key]=records[key][serial]
  return root
 }
 /** Roots of all hairs of a loc or plot, worked out when they are first asked for.
  * @param {string} owner - name of the loc or plot [none]
  * @returns {object} {records, generation}: result of `rootRecords`; number of every hair in its pore, or null when nobody counts them [none]
  * @equation none, bookkeeping
  * @source follicle.js, and the hairs that the options of this scalp draw
  * @limits none
  */
 learn(owner){
  const slot=this.slotOf(owner)
  if(!slot)throw RangeError('No such place on the scalp: '+owner)
  if(this.born?.owner!==owner){
   const {lengths,generation=null,phaseOf=null,holes=null}=this.drawn(slot) // not a limit: null means that nobody counts them, see recordsOf
   this.born={owner,generation,records:this.recordsOf(slot,lengths.length,phaseOf,holes)}
  }
  return this.born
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
  place.site.sheet.cap=null;place.site.sheet.evaluate();place.site.follow()
  place.owed=0
  if(place.kind==='loc'){const {uv}=this.locs.get(place.id),at=this.built.cap.slide(uv[0],uv[1],[0,0,0]);place.glide={from:at,to:at.slice()}}
  this.room(place)
 }
 /** Forgets places until there is room again. The place that was left first is forgotten first. One whose loc moves or lies elsewhere stays as long as there are others.
  * @param {object} place - the one that has to stay: its loc has yet to swing home [none]
  * @returns {undefined} changes sites
  * @equation at most `choices.places` at the same time
  * @source this file
  * @limits scalp-old-places
  */
 room(place){
  while(this.sites.size>choices.places){
   const old=[...this.sites.values()].filter(one=>one!==place&&one.key!==this.active)
   if(!old.length)break
   this.drop((old.find(one=>!one.lead)??old[0]).key) // not a limit: the first of those that still move
  }
 }
 /** Forgets how a place has moved. When its loc does not lie at home, the neck stays as it is and only glides along with the scalp. How far the loc has let out its hairs is kept.
  * @param {string} key - its name [none]
  * @returns {undefined} changes sites and ready, and stays and held of the loc
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-old-places
  */
 drop(key){
  const place=this.sites.get(key),hold=place.site.bundle?.hold
  if(hold)this.locs.get(place.id).held=hold.snapshot()
  if(place.lead){
   const loc=this.locs.get(place.id),{uv,shift,turn}=loc
   loc.stays={shift:shift.slice(),turn:turn.slice(),glide:this.built.cap.slide(uv[0],uv[1],[0,0,0])}
  }
  this.shelve(place);this.sites.delete(key)
 }
 /** Opens the hand at a place.
  * @param {object} place - entry of `sites` [none]
  * @returns {undefined} no leash, no twist, no fingertip and no clamp any more; the neck of a loc that was turned first snaps back
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-snap
  */
 free(place){
  const {site}=place
  place.took=null;place.carried=null;place.pulled=null;place.known=null;place.full=false
  if(site.body?.leash)place.snap=true
  if(site.bundle){site.hold(null);site.reins=null;site.body.twist=null;site.body.bow=null}
  if(site.hair)site.hair.held=false
  site.sheet.tip=null
 }

 // ---- What the hand does --------------------------------------------------

 /** A hand turns a loc, or pulls one that does not lead its neck: a loc without a part that bends, or a scalp without the loc engine.
  * @param {object} place - entry of `sites` [none]
  * @param {object} hand - what the hand does [see below]
  * @param {string} hand.id - name of the loc [none]
  * @param {number} hand.index - number of the point of the guide in the hand [none]
  * @param {(number[]|null)} hand.target - place of the hand, or null when it only turns the loc [mm]
  * @param {number} hand.angle - turn of the loc about itself [rad]
  * @param {boolean} hand.noSlip - true for a clamp that never slips [none]
  * @param {(object|null)} hand.rope - {length, give, limitN} of the hairs between hand and loc when the hand holds only them: distance that they span without a pull [mm], how much longer they get [mm/N], pull at which one of them gives [N]; null for a hand on the loc itself
  * @param {number} hand.stem - number of the last point of the guide that moves with the neck as one body in the loc engine [none]
  * @param {object} now - guide of the loc now [mm]
  * @param {number[]} g - weight per mass in head axes [m/s2]
  * @returns {object} {way, share, maxN} of the pull for the readings; way null when nothing is pulled
  * @equation free length = length along the loc from the hair ends to the hand, plus the rope; 1 / stiffness = free length of the loc / (100 locPull) + give; on the stiff piece, up to the hair ends or the end of the stem, the hand holds the neck itself, at the place where the fingers are
  * @source carry.js for the way round the head; locPull is an assumption
  * @limits scalp-hand-place, scalp-loc-thin, scalp-turn-hand, carry-way
  */
 holdLoc(place,{id,index=0,target=null,angle=0,noSlip=false,rope=null,stem=0},now,g){
  const {site,roots,topArc}=place,h=wholeOf(this.locs.get(id).strand),{settings}=this,{body}=site,{map}=this.built
  let way=null,out={way,share:1,maxN:0}
  if(target){
   const free=index*h.L/(h.line.length-1)-topArc,low=free<0||index<=stem,j=min(h.rest.length-2,floor(index)),near=[0,0,0] // not a limit: the last piece ends at the tip
   const top=low?h.rest[j].map((x,a)=>x+(index-j)*(h.rest[j+1][a]-x)):place.top,local=top.map((x,a)=>x-roots.neck[a])
   site.sheet.bodyShift(0,local,near)
   way=pullWay(near.map((x,a)=>x+top[a]),target,map,h.r,settings.locFriction)
   const stiffness=way.share/(max(low?0:free,10)/(100*settings.locPull)+(rope?.give??0)),maxN=(noSlip?Infinity:min(settings.gripLimit,rope?.limitN??Infinity))*way.share // not a limit: a held piece shorter than 10 mm is as stiff as 10 mm of loc; a hand that holds the loc itself has no hair in between
   site.hold({local,point:way.first,length:(low?0:free)-way.beyond+(rope?.length??0),stiffness,maxN,firm:low}) // not a limit: a hand on the neck has no loc between itself and the neck; a hand on the loc has no hair in between
   out={way,share:way.share,maxN}
   // What lies beyond a hand on the neck hangs free, so it does not bend like a bow.
   if(low)body.bow=place.took=null;else this.grasp(place,now,index,g)
  }else{site.hold(null);body.bow=null;place.took=null}
  if(angle){
   body.twist={angle,stiffness:choices.twist}
   if(body.bow)body.bow.turn=turnAfter(body.bow.turn,[Math.cos(angle/2),...body.lay.axis.map(x=>x*Math.sin(angle/2))])
  }else body.twist=null
  return out
 }
 /** Lets a held loc bend like a bow between its root and the hand.
  * @param {object} place - entry of `sites` [none]
  * @param {object} h - guide of the loc now [mm]
  * @param {number} index - number of the point in the hand [none]
  * @param {number[]} g - weight per mass in head axes [m/s2]
  * @returns {undefined} fills took of the place, once, and bow of its neck
  * @equation bow moment = K (turn of the loc beyond its root hairs - turn of the neck), both since the hand took hold; K = 2 B / l, B from `locStiffness`, or from the hairs of the loc half way along l (`ownStiffness`), times the slider of the case, l = length of the piece whose direction is read
  * @source a beam of length l that carries one moment all along turns its chord by M l / (2 B) against its end (established)
  * @limits scalp-bow, carry-soft-loc
  */
 grasp(place,h,index,g){
  const {site,roots,topArc}=place,{body}=site,loc=this.locs.get(place.id),step=h.L/(h.line.length-1)
  const long=place.took?.long??max(5,min(choices.bow,index*step-topArc)) // not a limit: a hand right at the root bends the 5 mm next to it
  const a=pointAt(h.line,topArc),way=pointAt(h.line,topArc+long).map((x,k)=>x-a[k]),size=hypot(...way)
  for(let k=0;k<3;k++)way[k]/=size
  if(!place.took){
   loc.before??=this.loadOf(loc,h.line,g,this.dense,null) // not a limit: the first touch counts
   place.took={point:h.line[min(h.line.length-1,Math.round(index))].slice(),moment:loc.before.moment.slice(),turn:Array.from(body.turn),way,long} // not a limit: the hand cannot hold a point behind the tip
  }
  const own=ownStiffness(h,this.settings),stiff=own?own(min(h.line.length-1,Math.round((topArc+long/2)/step))):locStiffness({radius:h.r,square:hairSquare(this.settings),density:this.restDensity/1000},this.settings) // not a limit: the number of the nearest joint
  body.bow={stiffness:2*this.firm*stiff/long,turn:turnAfter(turnBetween(place.took.way,way),place.took.turn)}
 }
 /** Load on the root of a loc that a hand holds.
  * @param {object} place - entry of `sites` [none]
  * @param {object} loc - entry of `locs` [none]
  * @param {object} h - guide of the loc now [mm]
  * @param {object} load - its load if no hand were there, result of `loadOf` [N, N mm]
  * @param {object} hand - what the hand does
  * @param {number} hand.index - number of the point of the guide in the hand [none]
  * @param {number[]} hand.target - place of the hand [mm]
  * @param {(object|null)} hand.rope - hairs between hand and loc, or null, see `holdLoc` [mm, N]
  * @param {number[]} g - weight per mass in head axes [m/s2]
  * @param {(Float64Array|null)} speed - acceleration of its points in head axes [mm/s2]
  * @returns {object} {force, moment} [N, N mm]; sets carried of the place: the weight that the hand has taken over [N]
  * @equation force = mix of the free loc and the held loc, share of the held one = way of the hand (or, when it holds only a hair, of the loc) since it took hold / `choices.takeOver`; moment = the one at the moment of taking hold, what changes it since then is in the bow. A hand on the neck itself takes nothing over: the whole loc hangs from the neck, and the leash carries it
  * @source assumption
  * @limits scalp-take-over, scalp-bow, scalp-neck-swing
  */
 takeOver(place,loc,h,load,{index=0,target,rope=null},g,speed){
  if(!place.took){
   place.carried=[0,0,0]
   return {force:load.force,moment:this.loadOf(loc,h.line,g,this.dense,null).moment}
  }
  const {point,moment}=place.took,held=this.loadOf(loc,h.line,g,this.dense,speed,Math.round(index)),at=rope?h.line[min(h.line.length-1,Math.round(index))]:target,way=hypot(at[0]-point[0],at[1]-point[1],at[2]-point[2]),share=min(1,way/choices.takeOver) // not a limit: the hand cannot hold a point behind the tip
  place.carried=held.force.map((x,k)=>share*(load.force[k]-x))
  return {force:load.force.map((x,k)=>x-place.carried[k]),moment}
 }
 /** Weight that a hand takes from the root of a loc when it holds the loc at one point.
  * @param {object} world - the case, see `step`
  * @param {object[]} world.strands - guides now [mm]
  * @param {object} world.head - {position, quaternion} of the head in the room [mm, none]
  * @param {number} world.gravity - weight per mass [m/s2]
  * @param {number} world.density - density of the dry locs now [kg/m3]
  * @param {string} id - name of the loc [none]
  * @param {number} index - number of the point of the guide [none]
  * @returns {number} force [N]
  * @equation |load of the free loc - load of the held loc|
  * @source `locLoad` in carry.js
  * @limits without the push that a swinging loc gives
  */
 lifts({strands,head,gravity,density=this.restDensity},id,index){
  const loc=this.locs.get(id),{line}=strands.find(h=>h.id===id),[x,y,z,w]=head.quaternion,R=turnMatrix([w,x,y,z],new Float64Array(9)),g=[-gravity*R[6],-gravity*R[7],-gravity*R[8]]
  const free=this.loadOf(loc,line,g,density,null),held=this.loadOf(loc,line,g,density,null,Math.round(index))
  return hypot(...free.force.map((v,k)=>v-held.force[k]))
 }
 /** A clamp holds one single hair.
  * @param {object} place - entry of `sites` [none]
  * @param {object} hand - the grip
  * @param {number[]} hand.target - its place [mm]
  * @param {number} hand.contour - hair length between pore and grip [mm]
  * @returns {object} {way} for the readings
  * @equation see `tieHair` and `moveHair` in site.js
  * @source site.js
  * @limits site-one-hair, site-hand-hair
  */
 holdHair(place,{target,contour}){
  const {site,pore,root}=place,shift=[0,0,0]
  site.sheet.shift(...root.uv,shift)
  const way=pullWay(pore.map((x,a)=>x+shift[a]),target,this.built.map,.05,this.settings.locFriction)
  const left=contour-way.beyond
  if(abs(left-site.hair.contour)>1e-9)site.gripHair(max(left,.5)) // not a limit: a hair cannot be gripped inside the skin
  site.moveHair(way.first)
  return {way}
 }
 /** A fingertip presses on the skin and may drag it.
  * @param {object} place - entry of `sites` [none]
  * @param {object} hand - the fingertip
  * @param {number[]} hand.at - pressed place on the resting head, u and v [rad]
  * @param {number} hand.forceN - wanted push [N]
  * @param {number} hand.width - width of the tip; without one that of the settings [mm]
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
  * @param {object} world - {strands, head: {position, quaternion}, gravity, density, firm, calm, hand}: guides now [mm]; head in the room [mm, none]; weight [m/s2]; density of the dry locs now [kg/m3]; firm = factor of the slider for the stiffness of the locs, see `firmness` in rods.js [ratio]; calm = true when no loc moves; hand = null or one of {kind: 'loc', id, index, target, rope, stem, led, answer}, see `holdLoc`; led = true when the loc leads its neck in the hand, answer = how it answers then, see `answer` in rods.js; {kind: 'twist', id, angle, index, target}, {kind: 'hair', id, owner, serial, pore, end, contour, target}, {kind: 'press', at, forceN, width} [mm, rad, N]
  * @returns {boolean} true when any root or the skin has moved since the last step
  * @equation a balance every third step, straight lines in between; at every step while the pull of a hand changes quickly; every `choices.rest` steps while no loc moves and the skin only creeps back
  * @source this file
  * @limits scalp-every, scalp-hurry, scalp-creep
  */
 step(world){
  const {every,rest,tick}=choices,{hand}=world,busy=!world.calm||!!hand,hurried=!!hand?.led&&this.hurries(hand)
  // The long pace ends at once when anything moves again, the usual one when the pull of a hand jumps.
  if(this.part>0&&(hurried||busy&&this.span>every))this.cutShort()
  let changed=false
  this.found=false
  if(this.part===0){
   this.from()
   this.span=hurried?1:this.slow&&!busy?rest:every
   changed=this.balance(world,this.span*tick);this.found=hurried
  }
  this.part++
  const part=this.part/this.span
  if(this.part===this.span)this.part=0
  // The way to the last balance is walked to its end, also when that balance has brought the scalp to rest.
  if(!changed&&!this.rising)return false
  this.blend(part)
  this.rising=this.part>0
  return true
 }
 /** Ends the way to the last balance. Everything goes on from where it is at this moment.
  * @returns {undefined} changes part and next, and where every loc is going
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-hurry
  */
 cutShort(){
  for(const loc of this.locs.values())if(loc.to)loc.to={shift:loc.shift.slice(),turn:loc.turn.slice()}
  this.next=this.levels.slice();this.part=0
 }
 /** Finds the balance to which everything comes when no hand is left and time runs on for ever. For a case that is stopped.
  * @param {object} world - the case without a hand [as in `step`]
  * @returns {undefined} moves skin and roots
  * @equation as `balance` after an endless time: all easing and creeping has ended, nothing swings. The search starts from the skin at rest, also for a loc that a hand held until now. The standing hairs push on the skin with their force of the round before, so it goes on until no root moves by more than `choices.near`, at most `choices.settles` rounds
  * @source this file
  * @limits scalp-still
  */
 still(world){
  this.part=0;this.poses=[]
  for(const place of this.sites.values())if(!place.lead){place.site.unwind();place.home=place.kind==='loc'}
  for(let k=0;k<choices.settles&&(k<2||this.went>choices.near);k++){this.from();this.quiet=false;this.balance(world,Infinity)}
  this.owed=0;this.blend(1);this.rising=false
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
  * @param {object} world - the case and its hand [as in `step`]
  * @param {number} dt - time since the last one; 0 = at once, Infinity = when all has eased [s]
  * @returns {boolean} false when nothing had to be done
  * @equation loads - resting loads, hand, skin, hairs, neck and cap in balance; then failing hairs
  * @source this folder
  * @limits scalp-one-loc, scalp-asleep, scalp-own-weight, scalp-tilt
  */
 balance(world,dt){
  const {strands,head,gravity,density=this.restDensity,hand=null,firm=1}=world // not a limit: without the sliders a loc is as stiff as at its starting value and as heavy as at rest
  this.owed+=dt;this.solved++;this.firm=firm;this.dense=density
  // Direction of the weight in head axes.
  const [x,y,z,w]=head.quaternion,R=turnMatrix([w,x,y,z],new Float64Array(9)),g=[-gravity*R[6],-gravity*R[7],-gravity*R[8]]
  this.weigh()
  const speeding=this.swing(strands,head.position,R,dt)
  if(this.quiet&&!hand&&![...this.sites.values()].some(place=>place.asked)&&!this.stirred(strands,g,speeding))return false
  // A scalp that was at rest first lives through the time that it slept, under its old load.
  const slept=this.owed-dt,sleeper=this.sites.get(this.active)
  if(this.quiet&&slept>dt&&this.kept){this.bed(sleeper??null);if(sleeper)this.solvePlace(sleeper,slept);else this.built.cap.solve(slept)} // not a limit: no window, no sleeper
  this.owed=0
  const place=hand?this.placeUnder(hand):this.sites.get(this.active)??null // not a limit: no place, no hand
  const {cap}=this.built,site=place?.site
  if(place&&!hand)this.free(place)
  for(const one of this.sites.values())if(one.kind==='loc')this.choose(one,hand&&one===place?hand:null,dt)
  let pull=null
  if(hand?.kind==='loc'&&place.lead)pull=this.follows(place,hand,dt)
  else if(hand?.kind==='loc'||hand?.kind==='twist')pull=this.holdLoc(place,hand,strands.find(h=>h.id===hand.id),g)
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
   const mine=place?.kind==='loc'&&place.id===loc.id,held=mine&&!!hand,speed=speeding?.get(loc.id)??null // not a limit: without three poses nothing is known of the swing
   // A loc that a hand has left in the air of a paused case would fall. Until time runs, its root carries what it carried before.
   if(dt>0&&!held)loc.before=null
   const load=!held&&loc.before?loc.before:this.loadOf(loc,h.line,g,density,speed)
   loc.now=load.force
   if(mine){
    if(place.lead)continue
    const borne=pull?.way?this.takeOver(place,loc,h,load,hand,g,speed):this.leftTo(place,loc,load)
    site.setLoad(borne.force,borne.moment,borne===loc.rest);continue
   }
   const more=load.force.map((v,k)=>v-loc.rest.force[k]);loc.more=more
   stirN+=abs(more[0])+abs(more[1])+abs(more[2])
   if(!site||!site.sheet.loadAt(loc.uv[0],loc.uv[1],more))cap.loadAt(loc.uv[0],loc.uv[1],more)
  }
  // Where the pulled loc runs over the head, it presses on the skin.
  if(pull?.way&&site.bundle){
   const T=pull.led?pull.tension:site.sheet.report.leashN/pull.share,uv=[0,0]
   for(const {point,normal,share,along} of pull.way.press){
    const f=normal.map((v,k)=>-v*share*T+along[k]*T)
    this.built.map.placeOf(point,uv)
    if(!site.sheet.loadAt(uv[0],uv[1],f))cap.loadAt(uv[0],uv[1],f)
   }
  }
  const events=[]
  if(site){
   this.solvePlace(place,dt,pull?.rod)
   for(const e of site.breakHairs())events.push(this.lose(place,e))
   if(site.led){
    place.known=Array.from(site.body.pull);place.full=site.sheet.report.leashN>=choices.full*pull.rod.leash.maxN
    site.rejoin()
   }
   else if(place.lead&&events.length){site.laid(site.under.before,site.under.baseFrom);this.listen(place)}
  }else cap.solve(dt)
  if(pull?.way&&place.kind==='loc'&&!pull.led)this.slid+=site.sheet.report.leashSlipMm
  this.settle(dt)
  const most=this.went=this.reach(place)
  this.tell(place,hand,pull,by)
  let free=false
  for(const one of this.sites.values()){if(one.lead&&!one.sleeps||one.calls||one.snap||one.sleeps?.stirs)free=true;one.snap=false}
  const pace=dt/(choices.every*choices.tick)
  this.quiet=!hand&&!free&&most<choices.calm*pace
  this.slow=!hand&&!free&&most<choices.slow*pace
  if(this.quiet)this.kept=new Map(Array.from(this.locs.values(),loc=>[loc.id,loc.now]))
  this.events.push(...events)
  return true
 }
 /** One balance of the skin at a place.
  * @param {object} place - entry of `sites` [none]
  * @param {number} dt - time since the last one [s]
  * @param {(object|null)} rod - how a held loc pulls at the neck that it leads, see `follows`; null when no hand holds it, or when that is not known yet [N, N/mm]
  * @returns {undefined} changes the place
  * @equation see `solve` and `solveLed` in site.js; a place without the cap moves on top of the gliding scalp
  * @source site.js
  * @limits none
  */
 solvePlace(place,dt,rod=null){
  const {site}=place
  if(!place.lead){site.solve(dt);return}
  const {shift,turn}=this.locs.get(place.id),under=this.glideOf(place)
  site.solveLed(shift.map((x,k)=>x-under[k]),turn,dt,rod)
  if(!rod)this.listen(place)
 }
 /** How far the gliding scalp has carried a place that is worked out as seen from it.
  * @param {object} place - entry of `sites` for a loc [none]
  * @returns {number[]} movement of the scalp under the loc, zero for the active place, which has the glide in it [mm]
  * @equation see `slide` in cap.js
  * @source cap.js
  * @limits none
  */
 glideOf(place){
  const {uv}=this.locs.get(place.id)
  return place.key===this.active?[0,0,0]:this.built.cap.slide(uv[0],uv[1],[0,0,0])
 }
 /** Finds out whether a loc that sleeps away from its place still lies in balance on its neck.
  * @param {object} place - entry of `sites` for a loc, right after a balance [none]
  * @returns {undefined} sets stirs of a loc that sleeps
  * @equation it stirs when the push of its neck has changed by more than `choices.rouse` since it fell asleep
  * @source this file
  * @limits scalp-away
  */
 listen(place){
  const {sleeps,site}=place
  if(!sleeps)return
  const {shift,turn}=this.locs.get(place.id),under=this.glideOf(place),{push}=sleeps,{force,moment}=choices.rouse
  sleeps.stirs=site.stand(shift.map((x,k)=>x-under[k]),turn).some((x,k)=>abs(x-push[k])>(k<3?force:moment))
 }
 /** Decides who moves the neck of a loc until the next balance: a hand, the loc itself, or the balance of skin and hairs.
  * @param {object} place - entry of `sites` for a loc [none]
  * @param {(object|null)} hand - what a hand does with this loc, null when it leaves it alone [none]
  * @param {number} dt - time since the last balance; 0 = at once, Infinity = when all has eased [s]
  * @returns {undefined} sets lead, calls, sleeps and home of the place
  * @equation the loc leads when rods.js has asked for its neck since the last balance, and as long as it sleeps away from its place; in a hand when it can bend between neck and hand; not in the balance right after a turn; without time only a sleeping one leads
  * @source this file
  * @limits scalp-snap, scalp-away
  */
 choose(place,hand,dt){
  if(hand)place.sleeps=null
  const lead=hand?!!hand.led&&dt>0&&dt<Infinity:!place.snap&&(!!place.sleeps||place.asked&&dt>0&&dt<Infinity)
  if(place.lead&&!lead){place.site.regain();place.home=!hand}
  if(lead||hand)place.home=false
  place.calls=!!place.asked;place.lead=lead;place.asked=false
 }
 /** Load on the neck of a loc that nobody holds and that does not lead it.
  * @param {object} place - entry of `sites` for the loc [none]
  * @param {object} loc - entry of `locs` [none]
  * @param {object} load - load worked out from the shape of the loc, result of `loadOf` [N, N mm]
  * @returns {object} {force, moment} [N, N mm]
  * @equation the resting load when it came to rest in its place or has just been let go; without rods, the load from its shape
  * @source this file
  * @limits scalp-snap
  */
 leftTo(place,loc,load){return place.home||place.snap||place.calls?loc.rest:load}
 /** Takes note of how a hand pulls at a loc that leads its neck.
  * @param {string} id - name of the loc [none]
  * @param {object} pull - result of `pullOn` in rods.js, after a step of the loc engine [N, mm]
  * @returns {undefined} sets pulled of its place, and the numbers of the hand in the readings
  * @equation none, bookkeeping
  * @source rods.js
  * @limits none
  */
 pulls(id,pull){
  const place=this.sites.get('loc:'+id),{readings}=this
  if(!place)return
  place.pulled=pull
  if(readings.kind==='loc'&&readings.loc===id)Object.assign(readings,{pullN:pull.tension,handN:hypot(...pull.force),gripMm:pull.slipMm,slipping:pull.slipMm>0})
 }
 /** Where was the hand that holds a loc at the end of the last step?
  * @param {string} id - name of the loc [none]
  * @returns {(number[]|null)} its place; null when it has just taken the loc, or when the loc does not lead its neck [mm]
  * @equation none, what `pulls` was told
  * @source rods.js
  * @limits none
  */
 handOf(id){return this.sites.get('loc:'+id)?.pulled?.target??null} // not a limit: nobody held the loc
 /** May a loc slip through the fingers in this step?
  * @param {string} id - name of the loc [none]
  * @returns {boolean} true when the skin has found its balance with the hand in this very step, or when it has found one in which the loc slips
  * @equation none: what has slipped does not come back, so it must not slip only because the skin is one or two steps late
  * @source this file
  * @limits scalp-hurry
  */
 slips(id){return this.found||!!this.sites.get('loc:'+id)?.full}
 /** The line along which a hand pulls at the stiff first piece of a loc that leads its neck.
  * @param {object} place - entry of `sites` for the loc [none]
  * @param {object} hand - what the hand does, see `holdLoc`
  * @param {string} hand.id - name of the loc [none]
  * @param {number} hand.index - number of the point of the guide in the hand [none]
  * @param {number[]} hand.target - place of the hand [mm]
  * @param {(object|null)} hand.rope - hairs between hand and loc when the hand holds only them, see `springOf` in grip.js [mm, mm/N, N]
  * @param {number} hand.stem - number of the last point of the guide that moves with the neck [none]
  * @returns {object} {way, leash, spring, to, far, arm, low}: way round the head, see `pullWay` in carry.js; leash = {local, point, length, stiffness, maxN, firm} for `solveLed` in site.js; spring = {long, stiff, most} of the hand, see `springOf` [mm, N/mm, N]; to and far = from the end of the stiff piece to the hand, or to where the loc first lies on the head, and its length [mm]; arm = that end seen from the middle of the neck [mm]; low = true when the hand holds the stiff piece itself [none]
  * @equation length of the leash = length of the loc from the stiff piece to the hand + length of the hairs - way from the first place on the head to the hand
  * @source grip.js, carry.js
  * @limits scalp-hand-place, scalp-loc-thin, carry-way
  */
 tether(place,{id,index,target,rope=null,stem=0}){ // not a limit: fingers on the loc itself; without the loc engine nothing is stiff
  const {site:{sheet,body},roots}=place,h=wholeOf(this.locs.get(id).strand),{settings}=this,near=[0,0,0]
  const free=max(0,(index-stem)*h.L/(h.line.length-1)),low=index<=stem,held=min(index,stem),j=min(h.rest.length-2,floor(held)),top=h.rest[j].map((x,k)=>x+(held-j)*(h.rest[j+1][k]-x)),local=top.map((x,k)=>x-roots.neck[k]) // not a limit: a hand on the stiff piece has no free loc between itself and the neck; the last piece ends at the tip
  sheet.bodyShift(0,local,near)
  const at=near.map((x,k)=>x+top[k]),way=pullWay(at,target,this.built.map,h.r,settings.locFriction),spring=springOf(free,settings,rope),{long,stiff,most}=spring,to=way.first.map((x,k)=>x-at[k])
  return {way,leash:{local,point:way.first,length:free+long-way.beyond,stiffness:way.share*stiff,maxN:way.share*most,firm:low&&!rope},spring,to,far:hypot(...to),arm:at.map((x,k)=>x-roots.neck[k]-body.shift[k]),low}
 }
 /** Has the pull of a hand changed so much since the last balance that the skin must not wait for the next one?
  * @param {object} hand - what the hand does now; its loc leads its neck in the hand [as in `step`]
  * @returns {boolean} true also when the hand has just taken hold, so that the loc gets its neck at once, and when a root hair carries more than it can hold, so that it gives now and not two steps later
  * @equation |pull now - pull in the last balance| > max(`leastN`, `share` |pull in the last balance|), pull now = law of the held loc with the hand where it is now
  * @source this file
  * @limits scalp-hurry
  */
 hurries(hand){
  const place=this.sites.get('loc:'+hand.id)
  if(!place?.lead||place.site.overloaded)return true
  const rod=this.follows(place,hand,choices.every*choices.tick)?.rod
  if(!rod)return false
  const {leash,to,far}=rod,now=far?leash.law.pull(far-leash.length)/far:0,old=place.known??[0,0,0],{leastN,share}=choices.hurry // not a limit: a hand right at the held place pulls in no direction; before the first balance nothing was pulled
  return hypot(...to.map((x,k)=>x*now-old[k]))>max(leastN,share*hypot(...old))
 }
 /** How a loc that leads its neck pulls at it while a hand holds the loc: what the balance of the skin has to know about loc and hand.
  * @param {object} place - entry of `sites` for the loc [none]
  * @param {object} hand - what the hand does now [as in `step`]
  * @param {number} dt - time since the last balance [s]
  * @returns {object} {way, share, maxN, led, tension, force, rod}: way, share and maxN as from `holdLoc`; tension = pull in the loc at the hand, force = force of the hand on the loc at the end of the last step [N]; rod = {leash, load, stiff, to, far}, or null as long as the loc has not told how it pulls: the leash of `tether` with its `law`, see `Taut` in grip.js; load = what the loc puts on its neck besides the leash [N, N mm]; stiff = how that changes when the neck moves, 6 x 6 [N/mm, N, N mm]
  * @equation the loc as a whole puts load L on its neck and answers a movement of it with -S times the movement (`answer` in rods.js). The leash gets the part along the line to the hand: pull T = L . d and stiffness d^T S d. What is left of the load, L - its load, stays as it is during the balance. Of what is left of the stiffness, S - its stiffness, only the part that pushes back takes part (`pushesBack`). So the skin feels exactly L at the start, and the law of the hand on the way
  * @source splitting of a load into two parts that add up to the whole; without S skin and loc would take turns and each would answer the other too late
  * @limits scalp-hand-place, grip-taut, grip-strut
  */
 follows(place,hand,dt){
  const {pulled=null,site}=place,now=this.tether(place,hand),out={way:now.way,share:now.way.share,maxN:now.leash.maxN,led:true,tension:pulled?pulled.tension:0,force:pulled?pulled.force:[0,0,0],rod:null},stiff=pulled&&site.under&&hand.answer?.(dt)
  if(!stiff)return out
  // The line of the last step, with neck and loc where they are now.
  const {way:{share},leash,spring,to,far,arm,low}=this.tether(place,{...hand,...pulled}),dir=to.map(x=>far?x/far:0),load=pulled.load.slice()
  let hard=0
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)hard+=dir[r]*stiff[6*r+c]*dir[c]
  // Between the fingers and the stiff piece there is no loc that could be slack.
  const over=far-leash.length,law=new Taut({...spring,gap:pulled.gap,straight:low,over,pull:(load[0]*dir[0]+load[1]*dir[1]+load[2]*dir[2])/share,hard:hard/share,share})
  const own=pointPull({size:law.pull(over),hard:law.slope,far,way:dir,arm})
  for(let i=0;i<6;i++)load[i]-=own.load[i]
  for(let i=0;i<36;i++)stiff[i]-=own.stiff[i]
  Object.assign(law,{share:now.way.share,stiff:now.spring.stiff,most:now.spring.most})
  out.rod={leash:{...now.leash,law},load,stiff:pushesBack(stiff,10),to:now.to,far:now.far}
  return out
 }
 /** The neck of a loc for rods.js, when the loc moves it.
  * @param {string} id - name of the loc [none]
  * @returns {(Neck|null)} see neck.js; null while the scalp moves the root, and for a loc without a place of its own, whose root stands firmly on the skin
  * @equation none, bookkeeping
  * @source this file
  * @limits scalp-one-loc, scalp-snap
  */
 neckOf(id){
  const place=this.sites.get('loc:'+id)
  if(!place)return null
  place.asked=true;place.sleeps=null
  return place.lead?place.neck??=new Neck(this,this.locs.get(id),place):null
 }
 /** Has a loc that sleeps away from its place lost its balance, because the skin under it has crept on?
  * @param {string} id - name of the loc [none]
  * @returns {boolean} true when rods.js has to wake it
  * @equation see `listen`
  * @source this file
  * @limits scalp-away
  */
 stirs(id){return !!this.sites.get('loc:'+id)?.sleeps?.stirs}
 /** Moves the root of a loc that leads its neck.
  * @param {object} loc - entry of `locs` [none]
  * @param {ArrayLike<number>} shift - movement of the middle of its neck since rest [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @returns {undefined} changes shift, turn, matrix, moved and to of the loc
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 putRoot(loc,shift,turn){
  for(let k=0;k<3;k++)loc.shift[k]=shift[k]
  for(let k=0;k<4;k++)loc.turn[k]=turn[k]
  turnMatrix(loc.turn,loc.matrix)
  loc.moved=hypot(...loc.shift)>choices.still||10*hypot(loc.turn[1],loc.turn[2],loc.turn[3])>choices.still
  if(loc.moved)this.moved=true
  loc.to={shift:loc.shift.slice(),turn:loc.turn.slice()}
 }
 /** Puts the weights on the scalp that it carried when it came to rest, before it lives through the time that it slept. A case from a file knows them only as numbers.
  * @param {(object|null)} sleeper - window of skin that was active, or null when only the scalp as a whole can glide [none]
  * @returns {undefined} fills the loads of the window and of the cap
  * @equation load = weight at rest - weight of the resting case, as in `balance`
  * @source this file
  * @limits scalp-asleep
  */
 bed(sleeper){
  const {cap}=this.built,sheet=sleeper?.site.sheet
  cap.load.fill(0);sleeper?.site.clearLoads()
  for(const loc of this.locs.values()){
   const force=this.kept.get(loc.id)
   if(!force||sleeper?.kind==='loc'&&sleeper.id===loc.id)continue
   const more=force.map((v,k)=>v-loc.rest.force[k])
   if(!sheet?.loadAt(loc.uv[0],loc.uv[1],more))cap.loadAt(loc.uv[0],loc.uv[1],more)
  }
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
   const {force}=this.loadOf(loc,h.line,g,this.dense,speeding?.get(h.id)??null),old=this.kept?.get(h.id)??loc.rest.force // not a limit: before the first balance the loc is at rest
   if(abs(force[0]-old[0])+abs(force[1]-old[1])+abs(force[2]-old[2])>choices.wake)return true
  }
  return false
 }
 /** Lets the places that the hand has left settle on.
  * @param {number} dt - time that has passed [s]
  * @returns {undefined} changes sites
  * @equation one balance of skin and hairs every `choices.rest` engine steps, every `choices.every` while the loc still swings or begins to stir
  * @source this file
  * @limits scalp-old-places
  */
 settle(dt){
  for(const place of this.sites.values()){
   if(place.key===this.active)continue
   place.owed+=dt
   if(dt>0&&place.owed<(place.lead&&!place.sleeps||place.snap?choices.every:choices.rest)*choices.tick)continue
   const {site}=place
   site.clearLoads()
   if(site.bundle&&!place.lead){const {force,moment}=this.locs.get(place.id).rest;site.setLoad(force,moment,true)}
   this.solvePlace(place,place.owed)
   place.owed=0
   if(dt>0&&!place.lead&&!place.calls&&!place.snap&&site.stir()<25*choices.calm)this.drop(place.key)
  }
 }
 /** Writes a lost hair into the diary.
  * @param {object} place - entry of `sites` [none]
  * @param {object} event - what site.js tells about it
  * @param {string} event.type - 'release' or 'break' [none]
  * @param {number} event.hair - number of the hair at this place [none]
  * @param {number} event.forceN - pull at which it gave [N]
  * @param {number} event.arcMm - where it snapped, measured from the skin [mm]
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
  * @returns {number[]} out [mm]
  * @equation glide of the scalp + own movement of the skin at the places under or after a hand
  * @source skin.js, cap.js
  * @limits scalp-old-places
  */
 shiftAt(u,v,out){
  const q=[0,0,0]
  this.built.cap.slide(u,v,out)
  for(const {site:{sheet}} of this.sites.values())if(sheet.shift(u,v,q,sheet.e))for(let k=0;k<3;k++)out[k]+=q[k]
  return out
 }
 /** Reads the new place of every root and of the skin after a balance.
  * @param {(object|null)} place - active place [none]
  * @returns {number} largest movement since the balance before [mm]
  * @equation loc with its own neck: shift and turn of the neck, also when the loc leads it; one whose place was forgotten while it lay elsewhere: as it was, and the glide of the scalp; all others: shift of the skin at the root, and the turn of its normal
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
    if(own===place)d.fill(0);else cap.slide(u,v,d)
    own.glide={from:own.glide?.to??d.slice(),to:d.slice()} // not a limit: the first look has nothing before it
    if(own.lead){
     // One that sleeps goes along with the gliding scalp.
     const {from}=own.glide
     loc.to={shift:own.sleeps?loc.shift.map((x,k)=>x+d[k]-from[k]):loc.shift.slice(),turn:loc.turn.slice()}
     continue
    }
    const {neck}=own.site
    shift=neck.shift.map((x,k)=>x+d[k]);turn=neck.turn
   }else if(loc.stays){
    const {shift:s,turn:t,glide}=loc.stays
    cap.slide(u,v,d);shift=s.map((x,k)=>x+d[k]-glide[k]);turn=t.slice()
   }else{
    // How has the skin round the root turned?
    if(!loc.around)loc.around=[[step,0],[-step,0],[0,step],[0,-step]].map(([a,b])=>({u:u+a,v:v+b,point:this.surface(u+a,v+b,[0,0,0])}))
    const ends=loc.around.map(({u:a,v:b,point})=>{this.shiftAt(a,b,d);return {rest:point,now:point.map((x,k)=>x+d[k])}})
    /** Direction away from the head in the middle of the four places.
     * @param {string} key - 'rest' or 'now' [none]
     * @returns {number[]} unit vector [none]
     * @equation (a - b) x (c - d) / size, a, b beside each other along u, c, d along v
     * @source geometry
     * @limits none
     */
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
  if(now&&before&&sameMap(now,before))for(let k=0;k<now.data.length;k++)if((k&3)<3)most=max(most,abs(now.data[k]-before.data[k]))
  return most
 }
 /** Movement of the skin of the whole head on a wide grid.
  * @returns {object} {frame, half, n, data}, see chart.js: four numbers per place: movement [mm] and distance of the resting skin from the middle of the unscaled head [mm]
  * @equation glide of the scalp + own movement of the skin round every place that a hand holds or has left
  * @source cap.js, skin.js; the distance tells the hair shader how high a hair is over the skin
  * @limits the places are about 3.5 mm apart at the crown, see chart-linear in chart.js
  */
 wide(){
  const n=choices.coarse,half=choices.rim,{cap}=this.built,data=new Float32Array(4*n*n),{width,depth}=this
  let S=this.parts.glide
  if(!S){
   // How every place glides when the cap turns by one radian.
   S=this.parts.glide=new Float64Array(9*n*n)
   const uv=this.parts.places=placesOf(crown,half,n),far=this.parts.far=new Float32Array(n*n),p=[0,0,0]
   for(let k=0;k<n*n;k++){
    const u=uv[2*k],v=uv[2*k+1]
    cap.matrixAt(u,v,S,9*k);this.surface(u,v,p);far[k]=hypot((p[0]-headMiddle[0])/width,(p[1]-headMiddle[1])/depth,p[2]-headMiddle[2])
   }
  }
  const [x,y,z]=cap.turn,{far}=this.parts
  for(let k=0,s=0;k<n*n;k++,s+=9){
   const a=4*k
   data[a]=S[s]*x+S[s+1]*y+S[s+2]*z;data[a+1]=S[s+3]*x+S[s+4]*y+S[s+5]*z;data[a+2]=S[s+6]*x+S[s+7]*y+S[s+8]*z;data[a+3]=far[k]
  }
  for(const place of this.sites.values()){
   if(!place.under)place.under=this.cellsUnder(place,this.parts.places)
   this.spread(place,place.under,data)
  }
  return {frame:crown,half,n,data}
 }
 /** Lays the own movement of the skin sheet of a place onto a grid.
  * @param {object} place - entry of `sites` [none]
  * @param {object} under - result of `cellsUnder` for that grid [none]
  * @param {Float32Array} data - numbers of the grid, changed here [mm]
  * @returns {undefined} nothing
  * @equation + straight-line mix of the four nodes of the skin cell
  * @source skin.js
  * @limits skin-mesh
  */
 spread(place,under,data){
  const {at,cell,weight}=under,{e}=place.site.sheet,row=3*place.site.mesh.nu
  for(let k=0;k<at.length;k++){
   const to=4*at[k],a=3*cell[k],b=a+row,w=4*k
   for(let c=0;c<3;c++)data[to+c]+=weight[w]*e[a+c]+weight[w+1]*e[a+3+c]+weight[w+2]*e[b+c]+weight[w+3]*e[b+3+c]
  }
 }
 /** Which cell of the skin sheet of a place lies under every place of a grid.
  * @param {object} place - entry of `sites` [none]
  * @param {Float64Array} uv - u and v of every place of the grid [rad]
  * @returns {object} {at: numbers of the places over the sheet, cell: lower left node, weight: four per place} [none]
  * @equation see `locate` in skin.js
  * @source skin.js
  * @limits none
  */
 cellsUnder(place,uv){
  const {mesh,sheet}=place.site,spot=[0,0],w=[0,0,0,0],at=[],cell=[],weight=[]
  for(let k=0;k<uv.length/2;k++){
   mesh.find(uv[2*k],uv[2*k+1],spot)
   const c=sheet.locate(spot[0],spot[1],w,0)
   if(c<0)continue
   at.push(k);cell.push(c);weight.push(...w)
  }
  return {at:Int32Array.from(at),cell:Int32Array.from(cell),weight:Float32Array.from(weight)}
 }
 /** Starts the fine level of a place that a hand comes to.
  * @param {object} place - entry of `sites` [none]
  * @returns {undefined} fills grid of the place and the start of the fine level
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 window(place){
  this.gridOf(place)
  this.last[1]=this.fine(place)
 }
 /** Prepares the fine grid of a place: how every grid point glides, and which skin cell it lies in.
  * @param {object} place - entry of `sites` [none]
  * @returns {undefined} fills grid of the place, once
  * @equation a map round the middle of the window, see chart.js, 2 `choices.half` wide, 2 `choices.close` for a single hair; an angle of 1 rad is as long as the distance from the middle of the head
  * @source this file
  * @limits the glide is worked out at every second place and runs in straight lines between them: at most 0.15 mm off at a glide of 10 mm
  */
 gridOf(place){
  if(place.grid)return
  const [u,v]=place.center,n=choices.fine,frame=chartAbout(u,v),p=this.surface(u,v,[0,0,0]),half=wayOn((place.kind==='hair'?choices.close:choices.half)/hypot(...p.map((x,k)=>x-headMiddle[k]))),uv=placesOf(frame,half,n),glide=new Float32Array(9*n*n),S=new Float64Array(9),row=9*n
  for(let j=0;j<n;j+=2)for(let i=0;i<n;i+=2){const k=j*n+i;glide.set(this.built.cap.matrixAt(uv[2*k],uv[2*k+1],S,0),9*k)}
  for(let j=0;j<n;j+=2)for(let i=1;i<n;i+=2)for(let k=9*(j*n+i),end=k+9;k<end;k++)glide[k]=(glide[k-9]+glide[k+9])/2
  for(let k=row;k<glide.length;k+=2*row)for(let c=0;c<row;c++)glide[k+c]=(glide[k+c-row]+glide[k+c+row])/2
  place.grid={frame,half,n,uv,glide,under:this.cellsUnder(place,uv),others:new WeakMap()}
 }
 /** Movement and stretch of the skin on the fine grid of a place.
  * @param {object} place - entry of `sites` [none]
  * @returns {object} {frame, half, n, data}, see chart.js: four numbers per place: movement [mm] and stretch [ratio]
  * @equation glide of the scalp + own movement of the skin round every place that a hand holds or has left
  * @source cap.js, skin.js
  * @limits skin-mesh
  */
 fine(place){
  const {frame,half,n,uv,glide:S,under,others}=place.grid,{sheet,mesh}=place.site,data=new Float32Array(4*n*n),row=mesh.nu,[x,y,z]=this.built.cap.turn,{at,cell,weight}=under
  for(let k=0,s=0;k<data.length;k+=4,s+=9)for(let c=0;c<3;c++)data[k+c]=S[s+3*c]*x+S[s+3*c+1]*y+S[s+3*c+2]*z
  this.spread(place,under,data)
  for(let k=0;k<at.length;k++){
   const c=cell[k],w=4*k
   data[4*at[k]+3]=weight[w]*sheet.strain(c)+weight[w+1]*sheet.strain(c+1)+weight[w+2]*sheet.strain(c+row)+weight[w+3]*sheet.strain(c+row+1)
  }
  for(const old of this.sites.values()){
   if(old===place)continue
   if(!others.has(old))others.set(old,this.cellsUnder(old,uv))
   this.spread(old,others.get(old),data)
  }
  const tent=this.tentOf(place)
  if(tent){
   const [pu,pv]=place.root.uv,q=this.surface(pu,pv,[0,0,0]),p=[0,0,0],far=6*choices.peak/(2*choices.close)*(n-1),scale=(n-1)/(2*half),[i0,j0]=spotOn(frame,Math.sin(pu),Math.sin(pv)*Math.cos(pu),Math.cos(pv)*Math.cos(pu),[0,0]).map(x=>(x+half)*scale)
   for(let j=max(0,Math.ceil(j0-far));j<=min(n-1,j0+far);j++)for(let i=max(0,Math.ceil(i0-far));i<=min(n-1,i0+far);i++){
    const at=j*n+i
    this.surface(uv[2*at],uv[2*at+1],p)
    const w=Math.exp(-hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])/choices.peak)
    for(let c=0;c<3;c++)data[4*at+c]+=w*tent[c]
   }
  }
  return {frame,half,n,data}
 }
 /** The small tent of skin right round a pulled hair, which the skin sheet cannot show.
  * @param {object} place - entry of `sites` [none]
  * @returns {(number[]|null)} movement of the pore on top of the sheet, null for none [mm]
  * @equation height of the law of the hair at its present pull, along the pull
  * @source strand.js, `tentTravel`
  * @limits scalp-tent
  */
 tentOf(place){
  const hair=place.site?.hair
  if(!hair?.held||!hair.alive||!(hair.tension>0))return null
  const {body}=place.site,{root}=place,at=this.surface(root.uv[0],root.uv[1],[0,0,0]),d=[0,0,0]
  this.shiftAt(root.uv[0],root.uv[1],d)
  const way=at.map((x,k)=>body.origin[k]+body.shift[k]-x-d[k]),far=hypot(...way)||1,height=hair.chain.parts(0,hair.tension).tent // not a limit: guards 0/0
  return way.map(x=>x/far*height)
 }
 /** Sets everything to a time between the last two balances.
  * @param {number} part - 0 at the balance before, 1 at the last one [share]
  * @returns {undefined} fills shift, turn and matrix of every loc that does not lead its neck, and levels
  * @equation straight lines; turns are mixed and made unit again
  * @source this file
  * @limits scalp-every
  */
 blend(part){
  let moved=false,most=0
  for(const place of this.sites.values())if(place.lead){
   place.site.drift(part)
   const {from,to}=place.glide,neck=place.neck??=new Neck(this,this.locs.get(place.id),place)
   for(let k=0;k<3;k++)neck.glide[k]=from[k]+part*(to[k]-from[k])
  }
  for(const loc of this.locs.values()){
   const {from,to}=loc
   if(!to)continue
   if(this.sites.get('loc:'+loc.id)?.lead){this.putRoot(loc,to.shift,to.turn);if(loc.moved)moved=true;continue}
   const same=from.turn[0]*to.turn[0]+from.turn[1]*to.turn[1]+from.turn[2]*to.turn[2]+from.turn[3]*to.turn[3]<0?-1:1
   for(let k=0;k<3;k++)loc.shift[k]=from.shift[k]+part*(to.shift[k]-from.shift[k])
   for(let k=0;k<4;k++)loc.turn[k]=from.turn[k]+part*(same*to.turn[k]-from.turn[k])
   const size=hypot(...loc.turn)
   for(let k=0;k<4;k++)loc.turn[k]/=size
   turnMatrix(loc.turn,loc.matrix)
   loc.moved=hypot(...loc.shift)>choices.still||10*hypot(loc.turn[1],loc.turn[2],loc.turn[3])>choices.still
   if(loc.moved)moved=true
  }
  // A field on another grid can't be compared: then nothing that was remembered about the skin counts any more.
  let swept=0
  for(let i=0;i<2;i++){
   const a=this.last[i],b=this.next[i],old=this.levels[i]
   if(!b){if(old)swept=choices.unknown;this.levels[i]=null;continue}
   let {data}=b
   if(!a||!sameMap(a,b))this.levels[i]=b
   else{
    data=new Float32Array(b.data.length)
    for(let k=0;k<data.length;k++)data[k]=a.data[k]+part*(b.data[k]-a.data[k])
    this.levels[i]={...b,data}
   }
   const known=old&&sameMap(old,b)
   if(!known)swept=choices.unknown
   for(let k=0;k<data.length;k+=4){
    most=max(most,data[k]**2+data[k+1]**2+data[k+2]**2)
    if(known)swept=max(swept,(data[k]-old.data[k])**2+(data[k+1]-old.data[k+1])**2+(data[k+2]-old.data[k+2])**2)
   }
  }
  this.swept+=Math.sqrt(swept);this.most=Math.sqrt(most);this.moved=moved||this.most>choices.still
 }
 /** Movement of the skin that now lies under a point, for the contact of locs with the head.
  * @param {number[]} p - x, y, z in head axes [mm]
  * @param {number[]} out - receives the movement [mm]
  * @returns {boolean} false when the skin there has not moved
  * @equation D(q) with q + D(q) = p, found by q <- p - D(q)
  * @source geometry of a surface that is carried along
  * @limits scalp-under, chart-blend, chart-rim, chart-linear
  */
 lift(p,out){
  if(!this.skinAt(p,out))return false
  const {spot}=this
  let x=out[0],y=out[1],z=out[2]
  for(let k=1;k<choices.looks;k++){
   spot[0]=p[0]-x;spot[1]=p[1]-y;spot[2]=p[2]-z
   this.skinAt(spot,out)
   const change=hypot(out[0]-x,out[1]-y,out[2]-z)
   x=out[0];y=out[1];z=out[2]
   if(change<choices.near)break
  }
  return true
 }
 /** Movement of a piece of skin, given by where it lies at rest.
  * @param {number[]} p - x, y, z of the resting place in head axes [mm]
  * @param {number[]} out - receives the movement [mm]
  * @returns {boolean} false when the skin there has not moved
  * @equation see `movementAt` in chart.js, on the unscaled head
  * @source chart.js
  * @limits chart-blend, chart-rim, chart-linear
  */
 skinAt(p,out){
  out[0]=out[1]=out[2]=0
  const {levels,at}=this,x=p[0],y=p[1]-8,z=p[2]-53
  if(!this.moved||!levels[0]||x*x+y*y+z*z>this.far)return false
  movementAt(levels,x/this.width,y/this.depth,z,at)
  out[0]=at[0];out[1]=at[1];out[2]=at[2]
  return at[0]!==0||at[1]!==0||at[2]!==0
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
 /** Where all moved roots are, as a copy that stays as it is.
  * @returns {Map} for every moved loc {origin, shift, matrix}, see `rootOf` [mm, none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 seats(){
  const out=new Map()
  if(this.moved)for(const {id,origin,shift,matrix,moved} of this.locs.values())if(moved)out.set(id,{origin:Array.from(origin),shift:shift.slice(),matrix:Array.from(matrix)})
  return out
 }
 /** How far a held loc has slid through the hand since the last call.
  * @returns {number} length along the loc, towards its tip; the caller moves the hand by it [mm]
  * @equation sum of the slip of all balances since then
  * @source skin.js, the leash gives way at gripLimit
  * @limits none
  */
 takeSlip(){
  const {slid}=this
  this.slid=0
  return slid
 }

 // ---- What it tells -------------------------------------------------------

 /** Works out the numbers that are shown.
  * @param {(object|null)} place - active place [none]
  * @param {(object|null)} hand - what the hand does [none]
  * @param {(object|null)} pull - result of `holdLoc`, `follows` or `holdHair` [none]
  * @param {(Map|null)} by - guides now by the name of the loc; needed when a loc is pulled [mm]
  * @returns {undefined} fills readings: {kind, loc, hair, pullN: pull of the hand along the loc or hair [N], handN: the same together with the weight of the loc that the hand carries, 0 for a single hair [N], rootN: pull that arrives at the root [N], liftMm: highest rise of the skin [mm], slideMm: movement along the skin at the middle of the place [mm], capMm: glide of the whole scalp there [mm], neckMm: rise of the loc over the skin [mm], turnDeg: turn of the neck [deg], hairs: hairs that hold [none], pulling: hairs under tension [none], topTenthShare: share of the pull in the tenth of hairs that pull most [share], largestN: largest tension of one hair [N], looseHairs: hairs whose end is not caught [none], standingN: push of the standing roots [N], pressN: push of the fingertip [N], pressMm: dent under it [mm], gripMm: way that the hand slipped in this step [mm], coilMm, stretchMm, slipMm: how much a single hair uncoiled, got longer and slid out of its root [mm], holdN, snapN: pull at which its root lets go and at which it snaps [N], slipping, balanceN: force that is missing in the balance [N], failed: balances that were not found [none], lost: {release, break, cut} [none]}
  * @equation bookkeeping of the balance
  * @source this file
  * @limits none
  */
 tell(place,hand,pull,by=null){
  const out=this.readings=this.blank(),count=this.ledger.counts(this.day)
  out.lost={release:count.release,break:count.break,cut:count.cut}
  out.kind=hand?.kind??'none' // not a limit: the word for no hand
  if(!place)return
  const {site,center}=place,{sheet}=site,{report,e,mesh}=sheet,{normal}=mesh,d=[0,0,0],s=[0,0,0]
  for(let a=0;a<e.length;a+=3)out.liftMm=max(out.liftMm,e[a]*normal[a]+e[a+1]*normal[a+1]+e[a+2]*normal[a+2]) // not a limit: the highest place
  const mid=3*(mesh.count>>1),n=normal.subarray(mid,mid+3)
  sheet.shift(...center,d);this.built.cap.slide(...center,s)
  const up=d[0]*n[0]+d[1]*n[1]+d[2]*n[2]
  out.slideMm=hypot(d[0]-up*n[0],d[1]-up*n[1],d[2]-up*n[2]);out.capMm=hypot(...s)
  out.balanceN=report.balanceN;out.failed=site.failed
  if(place.kind==='loc'){
   const {bundle,neck,patch}=site,share=bundle.loadShare()
   out.loc=place.id;out.hairs=share.hairs;out.pulling=share.pulling;out.topTenthShare=share.topTenth;out.largestN=share.largest
   out.looseHairs=place.roots.left.loose;out.rootN=pull?.led?pull.tension*pull.share:report.leashN;out.pullN=pull?pull.led?pull.tension:report.leashN/pull.share:0 // not a limit: without a hand there is no pull
   if(pull?.led)out.handN=hypot(...pull.force)
   if(pull?.way&&place.carried){
    // What the fingers feel: the pull along the loc and the weight that they carry.
    const {line}=by.get(place.id),a=line[min(line.length-1,Math.round(hand.index))],way=a.map((x,k)=>x-hand.target[k]),size=hypot(...way)||1 // not a limit: the hand cannot hold a point behind the tip; guards 0/0
    out.handN=hypot(...way.map((x,k)=>out.pullN*x/size+place.carried[k]))
   }
   out.standingN=hypot(...site.standing.subarray(0,3))
   out.neckMm=[0,1,2].reduce((sum,k)=>sum+(neck.shift[k]-patch.shift[k])*n[k],0)
   out.turnDeg=2*Math.acos(max(-1,min(1,neck.turn[0])))*180/Math.PI // not a limit: keeps rounding out of acos
   out.gripMm=pull?.led?place.pulled?.slipMm??0:report.leashSlipMm;out.slipping=out.gripMm>0 // not a limit: before the first step of the loc engine nothing has slipped
  }else if(place.kind==='hair'){
   const {hair}=site
   if(!hair)return
   const tent=this.tentOf(place)??[0,0,0],{coil,stretch,slip}=hair.chain.parts(0,hair.tension),w=this.surface(...place.root.uv,[0,0,0]),out3=[0,0,0],m=[w[0],w[1]-headMiddle[1],w[2]-headMiddle[2]],size=hypot(...m) // not a limit: a hair without a pull has no tent
   sheet.shift(...place.root.uv,out3)
   const rise=out3.reduce((sum,x,k)=>sum+(x+tent[k])*m[k]/size,0)
   out.loc=place.owner;out.hair=this.nameOf(place.owner,place.serial);out.pullN=out.rootN=out.largestN=hair.tension
   out.hairs=Number(hair.alive);out.pulling=Number(hair.tension>0)
   out.liftMm=rise;out.slideMm=hypot(...out3.map((x,k)=>x+tent[k]-rise*m[k]/size));out.coilMm=coil;out.stretchMm=stretch;out.slipMm=slip
   out.holdN=hair.held&&hair.alive?hair.law.hold[0]:0;out.snapN=hair.held&&hair.alive?hair.law.breakN[0]:0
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
  * @returns {(object|null)} {loc, tensionN, outMm}: one number per hair of the loc, 0 for hairs that do not hold; outMm = how far the loc has let it out since rest; null when no loc is held [N, mm]
  * @equation bookkeeping of the balance
  * @source bundle.js, hold.js
  * @limits none
  */
 tensions(){
  const place=this.sites.get(this.active)
  if(place?.kind!=='loc')return null
  const {roots,site}=place,{alive,hold}=site.bundle,tensionN=new Float32Array(roots.place.length),outMm=new Float32Array(roots.place.length)
  for(let i=0;i<roots.count;i++)if(alive[i]){tensionN[roots.serial[i]]=max(0,site.sheet.tieForce[i]);if(hold)outMm[roots.serial[i]]=hold.out(i)} // not a limit: a hair cannot push
  return {loc:place.id,tensionN,outMm}
 }

 // ---- Cutting and plucking ------------------------------------------------

 /** Cuts one hair, or puts the scissors through a whole loc. What is left of the loc comes with `recut`.
  * @param {object} at - what is cut, and where
  * @param {string} at.kind - 'hair' or 'loc' [none]
  * @param {string} at.loc - name of the loc, or of the plot for a hair that stands in one [none]
  * @param {number} at.serial - number of the hair; not needed for a loc [none]
  * @param {number} at.arcMm - how far from the skin along it [mm]
  * @returns {object} event {type: 'cut', loc, serial, hair, forceN, arcMm, day}; forceN is the force at the scissors [N]
  * @equation hair: 0.048 N + 0.0018 N per um of bluntness over 0.5 um; loc: 0.3 + 10 A^0.74 N, A = hair area in mm2
  * @source 06-134 to 06-139 through evidence.js
  * @limits scalp-cut-blade; no loc was ever cut in a published test
  */
 cut({kind,loc,serial=null,arcMm}){
  const entry=this.locs.get(loc)
  // A single hair can also stand in a plot, a piece of scalp without a loc.
  if(!entry&&!(kind==='hair'&&this.plots.has(loc)))throw RangeError('No such loc: '+loc)
  if(!(arcMm>=0&&Number.isFinite(arcMm)))throw RangeError('Cut at '+arcMm+' mm')
  let event
  if(kind==='hair'){
   const hair=this.nameOf(loc,serial),forceN=fixed.scissorForce+fixed.scissorBluntness*max(0,this.settings.bladeEdge-choices.blade) // not a limit: sharper blades than the tested ones were not measured
   event={type:'cut',loc,serial,hair,forceN,arcMm,day:this.day}
   this.ledger.record({type:'cut',hair,arcMm,forceN},this.day)
   const place=this.sites.get('loc:'+loc),i=place?.roots.place[serial]??-1 // not a limit: not a root of the place under the hand
   if(i>=0)place.site.bundle.drop(i)
  }else{
   const h=entry.strand,long=h.cut?.[1]??h.L // not a limit: a loc that was never cut is as long as its guide
   if(arcMm>=long)throw RangeError(loc+' is only '+long.toFixed(1)+' mm long')
   event={type:'cut',loc,serial:null,hair:null,forceN:scissorsAt(wholeOf(h),arcMm,this.restDensity),arcMm,day:this.day}
  }
  this.events.push(event);this.quiet=false
  return event
 }
 /** Lets a loc go on with what a cut has left of it. Nothing moves at that moment: the root hairs still push with the weight of the longer loc, and from then on they lift the shorter one.
  * @param {string} id - name of the loc [none]
  * @param {object} h - guide of the part that is left on the head, result of `sectionOf` in cut.js [mm]
  * @returns {undefined} the loc has a place of its own from now on, and all its poses are counted from its new place of rest
  * @equation neck: o2 + s2 = o1 + s1 with o = m + r, so s2 = s1 + r1 - r2; q2 = q1 p1 p2^-1; m = middle of the neck of the whole loc, r and p = movement and turn from there to the place of rest before (1) and after (2) the cut
  * @source geometry, site.js
  * @limits cut-skin, site-tilt, scalp-old-places
  */
 recut(id,h){
  this.weigh()
  const key='loc:'+id,loc=this.locs.get(id)
  let place=this.sites.get(key)
  if(!place){
   place=this.takeReady(key);this.sites.set(key,place);this.enter(place)
   const at=this.built.cap.slide(loc.uv[0],loc.uv[1],[0,0,0]);place.glide={from:at,to:at.slice()}
   place.owed=0
   this.room(place)
  }
  const {shift:r,turn:p}=loc.strand.neck??{shift:[0,0,0],turn:[1,0,0,0]},{neck}=h,old=loc.rest // not a limit: a loc that was never cut rests where its hairs were tied
  for(const at of new Set([loc.from,loc.to,loc]))if(at){
   at.shift=at.shift.map((x,k)=>x+r[k]-neck.shift[k])
   at.turn=afterTurn(afterTurn(at.turn,p),neck.turn,-1)
  }
  turnMatrix(loc.turn,loc.matrix);loc.moved=this.moved=true
  this.fit(place,h)
  Object.assign(loc,{strand:h,origin:place.origin,rest:place.load,before:null})
  place.sleeps=null;place.home=false
  // What the scalp carried while it slept was the longer loc at its own rest.
  const kept=this.kept?.get(id)
  if(kept)this.kept.set(id,kept.map((x,k)=>x-old.force[k]+loc.rest.force[k]))
  this.quiet=false
 }
 /** Pulls one hair along its own direction until something gives.
  * @param {object} world - the case without a hand [as in `step`]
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
  this.part=0;this.blend(1);this.rising=false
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
  const {parts,locs,sites,active,moved,part,owed,solved,quiet,kept,poses,last,next,ledger,readings,finger}=this
  // Which bare windows there are decides where the next single hair is pulled.
  const windows=this.ready.filter(place=>place.kind==='hair').map(({key,center,give,site})=>({kind:'hair',key,center,give:site?site.give:give}))
  if(!parts)return {ledger:ledger.toJSON(),windows}
  /** Copy of one grid of movements.
   * @param {(object|null)} level - entry of `levels` [mm]
   * @returns {(object|null)} the same with numbers of its own [mm]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  const copy=level=>level&&{...level,data:level.data.slice()}
  return {ledger:ledger.toJSON(),windows,active,moved,part,span:this.span,slow:this.slow,owed,solved,quiet,slid:this.slid,finger:structuredClone(finger),readings:structuredClone(readings),kept:kept?Array.from(kept,([id,f])=>[id,f.slice()]):null,
   poses:poses.map(p=>p&&{dt:p.dt,now:Array.from(p.now,([id,x])=>[id,x.slice()])}),cap:parts.cap.snapshot(),last:last.map(copy),next:next.map(copy),
   locs:Array.from(locs.values(),({id,origin,rest,from,to,now,before=null,stays=null,held=null})=>({id,origin:Array.from(origin),rest:structuredClone(rest),from:structuredClone(from),to:structuredClone(to),now:now?.slice()??null,before:structuredClone(before),stays:structuredClone(stays),held:structuredClone(held)})), // not a limit: before the first balance nothing is known
   sites:Array.from(sites.values(),({key,kind,id=null,owner=null,serial=null,center,pore=null,site,root=null,took=null,owed:late,lead=false,asked=false,snap=false,home=false,sleeps=null,glide=null,pulled=null,known=null,full=false})=>({key,kind,id,owner,serial,center,pore,root:site.hair?structuredClone(root):null,give:site.give,took:structuredClone(took),owed:late,lead,asked,snap,home,sleeps:structuredClone(sleeps),glide:structuredClone(glide),pulled:structuredClone(pulled),known:structuredClone(known),full,state:site.snapshot()}))}
 }
 /** Goes back to a stored state of the same case.
  * @param {object} saved - result of `snapshot` [none]
  * @returns {undefined} nothing
  * @equation none, bookkeeping
  * @source this file
  * @limits needs the same locs, settings and head
  */
 restore(saved){
  this.rest();this.ledger=createLedger(saved.ledger)
  this.ready=[...this.ready.filter(place=>place.kind==='loc'),...(saved.windows??[]).map(stub=>this.ready.find(place=>place.key===stub.key&&place.site)??{...stub})] // not a limit: files from before the windows were named have none
  if(!saved.cap)return
  const {cap}=this.built
  /** Copy of one stored grid of movements.
   * @param {(object|null)} level - stored entry of `levels` [mm]
   * @returns {(object|null)} the same with numbers of its own [mm]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  const copy=level=>level&&{...level,data:Float32Array.from(level.data)}
  this.weigh()
  for(const s of saved.sites){
   const place=s.kind==='press'?{kind:s.kind,key:s.key,center:s.center.slice(),site:new Site(this.frame(s.center))}:this.takeReady(s.key)
   if(s.kind==='hair'){
    Object.assign(place,{id:s.id,owner:s.owner,serial:s.serial,pore:s.pore,root:structuredClone(s.root)});place.site.give=s.give
    if(s.root)place.site.tieHair(s.root)
   }
   place.owed=s.owed;place.took=structuredClone(s.took);this.sites.set(s.key,place)
   Object.assign(place,{lead:!!s.lead,asked:!!s.asked,snap:!!s.snap,home:!!s.home,sleeps:structuredClone(s.sleeps??null),glide:structuredClone(s.glide??null),pulled:structuredClone(s.pulled??null),known:structuredClone(s.known??null),full:!!s.full}) // not a limit: a file from before locs led their necks, or from before they led them in a hand, has none
   if(s.key===saved.active)place.site.sheet.cap=cap
   place.site.restore(s.state)
  }
  cap.restore(saved.cap)
  // Files from before the slow creep have no span of their own: every balance then lasted `choices.every` steps.
  Object.assign(this,{slid:saved.slid,active:saved.active,moved:saved.moved,part:saved.part,span:saved.span??choices.every,slow:!!saved.slow,owed:saved.owed,solved:saved.solved,quiet:saved.quiet,finger:structuredClone(saved.finger),readings:structuredClone(saved.readings),kept:saved.kept&&new Map(saved.kept.map(([id,f])=>[id,f.slice()])), // not a limit: see above
   poses:saved.poses.map(p=>p&&{dt:p.dt,now:new Map(p.now.map(([id,x])=>[id,Float64Array.from(x)]))}),last:saved.last.map(copy),next:saved.next.map(copy)})
  for(const {id,origin,rest:was,from,to,now,before:old,stays=null,held=null} of saved.locs){ // not a limit: null means that it does not lie elsewhere, and that nothing was drawn out of it
   const loc=this.locs.get(id)
   if(!loc)continue
   // What a loc puts on its root at rest is worked out anew: another version may have counted it in another way. Then the loads that were counted from there go along.
   const rest=this.restOf(loc.strand,origin),{force,moment}=rest,kept=this.kept?.get(id),before=structuredClone(old)
   if(was)force.forEach((x,k)=>{const d=x-was.force[k];if(kept)kept[k]+=d;if(before){before.force[k]+=d;before.moment[k]+=moment[k]-was.moment[k]}})
   Object.assign(loc,{origin:origin.slice(),rest,from:structuredClone(from),to:structuredClone(to),now:now&&now.slice(),before,stays:structuredClone(stays),held:structuredClone(held)})
  }
  const place=this.sites.get(this.active)
  if(place){const before=this.last[1];this.window(place);this.last[1]=before}
  // Before the movement of the skin had maps of its own, files held it on a map of u and v. It is read off the skin once more.
  if([...this.last,...this.next].some(level=>level&&!level.half)){this.next=[this.wide(),place?this.fine(place):null];this.last=this.next.slice()}
  this.blend(this.part?this.part/this.span:1) // not a limit: part 0 means that the last balance is reached
  this.rising=this.part>0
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
