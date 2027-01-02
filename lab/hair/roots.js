// Hairs that cross a part: from one loc into the next.
//
// Near a part a loose end winds round what stands next to it, by the same law as anywhere in the loc (days.c, step 3), and what
// stands next to it may belong to the neighbour. Coils of two hairs that stand side by side hook into each other, also across a
// part. Every such tangle is an entry in the list of its loc and knows the neighbour it reaches into. From there everything is
// counted: which hairs cross, since when, how fast they sit, over which stretch two locs have grown together, and what a hand that
// separates them does to each of these hairs. Nothing joins because a day has come.
//
// Every loc keeps the hairs that go out from it. What comes in from a neighbour is in the list of the neighbour. So locs can still
// grow side by side; `between` puts both halves of a pair together. The hair of the neighbour that such a tangle holds on to is not
// known here by name. A hair of the own loc that stands where its mirror image would be takes its place, because just as many hairs
// of the neighbour hold on to hairs of this loc.
//
// Two ways to say where a place lies. `place` = its number in the pieces of the loc, see loc.js: growth of the average hair when it left the
// skin, plus the way of its hair over the scalp. `left` = the first part alone, so it says when it left the skin. Near a part hair stands up
// beside its hole, so its height there follows from `left`.
import {draw,purposes as P} from './random.js'
import {log,pow} from './mathx.js'
const {PI,abs,floor,hypot,max,min,round,sqrt}=Math

/** How fast the partners of a hair get fewer with the distance d of their holes: exp(-d / reach) [mm]. `tips` and `roots` = ends that wind, `hooks` = what a hair held at both ends touches.
 * @source solved hair by hair: study "hold", wet 4C hair, 190 holes per cm2, 300 rubs, two seeds each: 0.84 (18 tips), 1.4 (20 root ends), touching hairs with every end held 0.52 before the first rub, 0.74 after 300. It grows with rubbing; for other curls and after thousands of rubs it is unknown */
export const reach={tips:.84,roots:1.4,hooks:.7}
/** How strongly a hair holds that is drawn out slowly: `tangle` [N] for each winding that it has to slide through, and as much again for every 1/`drag` mm of its hair on the way, at the packing `at`; with denser hair `drag` grows as (packing / at)^`power`.
 * @source solved hair by hair: single hairs drawn out of the patch of the study "hold" (4C, tangled wet, drawn dry at 20 mm/s), and out of dense blocks of the study "inside"; see strands/studies/draw.md. The force depends on the length inside and on the windings, not on the direction of the scales, and a weight on the far end is passed on about one to one:
 *   so it is a drag that adds up along the hair, not a rope round a post, whose force would grow as a power of the number of windings
 * `damp` = the same pull in soaked hair against dry hair. Solved for 20 hairs, each once dry and once wet. Wet hair rubs 1.45 times as much, but it is less than half as stiff, and what presses hair on hair is the stiffness of coils that are bent out of their shape: .54 / 1.45 = .37, between the share that is left of the stiffness in twisting (.246) and in bending (.45). With half of the friction the same hairs took .55 of the force, with twice as much 2.25 times: so force goes with friction x stiffness
 * `bend` = stiffness of the hair of the study [N mm2]: 4 GPa x pi/4 x 49 x 29^3 um4. Other hair holds more or less in the same measure; that follows from the law above, not from a run
 * `straight` = pull that takes half of the coil out of a hair, against stiffness x curvature^2. Fitted to how far 93 hairs of the study gave before they slid, see `giveOf`; a free spring of this hair needs .65 for its first small stretch
 * `friction`: `young` with the scales .18, `fallen` against them .38 (03-FRI, middle of clean dry hair). It counts while hair is moved to and fro: then a tip slips with the scales, and a root end against them (days.c, `slipTables`). `wet` = friction of wet hair against dry hair (03-FRI-032) */
