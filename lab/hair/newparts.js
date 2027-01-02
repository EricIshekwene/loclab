// Hair sorted to new parts: the loc that stands on a section of the new grid afterwards.
//
// A hand draws the new parts over the skin with the tail of a comb. Every loc keeps its body and moves to the section that has most of its
// roots (`moves` in parting.js). A hair whose root lies in another section now is still tied to it further out. It is cut there, where the
// locked part begins, and what is left of it belongs to the loc of its own section from then on. Where no loc moves to, the loose hair
// starts a new one; where several meet, a hook makes one of them. In the end no hair crosses a part any more.
//
// A few hairs stood on no section of the old grid, between two sections or at the edge of the head, and so the simulation had none of
// them. They have been washed and worn like all the others, loose. On a real head they belonged to the loc beside them, so that is how
// they are treated: they stay long when it stays, and are cut like its own hairs when it moves away.
//
// Hair that changes its loc is combed free and takes its new way over the scalp at once. Hair that stays with its loc keeps the way to the
// old middle of the section in the books until it falls. The drawing gives it the new way and takes what is missing, 1 to 2 mm in the mean
// and up to 10 mm, from its waves in the next centimetres (`turn` in shape.js).
// Limit: a real loc comes to the middle of its new part only as far as new growth lets it, so within about a month. Here it stands there at once.
import {forTwist,hooked,hookedLoops} from './acts.js'
import {lasting} from './events.js'
import {Life} from './life.js'
import {Loc,hookedPerMm} from './loc.js'
import {regroup} from './regroup.js'
import {cellsOf} from './roots.js'
const {abs,hypot,max,min}=Math

/** Hair that scissors leave on the skin at least [mm]. @source assumption */
const stub=2
/** What loose hair hears of that is in no loc: water, products, weather and illness, but nothing that is done to a loc. */
const hears=new Set(['wash','dry','deepclean','product','sleep','move','rain','swim','hat','lice','shed','childbirth','medicine','bald','fungus','heat','colour','brush','cut','shave',...Object.keys(lasting)])

/** Hair of a few holes that belongs to no loc, on a certain day, combed free. @param {object} given - all about the section in which it stands now, as `new Loc` asks for it @param {number[]} rows - its holes there @param {number} day @param {object[]} heard - what was done to the head until then */
function looseHair(given,rows,day,heard){
 const pick=list=>list.constructor.from(rows,k=>list[k]),{plot,seed}=given,care=heard.filter(e=>hears.has(e.kind)).map(e=>e.kind==='habits'?{...e,retwistEvery:0,separateBy:0}:e),values={...given.values,start:5,retwistEvery:0,separateBy:0},x=pick(plot.x),y=pick(plot.y)
 const l=new Loc({...given,...Object.fromEntries(['who','wide','thin','run','area','thick','time','long'].map(name=>[name,pick(given[name])])),values,count:rows.length,plot:{...plot,ids:[],sides:[],x,y,stretch:plot.stretch.map(pick),cells:cellsOf(x,y,plot.width,plot.depth)},life:new Life({seed,values,care:care.filter(e=>e.head)}),care}).to(day)
 l.work(p=>p.combOut(l.at(l.size),0,0));return l
}
/** Scissors take the hair of some holes off. Hair that grows is cut where the locked part begins. A resting hair does not get longer any more and is held right to its root, so of that only a stub stays. @param {Loc} loc @param {(k:number)=>number} from - place where the locked part begins for a hole, Infinity when nobody cuts there @param {number} away - what becomes of the hair, see `snap` in loc.js @returns {number[]} the holes whose hair was cut */
function cutFree(loc,from,away){const cut=[];for(let k=0;k<loc.count;k++){const x=from(k);if(x<Infinity&&loc.lengthOf(k)>0){const at=min(x,loc.placeOn(k,stub));if(loc.tipOf(k)<at)cut.push([k,at,at<x])}}if(cut.length)loc.work(f=>{for(const [k,at,bare] of cut){f.snap(k,at,away);if(bare)f.stand(k,1)}});return cut.map(([k])=>k)}
/** Are these locs one body already, because somebody combined them? */
function united(list){const ids=new Set(list.map(p=>p.id)),seen=new Set([list[0].id]);for(const id of seen)for(const other of list.find(p=>p.id===id).loc.one)if(ids.has(other))seen.add(other);return seen.size===ids.size}

