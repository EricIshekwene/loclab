// The shape in which the locs of a head hang at rest.
//
// The generator draws every loc as a line that leaves the scalp, bends over and falls down. Such a line looks
// right, but it is not the shape in which a springy, heavy loc would stay: touched by a hand, it slid off its
// neighbours or fell over, and never came back. So once all locs are drawn, they are let down here. Each one
// bends by its own stiffness, falls by its own weight, and lies on the head and on the other locs, until all of
// them have found a calm place. That takes 24 rounds for the whole head. The pose that comes out is the one in
// which the case stands still, and to which every loc swings back.
//
// It is worked out with the rods of rods.js, the same that move the locs later. Three things differ here:
// nothing rubs, so that no loc hangs on a neighbour by friction alone; a loc bends more easily, because hair
// that is bent for weeks takes on most of the bend; and a loc without any weight would not be straight, but
// has small bends of its own.
import {uniform} from '../cycles.js'
import {rootKeys} from '../hair/settings.js'
import {contentKey} from '../section-key.js'
import {blocksOf} from './regions.js'
import {pinOf,Rods,stiffPart,strain} from './rods.js'

const {abs,ceil,cos,floor,hypot,max,min,round,sin,sqrt,PI}=Math

/** Numbers of this file.
 * @returns {object} {keep: part of its stiffness with which a loc comes to rest [ratio]; plan: groups of rounds, each {number of rounds [none], longest way of a place in one round [mm], time for which a round stands [s], where two locs are closer than this every joint beside a piece of the other one counts as a place where they can touch [mm]}; brief: the same for a preview; apart: distance that locs keep from each other [mm]; near: pieces closer than this are followed [mm]; pressed: a loc that stays gives way when another one is this far inside of the room round it [mm]; moved: a loc looks for its place anew when its stem is drawn further than this from where it was [mm]; turns: how often more locs may have to give way [none]; still, again: where locs were made one, the whole plan is gone through up to `again` times while one of their joints still moves further than `still` in a round [mm, none]; grain: steps in which places are compared when a shape is looked up [1/mm]; waves: small bends of a loc without weight, see `Hanging.wave`: {long, spread: number of waves and how far it differs [rad/mm]; short: number of ripples [rad/mm]; ripple: their size against the waves [ratio]; lump: distance of irregular bends [mm]; lumps: their size against the waves [ratio]; size, least, more: size of the waves at the settings of the case [ratio]}}
 * @equation keep = 1 - 0.66
 * @source keep: bent hair keeps 0.66 of its bend 24 h after it is let go, 0.49 to 0.76 depending on the humidity, worked out from the recovery law of Wortmann et al. 2010, J Cosmet Sci 61:31 (https://library.scconline.org/v061n01/34). waves: the number and the size of the bends that the generator draws (`preset` in sim-engine.js). The rest are choices
 * @limits hang-keep, hang-waves, hang-rounds, hang-apart, hang-own
 */
