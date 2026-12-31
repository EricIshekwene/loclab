// Where the hair begins and ends on a head: front, sides, nape and the bare border round the ear.
//
// Without settings the lines keep today's angles, so they move along with the head. A height, a width
// or a recession in millimetres is looked up on the finished head and turned into angles.
import tables from './template-data.js'
const {PI,abs,hypot,max,min}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'line-three-points',where:'makeLines',what:'The front line runs through its middle and its two outer points. Between them it follows today\'s curve, shifted smoothly.',
  why:'Only these points were measured (09-F07, F08, F20 to F23).',effect:'No widow\'s peak, no wavy line, both sides alike.',evidence:'assumption'},
 {id:'line-width',where:'outerPoint',what:'The outer point lies 28.1 mm lower than the middle when nothing has receded. Its width was measured on magazine photographs.',
  why:'Women in 09-F08: 60.3 mm above the brow in the middle, 32.2 at the outer end.',effect:'The outer point can be off by about 10 mm.',evidence:'derived'},
 {id:'line-width-cap',where:'outerPoint',what:'The outer point never lies further round than 1.26 rad, just in front of the widest place of the head.',why:'Beyond it a front line has no meaning.',
  effect:'Widths above about 0.95 of the head breadth are not reached. They are listed in `missed`.',evidence:'derived'},
 {id:'line-nape',where:'makeLines',what:'A nape height moves the back line in the middle and fades to nothing at the ears.',why:'Nobody measured nape borders (09, "Not found").',effect:'The shape of the nape line is always today\'s.',evidence:'assumption'},
 {id:'line-side',where:'sideLimit',what:'Hair ends at 1.32 rad to either side, about 25 mm above the ear, as today.',why:'Today\'s sections end there.',effect:'A strip above each ear has no sections. `scalpArea` leaves it out.',evidence:'derived'},
 {id:'line-ear',where:'earBorder',what:'The bare border is 5 mm wide all round the root of the ear.',why:'No measurement was found.',effect:'Can be off by 5 mm.',evidence:'assumption'}
]

/** Today's front line.
 * @param {number} u - place from side to side [rad]
 * @returns {number} v [rad]
 * @equation v = -1.032 - 0.017 |u|
 * @source `partition` in lab/grid.js
 * @limits none
 */
export const todayFront=u=>-1.032-.017*abs(u)
/** Today's nape line.
 * @param {number} u - place from side to side [rad]
 * @returns {number} v [rad]
 * @equation v = 2.15 - 0.23 (|u| / 1.32)^3
 * @source `partition` in lab/grid.js
 * @limits none
 */
export const todayBack=u=>2.15-.23*(abs(u)/1.32)**3
/** Largest |u| with hair sections.
 * @type {number} place [rad]
 * @equation none
 * @source `partition` in lab/grid.js
 * @limits see limits: line-side
 */
export const sideLimit=1.32

/** Bare border round the wearer's left ear, x > 0. The right one is its mirror image (-u, v).
 * @type {number[][]} closed list of [u, v]; v runs on past PI in front of the ear, so that the list has no jump [rad]
 * @equation root of the ear + 5 mm
 * @source lab/shape/tables.mjs
 * @limits see limits: line-ear
 */
export const earBorder=Object.freeze(tables.ear.map(Object.freeze))

/** Outer hairline point on today's line: full width 137 mm.
 * @type {object} {width [mm], drop [mm]}
 * @equation width: mean of 09-F07; drop: 60.3 - 32.2, women in 09-F08
 * @source 09-F07, F08
 * @limits see limits: line-width
 */
const plain=Object.freeze({width:137,drop:28.1})
/** Furthest place of the outer point.
 * @type {number} |u| [rad]
 * @equation none
 * @source just in front of the widest place of the head, tried on 999 drawn heads
 * @limits see limits: line-width-cap
 */
const furthest=1.26
/** Smooth step.
 * @param {number} t - place between 0 and 1 [none]
 * @returns {number} 0 below 0, 1 above 1, no kink at either end [none]
 * @equation 3 t^2 - 2 t^3
 * @source textbook
 * @limits none
 */
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)