export const slide={tangle:.9e-3,drag:.44,at:.022,power:1.5,damp:.54,bend:4000*PI/4*.049*.029*.029*.029,straight:.57,friction:{young:.18,fallen:.38},wet:1.45}
/** Force that breaks a hair with the mean cross section [N]. @source 03 and 08: 0.35 to 0.64 N for hair of people of African descent; a knot takes about a third of it (assumption). `damp` = soaked hair against dry hair, measured on tightly curled hair; a second study of one man found .97 (the same number as `wetSnapShare` in lab/scalp/strand.js).
 * `fast` = a hair that is loaded faster bears more: force goes with speed^`fast`. Measured on single hairs at 50 % humidity: 152 MPa at a strain rate of .0001 a second, 267 MPa at 1 (Yang et al. 2017), so (267 / 152)^(1/4) for each factor of ten. Friction changes very little with the speed (Schwartz and Knowles 1963, no number) */
export const breaks={hair:.5,knot:.35,damp:.79,fast:.061}
/** What roots are separated with: loc along which the hairs are loaded together [mm]. A finger hooks a whole stretch, the tail of a comb opens it strand by strand, a hook takes a few hairs at a time.
 * @source assumption: width of a finger and the slack of the hairs; "a strand of 5-8 hairs is too thick to break cleanly", so thicker ones are split first (06-S05). Scissors cut what crosses between the two locs, whatever holds it */
export const tools=[{name:'Fingers',over:25},{name:'Steel comb tail',over:5},{name:'Hook',over:2},{name:'Scissors',over:5,cuts:true}]
const loaded=tools[0].over
/** Two locs count as joined when the hairs between them carry so much within `loaded` [N]: a finger no longer passes easily; as one body when they carry what a hand pulls. Only words for a result, nothing is decided by them. @source 06-G07 for the words, the first number is an assumption; 06-S and 06-D for the pull of a hand, 6 to 15 N */
export const joined={touching:1,grown:6}
/** What a hand that separates roots pulls with [N], and how far over the skin the finger goes in [mm]. @source 6 N is the lower end of 06-S, D; "a finger between the bare scalp and the offending hairs" (06-S02): 2 mm is an assumption. `speed` [mm/s] = that of the pulls that were solved hair by hair, see `slide` */
export const hand={force:6,lift:2,speed:20}
/** Most neighbours of one loc: what an entry of a tangle has room for. */
const mostBorders=31

/** Where the holes of a section stand, seen from above, and which neighbour lies behind each stretch of its border.
 * @param {{u:ArrayLike<number>,v:ArrayLike<number>,position:ArrayLike<number>,count:number}} records - holes of the section, see `holesAt` @param {number[]} box - middle and size of the section: u, v, width, height [rad] @param {{id:string,box:number[]}[]} around - its neighbours
 * @returns {{ids:string[],x:Float64Array,y:Float64Array,stretch:Float64Array[],width:number,depth:number,sides:number[][],cells:Float64Array}} x, y = place of each hole from the middle of the section [mm], on a plan that is a rectangle; stretch = mm on this plan for one mm on the skin at each hole, in x and in y: 1 in the middle, and where the lines of the grid run together over the ears up to twice as much;
 *  sides = for each neighbour the side of the section (0, 1 = at the lower and upper end of x, 2, 3 = of y), from where to where the neighbour reaches along it on the plan [mm], and how long their common border is on the skin [mm]; cells = see `cellsOf`
 * @limits the section is taken as flat and its borders as straight. What stands diagonally opposite a corner counts for one of the two sides
 */
