// One place of the scalp at work: a window of skin, the neck of a loc above it and
// all hairs in between. Skin, neck and hairs find their balance together, so a pull
// on the loc is felt by every root and every root lifts its own bit of skin.
//
// The pose at rest is a balance already: the loc has hung there for days. So all
// movement is counted from it, and only changes of the load move anything.
import {createBundle} from './bundle.js'
import {SkinSheet,makeWindow} from './skin.js'
import {hairLaw,makeTies,rootKeys} from './strand.js'
import {afterTurn,coilsOf} from './turn.js'

const {PI,abs,ceil,cos,exp,hypot,max,min,sin,sqrt}=Math

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {halves: how often a step may be cut in two [none]; batch: share of the overloaded hairs that fail before the balance is found again [share]; most: failures in one step [none]; hand: stiffness of a tool that holds one hair [N/mm]; handTurn: the same against turning [N mm/rad]; bar: push per area and squash of a loc that lies on the skin [N/mm3]; spread: distance from the pore within which the skin takes up most of the pull of one hair, two SD of a bell curve [mm]; test: pull with which the give of the skin under one hair is read [N]; exact: how closely the pull is brought to the moment when a hair gives [share]; tries: balances that this may take [none]; drag: time in which a neck without a pull comes to rest on its standing hairs [s]}
 * @equation none, choices
 * @source spread: about the depth of a root, see `site-one-hair`; drag: see `site-drag`
 * @limits site-steps, site-batch, site-one-hair, site-moment, site-drag
 */
export const choices={rounds:120,halves:4,batch:.125,most:200,hand:50,handTurn:5000,spread:2.6,test:.02,bar:.2,exact:.002,tries:12,drag:.1}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'site-window',where:'Site.constructor',what:'Skin, hairs and neck are solved in a window of about 110 mm around the loc. At its edge the skin only glides with the whole scalp.',why:'The whole head at 1.4 mm would need 30 times as many unknowns.',effect:'At 15 N the lift at the edge would be below 1 % of the lift in the middle.',evidence:'derived'},
 {id:'site-steps',where:'Site.solve',what:'When a step finds no balance, it is cut into 2, 4, 8 and at most 16 parts. If that fails too, the scalp stays where it was and `failed` counts it.',why:'A hand can jump further than a real hand moves in a thirtieth of a second.',effect:'A failed step is shown as a pause of the scalp, never as a made-up shape.',evidence:'derived'},
 {id:'site-rounds',where:'Site.find, Site.solve, Site.breakHairs, Site.stopAt',what:'One balance may take 120 rounds of Newton in all: the first search at most half of them, the searches with halved steps and the ones after hairs that have failed in it what is left. Hairs that are overloaded even then fail in the next balance. When no balance was found, the scalp stays where it was, as in `site-steps`. A stopped case, for which endless time passes, has no such limit, and the moment at which a single hair fails has 120 rounds of its own.',why:'A search needs an end, or the picture stands still.',effect:'In 14 hard pulls the first search needed 5 rounds in the middle and 36 at most, so none was cut. Where more than about ten groups of hairs fail one after another in one balance, the last of them hold on for 1/90 to 1/30 s longer.',evidence:'derived'},
 {id:'site-batch',where:'Site.breakHairs',what:'When many hairs are overloaded at once, an eighth of them fails before the balance is found again, and at most 200 fail in one step of 1/30 s.',why:'Every failure needs a new balance of the skin.',effect:'With fewer than nine overloaded hairs the order is exact. In a violent pull it is not.',evidence:'derived'},
 {id:'site-standing',where:'Site.solve, Site.follow',what:'The bending stiffness of the root hairs holds the neck against the skin as it was one step ago.',why:'The skin solver does not know this stiffness.',effect:'A delay of 1/30 s for forces under about 0.1 N.',evidence:'derived'},
 {id:'site-drag',where:'Site.brace',what:'The root hairs under a loc slow it down when it tips over: without a pull its neck comes to rest within about 0.1 s.',why:'Some hundred curled hairs rub on each other when they bend. How much was never measured for a loc.',effect:'A loc that is let go tips a few hundredths of a second later. Under a pull of the hand (more than about 0.1 N) it makes no difference. While fingers hold the neck itself it is left out: together with the delay of `site-standing` it made the force at a resting hand swing by up to a fifth.',evidence:'assumption'},
 {id:'site-led',where:'Site.solveLed, Site.pushOn, Site.rejoin',what:'A loc that moves leads its neck: the root hairs answer it at every moment, but the skin under them finds its new shape only every 1/30 s and moves there in a straight line. Without a hand that shape is the balance of the skin for the neck where it is now. With a hand it is the one in which skin, hairs, loc and hand are all in balance.',why:'Hairs and loc have to be solved in one go, or each answers the other too late and the loc swings by itself. Skin is many times stiffer than the hairs of a loc without a hand, so it may follow later. In a hard pull the hairs are stiffer than the skin. There the skin has to know how loc and hand give way, or the neck is thrown to and fro.',effect:'The skin lags by up to 1/30 s, in a jerk of the hand by 1/90 s. Without a hand that takes energy out of the swing and never puts any in, because every balance of the skin lowers the energy that is stored. For a loc under its own weight the skin moves by about a hundredth of a millimetre.',evidence:'derived'},
 {id:'site-rest',where:'Site.constructor',what:'The drawn pose is taken as the balance of skin, hairs and neck. The pull of the hairs at rest is held by a constant counterforce on the skin.',why:'The skin has settled under this load for days.',effect:'What the weight of a resting loc does to the skin under it is not shown, see site-tilt.',evidence:'assumption'},
 {id:'site-tilt',where:'Site.reseat, Site.clearLoads',what:'A loc that hangs to the side tilts the skin under its roots. That tilt is not shown, neither before a cut nor after it, so the counterforce that hides it changes over after a cut, within about 0.1 s.',why:'The skin of the head model is smooth, and the resting skin is not worked out for 134 locs.',effect:'Without their loc the skin beside the roots of a usual head would stand up to 1.8 mm higher on one side and up to 1.6 mm lower on the other, turned by up to 11 degrees. In the tenth of a second after a cut the skin there moves by up to 0.4 mm.',evidence:'measured'},
 {id:'site-reseat',where:'Site.reseat',what:'The resting pose of a loc that was cut comes from the solver of the bundle, which knows no skin. What skin and neck do not agree on with it there is put on the neck as a small constant load.',why:'The resting pose of every loc has to be known before anybody touches it, and a place with living skin takes a quarter of a second to build.',effect:'That load was at most 0.0009 N and 0.003 N mm in 373 of 377 cuts on a usual head, mostly because the bundle lets every hair raise a tent of its own. In the other four the loc lies on the head, and the load is a part of what the head carries of it: up to 0.01 N and 0.11 N mm.',evidence:'measured'},
 {id:'site-hand-hair',where:'Site.tieHair, Site.moveHair',what:'The hand holds a single hair like a stiff clamp: it never slips.',why:'Tweezers and lab clamps do not slip. The grip of two fingers on one hair was not found as a number.',effect:'With bare fingers many hairs would slip out of the hand before the root lets go.',evidence:'assumption'},
 {id:'site-bar',where:'Site.constructor',what:'A loc that is pressed on the skin gives way by 1 mm under 0.2 N per mm2.',why:'Nobody has squeezed a loc in a test.',effect:'It spreads the push of the loc. The loc sinks into itself by about 0.1 mm at 1 N.',evidence:'assumption'},
 {id:'site-one-hair',where:'hairTies, choices',what:'The pull of a single hair reaches the skin as a bell curve with an SD of 1.3 mm round the pore: 86 % of it within 2.6 mm. It is cut off at 3.3 mm.',why:'A root holds the skin from below along its whole length and is about 2.7 mm deep, so its pull arrives spread out. The skin sheet has no bending stiffness; pulled at one point it would form a sharp tip that depends on the size of the cells.',effect:'At the crown one hair lifts the skin by 0.4 mm at 0.02 N, 1.4 mm at 0.1 N and 3.5 mm at 0.5 N, the small tent of strand.js included. That is within 18 % of what forearm skin does, corrected for the softer skin of the head; at the temple and the nape it is up to 28 % more. The width was never measured on a scalp. With half of it the tip would be 46 % higher at 0.05 N and 12 % at 0.5 N, with twice of it 48 % and 27 % lower.',evidence:'assumption'},
 {id:'site-one-rings',where:'hairTies',what:'The bell curve is handed to the skin at 19 places: the pore, 6 at 1.3 mm and 12 at 2.6 mm.',why:'The cells of the skin are 1.4 mm wide, so more places would tell it nothing new.',effect:'Against the second solver (check/axisymmetric.py), which spreads the pull without steps, the skin at the pore rises 2 to 5 % too high when the pore lies on a point of the mesh and up to 10 % too little when it lies in the middle between four. From 1 mm away on it is within 5 %. On much finer cells 19 places are too few.',evidence:'derived'},
 {id:'site-loc-give',where:'Site.constructor',what:'The hairs of a loc take the give of the skin under one hair from the middle of their field.',why:'One balance per hair would take minutes.',effect:'It only sets the small extra tent of every hair, at most a tenth of a millimetre.',evidence:'derived'},
 {id:'site-moment',where:'Site.stopAt',what:'The moment at which a single hair snaps or comes out is searched within the step, in at most 12 balances, until its pull is within 0.2 % of what it can bear.',why:'A hand moves up to a millimetre between two balances, and the pull would shoot past the limit.',effect:'If 12 balances are not enough, the closest one counts and the event tells the pull that was really there.',evidence:'derived'},
 {id:'site-hair-give',where:'Site.giveAt',what:'How much the skin sheet rises under one hair is measured once per window, for the first hair that is pulled there, on skin at rest.',why:'It takes a balance of its own, and it changes little within a window.',effect:'For hairs up to 14 mm away the small tent can be off by the change of the skin over that distance, a few hundredths of a millimetre.',evidence:'derived'}
]

