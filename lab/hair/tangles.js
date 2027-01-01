// The tangles of one single hair, by name: which hairs it is wound round or hooked into, where along it, and since when.
import {hairId} from '../follicles.js'
import {grownTo} from './grown.js'
import {heightAt} from './shape.js'

/** Name of a hair by its row in the lists of its loc: that of its hole, or a name with an A for hair that has no hole here (`noGuests` in lists.js). Such a name holds as long as no other hair comes into this loc or leaves it with a part of it. */
export const rowId=(h,loc,k)=>k<loc.holes?hairId(h,k):`${h.id}/A${String(k-loc.holes+1).padStart(4,'0')}`
/** Every tangle of one hair on the day of the case, from its root end to its tip.
 * @param {object} h - section or guide of the loc @param {object} s - settings of the case
 * @param {{hole:number,generation?:number,part?:number}} hair - a row of `recordOf`, or only the number of its hole from 0: then the hair that stands there today, else the youngest that the loc still holds
 * @returns {{id:string,hole:number,generation:number,part:number,standing:boolean,tangles:{kind:'winding'|'hook',end:'tip'|'root'|null,winds:boolean,knot:boolean,with:{id:string,hole:number,generation:number,part:number,standing:boolean}|null,to:string,mm:number,height:number,since:number,days:number}[]}|null}
 *  null when the loc has no such hair today. For each tangle:
 *  kind = winding (a loose end went round) or hook (the coils of two hairs caught each other); end = which loose end went round, null for a hook; winds = it was an end of this hair, not of the other one; knot = it was pulled into a knot, which doesn't slide
 *  with = the other hair, null when it belongs to a neighbouring loc: then `winds` says whether this hair reaches over there or a hair from there has come to this one; to = id of the loc that the other hair belongs to; mm = hair from the root end of this hair to the tangle; height = how far from the skin it is, along the loc [mm]
 *  since = day on which it formed, days = how long ago that was
 * @limits which hair of a neighbour it is stays open: a loc only knows its own hairs, see roots.js
 */
export function tanglesOf(h,s,hair){
 const {loc,shape}=grownTo(h,s),all=namesOf(loc),key=all.find(hair);if(key<0)return null
 const own=all.name(h,key),root=loc.hairAt(key).root
 const list=loc.tanglesOn(key).map(t=>{
  const first=t.a===key,wound=t.kind!=='hook',out=t.to>=0
  return {kind:wound?'winding':'hook',end:wound?t.kind:null,winds:wound&&first,knot:t.knot,with:out?null:all.name(h,first?t.b:t.a),to:out?loc.plot.ids[t.to]:h.id,mm:loc.mmOn(key,t.place,root),height:heightAt(shape,t.place),since:t.since,days:loc.day-t.since}
 }).reverse()
 return {...own,tangles:list}
}
/** Numbers of the hairs in the lists of a loc, and their names. */
function namesOf(loc){
 const name=(h,key)=>{const {k,gen,part,stands}=loc.hairAt(key);return {id:rowId(h,loc,k),hole:k,generation:gen,part,standing:stands}}
 const find=({hole,generation,part})=>{
  const fits=x=>(generation===undefined||x.gen===generation)&&(part===undefined||x.part===part)
  if(!loc.out[hole]&&loc.clock.generation[hole]>=0&&loc.clock.born[hole]<=loc.day&&fits(loc.hairAt(hole)))return hole
  let best=-1,young=-1;for(let q=0;q<loc.fallenCount;q++){const x=loc.hairAt(loc.count+q);if(x.k===hole&&fits(x)&&x.gen>young){best=loc.count+q;young=x.gen}}return best
 }
 return {name,find}
}
/** What holds a hair in its loc, in one line of numbers: how many windings and hooks it has, and with how many different hairs. @param {object} loc - see loc.js @param {number} key - number of the hair in its lists */
export function heldBy(loc,key){let windings=0,hooks=0,knots=0;const others=new Set();for(const t of loc.tanglesOn(key)){if(t.kind==='hook')hooks++;else windings++;knots+=t.knot;others.add(t.a===key?t.b:t.a)}return {windings,hooks,knots,hairs:others.size}}
