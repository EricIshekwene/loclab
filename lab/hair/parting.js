// How the head is parted on any day, and what every loc hears of all that is done to the head.
//
// A head begins with the grid of its settings (`partition` in lab/grid.js). That stays until somebody changes it: a loc is torn in two,
// hair is sorted to new parts, hair from outside is worked into a loc. From such a day on the head has sections of its own, here called
// an *era*. Nobody has to save it, because it follows from the settings and the list of events.
//
// A section that is no longer what it was, or whose neighbours are not, knows the sections it came from (`from`). The growth engine grows
// those up to that day and makes the new loc out of their hairs (regroup.js). All other sections stay the same objects, so what has
// been grown for them stays right.
//
// A name means the loc that has it on the day of the event. After new parts the same name can lie somewhere else.
//   split            the part that lies nearer to the middle of the head or further to the front keeps the name, the other one gets a letter: L01.06 and L01.06b
//   newpart          names of the regular grid with the new number, as in settings with that number; the same for `start` with a number
//   addhair, repair  no name changes, nor does `combine` change one (events.js)
import {adjacent,overlap,partition,sectionAt,surface} from '../grid.js'
import {careOf,until} from './care.js'
const {abs,floor,hypot}=Math

const changing=new Set(['split','newpart','addhair','repair'])
/** Can this event change how the head is parted, or what hair belongs to a loc? */
export const changes=e=>changing.has(e.kind)||e.kind==='start'&&e.count>0
/** Hair is sorted to another grid. */
const sorts=e=>e.kind==='newpart'||e.kind==='start'&&e.count>0
/** What is over at once, so a loc that is made of others later does not have to hear of it. Everything else it does hear: habits go on, a wash may come again, and its card counts the retwists that its hair has had. */
const over=new Set(['pluck','snap','combine','split','cutloose'])

/** Letters behind a name: b, c … z, ba, bb … */
const letters=n=>n<26?String.fromCharCode(97+n):letters(floor(n/26))+String.fromCharCode(97+n%26)
const seedOf=id=>{let n=0;for(const c of id)n=Math.imul(n,33)+c.charCodeAt(0)>>>0;return n>>>1}
/** The two halves of a section. It is cut across its longer side, so both are as square as they can be. @param {Set<string>} taken - names that are in use; the new one joins them */
function halves({id,box:[u,v,w,h],seed},taken,s){
 const at=(a,b)=>{const p=surface(a,b);return [p.x*s.width,p.y*s.depth,p.z]},far=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),wide=far(at(u-w/2,v),at(u+w/2,v))>=far(at(u,v-h/2),at(u,v+h/2)),base=id.replace(/[a-z]+$/,'')
 let n=1;while(taken.has(base+letters(n)))n++;const other=base+letters(n);taken.add(other)
 // On the left side of the head u and the width are negative, so u - w/4 lies nearer to the middle on both sides.
 const [a,b]=wide?[[u-w/4,v,w/2,h],[u+w/4,v,w/2,h]]:[[u,v-h/4,w,h/2],[u,v+h/4,w,h/2]];return [sectionAt(id,a,seed),sectionAt(other,b,seedOf(other))]
}
const beside=(c,cells)=>cells.filter(o=>adjacent(c,o)).map(({id,box})=>({id,box}))
function named(cells,id,e){const c=cells.find(c=>c.id===id);if(!c)throw new Error(`There is no loc called "${id}" on this head${e.day?` on day ${e.day}`:''}.`);return c}

/** Every parting that the head has had so far.
 * @param {object} s - settings of the case @param {object[]} events - what has happened, in its order
 * @returns {{event:object|null,cells:object[],own:object[],before:object[]}[]} the first one is the grid of the settings. event = what began it; cells = its sections;
 *  own = events from then on until the next one, in the names of this one; before = what was done earlier and still counts, in the names of this one.
 *  A section that began with it has `born` = its number in this list; `from` = [{id, near}], the sections it came from with their neighbours; `near` = its own neighbours; `parts` = names of both halves of a loc that was split; `cut` = it is another piece of scalp than before
 * @param {(event:object,cells:object[])=>(object|null)} [see] - sees each event before it is done, with the sections that its names mean. It gives the event to do, or null to leave it out
 * @throws {Error} when an event names a loc that does not exist on its day
 */