/** The loc of a section right after hair was sorted to new parts, before it is twisted.
 * @param {object} o
 * @param {object} o.given - everything that `new Loc` asks for about the section @param {number[]} o.box - middle and size of it [rad] @param {object[]} o.near - its neighbours
 * @param {{loc:Loc,id:string,box:number[],near:object[],to:number[]}[]} o.parents - the locs that stood on its scalp or that move to it, on that day; to = piece of scalp to which each of them moves. They are left as they are
 * @param {(box:number[])=>(hole:number)=>boolean} o.stands - does a hole of the head stand on this piece of scalp? @param {number} o.day @param {object} o.event - `newpart`, or `start` with a number of locs @param {object[]} o.heard - what was done to this head until then, see `told` in parting.js
 * @returns {Loc} `worked` of it ends with {id, day, kind, locs, cut, leftMm}: names of the locs that stand here now, hairs of this section that were cut free of a loc that moved away, and how long they still are, their mean [mm]
 */
export function sortedTo({given,box,near,parents,stands,day,event:e,heard}){
 const {who,values,plot}=given,mine=new Set(who),had=new Set(),old=parents.map(p=>{
  const loc=p.loc.another({state:p.loc.copy()}),free=loc.lockedFrom,stays=stands(p.to);loc.who.forEach((w,k)=>{if(k<loc.holes)had.add(w)})
  return {...p,loc,free,body:p.to.every((x,i)=>x===box[i]),left:cutFree(loc,k=>k<loc.holes&&!stays(loc.who[k])?free:Infinity,2).filter(k=>mine.has(loc.who[k])).map(k=>loc.lengthOf(k))}
 }),edge=[];who.forEach((w,k)=>{if(!had.has(w))edge.push(k)})
 if(edge.length){
  const loc=looseHair(given,edge,day,heard),far=([p,q,w,l],k)=>hypot(max(0,abs(box[0]+plot.x[k]*abs(box[2])/plot.width-p)-abs(w)/2),max(0,abs(box[1]+plot.y[k]*box[3]/plot.depth-q)-l/2)),beside=edge.map(k=>old.reduce((a,b)=>far(b.box,k)<far(a.box,k)?b:a))
  old.push({loc,box,near:[],body:false,left:cutFree(loc,i=>beside[i].body?Infinity:beside[i].free,1).map(i=>loc.lengthOf(i))})
 }
 const l=regroup({given,box,near,parents:old,takes:(j,p)=>j<p.loc.holes?mine.has(p.loc.who[j]):p.body});l.part(l.plot.ids,{...forTwist,force:Infinity})
 // Hair that came out of another loc is combed free and laid over the scalp to this one. When it is too short to get there, it stands on the skin.
 const own=new Set(old.flatMap(p=>p.body?[...p.loc.who]:[]));l.work(f=>{for(let k=0;k<l.holes;k++)if(!own.has(l.who[k]))f.lead(k)})
 const here=old.filter(p=>p.body&&p.free>-Infinity),left=old.flatMap(p=>p.left)
 // Where only one of them is left, further out than the end of the second longest, there is nothing to hook together.
 if(here.length>1&&!united(here)){const ends=here.map(p=>p.loc.at(p.loc.end)).sort((a,b)=>a-b);l.hooks(hooked,ends[1],here.reduce((m,p)=>max(m,p.free),-Infinity),e.id??0,{perMm:hookedPerMm,loops:hookedLoops})}
 if(!here.length&&e.kind==='newpart')l.begin(values.start)
 l.worked=[...l.worked,{id:e.id??0,day,kind:e.kind,locs:here.map(p=>p.id),cut:left.length,leftMm:left.length?left.reduce((a,b)=>a+b)/left.length:0}];return l
}
