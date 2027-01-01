// Locs that touch each other, solved together.
//
// Every loc is a row of equations of its own (rods.js). Where two locs touch, each of them
// moves the other. Solved one after the other, every loc would be a wall for its neighbour,
// and two locs that hang side by side would hold each other back.
//
// Here the forces between the locs are the unknowns. Every loc says how far its touching
// places give way when one of them is pushed (`Rod.give`). This file then finds the forces with
// which all touching places of a group are in balance: push for the dent, friction for the way
// along the surface, and springs for locs that have grown together. The group may be two locs or
// thirty. Its small system of equations has three unknowns per touching place.
//
// Lengths in mm, forces in N.

const {abs,log1p,max,min,sqrt}=Math

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {rounds: how often the forces are improved [none]; again: rounds in which the friction follows the push [none]; close: places that move less than this in a round are done [mm]; least: shortest part of an improvement that is tried [share]}
 * @equation none, choices
 * @source this file
 * @limits couple-rounds
 */
export const choices={rounds:30,again:15,close:1e-4,least:1/256}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'couple-rounds',where:'balance, choices',what:'The forces between locs that touch are improved up to 30 times, until no touching place moves by more than 0.0001 mm. An improvement that would cost energy is shortened, down to 1/256. After fifteen times the friction stays at the size that belongs to the push of that moment.',why:'Push and friction are no straight lines, so the forces have to be found in steps.',effect:'None so far: of 6,114 groups in a hard pull on the full head the middle one needed 3 times and the slowest 18. What is left goes into the next round of `Rods.piece`.',evidence:'derived'},
 {id:'couple-straight',where:'balance, Rod.give',what:'While the forces between the locs are worked out, every loc gives way like a spring around its present shape, and every contact keeps its place and its direction.',why:'So the forces need only a small system of equations.',effect:'The shape is worked out again with the new forces in the next round of `Rods.piece`, up to 8 times, until nothing moves by more than 0.002 mm.',evidence:'derived'},
]

/** How hard a dented surface pushes back.
 * @param {number} dent - how deep two surfaces are in each other [mm]
 * @param {object} law - `skin` or `locs` in `choices` of rods.js
 * @param {number} law.stiff - stiffness k of the pressed surface [N/mm]
 * @param {number} law.soft - dent w up to which it starts gently [mm]
 * @param {number} law.deep - dent D at which it has become twice as firm [mm]
 * @param {number[]} out - receives push, its slope and the energy that the dent holds [N, N/mm, N mm]
 * @returns {undefined} fills out
 * @equation push = k (d^2 / 2w up to d = w, then d - w/2) (1 + (d/D)^2); the energy is its integral from 0 to d
 * @source springs that start gently, because loose hair and felt give way easily at first and firmly when squeezed; numbers in `choices` of rods.js
 * @limits rod-touch
 */
export function push(dent,{stiff,soft,deep},out){
 const d=dent*dent,w=soft*soft,D=deep*deep,gentle=dent<soft,base=gentle?d/(2*soft):dent-soft/2,slope=gentle?dent/soft:1,more=1+d/D
 out[0]=stiff*base*more;out[1]=stiff*(slope*more+2*base*dent/D)
 out[2]=stiff*(gentle?d*dent*(1/6+d/(10*D))/soft:w*(1/6+w/(10*D))+(d-w)/2-soft/2*(dent-soft)+(d*d-w*w)/(4*D)-soft/6*(d*dent-w*soft)/D)
}

