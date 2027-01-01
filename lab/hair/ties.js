// What ties two neighbouring grown locs together, in the places of the head: for hands that pull at them, for the card of a loc and
// for the drawing. Which hairs cross is counted in roots.js; this file says where they leave the one loc and enter the other.
import {footprint} from '../follicles.js'
import {grownTo,poseOf} from './grown.js'
import {between,crossing} from './roots.js'
import {fallenHair,middles,pieceAt} from './shape.js'
const {hypot,max,min}=Math

const grownIn=(h,s)=>grownTo(h,s,footprint(h,s).hairs),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],three=(list,k)=>[list[3*k],list[3*k+1],list[3*k+2]]
/** Half width of a loc at a height over the skin [mm]. */
const halfAt=(S,z)=>z<S.height?S.base:S.wide[pieceAt(S,z)[0]]/2
/** Direction from the middle of a section to a place on the skin, along its two axes. */
function side({axes},p,at){const d=[at[0]-p[0],at[1]-p[1],at[2]-p[2]],x=dot(d,axes.side),y=dot(d,axes.along),l=hypot(x,y)||1;return [x/l,y/l]}

/** Every hair that ties two neighbouring locs together today, and how much they hold.
 * @param {object} h @param {object} g - sections or guides of the two locs: id, box, p, n, and `care` when something was done to them @param {object} s - settings of the case
 * @returns {{hairs:object[],root:number,most:number,joinedMm:number,grips:number[]}} root, most, joinedMm, grips: see `between` in roots.js. Every hair has
 *  hole, generation, part, who = its name, `rooted` = id of the loc that it comes from; kind, turns, knot: see `crossing` in roots.js
 *  strength = pull that breaks it, for a hair without weak places [N]; free = hair from the one loc to the other [mm]: it pulls only when the way is longer
 *  ends = one for `h` and one for `g`: height over the skin along the middle line [mm]; x, y = where it leaves the loc, across the middle line, in the axes of the section that go along with it (way.js) [mm];
 *   hidden = hair that lies in this loc [mm]; force = pull at which it slides out of its holds there [N], Infinity with a knot or when it stands in the skin; skin = it comes straight from the skin on this side: nothing of its own loc holds it on the way
 * @source counted by the engine. All forces are values of the model: friction and strength of a hair are measured, how windings add up is not (roots.js, `slide`)
 * @limits it leaves a loc on the side of its hole; which way it takes between other hairs is not known
 */
export function tiesOf(h,g,s){
 const A=grownIn(h,s),B=grownIn(g,s),{hairs,...grip}=between(A.loc,B.loc,h.id,g.id),at=(S,p,q,z)=>{const [x,y]=side(S,p,q),r=halfAt(S.shape,z);return {height:z,x:x*r,y:y*r}}
 return {...grip,hairs:hairs.map(x=>{
  const own=x.rooted===h.id,hole=three((own?A:B).records.position,x.hole),stands=x.skin
  const home=stands?{height:0,...((S,p)=>{const d=[hole[0]-p[0],hole[1]-p[1],hole[2]-p[2]];return {x:dot(d,S.axes.side),y:dot(d,S.axes.along)}})(own?A:B,own?h.p:g.p)}:at(own?A:B,own?h.p:g.p,hole,x.here),there=at(own?B:A,own?g.p:h.p,hole,x.there)
  const first={...home,hidden:x.own,force:x.ownForce,skin:stands},second={...there,hidden:x.hidden,force:x.force,skin:false}
  return {hole:x.hole,generation:x.generation,part:x.part,who:x.who,rooted:x.rooted,kind:x.kind,turns:x.turns,knot:x.knot,strength:x.strength,free:x.between,ends:own?[first,second]:[second,first]}
 })}
}

/** The locs that this one has grown together with, for its card.
 * @param {object} h @param {object[]} beside - sections or guides of other locs; those that share no border with it are passed over @param {object} s - settings of the case
 * @returns {{id:string,hairs:number,joinedMm:number,holds:number}[]} the one that holds most first; a loc without a hair in common is not in the list
 *  hairs = hairs that lie in both locs, over their whole length. Counted one by one; which ones they are is a result of the model
 *  joinedMm = how far from the skin the two have grown together [mm]: as far as the hairs on 25 mm of loc hold 1 N or more, so that a finger no longer passes easily. Model value
 *  holds = pull at which the hairs near the skin slide out or break, those of the first 25 mm together [N]. Model value: the friction of a hair and the force that breaks it are measured, how windings add up is assumed (roots.js). It says nothing about what a scalp bears
 */
export function neighboursOf(h,beside,s){
 const {loc}=grownIn(h,s),out=[]
 for(const g of beside)if(g.id!==h.id&&loc.plot.ids.includes(g.id)){const {hairs,joinedMm,root}=between(loc,grownIn(g,s).loc,h.id,g.id);if(hairs.length)out.push({id:g.id,hairs:hairs.length,joinedMm,holds:root})}
 return out.sort((a,b)=>b.holds-a.holds||b.hairs-a.hairs)
}

