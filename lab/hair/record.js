// The books of a grown loc, hair by hair, for files and for whoever wants to follow a single hair.
import {footprint} from '../follicles.js'
import {grownTo,livesOf} from './grown.js'
import {isOutside} from './lists.js'
import {mmBetween} from './loc.js'
import {firstHolds} from './root-hairs.js'
import {crossing} from './roots.js'
import {stageNames} from './stages.js'
import {summaryOf} from './summary.js'
import {rowId} from './tangles.js'
const {min}=Math

const states=['growing','shrinking','resting','ready to fall'],little=1e-6
/** Every hair that belongs to a loc today: those that stand in the scalp, and those that the loc still holds although they came out or broke off.
 * @param {object} h - section or guide of the loc @param {object} s - settings of the case @param {number} [count] - holes of the section
 * @returns {{id:string,hole:number,generation:number,part:number,state:string,born:number|null,stopped:number|null,fell:number|null,lengthMm:number,wideUm:number,thinUm:number,cut:boolean,holdMm:number|null,held:boolean,crosses:string|null}[]} hole by hole, the oldest hair of a hole first
 *  id = name of the hole, as the scalp calls the hair that stands in it; hole = its number in the section, from 0; hair that has no hole in this section follows behind them, with a name of its own (`rowId`) and the next numbers; generation = number of the hair in its hole, 0 = the first one since day 0; part = how often that hair had broken before, so it tells its pieces apart
 *  state = growing, shrinking, resting, ready to fall (all four stand in the scalp), fallen (came out with its root, lies in the loc), broken off (its outer part lies in the loc, the rest still stands), added (hair from outside) or put back (hair of an end that came off and was worked in again)
 *  born, stopped, fell = day of birth, end of growth, day it came out, before 0 = before the start; null = has not happened, or for a piece that broke off: not kept
 *  lengthMm = its length today; wideUm, thinUm = long and short side of its cross-section where it is full [um]; cut = its end is blunt, because it was cut or broke off; holdMm = hair from the skin to the first place where the loc holds it, null when nothing does or when it does not stand in the scalp; held = something in the loc holds it
 *  crosses = id of the loc beside this one that holds its other end, null for a hair that keeps to its own loc or only hooks into the other one with a coil. Of two such locs the one round whose hairs it is wound more often. The model says which hair that is: it draws by chance, from the distance of the hole to the parting and from the windings that loose ends have by then
 */
export function recordOf(h,s,count=footprint(h,s).hairs){
 const {loc,rows}=grownTo(h,s,count),{clock:c,day}=loc,size=k=>({wideUm:rows.wide[k],thinUm:rows.thin[k]}),g=c.growth,life=livesOf(h,s,count),{mm,loose}=firstHolds(loc),inside=new Map(),out=[],over=new Map(crossing(loc).filter(x=>x.turns).sort((x,y)=>x.turns-y.turns).map(x=>[x.q<0?'hole '+x.hole:x.q,loc.plot.ids[x.to]])),other=key=>over.get(key)??null
 loc.fallen.forEach((f,q)=>{if(!inside.has(f.k))inside.set(f.k,[]);inside.get(f.k).push({...f,q})})
 for(let k=0;k<count;k++){
  const id=rowId(h,loc,k),run=loc.run[k],own=inside.get(k);if(own){
   const past=c.life(k,day);for(const f of own.sort((a,b)=>a.gen-b.gen||b.root-a.root)){
    const was=past.find(x=>x.generation===f.gen),first=f.old?f.zero-loc.first[k]:run+f.born // where its own first tip would be
    const worn=f.old&&!!was&&was.speed*(g.at(min(0,was.stops))-g.at(was.born))>loc.first[k]+little // it had grown longer before day 0 than it was then
    out.push({id,hole:k,generation:f.gen,part:f.part,state:f.broken?'broken off':'fallen',born:was?.born??null,stopped:f.broken?null:was?.stops??null,fell:f.broken?null:was?.falls??null,lengthMm:mmBetween(f.tip,f.root,f.speed,f.old,f.zero),...size(k),cut:worn||f.tip>first+little,holdMm:null,held:!f.loose,crosses:other(f.q)})
   }
  }
  const long=loc.lengthOf(k);if(long>0)out.push({id,hole:k,generation:c.generation[k],part:loc.breaks[k],state:states[life(k).stage]??states[0],born:c.born[k],stopped:c.stops[k]<=day?c.stops[k]:null,fell:null,lengthMm:long,...size(k),cut:c.made(k)>long+little,holdMm:loose[k]?null:mm[k],held:!loose[k],crosses:other('hole '+k)})
 }
 for(let k=count;k<loc.count;k++)for(const f of inside.get(k)??[]){
  const grew=loc.grewIn(k)>=0,first=f.old?f.zero-loc.first[k]:loc.run[k]+f.born
  out.push({id:rowId(h,loc,k),hole:k,generation:f.gen,part:f.part,state:!isOutside(loc.who[k])?f.broken?'broken off':'fallen':grew?'put back':'added',born:null,stopped:null,fell:null,lengthMm:mmBetween(f.tip,f.root,f.speed,f.old,f.zero),...size(k),cut:!grew||f.tip>first+little,holdMm:null,held:!f.loose,crosses:other(f.q)})
 }
 return out
}

/** All locs of a head together, counted from their hairs.
 * @param {object[]} all - guides of the locs @param {object} s - settings of the case
 * @returns {{locs:object[],totals:object}} locs = `summaryOf` for each section, with its id; totals: locs = how many of them are locs, short = those whose hair is kept short; of all of them together holes, standing, growing, resting, empty, held, lost, lostMm [mm], grams; of the locs alone length and width as {least, middle, most} [mm]; stages = number of locs at each of the five stages of stages.js
 */
export function headOf(all,s){
 const locs=all.map(h=>({id:h.id,...summaryOf(h,s)})),sum=key=>locs.reduce((a,l)=>a+l[key],0),real=locs.filter(l=>!l.short),range=key=>{const l=real.map(x=>x[key]).sort((a,b)=>a-b);return {least:l[0]??0,middle:l[l.length>>1]??0,most:l.at(-1)??0}},totals={locs:real.length,short:locs.length-real.length}
 for(const key of ['holes','standing','growing','resting','empty','held','lost','lostMm','grams'])totals[key]=sum(key)
 totals.length=range('length');totals.width=range('width');totals.stages=Object.fromEntries(stageNames.map(n=>[n,0]));for(const l of real)totals.stages[l.stage]++
 return {locs,totals}
}