export const choices={keep:.34,plan:[[24,4,.1,0],[8,4,.015,1]],brief:[[3,6,.1,0],[2,4,.015,1]],apart:.1,near:.3,pressed:.15,moved:.05,turns:6,still:.3,again:6,grain:1e7,
 waves:{long:.095,spread:.039,short:.32,ripple:.35,lump:20,lumps:.55,size:.7,least:.24,more:.22}}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'hang-alone',where:'hang, Hanging.constructor',what:'At rest every loc carries its own weight, also where it lies on another loc or on the head. What touches at rest pushes on nothing until something moves.',why:'Then a loc is calm by itself. With pushes at rest a step for the whole head took 0.3 s instead of 0.04 s, and locs that stood on a knife edge fell by up to 86 mm at the first touch nearby.',effect:'A loc that is taken away from under another one does not let it sink. Lifting a pile feels lighter by what lies on top of it.',evidence:'assumption'},
 {id:'hang-keep',where:'choices.keep, Hanging.constructor',what:'While a loc finds its place at rest it bends with 0.34 of its stiffness. Once it is there, the bend that it has counts as its natural one.',why:'Hair that hangs bent for long takes on most of the bend. For single hairs that was measured over a day. Nobody has measured it for a loc that hangs for months.',effect:'With the full stiffness the locs would stand off the head in wider arches, with none at all they would fall straight down from their stems.',evidence:'assumption'},
 {id:'hang-waves',where:'choices.waves, Hanging.wave',what:'A loc without weight would have waves of about 66 mm, ripples of about 20 mm and irregular bends. Their size follows the settings for bend and variation. They belong to the hair: they stay where they are in it when new hair grows at the root.',why:'No loc is as straight as a ruler, and how much a loc bends without its weight was never measured.',effect:'They decide how wavy a head looks. Their number and size are those of the drawn lines of older versions.',evidence:'assumption'},
 {id:'hang-rounds',where:'choices.plan, hang, Hanging.round, Hanging.falling',what:'All locs look for their place together, in 24 rounds. In one round no place of a loc moves further than 4 mm. Where locs were made one, up to five times 24 more follow while these still move by more than 0.3 mm in a round.',why:'A whole head takes 2 to 5 s with it.',effect:'The shape at rest is calm, but not the only one. With five times as many rounds half of the locs end less than 1.5 mm away on the first day and less than 6 mm after 240 days, one in ten more than 10 and 17 mm. Locs that lie close overlap by up to 0.3 mm, two long ones above the foot of the bust by 0.45 mm after 240 days, and lie up to 0.2 mm deep in the skin.',evidence:'derived'},
 {id:'hang-apart',where:'choices.apart, Hanging.spaceFor',what:'Locs come to rest at least 0.1 mm apart, and do not rub on each other or on the head while they look for their place.',why:'Then their surfaces do not run into each other in the picture, and no loc hangs on a neighbour by friction alone.',effect:'None that could be seen.',evidence:'assumption'},
 {id:'hang-stem',where:'hang, Rod.constructor',what:'The first part of a loc, its stem, stays as the generator drew it: about 16 mm, in a loc of real hairs up to where 95 % of its root hairs are fixed, in one that was made one with others at most up to where it comes to them.',why:'What holds a loc up at its root was never measured. There it is a tent of single hairs, which the scalp works out.',effect:'How steeply a loc leaves the skin comes from the generator. Where three locs were twisted into one at the crown, one of them comes to lie up to 1.7 mm deep in the foot of the loc behind it, because that foot cannot give way.',evidence:'assumption'},
 {id:'hang-own',where:'hang, staying, moved, Hanging.pressed, choices.pressed, choices.moved, choices.turns',what:'A loc that got its own values looks for its place among the others, which stay as they are without these values. A loc gives way only when it is pressed by more than 0.05 mm, or when the generator drew its stem more than 0.05 mm further on.',why:'Else a change of one loc would move all of them by some mm, and the whole head would have to be drawn again.',effect:'A loc that was made thicker does not push its neighbours aside as long as there is another way for it, and a neighbour does not sink down when a loc below it gets thinner.',evidence:'assumption'},
 {id:'hang-live',where:'Simulation.set, Simulation.pause',what:'While physics runs, gravity, stiffness and weight of the locs act at once, and the locs keep the natural bends that they had before. Only when physics stops are the locs laid anew with the new value, as they would be on still hair.',why:'It takes 2 to 5 s to lay a whole head anew, and a clock that runs can not wait for that. What a loc takes on in weeks is not there in a second either.',effect:'While physics runs, the locs hang elsewhere than they do afterwards. With the slider at 1 instead of 0.52 half of all locs of a full head move by more than 21 mm, and by more than 33 mm once they are laid anew. A long loc can rise further while physics runs.',evidence:'derived'},
 {id:'hang-brief',where:'choices.brief, carried, hang',what:'While a slider moves, the locs start from the shape that was seen last and get 5 rounds.',why:'A preview has to come within a second.',effect:'When the slider is let go, some locs move on by a few mm. After a large jump of a slider in one go it can be 20 mm.',evidence:'derived'}
]

/** Settings of the scalp that decide how stiff and how heavy the locs are, and with that how they hang.
 * @type {string[]} full names, as in the settings of a case [none]
 * @equation none, bookkeeping
 * @source `locStiffness`, `ownStiffness`, `ownWeight` and `wetDensity` in carry.js
 * @limits none
 */
export const hangKeys=['hairWide','hairThin','hairSpread','hairModulus','weakShare','wetness','locBend'].map(key=>'scalp.'+key)
/** All settings of a case by which its locs hang: after a change of one of them they have to be laid anew.
 * @param {boolean} own - true for locs of real hairs, which bring their own weight and stiffness [none]
 * @returns {string[]} full names [none]
 * @equation for locs of real hairs gravity, how firm all locs are, how wet they are, and everything that makes their hairs other ones, because these locs grow anew then
 * @source `locStiffness`, `ownStiffness` and `ownWeight` in carry.js, `firmness` in rods.js, `rootKeys` in lab/hair/settings.js
 * @limits carry-own-hairs
 */
export const restKeys=own=>own?['gravity','stiffness','scalp.wetness',...rootKeys]:['gravity','stiffness','density',...hangKeys]

/** The air takes nothing from the speed of a loc: between two rounds it has none.
 * @returns {number} share of the speed that the air takes per second [1/s]
 * @equation 0
 * @source every round starts from rest
 * @limits none
 */
const still=()=>0