// Work space of `balance`: it grows with the largest group and is used again.
let room=0,space=null
/** Work space for a group.
 * @param {number} places - number of touching places [none]
 * @returns {object} lists of numbers, large enough: forces f and next, ways y and then, roots of the stiffness R (9 per place), equations S, right side g, press per place
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
function spaceFor(places){
 if(places>room){
  room=max(16,2*places) // not a limit: it only grows
  const [f,next,y,then,step,g]=Array.from({length:6},()=>new Float64Array(3*room))
  space={f,next,y,then,step,g,R:new Float64Array(9*room),press:new Float64Array(room),live:new Int32Array(room),S:new Float64Array(9*room*room)}
 }
 return space
}

// Force on a place, square root of its stiffness (3 x 3, symmetric), what `balance` needs for the right side.
const F=[0,0,0],root=new Float64Array(9),lead=[0,0,0],pushed=[0,0,0]
/** What two locs do to each other at one touching place.
 * @param {object} one - the place [as in `balance`]
 * @param {Float64Array} y - how far all places have moved against each other since the equations were written, 3 per place [mm]
 * @param {number} q - 3 x number of the place [none]
 * @param {object} law - stiffness and friction [as in `balance`]
 * @param {number} press - push from which the friction comes; no number for the push of now [N]
 * @param {Float64Array} f - forces that the places had so far, 3 per place [N]
 * @returns {number} push from which the friction came, 0 when they do not touch or when a spring holds them; fills F: force on the first loc [N], root: square root of the stiffness [sqrt(N/mm)], lead: force divided by that root [sqrt(N mm)]
 * @equation touching: F = N n - mu N u / (|u| + slip), N = `push`(need - n.(at + y)), u = part of (way + y) along the surface; stiffness N' n n^T + (mu N (1 - n n^T) + (g e^T + e g^T) / 2) / (|u| + slip), e = u / |u|, g = friction so far. Grown together: F = - k (at + y - ref), stiffness k
 * @source Coulomb friction, smoothed as in `rub` of rods.js. Its slope jumps where a slide stops, and plain Newton steps would run to and fro there; written with the friction so far they do not (Chan, Golub and Mulet 1999, primal-dual method for total variation)
 * @limits rod-slip, rod-links
 */
function actAt(one,y,q,law,press,f){
 const {at,way,x,y:v,z,stiff}=one,a=y[q],b=y[q+1],c=y[q+2]
 root.fill(0)
 if(stiff){
  const s=sqrt(stiff),{ref}=one
  F[0]=-stiff*(at[0]+a-ref[0]);F[1]=-stiff*(at[1]+b-ref[1]);F[2]=-stiff*(at[2]+c-ref[2])
  root[0]=root[4]=root[8]=s
  for(let k=0;k<3;k++)lead[k]=F[k]/s
  return 0 // not a limit: a spring has no friction
 }
 const dent=one.need-x*(at[0]+a)-v*(at[1]+b)-z*(at[2]+c)
 if(!(dent>0)){F[0]=F[1]=F[2]=lead[0]=lead[1]=lead[2]=0;return 0} // not a limit: they do not touch
 push(dent,law.locs,pushed)
 const [N,firm]=pushed,p=way[0]+a,r=way[1]+b,s=way[2]+c,along=p*x+r*v+s*z,u=p-along*x,w=r-along*v,t=s-along*z,far=sqrt(u*u+w*w+t*t),own=press===press?press:N,rough=law.mu*own,over=1/(far+law.slip)
 const side=rough*over,A=sqrt(firm),C=sqrt(side),m=A-C,front=N/A
 F[0]=N*x-side*u;F[1]=N*v-side*w;F[2]=N*z-side*t
 root[0]=C+m*x*x;root[1]=root[3]=m*x*v;root[2]=root[6]=m*x*z;root[4]=C+m*v*v;root[5]=root[7]=m*v*z;root[8]=C+m*z*z
 lead[0]=front*x;lead[1]=front*v;lead[2]=front*z
 if(!(far>1e-12&&C>0))return own
 // e: direction of the slide; g: friction so far, along the surface.
 const e=[u/far,w/far,t/far],into=f[q]*x+f[q+1]*v+f[q+2]*z,g=[f[q]-into*x,f[q+1]-into*v,f[q+2]-into*z],size=sqrt(g[0]*g[0]+g[1]*g[1]+g[2]*g[2]),drag=side*far
 for(let k=0;k<3;k++)lead[k]-=drag/C*e[k]
 if(!(size>0))return own
 const turn=(g[0]*e[0]+g[1]*e[1]+g[2]*e[2])/size,held=min(size,rough*far*over) // not a limit: more friction than this belongs to an older push
 // (g e^T + e g^T) / 2 has two directions of its own: along g + e and along g - e.
 for(const sign of [1,-1]){
  const d=e.map((x,k)=>g[k]/size+sign*x),long=sqrt(d[0]*d[0]+d[1]*d[1]+d[2]*d[2])
  if(long<1e-9)continue // not a limit: g lies along e, and this direction does not exist
  for(let k=0;k<3;k++)d[k]/=long
  const soft=sqrt(over*(rough+held*(turn+sign)/2)),part=e[0]*d[0]+e[1]*d[1]+e[2]*d[2]
  for(let i=0;i<3;i++){for(let j=0;j<3;j++)root[3*i+j]+=(soft-C)*d[i]*d[j];lead[i]-=drag*part*(1/soft-1/C)*d[i]}
 }
 return own
}
/** Energy that one touching place holds, with the friction that belongs to a given push.
 * @param {object} one - the place [as in `balance`]
 * @param {Float64Array} y - as in `actAt` [mm]
 * @param {number} q - 3 x number of the place [none]
 * @param {number} press - push from which the friction comes [N]
 * @param {object} law - stiffness and friction [as in `balance`]
 * @returns {number} energy, its slope is minus the force of `actAt` [N mm]
 * @equation energy of the dent + mu press (|u| - slip ln(1 + |u| / slip)), or k |at + y - ref|^2 / 2
 * @source integral of the forces in `actAt`
 * @limits none
 */