/** Splits the pull of one hair over a small round patch of skin.
 * @param {number[]} uv - place of the pore [rad]
 * @param {Function} surface - surface(u, v, out) [mm]
 * @param {number} spread - two SD of the bell curve [mm]
 * @returns {object} {uv: 2 per part [rad], local: 3 per part, place of the part measured from the pore [mm], share: 1 per part, sum 1 [share]}
 * @equation s = spread / 2; ring k = 0, 1, 2 lies at r = k s and stands for the skin between (k - 1/2) s and (k + 1/2) s; its share ~ exp(-r^2 / (2 s^2)) x area of that ring, split over 1, 6 and 12 places
 * @source choice, see limits
 * @limits site-one-hair, site-one-rings
 */
export function hairTies(uv,surface,spread=choices.spread){
 const p=[0,0,0],q=[0,0,0],r=[0,0,0],e=1e-3,list=[],s=spread/2
 surface(uv[0],uv[1],p);surface(uv[0]+e,uv[1],q);surface(uv[0],uv[1]+e,r)
 const across=hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])/e,along=hypot(r[0]-p[0],r[1]-p[1],r[2]-p[2])/e
 for(let k=0;k<3;k++){
  const count=k?6*k:1,area=k?2*PI*k:PI/4
  for(let i=0;i<count;i++){
   const angle=2*PI*(i+.5*(k&1))/count
   list.push({u:uv[0]+s*k*cos(angle)/across,v:uv[1]+s*k*sin(angle)/along,share:exp(-k*k/2)*area/count})
  }
 }
 const sum=list.reduce((a,b)=>a+b.share,0),local=[]
 for(const {u,v} of list){surface(u,v,q);local.push(q[0]-p[0],q[1]-p[1],q[2]-p[2])}
 return {uv:list.flatMap(({u,v})=>[u,v]),local,share:list.map(x=>x.share/sum)}
}

/** The root hairs of a loc as one bundle between skin and neck.
 * @param {object} options - the loc [see below]
 * @param {object} options.roots - its roots, result of `rootsOf` in roots.js [as named there]
 * @param {number[]} options.neck - middle of its neck [mm]
 * @param {object} options.load - {force, moment} that hangs on the neck at rest [N, N mm]
 * @param {object} options.settings - scalp settings, see evidence.js [as named there]
 * @param {number} options.give - how far the skin sheet rises under one hair, when a sheet is there [mm/N]
 * @param {(ArrayLike<number>|null)} options.axis - direction of the loc at its neck, for a bundle that is balanced on its own, see `createBundle`; null when skin.js does that [none]
 * @param {(ArrayLike<number>|null)} options.out - direction straight out of the skin there, for the same use [none]
 * @returns {object} {bundle: result of `createBundle`, local: ends of the hairs in the loc from the middle of the neck, 3 per hair [mm]}
 * @equation none, it puts the parts together
 * @source bundle.js
 * @limits none
 */
export function bundleOf({roots,neck,load,settings,give=0,axis=null,out=null}){
 const count=roots.contour.length,local=new Float64Array(3*count),u=new Float64Array(count),v=new Float64Array(count)
 for(let i=0;i<count;i++){u[i]=roots.uv[2*i];v[i]=roots.uv[2*i+1];for(let a=0;a<3;a++)local[3*i+a]=roots.end[3*i+a]-neck[a]}
 const bundle=createBundle({records:{...roots,u,v,position:roots.pore},anchors:{point:local,origin:neck,axis,out},contour:roots.contour,generation:roots.generation??null,settings,weight:load,sheetGive:give,hold:roots.hold??null})
 return {bundle,local}
}

