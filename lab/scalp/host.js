// The living scalp inside a running case. A Host stands between the simulation, which
// knows the case, its hand and its guides, and the scalp, which knows skin and roots:
//  - it tells the scalp what the hand does, with time running or in a paused case;
//  - it takes the roots of the guides along when the skin has moved;
//  - it turns a lost hair into a loose piece, a stub or an empty pore;
//  - it hands out what the screen needs: the movement of the skin, the lost hairs
//    and the numbers.
// The view with locs and the square of scalp both use it.
//
// Lengths in mm, forces in N, time in s, places in head axes.
import {movedHead,movedGuides} from '../filament-motion.js'
import {poseFilament,resetFilament} from '../filament.js'
import {folliclePath} from './follicle.js'
import {createScalp,packed,unpacked} from './index.js'
import {createLedger} from './ledger.js'
import {addPiece,carryPiece,makePiece,part,stepPieces,validPieces} from './pieces.js'
import {scalpOf} from './settings.js'
import {hairLaw} from './strand.js'

const {hypot,max,min}=Math
const phaseNames=['growing','shrinking','resting','ready to fall']

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {speed: fastest movement of a hand [mm/s]; hairSpeed: the same for a hand that holds a single hair [mm/s]; turnSpeed: fastest turn of a hand [rad/s]; press: push of a fingertip when nobody says how hard [N]; stepsBelow: points that the drawn root of a pulled-out hair gets [none]; taut: way that a drawn hair may be stretched beyond what its law says [mm]; shortest: shortest rest of a hair that is still kept as a hair of its own [mm]}
 * @equation none, choices
 * @source this file
 * @limits host-hand-speed, host-stretch, host-stub
 */
export const choices={speed:1000,hairSpeed:440,turnSpeed:6,press:5,stepsBelow:8,taut:.5,shortest:.05}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'host-hand-speed',where:'moveHand',what:'A hand moves at most 1000 mm per second, with a single hair in it 440.',why:'A pointer can jump across the screen in one step. A real hand cannot. The solver of single hairs moves its held point no faster than 440.',effect:'After a jump of the pointer the hand arrives a few tenths of a second later.',evidence:'assumption'},
 {id:'host-paused',where:'Host.still',what:'In a paused case every pull is held long enough for the balance, but no time passes: nothing eases, nothing swings.',why:'The clock stands still.',effect:'Skin and hairs answer like at a fast pull. Letting go brings the skin back at once, except for what it has kept from earlier movement.',evidence:'derived'},
 {id:'host-stretch',where:'Host.lineOf',what:'A taut hair is drawn stretched evenly between its pore and the hand.',why:'The hair solver keeps every hair at its length. The law of the hair says how much longer it is.',effect:'In truth it stretches most where it is thinnest. The force does not depend on the drawing.',evidence:'derived'},
 {id:'host-stub',where:'Host.shorten',what:'A rest of a hair shorter than 0.05 mm is not kept as a hair.',why:'It is shorter than it is thick.',effect:'The pore looks empty. The diary still knows the hair.',evidence:'derived'},
 {id:'host-whole-move',where:'Host.calm',what:'When the view changes between the full head and two locs, or a setting of the scalp changes, the skin goes back to rest.',why:'The state of the skin belongs to its window and to its settings.',effect:'What the skin has kept from earlier pulls is forgotten. Lost hairs are kept.',evidence:'derived'},
 {id:'host-kept-hair',where:'Host.lost',what:'A hair that comes out while its loc is pulled stays in the loc.',why:'It is felted into the loc. When it would work itself loose was never measured.',effect:'Pulled locs keep all their hair, also after weeks.',evidence:'assumption'}
]

/** Moves a hand towards the place where the pointer wants it.
 * @param {number[]} at - place of the hand; changed in place [mm]
 * @param {number[]} target - wanted place [mm]
 * @param {number} dt - time that has passed; Infinity for a paused case [s]
 * @param {number} speed - fastest movement [mm/s]
 * @returns {number[]} at
 * @equation step = min(distance, speed x dt) along the straight line
 * @source this file
 * @limits host-hand-speed
 */
