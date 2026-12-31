// One place of the scalp at work: a window of skin, the neck of a loc above it and
// all hairs in between. Skin, neck and hairs find their balance together, so a pull
// on the loc is felt by every root and every root lifts its own bit of skin.
//
// The pose at rest is a balance already: the loc has hung there for days. So all
// movement is counted from it, and only changes of the load move anything.
import {createBundle} from './bundle.js'
import {SkinSheet,makeWindow} from './skin.js'
import {hairLaw,makeTies} from './strand.js'

const {abs,ceil,hypot,max,min,sqrt}=Math

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {halves: how often a step may be cut in two [none]; batch: share of the overloaded hairs that fail before the balance is found again [share]; most: failures in one step [none]; hand: stiffness of a tool that holds one hair [N/mm]; handTurn: the same against turning [N mm/rad]; bar: push per area and squash of a loc that lies on the skin [N/mm3]; spread: distance over which the pull of one hair reaches the skin [mm]; test: pull with which the give of the skin under one hair is read [N]; exact: how closely the pull is brought to the moment when a hair gives [share]; tries: balances that this may take [none]; drag: time in which a neck without a pull comes to rest on its standing hairs [s]}
 * @equation none, choices
 * @source spread: 09-B04 and the tent of one hair, see `site-one-hair`; drag: see `site-drag`
 * @limits site-steps, site-batch, site-one-hair, site-moment, site-drag
 */
export const choices={halves:4,batch:.125,most:200,hand:50,handTurn:5000,spread:2.6,test:.02,bar:.2,exact:.002,tries:12,drag:.1}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'site-window',where:'Site.constructor',what:'Skin, hairs and neck are solved in a window of about 110 mm around the loc. At its edge the skin only glides with the whole scalp.',why:'The whole head at 1.4 mm would need 30 times as many unknowns.',effect:'At 15 N the lift at the edge would be below 1 % of the lift in the middle.',evidence:'derived'},
 {id:'site-steps',where:'Site.solve',what:'When a step finds no balance, it is cut into 2, 4, 8 and at most 16 parts. If that fails too, the scalp stays where it was and `failed` counts it.',why:'A hand can jump further than a real hand moves in a thirtieth of a second.',effect:'A failed step is shown as a pause of the scalp, never as a made-up shape.',evidence:'derived'},
 {id:'site-batch',where:'Site.breakHairs',what:'When many hairs are overloaded at once, an eighth of them fails before the balance is found again, and at most 200 fail in one step of 1/30 s.',why:'Every failure needs a new balance of the skin.',effect:'With fewer than nine overloaded hairs the order is exact. In a violent pull it is not.',evidence:'derived'},
 {id:'site-standing',where:'Site.solve, Site.follow',what:'The bending stiffness of the root hairs holds the neck against the skin as it was one step ago.',why:'The skin solver does not know this stiffness.',effect:'A delay of 1/30 s for forces under about 0.1 N.',evidence:'derived'},
 {id:'site-drag',where:'Site.brace',what:'The root hairs under a loc slow it down when it tips over: without a pull its neck comes to rest within about 0.1 s.',why:'Some hundred curled hairs rub on each other when they bend. How much was never measured for a loc.',effect:'A loc that is let go tips a few hundredths of a second later. Under a pull of the hand (more than about 0.1 N) it makes no difference.',evidence:'assumption'},
 {id:'site-rest',where:'Site.constructor',what:'The drawn pose is taken as the balance of skin, hairs and neck. The pull of the hairs at rest is held by a constant counterforce on the skin.',why:'The skin has settled under this load for days.',effect:'The dent or lift under a resting loc, about 0.02 mm, is not shown.',evidence:'assumption'},
 {id:'site-hand-hair',where:'Site.tieHair, Site.moveHair',what:'The hand holds a single hair like a stiff clamp: it never slips.',why:'Tweezers and lab clamps do not slip. The grip of two fingers on one hair was not found as a number.',effect:'With bare fingers many hairs would slip out of the hand before the root lets go.',evidence:'assumption'},
 {id:'site-bar',where:'Site.constructor',what:'A loc that is pressed on the skin gives way by 1 mm under 0.2 N per mm2.',why:'Nobody has squeezed a loc in a test.',effect:'It spreads the push of the loc. The loc sinks into itself by about 0.1 mm at 1 N.',evidence:'assumption'},
 {id:'site-one-hair',where:'hairTies, choices',what:'The pull of a single hair reaches the skin spread over about 2.6 mm to each side.',why:'The skin sheet has no bending stiffness. Under one hair it would form a sharp tip that depends on the size of the cells.',effect:'With this width a pull of 0.02 N lifts the skin by about the 0.24 mm that were measured. The shape of the small tent is not measured.',evidence:'assumption'},
 {id:'site-moment',where:'Site.stopAt',what:'The moment at which a single hair snaps or comes out is searched within the step, in at most 12 balances, until its pull is within 0.2 % of what it can bear.',why:'A hand moves up to a millimetre between two balances, and the pull would shoot past the limit.',effect:'If 12 balances are not enough, the closest one counts and the event tells the pull that was really there.',evidence:'derived'},
 {id:'site-hair-give',where:'Site.giveAt',what:'How much the skin sheet rises under one hair is measured once per window, for the first hair that is pulled there, on skin at rest.',why:'It takes a balance of its own, and it changes little within a window.',effect:'For hairs up to 14 mm away the small tent can be off by the change of the skin over that distance, a few hundredths of a millimetre.',evidence:'derived'}
]