/** A window of living skin with whatever is attached to it. */
export class Site{
 /** Cuts out the window and, when a loc is given, ties all its hairs.
  * @param {object} options - what the scalp looks like and what is attached [see below]
  * @param {Function} options.surface - surface(u, v, out), point of the scalp [rad, mm]
  * @param {Function} options.tissueAt - tissueAt(u, v, settings), thickness and firmness [mm, N]
  * @param {Function} options.slideTaper - slideTaper(u, v), share of the glide [share]
  * @param {object} options.settings - scalp settings, see evidence.js [as named there]
  * @param {(object|null)} options.cap - the gliding scalp, or null [none]
  * @param {number[]} options.center - middle of the window [rad]
  * @param {number[]} options.middle - middle of the head [mm]
  * @param {object} options.reach - ends of the head map [rad]
  * @param {(object|null)} options.loc - {roots, neck, load, bar}: hairs of the loc and, in roots.hold, how it holds them, middle of its neck [mm], resting load {force, moment} on the neck [N, N mm], stiff first piece of the loc {from, to, radius} measured from the neck [mm]; null for bare skin
  * @param {(object|null)} options.hair - one single hair instead of a loc, see `tieHair`; null for none [as in `tieHair`]
  * @returns {Site} the place at rest
  * @equation none, it puts the parts together
  * @source skin.js, bundle.js
  * @limits site-window, site-rest
  */
 constructor({surface,tissueAt,slideTaper,settings,cap=null,center,middle,reach,loc=null,hair=null}){
  this.settings=settings;this.surface=surface;this.center=center
  this.mesh=makeWindow({surface,tissueAt,slideTaper,center,settings,middle,reach})
  this.sheet=new SkinSheet(this.mesh,settings);this.sheet.cap=cap
  this.loc=loc;this.bundle=null;this.body=null;this.hair=null;this.goal=null;this.give=null;this.failed=0;this.left=choices.rounds
  this.report={converged:true,parts:1,residualN:0,reason:''}
  this.restLoads=new Float64Array(3*this.mesh.count)
  this.patch=null;this.before=null;this.tipBefore=null;this.clamp=null;this.under=null;this.led=null;this.reins=null;this.stood=new Float64Array(6);this.extra=new Float64Array(6)
  // Only a loc that was cut rests elsewhere than where its hairs were tied, see `reseat`.
  this.seat=null;this.lack=new Float64Array(6);this.fade=null
  if(hair)this.tieHair(hair)
  if(!loc)return
  const {roots,neck,load,bar=null}=loc,count=roots.contour.length
  // What the sheet gives under one hair is not counted again in the small tent of every hair.
  this.give=this.giveAt(hairTies(center,surface))
  const {bundle,local}=bundleOf({roots,neck,load,settings,give:this.give})
  this.bundle=bundle
  // The loc points along the piece in which its root hairs end. Without that piece it is taken to stand straight on the skin.
  const mid=3*(this.mesh.count>>1),out=this.mesh.normal.slice(mid,mid+3)
  this.body=this.sheet.setBodies([{origin:neck,bar:bar&&{...bar,stiffness:choices.bar},axis:bar?bar.to.map((x,a)=>x-bar.from[a]):out,out}])[0];this.sheet.restBars()
  // How deep the first piece of the loc lay in the skin when its hairs were tied.
  this.lap=this.body.bar?.lap??0 // not a limit: a loc without that piece presses on nothing
  /** Pull of all hairs of the loc; hairs that are pressed together push back a little.
   * @param {Float64Array} x - distance of every hair's end from its pore [mm]
   * @param {Float64Array} f - receives the pulls [N]
   * @param {Float64Array} k - receives how they change with the distance [N/mm]
   * @returns {undefined} fills f and k
   * @equation see `law` in bundle.js
   * @source bundle.js
   * @limits none
   */
  const law=(x,f,k)=>this.bundle.law(x,f,k,{push:true})
  this.sheet.setTies({uv:roots.uv,body:new Int32Array(count),local,law,coils:coilsOf({local,wide:roots.wide,thin:roots.thin},this.body.lay.axis)})
  const {standing,support,prop}=this.bundle
  this.body.spring={matrix:Float64Array.from(standing),at:new Float64Array(6),bias:Float64Array.from(support),prop:{stiffness:prop.stiffness,turn:prop.turn.slice()}}
  this.base=new Float64Array(6);this.sway=new Float64Array(6)
  // Push of the standing hairs and of their prop on the neck in the drawn pose, before any hair is lost.
  this.rested=support.map((x,i)=>x+prop.push[i])
  this.setLoad(load.force,load.moment,true)
  this.holdRest()
  this.gauge()
 }
 /** Ties one single hair that a hand holds at its other end. A hair that was tied before is let go.
  * @param {object} hair - {uv, end, contour, generation, and everything in `rootKeys`}: place of the pore [rad], place of the grip when the hand takes hold [mm], hair length between them [mm], number of the hair in its pore [none], and the numbers of its root [um, none, mm]
  * @returns {undefined} sets hair and body
  * @equation pull of the hair = its law at the mean distance sum(share x), x = distance of a part of the patch from the hand; every part of the patch gets its share of it, towards the hand
  * @source strand.js
  * @limits site-one-hair, site-hand-hair, site-hair-give
  */
 tieHair(hair){
  const {uv,end,contour}=hair,{sheet,settings}=this,ties=hairTies(uv,this.surface),n=ties.share.length,records={u:[uv[0]],v:[uv[1]]}
  for(const key of rootKeys)records[key]=Float64Array.of(hair[key])
  const law=hairLaw(records,settings,{contour:Float64Array.of(contour),generation:Float64Array.of(hair.generation??0)}) // not a limit: without growth cycles every hair is the first of its pore
  const give=this.give??=this.giveAt(ties)
  this.hair={...hair,ties,law,give,alive:true,held:true,due:false,tension:0,before:0,late:0,strength:min(law.hold[0],law.breakN[0]),chain:null}
  this.gripHair(contour);this.goal=null
  this.body=sheet.setBodies([{origin:end}])[0]
  const one=[new Float64Array(1),new Float64Array(1),new Float64Array(1)]
  /** Pull of the one hair, shared out over the places of its patch.
   * @param {Float64Array} x - distance of every place from the hand [mm]
   * @param {Float64Array} f - receives the share of every place [N]
   * @param {Float64Array} k - receives how it changes with the distance [N/mm]
   * @returns {undefined} fills f and k
   * @equation f_i = share_i F(sum(share x)), F = law of the hair, see `gripHair`
   * @source strand.js
   * @limits site-one-hair
   */
  const pull=(x,f,k)=>{
   const {chain,alive,held}=this.hair
   let far=0
   for(let i=0;i<n;i++)far+=ties.share[i]*x[i]
   one[0][0]=far;one[1][0]=one[2][0]=0
   if(alive&&held)chain.at(one[0],one[1],one[2])
   // One hair has one pull. The stiffness of each part alone is a little too large (parts that move against each other would cost nothing), which only slows the solver.
   for(let i=0;i<n;i++){f[i]=one[1][0]*ties.share[i];k[i]=one[2][0]*ties.share[i]}
  }
  sheet.setTies({uv:ties.uv,body:new Int32Array(n),local:ties.local,law:pull})
  const S=new Float64Array(36);for(let i=0;i<6;i++)S[7*i]=i<3?choices.hand:choices.handTurn
  this.body.spring={matrix:S,at:new Float64Array(6)}
 }
 /** How much the skin sheet itself rises under the pull of one hair. That part must not be counted a second time in the small tent of the hair. Nothing may be tied to the sheet yet.
  * @param {object} ties - result of `hairTies` [none]
  * @returns {number} rise per pull [mm/N]
  * @equation rise at the pore under `choices.test`, straight up, divided by it
  * @source skin.js
  * @limits site-hair-give
  */
 giveAt(ties){
  const {sheet}=this,rest=[0,0,0],up=[0,0,0],before=sheet.snapshot(),mid=3*(this.mesh.count>>1),n0=this.mesh.normal.subarray(mid,mid+3),[u,v]=ties.uv
  sheet.shift(u,v,rest)
  for(let k=0;k<ties.share.length;k++)sheet.loadAt(ties.uv[2*k],ties.uv[2*k+1],Array.from(n0,x=>x*choices.test*ties.share[k]))
  sheet.solve(0);sheet.shift(u,v,up)
  sheet.loads.fill(0);sheet.restore(before)
  return ((up[0]-rest[0])*n0[0]+(up[1]-rest[1])*n0[1]+(up[2]-rest[2])*n0[2])/choices.test
 }
 /** Unties the single hair. The skin goes on settling without it.
  * @returns {undefined} clears hair and body
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 untieHair(){this.hair=null;this.body=null;this.goal=null;this.sheet.setBodies([])}
 /** Takes the single hair at another place along its length.
  * @param {number} contour - hair length between pore and grip [mm]
  * @returns {undefined} changes the law of the hair
  * @equation see `makeTies` in strand.js
  * @source strand.js
  * @limits none
  */
 gripHair(contour){
  const {law,give}=this.hair
  this.hair.contour=contour
  this.hair.chain=makeTies({hairs:law,contour:Float64Array.of(contour),rest:Float64Array.of(law.restRatio),sheetGive:give})
 }
 /** Moves the hand that holds the single hair.
  * @param {number[]} point - place of the grip [mm]
  * @returns {undefined} changes the spring of the hand
  * @equation spring at = point - place of the grip at rest
  * @source skin.js
  * @limits site-hand-hair
  */
 moveHair(point){
  const {body}=this
  this.goal=point.map((x,a)=>x-body.origin[a])
 }
 /** Finds the counterforce that keeps the skin still under the pull of the hairs at rest.
  * @returns {undefined} fills restLoads
  * @equation counterforce at a node = - sum of the pulls that reach it
  * @source statics
  * @limits site-rest
  */
 holdRest(){
  const {sheet}=this,{tieCount,tiePull,tieWeight,tieCell,tieInside}=sheet,nu=this.mesh.nu
  sheet.evaluate()
  for(let k=0;k<tieCount;k++){
   if(!tieInside[k])continue
   for(let c=0;c<4;c++){
    const n=3*(tieCell[k]+(c&1)+(c>>1)*nu),w=tieWeight[4*k+c]
    for(let a=0;a<3;a++)this.restLoads[n+a]-=w*tiePull[3*k+a]
   }
  }
 }
 /** Prepares the sums that tell how the patch of skin under the loc has moved as a whole.
  * @returns {undefined} fills patch
  * @equation inertia of the pores about their middle
  * @source geometry
  * @limits none
  */
 gauge(){
  const {sheet}=this,k=sheet.tieCount,middle=[0,0,0],I=new Float64Array(9)
  for(let i=0;i<k;i++)for(let a=0;a<3;a++)middle[a]+=sheet.tieRest[3*i+a]/k
  for(let i=0;i<k;i++){
   const x=sheet.tieRest[3*i]-middle[0],y=sheet.tieRest[3*i+1]-middle[1],z=sheet.tieRest[3*i+2]-middle[2]
   I[0]+=y*y+z*z;I[4]+=x*x+z*z;I[8]+=x*x+y*y;I[1]-=x*y;I[2]-=x*z;I[5]-=y*z
  }
  I[3]=I[1];I[6]=I[2];I[7]=I[5]
  this.patch={middle,inverse:inverse3(I),shift:[0,0,0],turn:[0,0,0]}
 }
 /** Reads how the patch of skin under the loc has moved, and lets the standing roots follow it.
  * @returns {object} {shift, turn}: movement of the middle of the pores and small turn of the patch [mm, rad]
  * @equation shift = mean of D; turn = I^-1 sum (r x D), the best fit of a rigid movement
  * @source least squares
  * @limits site-standing
  */
 follow(){
  const {patch,sheet,mesh,body}=this
  if(!patch)return {shift:[0,0,0],turn:[0,0,0]}
  const {tieCount:k,tieCell,tieWeight,tieRest,d}=sheet,{middle,inverse:J}=patch,s=[0,0,0],m=[0,0,0],row=3*mesh.nu
  for(let i=0;i<k;i++){
   const c=3*tieCell[i],u=c+row,w0=tieWeight[4*i],w1=tieWeight[4*i+1],w2=tieWeight[4*i+2],w3=tieWeight[4*i+3]
   const x=w0*d[c]+w1*d[c+3]+w2*d[u]+w3*d[u+3],y=w0*d[c+1]+w1*d[c+4]+w2*d[u+1]+w3*d[u+4],z=w0*d[c+2]+w1*d[c+5]+w2*d[u+2]+w3*d[u+5]
   const a=tieRest[3*i]-middle[0],b=tieRest[3*i+1]-middle[1],e=tieRest[3*i+2]-middle[2]
   s[0]+=x/k;s[1]+=y/k;s[2]+=z/k
   m[0]+=b*z-e*y;m[1]+=e*x-a*z;m[2]+=a*y-b*x
  }
  const t=[0,1,2].map(r=>J[3*r]*m[0]+J[3*r+1]*m[1]+J[3*r+2]*m[2]),arm=body.origin.map((x,a)=>x-middle[a])
  patch.shift=s;patch.turn=t
  this.base.set([s[0]+t[1]*arm[2]-t[2]*arm[1],s[1]+t[2]*arm[0]-t[0]*arm[2],s[2]+t[0]*arm[1]-t[1]*arm[0],...t])
  return patch
 }
 /** Sets what the loc itself puts on its neck.
  * @param {number[]} force - weight and swing [N]
  * @param {number[]} moment - turning load about the middle of the neck [N mm]
  * @param {boolean} steady - true for the load of the resting pose, false for one that was worked out for the pose now [none]
  * @returns {undefined} changes the load of the neck
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 setLoad(force,moment,steady=false){
  const {body}=this,m=steady?this.counted(moment):moment
  for(let a=0;a<3;a++){body.force[a]=force[a];body.moment[a]=m[a]}
  body.steady=steady
 }
 /** Moment of the resting pose as skin.js wants it: acting on lean and winding.
  * @param {ArrayLike<number>} moment - moment about the middle of the neck in the resting pose [N mm]
  * @returns {ArrayLike<number>} the same for a loc that rests where its hairs were tied, otherwise times map^-T of the resting pose [N mm]
  * @equation see `load` in turn.js
  * @source turn.js
  * @limits none
  */
 counted(moment){
  const {seat}=this
  if(!seat)return moment
  const [a,b,c]=seat.back
  return [0,1,2].map(k=>a[k]*moment[0]+b[k]*moment[1]+c[k]*moment[2])
 }
 /** Steady part of the push of the standing hairs.
  * @returns {number[]} three forces and three moments on lean and winding [N, N mm]
  * @equation push that the weight has bent into them + what the two ways of counting leave over, see `reseat`, + what the loc puts on top, see `lead`
  * @source this file
  * @limits none
  */
 steady(){
  const {bundle:{support},lack,extra}=this,more=this.counted(extra.subarray(3))
  return Array.from(support,(x,i)=>x+lack[i]+(i<3?extra[i]:more[i-3])) // not a limit: three forces, then three moments
 }
 /** Starts a new list of loads on the skin, with the counterforce of the rest pose in it.
  * @returns {undefined} fills the loads of the sheet
  * @equation loads = rest counterforce - force F and moment M of the standing roots on the neck beyond those at rest; pore i gets -(F/k + (I^-1 M') x r), M' = M + arm x F about the middle of the pores. After a cut: + what is left of the old counterforce, see `reseat`
  * @source Newton's third law
  * @limits site-standing, site-tilt
  */
 clearLoads(){
  const {sheet,body,patch,fade}=this
  sheet.loads.set(this.restLoads)
  if(fade)for(let i=0;i<sheet.loads.length;i++)sheet.loads[i]+=fade.part*fade.loads[i]
  if(!body||!patch)return
  const {tieCount:k,tieCell,tieWeight,tieRest,loads}=sheet,nu=this.mesh.nu,f=this.standing,{middle,inverse:J}=patch
  if(!f.some(x=>x!==0))return
  const [a,b,c]=body.origin.map((x,i)=>x-middle[i]),m=[f[3]+b*f[2]-c*f[1],f[4]+c*f[0]-a*f[2],f[5]+a*f[1]-b*f[0]],w=[0,1,2].map(r=>J[3*r]*m[0]+J[3*r+1]*m[1]+J[3*r+2]*m[2])
  for(let i=0;i<k;i++){
   const x=tieRest[3*i]-middle[0],y=tieRest[3*i+1]-middle[1],z=tieRest[3*i+2]-middle[2],p=f[0]/k+w[1]*z-w[2]*y,q=f[1]/k+w[2]*x-w[0]*z,r=f[2]/k+w[0]*y-w[1]*x
   for(let d=0;d<4;d++){
    const n=3*(tieCell[i]+(d&1)+(d>>1)*nu),share=tieWeight[4*i+d]
    loads[n]-=share*p;loads[n+1]-=share*q;loads[n+2]-=share*r
   }
  }
 }
 /** Push of the standing hairs and of their prop on the neck, beyond the one at rest, and the turning load that wound hairs pass on from one to the next. The skin sheet does not know where these take hold of the skin.
  * @returns {Float64Array} three forces and three moments about the middle of the neck [N, N mm]
  * @equation force of the spring - its force in the drawn pose - what the loc puts on top, see `lead`, + `pass` of the neck, see `tieForces` in skin.js
  * @source this file
  * @limits while a clamp or a held loc holds the neck, the push from before; skin-wound
  */
 get standing(){const {springForce,pass}=this.body;return this.clamp||this.led?this.stood:springForce.map((x,i)=>x-this.rested[i]-this.extra[i]+(i<3?0:pass[i-3]))} // not a limit: `pass` has three numbers and belongs to the three moments
 /** Lets a hand take hold of the loc, or moves the hand.
  * @param {(object|null)} leash - {local, point, length, stiffness, maxN, firm, law}: place on the loc from the middle of the neck [mm], place of the hand [mm], free length between them [mm], stiffness [N/mm], largest pull before the hand slips [N], whether the fingers hold the neck itself [none], law of its pull when it has one of its own, see `Taut` in grip.js [none]; null lets go
  * @returns {undefined} changes the leash of the neck
  * @equation see `bodyForces` in skin.js
  * @source skin.js
  * @limits none
  */
 hold(leash){
  const {body}=this,old=body.leash
  this.before=leash&&old?{point:old.point.slice(),length:old.length}:null
  body.leash=leash&&{...leash,point:leash.point.slice()}
 }
 /** Sets the spring and the drag with which the standing hairs hold the neck during the next step.
  * @param {number} dt - length of the step; 0 or Infinity = no drag [s]
  * @returns {undefined} changes the spring of the neck; a neck that a loc without a hand leads is held at its place instead; one that a held loc leads gets the stiffness of that loc on top
  * @equation force = h - S (q - b) - S T ((q - b) - r) / dt = h - S (1 + s) (q - a) with h = push of the standing hairs in the drawn pose, s = T / dt, a = b + s r / (1 + s); S = stiffness of the standing hairs, q = movement of the neck, b = that of the skin under it, r = q - b at the start of the step, T = `choices.drag`; the prop turns with the skin: its free pose = turn of the skin x free pose at rest
  * @source a spring and a dashpot side by side (established), solved for the end of the step; T is an assumption
  * @limits site-drag, site-standing, bundle-rest-lean, bundle-prop
  */
 brace(dt){
  const {bundle,body,base,sway,clamp}=this
  if(!bundle)return
  const {matrix,at,bias,prop}=body.spring,slow=dt>0&&!body.leash?.firm?choices.drag/dt:0 // not a limit: see site-drag, a neck in the fingers does not tip over
  if(clamp){matrix.fill(0);bias.fill(0);prop.stiffness=0;for(let i=0;i<6;i++)matrix[7*i]=i<3?choices.hand:choices.handTurn;at.set(clamp);return}
  bias.set(this.steady())
  for(let i=0;i<36;i++)matrix[i]=(1+slow)*bundle.standing[i]
  for(let i=0;i<6;i++)at[i]=base[i]+slow/(1+slow)*sway[i]
  // The loc pulls as it did where the neck stood at the start, and gives way from there.
  if(this.led){const {pose,stiff}=this.led;for(let r=0;r<6;r++)for(let c=0;c<6;c++){matrix[6*r+c]+=stiff[6*r+c];bias[r]+=stiff[6*r+c]*(pose[c]-at[c])}}
  const angle=hypot(base[3],base[4],base[5]),s=angle>1e-12?sin(angle/2)/angle:.5,w=cos(angle/2),x=s*base[3],y=s*base[4],z=s*base[5],[a,b,c,d]=bundle.prop.turn // not a limit: the series of the same law for a turn of no size
  prop.stiffness=bundle.prop.stiffness
  prop.turn[0]=w*a-x*b-y*c-z*d;prop.turn[1]=w*b+x*a+y*d-z*c;prop.turn[2]=w*c-x*d+y*a+z*b;prop.turn[3]=w*d+x*c-y*b+z*a
 }
 /** Remembers how far the neck has moved against the skin under it.
  * @returns {undefined} fills sway
  * @equation r = q - b, see `brace`
  * @source this file
  * @limits none
  */
 swayed(){
  const {bundle,body,base,sway,sheet,clamp}=this
  if(!bundle||clamp||this.led)return
  const {at}=body.spring,left=sheet.sprung(body)
  for(let i=0;i<6;i++)sway[i]=left[i]+at[i]-base[i]
 }
 /** Notes how far the loc has let out every hair in the balance that was found.
  * @param {(Float64Array|null)} skin - movement of the skin under every hair, 3 per hair, when it is not the present one [mm]
  * @returns {number} largest length that a hair has come out further [mm]
  * @equation see `take` in strand.js, with the distances in the present pose of skin and neck
  * @source hold.js
  * @limits hold-plastic, hold-late
  */
 slip(skin=null){
  const {bundle,sheet}=this
  if(!bundle?.hold)return 0 // not a limit: without a hold inside the loc no hair comes out of it
  sheet.turnBodies();sheet.spans(skin,sheet.tieCount)
  return bundle.take(sheet.tieExtension)
 }
 /** Movement of the skin under every hair and under every point that the first piece of the loc can press on.
  * @param {Float64Array} d - movement of all nodes, 3 per node [mm]
  * @returns {Float64Array} 3 per hair, then 3 per point of the bar [mm]
  * @equation sum of the four nodes around the pore times their shares; a pore outside the window moves with the gliding scalp
  * @source `tieForces` in skin.js
  * @limits none
  */
 skinUnder(d){
  const {tieCount,barCount,tieCell,tieWeight,tieInside,tieSlide,scalpCap}=this.sheet,all=tieCount+barCount,out=new Float64Array(3*all),row=3*this.mesh.nu
  for(let k=0,a=0;k<all;k++,a+=3){
   const c=3*tieCell[k],u=c+row,w0=tieWeight[4*k],w1=tieWeight[4*k+1],w2=tieWeight[4*k+2],w3=tieWeight[4*k+3]
   for(let i=0;i<3;i++)out[a+i]=w0*d[c+i]+w1*d[c+3+i]+w2*d[u+i]+w3*d[u+3+i]
   if(scalpCap&&!tieInside[k])for(let i=0,s=9*k;i<3;i++,s+=3)out[a+i]+=tieSlide[s]*scalpCap.turn[0]+tieSlide[s+1]*scalpCap.turn[1]+tieSlide[s+2]*scalpCap.turn[2]
  }
  return out
 }
 /** Finds the new balance of the skin while a loc in motion leads the neck.
  * @param {ArrayLike<number>} shift - movement of the neck now, see `put` [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @param {number} dt - time since the last balance [s]
  * @param {(object|null)} rod - how a loc in a hand pulls at its neck, see `follows` in index.js: {leash, load, stiff}; null for a loc that no hand holds [N, N mm, N/mm]
  * @returns {boolean} false when no balance was found and the skin stayed where it was
  * @equation as `solve`. Without a hand the neck is held at its place by a clamp of `choices.hand` and `choices.handTurn`. In a hand the neck is free: it carries `load` - `stiff` x (its movement from here) and the pull of the leash, and goes where skin, hairs, loc and hand are in balance; then `rejoin` has to be called. The standing hairs push on the skin as they last pushed on the neck
  * @source this file
  * @limits site-led, site-standing
  */
 solveLed(shift,turn,dt,rod=null){
  const {sheet,body,base,stood}=this,before=sheet.d.slice(),baseFrom=base.slice()
  stood.set(this.standing)
  this.put(shift,turn)
  const {at,map}=body.lay.read(body.turn),pose=Float64Array.of(...body.shift,...at)
  if(rod){
   const {leash,load,stiff}=rod
   this.clamp=null
   this.led={pose,stiff:againstLean(stiff,map),before,baseFrom,shift:Array.from(shift),turn:Array.from(turn),extra:this.extra.slice()}
   this.extra.fill(0);this.setLoad(load.slice(0,3),load.slice(3))
   this.hold(leash);this.before=this.reins
   return this.solve(dt)
  }
  this.clamp=pose
  const fine=this.solve(dt)
  this.laid(before,baseFrom)
  return fine
 }
 /** Notes where the skin under a led neck lay before a balance and where it lies after it.
  * @param {Float64Array} before - movement of all nodes before it, 3 per node [mm]
  * @param {Float64Array} baseFrom - movement of the patch of skin under the neck before it [mm, rad]
  * @param {(Float64Array|null)} from - result of `skinUnder` for `before` when it is known already, as in a saved case [mm]
  * @returns {undefined} fills under
  * @equation none, bookkeeping
  * @source this file
  * @limits site-led
  */
 laid(before,baseFrom,from=null){
  const {sheet,body,base}=this
  sheet.turnBodies();sheet.layBars()
  const to=this.skinUnder(sheet.d)
  this.under={pose:[...body.shift,...body.turn],before,from:from??this.skinUnder(before),to,now:to.slice(),baseFrom,baseTo:base.slice()}
 }
 /** Gives the neck back to the loc in a hand that leads it, after a balance in which it was free.
  * @returns {undefined} neck and loads are again as before that balance; skin and hairs stay in it, and the skin under the neck drifts there, see `drift`
  * @equation none, bookkeeping
  * @source this file
  * @limits site-led
  */
 rejoin(){
  const {body,led:{pose,before,baseFrom,shift,turn,extra}}=this
  this.reins=this.before;this.before=body.leash=this.led=null
  this.extra.set(extra);body.force.fill(0);body.moment.fill(0);body.borne.fill(0)
  this.put(shift,turn);this.clamp=pose
  this.laid(before,baseFrom)
 }
 /** Where the neck is, counted from where its loc rests.
  * @returns {object} {shift: movement of its middle [mm], turn: its turn, unit quaternion w, x, y, z [none]}
  * @equation shift = s - s0, turn = q q0^-1; s, q: pose since the hairs were tied; s0, q0: the one in which the loc rests, see `reseat`
  * @source geometry
  * @limits none
  */
 get neck(){
  const {body:{shift,turn},seat}=this
  return seat?{shift:Array.from(shift,(x,k)=>x-seat.shift[k]),turn:afterTurn(turn,seat.turn,-1)}:{shift:Array.from(shift),turn:Array.from(turn)}
 }
 /** Puts the neck in a pose that is counted from where its loc rests.
  * @param {ArrayLike<number>} shift - movement of its middle [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @returns {undefined} changes shift and turn of the body
  * @equation s = shift + s0, q = turn q0, see `neck`
  * @source geometry
  * @limits none
  */
 put(shift,turn){
  const {body,seat}=this
  body.shift.set(shift);body.turn.set(seat?afterTurn(turn,seat.turn):turn)
  if(seat)for(let k=0;k<3;k++)body.shift[k]+=seat.shift[k]
 }
 /** Puts neck and skin in the resting pose of a loc that was cut.
  * @returns {undefined} changes the body and what the sheet remembers as its last balance
  * @equation see `put`, without a movement
  * @source this file
  * @limits none
  */
 sit(){
  this.put([0,0,0],[1,0,0,0])
  this.sheet.turnBodies();this.sheet.keep()
 }
 /** Gives the loc a new place of rest, because a part of it was cut off. The root hairs are the same as before and carry less, so the loc rests higher and more upright. From then on every pose of the neck is counted from there.
  * @param {object} neck - how the neck has moved from the pose in which its hairs were tied to the one in which it hangs in balance again, see `balanced` in cut.js [see below]
  * @param {number[]} neck.shift - movement of its middle [mm]
  * @param {number[]} neck.turn - its turn, unit quaternion w, x, y, z [none]
  * @param {object} load - what the loc now puts on its neck at rest, about the middle of the neck there [see below]
  * @param {number[]} load.force - its weight, less what the head carries [N]
  * @param {number[]} load.moment - turning load [N mm]
  * @param {object} fresh - the place as it was before any hand or cut came, result of `snapshot` [as in `snapshot`]
  * @returns {object} the same for the loc that is left: the state to go back to when the place is put away, result of `snapshot` [as in `snapshot`]
  * @equation in the new resting pose: push of the hairs + push of the standing hairs + load + lack = 0, skin without a dent; `lack` is what the built-in solver of the bundle and skin.js do not agree on. The counterforce on the skin goes over from the old to the new one with the time `choices.drag`
  * @source the same bookkeeping as in the constructor
  * @limits site-rest, site-reseat, site-tilt, cut-skin
  */
 reseat({shift,turn},load,fresh){
  const {sheet,body,rested}=this,{cap}=sheet
  // The place as it is now. Its skin, its neck and its lost hairs stay as they are.
  const now=this.snapshot()
  this.clearLoads()
  const loads=sheet.loads.slice()
  sheet.cap=null;this.regain();this.restore(fresh)
  this.seat={shift:Float64Array.from(shift),turn:Float64Array.from(turn),back:null};this.lack.fill(0);this.extra.fill(0)
  this.sit()
  const {lay,matrix:M,bar,origin}=body
  this.seat.back=[[1,0,0],[0,1,0],[0,0,1]].map(one=>lay.load(one,[0,0,0]))
  /** Turns an arrow from the middle of the neck along with the neck.
   * @param {number[]} p - arrow in the pose in which the hairs were tied [mm]
   * @returns {number[]} the same in the new resting pose [mm]
   * @equation matrix x p
   * @source geometry
   * @limits none
   */
  const along=p=>[0,3,6].map(r=>M[r]*p[0]+M[r+1]*p[1]+M[r+2]*p[2])
  if(bar){
   // Where the loc lay in the skin before the cut it may go on lying, so that the cut itself pushes nothing away.
   const there={...bar,from:along(bar.from),to:along(bar.to)}
   sheet.restBars([{bar:there,origin:origin.map((x,k)=>x+shift[k])}])
   bar.lap=max(this.lap,there.lap)
  }
  this.setLoad(load.force,load.moment,true)
  sheet.loads.fill(0);this.brace(0);sheet.bear(body);sheet.layBars();sheet.evaluate()
  const at=3*this.mesh.count,{residual,arm}=sheet,left=this.counted(residual.subarray(at+3,at+6))
  for(let k=0;k<3;k++){this.lack[k]=-residual[at+k];this.lack[3+k]=-arm*left[k]}
  this.brace(0);sheet.evaluate();this.swayed()
  this.rested=body.springForce.slice()
  this.restLoads.fill(0);this.holdRest()
  const rest=this.snapshot()
  // What the standing hairs put on the skin stays the same, but it is counted from the new rest.
  for(let i=0;i<6;i++)now.stood[i]+=rested[i]+now.extra[i]-this.rested[i]
  now.extra.fill(0)
  sheet.cap=cap;this.restore(now)
  // So does everything else that the skin feels at this moment.
  this.clearLoads()
  this.fade={part:1,loads:loads.map((x,i)=>x-sheet.loads[i])}
  return rest
 }
 /** Ends the lead of a loc: skin and neck find their balance together again.
  * @returns {undefined} opens the clamp, changes nothing else
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 regain(){
  const {body}=this
  if(this.clamp){for(let i=0;i<6;i++)body.springForce[i]=this.stood[i]+this.rested[i]-(i<3?0:body.pass[i-3])} // not a limit: `pass` has three numbers and belongs to the three moments
  this.extra.fill(0)
  if(this.clamp)body.spring.bias.set(this.steady())
  this.clamp=this.under=null
 }
 /** Lays skin and neck back where they rest, as a start for the search for the balance of a stopped case.
  * @returns {undefined} changes the movement of the skin, of the neck and of the standing hairs; lost hairs stay lost, and what has slipped stays where it is
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 unwind(){
  const {sheet,bundle,body}=this
  sheet.unwind();this.fade=null
  if(this.seat)this.sit()
  if(bundle){this.base.fill(0);this.sway.set(this.seat?[...body.shift,...body.lay.at]:[0,0,0,0,0,0]);for(let i=0;i<6;i++)body.springForce[i]=this.rested[i]+this.extra[i]}
 }
 /** Sets the skin under a led neck to a time between the last two balances.
  * @param {number} part - 0 at the balance before, 1 at the last one [share]
  * @returns {undefined} changes under and base
  * @equation straight lines
  * @source this file
  * @limits site-led
  */
 drift(part){
  const {base,under:{from,to,now,baseFrom,baseTo}}=this
  if(part===1){now.set(to);base.set(baseTo);return}
  for(let i=0;i<now.length;i++)now[i]=from[i]+part*(to[i]-from[i])
  for(let i=0;i<6;i++)base[i]=baseFrom[i]+part*(baseTo[i]-baseFrom[i])
 }
 /** Starts a piece of time for a led neck.
  * @param {number} t - its length [s]
  * @param {ArrayLike<number>} extra - constant force and moment on the neck on top of what holds it at rest [N, N mm]
  * @returns {undefined} opens the clamp and sets spring and drag of the standing hairs
  * @equation see `brace`
  * @source this file
  * @limits site-drag
  */
 lead(t,extra){
  const {body}=this
  this.clamp=null;this.extra.set(extra);body.force.fill(0);body.moment.fill(0);body.borne.fill(0)
  this.brace(t)
 }
 /** Push of the root hairs, of the standing hairs and of the skin on a led neck in a trial pose.
  * @param {ArrayLike<number>} shift - movement of the neck [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @param {Float64Array} push - receives three forces and three moments about the middle of the neck where it then is [N, N mm]
  * @param {Float64Array} hold - receives the 6 x 6 stiffness, by rows [N/mm, N, N mm]
  * @param {boolean} careful - true lifts the part of the stiffness that can be negative [none]
  * @returns {undefined} fills push and hold; the body stands in that pose afterwards
  * @equation see `neckOver` in skin.js
  * @source skin.js
  * @limits site-led
  */
 pushOn(shift,turn,push,hold,careful=false){
  this.put(shift,turn)
  this.sheet.neckOver(this.under.now,push,hold,careful)
 }
 /** Push on a led neck that stands still.
  * @param {ArrayLike<number>} shift - movement of the neck [mm]
  * @param {ArrayLike<number>} turn - its turn, unit quaternion w, x, y, z [none]
  * @returns {Float64Array} three forces and three moments about the middle of the neck [N, N mm]
  * @equation see `pushOn`, without drag: the standing hairs have had time to follow
  * @source skin.js
  * @limits site-led
  */
 stand(shift,turn){
  const push=new Float64Array(6)
  this.lead(0,this.extra);this.pushOn(shift,turn,push,new Float64Array(36));this.swayed()
  return push
 }
 /** Looks for a balance with what is left of the rounds that one balance may take.
  * @param {number} dt - time that passes, see `solve` in skin.js [s]
  * @param {boolean} again - true finds the end of the last step once more, see `solve` in skin.js [none]
  * @returns {boolean} true when the balance was found; takes the rounds off `left`
  * @equation none, bookkeeping
  * @source this file
  * @limits site-rounds
  */
 find(dt,again=false){
  const {left}=this,{rounds}=choices,{converged,newton}=this.sheet.solve(dt,again,left<Infinity?min(rounds/2,left):rounds)
  this.left-=newton
  return converged
 }
 /** Finds the new balance after a time step.
  * @param {number} dt - time since the last step; 0 = at once, Infinity = when all has eased [s]
  * @returns {boolean} false when no balance was found and everything stayed where it was
  * @equation the way of hand and tip is cut into 1, 2, 4 ... parts until every part converges
  * @source skin.js
  * @limits site-steps, site-rounds
  */
 solve(dt){
  const {sheet,body,report,hair}=this,leash=body?.leash,tip=sheet.tip,from=this.before,tipFrom=this.tipBefore
  const start=sheet.snapshot(),held=this.bundle?.hold?.snapshot(),goal=leash?{point:leash.point.slice(),length:leash.length}:null,tipGoal=tip?Array.from(tip.point):null
  const at=hair&&body.spring.at,clampFrom=hair&&at.slice(),clampGoal=hair&&(this.goal??Array.from(at)),sway=this.sway?.slice() // not a limit: a hand that was not moved stays
  // Halving a step helps when hand or time move within it. When nothing does, it would be the same task again.
  const halves=goal&&from||tipGoal&&tipFrom||hair||dt>0&&dt<Infinity?choices.halves:0
  let fine=false
  this.left=dt<Infinity?choices.rounds:Infinity
  for(let cut=0;cut<=halves&&this.left>0;cut++){
   const parts=2**cut
   fine=true
   for(let k=1;k<=parts&&fine;k++){
    const share=k/parts
    if(goal&&from){for(let a=0;a<3;a++)leash.point[a]=from.point[a]+(goal.point[a]-from.point[a])*share;leash.length=from.length+(goal.length-from.length)*share}
    if(tipGoal&&tipFrom)for(let a=0;a<3;a++)tip.point[a]=tipFrom[a]+(tipGoal[a]-tipFrom[a])*share
    if(hair)for(let a=0;a<3;a++)at[a]=clampFrom[a]+(clampGoal[a]-clampFrom[a])*share
    this.brace(dt/parts)
    fine=this.find(dt/parts)
    // How far a loc that leads its neck lets out its hairs is noted where the loc moves, see `end` in neck.js.
    if(fine){this.swayed();if(!this.led)this.slip()}
   }
   if(fine){report.converged=true;report.parts=parts;break}
   sheet.restore(start)
   if(sway)this.sway.set(sway)
   if(held)this.bundle.ties.relax(held)
  }
  report.residualN=sheet.report.residualN;report.reason=sheet.report.reason
  if(!fine){
   this.failed++;report.converged=false
   if(goal&&from){leash.point.splice(0,3,...from.point);leash.length=from.length}
   if(tipGoal&&tipFrom)for(let a=0;a<3;a++)tip.point[a]=tipFrom[a]
   if(hair)at.set(clampFrom)
   // The pushes of the last try belong to a pose that was given up.
   if(body)sheet.evaluate()
  }
  else if(this.fade){
   this.fade.part*=exp(-dt/choices.drag)
   if(this.fade.part<1e-5)this.fade=null // not a limit: less than a hundred-thousandth of a millimetre is left of it
  }
  if(goal)this.before={point:leash.point.slice(),length:leash.length}
  this.tipBefore=tipGoal&&Array.from(tip.point)
  if(hair){
   hair.tension=this.hairPull();hair.late=0
   if(report.converged&&hair.alive&&hair.held&&hair.tension>hair.strength*(1+choices.exact))this.stopAt(start,clampFrom,clampGoal,dt)
  }
  this.follow()
  return report.converged
 }
 /** Pull of the single hair in the present balance.
  * @returns {number} sum over the parts of its patch [N]
  * @equation sum of the shares
  * @source this file
  * @limits none
  */
 hairPull(){return this.sheet.tieForce.reduce((a,b)=>a+max(0,b),0)} // not a limit: a hair can only pull, so no share is below zero
 /** Goes back to the moment within a step at which the single hair reaches what it can bear.
  * @param {object} start - state of the sheet before the step, see `snapshot` in skin.js [as in `snapshot`]
  * @param {ArrayLike} from - place of the clamp before the step, from its place at rest [mm]
  * @param {ArrayLike} goal - its place after the step [mm]
  * @param {number} dt - length of the step [s]
  * @returns {undefined} the sheet stands at that moment; tension of the hair is its pull then, and late the time of the step that is left [N, s]
  * @equation share of the step with pull(share) = strength, by closing a bracket along straight lines
  * @source root finding (established)
  * @limits site-moment, site-rounds
  */
 stopAt(start,from,goal,dt){
  const {sheet,body,hair}=this,{at}=body.spring,{strength}=hair
  let low=0,high=1,lowN=min(hair.before??0,strength),highN=hair.tension,share=1 // not a limit: a hair that was not pulled before starts at 0
  this.left=choices.rounds
  for(let k=0;k<choices.tries&&abs(hair.tension-strength)>choices.exact*strength;k++){
   // The pull rises ever faster, so the straight line is mixed with halving.
   share=low+(high-low)*(k%3===2?.5:max(.05,min(.95,(strength-lowN)/(highN-lowN)))) // not a limit: keeps the next try inside the bracket
   sheet.restore(start)
   for(let a=0;a<3;a++)at[a]=from[a]+(goal[a]-from[a])*share
   if(!this.find(dt*share)){high=share;continue}
   hair.tension=this.hairPull()
   if(hair.tension>strength){high=share;highN=hair.tension}else{low=share;lowN=hair.tension}
  }
  hair.late=dt*(1-share);hair.due=true
 }
 /** Number of root hairs that carry more than they can hold.
  * @returns {number} hairs whose tension is above their strength [none]
  * @equation none, a count
  * @source none, bookkeeping
  * @limits none
  */
 get overloaded(){
  if(!this.bundle)return 0 // not a limit: a place without root hairs has none that carry too much
  const {tension,strength,alive,count}=this.bundle
  let over=0
  for(let i=0;i<count;i++)if(alive[i]&&tension[i]>strength[i])over++
  return over
 }
 /** Lets overloaded hairs snap or come out, and finds the balance again after each group.
  * @returns {Array} events {type, hair, forceN, arcMm}, hair = place in the list of roots [none, none, N, mm]
  * @equation see `fail` in bundle.js
  * @source bundle.js
  * @limits site-batch, site-rounds
  */
 breakHairs(){
  const {bundle,sheet,hair}=this
  if(hair){
   hair.before=hair.tension
   if(!hair.alive||!hair.held||!hair.due&&hair.tension<=hair.strength)return []
   const {law,tension}=hair,out=law.hold[0]<=law.breakN[0]
   hair.alive=false
   // The rest of the step passes without the hair. When there is none left, the same end is found once more.
   this.left=choices.rounds;this.find(hair.late,!(hair.late>0));hair.tension=hair.before=hair.late=0;hair.due=false
   return [{type:out?'release':'break',hair:0,forceN:tension,arcMm:out?0:law.breakAt[0]}]
  }
  const over=this.overloaded
  if(!over)return []
  /** Finds the balance again after some hairs have gone.
   * @returns {object} {extension, enough}: distance of every hair's end from its pore then, and true when no balance was found or no round is left [mm, none]
   * @equation balance of the skin without time passing
   * @source `solve` in skin.js
   * @limits site-rounds
   */
  const resolve=()=>{
   const found=this.find(0,true)
   if(!this.led)this.slip()
   return {extension:sheet.tieExtension,enough:!found||this.left<=0}
  }
  return bundle.fail({handN:0,gripN:Infinity,extension:sheet.tieExtension,most:choices.most,perSolve:max(1,ceil(choices.batch*over)),resolve})
 }
 /** Force that the loc puts on the skin through its hairs.
  * @returns {object} {force, sumN, pullN}: total force on the skin [N], sum of all single pulls [N], size of the total [N]
  * @equation force = sum f d
  * @source bookkeeping
  * @limits none
  */
 rootForce(){
  const {tieCount:k,tieForce,tiePull}=this.sheet,force=[0,0,0]
  let sumN=0
  for(let i=0;i<k;i++){
   sumN+=max(0,tieForce[i]) // not a limit: only pulls are added up, a hair that is pressed together pushes a little
   for(let a=0;a<3;a++)force[a]+=tiePull[3*i+a]
  }
  return {force,sumN,pullN:hypot(...force)}
 }
 /** Largest movement of the skin itself, without the glide of the whole scalp.
  * @returns {number} size of the largest movement of a node [mm]
  * @equation max |e|
  * @source bookkeeping
  * @limits none
  */
 stir(){
  const {e}=this.sheet
  let most=0
  for(let a=0;a<e.length;a+=3)most=max(most,e[a]**2+e[a+1]**2+e[a+2]**2) // not a limit: the largest movement is the answer
  return sqrt(most)
 }
 /** Everything the next step depends on.
  * @returns {object} plain object of numbers and typed arrays
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 snapshot(){
  const {sheet,bundle,body,hair,before,tipBefore,goal=null,failed,under,clamp,reins,fade}=this,{leash=null,twist=null,bow=null}=body??{} // not a limit: bare skin has no neck and no hand on it
  return {failed,hand:structuredClone({leash,twist,bow,tip:sheet.tip,before,tipBefore,goal,reins}),sheet:sheet.snapshot(),bundle:bundle?.snapshot()??null,at:body?Array.from(body.spring.at):null,prop:bundle?{stiffness:body.spring.prop.stiffness,turn:Array.from(body.spring.prop.turn)}:null,base:bundle?Array.from(this.base):null,sway:bundle?Array.from(this.sway):null,springForce:body?Array.from(body.springForce):null,pass:body?Array.from(body.pass):null,force:body?body.force.slice():null,moment:body?body.moment.slice():null,steady:body?body.steady:null,
   clamp:clamp&&clamp.slice(),stood:this.stood.slice(),extra:this.extra.slice(),under:under&&{pose:under.pose.slice(),from:under.from.slice(),baseFrom:under.baseFrom.slice(),baseTo:under.baseTo.slice()},...(fade&&{fade:{part:fade.part,loads:fade.loads.slice()}}),
   hair:hair&&{alive:hair.alive,held:hair.held,contour:hair.contour,tension:hair.tension,before:hair.before}}
 }
 /** Goes back to a stored state.
  * @param {object} saved - result of `snapshot` [as in `snapshot`]
  * @returns {undefined} nothing
  * @equation none, bookkeeping
  * @source this file
  * @limits throws when the window does not fit
  */
 restore(saved){
  const {sheet,bundle,body}=this
  if(bundle){bundle.restore(saved.bundle);this.base.set(saved.base);this.sway.set(saved.sway)}
  const {leash,twist,bow,tip,before,tipBefore,goal,reins=null}=structuredClone(saved.hand) // not a limit: in a file from before locs led their necks in a hand, none did
  this.failed=saved.failed;this.before=before;this.reins=reins;this.tipBefore=tipBefore;this.goal=goal;sheet.tip=tip
  if(this.hair&&saved.hair){this.hair.alive=saved.hair.alive;this.hair.held=saved.hair.held;this.hair.tension=saved.hair.tension;this.hair.before=saved.hair.before;this.gripHair(saved.hair.contour)}
  if(body){body.spring.at.set(saved.at);body.leash=leash;body.twist=twist;body.bow=bow;for(let a=0;a<3;a++){body.force[a]=saved.force[a];body.moment[a]=saved.moment[a]}body.steady=saved.steady??false}
  sheet.restore(saved.sheet)
  if(!body)return
  // Fills the pulls of the hairs again. The push of the standing roots is the one of the last balance, not of the place that they hold on to since then.
  sheet.evaluate();body.springForce.set(saved.springForce);body.pass.set(saved.pass??[0,0,0]);sheet.report.leashN=saved.sheet.leashN;sheet.report.leashSlipMm=saved.sheet.leashSlipMm // not a limit: in a file from before hairs could wind round each other none of them does
  if(!bundle)return
  const {clamp,stood,extra,under,prop=null,fade=null}=saved,none=new Float64Array(6) // not a limit: a file from before the roots carried the weight has no prop; null means that the last cut is long ago
  this.fade=fade&&{part:fade.part,loads:Float64Array.from(fade.loads)}
  this.clamp=clamp?Float64Array.from(clamp):null;this.under=null;this.stood.set(stood??none);this.extra.set(extra??none) // not a limit: a file from before locs led their necks has none
  if(this.clamp)body.spring.bias.fill(0);else body.spring.bias.set(this.steady())
  if(prop){body.spring.prop.stiffness=prop.stiffness;body.spring.prop.turn.set(prop.turn)}
  // A file from before the root hairs carried the weight themselves: its standing hairs pushed in another way. They start from their push at rest, and the next balance finds the rest.
  else{if(this.clamp)body.spring.prop.stiffness=0;for(let i=0;i<6;i++)body.springForce[i]=this.rested[i]+this.extra[i]}
  // Still older ones counted that push as a load.
  if(!extra)this.setLoad(this.loc.load.force,this.loc.load.moment,true)
  if(!under)return
  // The points that the bar can touch were chosen in the pose of the last balance.
  const shift=body.shift.slice(),turn=body.turn.slice(),base=this.base.slice()
  body.shift.set(under.pose.slice(0,3));body.turn.set(under.pose.slice(3));this.base.set(under.baseTo)
  this.laid(null,Float64Array.from(under.baseFrom),Float64Array.from(under.from))
  body.shift.set(shift);body.turn.set(turn);this.base.set(base);sheet.turnBodies()
 }
}