export function plotOf({u,v,position,count},[u0,v0,w,h],around){
 const W=abs(w)/2,H=h/2,per=steps({u,v,position,count},u0,v0,W,H),[perU,perV]=per(0,0),near=around.slice(0,mostBorders),x=new Float64Array(count),y=new Float64Array(count),stretch=[new Float64Array(count),new Float64Array(count)]
 for(let k=0;k<count;k++){const a=u[k]-u0,b=v[k]-v0,[p,q]=per(a,b);x[k]=a*perU;y[k]=b*perV;stretch[0][k]=perU/p;stretch[1][k]=perV/q}
 const sides=near.map(({box:[p,q,r,s]})=>{
  const across=abs(W+abs(r)/2-abs(u0-p))<1e-6,from=across?q-s/2-v0:p-abs(r)/2-u0,to=across?q+s/2-v0:p+abs(r)/2-u0,scale=across?perV:perU,half=across?H:W,first=max(from,-half),last=min(to,half),mid=(first+last)/2
  return across?[p>u0?1:0,from*scale,to*scale,(last-first)*per(p>u0?W:-W,mid)[1]]:[q>v0?3:2,from*scale,to*scale,(last-first)*per(mid,q>v0?H:-H)[0]]
 }),width=2*W*perU,depth=h*perV
 return {ids:near.map(h=>h.id),x,y,stretch,width,depth,sides,cells:cellsOf(x,y,width,depth)}
}
/** Millimetres on the skin for a step of one radian in u and in v at a place of the section, seen from its middle: from the bent surface of second order that fits its holes best, for a few holes from the plane. */
function steps({u,v,position,count},u0,v0,W,H){
 const terms=count>=30?6:3,of=(a,b)=>[1,a,b,a*a,a*b,b*b].slice(0,terms),M=Array.from({length:terms},()=>new Float64Array(terms+3))
 for(let k=0;k<count;k++){const t=of((u[k]-u0)/W,(v[k]-v0)/H);for(let i=0;i<terms;i++){for(let j=0;j<terms;j++)M[i][j]+=t[i]*t[j];for(let c=0;c<3;c++)M[i][terms+c]+=t[i]*position[3*k+c]}}
 for(let i=0;i<terms;i++){let best=i;for(let r=i+1;r<terms;r++)if(abs(M[r][i])>abs(M[best][i]))best=r;[M[i],M[best]]=[M[best],M[i]];const d=M[i][i]||1;for(let j=i;j<terms+3;j++)M[i][j]/=d;for(let r=0;r<terms;r++)if(r!==i){const f=M[r][i];for(let j=i;j<terms+3;j++)M[r][j]-=f*M[i][j]}}
 const at=(i,c)=>i<terms?M[i][terms+c]:0;return (a,b)=>{a/=W;b/=H;const long=f=>hypot(f(0),f(1),f(2))||1;return [long(c=>at(1,c)+2*at(3,c)*a+at(4,c)*b)/W,long(c=>at(2,c)+at(4,c)*a+2*at(5,c)*b)/H]}
}
/** The same for a loc of which nobody has said where it stands: a square as large as its hairs need, without neighbours, its holes strewn over it. @param {{count:number,seed:number,who:ArrayLike<number>,perCm2:number}} o */
export function strewn({count,seed,who,perCm2}){
 const side=sqrt(100*count/perCm2),x=Float64Array.from({length:count},(_,k)=>(draw(seed,P.plot,who[k],0)-.5)*side),y=Float64Array.from({length:count},(_,k)=>(draw(seed,P.plot,who[k],1)-.5)*side)
 return {ids:[],x,y,width:side,depth:side,sides:[],cells:cellsOf(x,y,side,side)}
}
/** The holes of a section by cells, about three in each, so that the fast program finds the ones near a point.
 * @returns {Float64Array} n = cells along each side; most holes in one cell; where the list of each of the n x n cells begins, and the end of the last one; the holes, cell by cell */
export function cellsOf(x,y,width,depth){
 const count=x.length,n=max(1,min(64,round(sqrt(count/3)))),cell=(a,size)=>max(0,min(n-1,floor((a/size+.5)*n))),of=Int32Array.from({length:count},(_,k)=>n*cell(y[k],depth)+cell(x[k],width)),start=new Int32Array(n*n+1)
 for(const c of of)start[c+1]++;let most=1;for(let c=0;c<n*n;c++){most=max(most,start[c+1]);start[c+1]+=start[c]}
 const out=new Float64Array(3+n*n+count),next=start.slice();out[0]=n;out[1]=most;out.set(start,2);for(let k=0;k<count;k++)out[3+n*n+next[of[k]]++]=k;return out
}

