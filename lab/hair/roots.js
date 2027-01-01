// Hairs that cross a part: from one loc into the next.
//
// A hair that is held in the skin and in its loc cannot be linked with a hair of the neighbour that is held in the same way. Only a
// loose end can: the tip of a young hair, or the root end of a fallen one. Near a part such an end winds round what stands next to
// it, by the same law as anywhere in the loc (days.c, step 3), and what stands next to it may belong to the neighbour. How far away
// the partner of an end stands was measured in patches of hair that were solved hair by hair. From there everything is counted:
// which hairs cross, since when, how fast they sit, over which stretch two locs have grown together, and what a hand that separates
// them does to each of these hairs. Nothing joins because a day has come.
//
// Every loc keeps the hairs that go out from it. What comes in from a neighbour is in the list of the neighbour. So locs can still
// grow side by side; `between` puts both halves of a pair together. For each neighbour a loc remembers, piece by piece, when a hand has
// last drawn them apart there and how far winding had come by then. Afterwards the ends are free and may wind into the neighbour again.
//
// Two ways to say where a place lies. `place` = its number in the pieces of the loc, see loc.js: growth of the average hair when it left the
// skin, plus the way of its hair over the scalp. `left` = the first part alone, so it says when it left the skin. Near a part hair stands up
// beside its hole, so its height there follows from `left`.
import {draw,purposes as P} from './random.js'
import {exp,log,pow} from './mathx.js'
const {PI,abs,floor,hypot,max,min}=Math

/** How fast the partners of a hair get fewer with the distance d of their holes: exp(-d / reach) [mm]. `tips` and `roots` = ends that wind, `hooks` = what a hair held at both ends touches.
 * @source solved hair by hair: study "hold", wet 4C hair, 190 holes per cm2, 300 rubs, two seeds each: 0.84 (18 tips), 1.4 (20 root ends), touching hairs with every end held 0.52 before the first rub, 0.74 after 300. It grows with rubbing; for other curls and after thousands of rubs it is unknown */
export const reach={tips:.84,roots:1.4,hooks:.7}
/** Force with which a hair slides out of its holds: `slack` x (e^(friction x angle x holds) - 1) [N], as a rope round a post.
 * @source `slack`: 0.34 mN from yarn, where friction x angle = 7.3 separates fibres that slide at about 1 mN from fibres that break (04-FEL-052), here with a hair that breaks at 0.5 N; times 3.5 for the oil of the skin (03-FRI-001 to 004: 3.4 in dense hair, 13 in loose hair).
 *   `friction` with the scales .18, against them .38 (03-FRI, middle of clean dry hair): a young hair is drawn out towards its root, with the scales; a fallen one leaves the neighbour with its tip ahead, against them.
 *   `angle`: half a turn for each hold, assumption. In the study 16 single hairs with 0 to 9 loose windings took 0.01 to 16 mN
 */
export const slide={slack:1.2e-3,friction:{young:.18,fallen:.38},angle:PI}
/** Force that breaks a hair with the mean cross section [N]. @source 03 and 08: 0.35 to 0.64 N for hair of people of African descent; a knot takes about a third of it (assumption) */
export const breaks={hair:.5,knot:.35}
/** Knots for each winding of a loose end; a hair with a knot cannot slide any more.
 * @source 04-FEL-069: 13 % of the hairs of two people of African descent had knots. How many windings their ends had is unknown; taken as 3.5, between the 2.3 of tips and the 4.7 of root ends in the study "hold" after 300 rubs (assumption) */
const knots=.14/3.5
/** What roots are separated with: loc along which the hairs are loaded together [mm]. A finger hooks a whole stretch, the tail of a comb opens it strand by strand, a hook takes a few hairs at a time.
 * @source assumption: width of a finger and the slack of the hairs; "a strand of 5-8 hairs is too thick to break cleanly", so thicker ones are split first (06-S05) */