/** All locs of a head on their way to rest: the rods of rods.js without friction, without a hand and without speed. */
export class Hanging extends Rods{
 /** Takes the locs as they are drawn.
  * @param {object[]} strands - guides: id, L, r, radii, rest = the drawn line, line = where the search begins; stays = true for a loc that is in its place already [mm]
  * @param {object} options - the case [see below]
  * @param {object} options.engine - `LabEngine` [none]
  * @param {object} options.settings - settings of the case: gravity, stiffness, damping, density, bend, variation [as in lab/settings.js]
  * @param {object} options.scalp - scalp settings [as in settings.js]
  * @param {Function} options.stemOf - how far up the root hairs of a loc reach, stemOf(h) [mm]
  * @param {Function} options.holdOf - how firmly they hold it, holdOf(h) = {at, tip, spin}, see `rootHold` in carry.js [mm, N mm/rad]
  * @param {object[]} options.links - ties between locs that have grown together, as they are in the drawn lines [as in rods.js]
  * @returns {Hanging} the locs, each with a part of its stiffness and with its small natural bends
  * @equation stiffness x keep, of the loc and of its root; natural bend from `wave`, and none at the root: without any weight the root hairs would hold the stem as it is drawn
  * @source this file
  * @limits hang-keep, hang-alone, hang-stem
  */
 constructor(strands,{engine,settings,scalp,stemOf,holdOf,links=engine.links(strands,settings)}){
  const {gravity,stiffness,density}=settings,places=strands.reduce((sum,h)=>sum+2*h.line.length,0)
  super({strands,settings,base:{gravity,stiffness,density},scalp,ground:engine.ground(strands,null,places,blocksOf(strands,scalp)),links,stemOf,holdOf})
  this.between=this.onSkin=0;this.weight=[0,0,-gravity*1000]
  for(const rod of this.rods){
   rod.sunk.fill(0);rod.stays=!!rod.strand.stays;rod.swing(true)
   rod.stiff[0]*=choices.keep;rod.own.fill(0,0,3)
   for(let k=rod.stem;k<rod.n;k++)rod.stiff[k]*=choices.keep
   this.wave(rod)
  }
 }
 /** Room that two locs need: here they have to come clear of each other, also where they are drawn into one another.
  * @param {number} wide - sum of their radii [mm]
  * @returns {number} distance of their middle lines [mm]
  * @equation wide + `choices.apart`
  * @source this file
  * @limits hang-apart
  */
 spaceFor(wide){return wide+choices.apart}
 /** Lists the pairs of pieces that could touch. Locs that somebody made one loc lie in each other on purpose, and do not push each other apart where they do.
  * @param {number} dt - see `Rods.pair` [s]
  * @param {object[]} which - see `Rods.pair` [none]
  * @returns {undefined} fills pairs, until and close
  * @equation left out: both pieces are among the `pieces` with which their loc lies in the others, see `unite` in sim-engine.js
  * @source `clearance` leaves out the same ones
  * @limits none
  */
 pair(dt,which){
  super.pair(dt,which)
  const {rods,pairs,until}=this
  if(!rods.some(rod=>rod.strand.part))return
  /** Does a piece of a loc lie in the others with which it was made one?
   * @param {(object|undefined)} part - what the loc is of them [as named there]
   * @param {number} i - number of the piece [none]
   * @returns {boolean} true between its first and its last such piece [none]
   * @equation first <= i <= last
   * @source `pieces` of `part`, see `unite` in sim-engine.js
   * @limits none
   */
  const lies=(part,i)=>!!part&&i>=part.pieces[0]&&i<=part.pieces[1]
  let kept=0
  for(let k=0,q=0;k<this.many;k++,q+=4){
   const {part}=rods[pairs[q]].strand,other=rods[pairs[q+2]]
   if(lies(part,pairs[q+1])&&lies(other.strand.part,pairs[q+3])&&part.with.includes(other.id))continue
   until[kept]=until[k]
   for(let c=0;c<4;c++)pairs[4*kept+c]=pairs[q+c]
   kept++
  }
  this.many=kept
 }
 /** Gives a loc the small bends that it would have without any weight.
  * @param {object} rod - the loc [none]
  * @returns {undefined} fills its natural bends from the stem on
  * @equation see `wavesOf`
  * @source this file
  * @limits hang-waves
  */
 wave(rod){rod.own.set(wavesOf(rod,this.settings).subarray(3*rod.stem),3*rod.stem)}
 /** One round of the search: all locs take one step towards their place, each with everything that it touches.
  * @param {number} t - time for which the round stands: a long one leaves weight and bend alone to say where a loc goes, a short one holds it by its mass, so that only what overlaps moves [s]
  * @param {number} most - longest way of any place [mm]
  * @returns {number} longest way that a place has moved [mm]
  * @equation one solve of `Rods.piece` from rest: m (x - o) / t^2 = weight - slope of the bending energy + pushes of contacts
  * @source implicit Euler, see rods.js
  * @limits hang-rounds
  */
 round(t,most){
  const {rods,head,weight}=this,both={from:head,to:head},busy=[],moving=rods.filter(rod=>!rod.stays)
  this.guard=max(choices.near,2*most)
  for(const rod of rods){rod.settled=rod.stays;rod.awake=!rod.stays;rod.v.fill(0);rod.seen.set(rod.x);rod.speed=rod.stays?0:most/(3*t);rod.change=rod.due=0}
  // What stays was compared with all others in the first round.
  if(this.paired&&moving.length<rods.length){for(const rod of rods)rod.renew=rod.awake;this.pair(t,moving)}
  else{this.paired=false;this.look(t)}
  for(const rod of moving){
   rod.begin(t,weight,both,0,still);rod.due=rod.free?Infinity:0;rod.leaning=false // not a limit: a loc without free joints cannot move
   rod.speed=most/t;this.feel(rod,t,1)
  }
  this.meet();this.choose(busy)
  // A loc that stays has its part in the balance of what touches, and gives way to nothing.
  for(const rod of rods)if(rod.stays){rod.busy=true;rod.group=rod;rod.meets.length=0;rod.side.fill(0);rod.o.set(rod.x)}
  for(const rod of busy){rod.gather(t,0);this.stand(rod);this.touch(rod);this.tie(rod);rod.work()}
  this.together(busy)
  let way=0
  for(const rod of busy){rod.move(most);way=max(way,rod.end(t,both)*t)}
  return way
 }
 /** Several rounds of the same kind. It pauses after each of them.
  * @param {number} count - how many [none]
  * @param {number} most - longest way of any place in one of them [mm]
  * @param {number} t - time for which each of them stands [s]
  * @param {number} corner - how close two locs have to be so that every joint beside the other one counts, see `corners` in rods.js [mm]
  * @param {(object[]|null)} log - see `hang` [as in `hang`]
  * @returns {Generator<undefined>} moves the locs by one round each time; what it gives says nothing [none]
  * @equation see `round`
  * @source this file
  * @limits hang-rounds
  */
 *rounds(count,most,t,corner,log){this.corner=corner||-Infinity;for(let k=0;k<count;k++){const way=this.ground.run(()=>this.round(t,most));log?.push({way,overlap:this.overlap,touch:this.used,mended:this.mended});yield}}
 /** Are locs that somebody made one still on their way?
  * @returns {boolean} true when one of their joints moved further than `choices.still` in the last round; false when no locs were made one [none]
  * @equation largest change of a coordinate
  * @source this file
  * @limits hang-rounds
  */
 falling(){return this.rods.some(rod=>rod.strand.part&&!rod.stays&&rod.x.some((v,c)=>abs(v-rod.seen[c])>choices.still))}
 /** Locs that stay although a moving one is pressed into them.
  * @returns {object[]} locs, each once [none]
  * @equation dent = need - distance of the middle lines > `choices.pressed`; need = both radii + `choices.apart`
  * @source this file
  * @limits hang-own
  */
 pressed(){
  const out=new Set()
  this.meet()
  for(let k=0;k<this.used;k++){
   const {A,B,i,j,s,u,x,y,z,need}=this.contacts[k],a=3*i,b=3*j
   if(A.stays===B.stays)continue
   let far=0;for(let c=0;c<3;c++)far+=(A.x[a-3+c]+s*(A.x[a+c]-A.x[a-3+c])-B.x[b-3+c]-u*(B.x[b+c]-B.x[b-3+c]))*(c?c>1?z:y:x)
   if(need-far>choices.pressed)out.add(A.stays?A:B)
  }
  return [...out]
 }
 /** The whole search. Where some locs stay, the others go round them. One that cannot be avoided joins the search, and all that move look once more.
  * @param {number[][]} plan - groups of rounds, as in `choices.plan` [as named there]
  * @param {(object[]|null)} log - see `hang` [as in `hang`]
  * @returns {Generator<number>} moves the locs by one round each time, and gives the part of the plan that is done. When they look once more it begins at 0 again [share]
  * @equation see `round`; done = rounds so far / rounds of the plan
  * @source this file
  * @limits hang-rounds, hang-own
  */
 *search(plan,log){
  const all=plan.reduce((sum,[count])=>sum+count,0)
  for(let turn=0;;turn++){
    // Locs that somebody made one can have a long way to fall, and lie on others for a while before they roll off.
    for(let k=0;k<choices.again&&(!k||this.falling());k++){
     let done=0
     for(const part of plan)for(const _ of this.rounds(...part,log))yield ++done/all
    }
    const more=turn<choices.turns?this.ground.run(()=>this.pressed()):[]
   if(!more.length)return
   for(const rod of more)rod.stays=false
   // Locs that have grown together move together.
   for(let all=false;!all;){all=true;for(const {A,B} of this.ties)if(A.stays!==B.stays){A.stays=B.stays=all=false}}
  }
 }
}