function heldAt(one,y,q,press,law){
 const {at,way,x,y:v,z,stiff}=one,a=y[q],b=y[q+1],c=y[q+2]
 if(stiff){const {ref}=one;return stiff/2*((at[0]+a-ref[0])**2+(at[1]+b-ref[1])**2+(at[2]+c-ref[2])**2)}
 const dent=one.need-x*(at[0]+a)-v*(at[1]+b)-z*(at[2]+c)
 let sum=0
 if(dent>0){push(dent,law.locs,pushed);sum=pushed[2]}
 if(press>0){
  const p=way[0]+a,r=way[1]+b,s=way[2]+c,along=p*x+r*v+s*z,far=sqrt((p-along*x)**2+(r-along*v)**2+(s-along*z)**2)
  sum+=law.mu*press*(far-law.slip*log1p(far/law.slip))
 }
 return sum
}

/** Solves a small system of equations whose matrix is symmetric and positive.
 * @param {Float64Array} S - n x n numbers by rows, the lower half is read; becomes its factor [none]
 * @param {Float64Array} g - right side; becomes the solution [none]
 * @param {number} n - number of equations [none]
 * @returns {undefined} changes S and g
 * @equation S = L L^T, L y = g, L^T x = y
 * @source linear algebra (Cholesky)
 * @limits none
 */
function positive(S,g,n){
 for(let i=0;i<n;i++){
  const p=i*n
  for(let j=0;j<=i;j++){
   const q=j*n
   let sum=S[p+j]
   for(let k=0;k<j;k++)sum-=S[p+k]*S[q+k]
   S[p+j]=i===j?sqrt(sum):sum/S[q+j]
  }
  let sum=g[i]
  for(let k=0;k<i;k++)sum-=S[p+k]*g[k]
  g[i]=sum/S[p+i]
 }
 for(let i=n-1;i>=0;i--){
  const x=g[i]/=S[i*n+i]
  for(let k=0;k<i;k++)g[k]-=S[i*n+k]*x
 }
}

/** Finds the forces between the locs of a group with which all their touching places are in balance.
 * @param {object[]} list - touching places, each {at, way, free, force, x, y, z, need, stiff, ref}
 * @param {number[]} list.at - from the place of the second loc to that of the first [mm]
 * @param {number[]} list.way - how far the first has moved against the second in this piece of time [mm]
 * @param {number[]} list.free - how far it would move against it if there were no forces between the locs of the group [mm]
 * @param {number[]} list.force - receives the force on the first loc; the second gets the opposite [N]
 * @param {number} list.x - direction from the second to the first loc, with y and z [none]
 * @param {number} list.need - distance of the middle lines at which the surfaces touch [mm]
 * @param {number} list.stiff - 0 for a contact; spring of two locs that have grown together, with ref = at without load [N/mm]
 * @param {Float64Array} M - give of the group: 3 x places squared numbers by rows; way of one place against the other per force on another place [mm/N]
 * @param {object} law - {locs: as `law` in `push`, mu: friction between two locs [ratio], slip: way at which friction has reached half of its limit [mm]}
 * @returns {number} how often the forces were improved [none]; fills force
 * @equation f = F(y), y = free + M f. Newton's method: f' = R g, (1 + R M R) g = lead + R (y - free) with R R = stiffness; the energy (y - free).f / 2 + sum of `heldAt` must fall
 * @source Newton's method with a search along the line for a convex energy (Boyd and Vandenberghe, Convex Optimization, 2004, section 9.5); friction with the push of the round before, as in Li et al. 2020 (Incremental Potential Contact), section 5
 * @limits couple-rounds, couple-straight
 */