export const tools=[{name:'Fingers',over:25},{name:'Steel comb tail',over:5},{name:'Hook',over:2}]
const loaded=tools[0].over
/** Two locs count as joined when the hairs between them carry so much within `loaded` [N]: a finger no longer passes easily; as one body when they carry what a hand pulls. Only words for a result, nothing is decided by them. @source 06-G07 for the words, the first number is an assumption; 06-S and 06-D for the pull of a hand, 6 to 15 N */
export const joined={touching:1,grown:6}
/** What a hand that separates roots pulls with [N], and how far over the skin the finger goes in [mm]. @source 6 N is the lower end of 06-S, D; "a finger between the bare scalp and the offending hairs" (06-S02): 2 mm is an assumption */
export const hand={force:6,lift:2}

/** Chance that the partner of a hair stands behind a straight line at the distance d, when partners get fewer as exp(-r / reach) in the plane.
 * @equation share of exp(-r) beyond the line = integral over x > d / reach of the integral over y of exp(-sqrt(x^2 + y^2)) / 2 pi; 0.5 at d = 0
 */
export const behind=(()=>{
 const step=.05,last=200,table=new Float64Array(last+1),line=x=>{let s=0;for(let i=0;i<200;i++)s+=exp(-hypot(x,(i+.5)*.075));return s};for(let i=last-1;i>=0;i--)table[i]=table[i+1]+line((i+.5)*step);const half=2*table[0];for(let i=0;i<=last;i++)table[i]/=half
 return (d,reach)=>{const x=max(0,d)/reach/step,i=floor(x);return i>=last?0:table[i]+(x-i)*(table[i+1]-table[i])}
})()

/** Which holes of a section stand near which neighbour.
 * @param {{u:ArrayLike<number>,v:ArrayLike<number>,position:ArrayLike<number>,count:number}} records - holes of the section, see `holesAt` @param {number[]} box - middle and size of the section: u, v, width, height [rad] @param {{id:string,box:number[]}[]} around - its neighbours
 * @returns {{ids:string[],first:Int32Array,to:Uint8Array,mm:Float64Array,tips:Float64Array,roots:Float64Array,hooks:Float64Array[]}} for hole k the entries first[k] to first[k+1] - 1: number of the neighbour in `ids`, distance from its border [mm], chance that a tip and a root end find their partner there; `hooks` = the same for a hair that is held at both ends, one list for each neighbour
 * @limits the section is taken as flat and its borders as straight. At a corner the chances are independent, which is right for a square corner; what stands diagonally opposite counts for one of the two sides
 */
export function bordersOf({u,v,position,count},[u0,v0,w,h],around){
 // Millimetres for each radian: the plane that fits the holes best.
 let uu=0,uv=0,vv=0;const pu=[0,0,0],pv=[0,0,0],middle=[0,0,0];let mu=0,mv=0;for(let k=0;k<count;k++){mu+=u[k]/count;mv+=v[k]/count;for(let c=0;c<3;c++)middle[c]+=position[3*k+c]/count}
 for(let k=0;k<count;k++){const a=u[k]-mu,b=v[k]-mv;uu+=a*a;uv+=a*b;vv+=b*b;for(let c=0;c<3;c++){const p=position[3*k+c]-middle[c];pu[c]+=a*p;pv[c]+=b*p}}
 const det=uu*vv-uv*uv,gu=pu.map((x,c)=>(x*vv-pv[c]*uv)/det),gv=pv.map((x,c)=>(x*uu-pu[c]*uv)/det),perU=hypot(...gu),perV=hypot(...gv),W=abs(w)/2,H=h/2
 const sides=around.map(({box:[p,q,r,s]})=>{const U=W+abs(r)/2-abs(u0-p),beside=abs(U)<1e-6;return beside?{along:'v',sign:p>u0?1:-1,from:q-s/2,to:q+s/2}:{along:'u',sign:q>v0?1:-1,from:p-abs(r)/2,to:p+abs(r)/2}})
 const first=new Int32Array(count+1),to=[],mm=[],tips=[],roots=[],hooks=around.map(()=>[]),far=6*reach.roots
 for(let k=0;k<count;k++){
  first[k]=to.length
  sides.forEach((x,i)=>{
   const beside=x.along==='v',at=beside?v[k]:u[k],d=beside?(W-x.sign*(u[k]-u0))*perU:(H-x.sign*(v[k]-v0))*perV;if(d>far||at<x.from||at>=x.to)return
   to.push(i);mm.push(d);tips.push(behind(d,reach.tips));roots.push(behind(d,reach.roots));const c=behind(d,reach.hooks);if(c>1e-3)hooks[i].push(c)
  })
 }
 first[count]=to.length;return {ids:around.map(h=>h.id),first,to:Uint8Array.from(to),mm:Float64Array.from(mm),tips:Float64Array.from(tips),roots:Float64Array.from(roots),hooks:hooks.map(l=>Float64Array.from(l))}
}