/** The small bends that a loc would have without any weight.
 * @param {object} rod - the loc [none]
 * @param {object} settings - settings of the case: bend, variation [as in lab/settings.js]
 * @returns {Float64Array} bend about two directions and twist of every joint from the stem on, 3 numbers each, for directions across its pieces that start at the root as in `frame` of rods.js [none]
 * @equation slopes of the line across its mean direction, at the distance y from the tip: size (sin(k y + p) + 0.35 sin(0.32 y + q) + lump(y)), and the same with a cosine and other numbers to the second side; size = 0.7 bend (0.24 + 0.22 variation) (1 +- 0.46 variation), k = 0.095 +- 0.039 per mm; lump = smooth line through a chance number every 20 mm; p, q, r and the numbers belong to the seed of the loc
 * @source form and size as in `preset` of sim-engine.js
 * @limits hang-waves
 */
export function wavesOf(rod,{bend,variation}){
 const {n,stem,x,long,strand:{seed}}=rod,{waves:w}=choices,own=new Float64Array(3*(n+1))
 /** A chance number of this loc.
  * @param {number} k - which one [none]
  * @returns {number} between 0 and 1 [none]
  * @equation see `uniform` in lab/cycles.js
  * @source the seed of the loc
  * @limits none
  */
 const draw=k=>uniform(seed,k,0x5f3a91c7)
 const turn=2*PI*min(1,4*variation),size=w.size*bend*(w.least+w.more*variation)*(1+.46*variation*(2*draw(0)-1)),wave=w.long+w.spread*(2*draw(1)-1),[p,q,r]=[2,3,4].map(k=>turn*draw(k)) // not a limit: without variation all locs bend alike
 /** Irregular bend at one place.
  * @param {number} y - distance from the tip [mm]
  * @param {number} salt - which of the two sides [none]
  * @returns {number} slope against that of the waves [ratio]
  * @equation smooth step between two chance numbers, one every 20 mm
  * @source this file
  * @limits hang-waves
  */
 const lump=(y,salt)=>{const t=y/w.lump,i=floor(t),f=t-i,s=f*f*(3-2*f),a=w.lumps*(2*uniform(seed,i,salt)-1),b=w.lumps*(2*uniform(seed,i+1,salt)-1);return a+s*(b-a)}
 const line=new Float64Array(x.length),across=new Float64Array(x.length)
 let y=0;for(let j=1;j<=n;j++)y+=long[j]
 for(let j=1;j<=n;j++){
  const z=y-long[j]/2,a=size*(sin(wave*z+p)+w.ripple*sin(w.short*z+q)+lump(z,0x2b7e1516)),b=size*(cos(.84*wave*z+r)+w.ripple*cos(w.short*z+p)+lump(z,0x28aed2a6)),l=long[j]/sqrt(1+a*a+b*b)
  line[3*j]=line[3*j-3]+a*l;line[3*j+1]=line[3*j-2]+b*l;line[3*j+2]=line[3*j-1]+l
  y-=long[j]
 }
 rod.x=line;rod.frame(across);rod.x=x
 for(let k=stem;k<n;k++){const S=strain(line,across,k);for(let c=0;c<3;c++)own[3*k+c]=S[c]}
 return own
}

