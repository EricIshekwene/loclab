// The hairs between the scalp and a grown loc: every hair of a section from its hole to the place where the loc holds it.
//
// One hold is a crossing with other hairs. It gives way and lets the hair turn. Only the next hold behind it fixes the hair in the
// loc, as two nails fix a slat. So for the scalp a hair is as long as the way to its second hold: hair that is caught right above
// the skin does not pull like a stiff wire.
//
// The scalp pulls at these hairs (lab/scalp), and a hand takes single ones out (lab/individual.js). They come in the format of
// `rootedFibres` in lab/groom.js, with one place per point instead of two. How long the free part of a hair is follows from its
// holds, not from a rule: a hair that no other hair holds ends with its own loose tip.
//
// Lengths in mm, places in head axes.
import {BufferAttribute,BufferGeometry} from 'three'
import {footprint} from '../follicles.js'
import {coil} from './fibre.js'
import {bendOf,dampOf,grownTo,guideFor,hairsAlong} from './grown.js'
import {loadedInside} from './inside.js'
import {log} from './mathx.js'
import {draw,purposes as P} from './random.js'
import {giveOf,opensAt,slides} from './roots.js'
import {valuesOf} from './settings.js'
import {piece} from './loc.js'
const {ceil,floor,hypot,max,min,sqrt}=Math

/** Distance of the points on a hair [mm], fewest and most pieces of a hair. A coil of 4C hair of 6.3 mm gets 12 of them. Hair that is longer than 240 mm before anything holds it gets longer pieces. */
const grain=.5,fewest=24,most=480
/** Hair between the skin and the middle of a hold at the least, for a curvature of the hair [mm]. Half of the hair that one whole turn round another hair takes lies on each side of its middle, so nearer to the skin no turn has room. In the strand study (strands/studies/hold.mjs, after 300 rubs) the middle winding took 2.4 mm of 4C hair for .8 of a turn, 2.8 mm of 4B, 3.5 mm of 4A and 4.0 mm of 3C, which makes 1.2 to 1.4 radii of curvature for half of a turn. Straighter hair made no windings there and counts like 3C. */
const nearest=curvature=>1.25/max(.45,curvature)
/** Where a loc first holds the hair that stands in each hole: at its last winding before the skin, or nearer to the skin where a coil or twist carries it.
 * @param {import('./loc.js').Loc} loc @param {number} [more] - holds that a hair passes before the place that counts: 0 = the first one, 1 = the second one
 * @returns {{mm:Float64Array,loose:Uint8Array,place:Float64Array}} hair from the skin to that place [mm], the whole hair when nothing holds it there (then `loose` = 1), 0 for an empty hole; `place` = where on the loc that is, in the axis of `loc.at` [mm]
 * @equation windings: read from the list of the loc; a hook gives way and does not count. None lies nearer to the skin than `nearest`. Coil or twist: it grips a hair where the order x `twistHolds` along it, from the skin on, adds up to -ln(chance of this hair), and the next time one unit further on
 */
export function firstHolds(loc,more=0){
 const n=loc.size,{holes}=loc,sum=new Float64Array(n+1),mm=new Float64Array(holes),place=new Float64Array(holes),loose=new Uint8Array(holes),{clock:c,laws:{twistHolds}}=loc,first=loc.at(0),close=nearest(coil(loc.values).curvature);for(let i=0;i<n;i++)sum[i+1]=sum[i]+piece*twistHolds*max(0,loc.order[i])
 const upTo=x=>{const q=min(n,max(0,(x-first)/piece)),i=min(n-1,floor(q));return sum[i]+(q-i)*(sum[i+1]-sum[i])}
 for(let k=0;k<holes;k++){
  const long=loc.lengthOf(k);if(!(long>0))continue
  const tip=loc.tipOf(k),top=loc.rootOf(k),high=upTo(top),low=upTo(tip),by=-log(draw(loc.seed,P.hold,loc.who[k],c.generation[k])),holds=loc.lastWindings(k,more+1)
  for(let i=0;i<=more&&high-by-i>low;i++)holds.push(find(sum,high-by-i,first))
  const x=holds.sort((a,b)=>b-a)[more];if(x>=tip){place[k]=min(x,loc.placeOn(k,close));mm[k]=loc.mmOn(k,place[k],top)}else{mm[k]=long;loose[k]=1;place[k]=tip}
 }
 return {mm,loose,place}
}
/** Place at which the sum of the holds, counted from the tip end of the loc, has a value. */
function find(sum,value,first){let a=0,b=sum.length-1;while(b-a>1){const m=(a+b)>>1;if(sum[m]>value)b=m;else a=m}const d=sum[b]-sum[a];return first+piece*(a+(d>0?min(1,max(0,(value-sum[a])/d)):0))}

