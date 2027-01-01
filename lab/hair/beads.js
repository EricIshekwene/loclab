// What hangs on a loc, as things with a size. An event only says how much they weigh, so the size follows from the weight: cuffs of brass around the loc,
// with a thin wall first, then a thicker one, then several side by side. Only the drawing needs this. Their weight is in the guide already, see `guideOf` in shape.js.
import {hairGrams} from './bending.js'
const {PI,ceil,max,min,sqrt}=Math
/** Brass [g/mm3]. @source tables of materials give 8.4 to 8.7 g/cm3 */
const brass=8.5e-3
/** Wall of a cuff [mm], its greatest length along the loc [mm], way between two of them [mm], and the share of its own half width to which the loc is pressed inside. @source assumptions, looks only */
const walls=[1,3],longest=10,between=.5,pressed=.95
/** Cuffs that weigh so much together and sit around a loc.
 * @param {number} grams @param {number} half - half width of the loc there [mm] @returns {{count:number,inner:number,outer:number,long:number}} their number, half widths inside and outside, and the length of each [mm]
 * @equation weight = brass x pi x (outer^2 - inner^2) x length x number */
export function cuffs(grams,half){
 const inner=pressed*half,ring=t=>PI*((inner+t)**2-inner**2),volume=grams/brass,count=max(1,ceil(volume/(ring(walls[1])*longest)-1e-9)),one=volume/count
 const outer=one>ring(walls[0])*longest?sqrt(inner*inner+one/(PI*longest)):inner+walls[0]
 return {count,inner,outer,long:one/(PI*(outer*outer-inner*inner))}
}
/** Every cuff on a loc: where its middle sits along the loc from the skin [mm], and its size. They hang where the books of the loc have the weight (`hung`). @param {object} S - result of `shapeOf` @returns {{at:number,inner:number,outer:number,long:number}[]} */
export function beadsOn(S){
 const {loc}=S,out=[];for(let i=0;i<S.n;i++){
  if(!(loc.hung[i]>0))continue;const {count,...size}=cuffs(loc.hung[i]*hairGrams,S.wide[i]/2),step=size.long+between,half=(count*step-between)/2,middle=min(max((S.s[i]+S.s[i+1])/2,half),max(half,S.length-half))
  for(let q=0;q<count;q++)out.push({at:middle-half+size.long/2+q*step,...size})
 }
 return out
}