/** The shapes found last, by everything that decides them: going back to a case costs nothing, and the locs of the first day, by which the hairs of every later day are measured, hang only once.
 * @type {Map<string, Float64Array[]>} places of the joints of all locs, 3 per joint, the oldest first [mm]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
const found=new Map(),mostFound=12 // not a limit: an older shape is worked out again, with the same result
/** Shapes that were worked out before the page opened, by the same names. They stay for good.
 * @type {Map<string, Float64Array[]>} places of the joints of all locs, 3 per joint [mm]
 * @equation none, bookkeeping
 * @source `packShapes`
 * @limits none
 */
const ready=new Map()
/** The shapes found last in one file, so that a page can start with them and does not have to look for them again.
 * @returns {Uint8Array} length of the list as one number of 4 bytes, 4 empty bytes, the list: for every shape its name and how many numbers each loc has, then all numbers with 8 bytes each [none, mm]
 * @equation none, bookkeeping
 * @source lab/assets.mjs writes the file for the head that LocLab opens with
 * @limits none
 */
export function packShapes(){
 const list=JSON.stringify([...found].map(([name,lines])=>[name,lines.map(x=>x.length)])),text=new TextEncoder().encode(list.padEnd(8*ceil(list.length/8))),numbers=[...found.values()].flat(),out=new Uint8Array(8+text.length+8*numbers.reduce((sum,x)=>sum+x.length,0))
 new DataView(out.buffer).setUint32(0,text.length,true);out.set(text,8)
 let at=8+text.length
 for(const x of numbers){out.set(new Uint8Array(x.buffer,x.byteOffset,x.byteLength),at);at+=x.byteLength}
 return out
}
/** Takes over the shapes of such a file. A shape counts only for the locs, the settings and the version for which it was found.
 * @param {ArrayBuffer} file - what `packShapes` gave [none, mm]
 * @returns {number} how many shapes are known by now [none]
 * @equation none, bookkeeping
 * @source `packShapes`
 * @limits none
 */