/** Splits the pull of one hair over a small round patch of skin.
 * @param {number[]} uv - place of the pore [rad]
 * @param {Function} surface - surface(u, v, out) [mm]
 * @param {number} spread - scale of the patch [mm]
 * @returns {object} {uv: 2 per part [rad], local: 3 per part, place of the part measured from the pore [mm], share: 1 per part, sum 1 [share]}
 * @equation share ~ exp(-r^2 / (2 (spread/2)^2)) on three rings of 0, 6 and 12 places
 * @source choice, see limits
 * @limits site-one-hair
 */
export function hairTies(uv,surface,spread=choices.spread){
 const p=[0,0,0],q=[0,0,0],r=[0,0,0],e=1e-3,list=[]
 surface(uv[0],uv[1],p);surface(uv[0]+e,uv[1],q);surface(uv[0],uv[1]+e,r)
 const across=hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])/e,along=hypot(r[0]-p[0],r[1]-p[1],r[2]-p[2])/e
 for(const [ring,count] of [[0,1],[.5,6],[1,12]])for(let k=0;k<count;k++){
  const angle=2*Math.PI*(k+.5*ring)/count
  list.push({u:uv[0]+spread*ring*Math.cos(angle)/across,v:uv[1]+spread*ring*Math.sin(angle)/along,share:Math.exp(-2*ring*ring)*(ring?ring:.25)/count})
 }
 const sum=list.reduce((a,b)=>a+b.share,0),local=[]
 for(const {u,v} of list){surface(u,v,q);local.push(q[0]-p[0],q[1]-p[1],q[2]-p[2])}
 return {uv:list.flatMap(({u,v})=>[u,v]),local,share:list.map(x=>x.share/sum)}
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
  * @param {(object|null)} options.loc - {roots, neck, load, bar}: hairs of the loc, middle of its neck [mm], resting load {force, moment} on the neck [N, N mm], stiff first piece of the loc {from, to, radius} measured from the neck [mm]; null for bare skin
  * @param {(object|null)} options.hair - one single hair instead of a loc, see `tieHair`; null for none
  * @returns {Site} the place at rest
  * @equation none, it puts the parts together
  * @source skin.js, bundle.js
  * @limits site-window, site-rest
  */
 constructor({surface,tissueAt,slideTaper,settings,cap=null,center,middle,reach,loc=null,hair=null}){
  this.settings=settings;this.surface=surface;this.center=center
  this.mesh=makeWindow({surface,tissueAt,slideTaper,center,settings,middle,reach})
  this.sheet=new SkinSheet(this.mesh,settings);this.sheet.cap=cap
  this.loc=loc;this.bundle=null;this.body=null;this.hair=null;this.goal=null;this.give=null;this.failed=0
  this.report={converged:true,parts:1,residualN:0,reason:''}
  this.restLoads=new Float64Array(3*this.mesh.count)
  this.patch=null;this.before=null;this.tipBefore=null
  if(hair)this.tieHair(hair)
  if(!loc)return
  const {roots,neck,load,bar=null}=loc,count=roots.contour.length,local=new Float64Array(3*count),u=new Float64Array(count),v=new Float64Array(count)
  for(let i=0;i<count;i++){u[i]=roots.uv[2*i];v[i]=roots.uv[2*i+1];for(let a=0;a<3;a++)local[3*i+a]=roots.end[3*i+a]-neck[a]}
  this.bundle=createBundle({records:{...roots,u,v,position:roots.pore},anchors:{point:local,origin:neck},contour:roots.contour,generation:roots.generation??null,settings,weight:load})
  this.body=this.sheet.setBodies([{origin:neck,bar:bar&&{...bar,stiffness:choices.bar}}])[0];this.sheet.restBars()
  this.sheet.setTies({uv:roots.uv,body:new Int32Array(count),local,law:(x,f,k)=>this.bundle.law(x,f,k,{push:true})})
  this.body.spring={matrix:Float64Array.from(this.bundle.standing),at:new Float64Array(6)}
  this.base=new Float64Array(6);this.sway=new Float64Array(6)
  this.setLoad(load.force,load.moment)
  this.holdRest()
  this.gauge()
 }
 /** Ties one single hair that a hand holds at its other end. A hair that was tied before is let go.
  * @param {object} hair - {uv, end, contour, wide, thin, holdFactor, phase, weak, generation}: place of the pore [rad], place of the grip when the hand takes hold [mm], hair length between them [mm], and the numbers of its root [um, none]
  * @returns {undefined} sets hair and body
  * @equation every part of the patch pulls with its share of the one hair law, along the hair
  * @source strand.js
  * @limits site-one-hair, site-hand-hair, site-hair-give
  */
 tieHair(hair){
  const {uv,end,contour}=hair,{sheet,settings}=this,ties=hairTies(uv,this.surface),n=ties.share.length,records={u:[uv[0]],v:[uv[1]]}
  for(const key of ['wide','thin','holdFactor','phase','weak'])records[key]=Float64Array.of(hair[key])
  const law=hairLaw(records,settings,{contour:Float64Array.of(contour),generation:Float64Array.of(hair.generation??0)}) // not a limit: without growth cycles every hair is the first of its pore
  const give=this.give??=this.giveAt(ties)
  this.hair={...hair,ties,law,give,alive:true,held:true,due:false,tension:0,before:0,late:0,strength:min(law.hold[0],law.breakN[0]),chain:null}
  this.gripHair(contour);this.goal=null
  this.body=sheet.setBodies([{origin:end}])[0]
  const one=[new Float64Array(1),new Float64Array(1),new Float64Array(1)]
  sheet.setTies({uv:ties.uv,body:new Int32Array(n),local:ties.local,law:(x,f,k)=>{
   const {chain,alive,held}=this.hair
   for(let i=0;i<n;i++){
    one[0][0]=x[i];one[1][0]=one[2][0]=0
    if(alive&&held)chain.at(one[0],one[1],one[2])
    f[i]=one[1][0]*ties.share[i];k[i]=one[2][0]*ties.share[i]
   }
  }})
  const S=new Float64Array(36);for(let i=0;i<6;i++)S[7*i]=i<3?choices.hand:choices.handTurn
  this.body.spring={matrix:S,at:new Float64Array(6)}
 }
 /** How much the skin sheet itself rises under the pull of one hair. That part must not be counted a second time in the small tent of the hair.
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
  const {sheet}=this,{tieCount,tieGap,tieExtension,tieForce,tieWeight,tieCell,tieInside}=sheet,nu=this.mesh.nu
  sheet.evaluate()
  for(let k=0;k<tieCount;k++){
   if(!tieInside[k]||!tieExtension[k])continue
   const f=tieForce[k]/tieExtension[k]
   for(let c=0;c<4;c++){
    const n=3*(tieCell[k]+(c&1)+(c>>1)*nu),w=tieWeight[4*k+c]*f
    for(let a=0;a<3;a++)this.restLoads[n+a]-=w*tieGap[3*k+a]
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
  * @param {number[]} force - weight, swing and support, all together [N]
  * @param {number[]} moment - turning load about the middle of the neck [N mm]
  * @returns {undefined} changes the load of the neck
  * @equation load + constant push that held the rest of the weight in the drawn pose
  * @source bundle.js, `support`
  * @limits bundle-rest-support
  */
 setLoad(force,moment){
  const {support}=this.bundle
  for(let a=0;a<3;a++){this.body.force[a]=force[a]+support[a];this.body.moment[a]=moment[a]+support[3+a]}
 }
 /** Starts a new list of loads on the skin, with the counterforce of the rest pose in it.
  * @returns {undefined} fills the loads of the sheet
  * @equation loads = rest counterforce - force F and moment M of the standing roots on the neck; pore i gets -(F/k + (I^-1 M') x r), M' = M + arm x F about the middle of the pores
  * @source Newton's third law
  * @limits site-standing
  */
 clearLoads(){
  const {sheet,body,patch}=this
  sheet.loads.set(this.restLoads)
  if(!body||!patch)return
  const {tieCount:k,tieCell,tieWeight,tieRest,loads}=sheet,nu=this.mesh.nu,f=body.springForce,{middle,inverse:J}=patch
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
 /** Lets a hand take hold of the loc, or moves the hand.
  * @param {(object|null)} leash - {local, point, length, stiffness, maxN}: place on the loc from the middle of the neck [mm], place of the hand [mm], free length between them [mm], stiffness [N/mm], largest pull before the hand slips [N]; null lets go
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
  * @returns {undefined} changes the spring of the neck
  * @equation force = -S (q - b) - S T ((q - b) - r) / dt = -S (1 + s) (q - a) with s = T / dt, a = b + s r / (1 + s); S = stiffness of the standing hairs, q = movement of the neck, b = that of the skin under it, r = q - b at the start of the step, T = `choices.drag`
  * @source a spring and a dashpot side by side (established), solved for the end of the step; T is an assumption
  * @limits site-drag, site-standing
  */
 brace(dt){
  const {bundle,body,base,sway}=this
  if(!bundle)return
  const {matrix,at}=body.spring,slow=dt>0?choices.drag/dt:0
  for(let i=0;i<36;i++)matrix[i]=(1+slow)*bundle.standing[i]
  for(let i=0;i<6;i++)at[i]=base[i]+slow/(1+slow)*sway[i]
 }
 /** Remembers how far the neck has moved against the skin under it.
  * @returns {undefined} fills sway
  * @equation r = q - b, see `brace`
  * @source this file
  * @limits none
  */
 swayed(){
  const {bundle,body,base,sway,sheet}=this
  if(!bundle)return
  const {at}=body.spring,left=sheet.sprung(body)
  for(let i=0;i<6;i++)sway[i]=left[i]+at[i]-base[i]
 }
 /** Finds the new balance after a time step.
  * @param {number} dt - time since the last step; 0 = at once [s]
  * @returns {boolean} false when no balance was found and everything stayed where it was
  * @equation the way of hand and tip is cut into 1, 2, 4 ... parts until every part converges
  * @source skin.js
  * @limits site-steps
  */
 solve(dt){
  const {sheet,body,report,hair}=this,leash=body?.leash,tip=sheet.tip,from=this.before,tipFrom=this.tipBefore
  const start=sheet.snapshot(),goal=leash?{point:leash.point.slice(),length:leash.length}:null,tipGoal=tip?Array.from(tip.point):null
  const at=hair&&body.spring.at,clampFrom=hair&&at.slice(),clampGoal=hair&&(this.goal??Array.from(at)),sway=this.sway?.slice() // not a limit: a hand that was not moved stays
  // Halving a step helps when hand or time move within it. When nothing does, it would be the same task again.
  const halves=goal&&from||tipGoal&&tipFrom||hair||dt>0?choices.halves:0
  let cut=0
  for(;cut<=halves;cut++){
   const parts=2**cut
   let fine=true
   for(let k=1;k<=parts&&fine;k++){
    const share=k/parts
    if(goal&&from){for(let a=0;a<3;a++)leash.point[a]=from.point[a]+(goal.point[a]-from.point[a])*share;leash.length=from.length+(goal.length-from.length)*share}
    if(tipGoal&&tipFrom)for(let a=0;a<3;a++)tip.point[a]=tipFrom[a]+(tipGoal[a]-tipFrom[a])*share
    if(hair)for(let a=0;a<3;a++)at[a]=clampFrom[a]+(clampGoal[a]-clampFrom[a])*share
    this.brace(dt/parts)
    fine=sheet.solve(dt/parts).converged
    if(fine)this.swayed()
   }
   if(fine){report.converged=true;report.parts=parts;break}
   sheet.restore(start)
   if(sway)this.sway.set(sway)
  }
  report.residualN=sheet.report.residualN;report.reason=sheet.report.reason
  if(cut>halves){
   this.failed++;report.converged=false
   if(goal&&from){leash.point.splice(0,3,...from.point);leash.length=from.length}
   if(tipGoal&&tipFrom)for(let a=0;a<3;a++)tip.point[a]=tipFrom[a]
   if(hair)at.set(clampFrom)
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
 hairPull(){return this.sheet.tieForce.reduce((a,b)=>a+max(0,b),0)}
 /** Goes back to the moment within a step at which the single hair reaches what it can bear.
  * @param {object} start - state of the sheet before the step, see `snapshot` in skin.js
  * @param {ArrayLike} from - place of the clamp before the step, from its place at rest [mm]
  * @param {ArrayLike} goal - its place after the step [mm]
  * @param {number} dt - length of the step [s]
  * @returns {undefined} the sheet stands at that moment; tension of the hair is its pull then, and late the time of the step that is left [N, s]
  * @equation share of the step with pull(share) = strength, by closing a bracket along straight lines
  * @source root finding (established)
  * @limits site-moment
  */
 stopAt(start,from,goal,dt){
  const {sheet,body,hair}=this,{at}=body.spring,{strength}=hair
  let low=0,high=1,lowN=min(hair.before??0,strength),highN=hair.tension,share=1 // not a limit: a hair that was not pulled before starts at 0
  for(let k=0;k<choices.tries&&abs(hair.tension-strength)>choices.exact*strength;k++){
   // The pull rises ever faster, so the straight line is mixed with halving.
   share=low+(high-low)*(k%3===2?.5:max(.05,min(.95,(strength-lowN)/(highN-lowN)))) // not a limit: keeps the next try inside the bracket
   sheet.restore(start)
   for(let a=0;a<3;a++)at[a]=from[a]+(goal[a]-from[a])*share
   if(!sheet.solve(dt*share).converged){high=share;continue}
   hair.tension=this.hairPull()
   if(hair.tension>strength){high=share;highN=hair.tension}else{low=share;lowN=hair.tension}
  }
  hair.late=dt*(1-share);hair.due=true
 }
 /** Lets overloaded hairs snap or come out, and finds the balance again after each group.
  * @returns {Array} events {type, hair, forceN, arcMm}, hair = place in the list of roots [none, none, N, mm]
  * @equation see `fail` in bundle.js
  * @source bundle.js
  * @limits site-batch
  */
 breakHairs(){
  const {bundle,sheet,hair}=this
  if(hair){
   hair.before=hair.tension
   if(!hair.alive||!hair.held||!hair.due&&hair.tension<=hair.strength)return []
   const {law,tension}=hair,out=law.hold[0]<=law.breakN[0]
   hair.alive=false
   // The rest of the step passes without the hair.
   sheet.solve(hair.late);hair.tension=hair.before=hair.late=0;hair.due=false
   return [{type:out?'release':'break',hair:0,forceN:tension,arcMm:out?0:law.breakAt[0]}]
  }
  if(!bundle)return []
  const {tension,strength,alive,count}=bundle
  let over=0
  for(let i=0;i<count;i++)if(alive[i]&&tension[i]>strength[i])over++
  if(!over)return []
  return bundle.fail({handN:0,gripN:Infinity,extension:sheet.tieExtension,most:choices.most,perSolve:max(1,ceil(choices.batch*over)),resolve:()=>{
   this.sheet.solve(0)
   return {extension:sheet.tieExtension}
  }})
 }
 /** Force that the loc puts on the skin through its hairs.
  * @returns {object} {force, sumN, pullN}: total force on the skin [N], sum of all single pulls [N], size of the total [N]
  * @equation force = sum f d
  * @source bookkeeping
  * @limits none
  */
 rootForce(){
  const {tieCount:k,tieForce,tieExtension,tieGap}=this.sheet,force=[0,0,0]
  let sumN=0
  for(let i=0;i<k;i++){
   const f=tieForce[i]
   if(!f||!tieExtension[i])continue
   sumN+=max(0,f)
   for(let a=0;a<3;a++)force[a]+=f*tieGap[3*i+a]/tieExtension[i]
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
  for(let a=0;a<e.length;a+=3)most=max(most,e[a]**2+e[a+1]**2+e[a+2]**2)
  return sqrt(most)
 }
 /** Everything the next step depends on.
  * @returns {object} plain object of numbers and typed arrays
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 snapshot(){
  const {sheet,bundle,body,hair,before,tipBefore,goal=null,failed}=this,{leash=null,twist=null,bow=null}=body??{} // not a limit: bare skin has no neck and no hand on it
  return {failed,hand:structuredClone({leash,twist,bow,tip:sheet.tip,before,tipBefore,goal}),sheet:sheet.snapshot(),bundle:bundle?.snapshot()??null,at:body?Array.from(body.spring.at):null,base:bundle?Array.from(this.base):null,sway:bundle?Array.from(this.sway):null,springForce:body?Array.from(body.springForce):null,force:body?body.force.slice():null,moment:body?body.moment.slice():null,
   hair:hair&&{alive:hair.alive,held:hair.held,contour:hair.contour,tension:hair.tension,before:hair.before}}
 }
 /** Goes back to a stored state.
  * @param {object} saved - result of `snapshot`
  * @returns {undefined} nothing
  * @equation none, bookkeeping
  * @source this file
  * @limits throws when the window does not fit
  */
 restore(saved){
  const {sheet,bundle,body}=this
  if(bundle){bundle.restore(saved.bundle);this.base.set(saved.base);this.sway.set(saved.sway)}
  const {leash,twist,bow,tip,before,tipBefore,goal}=structuredClone(saved.hand)
  this.failed=saved.failed;this.before=before;this.tipBefore=tipBefore;this.goal=goal;sheet.tip=tip
  if(this.hair&&saved.hair){this.hair.alive=saved.hair.alive;this.hair.held=saved.hair.held;this.hair.tension=saved.hair.tension;this.hair.before=saved.hair.before;this.gripHair(saved.hair.contour)}
  if(body){body.spring.at.set(saved.at);body.leash=leash;body.twist=twist;body.bow=bow;for(let a=0;a<3;a++){body.force[a]=saved.force[a];body.moment[a]=saved.moment[a]}}
  sheet.restore(saved.sheet)
  if(!body)return
  // Fills the pulls of the hairs again. The push of the standing roots is the one of the last balance, not of the place that they hold on to since then.
  sheet.evaluate();body.springForce.set(saved.springForce);sheet.report.leashN=saved.sheet.leashN;sheet.report.leashSlipMm=saved.sheet.leashSlipMm
 }
}

/** Inverse of a symmetric 3 x 3 matrix.
 * @param {Float64Array} M - nine entries by rows [mm2]
 * @returns {number[]} nine entries by rows [1/mm2]
 * @equation adjugate / determinant
 * @source linear algebra
 * @limits the points must not lie on one line; a flat patch is fine
 */
function inverse3(M){
 const [a,b,c,d,e,f,g,h,i]=M,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,det=a*A+b*B+c*C
 return [A,c*h-b*i,b*f-c*e,B,a*i-c*g,c*d-a*f,C,b*g-a*h,a*e-b*d].map(x=>x/det)
}
