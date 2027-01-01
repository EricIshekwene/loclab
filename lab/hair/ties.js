// What ties two neighbouring grown locs together, in the places of the head: for hands that pull at them, for the card of a loc and
// for the drawing. Which hairs cross is counted in roots.js; this file says where they leave the one loc and enter the other.
import {footprint} from '../follicles.js'
import {coil} from './fibre.js'
import {bendOf,dampOf,grownTo,poseOf} from './grown.js'
import {between,crossing,giveOf,rulerOf} from './roots.js'
import {valuesOf} from './settings.js'
import {fallenHair,middles,pieceAt} from './shape.js'
const {abs,hypot,max,min}=Math

const grownIn=(h,s)=>grownTo(h,s,footprint(h,s).hairs),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],three=(list,k)=>[list[3*k],list[3*k+1],list[3*k+2]]
/** Half width of a loc at a height over the skin [mm]. */
const halfAt=(S,z)=>z<S.height?S.base:S.wide[pieceAt(S,z)[0]]/2
/** Name of a hair of a loc, by its number in the lists of the loc. */
const nameOf=(id,loc,h)=>{const {k,gen,part}=loc.hairAt(h);return {id,hole:k,generation:gen,part}}
/** The tangle of hair x nearest to a place, and the hair at its other side: a number in the lists of its own loc. */
function partnerAt(loc,x,place){let best=null,least=Infinity;for(const t of loc.tanglesOn(x.hair)){const d=abs(t.place-place);if(d<least){least=d;best=t}}return {to:best.to,hair:best.a===x.hair?best.b:best.a}}
/** The hair of the neighbour that stands at the other side of a tangle across the border. In the books of a loc one of its own hairs takes its place, where the mirror image of the true one would be (roots.js). So the way from that hair to the border, once more on the other side, leads to the true one: the nearest hole whose hair reaches as high.
 * @param {object} A - loc and box of the section the hair belongs to @param {object} B - the same of the neighbour, with `ruler` and `lies` = its fallen hairs by hole @param {number} b - number of the hair that stands for the other one @param {number} height - over the skin [mm along the loc] @returns {number} number in the lists of the neighbour, -1 when no hair reaches so high
 */
function beyond(A,B,b,height){
 const p=A.loc.plot,q=B.loc.plot,[u0,v0,w,h]=A.box,[u1,v1,w1,h1]=B.box,k=A.loc.hairAt(b).k,side=p.sides[p.ids.indexOf(B.id)][0],top=B.ruler.at(height)
 const u=u0+p.x[k]/p.width*abs(w),v=v0+p.y[k]/p.depth*h,far=side<2?p.width/2-(side?1:-1)*p.x[k]:p.depth/2-(side>2?1:-1)*p.y[k]
 const x=side<2?(side?far-q.width/2:q.width/2-far):(u-u1)/abs(w1)*q.width,y=side<2?(v-v1)/h1*q.depth:side>2?far-q.depth/2:q.depth/2-far;let best=-1,least=Infinity
 for(let i=0;i<B.loc.count;i++){
  const d=(q.x[i]-x)**2+(q.y[i]-y)**2;if(d>=least)continue;const at=top+B.loc.run[i]
  const n=B.loc.lengthOf(i)>0&&at>=B.loc.tipOf(i)&&at<=B.loc.rootOf(i)?i:(B.lies.get(i)??[]).find(n=>{const {tip,root}=B.loc.hairAt(n);return at>=tip&&at<=root});if(n!==undefined){best=n;least=d}
 }
 return best
}
const lying=loc=>{const by=new Map();for(let q=0;q<loc.fallenCount;q++){const k=loc.fallenAt(q,'k');if(!by.has(k))by.set(k,[]);by.get(k).push(loc.count+q)}return by}
/** Direction from the middle of a section to a place on the skin, along its two axes. */
function side({axes},p,at){const d=[at[0]-p[0],at[1]-p[1],at[2]-p[2]],x=dot(d,axes.side),y=dot(d,axes.along),l=hypot(x,y)||1;return [x/l,y/l]}