export function unpackShapes(file){
 const size=new DataView(file).getUint32(0,true),list=JSON.parse(new TextDecoder().decode(new Uint8Array(file,8,size)))
 let at=8+size
 for(const [name,counts] of list)ready.set(name,counts.map(n=>{const x=new Float64Array(file,at,n);at+=8*n;return x}))
 return ready.size
}

/** Everything that decides where the locs come to rest, as one short name.
 * @param {object[]} strands - guides as drawn [mm]
 * @param {object} options - the case, see `hang` [see below]
 * @param {object} options.settings - settings of the case [as in lab/settings.js]
 * @param {object} options.scalp - scalp settings, all of them [as in settings.js]
 * @param {object[]} links - ties between locs that have grown together [as in rods.js]
 * @param {number[]} stems - how far up the root hairs of each loc reach [mm]
 * @param {object[]} holds - how firmly they hold it, see `rootHold` in carry.js [mm, N mm/rad]
 * @param {(Map<string, object>|null)} among - see `hang` [mm]
 * @returns {string} name [none]
 * @equation see `contentKey` in lab/section-key.js; places and radii in steps of 1e-7 mm, because two browsers can differ in the last digits of a drawn line
 * @source this file
 * @limits none
 */
function nameOf(strands,{settings,scalp},links,stems,holds,among){
 const {gravity,stiffness,density,bend,variation}=settings
 /** A length without its last digits.
  * @param {number} x - the length [mm]
  * @returns {number} whole number of steps; never the negative zero, which would give another name [1e-7 mm]
  * @equation none
  * @source this file
  * @limits none
  */
 const rough=x=>round(x*choices.grain)+0
 return contentKey(JSON.stringify([gravity,stiffness,density,bend,variation,hangKeys.map(key=>scalp[key.slice(6)]),blocksOf(strands,scalp),choices,links,strands.map((h,i)=>[h.seed,h.width,h.depth,h.patch?h.patchBoxes:0,rough(stems[i]),Object.values(holds[i]??{}).map(rough)])]),
  ...strands.flatMap(h=>[h.line.flat().map(rough),Array.from(h.radii,rough),h.inside?.mass??[],h.inside?.bend??[],among?.get(h.id)?._laid??[]].map(list=>Float64Array.from(list)))) // not a limit: an older loc doesn't know its hairs
}
/** The places of a line, joint by joint.
 * @param {Float64Array} x - places, 3 per joint [mm]
 * @returns {number[][]} the same as a list of points [mm]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
const pointsOf=x=>Array.from({length:x.length/3},(_,j)=>[x[3*j],x[3*j+1],x[3*j+2]])
/** Are two lists of numbers the same?
 * @param {(ArrayLike<number>|undefined)} a - one list [as given]
 * @param {(ArrayLike<number>|undefined)} b - the other one [as given]
 * @returns {boolean} true also when both are missing [none]
 * @equation none
 * @source this file
 * @limits none
 */
const equal=(a,b)=>a===b||!!a&&!!b&&a.length===b.length&&Array.prototype.every.call(a,(x,i)=>x===b[i])
/** Did the generator draw the stem of a loc at another place than before?
 * @param {number[][]} line - points of the loc as it is drawn now [mm]
 * @param {number[][]} before - points of the loc as it was drawn then [mm]
 * @param {number} stemMm - how far up its root hairs reach [mm]
 * @returns {boolean} true when a joint of the stem is further than `choices.moved` from its old place [none]
 * @equation distance of two points
 * @source geometry
 * @limits hang-own
 */
function moved(line,before,stemMm){
 const {stem}=stiffPart(line,stemMm)
 for(let j=0;j<=stem;j++)if(hypot(...line[j].map((v,c)=>v-before[j][c]))>choices.moved)return true
 return false
}
/** The stem of a loc: the first part, up to which its root hairs reach, and the joint of it about which they let it turn.
 * @param {number[][]} line - points of the loc [mm]
 * @param {number} stemMm - how far up its root hairs reach [mm]
 * @param {number} at - how far up it turns, see `rootHold` in carry.js [mm]
 * @returns {object} {stem, pin: numbers of both joints [none]; long: length of the piece before every joint of the stem [mm]}
 * @equation see `stiffPart` and `pinOf` in rods.js
 * @source rods.js
 * @limits rod-root
 */
function stemOf(line,stemMm,at){
 const {stem}=stiffPart(line,stemMm),long=Array.from({length:stem+1},(_,j)=>j?hypot(...line[j].map((v,c)=>v-line[j-1][c])):0)
 return {stem,long,pin:pinOf(long,stem,at)}
}
/** The line of a loc whose stem is one stiff, straight body from the point on about which it turns.
 * @param {number[][]} line - points of the loc as drawn [mm]
 * @param {number} stemMm - how far up its root hairs reach [mm]
 * @param {number} at - how far up it turns [mm]
 * @param {number[][]} like - a line whose stem points the right way; the same line when left out [mm]
 * @returns {number[][]} new points: every piece keeps its length, and what comes after the stem is moved along [mm]
 * @equation joint j of the stem = pin + length from there up to it x direction from the pin to the last joint of the stem
 * @source geometry
 * @limits hang-stem
 */