/** Tells whether a place lies inside the bare border of an ear.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back, any turn [rad]
 * @returns {boolean} true where no hair grows because of the ear [none]
 * @equation even and odd crossings with `earBorder`
 * @source none, geometry
 * @limits none
 */
export function nearEar(u,v){
 const x=abs(u),y=((v%(2*PI))+2*PI)%(2*PI);let inside=false
 for(let i=0,j=earBorder.length-1;i<earBorder.length;j=i++){const [a,b]=earBorder[i],[c,d]=earBorder[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside}
 return inside
}

/** Finds v on the middle line for a height.
 * @param {Function} surface - (u, v, out) -> point of the scalp [mm]
 * @param {number} height - z that is wanted [mm]
 * @param {number} low - v where z is too small [rad]
 * @param {number} high - v where z is too large [rad]
 * @returns {number} v [rad]
 * @equation bisection
 * @source none
 * @limits ends at `low` or `high` when the height is not on the way
 */
function turnAt(surface,height,low,high){
 const p=[0,0,0]
 for(let k=0;k<60;k++){const m=(low+high)/2;if(surface(0,m,p)[2]<height)low=m;else high=m}
 return (low+high)/2
}

/** Finds the place at a given distance from the middle plane on a line v = line(u).
 * @param {Function} surface - (u, v, out) -> point of the scalp [mm]
 * @param {number} x - distance from the middle plane [mm]
 * @param {Function} line - u -> v [rad]
 * @returns {number} u, at most `furthest` [rad]
 * @equation bisection
 * @source none
 * @limits see limits: line-width-cap
 */
function sideAt(surface,x,line){
 const p=[0,0,0];let low=.2,high=furthest
 if(surface(high,line(high),p)[0]<x)return high
 for(let k=0;k<60;k++){const m=(low+high)/2;if(surface(m,line(m),p)[0]<x)low=m;else high=m}
 return (low+high)/2
}

/** Outer point of a front line that has not receded: a given width, 28.1 mm below the middle.
 * @param {Function} surface - (u, v, out) -> point of the scalp [mm]
 * @param {number} width - distance between both outer points [mm]
 * @param {number} height - z of the middle of the line [mm]
 * @param {number} least - lowest v of the map [rad]
 * @returns {number[]} [u, v] [rad]
 * @equation x = width / 2 and z = height - 28.1 on the front half of the head, found one after the other
 * @source 09-F07, F08
 * @limits see limits: line-width, line-width-cap
 */
function outerPoint(surface,width,height,least){
 const p=[0,0,0];let u=.9,v=-1
 for(let n=0;n<40;n++){
  let low=least,high=-.2;for(let k=0;k<50;k++){const m=(low+high)/2;if(surface(u,m,p)[2]<height-plain.drop)low=m;else high=m}
  v=(low+high)/2;const next=sideAt(surface,width/2,()=>v);if(abs(next-u)<1e-9)break;u=next
 }
 return [u,v]
}

/** Makes the lines of a head and measures them.
 * @param {object} head - {surface, range, notch}: point of the scalp, map range, right ear notch [mm, rad]
 * @param {object} given - {hairlineHeight, hairlineWidth, templeRecession, napeHeight}, each optional [mm]
 * @returns {object} {lines, measures, missed}; `lines` = {front(u), back(u), sideLimit, earBorder, nearEar(u, v), outer} [rad]
 * @equation front = today + a + b S(|u|): a moves the middle to its height, b moves the outer point to its place; S rises smoothly from 0 at the middle to 1 at the outer point and falls to 0 at the side, over 0.12 rad at least.
 *  back = 2.15 + c - (0.23 + c)(|u| / 1.32)^3
 * @source heights over the ear hole: 09-F22, F23; the rest see limits
 * @limits see limits
 */
export function makeLines({surface,range,notch},given={}){
 const p=[0,0,0],[least]=range.v,most=range.v[1],missed=[],has=name=>given[name]!==undefined
 const height=(u,v)=>surface(u,v,p)[2]-notch[2]
 const a=has('hairlineHeight')?turnAt(surface,notch[2]+given.hairlineHeight,least,-.2)-todayFront(0):0
 const even=u=>todayFront(u)+a,top=()=>surface(0,even(0),p)[2]
 // Where today's own line has its outer point, and how far behind an unreceded line that is.
 const along=(u,from,to)=>{let s=0;const q=[0,0,0],r=[0,0,0],n=24;surface(u,from,q);for(let k=1;k<=n;k++){surface(u,from+(to-from)*k/n,r);s+=hypot(r[1]-q[1],r[2]-q[2]);q[1]=r[1];q[2]=r[2]}return to<from?-s:s}
 const measured=(u,v,width)=>along(u,outerPoint(surface,width,top(),least)[1],v)
 let turn=sideAt(surface,plain.width/2,even),b=0
 const plainWidth=2*surface(turn,even(turn),p)[0],plainRecession=measured(turn,even(turn),plainWidth)
 let width=plainWidth,recession=plainRecession
 if(has('hairlineWidth')||has('templeRecession')){
  width=given.hairlineWidth??plainWidth;recession=given.templeRecession??plainRecession
  const [,from]=outerPoint(surface,width,top(),least)
  // Back along the skin by the recession, at the same distance from the middle plane.
  let low=max(least,from-.8),high=min(1,from+1.4);for(let k=0;k<50;k++){const m=(low+high)/2,at=sideAt(surface,width/2,()=>m);if(along(at,from,m)<recession)low=m;else high=m}
  const v=(low+high)/2;turn=sideAt(surface,width/2,()=>v);b=v-even(turn)
  width=2*surface(turn,v,p)[0];recession=along(turn,from,v)
 }
 const front=b===0&&a===0?todayFront:u=>{const x=abs(u);return todayFront(u)+a+b*(x<turn?smooth(x/turn):1-smooth((x-turn)/max(sideLimit-turn,.12)))}
 const c=has('napeHeight')?turnAt((u,v,q)=>surface(u,-v,q),notch[2]+given.napeHeight,-most,-1.5)*-1-todayBack(0):0
 const back=c===0?todayBack:u=>2.15+c-(.23+c)*min(1,abs(u)/sideLimit)**3
 const measures={hairlineHeight:height(0,front(0)),hairlineForward:notch[1]-surface(0,front(0),p)[1],hairlineWidth:width,templeRecession:recession,napeHeight:height(0,back(0))}
 for(const name in given)if(has(name)&&abs(measures[name]-given[name])>.5)missed.push({name,wanted:given[name],got:measures[name]})
 return {lines:Object.freeze({front,back,sideLimit,earBorder,nearEar,outer:Object.freeze([turn,front(turn)])}),measures,missed}
}

/** Area of the scalp between the lines.
 * @param {Function} surface - (u, v, out) -> point of the scalp [mm]
 * @param {object} lines - {front, back, sideLimit} [rad]
 * @returns {number} area [cm2]
 * @equation sum of |Pu x Pv| over cells of about 0.02 rad, places inside the border of an ear left out
 * @source geometry
 * @limits see limits: line-side
 */
export function areaBetween(surface,lines){
 const n=132,m=160,a=[0,0,0],b=[0,0,0],c=[0,0,0],d=[0,0,0];let sum=0
 for(let i=0;i<n;i++){
  const u=-lines.sideLimit+2*lines.sideLimit*i/n,w=u+2*lines.sideLimit/n,mid=(u+w)/2,f=lines.front(mid),e=lines.back(mid)
  surface(u,f,a);surface(w,f,b)
  for(let j=0;j<m;j++){
   const v=f+(e-f)*(j+1)/m;surface(u,v,c);surface(w,v,d)
   if(!nearEar(mid,v-(e-f)*.5/m)){
    const x=d[0]-a[0],y=d[1]-a[1],z=d[2]-a[2],p=c[0]-b[0],q=c[1]-b[1],r=c[2]-b[2];sum+=.5*hypot(y*r-z*q,z*p-x*r,x*q-y*p)}
   for(let k=0;k<3;k++){a[k]=c[k];b[k]=d[k]}
  }
 }
 return sum/100
}