/** Every hair that ties two neighbouring locs together today, and how much they hold.
 * @param {object} h @param {object} g - sections or guides of the two locs: id, box, p, n, and `care` when something was done to them @param {object} s - settings of the case
 * @returns {{hairs:object[],root:number,most:number,joinedMm:number,grips:number[]}} root, most, joinedMm, grips: see `between` in roots.js. Every hair has
 *  hole, generation, part, who = its name, `rooted` = id of the loc that it comes from; kind, turns, knot: see `crossing` in roots.js
 *  strength = pull that breaks it, for a hair without weak places [N]; free = hair from the one loc to the other [mm]: it pulls only when the way is longer
 *  ends = one for `h` and one for `g`: height over the skin along the middle line [mm]; x, y = where it leaves the loc, across the middle line, in the axes of the section that go along with it (way.js) [mm];
 *   hidden = hair that lies in this loc [mm]; force = slow, straight pull at which it begins to slide out of it, as wet as the hair of the case is today [N], Infinity with a knot or when it stands in the skin. What is left of it while it slides: `slidesOn` in roots.js; give = how far the hair gives until then, because its coils are drawn straight [mm];
 *   skin = it comes straight from the skin on this side: nothing of its own loc holds it on the way; with = name of the hair that it is tangled with on this side, where it leaves the loc: id of the loc the other one comes from, hole, generation, part. null at the skin. Of a hair that comes from a third loc only the loc is known here, its hole is null
 * @source counted by the engine. All forces are values of the model. They rest on single hairs that were drawn out of a tangle in strand physics (roots.js, `slide`), not on a test with real hair. What a faster pull does is not known
 * @limits it leaves a loc on the side of its hole; which way it takes between other hairs is not known. The hair of the neighbour is the one that stands nearest to where it must be
 */
export function tiesOf(h,g,s){
 const A=grownIn(h,s),B=grownIn(g,s),damp=dampOf(s),{hairs,...grip}=between(A.loc,B.loc,h.id,g.id,damp),v=valuesOf(s),{curvature}=coil(v),bend=bendOf(s)
 const one=(id,box,{loc})=>({id,box,loc,ruler:rulerOf(loc),lies:lying(loc)}),sides=[one(h.id,h.box,A),one(g.id,g.box,B)],give=({loc,ruler},z,mm,force)=>{const i=ruler.piece(ruler.at(z));return giveOf(mm,force,{curvature,contour:loc.contour[i],packing:loc.packing[i],bend,damp})}
 const at=(S,p,q,z)=>{const [x,y]=side(S,p,q),r=halfAt(S.shape,z);return {height:z,x:x*r,y:y*r}}
 return {...grip,hairs:hairs.map(x=>{
  const own=x.rooted===h.id,hole=three((own?A:B).records.position,x.hole),stands=x.skin
  const home=stands?{height:0,...((S,p)=>{const d=[hole[0]-p[0],hole[1]-p[1],hole[2]-p[2]];return {x:dot(d,S.axes.side),y:dot(d,S.axes.along)}})(own?A:B,own?h.p:g.p)}:at(own?A:B,own?h.p:g.p,hole,x.here),there=at(own?B:A,own?g.p:h.p,hole,x.there)
  const [mine,other]=own?sides:[...sides].reverse()
  // What holds it in its own loc may be a hair of a neighbour, too, that has wound round it here.
  const name=({to,hair},z)=>{if(to<0)return nameOf(mine.id,mine.loc,hair);const id=mine.loc.plot.ids[to],n=id===other.id?beyond(mine,other,hair,z):-1;return n<0?{id,hole:null,generation:null,part:null}:nameOf(id,other.loc,n)}
  const first={...home,hidden:x.own,force:x.ownForce,give:stands?0:give(mine,x.here,x.own,x.ownForce),skin:stands,with:stands?null:name(partnerAt(mine.loc,x,x.held),x.here)}
  const second={...there,hidden:x.hidden,force:x.force,give:give(other,x.there,x.hidden,x.force),skin:false,with:name(partnerAt(mine.loc,x,x.crosses),x.there)}
  return {hole:x.hole,generation:x.generation,part:x.part,who:x.who,rooted:x.rooted,kind:x.kind,turns:x.turns,knot:x.knot,strength:x.strength,free:x.between,ends:own?[first,second]:[second,first]}
 })}
}

/** The locs that this one has grown together with, for its card.
 * @param {object} h @param {object[]} beside - sections or guides of other locs; those that share no border with it are passed over @param {object} s - settings of the case
 * @returns {{id:string,hairs:number,joinedMm:number,holds:number}[]} the one that holds most first; a loc without a hair in common is not in the list
 *  hairs = hairs that lie in both locs, over their whole length. Counted one by one; which ones they are is a result of the model
 *  joinedMm = how far from the skin the two have grown together [mm]: as far as the hairs on 25 mm of loc hold 1 N or more, so that a finger no longer passes easily. Model value
 *  holds = pull at which the hairs near the skin slide out or break, those of the first 25 mm together, as wet as the hair is today [N]. Model value: the force that breaks a hair is measured, how tangles hold comes from strand physics (roots.js). It says nothing about what a scalp bears
 */
export function neighboursOf(h,beside,s){
 const {loc}=grownIn(h,s),out=[]
 for(const g of beside)if(g.id!==h.id&&loc.plot.ids.includes(g.id)){const {hairs,joinedMm,root}=between(loc,grownIn(g,s).loc,h.id,g.id,dampOf(s));if(hairs.length)out.push({id:g.id,hairs:hairs.length,joinedMm,holds:root})}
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
