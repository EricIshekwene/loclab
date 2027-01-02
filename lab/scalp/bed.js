// What carries the locs of a head while they lie still: the skin and the locs beside and below them.
//
// A loc is heavy and soft. At rest most of its weight lies on the head and on other locs, and only the
// rest hangs on its root. How hard each of them pushes can not be seen, but it can be worked out: the shape
// at rest tells how every joint of every loc is bent, and the pushes have to be those that fit these bends.
//
// Units: mm, N, N mm.

import {choices as hanging,wavesOf} from './hang.js'
import {push} from './coupling.js'
import {choices as rods,strain} from './rods.js'

const {abs,cos,max,min,sin,sqrt}=Math

/** Numbers of this file.
 * @returns {object} {near: a place of a loc lies on something when it is closer than this [mm]; turns: how often all pushes are worked out again [none]; even: part that spreads a push over neighbouring places [ratio]; least: a push below this is left out [N]}
 * @equation none, choices
 * @source near: locs come to rest 0.1 mm apart and up to 0.3 mm from each other
 * @limits bed-fit
 */
export const choices={near:.35,turns:150,even:.002,least:1e-6}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'bed-fit',where:'layBed, choices',what:'The pushes under the locs at rest are those that fit the bends of all locs best, with the same push on both locs of a pair. What is left over counts as natural bend.',why:'Many sets of pushes fit one shape: three places in a row can carry the same weight in many ways.',effect:'The weight on head, neighbours and root is right, how it is shared between places that lie close together is a guess.',evidence:'derived'},
 {id:'bed-place',where:'Rods.carry, choices.rest of rods.js',what:'A neighbour that carries a loc at rest does so as a round, straight rod that lies where the neighbour lay: with its push at rest, with none as soon as the loc is 0.2 mm further away from it, and with up to twice as much when the loc is pressed on it. It does so without friction, and also when that neighbour has moved away.',why:'With real pushes between all locs of a pile a step for the whole head took seven times as long, and locs that stood on a knife edge fell by up to 86 mm at the first touch nearby.',effect:'A loc that is taken away from under another one does not let it sink. Lifting a loc does not feel heavier by those that lie on it until they are really lifted.',evidence:'assumption'}
]

/** Finds the pushes that carry the locs at rest.
 * @param {object} all - the locs at rest, with the weight and the stiffness for which they were laid, see `Rods` [none]
 * @returns {object} {beds: by guide, for every loc that turns on its root, {support: force at every joint, 3 numbers each [N]; rests: places where neighbours carry it, see `carry` in rods.js; skin: places where the skin does, each {p: number of the place, see `spotOf` in rods.js [none]; at: where it is [mm]; push [N]; dent: how deep the loc lies in the skin there, counted from the skin without any loc, less the dent that gives this push [mm]}}; carried: part of the weight of all locs that head and neighbours carry [share]; places: number of places that push [none]; missing: part of the bends that no push explains [share]}
 * @equation find pushes S >= 0 with the least sum over all joints of k (b(S) - n)^2, b(S) = bend that the joint would need without any load so that the loc is in balance, n = bend that it would have after resting for long: bend at rest - keep (bend at rest - bend without weight). b is linear in S, see `settle` of `Rod`. Solved place by place (coordinate descent)
 * @source non-negative least squares, Lawson and Hanson 1974, chapter 23; keep and the bends without weight as in hang.js
 * @limits bed-fit, bed-place, hang-keep, hang-waves
 */