/** Heights over the skin [mm along the loc] for the places of a loc, and the way back. */
export function rulerOf(loc){
 const n=loc.size,top=loc.skin,first=loc.at(0),step=loc.at(1)-first,height=new Float64Array(n+1);for(let i=n-1;i>=0;i--)height[i]=height[i+1]+max(0,min(step,top-loc.at(i)))/loc.contour[i]
 return {piece:x=>max(0,min(n-1,floor((x-first)/step+1e-9))),height:x=>{const q=max(0,min(n,(x-first)/step)),i=min(n-1,floor(q));return height[i]+(q-i)*(height[i+1]-height[i])},
  /** Place at a height over the skin. */
  at:z=>{if(!(z>0))return top;let i=n-1;while(i>0&&height[i]<z)i--;const part=height[i]-height[i+1];return part>0?loc.at(i)+step*max(0,min(1,(height[i]-z)/part)):loc.at(i)}}
}
/** A hair with a knot breaks where it goes into the knot [mm of place beside it], so the knot stays with the outer part. */
const besideKnot=1e-3
/** Force that draws a hair of this loc through so many tangles [N], see `weakest` and `gripOf` in days.c. @param {number} tangles @param {object} loc @param {number} [damp] - how wet the hair is, 0 = dry, 1 = soaked; between them a straight line (assumption) */
export const slides=(tangles,loc,damp=0)=>tangles>=1e300?Infinity:slide.tangle*(loc.values.friction??1)*loc.stiff*(1+(slide.damp-1)*damp)*tangles
/** How far a hair gives before it slides [mm]: its coils are drawn straight, most where the hand pulls, less and less further in, because every mm of hair on the way takes its part of the force.
 * @param {number} mm - hair that lies inside [mm] @param {number} force - force at which it slides [N], Infinity when it does not @param {{curvature:number,contour:number,packing?:number,bend?:number,damp?:number}} o - curl of the hair [1/mm]; hair per mm of loc and packing where it goes in; stiffness of the hair when dry [N mm2]; how wet it is
 * @equation x = mm (1 - 1/contour) (1 - ln(1 + r)/r) x least(1, `at` / packing), r = force / k, k = `straight` x stiffness x curvature^2
 * @source form: a coil under the pull F gives (1 - 1/contour) F / (F + k) of its length, and F falls evenly along the hair. Fitted to 93 single 4C hairs, which gave 2.1 mm up to half of the force and 5.0 up to nine tenths of it (the formula: 1.02 and 1.04 times as far), each of them anything from half to twice as far.
 *  Not fitted to them: the same hairs wet, 2.2 and 4.8 mm, and 38 of 3C hair, 3.7 and 7.0 mm; there the formula goes about a quarter too far. In 14 pulls out of hair of packing .05 it gave 2.4 times less than in loose hair of .022: nothing else is known about dense hair, so further on it is taken to fall as 1 / packing
 */
export function giveOf(mm,force,{curvature,contour,packing=slide.at,bend=slide.bend,damp=0}){
 if(!(mm>0&&force>0))return 0;const k=opensAt({curvature,bend,damp}),r=force/k;return mm*(1-1/max(1,contour))*min(1,slide.at/packing)*(force===Infinity||!(k>0)?1:r<1e-3?r/2:1-log(1+r)/r)
}
/** Pull that takes half of the coil out of a hair [N]: `k` in `giveOf`. @param {{curvature:number,bend?:number,damp?:number}} o - curl of the hair [1/mm], its stiffness when dry [N mm2], how wet it is */
export const opensAt=({curvature,bend=slide.bend,damp=0})=>slide.straight*bend*(1+(softer-1)*damp)*curvature*curvature
/** Stiffness of soaked hair against dry hair for a coil that is bent and twisted [share]. @source 04-FIB rows as in strands/studies/hold.mjs: .45 when it is bent, .246 when it is twisted; .37 = what the pulls in wet hair came to, `slide.damp` / 1.45 */
const softer=.37
/** Force at which a hair slides on after a part of it came out of a loc [N]. Its tangles and its length are spread evenly over the hair that lies inside, so the force falls with that length.
 * @param {number} force - force at which it began to slide [N]; Infinity (it stands in the skin or has a knot) stays so @param {number} share - hair that is still inside, against the hair that was inside then, 0 to 1 */
