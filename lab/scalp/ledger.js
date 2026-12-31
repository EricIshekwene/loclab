// The diary of lost hairs. It keeps what happened to which hair on which day, and
// tells for any date what stands in that pore: the old hair, a stub that is growing
// out, nothing yet, or a new hair.
//  - A hair that snapped or was cut keeps its root. The stub gets longer as long as
//    the root is in its growing phase, and is replaced when that hair is shed.
//  - A hair that came out with its root leaves an empty pore. A new hair shows after
//    about four months and then follows its own life of growing, resting and falling.
// The same diary and the same date always give the same answer. Days are days of the
// case, as in lab/cycles.js.
import {uniform} from '../cycles.js'
import {constantsOf,evidence,normalQuantile} from './evidence.js'

const {max,min}=Math
const fixed=constantsOf()

/** Days until a new hair shows in an emptied pore.
 * @returns {object} {middle, spread, reach}: middle value, standard deviation, largest number of standard deviations [day, day, none]
 * @equation delay = 112 + 13.3 z, so that 90 % of the pores show a hair by day 129
 * @source scalp plan L16: visible by 129 days in 90 % of follicles, group means 112 to 139
 * @limits ledger-delay
 */
export const regrowth={middle:112,spread:(fixed.regrowthDays-112)/1.2816,reach:3}

/** Shortest and longest time of each phase of a hair.
 * @returns {object} {anagen, catagen, telogen}: growing, shrinking, resting [day]
 * @equation evenly spread between the two ends
 * @source lab/cycles.js and CYCLES.md, the same ranges
 * @limits ledger-own-life
 */
export const phaseDays={anagen:[730,1826],catagen:[12,16],telogen:[61,91]}

const kinds=['break','cut','release','slip']

/** Turns the name of a hair into a number for the random draws.
 * @param {string} text - name of the hair, for example L12/H0034 [none]
 * @returns {number} whole number from 0 to 2^32 - 1 [none]
 * @equation FNV-1a hash
 * @source public domain algorithm of Fowler, Noll and Vo
 * @limits two names can share a number, once in 4 billion
 */
function nameNumber(text){
 let hash=0x811c9dc5
 for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),0x01000193)
 return hash>>>0
}

/** The life of the hairs that follow in a pore after its hair was pulled out.
 * @param {string} hairId - name of the hair [none]
 * @param {number} lost - day on which the pore was emptied [day]
 * @param {number} rate - growth while growing [mm/day]
 * @returns {object} {delay, at}: days until the new hair shows; function that tells for a day the generation, the phase and the visible length [day, function]
 * @equation visible length = rate x (day - first visible day), up to the end of the growing phase
 * @source L16 for the first hair, phase times as in lab/cycles.js
 * @limits ledger-delay, ledger-own-life
 */
function newLife(hairId,lost,rate){
 const seed=nameNumber(hairId)
 /** One random number that depends on the hair, the day of the loss and the trait only.
  * @param {number} index - number of the hair since the loss [none]
  * @param {number} salt - names the trait [none]
  * @returns {number} evenly spread between 0 and 1 [none]
  * @equation hash
  * @source `uniform` in lab/cycles.js
  * @limits none
  */
 const draw=(index,salt)=>uniform(seed^Math.imul(lost,0x27d4eb2d),index,salt)+2**-33
 const z=max(-regrowth.reach,min(regrowth.reach,normalQuantile(draw(0,0x2545f491))))
 const delay=regrowth.middle+regrowth.spread*z
 /** What stands in the pore on a day.
  * @param {number} day - day of the case, not before the loss [day]
  * @returns {object} {generation, phase, grownMm, rate}: number of the hair since the loss, 0 before it shows; phase; length above the skin; present growth [none, none, mm, mm/day]
  * @equation as `newLife`
  * @source as `newLife`
  * @limits as `newLife`
  */
 const at=day=>{
  let left=day-lost-delay
  if(left<0)return {generation:0,phase:'empty',grownMm:0,rate:0}
  for(let generation=1;;generation++){
   const times=Object.values(phaseDays).map(([low,high],k)=>low+(high-low)*draw(generation,0x9e3779b9+k))
   const grownMm=rate*min(left,times[0])
   if(left<times[0])return {generation,phase:'anagen',grownMm,rate}
   if(left<times[0]+times[1])return {generation,phase:'catagen',grownMm,rate:0}
   if(left<times[0]+times[1]+times[2])return {generation,phase:'telogen',grownMm,rate:0}
   left-=times[0]+times[1]+times[2]
  }
 }
 return {delay,at}
}

/** Starts a diary, empty or from a saved one.
 * @param {object} saved - result of `toJSON`, or null for an empty diary [none]
 * @returns {object} the diary: record, stateAt, eventsOf, counts, undo, toJSON, size [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits ledger-own-life, ledger-delay, ledger-hidden, ledger-ready
 */
