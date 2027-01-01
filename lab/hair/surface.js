// The free stretches of the hairs of a grown loc: which part of which hair lies on the outside, so that a hand can take it.
//
// `surfaceOf` in lab/scalp/surface.js gives the same list for locs whose surface was drawn by a rule. Here every stretch is a
// part of a real hair: it is known which hole the hair stands in or once stood in, how far the stretch is from the scalp, how
// much of the hair lies inside the loc on both sides, and how many holds other hairs have on it there.
//
// Lengths in mm, places in head axes. A "joint" is a place along the guide of the loc, counted in its points.
import {footprint} from '../follicles.js'
import {coil} from './fibre.js'
import {bendOf,dampOf,grownTo,hairsAlong} from './grown.js'
import {loadedInside} from './inside.js'
import {angle} from './mathx.js'
import {giveOf,slides} from './roots.js'
import {valuesOf} from './settings.js'
import {piece} from './loc.js'
import {outline,pieceAt,reachOf} from './shape.js'
import {bent} from './way.js'
const {floor,hypot,max,min,sqrt}=Math

/** Share of the half width inside which nothing of a hair can be reached. @source the same number as for the older locs, lab/scalp/surface.js */
const body=.89
/** Shortest stretch that counts [mm of hair]. @source the same */
const least=1.5
/** Distance of the points of a hair [mm]. A coil of 4C hair of 6.3 mm gets 16 of them. */
const every=.4
/** Kinds of hair, with the numbers of lab/strands.js: 1 stands in the scalp, 2 came out of it and is held by the loc. */
const stands=1,fell=2

/** Every free stretch of a grown loc.
 * @param {object} h - guide of the loc: id, seed, line, L, radii, box, p, n [mm]
 * @param {object} s - settings of the case
 * @param {object} [o] - `count` = holes of the section, `block` = solved hair (inside.js); without them they are looked up, and `insideFor(valuesOf(s))` has to be done before
 * @returns {object} the fields of `surfaceOf` in lab/scalp/surface.js, and
 *  per hair: hole, or its row behind them for hair without a hole here; generation = which hair of the hole; width [mm]; rooted = 1 when it stands in the scalp; long = its length [mm]
 *  per stretch, in the order from the root end to the tip: fromRoot = hair between its root end and the first point of the stretch [mm];
 *  buried = two numbers, hair inside the loc before and behind it, until it is free again or ends [mm]; held = two numbers, holds of other hairs on these two parts;
 *  force = two numbers, slow, straight pull at which the hair begins to slide out of the loc with its root end, and with its tip [N], as wet as the hair of the case is today: Infinity when that end stands in the skin or sits in a knot; give = two numbers, how far the hair gives on that side until then [mm]. See `slide` and `giveOf` in roots.js
 * @limits a hair that is held on the outside by another one still counts as one stretch; `held` only counts the holds inside
 */
