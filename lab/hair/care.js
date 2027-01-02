// Which events concern which loc.
//
// The list of a case names the whole head, a part of it or single locs (events.js). A loc gets its own short list: only what
// happens to it, in the right order. A guide carries it as `care`, so a loc whose list is empty is the same as before, and a
// change on one loc leaves all others as they are.
import {adjacent} from '../grid.js'
import {regionAt} from './areas.js'
import {lasting} from './events.js'
const {ceil,floor,max,min}=Math
/** Kinds with which somebody separates the roots, or may do so by habit. */
const parts=new Set(['separate','retwist','interlock','wash'])
/** What can only be done to a loc, so it passes hair by that is kept short. */
export const forLocs=new Set(['retwist','interlock','crochet','separate','trimfuzz','closetip','style','start','combine','split','cut','addhair','repair','combout','beads','singe','stuck','snag'])
/** Days between two cuts of hair that is kept short. @source "a barber visit every two to three weeks" for a fade (05-U04) */
const clipped=17
/** The list with which a section begins whose hair is kept short. @param {number} mm - length to which the clippers cut it */
export const clippedTo=mm=>[Object.freeze({id:0,day:clipped,kind:'shave',leftMm:mm,every:clipped,times:0})]
/** Number of the scissors among the tools that separate (`tools` in roots.js): clippers open a border as they do. */
const scissors=3

/** Shares the events of a case among the locs of a head, as long as it is parted in one way. Where that changes, see parting.js.
 * @param {object[]} events - result of `checkEvents` @param {{id:string,box:number[]}[]} sections - all locs of the head, also those that are not shown @param {(section:object)=>number} holes - how many hair holes a section has
 * @param {(section:object)=>number} [kept] - length at which the hair of a section is kept short, 0 where it is a loc, see `keptAt` in areas.js. Such a section hears of nothing that is done to locs
 * @returns {Map<string,object[]>} list of every loc that has one. `head` = the event concerns the whole head; `hairs` of `pluck` and `snap` = how many of them fall to this loc;
 *  `with` of `combine` = the neighbours that are one body with this loc from then on; `from` of `separate` = only from these neighbours, `after` = only when this person separates the roots with a `retwist`, `interlock` or `wash`
 * @throws {Error} when a loc that is named does not exist
 * @equation hairs of a loc = hairs x its holes / holes of all locs concerned, rounded so that the sum is right (largest remainder)
 */
export function careOf(events,sections,holes,kept=()=>0){
 const out=new Map();if(!events?.length)return out
 // The place in the list of the whole head is left out: what is done to other locs changes nothing here.
 for(const {where,order,...e} of events){
  if(e.kind==='cutloose')continue // only for hair that belongs to no loc
  const named=!where?sections:where.locs?where.locs.map(id=>{const h=sections.find(h=>h.id===id);if(!h)throw new Error(`There is no loc called "${id}" on this head.`);return h}):sections.filter(h=>regionAt(h.box[0],h.box[1])===where.region)
  const there=forLocs.has(e.kind)?named.filter(h=>!kept(h)):named
  const item=where?e:{...e,head:true};let shares=null
  if((e.kind==='pluck'||e.kind==='snap')&&!e.holes){
   const n=there.map(holes),all=n.reduce((a,b)=>a+b,0),wanted=min(e.hairs,all),exact=n.map(x=>wanted*x/all);shares=exact.map(floor);let left=wanted-shares.reduce((a,b)=>a+b,0)
   for(const i of exact.map((_,i)=>i).sort((a,b)=>exact[b]-shares[b]-exact[a]+shares[a]||a-b)){if(left--<=0)break;shares[i]++}
  }
  const give=(h,x)=>{if(!out.has(h.id))out.set(h.id,[]);out.get(h.id).push(Object.freeze(x))};if(e.kind==='combine'){for(const h of there){const own=there.filter(x=>adjacent(h,x)).map(x=>x.id);if(!own.length){if(there.length<named.length)continue;throw new Error(`"${h.id}" does not stand beside the locs it should be combined with.`)}give(h,{...item,with:own})}continue}
  there.forEach((h,i)=>{if(!shares||shares[i])give(h,shares?{...item,hairs:shares[i]}:e.kind==='habits'&&kept(h)?{...item,retwistEvery:0,separateBy:0}:item)})
  // A hand that separates a loc takes hold of its neighbours too, and clippers cut what has grown over from them. Each loc only knows the hairs that go out from it.
  if(where&&(parts.has(e.kind)||e.kind==='shave'))for(const h of sections){if(there.includes(h)||kept(h))continue;const from=there.filter(x=>!kept(x)&&adjacent(h,x)).map(x=>x.id);if(from.length)give(h,{id:e.id,day:e.day,kind:'separate',from,...(e.kind==='shave'?{tool:scissors,liftMm:e.leftMm,every:e.every,times:e.times}:e.kind==='separate'?{force:e.force,liftMm:e.liftMm,tool:e.tool,damp:e.damp,speed:e.speed,every:e.every,times:e.times}:{after:e.kind,...(e.kind!=='wash'&&{tool:1})})})}
 }
 return out
}
/** The acts of one loc by day. An event comes once, or again every `every` days, `times` times or for ever when that is 0. Some go on by themselves until they are over: a fungus breaks hairs every two weeks until it is healed, and beads come off again.
 * Nothing is worked out in advance, so there is no last day. Nights, habits and surroundings are no acts: they change what a day brings (loc.js, life.js). */
export class Schedule{
 #list
 /** @param {object[]} care - list of one loc, or of a case, in its order */
 constructor(care){
  this.#list=care.filter(e=>e.kind!=='sleep'&&!lasting[e.kind]).flatMap(e=>{
   const every=e.every??0,own={e,first:e.day,every,times:every?e.times||Infinity:1}
   return e.kind==='fungus'?[{...own,every:fungusDays,times:max(1,ceil(7*e.weeks/fungusDays))}]:e.kind==='beads'&&e.forDays>0?[own,{...own,first:e.day+e.forDays,e:{...e,off:true}}]:[own]
  })
 }
 /** First day after `day` on which something is due, Infinity when nothing is. */
 next(day){let due=Infinity;for(const {first,every,times} of this.#list){const i=first>day?0:every?floor((day-first)/every)+1:Infinity;if(i<times)due=min(due,i?first+i*every:first)}return due}
 /** What is due when the head is `day` days old, in the order of the list. */
 on(day){return this.#list.filter(({first,every,times})=>day===first||day>first&&every>0&&(day-first)%every===0&&(day-first)/every<times).map(x=>x.e)}
}
/** Days between two times at which a fungus breaks hairs. @source assumption */
const fungusDays=14
/** Days up to `day` on which an event was carried out, for the marks on a time track. */
export function daysOf(e,day){const s=new Schedule([e]),out=[];for(let d=e.day;d<=day;d=s.next(d))out.push(d);return out}
/** The part of a list that has happened when the head is `day` days old. */
export const until=(care,day)=>care?.filter(e=>e.day<=day)??[]