export function moveHand(at,target,dt,speed=choices.speed){
 const way=target.map((x,k)=>x-at[k]),far=hypot(...way),share=far>0?min(1,speed*dt/far):0
 for(let k=0;k<3;k++)at[k]=share===1?target[k]:at[k]+share*way[k]
 return at
}

/** Length of a hair up to one of its points.
 * @param {number[]} lengths - distances of neighbouring points [mm]
 * @param {number} index - number of the point [none]
 * @returns {number} length from the pore [mm]
 * @equation sum of the first `index` distances
 * @source geometry
 * @limits none
 */
export const arcAt=(lengths,index)=>{let sum=0;for(let i=0;i<index;i++)sum+=lengths[i];return sum}

/** The living scalp of one case. */
export class Host{
 /** Sets up an empty host. `plant` gives it a scalp.
  * @param {object} options - what it works with [see below]
  * @param {(object|null)} options.engine - LabEngine of sim-engine.js, or null when there are no locs [none]
  * @param {Function} options.hairs - hairs(slot) -> {points, stride, steps, lengths, loose, generation, phaseOf}: drawn hairs of a loc or plot at rest, see `drawn` in index.js
  * @param {Function} options.life - life(owner, serial) -> {at, startMm, rate}: life of an untouched hair, see `stateAt` in ledger.js
  * @returns {Host} host without a scalp
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 constructor({engine=null,hairs,life}){
  this.engine=engine;this.hairs=hairs;this.life=life
  this.scalp=null;this.pieces=[];this.away=new Set();this.count=0;this.peakN=0;this.slipMm=0;this.revision=0
  this.since={release:0,break:0,cut:0,first:null}
  this.known={size:-1,day:-1,away:-1,from:null,list:[],by:new Map()};this.told={scalp:null,hair:'',facts:null}
  /** What the loc engine asks: movement of the skin under a point, its largest movement anywhere, and that of the root of a loc. */
  const host=this
  this.facade={lift:(p,out)=>host.scalp.lift(p,out),rootOf:id=>host.scalp.rootOf(id),get most(){return host.scalp.most}}
 }

 // ---- Setting up ----------------------------------------------------------

 /** Gives the case a scalp at rest, or one from a stored state.
  * @param {object} options - the case [see below]
  * @param {object[]} options.strands - guides that stand on it [mm]
  * @param {object[]} options.plots - pieces of scalp with single hairs, see `plant` in index.js [rad]
  * @param {object} options.settings - all settings of the case [as in lab/settings.js]
  * @param {number} options.gravity - weight under which the locs came to rest [m/s2]
  * @param {(object|null)} options.saved - result of `snapshot`, or null for rest [none]
  * @returns {undefined} fills scalp
  * @equation none, bookkeeping
  * @source index.js
  * @limits none
  */
 plant({strands,plots=[],settings,gravity,saved=null}){
  const old=this.scalp,scalp=createScalp({settings:scalpOf(settings),width:settings.width,depth:settings.depth,seed:settings.seed,day:settings.ageDays,gravity,drawn:this.hairs,ledger:old?.ledger,cuts:old?.cuts})
  if(old)scalp.inherit(old)
  scalp.plant(strands,plots)
  this.scalp=scalp;this.slipMm=0;this.revision++
  if(!saved)return
  scalp.restore(saved.scalp)
  this.pieces=structuredClone(saved.pieces);this.away=new Set(saved.away);this.count=saved.count;this.peakN=saved.peakN;this.since=structuredClone(saved.since)
 }
 /** Forgets every lost hair, every cut and every loose piece.
  * @returns {undefined} empties the diary
  * @equation none, bookkeeping
  * @source this file
  * @limits used when hairs are counted anew: another seed, another grid
  */
 forget(){
  if(this.scalp){this.scalp.ledger=createLedger();this.scalp.cuts={}}
  this.pieces=[];this.away.clear();this.since={release:0,break:0,cut:0,first:null};this.peakN=0;this.revision++
 }
 /** Brings the skin back to rest at once, and the roots of the locs with it.
  * @param {object[]} strands - guides now; changed in place [mm]
  * @returns {boolean} true when anything had moved
  * @equation see `follow` in sim-engine.js
  * @source this file
  * @limits host-whole-move
  */
 calm(strands){
  const {scalp}=this,before=scalp.seats()
  if(!scalp.moved)return false
  scalp.rest()
  this.engine?.follow(strands,before,this.facade)
  return true
 }

 // ---- Time ----------------------------------------------------------------

 /** Lets one step of a running case pass for skin and roots.
  * @param {object} world - {strands, head: {position, quaternion}, gravity, hand} at the start of the step, see `step` in index.js [mm, none, m/s2]
  * @param {object[]} released - single hairs; those that are lost are taken out or shortened [none]
  * @returns {object[]} what gave in this step, see `take`
  * @equation see `Scalp.step`
  * @source index.js
  * @limits none
  */
 step(world,released){
  const {scalp}=this,{first=false,...hand}=world.hand??{}
  if(first)this.begin()
  scalp.step({...world,hand:world.hand?hand:null})
  this.slipMm=scalp.takeSlip()
  return this.take(released,world.hand)
 }
 /** Lets the rest of the step pass for loose pieces, and tells single hairs how far their pores have moved.
  * @param {object} step - the step [see below]
  * @param {object} step.before - head at its start, {position, quaternion} [mm, none]
  * @param {object} step.head - head at its end [mm, none]
  * @param {number} step.gravity - weight per mass [m/s2]
  * @param {number} step.dt - its length [s]
  * @param {(object|null)} step.hand - {id, index, target}: loose piece in the hand, or null [none, none, mm]
  * @param {(Function|null)} step.touch - touch(p, r) moves a point out of the head [mm]
  * @returns {boolean} true when there are loose pieces
  * @equation see `stepPieces`
  * @source pieces.js
  * @limits none
  */
 fall({before,head,gravity,dt,hand,touch}){return stepPieces(this.pieces,before,head,gravity,dt,hand,touch)}
 /** Finds the balance in a paused case.
  * @param {object} world - as in `step`
  * @param {object[]} released - single hairs, as in `step`
  * @returns {object[]} what gave, see `take`
  * @equation see `Scalp.still`; the guides follow their roots
  * @source index.js, `follow` in sim-engine.js
  * @limits host-paused
  */
 still(world,released){
  const {scalp}=this,before=scalp.seats(),{first=false,...hand}=world.hand??{}
  if(first)this.begin()
  scalp.still({...world,hand:world.hand?hand:null})
  this.slipMm=scalp.takeSlip()
  this.engine?.follow(world.strands,before,this.facade)
  return this.take(released,world.hand)
 }
 /** Starts the numbers of a new hold.
  * @returns {undefined} highest pull and losses start at zero
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 begin(){this.peakN=0;this.since={release:0,break:0,cut:0,first:null}}

 // ---- Single hairs --------------------------------------------------------

 /** What a hand does that holds a single hair.
  * @param {object} record - released hair: id, owner, serial, state, shift [see lab/individual.js]
  * @param {number} index - number of its held point [none]
  * @returns {object} hand of kind 'hair' without a target, see `step` in index.js [mm]
  * @equation contour = length from the pore to the held point
  * @source this file
  * @limits none
  */
 grab(record,index){
  const {id,owner,serial,state,shift}=record,p=state.line[index]
  return {kind:'hair',id,owner,serial,pore:state.line[0].slice(),end:shift?p.map((x,k)=>x+shift[k]):p.slice(),contour:arcAt(state.lengths,index)}
 }
 /** Tells every single hair how far the skin has carried its pore.
  * @param {object[]} released - single hairs [none]
  * @returns {undefined} sets shift of every record, or takes it away [mm]
  * @equation shift = movement of the skin at the pore
  * @source `skinAt` in index.js
  * @limits none
  */
 carry(released){
  const d=[0,0,0]
  for(const record of released){
   if(this.scalp.skinAt(record.state.line[0],d))record.shift=d.slice();else delete record.shift
  }
 }
 /** Brings the held point of a single hair to the hand in a paused case.
  * @param {object} record - released hair [none]
  * @param {number} index - number of the held point [none]
  * @param {number[]} target - place of the hand [mm]
  * @param {object[]} obstacles - guides that the hair must not cross [mm]
  * @param {object} head - {position, quaternion} [mm, none]
  * @returns {undefined} changes the state of the hair
  * @equation the hair is posed as seen from its moved pore
  * @source `poseFilament` in lab/filament.js
  * @limits as `poseFilament`
  */
 poseHair(record,index,target,obstacles,head){
  const {state,shift}=record
  poseFilament(state,index,shift?target.map((x,k)=>x-shift[k]):target,movedGuides(obstacles,shift))
  resetFilament(state,movedHead(head,shift))
 }
 /** Points of a single hair as they are drawn: moved with the skin and stretched by the hand.
  * @param {object} record - released hair [none]
  * @param {(object|null)} hand - hand of kind 'hair' with its target, or null [mm]
  * @returns {number[][]} points from the pore on [mm]
  * @equation p + shift + gap min(1, arc / contour), gap = hand - held point, at most as long as stretch and slip of the law
  * @source strand.js for stretch and slip
  * @limits host-stretch
  */
 lineOf(record,hand=null){
  const {state,shift,id}=record,line=shift?state.line.map(p=>p.map((x,k)=>x+shift[k])):state.line,{readings:r}=this.scalp
  if(hand?.kind!=='hair'||hand.id!==id||!hand.target||!(r.pullN>0)||r.kind!=='hair')return line
  let index=0,arc=0
  while(index<state.lengths.length&&arc<hand.contour-1e-6)arc+=state.lengths[index++]
  const gap=hand.target.map((x,k)=>x-line[index][k]),far=hypot(...gap)
  if(!(far>1e-6))return line
  const share=min(1,(r.stretchMm+r.slipMm+choices.taut)/far)
  let along=0
  return line.map((p,i)=>{
   if(i)along+=state.lengths[i-1]
   const w=share*min(1,along/hand.contour)
   return p.map((x,k)=>x+w*gap[k])
  })
 }
 /** Cuts a single hair short.
  * @param {object} record - released hair; its state is shortened [none]
  * @param {number} arcMm - length that stays on the head [mm]
  * @returns {boolean} false when nothing worth keeping is left
  * @equation points up to the cut, and one at the cut
  * @source `part` in pieces.js
  * @limits host-stub
  */
 shorten(record,arcMm){
  const {state}=record
  if(!(arcMm>choices.shortest))return false
  const line=part(state.line,arcMm).near,rest=part(state.rest,arcMm).near
  if(!line||!rest)return false
  const count=min(line.length,rest.length)
  state.line=line.slice(0,count);state.rest=rest.slice(0,count)
  state.lengths=state.lengths.slice(0,count-1)
  // Only the last piece has a new length.
  const a=state.rest[count-2],b=state.rest[count-1],c=state.line[count-2],d=state.line[count-1],size=hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),now=hypot(d[0]-c[0],d[1]-c[1],d[2]-c[2])||1 // not a limit: guards 0/0
  for(let k=0;k<3;k++)d[k]=c[k]+(d[k]-c[k])*size/now
  state.lengths[count-2]=size;state.velocity=state.velocity.slice(0,count)
  record.cutMm=arcAt(state.lengths,count-1)
  return true
 }

 // ---- Hair that is lost ---------------------------------------------------

 /** Reads what gave since the last call and turns it into pieces and stubs.
  * @param {object[]} released - single hairs; lost ones are taken out or shortened, in place [none]
  * @param {(object|null)} hand - what the hand did, see `step` in index.js [none]
  * @returns {object[]} events of index.js, each with piece: the loose piece that came of it, or null [none]
  * @equation none, bookkeeping
  * @source index.js
  * @limits host-kept-hair
  */
 take(released,hand=null){
  const out=[]
  this.peakN=max(this.peakN,this.scalp.readings.pullN)
  for(const event of this.scalp.takeEvents()){
   const {type,loc,serial,hair,forceN,arcMm}=event
   let piece=null
   this.since[type]++;this.since.first??={type,forceN,hair} // not a limit: the first event of a hold is kept
   this.peakN=max(this.peakN,type==='cut'?0:forceN)
   const at=released.findIndex(r=>r.owner===loc&&r.serial===serial)
   if(at>=0){
    const record=released[at],line=this.lineOf(record)
    this.away.add(hair)
    piece=this.detach(record,line,type,arcMm)
    if(type==='release'||!this.shorten(record,arcMm))released.splice(at,1)
   }
   out.push({...event,piece})
  }
  if(out.length)this.revision++
  return out
 }
 /** Makes the loose piece of a single hair.
  * @param {object} record - released hair before it is shortened [none]
  * @param {number[][]} line - its points now [mm]
  * @param {string} type - 'release', 'break' or 'cut' [none]
  * @param {number} arcMm - length that stays on the head; 0 for a root that came out [mm]
  * @returns {(object|null)} loose piece, or null when nothing came off
  * @equation release: root from bulb to opening, then the hair; else the part beyond `arcMm`
  * @source pieces.js, `folliclePath` in follicle.js
  * @limits piece-gone
  */
 detach(record,line,type,arcMm){
  const {owner,serial,diameterMm,state}=record
  let points,speed,from=arcMm
  if(type==='release'){
   const {points:p}=folliclePath(this.scalp.learn(owner).records,serial,{steps:choices.stepsBelow}),below=[]
   for(let i=choices.stepsBelow;i>0;i--)below.push([0,1,2].map(k=>p[3*i+k]-p[k]+line[0][k]))
   points=[...below,...line];from=0
   speed=[...below.map(()=>state.velocity[0]),...state.velocity]
  }else{
   points=part(line,arcMm).far
   if(!points)return null
   speed=points.map((_,i)=>state.velocity[max(0,line.length-points.length+i)]) // not a limit: the point at the cut moves like the one before it
  }
  return addPiece(this.pieces,makePiece({id:'P'+(++this.count),kind:'hair',owner,serial,line:points,radius:diameterMm/2,bulb:type==='release',from,speed}))
 }
 /** Carries a loose piece in a paused case.
  * @param {string} id - name of the piece [none]
  * @param {number} index - number of the held point [none]
  * @param {number[]} target - place of the hand [mm]
  * @returns {boolean} false when there is no such piece
  * @equation see `carryPiece`
  * @source pieces.js
  * @limits as `carryPiece`
  */
 carryPiece(id,index,target){
  const piece=this.pieces.find(p=>p.id===id)
  if(piece)carryPiece(piece,index,target)
  return !!piece
 }
 /** Which hairs are missing, snapped or cut today.
  * @returns {object[]} entries {owner, serial, state, stubMm, kept}: loc or plot and number of the hair; 'out', 'snapped' or 'cut'; length that stands on the skin today [mm]; true when its outer part is still in the loc. The same list is returned until something changes [none]
  * @equation see `stateAt` in ledger.js
  * @source ledger.js
  * @limits host-kept-hair, and those of `stateAt`
  */
 lost(){
  const {ledger,day}=this.scalp,{known,away}=this
  if(known.size===ledger.size&&known.day===day&&known.away===away.size&&known.from===ledger)return known.list
  const last=new Map()
  for(const event of ledger.toJSON().events)if(event.day<=day)last.set(event.hair,event)
  const list=[],by=new Map()
  for(const [hair,{type}] of last){
   const at=hair.lastIndexOf('/H'),owner=hair.slice(0,at),serial=Number(hair.slice(at+2))-1,life=this.life(owner,serial)
   if(!life)continue
   const {visibleMm}=ledger.stateAt(hair,day,life)
   const entry={owner,serial,state:type==='release'?'out':type==='break'?'snapped':'cut',stubMm:visibleMm??Infinity,kept:!away.has(hair)} // not a limit: a cut beyond the tip leaves the hair whole
   list.push(entry);by.set(hair,entry)
  }
  this.known={size:ledger.size,day,away:away.size,from:ledger,list,by}
  return list
 }
 /** What has become of one hair.
  * @param {string} hair - its name, for example L01.06/H0034 [none]
  * @returns {(object|null)} its entry of `lost`, or null for a hair that nothing has happened to
  * @equation none, bookkeeping
  * @source ledger.js
  * @limits as `lost`
  */
 fate(hair){this.lost();return this.known.by.get(hair)??null}

 // ---- What it tells -------------------------------------------------------

 /** Place on the resting scalp of the skin that now lies under a point.
  * @param {number[]} point - a point on or near the skin [mm]
  * @returns {number[]} side and front to back coordinate [rad]
  * @equation place of p - D, D = movement of the skin under p
  * @source `lift` in index.js, `headMap` in carry.js
  * @limits none
  */
 placeUnder(point){
  const {scalp}=this,d=[0,0,0],uv=[0,0]
  scalp.lift(point,d)
  scalp.built.map.placeOf(point.map((x,k)=>x-d[k]),uv)
  return uv
 }
 /** What is known about the root of one hair.
  * @param {string} owner - name of its loc or plot [none]
  * @param {number} serial - number of the hair [none]
  * @returns {object} {phase, depthMm, turnDeg, exitDeg, wideUm, thinUm, holdN, snapN, weak}: 'growing', 'shrinking', 'resting' or 'ready to fall'; depth of the bulb [mm]; bend of the root and its angle to the skin [deg]; widths of the hair [um]; pull at which the root lets go and pull at which the hair snaps, over its whole length [N]; true for a hair with a damaged place [none]
  * @equation see `hairLaw` in strand.js
  * @source follicle.js, strand.js
  * @limits drawn from the measured spread between hairs, nobody has measured this one
  */
 rootFacts(owner,serial){
  const {scalp,told}=this,hair=scalp.nameOf(owner,serial)
  if(told.scalp===scalp&&told.hair===hair)return told.facts
  const slot=scalp.locs.get(owner)?.strand??scalp.plots.get(owner),{points,stride,steps,lengths}=scalp.drawn(slot),j=serial*(steps+1)*stride,pore=Array.from(points.subarray(j,j+3))
  const root=scalp.hairRoot({owner,serial,pore,end:pore,contour:lengths[serial]}),{records}=scalp.learn(owner),one={u:[root.uv[0]],v:[root.uv[1]]}
  for(const key of ['wide','thin','holdFactor','phase','weak'])one[key]=[root[key]]
  const law=hairLaw(one,scalp.settings,{contour:[root.contour],generation:[root.generation]})
  const facts={phase:phaseNames[root.phase],depthMm:records.depth[serial],turnDeg:records.turn[serial],exitDeg:records.angle[serial],wideUm:root.wide,thinUm:root.thin,holdN:law.hold[0],snapN:law.breakN[0],weak:!!law.weak[0]}
  this.told={scalp,hair,facts}
  return facts
 }

 /** The numbers for the screen.
  * @returns {object} {kind, loc, hair, pullN, handN, peakN, liftMm, slideMm, turnDeg, hairs, pulling, topTenthShare, largestN, pressN, pressMm, slipping, gripMm, coilMm, stretchMm, slipMm, lost}: see `tell` in index.js; peakN = highest pull since the hand took hold [N, mm, deg, none]
  * @equation none, bookkeeping
  * @source index.js
  * @limits none; none of these numbers says what is good or bad for a person
  */
 get readings(){
  const {kind,loc,hair,pullN,handN,liftMm,slideMm,turnDeg,hairs,pulling,topTenthShare,largestN,pressN,pressMm,slipping,gripMm,coilMm,stretchMm,slipMm,lost}=this.scalp.readings
  return {kind,loc,hair,pullN,handN,peakN:this.peakN,liftMm,slideMm,turnDeg,hairs,pulling,topTenthShare,largestN,pressN,pressMm,slipping,gripMm,coilMm,stretchMm,slipMm,lost:{...lost}}
 }
 /** The movement of the skin for the viewer.
  * @returns {(object|null)} {levels: [wide grid, fine grid or null]}, copies; null when the skin is at rest [mm, ratio]
  * @equation none, bookkeeping
  * @source index.js
  * @limits scalp-every
  */
 get skin(){
  const {scalp}=this
  return scalp.moved||scalp.levels[1]?{levels:scalp.levels.map(level=>level&&{...level,data:level.data.slice()})}:null
 }
 /** The guide for which the viewer makes the hair: the present shape with its root at rest.
  * @param {object} h - guide now [mm]
  * @returns {object} h itself when its root is at rest, or a copy with another line [mm]
  * @equation solves p' = p + w (O + s + M (p - O) - p) for p, w = 1 / (1 + (x / (6 + 0.95 r))^5)
  * @source inverse of `follow` in sim-engine.js
  * @limits none
  */
 basis(h){
  const root=this.scalp.rootOf(h.id)
  if(!root)return h
  const {origin:o,shift:s,matrix:M}=root,step=h.L/(h.line.length-1)
  const line=h.line.map((p,j)=>{
   const w=1/(1+(j*step/(6+.95*h.r))**5),A=Array.from(M,(x,i)=>w*x+(i%4===0?1-w:0)),b=p.map((x,k)=>x-o[k]-w*s[k])
   return solve3(A,b).map((x,k)=>x+o[k])
  })
  return {...h,line,_mat:h._mat,_start:h._start}
 }

 // ---- Saving --------------------------------------------------------------

 /** Everything that the next step depends on.
  * @returns {object} plain data; typed arrays are copies [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits as `snapshot` in index.js
  */
 snapshot(){return {scalp:this.scalp.snapshot(),pieces:structuredClone(this.pieces),away:[...this.away],count:this.count,peakN:this.peakN,since:structuredClone(this.since)}}
 /** The same for a file.
  * @returns {object} plain data without typed arrays [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits as `packed` in index.js
  */
 toJSON(){return packed(this.snapshot())}
}