/** At first nothing was drawn apart. For every neighbour two lists by piece, empty where no hand has been: `day` of the last separation, and `wound` = how far winding had come there (days.c), Infinity where the hair was gathered and turned to its own loc after it.
 * `tips` = the same for hairs that a hand drew out although their tips lie further out than it came, by hole and generation. */
export const beginning=near=>near.ids.map(()=>({day:[],wound:[],tips:{}}))
export const copied=({day,wound,tips})=>({day:day.slice(),wound:wound.slice(),tips:{...tips}})

/** What this file reads off a loc: heights over the skin [mm along the loc], and for every neighbour which part of the holds is younger than the last separation. */
function rulerOf(loc){
 const n=loc.size,top=loc.skin,first=loc.at(0),step=loc.at(1)-first,height=new Float64Array(n+1),mm=loc.values.turnMm,piece=x=>max(0,min(n-1,floor((x-first)/step+1e-9)))
 for(let i=n-1;i>=0;i--)height[i]=height[i+1]+max(0,min(step,top-loc.at(i)))/loc.contour[i]
 // Share of windings and holds since then: 1 where no hand has been, 0 for hair that stood on the head on day 0, because it was put into its own loc.
 const share=(i,wound)=>loc.at(i)<0?0:wound===undefined?1:wound===Infinity?0:max(0,1-exp(min(0,wound-loc.wound[i]))),since=loc.apart.map(({wound})=>Float64Array.from({length:n},(_,i)=>share(i,wound[i])))
 const sums=since.map(w=>{const s=new Float64Array(n+1);for(let i=0;i<n;i++)s[i+1]=s[i]+loc.holds[i]*step*w[i];return s}),read=(list,x)=>{const q=max(0,min(n,(x-first)/step)),i=min(n-1,floor(q));return list[i]+(q-i)*(list[i+1]-list[i])}
 return {top,piece,share,since,turnMm:mm,height:x=>read(height,x),
  /** Place at a height over the skin. */
  at:z=>{if(!(z>0))return top;let i=n-1;while(i>0&&height[i]<z)i--;const part=height[i]-height[i+1];return part>0?loc.at(i)+step*max(0,min(1,(height[i]-z)/part)):loc.at(i)},
  /** Holds of a hair of average speed between two places that left the skin at a and b, as far as they are shared with neighbour `to`. */
  shared:(to,a,b)=>max(0,read(sums[to],b)-read(sums[to],a)),
  /** Holds of a hair between two places, going from b towards the tip; stops where they are `enough`. With `w` only the share of each piece, `run` = way of the hair over the scalp. @returns {number[]} holds, and the place that was reached */
  holds:(a,b,enough=Infinity,w=null,run=0)=>{
   let sum=0;for(let i=piece(b-1e-9);i>=0&&loc.at(i)+step>a;i--){const x=max(a,loc.at(i)),end=min(b,loc.at(i)+step),f=loc.holds[i]*(w?w[piece((x+end)/2-run)]:1);if(sum+f*(end-x)>=enough)return [enough,end-(enough-sum)/f];sum+=f*(end-x)}
   return [sum,a]
  }}
}
const slides=(holds,kind)=>slide.slack*(exp(min(40,slide.friction[kind]*slide.angle*holds))-1)
/** Force at which a hair slides on after a part of it came out of a loc [N]. Its holds are spread evenly over the hair that lies inside, and the rope law makes each of them count as a factor, so the force falls much faster than the length: a hair that held 0.3 N holds 0.018 N with half of it inside.
 * @param {number} force - force at which it began to slide [N]; Infinity (it stands in the skin or has a knot) stays so @param {number} share - hair that is still inside, against the hair that was inside then, 0 to 1
 * @equation slack x ((1 + force/slack)^share - 1), the same law as `slide`
 */