export function erasOf(s,events,see){
 if(!see&&!events.some(changes))return [{event:null,cells:partition(s),own:events,before:[]}]
 const key=see?'':JSON.stringify([s.count,s.pattern,s.width,s.depth,events]),eras=known.get(key)??[{event:null,cells:partition(s),own:[],before:[]}];if(known.has(key))return eras
 let one=new Map() // name -> names of the locs that somebody made one body with it
 const last=()=>eras.at(-1),tied=id=>[...one.get(id)??[]]
 /** Begins another parting. @param {object[]} next - its sections; one that is new has `from` = names of those it came from @param {(id:string)=>string[]} heirs - names that a loc has from now on */
 const begin=(event,next,heirs)=>{
  const old=last(),born=eras.length,near=new Map(),nearOf=id=>{if(!near.has(id))near.set(id,beside(named(old.cells,id,event),old.cells));return near.get(id)}
  const cells=next.map(c=>c.born===born?{...c,near:beside(c,next),from:c.from.map(id=>({id,near:nearOf(id)}))}:c)
  const goes=x=>{if(over.has(x.kind)||changes(x)||x.holes)return [];if(!x.where?.locs)return [x];const locs=x.where.locs.flatMap(heirs);return locs.length?[{...x,where:{locs}}]:[]}
  eras.push({event,cells,own:[],before:[...old.before,...old.own].flatMap(goes)})
 }
 for(const given of events){
  const {cells}=last(),e=see?see(given,cells):given;if(!e)continue
  const at=new Map(e.where?.locs?.map(id=>[id,named(cells,id,e)]))
  if(e.kind==='combine')for(const [a,x] of at)for(const [b,y] of at)if(adjacent(x,y))one.set(a,new Set([...tied(a),b]))
  if(!changes(e)){last().own.push(e);continue}
  const born=eras.length,bare=({id,p,n,box,seed,grid,cut})=>({id,p,n,box,seed,grid,...(cut&&{cut})}),renew=c=>({...bare(c),born,from:[c.id]})
  if(sorts(e)){one=new Map();begin(e,partition({...s,count:e.count,pattern:e.pattern??s.pattern}).map(c=>({...bare(c),born,cut:true,from:cells.filter(o=>overlap(o,c)).map(o=>o.id)})),()=>[]);continue}
  if(e.kind!=='split'){begin(e,cells.map(c=>at.has(c.id)?renew(c):c),id=>[id]);continue}
  // A loc that somebody put together out of several comes apart where they met. Any other one is torn through the middle.
  const torn=e.where.locs.filter(id=>!one.get(id)?.size),seams=new Map(),seam=(a,b)=>{seams.set(a,[...seams.get(a)??[],b]);one.get(a).delete(b)}
  for(const a of at.keys())for(const b of tied(a)){seam(a,b);seam(b,a)}
  if(torn.length){
   const taken=new Set(cells.map(c=>c.id)),pairs=new Map(torn.map(id=>[id,halves(at.get(id),taken,s)])),touches=new Set(torn.flatMap(id=>beside(at.get(id),cells).map(c=>c.id))),names=id=>pairs.get(id)?.map(x=>x.id)??[id]
   begin(e,cells.flatMap(c=>pairs.get(c.id)?.map(x=>({...x,born,cut:true,from:[c.id],parts:names(c.id)}))??[touches.has(c.id)?renew(c):c]),names)
  }
  for(const [a,list] of seams)last().own.push({...e,where:{locs:[a]},with:list})
 }
 if(see)return eras
 while(known.size>=32)known.delete(known.keys().next().value);known.set(key,eras);return eras
}
const known=new Map()
/** The sections of a head on a certain day, in the form of `partition` in lab/grid.js: the same list as long as nobody has changed it. @param {object} s - settings @param {object[]} [events] - list of the case @param {number} [day] */
export const gridAt=(s,events=[],day=Infinity)=>events.some(changes)?erasOf(s,until(events,day)).at(-1).cells:partition(s)

