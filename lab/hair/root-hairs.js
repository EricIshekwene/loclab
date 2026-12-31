// The hairs between the scalp and a grown loc: every hair of a section from its hole to the first place where the loc holds it.
//
// The scalp pulls at these hairs (lab/scalp), and a hand takes single ones out (lab/individual.js). They come in the format of
// `rootedFibres` in lab/groom.js, with one place per point instead of two. How long the free part of a hair is follows from its
// holds, not from a rule: a hair that no other hair holds ends with its own loose tip.
//
// Lengths in mm, places in head axes.
import {BufferAttribute,BufferGeometry} from 'three'
import {footprint} from '../follicles.js'
import {grownTo,hairsAlong} from './grown.js'
import {loadedInside} from './inside.js'
import {log} from './mathx.js'
import {valuesOf} from './settings.js'
import {mmBetween,piece} from './loc.js'
const {ceil,floor,hypot,max,min,sqrt}=Math

/** Distance of the points on a hair [mm], fewest and most pieces of a hair. A coil of 4C hair of 6.3 mm gets 12 of them. Hair that is longer than 240 mm before anything holds it gets longer pieces. */
const grain=.5,fewest=24,most=480
/** Grip of a coil or a twist in full order, per mm of hair, against that of one hold. Hairs that lie side by side in a twist carry each other by friction although none is wound round another.
 * @source assumption: one hold per 10 mm, the same free length at which a piece starts to count as half locked */
const twistHolds=.1

/** Where a loc first holds the hair that stands in each hole.
 * @param {import('./loc.js').Loc} loc
 * @returns {{mm:Float64Array,loose:Uint8Array}} hair from the skin to that place [mm], the whole hair when nothing holds it (then `loose` = 1), 0 for an empty hole
 * @equation holds along the hair from the skin to the place = -ln(chance of this hair): the first hold of a hair whose holds lie at random; the same draw decides whether a hair that falls stays in the loc
 */
export function firstHolds(loc){
 const n=loc.size,sum=new Float64Array(n+1),mm=new Float64Array(loc.count),loose=new Uint8Array(loc.count),{clock:c}=loc,first=loc.at(0);for(let i=0;i<n;i++)sum[i+1]=sum[i]+piece*(loc.holds[i]+twistHolds*max(0,loc.order[i]))
 const upTo=x=>{const q=min(n,max(0,(x-first)/piece)),i=min(n-1,floor(q));return sum[i]+(q-i)*(sum[i+1]-sum[i])}
 for(let k=0;k<loc.count;k++){
  const long=loc.lengthOf(k);if(!(long>0))continue
  const tip=loc.tipOf(k),top=loc.rootOf(k),run=loc.run[k],s=c.speed[k],old=c.generation[k]===0&&loc.first[k]>0&&c.born[k]<0,edge=old?max(tip,min(top,run)):tip,high=upTo(top);let left=-log(max(1e-300,loc.chance[k])),x=NaN
  // Hair that grew since day 0 is `speed` mm per mm of the average hair, what stood there before is 1.
  const grown=s*(high-upTo(edge));if(left<=grown)x=find(sum,high-left/s,first);else if(edge>tip&&(left-=grown)<=upTo(edge)-upTo(tip))x=find(sum,upTo(edge)-left,first)
  if(x>=tip)mm[k]=mmBetween(x,top,s,old,run);else{mm[k]=long;loose[k]=1}
 }
 return {mm,loose}
}
/** Place at which the sum of the holds, counted from the tip end of the loc, has a value. */
function find(sum,value,first){let a=0,b=sum.length-1;while(b-a>1){const m=(a+b)>>1;if(sum[m]>value)b=m;else a=m}const d=sum[b]-sum[a];return first+piece*(a+(d>0?min(1,max(0,(value-sum[a])/d)):0))}

/** The root hairs of a grown loc.
 * @param {object} h - guide of the loc: line, L, box, p, n, care @param {object} s - settings of the case @param {object} [o] - `count` = holes, `block` = solved hair; without them they are looked up, and `insideFor(valuesOf(s))` has to be done before
 * @returns {BufferGeometry} position: N + 1 points per hair from its hole on; labIndex: place of each point along the guide, counted in its joints;
 *  userData: hairs, N, packed = one place per point, lengths = length of the line of each hair (0 = empty hole), freeMask = 1 for hairs that nothing holds, follicles = direction out of the skin at each hole, diameters [mm]
 * @limits the line has a point every 0.5 mm, so it is up to 1 % shorter than the hair in a coil of 4C hair
 */
export function rootHairs(h,s,{count=footprint(h,s).hairs,block=loadedInside(valuesOf(s))[0]}={}){
 const {loc,records}=grownTo(h,s,count),{mm,loose}=firstHolds(loc),N=max(fewest,min(most,ceil(mm.reduce((a,x)=>max(a,x),0)/grain))),points=new Float32Array(3*count*(N+1)),joint=new Float32Array(count*(N+1)),lengths=new Float64Array(count),diameters=new Float32Array(count),last=h.line.length-1;let free=0
 for(let k=0;k<count;k++){diameters[k]=sqrt(records.wide[k]*records.thin[k])/1000;for(let i=0;i<=N;i++)for(let c=0;c<3;c++)points[3*(k*(N+1)+i)+c]=records.position[3*k+c]}
 hairsAlong(h,s,count,{block,every:grain,want:()=>false,stubs:k=>mm[k]},x=>{
  const k=x.hole,a=3*k*(N+1),end=min(mm[k],(x.count-1)*x.step)/x.step;let sum=0
  for(let i=0;i<=N;i++){
   const q=end*i/N,j=min(x.count-2,floor(q)),t=q-j,b=a+3*i;for(let c=0;c<3;c++)points[b+c]=x.points[3*j+c]*(1-t)+x.points[3*j+3+c]*t
   joint[k*(N+1)+i]=min(last-1e-4,max(0,(x.places[j]*(1-t)+x.places[j+1]*t)/h.L*last)) // not a limit: a place beyond the tip counts as the tip
   if(i)sum+=hypot(points[b]-points[b-3],points[b+1]-points[b-2],points[b+2]-points[b-1])
  }
  lengths[k]=sum
 })
 for(let k=0;k<count;k++)if(!(lengths[k]>0))loose[k]=0;else free+=loose[k]
 const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(points,3));g.setAttribute('labIndex',new BufferAttribute(joint,1))
 g.userData={hairs:count,N,packed:true,grown:true,sections:1,segments:N*count,freeMask:loose,freeEnds:free,follicles:Float32Array.from(records.normal),diameters,lengths,excursions:[],maxMismatch:0};return g
}