export const slidesOn=(force,share)=>force===Infinity?Infinity:slide.slack*(pow(1+force/slide.slack,max(0,min(1,share)))-1)

/** Every hair of this loc that ties it to a neighbour today: one end holds here, the other one there.
 * @param {object} loc - see loc.js; needs `near` @param {object} [R] - result of `rulerOf`, when it is there already
 * @returns {{hole:number,who:number,generation:number,kind:'young'|'fallen'|'over',to:number,q:number,height:number,here:number,there:number,between:number,hidden:number,own:number,turns:number,force:number,ownForce:number,strength:number,knot:boolean,tip:number,at:number}[]}
 *  kind: `young` = stands in the skin here, its tip has wound round hairs of the neighbour, so it grows on in there; `fallen` = came out of the skin and lies in this loc, but its root end has wound round hairs of the neighbour;
 *   `over` = came out of the skin and lies in the neighbour, into which it had grown, but its root end has wound round hairs of this loc
 *  to = number of the neighbour in `near.ids`; q = its number in the list of fallen hairs, -1 for a young one
 *  here, there = heights over the skin at which this loc and the neighbour hold it, here = 0 for the skin; height = where a finger that comes from the skin meets it [mm along the loc]
 *  between = hair from the one to the other; hidden, own = hair that lies in the neighbour and in this loc [mm]; turns = windings of the loose end
 *  force, ownForce = what draws it out of the neighbour and out of this loc [N], Infinity with a knot or for a hair in the skin; strength = what breaks it [N]; tip = place of its tip; at = place where it parts when it breaks
 * @equation young: the neighbour holds it from the place on where one hold has gathered, counted from the skin, or at its tip. Loose root end: it is free up to the first hold of the loc it lies in, and each winding takes one turn of the coil
 * @source laws of the loc; `reach`, `slide`, `breaks`, `knots`. The holds in the neighbour are taken as those of this loc at the same height, because both had the same care (assumption)
 * @limits right after a retwist hair near a part runs flat to its own loc, so partners are missing there for one or two weeks; not counted. A fallen hair with its two ends in two different neighbours is not counted
 */
