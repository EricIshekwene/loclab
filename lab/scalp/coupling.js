// Locs that touch each other, solved together.
//
// Every loc is a row of equations of its own (rods.js). Where two locs touch, each of them
// moves the other. Solved one after the other, every loc would be a wall for its neighbour,
// and two locs that hang side by side would hold each other back.
//
// Here the forces between the locs are the unknowns. Every loc says how far its touching
// places give way when one of them is pushed (`Rod.give`). This file then finds the forces with
// which all touching places of a group are in balance: push for the dent, and friction for the
// way along the surface. The group may be two locs or a whole head. Its system of equations has
// three unknowns per touching place, or one where nothing rubs (`press`).
//
// Locs that have grown together are one body here, see married.js. A place can also be a spring
// that holds in all directions, as a tie between two such locs does when it is solved by itself.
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
 {id:'couple-rounds',where:'balance, press, choices',what:'The forces between locs that touch are improved up to 30 times, until no touching place moves by more than 0.0001 mm. An improvement that would cost energy is shortened, down to 1/256. After fifteen times the friction stays at the size that belongs to the push of that moment.',why:'Push and friction are no straight lines, so the forces have to be found in steps.',effect:'None in a hard pull on the full head: of 6,114 groups the middle one needed 3 times and the slowest 18. In the search for the resting shape of a head of three years (hang.js) the first 15 of 24 rounds, each with 1,400 to 1,900 touching places, use all 30. What is left goes into the next round.',evidence:'derived'},
 {id:'couple-straight',where:'balance, press, Rod.give, Rod.giveAlong, Married.give, Married.giveAlong',what:'While the forces between the locs are worked out, every loc gives way like a spring around its present shape, and every contact keeps its place and its direction.',why:'So the forces need only a small system of equations.',effect:'The shape is worked out again with the new forces in the next round of `Rods.piece`, up to 8 times, until nothing moves by more than 0.002 mm.',evidence:'derived'},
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
  space={f,next,y,then,step,g,R:new Float64Array(9*room),press:new Float64Array(room),wide:new Uint8Array(room)}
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

// Work space of `resolve`: all matrices of one solution lie in `numbers`, one behind the other.
let numbers=new Float64Array(1<<16),top=0
/** Gives room for a matrix in the work space.
 * @param {number} size - how many numbers it has [none]
 * @returns {number} where it starts in `numbers`; it is filled with zeros [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
function roomFor(size){
 if(top+size>numbers.length){const old=numbers;numbers=new Float64Array(2*(top+size));numbers.set(old.subarray(0,top))}
 const at=top
 numbers.fill(0,at,at+size);top+=size
 return at
}
/** Writes the equations of the places that touch one loc as one full block.
 * @param {object} part - the loc [see below]
 * @param {number[]} part.own - numbers of its touching places [none]
 * @param {Float64Array} part.block - its matrix, 3 x places squared numbers by rows [mm/N]
 * @param {number} size - sum of the unknowns of its places [none]
 * @param {Uint8Array} wide - unknowns of every place: 0, 1 or 3 [none]
 * @param {Float64Array} R - root of the stiffness of every place, see `resolve` [root of N/mm]
 * @param {boolean} along - as in `resolve` [none]
 * @returns {object} {list: its places that have unknowns; at: where the block starts in `numbers`; stride: length of a row of it} [none]
 * @equation R^T M R, lower half
 * @source `balance`
 * @limits none
 */