/** Stiffness against lean and winding, from the stiffness against small turns in space.
 * @param {ArrayLike<number>} stiff - 6 x 6 by rows, for three shifts and a small turn about x, y and z [N/mm, N, N mm]
 * @param {ArrayLike<number>} map - how lean and winding change with a small turn in this pose, see turn.js, 3 x 3 by rows [none]
 * @returns {Float64Array} 6 x 6 by rows, for three shifts and the three numbers of turn.js [N/mm, N, N mm]
 * @equation B^T S B, B = (1, map^-1)
 * @source change of variables (established)
 * @limits without the part that comes from the change of the map itself. It only matters while the neck turns far in one balance, and the loc is worked out again right after
 */
function againstLean(stiff,map){
 const J=inverse3(map),half=new Float64Array(36),out=new Float64Array(36)
 for(let r=0;r<6;r++)for(let c=0;c<3;c++){half[6*r+c]=stiff[6*r+c];half[6*r+3+c]=stiff[6*r+3]*J[c]+stiff[6*r+4]*J[3+c]+stiff[6*r+5]*J[6+c]}
 for(let c=0;c<6;c++)for(let r=0;r<3;r++){out[6*r+c]=half[6*r+c];out[6*(3+r)+c]=J[r]*half[18+c]+J[3+r]*half[24+c]+J[6+r]*half[30+c]}
 return out
}

/** Inverse of a 3 x 3 matrix.
 * @param {ArrayLike<number>} M - nine entries by rows [unit of its own]
 * @returns {number[]} nine entries by rows [unit of 1 / M]
 * @equation adjugate / determinant
 * @source linear algebra
 * @limits for the spread of the pores: they must not lie on one line; a flat patch is fine
 */
function inverse3(M){
 const [a,b,c,d,e,f,g,h,i]=M,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,det=a*A+b*B+c*C
 return [A,c*h-b*i,b*f-c*e,B,a*i-c*g,c*d-a*f,C,b*g-a*h,a*e-b*d].map(x=>x/det)
}