/** Reads the part of a file that `toJSON` has written.
 * @param {*} record - what the file says [none]
 * @returns {object} data for `plant` [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits checks names, sizes and numbers; whether it fits the case shows when it is planted
 */
export function readHost(record){
 const saved=unpacked(record),fail=what=>{throw Error('The scalp in this file is damaged: '+what)}
 /** Looks for numbers that are none, anywhere in the data.
  * @param {*} x - plain data [none]
  * @returns {boolean} true when every number is one
  * @equation none, bookkeeping
  * @source this file
  * @limits endless numbers are allowed, a slack leash has one
  */
 const sound=x=>typeof x==='number'?!Number.isNaN(x):ArrayBuffer.isView(x)?x.every(v=>!Number.isNaN(v)):x&&typeof x==='object'?Object.values(x).every(sound):true
 if(!saved||typeof saved!=='object'||!saved.scalp?.ledger)fail('parts are missing')
 if(!validPieces(saved.pieces))fail('loose pieces')
 if(!Array.isArray(saved.away)||!saved.away.every(x=>typeof x==='string')||!Number.isSafeInteger(saved.count)||!(saved.peakN>=0)||!saved.since)fail('lost hairs')
 if(!sound(saved))fail('a number is missing')
 return saved
}

/** Solves three equations.
 * @param {number[]} A - matrix by rows [none]
 * @param {number[]} b - right side [mm]
 * @returns {number[]} x with A x = b [mm]
 * @equation Cramer's rule
 * @source linear algebra
 * @limits the matrix must not be singular; here it is a mix of a turn and the unit matrix, singular only at a half turn
 */
function solve3(A,b){
 const [a,c,d,e,f,g,h,i,j]=A,p=f*j-g*i,q=g*h-e*j,r=e*i-f*h,det=a*p+c*q+d*r
 return [(b[0]*p+c*(g*b[2]-b[1]*j)+d*(b[1]*i-f*b[2]))/det,(a*(b[1]*j-g*b[2])+b[0]*q+d*(e*b[2]-b[1]*h))/det,(a*(f*b[2]-b[1]*i)+c*(b[1]*h-e*b[2])+b[0]*r)/det]
}