function blockOf({own,block},size,wide,R,along){
 const at=roomFor(size*size),all=3*own.length
 let row=0
 if(along){
  for(let p=0;p<own.length;p++){
   const s=R[own[p]]
   if(!wide[own[p]])continue
   for(let q=0,column=0;q<=p;q++)if(wide[own[q]])numbers[at+row*size+column++]=s*block[p*own.length+q]*R[own[q]]
   row++
  }
  return {list:own.filter(c=>wide[c]),at,stride:size}
 }
 for(let p=0;p<own.length;p++){
  const c=own[p],m=wide[c]
  let column=0
  for(let q=0;m&&q<=p;q++){
   const d=own[q],n=wide[d]
   for(let i=0;i<m;i++)for(let j=0;j<n;j++){
    let sum=0
    for(let k=0;k<3;k++){const left=R[9*c+3*k+i];if(left)for(let e=0;e<3;e++)sum+=left*block[(3*p+k)*all+3*q+e]*R[9*d+3*e+j]}
    numbers[at+(row+i)*size+column+j]=sum
   }
   column+=n
  }
  row+=m
 }
 return {list:own.filter(c=>wide[c]),at,stride:size}
}
/** Solves the equations of a group. Its matrix is a sum of full blocks, one for every loc, and every touching place
 * lies in the blocks of its two locs. Two locs at a time become one: the places between them are taken out, and what
 * is left is the block of both together. So places of locs that are far from each other never meet.
 * @param {object[]} parts - one per loc: own, its touching places, and block, its matrix, 3 x places squared numbers by rows [none, mm/N]
 * @param {Uint8Array} wide - unknowns of every place: 0, 1 or 3 [none]
 * @param {Float64Array} R - 9 numbers per place: root of its stiffness, 3 rows; of a place with one unknown only the first column counts [root of N/mm]
 * @param {Float64Array} g - right side, 3 numbers per place; becomes the solution [root of N mm]
 * @param {boolean} along - true for places that only push, see `press`: block, R and g have one number where they have three directions else [none]
 * @returns {undefined} changes g
 * @equation (1 + R^T M R) g' = g with M = sum of the blocks; L L^T = front of two blocks, as far as the places between both go
 * @source Cholesky's method taken front by front (Duff and Reid, ACM Transactions on Mathematical Software 9, 1983); the pair that leaves the smallest block comes first (minimum degree)
 * @limits none
 */