export function straight(line,stemMm,at,like=line){
 const {stem,long,pin}=stemOf(line,stemMm,at),other=like===line?{stem,pin}:stemOf(like,stemMm,at),far=like[other.stem].map((v,c)=>v-like[other.pin][c]),size=hypot(...far),out=line.slice(0,pin+1).map(p=>p.slice())
 let arc=0
 for(let j=pin+1;j<=stem;j++){arc+=long[j];out.push(line[pin].map((v,c)=>v+arc*far[c]/size))}
 for(let j=stem+1;j<line.length;j++)out.push(line[j].map((v,c)=>v+out[stem][c]-line[stem][c]))
 return out
}
/** Which locs of a head are the same as without the own values of single locs, and can stay where they lie there.
 * @param {object[]} strands - guides as drawn, some of them with own values [mm]
 * @param {Map<string, object>} among - see `hang` [mm]
 * @param {object[]} links - ties between locs that have grown together: a and b = their places in `strands` [as in rods.js]
 * @param {number[]} stems - how far up the root hairs of each loc reach [mm]
 * @returns {Set<object>} those guides; never only one of two that are tied [none]
 * @equation same seed, length, root, radii, weight and stiffness, and a stem that is drawn at the same place
 * @source this file
 * @limits hang-own
 */
function staying(strands,among,links,stems){
 const stay=new Set(strands.filter((h,i)=>{const g=among.get(h.id);return !!g?._laid&&g.seed===h.seed&&g.L===h.L&&g._laid.length===3*h.line.length&&h.line[0].every((x,c)=>abs(x-g._laid[c])<1e-6)&&equal(h.radii,g.radii)&&equal(h.inside?.mass,g.inside?.mass)&&equal(h.inside?.bend,g.inside?.bend)&&!moved(h.line,g._drawn,stems[i])}))
 for(let size=-1;size!==stay.size;){size=stay.size;for(const {a,b} of links){const A=strands[a],B=strands[b];if(stay.has(A)!==stay.has(B)){stay.delete(A);stay.delete(B)}}}
 return stay
}
/** Where a loc begins to look for its place when it was seen on another day: it keeps its shape, counted from its tip, and new hair at the root lies as the generator draws it.
 * @param {object} h - guide as drawn for the new day: line, L, seed [mm]
 * @param {(object|undefined)} seen - guide of the same loc in the shape that was seen last: rest, L, seed [mm]
 * @param {number} stem - how far up its root hairs reach [mm]
 * @param {number} at - how far up it turns on them [mm]
 * @returns {number[][]} places of its joints [mm]
 * @equation direction of a piece = direction of the piece that had the same distance from the tip; of the stem the direction that it had; what is longer than the loc was, as drawn
 * @source hair grows at the root only
 * @limits hang-brief
 */
export function carried(h,seen,stem,at){
 if(!seen||seen.seed!==h.seed)return straight(h.line,stem,at)
 const {L}=h,line=straight(h.line,stem,at,seen.rest),before=seen.rest,step=L/(line.length-1),last=before.length-1,was=seen.L/last,out=[line[0].slice()]
 for(let j=1;j<line.length;j++){
  const from=seen.L-(L-(j-.5)*step),old=from>stem&&j*step>stem,l=old?before:line,i=old?min(last,floor(from/was)+1):j,a=l[i-1],b=l[i],s=old?step/was:1,o=out[j-1] // not a limit: the last piece ends at the tip
  out.push(o.map((v,c)=>v+s*(b[c]-a[c])))
 }
 return out
}
/** Where the search begins with a loc.
 * @param {object} h - guide as drawn now [mm]
 * @param {number} stemMm - how far up its root hairs reach [mm]
 * @param {number} at - how far up it turns on them [mm]
 * @param {boolean} stays - true when it lies in its place already [none]
 * @param {(object|undefined)} before - the same loc in the head without own values, see `hang` [mm]
 * @param {(object|undefined)} seen - the same loc as it was seen last, see `hang` [mm]
 * @returns {object} the guide with the line from which it starts, and with the way in which its stem is drawn as its rest: what `Hanging` takes [mm]
 * @equation see `carried`
 * @source this file
 * @limits hang-own, hang-brief
 */