/** Every loc of a head with all that was done to it, each thing told by the grid of its own day.
 * @param {object} s - settings @param {object[]} events - what has happened, in its order @param {(cell:object)=>number} holes - how many hair holes a section has
 * @returns {Map<string,{cell:object,care:object[],was:object|null}>} by name, in the order of the grid. care = list for this loc, as in care.js. For a loc that was made of others, was = {event, from, parts}:
 *  the event that made it; from = those others, {cell, care, was, near}, each with what was done to it before; parts = cells of both halves of a split; `care` then begins with `heard` entries that were done to those others already
 */
export function told(s,events,holes){
 let now=new Map()
 erasOf(s,events).forEach(({event,cells,own,before},i)=>{
  const fresh=i?careOf(before,cells,holes):null,more=careOf(own,cells,holes),next=new Map()
  for(const cell of cells){
   const old=(cell.born??0)===i?null:now.get(cell.id),begun=old?old.care:fresh?.get(cell.id)??[],add=more.get(cell.id)??[]
   next.set(cell.id,{cell,care:add.length?[...begun,...add]:begun,was:old?old.was:i?{event,heard:begun.length,from:cell.from.map(({id,near})=>({...now.get(id),near})),...(cell.parts&&{parts:cell.parts.map(id=>cells.find(c=>c.id===id))})}:null})
  }
  now=next
 })
 return now
}
/** Checks that every event, also one of a later day, names locs that are there on its day. @throws {Error} */
export const checkNames=(s,events)=>{told(s,events,()=>1)}

const sameBox=(a,b)=>a.every((x,i)=>abs(x-b[i])<1e-9)
/** What stays on a list when the head changes, or when something else on the list does. A loc is known by the piece of scalp on which it stands, so an event stays as long as the loc of that name stands on the same piece on that day. What is new on the list is not touched.
 * @param {object[]} events - the list, in the order in which it is done @param {object} next - settings of the head for which it has to be right
 * @param {object} s - settings for which it was right until now @param {object[]} [before] - the list as it was, when something on it has changed
 * @param {(box:number[])=>boolean} [sameHoles] - do both heads have the same hair holes on this piece of scalp? Single hairs are known by the number of their hole
 * @returns {object[]} the events that stay; one that named several locs can be left with fewer of them
 */
export function stillRight(events,next,s,before=events,sameHoles=()=>true){
 const stood=new Map(),key=e=>JSON.stringify([e.id,e.day,e.where.locs]),kept=[]
 erasOf(s,before,(e,cells)=>{if(e.where?.locs)stood.set(key(e),new Map(cells.filter(c=>e.where.locs.includes(c.id)).map(c=>[c.id,c.box])));return e})
 erasOf(next,events,(e,cells)=>{
  const was=e.where?.locs&&stood.get(key(e));if(!was){kept.push(e);return e}
  const locs=e.where.locs.filter(id=>{const c=cells.find(c=>c.id===id),box=was.get(id);return c&&box&&sameBox(c.box,box)})
  if(!locs.length||e.kind==='combine'&&locs.length<2||e.holes&&!sameHoles(was.get(locs[0])))return null
  const x=locs.length===e.where.locs.length?e:{...e,where:{locs}};kept.push(x);return x
 })
 return kept
}
/** The sections that a loc came from, as they stood on an earlier day; the loc itself when it was there already. @param {object} h - section or guide @param {number} day @returns {object[]} */
export const standingOn=(h,day)=>h.was&&day<h.was.day?h.was.from.flatMap(p=>standingOn(p,day)):[h]