export const slidesOn=(force,share)=>force===Infinity?Infinity:force*max(0,min(1,share))

/** Every hair of this loc that ties it to a neighbour today: here something holds it, and there it is wound round hairs of the other loc.
 * @param {object} loc - see loc.js @param {object} [R] - result of `rulerOf`, when it is there already @param {boolean} [all] - also hairs that came out and that nothing holds here any more: they lie in the neighbour and tie nothing @param {number} [damp] - how wet the hair is, 0 = dry, 1 = soaked
 * @returns {{hair:number,hole:number,who:number,generation:number,part:number,kind:'young'|'fallen'|'over'|'hooked',to:number,q:number,skin:boolean,height:number,here:number,there:number,between:number,hidden:number,own:number,turns:number,hooks:number,outward:boolean,force:number,ownForce:number,strength:number,knot:boolean,tip:number,crosses:number,held:number,at:number}[]}
 *  kind: `young` = stands in the skin here, its tip or a coil of it is tangled with hairs of the neighbour; `fallen` = came out of the skin and lies in this loc, but its root end has wound round hairs of the neighbour;
 *   `over` = came out of the skin and lies in the neighbour, into which it had grown, but its root end is tangled here; `hooked` = none of its ends has wound round hairs of the neighbour, only coils of both hook into each other: they come apart when the locs are drawn apart
 *  hair = its number in the lists of the loc; to = number of the neighbour in `plot.ids`; q = its number in the list of fallen hairs, -1 for a young one; skin = nothing of its own loc holds it between the skin and the neighbour
 *  here, there = heights over the skin at which this loc and the neighbour hold it, here = 0 for the skin; height = where a finger that comes from the skin meets it [mm along the loc]
 *  between = hair from the one to the other; hidden, own = hair that lies in the neighbour and in this loc [mm]; turns, hooks = windings and hooks with the neighbour; outward = the part with its tip is the one that lies there
 *  force, ownForce = what draws it out of the neighbour and out of this loc [N], Infinity with a knot or for a hair in the skin; strength = what breaks it [N]; tip = place of its tip; crosses = place of its last tangle with the neighbour before the two sides part; held = place up to which this loc holds it, for a hair that comes straight from the skin the skin; at = place where it parts when it breaks: between the two locs, and with a knot just before the knot. What is left of it between the knot and the part then slides out
 * @source the list of tangles of the loc; `slide`, `breaks`
 * @limits a hair that is tangled with two neighbours comes once for each. What one of them does to it is not known to the other
 */