/** What the drawing of a loc has to know about hairs that cross to the locs beside it.
 * A hair that stands here and has grown straight into a neighbour is drawn there, as one of the hairs at its surface. Where its own loc holds it first, it is drawn here up to there and from there on in the neighbour. A hair that came out and lies in the neighbour is drawn there, too. A hair that lies here but has its root end wound into the neighbour is led over to it. Coils that only hook into a neighbour stay where they are.
 * @param {object} h - guide of the loc; `h._beside` = locs beside it that are in the view: id, box, p, n, care, line and L @param {object} s @param {number} count - holes of its section
 * @returns {{gone:Set<number>,until:Map<number,number>,led:Map<number,object|null>,guests:object[]}|null} gone = holes whose hair stands here and is drawn there; until = of a hair that stands here and goes over further out, the part that is drawn here [mm from the skin]; led = by the place in the list of fallen hairs: null when it is drawn there, else where its root end begins; guests = hairs of the neighbours that are drawn here. See `hairsOf` in shape.js. null when no neighbour is in the view
 * @limits a neighbour that is not in the view takes nothing away and brings nothing: what crosses to it is drawn as if it had stayed
 */
export function crossersOf(h,s,count){
 if(!h._beside?.length)return null
 const S=grownTo(h,s,count),wound=loc=>crossing(loc).filter(x=>x.turns>0),mine=wound(S.loc),inMine=middles(S.shape,poseOf(h,S)),gone=new Set,until=new Map,led=new Map,guests=[]
 // A hair leaves its loc where the hair from the nearest hole of that loc runs, and goes from there to the nearest one of the other loc: the place, the direction of the loc there, and the way over.
 const from=(out,k,z,into,k2,z2)=>{const {at,along}=out(k,z),d=into(k2,z2).at.map((x,c)=>x-at[c]),l=hypot(...d)||1;return {at,along,exit:d.map(x=>x/l),low:z}}
 const nearest=({records:{position:p,count}},x)=>{let best=0,least=Infinity;for(let k=0;k<count;k++){const d=(p[3*k]-x[0])**2+(p[3*k+1]-x[1])**2+(p[3*k+2]-x[2])**2;if(d<least){least=d;best=k}}return best}
 for(const g of h._beside){
  const to=S.loc.plot.ids.indexOf(g.id);if(to<0||!g.line)continue
  const T=grownIn(g,s),{loc}=T,c=loc.clock,inIts=middles(T.shape,poseOf(g,T)),back=loc.plot.ids.indexOf(h.id)
  for(const x of mine)if(x.to===to){
   if(x.kind==='young'){if(x.skin)gone.add(x.hole);else until.set(x.hole,min(until.get(x.hole)??Infinity,S.loc.mmOn(x.hole,x.held,Infinity)))}
   else led.set(x.q,x.kind==='over'?null:{...from(inIts,nearest(T,three(S.records.position,x.hole)),x.there,inMine,x.hole,x.here),from:x.at,woundMm:x.hidden})
  }
  for(const x of wound(loc))if(x.to===back&&x.kind!=='fallen'){
   const k=x.hole,hole=three(T.records.position,k),one={id:g.id,hole:k,generation:x.generation,part:x.part,kind:x.kind,who:x.who,side:side(S,h.p,hole),height:x.there,loc,records:T.records}
   if(x.kind==='young'&&x.skin){const zero=loc.skin+loc.run[k],tip=loc.tipOf(k),root=loc.rootOf(k),mm=loc.lengthOf(k),speed=mm/(root-tip);guests.push({...one,at:hole,exit:three(T.records.exit,k),low:0,woundMm:0,standing:true,speed,tip:tip-zero,root:root-zero,give:zero-root+x.between/speed,cut:max(0,c.made(k)-mm)})}
   else if(x.kind==='young'){const tip=loc.tipOf(k),mm=loc.mmOn(k,tip,x.held),speed=mm/(x.held-tip);guests.push({...one,...from(inIts,k,x.here,inMine,nearest(S,hole),x.there),woundMm:0,standing:false,speed,tip:tip-x.held,root:0,give:x.between/speed,cut:max(0,c.made(k)-loc.lengthOf(k))})}
   else{const f=loc.fallen[x.q],{mm,cut}=fallenHair(loc,f),speed=mm/(f.root-f.tip);guests.push({...one,...from(inIts,k,x.here,inMine,nearest(S,hole),x.there),woundMm:x.own,standing:false,speed,tip:f.tip-f.root,root:0,give:(x.own+x.between)/speed,cut})}
  }
 }
 return {gone,until,led,guests}
}