export function layBed(all){
 const fits=new Map(all.rods.filter(rod=>rod.roots&&rod.strand._drawn).map(rod=>[rod,fitOf(rod,all.settings)])),places=[]
 for(const [rod] of fits)for(const {p,j,s,n,gap} of all.skinUnder(rod,choices.near))places.push({legs:[{rod,j,s,n}],p,gap,S:0})
 for(const {A,B,i,j,s,u,x,y,z} of all.touching(choices.near))if(fits.has(A)||fits.has(B))places.push({legs:[{rod:A,j:i,s,n:[x,y,z],on:{rod:B,j,s:u}},{rod:B,j,s:u,n:[-x,-y,-z],on:{rod:A,j:i,s}}].filter(leg=>fits.has(leg.rod)),S:0})
 for(const one of places){
  one.size=0
  for(const leg of one.legs){leg.column=answer(leg,fits.get(leg.rod));for(const v of leg.column)one.size+=v*v}
  one.size*=1+choices.even
 }
 /** What is still missing of the bends of all locs.
  * @returns {number} sum of the squares [N mm]
  * @equation sum of miss^2
  * @source this file
  * @limits none
  */
 const open=()=>[...fits.values()].reduce((sum,{miss})=>miss.reduce((t,v)=>t+v*v,sum),0),before=open()
 for(let turn=0;turn<choices.turns;turn++)for(const one of places){
  let sum=-choices.even*one.size*one.S
  for(const {rod,column} of one.legs){const {miss}=fits.get(rod);for(let k=0;k<column.length;k++)sum+=column[k]*miss[k]}
  const S=max(0,one.S+sum/one.size),more=S-one.S
  if(!more)continue
  one.S=S
  for(const {rod,column} of one.legs){const {miss}=fits.get(rod);for(let k=0;k<column.length;k++)miss[k]-=more*column[k]}
 }
 const beds=new Map([...fits.keys()].map(rod=>[rod,{support:new Float64Array(3*(rod.n+1)),rests:[],skin:[]}]))
 let weight=0,up=0,count=0
 for(const rod of beds.keys())weight+=rod.weighs[0]
 for(const {legs,p,gap,S} of places){
  if(S<choices.least)continue
  count++
  for(const {rod,j,s,n,on} of legs){
   const {support,rests,skin}=beds.get(rod)
   for(let c=0;c<3;c++){support[3*j-3+c]+=(1-s)*S*n[c];support[3*j+c]+=s*S*n[c]}
   up+=S*n[2]
   if(on){
    const at=placeOf(on),here=placeOf({rod,j,s}),a=3*on.j
    rests.push({j,s,at,way:acrossOf(wayTo(on.rod.rest.subarray(a-3,a),on.rod.rest.subarray(a,a+3)),n),wide:sqrt((here[0]-at[0])**2+(here[1]-at[1])**2+(here[2]-at[2])**2),S})
   }else skin.push({p,at:placeOf({rod,j,s}),push:n.map(v=>v*S),dent:-gap-dentFor(S,rods.skin)})
  }
 }
 return {beds:new Map([...beds].map(([rod,bed])=>[rod.strand,bed])),carried:up/weight,places:count,missing:sqrt(open()/before)}
}
/** Where a place of a loc lies at rest.
 * @param {object} place - {rod, j, s}: the loc, a piece and the share along it [none]
 * @returns {number[]} place [mm]
 * @equation straight line between the joints of the piece
 * @source geometry
 * @limits none
 */
const placeOf=({rod:{rest},j,s})=>[0,1,2].map(c=>rest[3*j-3+c]+s*(rest[3*j+c]-rest[3*j-3+c]))
/** How deep a place has to be pressed in to push back with a force.
 * @param {number} force - the push [N]
 * @param {object} law - {stiff, soft, deep}, see `push` in coupling.js [N/mm, mm, mm]
 * @returns {number} dent [mm]
 * @equation push(dent) = force, by Newton's method from a dent that is too deep
 * @source coupling.js
 * @limits none
 */
export function dentFor(force,law){
 const out=[0,0,0]
 let dent=force/law.stiff+law.soft
 for(let k=0;k<50;k++){push(dent,law,out);const step=(out[0]-force)/out[1];dent-=step;if(abs(step)<1e-12*dent)break}
 return dent
}
/** The bends of one loc that its pushes have to explain.
 * @param {object} rod - the loc at rest [none]
 * @param {object} settings - settings of the case: bend, variation [as in lab/settings.js]
 * @returns {object} {miss: what is still missing at every joint from the stem on and at the root, two numbers each, times the root of the stiffness [sqrt(N mm)]; bare: bends that the joints would need if nothing weighed anything [none]; stiff: roots of the stiffness [sqrt(N mm)]}
 * @equation miss = sqrt(k) (b(0) - n)
 * @source this file
 * @limits bed-fit
 */
function fitOf(rod,settings){
 const {n,stem,stiff,own,roots}=rod,count=n-stem+1,heavy=own.slice()
 rod.settle(0)
 const bare=own.slice(),root=Float64Array.from({length:count},(_,k)=>sqrt(k<count-1?stiff[stem+k]:roots.tip)),miss=usedTo(rod,settings)
 for(let k=0;k<count;k++){const a=k===count-1?0:3*(stem+k);for(let c=0;c<2;c++)miss[2*k+c]=root[k]*(miss[2*k+c]-heavy[a+c])}
 own.set(heavy)
 return {miss,bare,root}
}
/** How the bends of a loc change with one push.
 * @param {object} leg - where it pushes: {rod, j, s: piece and share along it [none], n: direction [none]}
 * @param {object} fit - result of `fitOf` [as named there]
 * @returns {Float64Array} change per newton of the bends that the joints need, in the order and the unit of `miss` [1/sqrt(N mm) x mm]
 * @equation b(push of 1 N, no weight) - b(no load at all)
 * @source `settle` of `Rod` in rods.js, which is linear in the loads
 * @limits none
 */