/** The root hairs of a grown loc.
 * @param {object} h - guide of the loc: line, L, box, p, n, care @param {object} s - settings of the case @param {object} [o] - `count` = holes, `block` = solved hair; without them they are looked up, and `insideFor(valuesOf(s))` has to be done before; `fixed` = true leads every hair on to its second hold, where the loc has it for good
 * @returns {BufferGeometry} position: N + 1 points per hair from its hole on; labIndex: place of each point along the guide, counted in its joints;
 *  userData: hairs, N, packed = one place per point, lengths = length of the line of each hair (0 = empty hole), freeMask = 1 for hairs that nothing holds, follicles = direction out of the skin at each hole, diameters [mm];
 *   hidden = hair of each that lies in the loc beyond the end of its line [mm]; force = slow, straight pull at which that part begins to slide out [N], as wet as the hair of the case is today: Infinity with a knot, 0 for a hair that nothing holds; give = how far the hair gives until then, because its coils in the loc are drawn straight [mm]; opens = pull that takes half of the coil out of a hair, one number for the loc [N]. See `slide`, `slidesOn`, `giveOf` and `opensAt` in roots.js
 * @limits the line has a point every 0.5 mm, so it is up to 1 % shorter than the hair in a coil of 4C hair. A hair that has no second hold is fixed at its tip, with the force of its first one
 */
export function rootHairs(h,s,{count=footprint(h,s).hairs,block=loadedInside(valuesOf(s)),fixed=false}={}){
 const {loc,records}=grownTo(h,s,count),{mm:first,loose,place}=firstHolds(loc),mm=fixed?firstHolds(loc,1).mm:first,N=max(fewest,min(most,ceil(mm.reduce((a,x)=>max(a,x),0)/grain))),points=new Float32Array(3*count*(N+1)),joint=new Float32Array(count*(N+1)),lengths=new Float64Array(count),{force,give,hidden,opens}=heldBy(loc,fixed?firstHolds(loc,1):{mm:first,loose,place},{mm:first,loose,place},s),diameters=new Float32Array(count),last=h.line.length-1;let free=0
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
 g.userData={hairs:count,N,packed:true,grown:true,sections:1,segments:N*count,freeMask:loose,freeEnds:free,hidden,force,give,opens,follicles:Float32Array.from(records.normal),diameters,lengths,excursions:[],maxMismatch:0};return g
}

/** Share of the standing hairs that carry a loc at the least, and shortest hair that can take part [mm]. Hair that nothing holds yet hangs side by side in a tuft. Who takes the tuft has all of its hairs in the hand at once, so the hand holds them and not their tangles; fingers cannot hold shorter hair (both are assumptions). */
const together=.5,graspable=10
/** What the scalp feels when somebody pulls at the whole loc: its root hairs, and where the loc holds too few of them, loose ones that carry with them.
 * @param {BufferGeometry} g - result of `rootHairs`
 * @returns {{points:Float32Array,lengths:Float64Array,loose:Uint8Array,hold:object}} N + 1 places per hair, length of each line [mm], 1 for a hair that carries nothing, and what holds the others, see `rootHairs`. All hairs are loose when nobody could take hold of the loc
 * @equation hairs that carry = the held ones, and the longest loose ones until `together` of all standing hairs are reached. Each of these is held at half of its length, and does not slip there
 */