export function crossing(loc,R=rulerOf(loc)){
 const {near,seed,clock:c}=loc,out=[];if(!near)return out
 let mean=0;for(const a of loc.area)mean+=a/loc.count
 const chance=(k,gen,kind,item,to,day)=>draw(seed,P.cross,loc.who[k],gen,kind+2*item+8*to+256*day)
 // Which way an end went and how many windings it has there, null when it stayed here. It has no winding yet with the chance e^-t when the ends there have t on average. After a separation it chooses again.
 const goes=(k,gen,kind,left,turns)=>{
  if(left<0)return null
  const i=R.piece(left),p=kind?near.roots:near.tips;for(let e=near.first[k];e<near.first[k+1];e++){
   const to=near.to[e],a=loc.apart[to],drawn=kind?undefined:a.tips[k+'.'+gen],later=drawn&&drawn[0]>=(a.day[i]??0),day=(later?drawn[0]:a.day[i])??0
   if(chance(k,gen,kind,0,to,day)<p[e]){const t=turns*(later?R.share(i,drawn[1]):R.since[to][i]);return t>-log(chance(k,gen,kind,1,to,day))?{to,t,day}:null}
  }
  return null
 }
 const add=(k,gen,kind,q,{to,t,day},more)=>{const knot=chance(k,gen,kind==='young'?0:1,2,to,day)<1-exp(-knots*t);out.push({hole:k,who:loc.who[k],generation:gen,kind,to,q,turns:t,knot,strength:(knot?breaks.knot:breaks.hair)*loc.area[k]/mean,...more,...(knot&&{force:Infinity})})}
 for(let k=0;k<loc.count;k++){
  if(near.first[k]===near.first[k+1]||loc.out[k]||c.generation[k]<0||c.born[k]>loc.day)continue
  const gen=c.generation[k],tip=loc.tipOf(k),run=loc.run[k],end=goes(k,gen,0,tip-run,loc.tipTurns[R.piece(tip)]);if(!end)continue
  const root=loc.rootOf(k),speed=c.speed[k],w=R.since[end.to],[,first]=R.holds(tip,root,1/speed,w,run),there=R.height(first-run)
  // Under the pull of a hand it breaks where nothing holds it: somewhere between the skin and its first hold.
  add(k,gen,'young',-1,end,{height:there,here:0,there,between:(root-first)*speed,hidden:(first-tip)*speed,own:0,force:slides(end.t+R.holds(tip,root,Infinity,w,run)[0]*speed,'young'),ownForce:Infinity,tip,at:root-chance(k,gen,0,3,end.to,end.day)*(root-first)})
 }
 for(let q=0,n=loc.fallenCount;q<n;q++){
  const k=loc.fallenAt(q,'k');if(near.first[k]===near.first[k+1])continue
  const gen=loc.fallenAt(q,'gen'),root=loc.fallenAt(q,'root')-1e-6,tip=loc.fallenAt(q,'tip'),run=loc.run[k],turns=loc.rootTurns[R.piece(root)],over=goes(k,gen,0,tip-run,loc.tipTurns[R.piece(tip)]),end=goes(k,gen,1,root-run,turns)
  // Both ends on the same side, or a root end that has no winding yet.
  if(!over===!end||over&&!(turns>-log(chance(k,gen,1,3,0,0))))continue
  const speed=loc.fallenAt(q,'speed'),from=max(tip,root-loc.fallenAt(q,'free'));if(!(from>tip))continue // all of it is wound up at the border, so it ties nothing
  const wound=over?turns:end.t,used=min((root-from)*speed,wound*R.turnMm),low=R.height(root-run),high=R.height(from-run)
  const loose=slides(wound+R.holds(from,root)[0]*speed,'fallen'),body=slides(R.holds(tip,from,Infinity,over?R.since[over.to]:null,run)[0]*speed,'young'),shape={height:low,between:(root-from)*speed-used,tip,at:from}
  if(over)add(k,gen,'over',q,{...over,t:wound},{...shape,here:low,there:high,hidden:(from-tip)*speed,own:used,force:body,ownForce:loose})
  else add(k,gen,'fallen',q,end,{...shape,here:high,there:low,hidden:used,own:(from-tip)*speed,force:loose,ownForce:body})
 }
 return out
}
/** What hairs that are held at both ends add between this loc and a neighbour, because their coils are hooked: force between two heights over the skin [N].
 * @equation a hair at the distance d from the border shares its holds with the neighbour as `behind(d, reach.hooks)`; its force is that of `slide`
 */
function hooked(loc,R,to,low,high){
 const holds=R.shared(to,R.at(high),R.at(low));if(!(holds>1e-6))return 0
 let sum=0;for(const c of loc.near.hooks[to])sum+=min(breaks.hair,slides(c*holds,'young'));return sum
}
/** What one crossing hair carries before it slides or breaks [N]. */
export const carries=x=>min(x.force,x.ownForce,x.strength)
/** Height over the skin up to which anything can hold this loc and a neighbour together [mm]. */
function farOf(loc,R,to){const w=R.since[to];let i=0;while(i<w.length-1&&!(w[i]>1e-3))i++;return R.height(loc.at(i))}

/** How two locs hang together, as far as the hairs of this one are concerned: force within each `loaded` mm over the skin [N], for every 5 mm of height, one list for each neighbour. */
export function gripsOf(loc,R=rulerOf(loc),list=crossing(loc,R)){
 return loc.near.ids.map((_,to)=>{
  const mine=list.filter(x=>x.to===to),far=farOf(loc,R,to),out=[]
  for(let z=0;z<=far;z+=5){let f=hooked(loc,R,to,z,z+loaded);for(const x of mine)if(x.height>=z&&x.height<z+loaded)f+=carries(x);out.push(f)}
  return out
 })
}