function answer({rod,j,s,n},{bare,root}){
 const {stem,own}=rod,keep=own.slice(),load=new Float64Array(3*(rod.n+1)),count=root.length,out=new Float64Array(2*count)
 for(let c=0;c<3;c++){load[3*j-3+c]+=(1-s)*n[c];load[3*j+c]+=s*n[c]}
 rod.settle(0,load)
 for(let k=0;k<count;k++){const a=k===count-1?0:3*(stem+k);for(let c=0;c<2;c++)out[2*k+c]=root[k]*(own[a+c]-bare[a+c])}
 own.set(keep)
 return out
}
/** The bends to which the joints of a loc have got used while it has been resting, seen in the directions of its resting pose.
 * @param {object} rod - the loc at rest [none]
 * @param {object} settings - settings of the case: bend, variation [as in lab/settings.js]
 * @returns {Float64Array} two numbers for every joint from the stem on, and for the root at the end [none]
 * @equation n = b - keep A^T (A b - w), b = bend at rest, w = bend without weight, A = half the sum of the turns of both pieces of the joint by the angles of `rolled`. Root: w = 0 when the stem points the way in which the generator drew it
 * @source slope of the energy of hang.js, k keep |A b - w|^2 / 2, by b
 * @limits hang-keep, hang-waves, hang-stem
 */
function usedTo(rod,settings){
 const {n,stem,pin,arm,rest,home,stance,stiff,roots,strand:{_drawn:line}}=rod,count=n-stem+1,waves=wavesOf(rod,settings),b=new Float64Array(2*count),w=new Float64Array(2*count),k=new Float64Array(count),way=wayTo(line[pin],line[stem]),x=rest.slice(),across=home.slice(),a=3*stem
 for(let i=0;i<count-1;i++){const S=strain(rest,home,stem+i);for(let c=0;c<2;c++){b[2*i+c]=S[c];w[2*i+c]=waves[3*(stem+i)+c]}k[i]=stiff[stem+i]}
 // The stem as it was drawn, and a direction across it that is carried there without a twist.
 for(let c=0;c<3;c++)x[a+c]=x[3*pin+c]+arm*way[c]
 const over=carry(home.subarray(a,a+3),stance.subarray(3,6),way)
 for(let c=0;c<3;c++)across[a+c]=over[c]
 const S=rod.rooted(x,across,stance);b[2*count-2]=-S[0];b[2*count-1]=-S[1];k[count-1]=roots.tip
 // The bends without weight were made for directions that start at the root and go along the drawn stem.
 let before=null,first=null
 for(const to of [...Array.from({length:pin},(_,j)=>wayTo(rest.subarray(3*j,3*j+3),rest.subarray(3*j+3,3*j+6))),way]){first=first?carry(first,before,to):startOf(to);before=to}
 const start=angle(over,first,way),turn=rolled(b,w,k,roots.spin,start),out=new Float64Array(2*count)
 for(let i=0;i<count;i++){
  const last=i===count-1,p=last?start:turn[i],q=last?turn[0]:turn[i+1],f=(cos(p)+cos(q))/2,g=(sin(p)+sin(q))/2,u=b[2*i],v=b[2*i+1],U=f*u+g*v-w[2*i],V=f*v-g*u-w[2*i+1],c=last?cos((p-q)/2)**2:0
  if(last){out[2*i]=-u*hanging.keep*c;out[2*i+1]=-v*hanging.keep*c}
  else{out[2*i]=u-hanging.keep*(f*U-g*V);out[2*i+1]=v-hanging.keep*(g*U+f*V)}
 }
 return out
}
/** How a loc has rolled about itself while it came to rest, so that its small natural bends and those by its weight fit each other best.
 * @param {Float64Array} b - bends at rest, two for every joint, the root last [none]
 * @param {Float64Array} w - bends without weight, in the same order [none]
 * @param {Float64Array} k - bending stiffness of every joint [N mm]
 * @param {number} spin - stiffness of the root against a turn about the stem [N mm/rad]
 * @param {number} start - angle of the directions for which w was made at the root [rad]
 * @returns {Float64Array} angle of every piece from the stem on [rad]
 * @equation least sum of k (|A b - w|^2 + twist (q - p)^2) / 2 + spin (q - start)^2 / 2, p and q = angles of the two pieces of a joint; Newton's method with the part of the second slopes that is never negative, steps of at most 0.3 rad
 * @source energy of `Hanging`: pushes at the middle line do not turn a loc about itself
 * @limits none
 */