export function createLedger(saved=null){
 const log=[],byHair=new Map()

 /** Writes down what happened to one hair.
  * @param {object} event - {type, hair, arcMm, forceN}: break, cut, release or slip; name of the hair; length of the stub above the skin; pull at that moment [none, none, mm, N]
  * @param {number} day - day of the case [day]
  * @returns {boolean} true when it was written; false for a slip of the hand, which changes no hair
  * @equation none, bookkeeping
  * @source this file
  * @limits a stub of negative length or an unknown type is refused with a message
  */
 function record(event,day){
  const {type,hair,arcMm=0,forceN=null}=event // not a limit: a root that came out leaves no stub, and the pull is for the reader only
  if(!kinds.includes(type))throw RangeError(`Unknown event ${type}, wanted one of ${kinds.join(', ')}`)
  if(!Number.isFinite(day))throw RangeError(`Event without a day: ${day}`)
  if(type==='slip')return false
  if(typeof hair!=='string'||!hair)throw TypeError('An event needs the name of its hair, for example L12/H0034, so that it stays right when the hairs are counted anew')
  if(!(arcMm>=0&&Number.isFinite(arcMm)))throw RangeError(`Stub length ${arcMm} mm`)
  const entry={type,hair,day,arcMm:type==='release'?0:arcMm,forceN}
  log.push(entry)
  if(!byHair.has(hair))byHair.set(hair,[])
  byHair.get(hair).push(entry)
  return true
 }

 /** Events of one hair up to a day, in the order in which they took effect.
  * @param {string} hairId - name of the hair [none]
  * @param {number} day - last day to count [day]
  * @returns {Array} events, first by day, then as written [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 function eventsOf(hairId,day=Infinity){
  return (byHair.get(hairId)??[]).filter(e=>e.day<=day).sort((a,b)=>a.day-b.day) // not a limit: a hair without events has an empty list
 }

 /** What stands in a pore on a day.
  * @param {string} hairId - name of the hair [none]
  * @param {number} day - day of the case [day]
  * @param {(Function|object)} cycle - tells for a day the life of the untouched hair: {generation, phase, activeMm, rate}, as `cycleProduction` in lab/cycles.js does; or {at, startMm, rate} with that function, the length of the hair on day 0 and the usual growth [none, none, mm, mm/day]
  * @returns {object} {state, lengthMm, visibleMm, phase, rate, generation, since, ignored}: whole, stub, empty or new; length from the root to the tip; length above the skin, both null for a hair that was there on day 0 when `startMm` is not given; phase of the root; present growth; number of the hair in its pore; day of the last event that counted; events that could not have happened [none, mm, mm, none, mm/day, none, day, none]
  * @equation stub(day) = arc + grown(day) - grown(day of the event), as long as the same hair stands there
  * @source scalp plan L16; growth stops in the shrinking and resting phases, CYCLES.md
  * @limits ledger-hidden, ledger-own-life, ledger-impossible
  */
 function stateAt(hairId,day,cycle){
  const {at,startMm=null,rate=null}=typeof cycle==='function'?{at:cycle}:cycle??{}
  if(typeof at!=='function')throw TypeError('stateAt needs a function that tells the life of the untouched hair for any day')
  // cycles.js counts the growth since day 0. The hair that was there on day 0 is as long as its loc.
  const start=startMm??Infinity // not a limit: an unknown length is returned as null
  /** Life of the hair that the case started with, in the form used here.
   * @param {number} d - day of the case [day]
   * @returns {object} {generation, phase, grownMm, rate} [none, none, mm, mm/day]
   * @equation none, other names for the same numbers
   * @source lab/cycles.js, cycleProduction
   * @limits none
   */
  const born=d=>{const c=at(d);return {generation:c.generation,phase:c.phase,grownMm:c.activeMm,rate:c.rate}}
  let life=born,own=false,stub=null,since=null,ignored=0
  /** Length above the skin on a day, with the stub taken into account.
   * @param {number} d - day [day]
   * @returns {object} {now, visibleMm, cut}: life on that day; length; true while the stub still stands [none, mm, none]
   * @equation as `stateAt`
   * @source as `stateAt`
   * @limits none
   */
  const look=d=>{
   const now=life(d),cut=stub!==null&&now.generation===stub.generation
   return {now,cut,visibleMm:cut?stub.arcMm+now.grownMm-stub.grownMm:now.grownMm+(own||now.generation?0:start)}
  }
  for(const event of eventsOf(hairId,day)){
   const {now,visibleMm}=look(event.day)
   // Nothing can happen to a hair that is not there, and a cut beyond its tip misses it.
   if(!(visibleMm>0)||event.type!=='release'&&event.arcMm>=visibleMm){ignored++;continue}
   since=event.day
   if(event.type==='release'){
    stub=null;own=true
    life=newLife(hairId,event.day,rate??(now.rate>0?now.rate:evidence.growthRate.value)).at
   }else stub={generation:now.generation,arcMm:event.arcMm,grownMm:now.grownMm}
  }
  const {now,cut,visibleMm}=look(day),grown=own||stub!==null&&!cut
  const hidden=now.phase==='empty'?0:now.phase==='telogen'?fixed.clubDepth:evidence.bulbDepth.value
  const known=visibleMm<Infinity
  return {state:cut?'stub':visibleMm>0?grown?'new':'whole':'empty',lengthMm:known?visibleMm+hidden:null,visibleMm:known?visibleMm:null,phase:now.phase,rate:now.rate,generation:now.generation,since,ignored}
 }

 for(const e of saved?.events??[])record(e,e.day) // not a limit: an empty diary has no events
 return {record,stateAt,eventsOf,
  /** Number of written events.
   * @returns {number} events of all hairs [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  get size(){return log.length},
  /** How many hairs snapped, were cut or came out up to a day.
   * @param {number} day - last day to count [day]
   * @returns {object} {break, cut, release} [none]
   * @equation none, counting
   * @source this file
   * @limits counts what was written, also events that `stateAt` leaves out as impossible
   */
  counts(day=Infinity){
   const sum={break:0,cut:0,release:0}
   for(const e of log)if(e.day<=day)sum[e.type]++
   return sum
  },
  /** Takes back the last events that were written.
   * @param {number} number - how many [none]
   * @returns {Array} the events that were taken back, last one first [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits stops at the empty diary
   */
  undo(number=1){
   const back=[]
   while(back.length<number&&log.length){
    const entry=log.pop(),list=byHair.get(entry.hair)
    list.splice(list.indexOf(entry),1);back.push(entry)
   }
   return back
  },
  /** Plain copy for saving. JSON.stringify calls it by itself.
   * @returns {object} {version, events} [none]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  toJSON:()=>({version:1,events:log.map(e=>({...e}))})}
}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {Array} [{id, where, what, why, effect, evidence}] [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'ledger-delay',where:'newLife',what:'A new hair shows 112 days after the loss on average, with a bell-shaped spread of 13 days, cut at three times the spread (72 to 152 days).',why:'Published: 90 % of pulled follicles showed a hair by day 129, group means 112 to 139 days. The shape was not given.',effect:'Half of the pores show a hair by day 112 and 90 % by day 129.',evidence:'derived'},
 {id:'ledger-own-life',where:'newLife, stateAt',what:'After a loss the pore follows its own phases, drawn from the same ranges as in the growth module, with a constant growth rate. The rate is the one given by the caller, else the rate on the day of the loss, else 0.256 mm per day.',why:'The old schedule belongs to the hair that is gone.',effect:'The small ups and downs of growth (8 %) are left out for these hairs.',evidence:'assumption'},
 {id:'ledger-ready',where:'stateAt',what:'A resting hair that comes out leaves the same waiting time as a growing one.',why:'Times for the single phases were not found.',effect:'Under a hair that was ready to fall the next one may already be on its way, so it may show earlier than drawn.',evidence:'assumption'},
 {id:'ledger-start',where:'stateAt',what:'The length of a hair that was already there on day 0 is null unless the caller gives `startMm`. Such a hair counts as longer than any cut.',why:'The growth module counts millimetres from day 0 on.',effect:'No wrong length is shown. The loc itself tells how long its hairs are.',evidence:'derived'},
 {id:'ledger-hidden',where:'stateAt',what:'The part under the skin is counted as 2.65 mm for a growing root and 1.2 mm for a resting one.',why:'The diary does not know the depth of the single root.',effect:'Changes `lengthMm` only, never `visibleMm`.',evidence:'measured'},
 {id:'ledger-impossible',where:'stateAt',what:'Events that cannot have happened are skipped: a loss from an empty pore, a cut beyond the tip. `ignored` counts them.',why:'The user can move the day of an earlier event.',effect:'The picture stays possible and the diary keeps every entry.',evidence:'derived'},
 {id:'ledger-scar',where:'stateAt',what:'A pore always makes a new hair, however often its hair was pulled out.',why:'How often a follicle can be emptied before it stops was not found as a number.',effect:'Lasting hair loss from years of pulling is not shown.',evidence:'assumption'},
 {id:'ledger-kept',where:'stateAt',what:'The hair that came out is no longer followed.',why:'A shed hair stays caught in the loc, which the growth module draws already.',effect:'The loc does not get thinner by a loss.',evidence:'assumption'}
]
