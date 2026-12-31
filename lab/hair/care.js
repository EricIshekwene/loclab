// Which events concern which loc.
//
// The list of a case names the whole head, a part of it or single locs (events.js). A loc gets its own short list: only what
// happens to it, in the right order. A guide carries it as `care`, so a loc whose list is empty is the same as before, and a
// change on one loc leaves all others as they are.
import {regionAt} from './areas.js'
const {floor,min}=Math

/** Shares the events of a case among the locs of a head.
 * @param {object[]} events - result of `checkEvents` @param {{id:string,box:number[]}[]} sections - all locs of the head, also those that are not shown @param {(section:object)=>number} holes - how many hair holes a section has
 * @returns {Map<string,object[]>} list of every loc that has one. `head` = the event concerns the whole head; `hairs` of `pluck` and `snap` = how many of them fall to this loc
 * @throws {Error} when a loc that is named does not exist
 * @equation hairs of a loc = hairs x its holes / holes of all locs concerned, rounded so that the sum is right (largest remainder)
 */
export function careOf(events,sections,holes){
 const out=new Map();if(!events?.length)return out
 for(const {where,...e} of events){
  if(e.kind==='cutloose')continue // only for hair that belongs to no loc
  const there=!where?sections:where.locs?where.locs.map(id=>{const h=sections.find(h=>h.id===id);if(!h)throw new Error(`There is no loc called "${id}" on this head.`);return h}):sections.filter(h=>regionAt(h.box[0],h.box[1])===where.region)
  const item=where?e:{...e,head:true};let shares=null
  if((e.kind==='pluck'||e.kind==='snap')&&!e.holes){
   const n=there.map(holes),all=n.reduce((a,b)=>a+b,0),wanted=min(e.hairs,all),exact=n.map(x=>wanted*x/all);shares=exact.map(floor);let left=wanted-shares.reduce((a,b)=>a+b,0)
   for(const i of exact.map((_,i)=>i).sort((a,b)=>exact[b]-shares[b]-exact[a]+shares[a]||a-b)){if(left--<=0)break;shares[i]++}
  }
  there.forEach((h,i)=>{if(shares&&!shares[i])return;if(!out.has(h.id))out.set(h.id,[]);out.get(h.id).push(Object.freeze(shares?{...item,hairs:shares[i]}:item))})
 }
 return out
}
/** The part of a list that has happened when the head is `day` days old. */
export const until=(care,day)=>care?.filter(e=>e.day<=day)??[]