export function surfaceOfGrown(h,s,{count=footprint(h,s).hairs,block=loadedInside(valuesOf(s))}={}){
 const {shape:S,loc,rows,axes}=grownTo(h,s,count),way=bent(h.line,h.L,axes.side,axes.out),last=h.line.length-1,joints=h.radii.length-1,A=new Float64Array(12),half=z=>{const q=min(joints-1e-6,max(0,z/h.L*joints)),i=floor(q);return (h.radii[i]+(q-i)*(h.radii[i+1]-h.radii[i]))*reach(z)},reach=reachOf(h)
 let room=1<<16,points=new Float32Array(3*room),joint=new Float32Array(room),total=0,deep=new Float32Array(4096)
 const starts=[0],kinds=[],numbers=[],hole=[],generation=[],width=[],rooted=[],long=[],from=[],to=[],hair=[],open=[],fromRoot=[],buried=[],held=[],ends=[];let out=0
 hairsAlong(h,s,count,{block,every},x=>{
  const {count:n,step}=x,id=kinds.length,first=starts.at(-1),number=x.standing?x.hole:out++
  if(deep.length<n)deep=new Float32Array(2*n)
  // How deep every point lies: 0 on the middle line, 1 at the edge. Below the place where the loc begins nothing counts as inside.
  for(let i=0;i<n;i++){const z=x.places[i];way.at(z,A);const a=x.points[3*i]-A[0],b=x.points[3*i+1]-A[1],c=x.points[3*i+2]-A[2],d=a*A[9]+b*A[10]+c*A[11],[i2,part]=pieceAt(S,z);deep[i]=sqrt(max(0,a*a+b*b+c*c-d*d))/max(.05,half(z)*outline(S,i2,part,angle(a*A[3]+b*A[4]+c*A[5],a*A[6]+b*A[7]+c*A[8])))}
  // The way from the scalp to the first place inside the loc belongs to the root of the hair.
  let i=0;if(x.standing){while(i<n&&!(x.places[i]>S.height&&deep[i]<body))i++}
  const list=[];while(i<n){while(i<n&&deep[i]<=body)i++;if(i>=n)break;const a=max(0,i-1);while(i<n&&deep[i]>body)i++;const b=min(n-1,i);if((b-a)*step>=least)list.push([a,b])}
  if(!list.length)return
  while(total+n>room){room*=2;const p=new Float32Array(3*room),j=new Float32Array(room);p.set(points.subarray(0,3*total));j.set(joint.subarray(0,total));points=p;joint=j}
  points.set(x.points.subarray(0,3*n),3*total);for(let q=0;q<n;q++)joint[total+q]=min(last-1e-4,max(0,x.places[q]/h.L*last)) // not a limit: a place beyond the tip counts as the tip
  total+=n;starts.push(total);kinds.push(x.standing?stands:fell);numbers.push(number);hole.push(x.hole);generation.push(x.generation);width.push(sqrt(rows.wide[x.hole]*rows.thin[x.hole])/1000);rooted.push(x.standing?1:0);long.push(x.mm)
  const grip=(a,b)=>{let sum=0;for(let q=a;q<b;q++)sum+=loc.holds[pieceAt(S,x.places[q])[0]]*step;return sum}
  list.forEach(([a,b],q)=>{const before=q?list[q-1][1]:0,behind=q+1<list.length?list[q+1][0]:n-1;from.push(first+a);to.push(first+b);hair.push(id);open.push(b===n-1&&deep[b]>body?1:0);fromRoot.push(a*step);buried.push((a-before)*step,(behind-b)*step);held.push(grip(before,a),grip(b,behind));const me=x.standing?x.hole:loc.count+x.q;ends.push([me,loc.placeOn(me,a*step),1],[me,loc.placeOn(me,b*step),0])})
 })
 // What holds both sides of every stretch.
 const damp=dampOf(s),bend=bendOf(s),{curvature}=coil(loc.values),force=Float32Array.from(loc.grips(ends),r=>slides(r===Infinity?1e300:r,loc,damp)),give=new Float32Array(force.length)
 ends.forEach(([me,place,tip],i)=>{const {root,tip:end}=loc.hairAt(me),j=max(0,min(loc.size-1,floor((place-loc.at(0))/piece)));give[i]=giveOf(tip?loc.mmOn(me,place,root):loc.mmOn(me,end,place),force[i],{curvature,contour:loc.contour[j],packing:loc.packing[j],bend,damp})})
 // A ball round every stretch and the reach round every joint, for a quick search.
 const m=from.length,ball=new Float32Array(4*m),middle=new Float32Array(m),around=new Float32Array(last+1)
 for(let k=0;k<m;k++){
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];let far=0
  for(let i=from[k];i<=to[k];i++){const j=floor(joint[i]),a=h.line[j];let d=0;for(let c=0;c<3;c++){const v=points[3*i+c];low[c]=min(low[c],v);high[c]=max(high[c],v);d+=(v-a[c])**2}around[j]=max(around[j],sqrt(d))}
  const mid=low.map((v,c)=>(v+high[c])/2);for(let i=from[k];i<=to[k];i++)far=max(far,hypot(points[3*i]-mid[0],points[3*i+1]-mid[1],points[3*i+2]-mid[2]))
  ball.set([...mid,far],4*k);middle[k]=joint[(from[k]+to[k])>>1]
 }
 // The body that hides what lies behind it, from the place on where the loc begins.
 const rings=2*last,core=new Float32Array(4*(rings+1)),coreJoint=new Float32Array(rings+1);for(let f=0;f<=rings;f++){const z=f/rings*h.L;way.at(z,A);core.set([A[0],A[1],A[2],z<S.height?0:body*half(z)],4*f);coreJoint[f]=min(f/rings*last,last-1e-4)}
 return {id:h.id,seed:h.seed,points:points.slice(0,3*total),joint:joint.slice(0,total),starts:Uint32Array.from(starts),kinds:Uint8Array.from(kinds),numbers:Uint32Array.from(numbers),
  from:Uint32Array.from(from),to:Uint32Array.from(to),hair:Uint32Array.from(hair),open:Uint8Array.from(open),ball,middle,around,core,coreJoint,
  hole:Uint32Array.from(hole),generation:Int32Array.from(generation),width:Float32Array.from(width),rooted:Uint8Array.from(rooted),long:Float32Array.from(long),fromRoot:Float32Array.from(fromRoot),buried:Float32Array.from(buried),held:Float32Array.from(held),force,give}
}