function begin(h,stemMm,at,stays,before,seen){
 const laid=before?._laid&&pointsOf(before._laid),rest=straight(h.line,stemMm,at)
 return stays?{...h,line:laid,rest,stays}:{...h,line:carried(h,laid?{...before,rest:laid}:seen,stemMm,at),rest}
}
/** Lets the locs of a case hang down until they are at rest, one round at a time. Between two rounds somebody else can have the processor, or give up: nothing has changed then.
 * @param {object[]} strands - fresh guides, all of one case: id, seed, L, r, radii, line = as drawn, width, depth; they get their lines at rest [mm]
 * @param {object} options - the case [see below]
 * @param {object} options.engine - `LabEngine` [none]
 * @param {object} options.settings - settings of the case [as in lab/settings.js]
 * @param {object} options.scalp - scalp settings, all of them [as in settings.js]
 * @param {Function} options.stemOf - how far up the root hairs of a loc reach, stemOf(h) [mm]
 * @param {Function} options.holdOf - how firmly they hold it, holdOf(h) = {at, tip, spin}, see `rootHold` in carry.js [mm, N mm/rad]
 * @param {(Map<string, object>|null)} options.seen - for a preview: guides in the shape that was seen last, by name of the loc; null for the shape of the case [mm]
 * @param {(Map<string, object>|null)} options.among - for a head in which single locs have their own values: the guides of the same head without these values, at rest, by name of the loc; null when no loc has any [mm]
 * @param {(object[]|null)} log - receives one entry per round: longest way, deepest overlap of two locs, number of places that touch, locs whose numbers broke [mm, mm, none, none]
 * @returns {Generator<number>} gives the part of the rounds that is done after each of them, see `search`; at the end it changes `line` of every guide, and keeps the same places in the hidden `_laid` of each, 3 per joint, and the line as it was drawn in `_drawn`. A shape that is known already needs no round [share]
 * @equation least of bending energy + weight x height, with no two bodies in the same place; every loc keeps its first point and its length
 * @source elastic rods under their own weight (rods.js). The result depends on nothing but the case: the same case hangs the same way again, whatever was open before
 * @limits hang-alone, hang-keep, hang-rounds, hang-stem, hang-brief, hang-own; for a head that stands upright
 */
export function *hanging(strands,{engine,settings,scalp,stemOf,holdOf,seen=null,among=null},log=null){
 if(!strands.length)return
 const stems=strands.map(stemOf),holds=strands.map(holdOf),links=engine.links(strands,settings),name=nameOf(strands,{settings,scalp},links,stems,holds,among),known=ready.get(name)??found.get(name) // not a limit: a shape that nobody knows yet is looked for now
 let lines=known
 if(!lines){
  const stay=among?staying(strands,among,links,stems):new Set(),starts=strands.map((h,i)=>begin(h,stems[i],holds[i]?.at??0,stay.has(h),among?.get(h.id),seen?.get(h.id))),places=new Map(starts.map((h,i)=>[h,i]))
  const rods=new Hanging(starts,{engine,settings,scalp,stemOf:h=>stems[places.get(h)],holdOf:h=>holds[places.get(h)],links})
  yield* rods.search(seen?choices.brief:choices.plan,log)
  lines=rods.rods.map(rod=>rod.x)
 }
 if(known||!seen){
  found.delete(name)
  while(found.size>=mostFound)found.delete(found.keys().next().value)
  found.set(name,lines)
 }
 strands.forEach((h,i)=>{Object.defineProperties(h,{_drawn:{value:h.line,configurable:true},_laid:{value:lines[i],configurable:true}});h.line=pointsOf(lines[i])})
}
/** The same in one go.
 * @param {object[]} strands - as in `hanging` [mm]
 * @param {object} options - as in `hanging` [as named there]
 * @param {(object[]|null)} log - as in `hanging` [as named there]
 * @returns {undefined} changes the guides as `hanging` does
 * @equation see `hanging`
 * @source this file
 * @limits hang-rounds
 */
export function hang(strands,options,log=null){const steps=hanging(strands,options,log);while(!steps.next().done);}
/** The same locs, at rest in shapes that are already known: those of a file that another version has saved.
 * @param {object[]} strands - guides of the case [mm]
 * @param {Map<string, number[][]>} rests - line at rest of every loc, by its name [mm]
 * @returns {object[]} new guides, with everything that the old ones carry, also what is hidden; the old ones stay as they are [mm]
 * @equation none, bookkeeping
 * @source `checkedPose` in lab/case-file.js checks the lines
 * @limits none
 */
export function resting(strands,rests){
 /** A fresh copy of the line of one loc.
  * @param {string} id - its name [none]
  * @returns {number[][]} places of its joints [mm]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 const copy=id=>rests.get(id).map(p=>p.slice())
 /** One guide with its line from the file, and with those of its neighbours.
  * @param {object} h - the guide [mm]
  * @returns {object} a new one [mm]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 const laid=h=>{
  const own=Object.defineProperties({},Object.getOwnPropertyDescriptors(h))
  own.rest=copy(h.id);own.line=copy(h.id)
  // What carried them where they lay before.
  delete own._bed
  if(h._beside)Object.defineProperty(own,'_beside',{value:h._beside.map(g=>rests.has(g.id)?{...g,line:copy(g.id)}:g)})
  return own
 }
 return strands.map(laid)
}
