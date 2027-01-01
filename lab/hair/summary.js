// What a grown loc can say about itself today, in the words of the interface. Every number is counted from its hairs.
import {footprint} from '../follicles.js'
import {grownTo} from './grown.js'
import {stagesOf} from './laws.js'

/** A loc on the day of its case.
 * @param {object} h - section or guide of the loc: id, box, p, n @param {object} s - settings of the case @param {number} [count] - holes of the section
 * @returns {object}
 *  day; grown = growth of an average hair since day 0 [mm]
 *  length, width [mm]; grams = dry hair without water, oil or lint
 *  holes, standing = hairs in the scalp, growing and resting among them, empty = holes without a hair today
 *  held = hairs that came out of the scalp and are still in the loc; lost = hairs that came out and fell away since day 0, lostMm = their length together [mm]
 *  fresh = new growth at the scalp that no other hair holds yet [mm of hair]
 *  washes, retwists = how many so far, by habit or because somebody asked for it; sinceWash, sinceRetwist = days since the last one, null when there was none
 *  since = growth of an average hair since the last retwist [mm], whether the loc holds it already or not; since day 0 when there was none
 *  loose, half, locked = shares of the length, by the free length of a hair between two holds: over 10 mm, 10 to 4 mm, under 4 mm
 *  parted = {slid, broke}: hairs that hands drew out of a loc beside this one while they separated roots, and hairs that broke then, both since day 0. Counted hair by hair; whether a hair slides or breaks is a result of the model
 *  opening = {day, slid, broke, left} of the last hand that separated this loc from its neighbours: hairs that slid out whole, hairs that broke or were cut, and hairs that still cross; null while nobody did
 *  wear = {combed, wornOff, tears, tornMm}: hairs that broke under a comb, hairs that wore through, how often the loc tore at a strong pull, and hair that went with the torn ends [mm]
 *  free = that length for the whole loc [mm]; stage = 'locked' or 'half locked' when at least half of the length is that far, else 'loose'
 */
export function summaryOf(h,s,count=footprint(h,s).hairs){
 const {loc,shape}=grownTo(h,s,count),c=loc.counts(),day=loc.day,{washes,retwists}=loc.past,since=list=>list.length?day-list.at(-1):null
 const body=loc.body(),holds=body.reduce((sum,p)=>sum+p.holds*p.long,0)/body.reduce((sum,p)=>sum+p.long,0)
 return {day,grown:loc.skin,length:shape.length,width:c.width,grams:c.grams,holes:count,standing:c.standing,growing:c.growing,resting:c.standing-c.growing,empty:count-c.standing,held:c.held,lost:c.lost,lostMm:loc.lostMm,
  fresh:shape.fresh,washes:washes.length,retwists:retwists.length,sinceWash:since(washes),sinceRetwist:since(retwists),since:loc.skin-loc.clock.growth.at(retwists.at(-1)??0),loose:c.loose,half:c.half,locked:c.locked,parted:loc.parted,opening:loc.opening,wear:loc.wear,free:1/Math.max(1e-6,holds),stage:c.locked>=.5?'locked':c.locked+c.half>=.5?'half locked':'loose',limits:stagesOf}
}