export function crossing(loc,R=rulerOf(loc),all=false,damp=0){
 const out=[],dry=1+(breaks.damp-1)*damp;let mean=0;for(let k=0;k<loc.holes;k++)mean+=loc.area[k]/loc.holes
 for(const x of loc.crossers()){
  const q=x.hair-loc.count,stands=q<0,lone=!stands&&!x.others;if(lone&&!all)continue
  const {k,gen,part,tip,root}=loc.hairAt(x.hair),run=loc.run[k],mm=(a,b)=>loc.mmOn(x.hair,a,b),skin=stands&&Number.isNaN(x.stays),holds=Number.isNaN(x.stays)?root:x.stays,outward=stands||lone||x.crosses<x.stays // the side of its tip lies in the neighbour
  const there=R.height(x.crosses-run),here=skin?0:R.height(holds-run),knot=!Number.isNaN(x.knot),by=draw(loc.seed,P.cross,loc.who[k],gen,32*loc.day+x.to)
  out.push({hair:x.hair,hole:k,who:loc.who[k],generation:gen,part,kind:!x.turns?'hooked':stands?'young':outward?'over':'fallen',outward,to:x.to-1,q:stands?-1:q,skin,height:stands?there:min(here,there),here,there,between:lone?0:mm(min(x.crosses,holds),max(x.crosses,holds)),hidden:lone?mm(tip,root):outward?mm(tip,x.crosses):mm(x.crosses,root),own:lone||skin?0:outward?mm(holds,root):mm(tip,holds),
   turns:x.turns,hooks:x.hooks,force:slides(x.there,loc,damp),ownForce:slides(x.here,loc,damp),strength:(knot?breaks.knot:breaks.hair)*dry*loc.area[k]/mean,knot,tip,crosses:x.crosses,held:holds,at:knot?x.knot+(outward?besideKnot:-besideKnot):holds+by*(x.crosses-holds)})
 }
 return out
}
/** What one crossing hair carries before it slides or breaks [N]. */
export const carries=x=>min(x.force,x.ownForce,x.strength)
const highest=list=>list.reduce((z,x)=>max(z,x.height),-1)

/** How two locs hang together, as far as the hairs of this one are concerned: force within each `loaded` mm over the skin [N], for every 5 mm of height, one list for each neighbour. */
export function gripsOf(loc,R=rulerOf(loc),list=crossing(loc,R)){
 return loc.plot.ids.map((_,to)=>{const mine=list.filter(x=>x.to===to),far=highest(mine),out=[];for(let z=0;z<=far;z+=5){let f=0;for(const x of mine)if(x.height>=z&&x.height<z+loaded)f+=carries(x);out.push(f)}return out})
}

/** A hand goes along the parts of this loc, from the skin outward, and draws apart what crosses. Each hair slides out of the side that holds it less, or breaks if both hold it better than it is strong. Where the hairs that are loaded together carry more than the hand pulls, it stops: from there on the locs stay joined.
 * @param {object} loc - see loc.js; what has to be done to it comes back, `separate` there does it
 * @param {{force?:number,lift?:number,over?:number,damp?:number,speed?:number,cuts?:boolean,from?:string[],gathered?:boolean}} [o] - pull [N]; height over the skin at which the finger goes in [mm]: what crosses below stays; `over`, `cuts` = see `tools`; `damp` = how wet the hair is, 0 to 1: it slides more easily, and breaks more easily too; `speed` = of the hand [mm/s]; `from` = only from these neighbours; `leave` = neighbours that somebody made one body with this loc: nobody parts them, and the hairs between them do not count; `upTo` = only so far from the skin [mm]; `gathered` = afterwards the hair is turned to its own loc, so its ends do not come near the part again
 * @returns {{slid:object[],broke:object[],left:object[],closed:number[][],open:number[]}} what becomes of every hair that crosses to one of these neighbours; closed = neighbour, first and last piece of the hair that is turned to its own loc; open = for every neighbour, how far from the skin the part is open now [mm], Infinity when nothing stopped the hand, 0 when it did not get in
 * @equation this loc knows only its own half of the hairs between two locs, so half of the pull counts against it
 */
