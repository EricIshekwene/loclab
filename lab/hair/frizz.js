// Frizz as a number that can be counted: how much hair stands off a loc.
//
// Makers of yarn ask the same of a thread. Their number, the hairiness H of Uster, is the "total length of the protruding fibres with
// reference to the sensing length of 1cm of yarn", so it has no unit. Here every point of every hair is known, so nothing has to be
// estimated from a shadow. Loose hair between the scalp and the loc does not count, that is the loose hair at the root (`fresh` in
// summary.js), and neither does hair beyond the end.
import {footprint} from '../follicles.js'
import {grownTo} from './grown.js'
import {loadedInside} from './inside.js'
import {angle} from './mathx.js'
import {valuesOf} from './settings.js'
import {hairsOf,outline,pieceAt} from './shape.js'
const {max,min,sqrt}=Math

/** A hair stands off where it is further than this from the surface of the loc [mm]. @source assumption. The hair of a loc thins out over about a millimetre at its surface: 10 % filled just below it, 6 % just above it, 1 % at 0.8 mm. What lies further out is seen as single hairs */
const off=1
/** Distance of the points of a hair [mm]. */
const every=.5
/** A loc stands free of its neighbours where its width with the hair that runs over from its own holes is at most so many times its own. @source assumption */
const bare=1.1
/** Shortest free part of a loc that says something about its frizz [mm]. */
const least=5

/** Frizz of a loc, whatever way it hangs: it is counted on the loc held straight, from where it stands free of its neighbours.
 * @param {object} S - its shape, see `shapeOf` @param {object|object[]} block - solved hair, as for `hairsOf` in shape.js
 * @returns {{frizz:number|null,hairs:number,from:number}} frizz = mm of hair that stands off for each mm of loc, null when less than `least` of it stands free; hairs = how many hairs stand off somewhere; from = where the free part begins [mm from the skin]
 * @limits it is taken from the drawn hairs, so it also holds what only the drawing decides: in which direction an end stands, and tufts of loose hair
 */
export function frizzOfShape(S,block){
 const half=(i,f)=>.5*(S.rolled[i]+f*(S.rolled[min(S.n-1,i+1)]-S.rolled[i]));let mm=0,hairs=0,i=0
 while(i<S.n&&S.wide[i]<=bare*S.rolled[i])i++;const from=min(S.length,max(S.height,S.s[i]))
 if(S.length-from<least)return {frizz:null,hairs,from}
 hairsOf(S,{block,every},({points,places,count,step})=>{
  let out=0;for(let i=0;i<count;i++){
   const z=places[i];if(!(z>from&&z<S.length))continue
   const x=points[3*i],y=points[3*i+1],far=sqrt(x*x+y*y),[p,f]=pieceAt(S,z),r=half(p,f);if(far>r+off&&far>r*outline(S,p,f,angle(x,y))+off)out++
  }
  if(out){mm+=out*step;hairs++}
 })
 return {frizz:mm/(S.length-from),hairs,from}
}
/** Frizz of a grown loc of a head, see `frizzOfShape`. `insideFor(valuesOf(s))` has to be done before. @param {object} h - its section or guide @param {object} s - settings of the case */
export const frizzOf=(h,s)=>frizzOfShape(grownTo(h,s,footprint(h,s).hairs).shape,loadedInside(valuesOf(s)))