/** A hand goes along the parts of this loc, from the skin outward, and draws apart what crosses. Each hair slides out of the side that holds it less, or breaks if both hold it better than it is strong. Where the hairs that are loaded together carry more than the hand pulls, it stops: from there on the locs stay joined.
 * @param {object} loc - see loc.js; what the hand did is written to its `apart`
 * @param {{force?:number,lift?:number,over?:number,from?:string[],gathered?:boolean}} [o] - pull [N]; height over the skin at which the finger goes in [mm]: what crosses below stays; `over` = see `tools`; `from` = only from these neighbours; `gathered` = afterwards the hair is turned to its own loc, so its ends do not come near the part again
 * @returns {{slid:object[],broke:object[],left:object[]}} what becomes of every crossing hair. The books of the hairs are kept by the loc
 * @equation this loc knows only its own half of the hairs between two locs, so half of the pull counts against it
 */
export function drawApart(loc,{force=hand.force,lift=hand.lift,over=loaded,from,gathered=false}={}){
 const step=min(5,over)
 const R=rulerOf(loc),list=crossing(loc,R),slid=[],broke=[],left=[]
 loc.near.ids.forEach((id,to)=>{
  const mine=list.filter(x=>x.to===to),far=farOf(loc,R,to),{day,wound,tips}=loc.apart[to];let z=lift
  if(!from||from.includes(id))for(;z<far;z+=step){let f=hooked(loc,R,to,z,z+over);for(const x of mine)if(x.height>=z&&x.height<z+over)f+=carries(x);if(f>force/2)break}
  if(z<=lift){left.push(...mine);return}
  const low=R.piece(R.at(lift)-1e-9),end=z>=far?0:R.piece(R.at(z))+1,mark=i=>gathered?Infinity:loc.wound[i]
  for(const x of mine){
   if(x.height<lift||z<far&&x.height>=z){left.push(x);continue}
   (min(x.force,x.ownForce)<x.strength?slid:broke).push(x);const i=R.piece(x.tip-loc.run[x.hole]);if(x.kind!=='fallen'&&(i<end||i>low))tips[x.hole+'.'+x.generation]=[loc.day,mark(i)]
  }
  for(let i=end;i<=low;i++)if(loc.at(i)>=0){day[i]=loc.day;wound[i]=mark(i)}
 })
 return {slid,broke,left}
}

/** Both halves of a pair: every hair that crosses between two locs, and how much they hold together.
 * @param {object} A @param {object} B - locs of neighbouring sections @param {string} a @param {string} b - their names
 * @returns {{hairs:object[],grips:number[],most:number,root:number,joinedMm:number}} hairs with `rooted` = name of the loc they come from; grips = force within `loaded` mm for every 5 mm of height; root = the first of them, most = the largest; joinedMm = length over which it is at least `joined.touching`
 */
export function between(A,B,a,b){
 const half=(loc,own,other)=>{const to=loc.near?.ids.indexOf(other)??-1;if(to<0)return {hairs:[],grips:[],far:0};const R=rulerOf(loc),list=crossing(loc,R);return {far:farOf(loc,R,to),hairs:list.filter(x=>x.to===to).map(x=>({...x,rooted:own,other})),grips:gripsOf(loc,R,list)[to]}}
 const x=half(A,a,b),y=half(B,b,a),n=max(x.grips.length,y.grips.length),grips=Array.from({length:n},(_,i)=>(x.grips[i]??0)+(y.grips[i]??0)),close=grips.filter(f=>f>=joined.touching).length
 return {hairs:[...x.hairs,...y.hairs].sort((p,q)=>p.height-q.height),grips,root:grips[0]??0,most:max(0,...grips),joinedMm:close?min(5*(close-1)+loaded,max(x.far,y.far)):0}
}