function rolled(b,w,k,spin,start){
 const n=k.length,t=new Float64Array(n).fill(start),g=new Float64Array(n),d=new Float64Array(n),o=new Float64Array(n),{twist}=rods
 for(let turn=0;turn<200;turn++){
  g.fill(0);d.fill(0);o.fill(0)
  g[0]=spin*(t[0]-start);d[0]=spin
  for(let i=0;i<n-1;i++){
   const p=t[i],q=t[i+1],u=b[2*i],v=b[2*i+1],cp=cos(p)/2,sp=sin(p)/2,cq=cos(q)/2,sq=sin(q)/2
   const U=(cp+cq)*u+(sp+sq)*v-w[2*i],V=(cp+cq)*v-(sp+sq)*u-w[2*i+1],pu=cp*v-sp*u,pv=-cp*u-sp*v,qu=cq*v-sq*u,qv=-cq*u-sq*v
   g[i]+=k[i]*(U*pu+V*pv-twist*(q-p));g[i+1]+=k[i]*(U*qu+V*qv+twist*(q-p))
   d[i]+=k[i]*(pu*pu+pv*pv+twist);d[i+1]+=k[i]*(qu*qu+qv*qv+twist);o[i]=k[i]*(pu*qu+pv*qv-twist)
  }
  for(let i=1;i<n;i++){const f=o[i-1]/d[i-1];d[i]-=f*o[i-1];g[i]-=f*g[i-1]}
  let far=0
  for(let i=n-1;i>=0;i--){g[i]=(g[i]-(i<n-1?o[i]*g[i+1]:0))/d[i];far=max(far,abs(g[i]))}
  const part=min(1,.3/far)
  for(let i=0;i<n;i++)t[i]-=part*g[i]
  if(far<1e-9)break
 }
 return t
}
/** The direction in which a neighbour runs, square to its push. Where two locs touch at a joint, the piece itself is not square to it, and a rod along the piece would push in another direction.
 * @param {number[]} t - direction of its piece [none]
 * @param {number[]} n - direction of the push [none]
 * @returns {number[]} direction square to n [none]
 * @equation (t - (t.n) n) / |t - (t.n) n|; any direction square to n when a loc touches the very end of another
 * @source geometry
 * @limits none
 */
function acrossOf(t,n){
 const lean=t[0]*n[0]+t[1]*n[1]+t[2]*n[2],out=t.map((v,c)=>v-lean*n[c]),size=sqrt(out[0]**2+out[1]**2+out[2]**2)
 return size>.01?out.map(v=>v/size):startOf(n)
}
/** Direction from one place to another.
 * @param {ArrayLike<number>} a - the first place [mm]
 * @param {ArrayLike<number>} b - the second place [mm]
 * @returns {number[]} direction [none]
 * @equation (b - a) / |b - a|
 * @source geometry
 * @limits none
 */
function wayTo(a,b){const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],size=sqrt(d[0]**2+d[1]**2+d[2]**2);return d.map(v=>v/size)}
/** The direction across its first piece with which a loc begins.
 * @param {number[]} t - direction of the piece [none]
 * @returns {number[]} direction square to it [none]
 * @equation side to side, or front to back for a piece that runs from side to side, without its part along the piece
 * @source `frame` of `Rod` in rods.js
 * @limits none
 */
function startOf(t){
 const side=abs(t[0])<.8?[1,0,0]:[0,1,0],lean=side[0]*t[0]+side[1]*t[1],out=side.map((v,c)=>v-lean*t[c]),size=sqrt(out[0]**2+out[1]**2+out[2]**2)
 return out.map(v=>v/size)
}
/** Carries a direction round a bend without turning it about the piece.
 * @param {number[]} e - direction across the piece before [none]
 * @param {number[]} t - direction of that piece [none]
 * @param {number[]} q - direction of the piece behind the bend [none]
 * @returns {number[]} direction across that one [none]
 * @equation e - (e.q) / (1 + t.q) (t + q)
 * @source the smallest turn from t to q (Rodrigues)
 * @limits not for a piece that runs straight back
 */
function carry(e,t,q){
 const part=(e[0]*q[0]+e[1]*q[1]+e[2]*q[2])/(1+t[0]*q[0]+t[1]*q[1]+t[2]*q[2])
 return e.map((v,c)=>v-part*(t[c]+q[c]))
}
/** Angle from one direction to another, seen along a third one.
 * @param {number[]} a - first direction [none]
 * @param {number[]} b - second direction, both square to t [none]
 * @param {number[]} t - the third one [none]
 * @returns {number} angle [rad]
 * @equation atan2(t . (a x b), a . b)
 * @source geometry
 * @limits none
 */
const angle=(a,b,t)=>Math.atan2(t[0]*(a[1]*b[2]-a[2]*b[1])+t[1]*(a[2]*b[0]-a[0]*b[2])+t[2]*(a[0]*b[1]-a[1]*b[0]),a[0]*b[0]+a[1]*b[1]+a[2]*b[2])