function resolve(parts,wide,R,g,along=false){
 const each=along?1:3,count=wide.length,many=parts.length,homes=new Int32Array(2*count).fill(-1),near=parts.map(()=>new Map()),total=new Float64Array(many),alone=parts.map(()=>false)
 top=0
 parts.forEach(({own},a)=>{for(const c of own)if(wide[c]){total[a]+=wide[c];if(homes[2*c]<0)homes[2*c]=a;else homes[2*c+1]=a}})
 for(let c=0;c<count;c++){
  const a=homes[2*c],b=homes[2*c+1]
  if(a<0)continue
  if(b<0){alone[a]=true;continue}
  near[a].set(b,(near[a].get(b)??0)+wide[c]);near[b].set(a,(near[b].get(a)??0)+wide[c]) // not a limit: counts from 0
 }
 const blocks=parts.map((part,a)=>blockOf(part,total[a],wide,R,along))
 const fronts=[],where=new Int32Array(count),seen=new Uint8Array(count)
 /** Makes one block of two and takes the places out that lie between them, or the places of one loc that touch nothing else.
  * @param {number} a - number of the first block; it becomes the block of both [none]
  * @param {(number|null)} b - number of the second one, which is gone afterwards; null for one block alone [none]
  * @returns {undefined} changes blocks and adds to fronts
  * @equation F = 1 + R^T M R for the places that go, without the 1 for those that stay; L L^T = F as far as the first go; what stays = F - L L^T
  * @source Cholesky's method, see `resolve`
  * @limits none
  */
 const merge=(a,b)=>{
  const X=blocks[a],Y=b===null?null:blocks[b],between=[],rest=[] // not a limit: one block alone
  if(Y){for(const c of Y.list)seen[c]=1;for(const c of X.list)(seen[c]?between:rest).push(c);for(const c of between)seen[c]=0;for(const c of Y.list)if(seen[c]){rest.push(c);seen[c]=0}} // not a limit: marks, which are taken off again
  else for(const c of X.list)(homes[2*c+1]<0?between:rest).push(c)
  const places=between.concat(rest)
  let size=0,out=0
  places.forEach((c,k)=>{where[c]=size;size+=wide[c];if(k<between.length)out=size})
  const F=roomFor(size*size)
  for(const block of Y?[X,Y]:[X]){
   let row=0
   for(const c of block.list){
    for(let i=0;i<wide[c];i++,row++){
     const r=where[c]+i
     let column=0
     for(const d of block.list){
      if(column>row)break
      for(let j=0;j<wide[d]&&column<=row;j++,column++){const k=where[d]+j;numbers[F+(r>k?r*size+k:k*size+r)]+=numbers[block.at+row*block.stride+column]}
     }
    }
   }
  }
  const N=numbers
  for(let i=0;i<size;i++){
   const p=F+i*size,end=i<out?i+1:out
   if(i<out)N[p+i]+=1
   for(let j=0;j<end;j++){
    const q=F+j*size
    let sum=N[p+j]
    for(let k=0;k<j;k++)sum-=N[p+k]*N[q+k]
    N[p+j]=i===j?sqrt(sum):sum/N[q+j]
   }
   for(let j=out;j<=i;j++){
    const q=F+j*size
    let sum=0
    for(let k=0;k<out;k++)sum+=N[p+k]*N[q+k]
    N[p+j]-=sum
   }
  }
  fronts.push({places,F,size,out})
  blocks[a]={list:rest,at:F+out*size+out,stride:size}
  if(Y)blocks[b]=null
 }
 alone.forEach((own,a)=>{if(own)merge(a,null)})
 for(;;){
  let least=Infinity,a=-1,b=-1
  for(let x=0;x<many;x++)for(const [y,w] of near[x])if(y>x){const left=total[x]+total[y]-2*w;if(left<least){least=left;a=x;b=y}}
  if(a<0)break
  merge(a,b)
  total[a]=least
  near[a].delete(b);near[b].delete(a)
  for(const [y,w] of near[b]){near[y].delete(b);const sum=(near[a].get(y)??0)+w;near[a].set(y,sum);near[y].set(a,sum)} // not a limit: counts from 0
  near[b].clear()
 }
 const line=[]
 for(const {places,F,size,out} of fronts){
  line.length=0
  for(const c of places)for(let i=0;i<wide[c];i++)line.push(each*c+i)
  for(let i=0;i<size;i++){
   const p=F+i*size,end=min(i,out) // not a limit: the rows of the places that stay end with the last one that goes
   let sum=g[line[i]]
   for(let k=0;k<end;k++)sum-=numbers[p+k]*g[line[k]]
   g[line[i]]=i<out?sum/numbers[p+i]:sum // not a limit: the places that stay wait for a later front
  }
 }
 for(let f=fronts.length-1;f>=0;f--){
  const {places,F,size,out}=fronts[f]
  line.length=0
  for(const c of places)for(let i=0;i<wide[c];i++)line.push(each*c+i)
  for(let i=size-1;i>=0;i--){
   const p=F+i*size,x=i<out?g[line[i]]/=numbers[p+i]:g[line[i]],end=i<out?i:out // not a limit: the places that stay are known already
   for(let k=0;k<end;k++)g[line[k]]-=numbers[p+k]*x
  }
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
 * @param {(Float64Array|object[])} M - give of the group: way of one place against the other per force on another place, 3 x places squared numbers by rows; or the same as a sum over its locs, see `Rod.give`: {own, block} with the places that touch a loc and its part of the matrix for them [mm/N]
 * @param {object} law - {locs: as `law` in `push`, mu: friction between two locs [ratio], slip: way at which friction has reached half of its limit [mm]}
 * @returns {number} how often the forces were improved [none]; fills force
 * @equation f = F(y), y = free + M f. Newton's method: f' = R g, (1 + R M R) g = lead + R (y - free) with R R = stiffness; the energy (y - free).f / 2 + sum of `heldAt` must fall
 * @source Newton's method with a search along the line for a convex energy (Boyd and Vandenberghe, Convex Optimization, 2004, section 9.5); friction with the push of the round before, as in Li et al. 2020 (Incremental Potential Contact), section 5
 * @limits couple-rounds, couple-straight
 */
export function balance(list,M,law){
 const count=list.length,size=3*count,{f,next,y,then,step,g,R,press,wide:widths}=spaceFor(count),wide=widths.subarray(0,count),parts=Array.isArray(M)?M:[{own:list.map((_,c)=>c),block:M}]
 /** Where the places go under forces.
  * @param {Float64Array} forces - 3 per place [N]
  * @param {Float64Array} out - receives the ways, 3 per place [mm]
  * @returns {undefined} fills out
  * @equation free + sum of the blocks times f
  * @source `Rod.give`
  * @limits none
  */
 const move=(forces,out)=>{
  for(let c=0;c<count;c++)for(let k=0;k<3;k++)out[3*c+k]=list[c].free[k]
  for(const {own,block} of parts){
   const all=3*own.length
   for(let p=0;p<own.length;p++){
    const a=3*own[p],r=3*p*all
    let x=0,v=0,z=0
    for(let q=0;q<own.length;q++){
     const b=3*own[q],l=forces[b],m=forces[b+1],n=forces[b+2],at=r+3*q
     if(!l&&!m&&!n)continue
     x+=block[at]*l+block[at+1]*m+block[at+2]*n;v+=block[at+all]*l+block[at+all+1]*m+block[at+all+2]*n;z+=block[at+2*all]*l+block[at+2*all+1]*m+block[at+2*all+2]*n
    }
    out[a]+=x;out[a+1]+=v;out[a+2]+=z
   }
  }
 }
 // Start with the forces that the places have as they lie now.
 y.fill(0,0,size)
 f.fill(0,0,size)
 for(let c=0;c<count;c++){actAt(list[c],y,3*c,law,NaN,f);for(let k=0;k<3;k++)f[3*c+k]=F[k]}
 move(f,y)
 let turns=0
 while(turns<choices.rounds){
  turns++
  let energy=0
  for(let c=0;c<count;c++){
   const q=3*c,one=list[c]
   press[c]=actAt(one,y,q,law,turns>choices.again?press[c]:NaN,f)
   energy+=heldAt(one,y,q,press[c],law)
   for(let k=0;k<3;k++)energy+=f[q+k]*(y[q+k]-one.free[k])/2
   // Without friction a contact has one unknown, its push.
   const open=!one.stiff&&!root[0]&&!root[4]&&!root[8],smooth=!one.stiff&&!law.mu
   wide[c]=open?0:smooth?1:3
   if(open)continue
   if(smooth){
    const s=root[0]*one.x+root[1]*one.y+root[2]*one.z,t=root[3]*one.x+root[4]*one.y+root[5]*one.z,u=root[6]*one.x+root[7]*one.y+root[8]*one.z
    R[9*c]=s;R[9*c+3]=t;R[9*c+6]=u
    g[q]=lead[0]*one.x+lead[1]*one.y+lead[2]*one.z+s*(y[q]-one.free[0])+t*(y[q+1]-one.free[1])+u*(y[q+2]-one.free[2])
    continue
   }
   R.set(root,9*c)
   for(let k=0;k<3;k++){let sum=lead[k];for(let e=0;e<3;e++)sum+=root[3*k+e]*(y[q+e]-one.free[e]);g[q+k]=sum}
  }
  resolve(parts,wide,R,g)
  for(let c=0;c<count;c++){const q=3*c,a=9*c,w=wide[c];for(let i=0;i<3;i++){let sum=0;for(let j=0;j<w;j++)sum+=R[a+3*i+j]*g[q+j];next[q+i]=sum}}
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
/** As `balance`, for locs that do not rub on each other. Every place then has one unknown, its push.
 * @param {object[]} list - touching places; way, stiff and ref are not needed [as in `balance`]
 * @param {object[]} parts - one per loc: own = its touching places, block = how far it lets each of them go along its direction when another one is pushed along its own, places squared numbers by rows, see `giveAlong` of `Rod` [none, mm/N]
 * @param {object} law - {locs: law of the push} [as in `push`]
 * @returns {number} how often the pushes were improved [none]; fills force
 * @equation f = push(need - n.at - y), y = n.free + M f; Newton's method and its energy as in `balance`
 * @source as `balance`
 * @limits couple-rounds, couple-straight
 */
export function press(list,parts,law){
 const count=list.length,{f,next,y,then,step,g,R,wide:widths}=spaceFor(count),wide=widths.subarray(0,count),free=new Float64Array(count),room=new Float64Array(count)
 /** Where the places go under pushes.
  * @param {Float64Array} forces - one per place [N]
  * @param {Float64Array} out - receives the ways along their directions [mm]
  * @returns {undefined} fills out
  * @equation free + sum of the blocks times f
  * @source `giveAlong` of `Rod`
  * @limits none
  */
 const move=(forces,out)=>{
  for(let c=0;c<count;c++)out[c]=free[c]
  for(const {own,block} of parts){
   const all=own.length
   for(let p=0;p<all;p++){let sum=0;for(let q=0,r=p*all;q<all;q++)sum+=block[r+q]*forces[own[q]];out[own[p]]+=sum}
  }
 }
 /** Energy of the dents.
  * @param {Float64Array} ways - one per place [mm]
  * @returns {number} energy [N mm]
  * @equation sum of the energies of `push`
  * @source `heldAt`
  * @limits none
  */
 const held=ways=>{let sum=0;for(let c=0;c<count;c++){const dent=room[c]-ways[c];if(dent>0){push(dent,law.locs,pushed);sum+=pushed[2]}}return sum}
 for(let c=0;c<count;c++){
  const {x,y:v,z,at,free:go,need}=list[c]
  free[c]=x*go[0]+v*go[1]+z*go[2];room[c]=need-x*at[0]-v*at[1]-z*at[2];f[c]=0
  if(room[c]>0){push(room[c],law.locs,pushed);f[c]=pushed[0]}
 }
 move(f,y)
 let turns=0
 while(turns<choices.rounds){
  turns++
  let energy=0
  for(let c=0;c<count;c++){
   const dent=room[c]-y[c],own=y[c]-free[c]
   energy+=f[c]*own/2;wide[c]=dent>0?1:0
   if(!(dent>0))continue
   push(dent,law.locs,pushed)
   const s=R[c]=sqrt(pushed[1])
   energy+=pushed[2];g[c]=pushed[0]/s+s*own
  }
  resolve(parts,wide,R,g,true)
  for(let c=0;c<count;c++)next[c]=wide[c]?R[c]*g[c]:0
  move(next,then)
  let slope=0,bend=0,base=0,most=0
  for(let c=0;c<count;c++){
   const d=next[c]-f[c],e=step[c]=then[c]-y[c],own=y[c]-free[c]
   slope+=d*own;bend+=d*e/2;base+=f[c]*own/2;most=max(most,abs(e))
  }
  let part=1
  for(;part>choices.least;part/=2){
   for(let c=0;c<count;c++)then[c]=y[c]+part*step[c]
   if(base+part*(slope+part*bend)+held(then)<=energy+1e-12*abs(energy)+1e-15)break
  }
  for(let c=0;c<count;c++){f[c]+=part*(next[c]-f[c]);y[c]+=part*step[c]}
  if(part===1&&most<choices.close)break
 }
 for(let c=0;c<count;c++){const {x,y:v,z,force}=list[c];force[0]=f[c]*x;force[1]=f[c]*v;force[2]=f[c]*z}
 return turns
}