export function balance(list,M,law){
 const count=list.length,size=3*count,{f,next,y,then,step,g,R,press,live,S}=spaceFor(count)
 /** Where the places go under forces.
  * @param {Float64Array} forces - 3 per place [N]
  * @param {Float64Array} out - receives the ways, 3 per place [mm]
  * @returns {undefined} fills out
  * @equation free + M f
  * @source `Rod.give`
  * @limits none
  */
 const move=(forces,out)=>{for(let i=0;i<size;i++){let sum=list[i/3|0].free[i%3];for(let j=0,p=i*size;j<size;j++)sum+=M[p+j]*forces[j];out[i]=sum}}
 // Start with the forces that the places have as they lie now.
 y.fill(0,0,size)
 f.fill(0,0,size)
 for(let c=0;c<count;c++){actAt(list[c],y,3*c,law,NaN,f);for(let k=0;k<3;k++)f[3*c+k]=F[k]}
 move(f,y)
 let turns=0
 while(turns<choices.rounds){
  turns++
  let n=0,energy=0
  for(let c=0;c<count;c++){
   const q=3*c,one=list[c]
   press[c]=actAt(one,y,q,law,turns>choices.again?press[c]:NaN,f)
   energy+=heldAt(one,y,q,press[c],law)
   for(let k=0;k<3;k++)energy+=f[q+k]*(y[q+k]-one.free[k])/2
   if(!one.stiff&&!root[0]&&!root[4]&&!root[8])continue
   live[n]=c
   R.set(root,9*n)
   for(let k=0;k<3;k++){let sum=lead[k];for(let e=0;e<3;e++)sum+=root[3*k+e]*(y[q+e]-one.free[e]);g[3*n+k]=sum}
   n++
  }
  const wide=3*n
  for(let a=0;a<n;a++)for(let b=0;b<=a;b++){
   const p=3*live[a],q=3*live[b],A=9*a,B=9*b
   for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    let sum=a===b&&i===j?1:0
    for(let k=0;k<3;k++){const left=R[A+3*i+k];if(left)for(let e=0;e<3;e++)sum+=left*M[(p+k)*size+q+e]*R[B+3*e+j]}
    S[(3*a+i)*wide+3*b+j]=sum
   }
  }
  positive(S,g,wide)
  next.fill(0,0,size)
  for(let a=0;a<n;a++)for(let i=0;i<3;i++)next[3*live[a]+i]=R[9*a+3*i]*g[3*a]+R[9*a+3*i+1]*g[3*a+1]+R[9*a+3*i+2]*g[3*a+2]
  move(next,then)
  // Energy along the way from the old forces to the new ones: a parabola for the locs, `heldAt` for the places.
  let slope=0,bend=0,most=0
  for(let i=0;i<size;i++){
   const d=next[i]-f[i],e=then[i]-y[i],own=y[i]-list[i/3|0].free[i%3]
   step[i]=e;slope+=d*own;bend+=d*e/2;most=max(most,abs(e))
  }
  let base=0
  for(let i=0;i<size;i++)base+=f[i]*(y[i]-list[i/3|0].free[i%3])/2
  let part=1
  for(;part>choices.least;part/=2){
   let sum=base+part*(slope+part*bend)
   for(let i=0;i<size;i++)then[i]=y[i]+part*step[i]
   for(let c=0;c<count;c++)sum+=heldAt(list[c],then,3*c,press[c],law)
   if(sum<=energy+1e-12*abs(energy)+1e-15)break
  }
  for(let i=0;i<size;i++){f[i]+=part*(next[i]-f[i]);y[i]+=part*step[i]}
  if(part===1&&most<choices.close)break
 }
 for(let c=0;c<count;c++)for(let k=0;k<3;k++)list[c].force[k]=f[3*c+k]
 return turns
}