export function carrying(g){
 const {N,hairs,lengths,freeMask,hidden,force,give,opens}=g.userData,points=g.attributes.position.array,spare=[];let stand=0,held=0
 for(let k=0;k<hairs;k++)if(lengths[k]>0){stand++;if(!freeMask[k])held++;else if(lengths[k]>=graspable)spare.push(k)}
 const more=ceil(together*stand)-held;if(!(more>0&&spare.length))return {points,lengths,loose:freeMask,hold:{hidden,force,give,opens}}
 const to={points:points.slice(),lengths:lengths.slice(),loose:freeMask.slice(),hold:{hidden:hidden.slice(),force:force.slice(),give:give.slice(),opens}}
 for(const k of spare.sort((a,b)=>lengths[b]-lengths[a]||a-b).slice(0,more)){
  const a=3*k*(N+1),p=to.points;let sum=0
  for(let i=1;i<=N;i++){
   const j=i>>1,b=a+3*i,c=a+3*j;for(let x=0;x<3;x++)p[b+x]=i%2?(points[c+x]+points[c+3+x])/2:points[c+x]
   sum+=hypot(p[b]-p[b-3],p[b+1]-p[b-2],p[b+2]-p[b-1])
  }
  to.loose[k]=0;to.hold.force[k]=Infinity;to.hold.give[k]=0;to.hold.hidden[k]=lengths[k]-sum;to.lengths[k]=sum
 }
 return to
}
/** Whether a hand can take hold of a loc: only when a hair that carries it is long enough for fingers. @param {BufferGeometry} g - result of `rootHairs` @returns {boolean} false after clippers, until the hair has grown back */
export function canHold(g){const {lengths,loose,hold}=carrying(g);return lengths.some((mm,k)=>mm>0&&!loose[k]&&mm+hold.hidden[k]>=graspable)}

/** What holds the outer part of every hair that stands in the skin, from its hold on: see `rootHairs`. `holds`, `first` = results of `firstHolds`; a hair without the one is held by the other, or by nothing. One row for each hole of the section. */
function heldBy(loc,holds,first,s){
 const n=loc.holes,damp=dampOf(s),bend=bendOf(s),{curvature}=coil(loc.values),opens=opensAt({curvature,bend,damp}),by=k=>holds.loose[k]?first:holds,hidden=new Float64Array(n),give=new Float64Array(n),force=Float64Array.from(loc.grips(Array.from({length:n},(_,k)=>[k,by(k).place[k],0])),r=>slides(r===Infinity?1e300:r,loc,damp))
 for(let k=0;k<n;k++){
  const {mm,loose,place}=by(k);if(!(mm[k]>0)||loose[k]){force[k]=0;continue}
  const i=max(0,min(loc.size-1,floor((place[k]-loc.at(0))/piece)));hidden[k]=max(0,loc.lengthOf(k)-mm[k]);give[k]=giveOf(hidden[k],force[k],{curvature,contour:loc.contour[i],packing:loc.packing[i],bend,damp})
 }
 return {force,give,hidden,opens}
}
/** Shares of the hairs for which the guide of every loc tells `fixedBelow`, so that nobody has to grow the loc again for it: .6 is as far down as a hand can hold it, .95 is where it is one body (lab/scalp). */
const shares=[.6,.95]
/** How far up a loc the hairs of its root end, for its guide.
 * @param {object} S - the loc, see `grownTo` @param {number[]} [list] - shares of the hairs that are fixed below that height [share]
 * @returns {number[]} height over the skin along the loc for each share [mm], 0 when the loc has no hair in the skin
 * @equation the value at the share in the sorted list of the heights of all second holds
 */
export function fixedIn({loc,shape:S},list=shares){
 const {mm,place}=firstHolds(loc,1),{loose}=firstHolds(loc),heights=[]
 for(let k=0;k<loc.holes;k++){if(!(mm[k]>0)||loose[k])continue;const q=min(S.n,max(0,place[k]/piece-S.first)),i=min(S.n-1,floor(q));heights.push(S.s[i]+(q-i)*(S.s[i+1]-S.s[i]))}
 heights.sort((a,b)=>a-b);return list.map(share=>heights.length?heights[floor(share*(heights.length-1))]:0)
}
/** How far up a loc the hairs of its root end: below that it is a net of single hairs, above it is one body.
 * @param {object} h - guide of the loc @param {object} s - settings of the case @param {number} share - share of the hairs that are fixed below that height [share]
 * @returns {number} height over the skin along the loc [mm], 0 when the loc has no hair in the skin
 * @equation see `fixedIn`
 */
export function fixedBelow(h,s,share){
 const count=footprint(h,s).hairs,k=shares.indexOf(share);return k<0?fixedIn(grownTo(h,s,count),[share])[0]:guideFor(h,s,count).fixed[k]
}