export function drawApart(loc,{force=hand.force,lift=hand.lift,over=loaded,damp=0,speed=hand.speed,cuts=false,from,leave=[],upTo=Infinity,gathered=false}={}){
 const step=min(5,over),R=rulerOf(loc),list=crossing(loc,R,true,damp),faster=speed===hand.speed?1:pow(speed/hand.speed,breaks.fast),slid=[],broke=[],left=[],closed=[],open=loc.plot.ids.map(()=>0)
 loc.plot.ids.forEach((id,to)=>{
  if(leave.includes(id)||from&&!from.includes(id))return;const mine=list.filter(x=>x.to===to)
  open[to]=upTo;if(cuts){for(const x of mine)(x.height<lift||x.height>upTo?left:broke).push(x);return}
  if(faster!==1)for(const x of mine)x.strength*=faster
  const z=stopsAt(mine,{lift,over,step,force:force/2}),stopped=z<Infinity;if(stopped)open[to]=min(upTo,z===lift?0:z)
  if(stopped&&z===lift){left.push(...mine);return}
  for(const x of mine)(x.height<lift||x.height>upTo||stopped&&x.height>=z?left:min(x.force,x.ownForce)<x.strength?slid:broke).push(x)
  if(gathered)closed.push([to,stopped?R.piece(R.at(z))+1:upTo<Infinity?R.piece(R.at(upTo)):0,R.piece(R.at(lift)-1e-9)])
 })
 return {slid,broke,left,closed,open}
}
/** Height at which the hairs that are loaded together carry more than the hand pulls, so it stops there. Infinity when it never does. */
function stopsAt(list,{lift,over,step,force}){const far=highest(list);for(let z=lift;z<=far;z+=step){let f=0;for(const x of list)if(x.height>=z&&x.height<z+over)f+=carries(x);if(f>force)return z}return Infinity}
/** How far from the skin a hand opens two locs that lie side by side or are parts of one body [mm], Infinity = along all of their length, 0 = not at all. The hairs of both are counted together. @param {object[]} pair - both locs @param {string[]} ids - their names @param {{force?:number,over?:number,damp?:number,speed?:number,cuts?:boolean}} [o] - hand, as in `drawApart` */
export function opensTo(pair,ids,{force=hand.force,over=loaded,damp=0,speed=hand.speed,cuts=false}={}){
 if(cuts)return Infinity
 const faster=speed===hand.speed?1:pow(speed/hand.speed,breaks.fast),list=pair.flatMap((loc,i)=>{const to=loc.plot.ids.indexOf(ids[1-i]);return crossing(loc,rulerOf(loc),true,damp).filter(x=>x.to===to)});for(const x of list)x.strength*=faster
 return stopsAt(list,{lift:0,over,step:min(5,over),force})
}

/** Both halves of a pair: every hair that crosses between two locs, and how much they hold together.
 * @param {object} A @param {object} B - locs of neighbouring sections @param {string} a @param {string} b - their names @param {number} [damp] - how wet the hair is, 0 to 1
 * @returns {{hairs:object[],hooks:number,grips:number[],most:number,root:number,joinedMm:number}} hairs = those that are wound round hairs of the other loc, with `rooted` = name of the loc they come from; hooks = hairs that only hook into the other loc with a coil; grips = force within `loaded` mm for every 5 mm of height; root = the first of them, most = the largest; joinedMm = length over which it is at least `joined.touching`
 */
export function between(A,B,a,b,damp=0){
 // Beyond the end of the other loc there is nothing to cross into: what lay there was cut off or has come off.
 const long=loc=>loc.body().reduce((mm,p)=>mm+p.long,0)
 const half=(loc,own,other,end)=>{const to=loc.plot.ids.indexOf(other);if(to<0)return {hairs:[],hooks:0,grips:[],far:0};const R=rulerOf(loc),list=crossing(loc,R,false,damp).filter(x=>x.to!==to||x.height<=end),mine=list.filter(x=>x.to===to);return {far:max(0,highest(mine)),hairs:mine.filter(x=>x.turns).map(x=>({...x,rooted:own,other})),hooks:mine.filter(x=>!x.turns).length,grips:gripsOf(loc,R,list)[to]}}
 const x=half(A,a,b,long(B)),y=half(B,b,a,long(A)),n=max(x.grips.length,y.grips.length),grips=Array.from({length:n},(_,i)=>(x.grips[i]??0)+(y.grips[i]??0)),close=grips.filter(f=>f>=joined.touching).length
 return {hairs:[...x.hairs,...y.hairs].sort((p,q)=>p.height-q.height),hooks:x.hooks+y.hooks,grips,root:grips[0]??0,most:max(0,...grips),joinedMm:close?min(5*(close-1)+loaded,max(x.far,y.far)):0}
}
