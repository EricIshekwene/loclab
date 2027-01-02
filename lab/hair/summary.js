// What a grown loc can say about itself today, in the words of the interface. Every number is counted from its hairs.
import {footprint} from '../follicles.js'
import {keptAt} from './areas.js'
import {frizzOfShape} from './frizz.js'
import {grownTo} from './grown.js'
import {stagesOf} from './laws.js'
import {valuesOf} from './settings.js'
import {rootOf,stageOf} from './stages.js'

const ends=new WeakMap()
/** The end that came off last, in numbers. Its hairs are counted once. */
function endOf(loc){const {off}=loc;if(!off)return null;if(!ends.has(off))ends.set(off,loc.lastEnd.fallenCount);return {day:off.day,mm:off.mm,torn:off.torn,whole:!!off.whole,hairs:ends.get(off)}}

/** A loc on the day of its case.
 * @param {object} h - section or guide of the loc: id, box, p, n @param {object} s - settings of the case @param {number} [count] - holes of the section
 * @returns {object}
 *  day; grown = growth of an average hair since day 0 [mm]; short = length at which clippers keep the hair of this section [mm], 0 where it is a loc. Of hair that is kept short nothing below says anything about a loc
 *  length, width [mm], 0 when there is no hair; grams = dry: its hair, what products and hard water have left on it, and its beads; the same weight that the motion engine moves (`gramsOf` in bending.js)
 *  holes, standing = hairs in the scalp, growing and resting among them, empty = holes without a hair today
 *  held = hairs that came out of the scalp and are still in the loc; parts = outer ends of hairs that broke, which lie in the loc beside the hair that they came from; lost = hairs that came out and fell away since day 0, lostMm = their length together [mm]; added = hairs in the loc that somebody worked in: from outside, or of an end that was put back
 *  lastEnd = {day, mm, torn, whole, hairs} of the end that came off last and could still be put back: when, its length along the loc [mm], whether it tore off by itself, whether it was all of the loc because its roots no longer bore it, and its hairs; null without one
 *  worked = what came of every act that brought hair into the loc, {id, day, kind, hairs, overlapMm, wideMm, why}: id of the event, hairs that it brought, how far they lie beside the loc [mm], width of that part afterwards [mm]; why = the reason when nothing could be done, else null.
 *    Of a day on which the head was parted anew (`newpart`, or `start` with a number) it says {id, day, kind, locs, cut, leftMm} instead: names of the older locs that stand here since then, hairs of this section that were cut free of a loc that went elsewhere, and how much of each was left, their mean [mm]
 *  fresh = loose hair next to the skin, which no hand has laid and no other hair holds yet [mm of hair]: new growth, and at first also what a new loc leaves loose under it (`startAbove`)
 *  root = {loose, half}: from the skin on, the stretch in which new growth is loose, and after it the one in which it is half locked [mm along the loc]; behind them the loc is locked. The words are those of `loose, half, locked` below, see `rootOf` in stages.js
 *  washes, retwists = how many so far, by habit or because somebody asked for it; sinceWash, sinceRetwist = days since the last one, null when there was none
 *  since = growth of an average hair since the last retwist [mm], whether the loc holds it already or not; since day 0 when there was none
 *  loose, half, locked = shares of the length, by the free length of a hair between two holds: over 10 mm, 10 to 4 mm, under 4 mm
 *  parted = {slid, broke}: hairs that hands drew out of a loc beside this one while they separated roots, and hairs that broke then, both since day 0. Counted hair by hair; whether a hair slides or breaks is a result of the model
 *  opening = {day, slid, broke, left} of the last hand that separated this loc from its neighbours: hairs that slid out whole, hairs that broke or were cut, and hairs that still cross; null while nobody did
 *  wear = {combed, wornOff, tears, tornMm}: hairs that broke under a comb, hairs that wore through, how often the loc tore at a strong pull, and hair that went with the torn ends [mm]
 *  free = that length for the whole loc [mm], 0 when there is no hair
 *  stage = 'Starter', 'Budding', 'Teen', 'Mature' or 'Rooted', read off by the rules in stages.js; reached = what they look at: {bud, half, locked, firm, coil, closed}, shares of the loc without the stretch next to the skin
 */
export function summaryOf(h,s,count=footprint(h,s).hairs){
 const {loc,shape}=grownTo(h,s,count),c=loc.counts(),day=loc.day,{washes,retwists}=loc.past,since=list=>list.length?day-list.at(-1):null
 const body=loc.body(),{name:word,stage:_,...reached}=stageOf(loc,body,c.standing),holds=c.length>0?body.reduce((sum,p)=>sum+p.holds*p.long,0)/body.reduce((sum,p)=>sum+p.long,0):Infinity
 return {day,grown:loc.skin,short:keptAt(valuesOf(s),h.box),length:c.length>0?shape.length:0,width:c.width,grams:c.grams,holes:count,standing:c.standing,growing:c.growing,resting:c.standing-c.growing,empty:count-c.standing,held:c.held,parts:c.parts,lost:c.lost,lostMm:loc.lostMm,added:c.added,lastEnd:endOf(loc),worked:loc.worked,
  fresh:shape.fresh,root:rootOf(body),washes:washes.length,retwists:retwists.length,sinceWash:since(washes),sinceRetwist:since(retwists),since:loc.skin-loc.clock.growth.at(retwists.at(-1)??0),loose:c.loose,half:c.half,locked:c.locked,parted:loc.parted,opening:loc.opening,wear:loc.wear,free:1/Math.max(1e-6,holds),stage:word,reached,limits:stagesOf}
}

/** The few numbers that a search for a head asks for (search.js), on several days while the loc grows. @param {object} h - section with its care @param {object} s - settings @param {number[]} days - in their order @param {{frizz?:boolean,block?:object}} [o] - solved hairs for the frizz, see inside.js
 * @returns {object[]} a row for every day: width, length, loose at the root [mm], days since the last retwist (null without one), frizz, stage as a number and what it was read off from (`stageOf` in stages.js) */
export function readLoc(h,s,days,{frizz=false,block}={}){
 const count=footprint(h,s).hairs
 return days.map(day=>{
  const {loc,shape}=grownTo(h,{...s,ageDays:day},count),c=loc.counts(),body=loc.body(),last=loc.past.retwists.at(-1),{stage,half,locked,firm,coil}=stageOf(loc,body,c.standing)
  return {day,width:c.width,length:shape.length,root:rootOf(body).loose,since:last===undefined?null:day-last,frizz:frizz?frizzOfShape(shape,block).frizz:null,stage,half,locked,firm,coil}
 })
}
