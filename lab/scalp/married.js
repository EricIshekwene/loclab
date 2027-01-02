// Locs that have grown together, solved as one.
//
// Two locs that have grown into each other are tied by springs, one every few millimetres (`links` in sim-engine.js).
// Taken one by one, like the places where two locs only touch (coupling.js), these ties would cost the cube of their
// number, and two locs that have hung side by side for ten years have 126 of them.
//
// Here the joints of all locs of such a group stand in one list, from the roots outwards, and joints that are tied to
// each other stand close together in it. So a tie only links near places of the list, and the equations of the whole
// group stay a narrow band: a loc twice as long costs twice as much, not eight times.
//
// Towards everything else the group behaves like one loc: it says how far its touching places give way (`give`) and
// takes the forces that it gets there (`lean`), like `Rod` in rods.js.
//
// Lengths in mm, forces in N, turns in rad.

const {floor,max,min}=Math

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'married-neck',where:'Married.workNecks',what:'When the root hairs of a loc would tip over in the pose of a round, the part of their stiffness that can be negative is left out. If that does not help, its neck stays where it is in this round.',why:'A spring that pushes the wrong way has no place of rest.',effect:'None for the result: the next round works with the full stiffness again. See rod-neck.',evidence:'derived'},
]

/** Factors a symmetric set of equations whose lines start at different places.
 * @param {Float64Array} A - all lines one behind the other, each from its first number that counts to the one on the diagonal; becomes L and D [none]
 * @param {Int32Array} from - first column of every line [none]
 * @param {Int32Array} at - where the number on the diagonal of every line stands in A [none]
 * @param {number} count - number of equations [none]
 * @returns {undefined} changes A
 * @equation A = L D L^T without exchanging lines. L has no numbers before the first one of a line of A. The places of the joints have positive numbers on the diagonal, the lengths of the pieces negative ones
 * @source Jennings 1966, A compact storage scheme for the solution of symmetric linear simultaneous equations, Computer Journal 9; such systems can be factored in any order (Vanderbei 1995, symmetric quasi-definite matrices)
 * @limits none
 */
export function factor(A,from,at,count){
 for(let i=0;i<count;i++){
  const p=at[i]-i,first=from[i]
  for(let j=first;j<i;j++){
   const q=at[j]-j,start=max(first,from[j]) // not a limit: before it one of the two lines has no numbers
   let sum=A[p+j]
   for(let k=start;k<j;k++)sum-=A[p+k]*A[q+k]
   A[p+j]=sum
  }
  let sum=A[at[i]]
  for(let j=first;j<i;j++){const u=A[p+j],l=u/A[at[j]];sum-=u*l;A[p+j]=l}
  A[at[i]]=sum
 }
}
/** Solves such a factored set of equations for three right sides at once.
 * @param {Float64Array} A - result of `factor` [none]
 * @param {Int32Array} from - as in `factor` [none]
 * @param {Int32Array} at - as in `factor` [none]
 * @param {Float64Array} b - right sides, three numbers per equation; become the solutions [none]
 * @param {number} count - number of equations [none]
 * @param {number} start - first equation with a right side that is not 0 [none]
 * @param {number} to - first equation whose solution is asked for; those before it stay unsolved [none]
 * @returns {undefined} changes b
 * @equation L y = b, D z = y, L^T x = z
 * @source linear algebra
 * @limits none
 */
export function solveThree(A,from,at,b,count,start=0,to=0){
 for(let i=start;i<count;i++){
  const p=at[i]-i,q=3*i
  let u=b[q],v=b[q+1],w=b[q+2]
  for(let j=max(from[i],start);j<i;j++){const l=A[p+j],r=3*j;u-=l*b[r];v-=l*b[r+1];w-=l*b[r+2]} // not a limit: the right sides before it are 0
  b[q]=u;b[q+1]=v;b[q+2]=w
 }
 for(let i=start;i<count;i++){const d=1/A[at[i]],q=3*i;b[q]*=d;b[q+1]*=d;b[q+2]*=d}
 for(let i=count-1;i>to;i--){
  const p=at[i]-i,q=3*i,u=b[q],v=b[q+1],w=b[q+2]
  for(let j=max(from[i],to);j<i;j++){const l=A[p+j],r=3*j;b[r]-=l*u;b[r+1]-=l*v;b[r+2]-=l*w} // not a limit: nobody asks for the solutions before it
 }
}
/** Solves such a factored set of equations for four right sides at once: the same as four times `solve`, in less than half of the time.
 * @param {Float64Array} A - result of `factor` [none]
 * @param {Int32Array} from - as in `factor` [none]
 * @param {Int32Array} at - as in `factor` [none]
 * @param {Float64Array} b - right sides, four numbers per equation; become the solutions [none]
 * @param {number} count - number of equations [none]
 * @param {number} start - as in `solveThree` [none]
 * @returns {undefined} changes b from `start` on
 * @equation as in `solveThree`
 * @source linear algebra
 * @limits none
 */
function solveFour(A,from,at,b,count,start){
 for(let i=start;i<count;i++){
  const p=at[i]-i,q=4*i
  let t=b[q],u=b[q+1],v=b[q+2],w=b[q+3]
  for(let j=max(from[i],start),r=4*j;j<i;j++,r+=4){const l=A[p+j];t-=l*b[r];u-=l*b[r+1];v-=l*b[r+2];w-=l*b[r+3]} // not a limit: the right sides before it are 0
  b[q]=t;b[q+1]=u;b[q+2]=v;b[q+3]=w
 }
 for(let i=start;i<count;i++){const d=1/A[at[i]],q=4*i;b[q]*=d;b[q+1]*=d;b[q+2]*=d;b[q+3]*=d}
 for(let i=count-1;i>start;i--){
  const p=at[i]-i,q=4*i,t=b[q],u=b[q+1],v=b[q+2],w=b[q+3]
  for(let j=max(from[i],start),r=4*j;j<i;j++,r+=4){const l=A[p+j];b[r]-=l*t;b[r+1]-=l*u;b[r+2]-=l*v;b[r+3]-=l*w} // not a limit: nobody asks for the solutions before it
 }
}
/** Solves such a factored set of equations.
 * @param {Float64Array} A - result of `factor` [none]
 * @param {Int32Array} from - as in `factor` [none]
 * @param {Int32Array} at - as in `factor` [none]
 * @param {Float64Array} b - right side; becomes the solution [none]
 * @param {number} count - number of equations [none]
 * @param {number} start - as in `solveThree` [none]
 * @param {number} to - as in `solveThree` [none]
 * @returns {undefined} changes b
 * @equation as in `solveThree`
 * @source linear algebra
 * @limits none
 */
export function solve(A,from,at,b,count,start=0,to=0){
 for(let i=start;i<count;i++){const p=at[i]-i;let sum=b[i];for(let j=max(from[i],start);j<i;j++)sum-=A[p+j]*b[j];b[i]=sum} // not a limit: the right sides before it are 0
 for(let i=start;i<count;i++)b[i]/=A[at[i]]
 for(let i=count-1;i>to;i--){const p=at[i]-i,x=b[i];for(let j=max(from[i],to);j<i;j++)b[j]-=A[p+j]*x} // not a limit: nobody asks for the solutions before it
}
/** Factors a full set of equations of a stiffness that has to be positive.
 * @param {Float64Array} S - size x size numbers by rows, symmetric; becomes L and D [none]
 * @param {number} size - number of equations [none]
 * @returns {number} first equation at which the stiffness is not positive, S is then spoilt; -1 when it is positive [none]
 * @equation S = L D L^T
 * @source linear algebra
 * @limits none
 */
export function split(S,size){
 for(let i=0;i<size;i++){
  for(let j=0;j<i;j++){let sum=S[size*i+j];for(let k=0;k<j;k++)sum-=S[size*i+k]*S[size*j+k]*S[(size+1)*k];S[size*i+j]=sum/S[(size+1)*j]}
  for(let k=0;k<i;k++)S[(size+1)*i]-=S[size*i+k]**2*S[(size+1)*k]
  if(!(S[(size+1)*i]>0))return i
 }
 return -1 // not a limit: no equation is missing
}
/** Solves the equations that `split` has factored.
 * @param {Float64Array} S - result of `split` [none]
 * @param {number} size - number of equations [none]
 * @param {Float64Array} b - right side; becomes the solution [none]
 * @returns {undefined} changes b
 * @equation L y = b, D z = y, L^T x = z
 * @source linear algebra
 * @limits none
 */
export function solveFull(S,size,b){
 for(let i=0;i<size;i++)for(let j=0;j<i;j++)b[i]-=S[size*i+j]*b[j]
 for(let i=size-1;i>=0;i--){b[i]/=S[(size+1)*i];for(let j=i+1;j<size;j++)b[i]-=S[size*j+i]*b[j]}
}

/** Room for how one place hangs on the unknowns of a group, see `spread` of `Married`.
 * @returns {object} {rows, shares, many, first, neck} [as in `spread`]
 * @equation none, bookkeeping: a place lies between two joints of each of two locs
 * @source this file
 * @limits none
 */
const spotOf=()=>({rows:new Int32Array(4),shares:new Float64Array(4),many:0,first:0,neck:new Float64Array(0)})
// Work space: columns of `give` and the right side of `lean`; how the touching places, one place and its loc hang on the unknowns; force of a tie.
let columns=new Float64Array(0),answer=new Float64Array(0)
const spots=[],spot=spotOf(),hook={r:[0,0,0]},force=[0,0,0]

/** A group of locs that have grown together. */
export class Married{
 /** Puts the joints of all its locs into one list.
  * @param {object[]} rods - the locs, see `Rod` in rods.js; every one is tied to another one of them [none]
  * @param {object[]} ties - all ties between them, {A, i, s, B, j, u, stiff, ref}: both locs, piece and share along it on each; stiffness [N/mm] and place of the first against the second without load [mm]
  * @param {object} layout - how a loc stores its own equations [see below]
  * @param {number} layout.wide - unknowns per joint [none]
  * @param {number} layout.row - numbers per line of its band [none]
  * @returns {Married} the group, still without numbers
  * @equation the list starts at the root of the first loc. Behind every joint come all joints that hang together with it and are not in the list yet: the next two of its loc and those that it is tied to
  * @source numbering by Cuthill and McKee 1969, Reducing the bandwidth of sparse symmetric matrices, Proc. 24th National Conference of the ACM
  * @limits none
  */
 constructor(rods,ties,{wide,row}){
  const near=[],starts=new Map()
  /** Notes that two joints hang together.
   * @param {number} a - number of one of them [none]
   * @param {number} b - number of the other [none]
   * @returns {undefined} changes near
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  const link=(a,b)=>{near[a].push(b);near[b].push(a)}
  for(const rod of rods){
   const start=near.length
   starts.set(rod,start)
   for(let k=0;k<rod.free;k++){near.push([]);for(const back of [2,1])if(k>=back)link(start+k-back,start+k)}
  }
  /** The joints that carry a place of a loc.
   * @param {object} rod - the loc [none]
   * @param {number} i - its piece, named after its outer joint [none]
   * @param {number} s - share along this piece [share]
   * @param {number} side - 1 for the first loc of a tie, -1 for the second [none]
   * @returns {object[]} {node, share}: number of a joint, and its share with the sign of the loc; joints of a stem have no unknowns of their own, only the last one of a stem that turns on its root hairs has [none]
   * @equation see `hang` of `Rod` in rods.js
   * @source geometry
   * @limits none
   */
  const carry=(rod,i,s,side)=>(rod.swings&&i<=rod.stem?[[rod.stem,rod.partAt(i,s)]]:[[i-1,1-s],[i,s]]).filter(([joint,share])=>joint>=rod.lead&&share).map(([joint,share])=>({node:starts.get(rod)+joint-rod.lead,share:side*share}))
  const held=ties.map(({A,i,s,B,j,u})=>[...carry(A,i,s,1),...carry(B,j,u,-1)])
  for(const joints of held)for(let a=1;a<joints.length;a++)for(let b=0;b<a;b++)link(joints[a].node,joints[b].node)
  for(const list of near)list.sort((a,b)=>a-b)
  const place=new Int32Array(near.length).fill(-1),line=[]
  for(let first=0;first<near.length;first++){
   if(place[first]>=0)continue
   place[first]=line.length;line.push(first)
   for(let q=place[first];q<line.length;q++)for(const next of near[line[q]])if(place[next]<0){place[next]=line.length;line.push(next)}
  }
  const count=wide*near.length,from=new Int32Array(count),at=new Int32Array(count)
  let size=0
  for(const [p,node] of line.entries()){
   let lead=p
   for(const other of near[node])lead=min(lead,place[other]) // not a limit: the first joint in the list that this one hangs together with
   for(let c=0;c<wide;c++){const g=wide*p+c;from[g]=wide*lead;size+=g-from[g]+1;at[g]=size-1}
  }
  Object.assign(this,{rods,ties,wide,count,from,at,numbers:new Float64Array(size),side:new Float64Array(count),meets:[],necks:[],edge:new Float64Array(0),lead:new Float64Array(0),core:null,root:null,load:null})
  // Where every number of the band of a loc goes: to = line of its unknown, into = place in `numbers`.
  this.maps=[]
  for(const rod of rods){
   const own=wide*rod.free,to=new Int32Array(own),into=new Int32Array(own*row).fill(-1),start=starts.get(rod)
   for(let g=0;g<own;g++)to[g]=wide*place[start+floor(g/wide)]+g%wide
   for(let g=0;g<own;g++)for(let d=0;d<row&&d<=g;d++){const a=max(to[g],to[g-d]),b=min(to[g],to[g-d]);if(b>=from[a])into[g*row+d]=at[a]-a+b} // not a limit: line and place of a pair of unknowns
   this.maps.push({rod,to,into})
  }
  this.home=new Map(this.maps.map(one=>[one.rod,one]))
  // What the ties add to the equations never changes: their stiffness, shared between the joints of both locs.
  const adds=[],gains=[]
  for(const [t,joints] of held.entries())for(let a=0;a<joints.length;a++)for(let b=0;b<=a;b++){
   const p=wide*max(place[joints[a].node],place[joints[b].node]),q=wide*min(place[joints[a].node],place[joints[b].node]) // not a limit: line and place of a pair of unknowns
   for(let c=0;c<3;c++){adds.push(at[p+c]-p+q);gains.push(ties[t].stiff*joints[a].share*joints[b].share)}
  }
  this.adds=Int32Array.from(adds);this.gains=Float64Array.from(gains)
  this.joints=held.map(joints=>joints.map(({node,share})=>({line:wide*place[node],share})))
  // Ties near a root, which also hold the neck of their loc when that is free.
  this.low=ties.map(({A,i,B,j})=>i<=A.stem+1||j<=B.stem+1)
 }
 /** How a place hangs on the unknowns of the group.
  * @param {object} one - a touching place or a tie, {A, i, s, B, j, u}: both locs, piece and share along it on each [none]
  * @param {object} out - receives many: number of joints that carry it; rows: their lines; shares: their shares, with a minus for the second loc; first: smallest of these lines, or the number of all lines; neck: 3 numbers for each of the six unknowns of every free neck [none, mm]
  * @returns {object} out
  * @equation see `hang` of `Rod` in rods.js, for both locs as far as they belong to the group
  * @source geometry
  * @limits none
  */
 spread(one,out){
  const {home,necks,wide,count}=this,size=18*necks.length,{rows,shares}=out
  let many=0,first=count
  if(out.neck.length<size)out.neck=new Float64Array(size)
  const D=out.neck.fill(0,0,size)
  for(const rod of [one.A,one.B]){
   const own=home.get(rod)
   if(!own)continue
   const {at,high,low,neck,sign,r:[x,y,z]}=rod.hang(one,hook)
   if(at>=0){
    rows[many]=own.to[at];shares[many]=sign*high;first=min(first,rows[many++]) // not a limit: the first line of all its joints
    if(low){rows[many]=own.to[at-wide];shares[many]=sign*low;first=min(first,rows[many++])} // not a limit: the same
   }
   if(neck){
    const q=18*necks.indexOf(own),n=sign*neck
    D[q]+=n;D[q+4]+=n;D[q+8]+=n;D[q+10]-=n*z;D[q+11]+=n*y;D[q+12]+=n*z;D[q+14]-=n*x;D[q+15]-=n*y;D[q+16]+=n*x
   }
  }
  out.many=many;out.first=first
  return out
 }
 /** Solves the equations of all its locs at once, without the forces of other locs.
  * @returns {undefined} side of every loc becomes the move of its joints, load that of its neck when it is free [mm, rad]
  * @equation (A + k J J^T) x = b - k J (place - ref); A and b = equations of the locs one beside the other, J = shares of the unknowns in every tie; free necks as in `workNecks`
  * @source `gather` and `workNeck` of `Rod` in rods.js, for several locs
  * @limits none
  */
 work(){
  const {maps,ties,joints,low,from,at,numbers:A,side:b,adds,gains,count}=this,necks=this.necks=maps.filter(({rod})=>rod.neck),m=6*necks.length
  A.fill(0)
  for(const {rod:{band,side},to,into} of maps){
   for(let q=0;q<into.length;q++)if(into[q]>=0)A[into[q]]+=band[q]
   for(let g=0;g<to.length;g++)b[to[g]]=side[g]
  }
  for(let e=0;e<adds.length;e++)A[adds[e]]+=gains[e]
  if(m)this.openNecks()
  for(let t=0;t<ties.length;t++){
   const {A:one,i,s,B:two,j,u,stiff,ref}=ties[t],p=3*i,q=3*j
   for(let c=0;c<3;c++)force[c]=-stiff*(one.x[p-3+c]+s*(one.x[p+c]-one.x[p-3+c])-two.x[q-3+c]-u*(two.x[q+c]-two.x[q-3+c])-ref[c])
   for(const {line,share} of joints[t])for(let c=0;c<3;c++)b[line+c]+=share*force[c]
   if(m&&low[t])this.tieNecks(ties[t])
  }
  factor(A,from,at,count);solve(A,from,at,b,count)
  if(m)this.workNecks()
  for(const {rod,to} of maps){const {side}=rod;for(let g=0;g<to.length;g++)side[g]=b[to[g]];rod.worked=true}
 }
 /** Writes the equations of the free necks of the group, each still without the others.
  * @returns {undefined} fills edge: how the joints hang on the necks, core and load [N/mm, N, N mm]
  * @equation edge, core and load of every loc, see `gather` of `Rod`
  * @source this file
  * @limits none
  */
 openNecks(){
  const {necks,count}=this,m=6*necks.length
  if(this.edge.length<m*count){this.edge=new Float64Array(m*count);this.lead=new Float64Array(m*count)}
  if(this.load?.length!==m){this.load=new Float64Array(m);this.core=new Float64Array(m*m);this.root=new Float64Array(m*m)}
  const {edge:E,core:C,load:L}=this
  E.fill(0,0,m*count);C.fill(0)
  for(const [t,{rod,to}] of necks.entries())for(let a=0;a<6;a++){
   for(let g=0;g<min(10,to.length);g++)E[(6*t+a)*count+to[g]]=rod.edge[6*g+a] // not a limit: a loc with one free piece has five lines
   for(let c=0;c<=a;c++)C[(6*t+a)*m+6*t+c]=rod.core[6*a+c]
   L[6*t+a]=rod.load[a]
  }
 }
 /** Lets a tie near a root hold the free necks.
  * @param {object} tie - the tie; `force` holds its force on the first loc [as in the constructor]
  * @returns {undefined} changes edge, core and load
  * @equation load += D f, edge += k share D, core += k D D^T; D = movement of the place with the unknowns of the necks, see `spread`
  * @source statics
  * @limits none
  */
 tieNecks(tie){
  const {necks,count,edge:E,core:C,load:L}=this,m=6*necks.length,{many,rows,shares,neck:D}=this.spread(tie,spot),{stiff}=tie
  for(let a=0;a<m;a++)for(let c=0;c<3;c++){
   const d=D[3*a+c]
   if(!d)continue
   L[a]+=d*force[c]
   for(let k=0;k<many;k++)E[a*count+rows[k]+c]+=stiff*shares[k]*d
   for(let e=0;e<m;e++)C[a*m+e]+=stiff*d*D[3*e+c]
  }
 }
 /** Solves the equations of the free necks together with those of all joints.
  * @returns {undefined} load of every loc with a free neck becomes shift and turn of the neck in this round; side becomes the solution with them; lead and root stay for `give` and `lean` [mm, rad]
  * @equation (C + hold - E^T A^-1 E) d = L - E^T A^-1 b, then A^-1 b - A^-1 E d
  * @source elimination of one block (Schur complement), as in `workNeck` of `Rod`
  * @limits married-neck
  */
 workNecks(){
  const {necks,count,from,at,numbers:A,side:b,edge:E,lead:W,core:C,root:S,load:L}=this,m=6*necks.length,given=new Uint8Array(necks.length)
  for(let a=0;a<m;a++){
   const w=W.subarray(a*count,(a+1)*count)
   w.set(E.subarray(a*count,(a+1)*count));solve(A,from,at,w,count)
   for(let g=0;g<count;g++)L[a]-=E[a*count+g]*b[g]
  }
  for(let a=0;a<m;a++)for(let c=0;c<=a;c++){
   let sum=C[a*m+c]
   for(let g=0;g<count;g++)sum-=(E[a*count+g]*W[c*count+g]+E[c*count+g]*W[a*count+g])/2
   C[a*m+c]=C[c*m+a]=sum
  }
  for(let most=2*necks.length;most>=0;most--){
   S.set(C)
   for(const [t,{rod:{hold}}] of necks.entries()){
    for(let a=0;a<6;a++)for(let c=0;c<6;c++)S[(6*t+a)*m+6*t+c]+=hold[6*a+c]
    // This neck stays where it is.
    if(given[t]>1)for(let a=6*t;a<6*t+6;a++){for(let c=0;c<m;c++)S[a*m+c]=S[c*m+a]=0;S[a*m+a]=1e30}
   }
   const bad=split(S,m)
   if(bad<0)break
   const t=floor(bad/6),{rod}=necks[t]
   if(!given[t]++){rod.tipped=(rod.tipped??0)+1;rod.neck.push(rod.shift,rod.turn,rod.push,rod.hold,true)} // not a limit: counts from 0
  }
  solveFull(S,m,L)
  for(let a=0;a<m;a++)for(let g=0,s=a*count;g<count;g++)b[g]-=W[s+g]*L[a]
  necks.forEach(({rod},t)=>rod.load.set(L.subarray(6*t,6*t+6)))
 }
 /** Says how far the places where other locs touch the group give way when one of them is pushed. Places between two locs of the group count as well.
  * @param {object[]} list - the touching places, each once; one.c = number of the place in its group of touching locs [none]
  * @returns {object} {own: these numbers, block: the part of this group in the give of all, 3 x places squared numbers by rows, see `balance` in coupling.js} [none, mm/N]
  * @equation J^T A^-1 J, J = shares of the unknowns in every place; free necks as in `give` of `Rod`
  * @source linear algebra; A and the necks are factored by `work`
  * @limits couple-straight
  */
 give(list){
  const {necks,count,from,at,numbers:A,edge:E,lead:W,root:S}=this,m=6*necks.length,long=3*count,size=3*list.length,M=new Float64Array(size*size),turns=new Float64Array(m)
  if(columns.length<long*list.length)columns=new Float64Array(2*long*list.length)
  while(spots.length<list.length)spots.push(spotOf())
  // In the order of the list of joints: then every place needs only the answers of the places behind it.
  // turned: how the necks move when the place is pushed.
  const order=list.map((one,p)=>({one,spot:this.spread(one,spots[p]),turned:new Float64Array(3*m)})).sort((p,q)=>p.spot.first-q.spot.first)
  for(const [p,{spot:{many,rows,shares,first,neck:D},turned}] of order.entries()){
   const X=columns.subarray(p*long,(p+1)*long)
   X.fill(0)
   for(let k=0;k<many;k++)for(let c=0;c<3;c++)X[3*(rows[k]+c)+c]+=shares[k]
   if(many)solveThree(A,from,at,X,count,first,m?0:first)
   for(let c=0;m&&c<3;c++){
    for(let a=0;a<m;a++){let sum=D[3*a+c];for(let g=0,s=a*count;g<count;g++)sum-=E[s+g]*X[3*g+c];turns[a]=sum}
    solveFull(S,m,turns)
    for(let a=0;a<m;a++){const d=turned[3*a+c]=turns[a];for(let g=0,s=a*count;g<count;g++)X[3*g+c]-=W[s+g]*d}
   }
  }
  for(let p=0;p<order.length;p++)for(let q=p;q<order.length;q++){
   const {many,rows,shares,neck:D}=order[q].spot,turned=order[p].turned,X=p*long,P=3*p,Q=3*q
   for(let c=0;c<3;c++)for(let e=0;e<3;e++){
    let way=0
    for(let k=0;k<many;k++)way+=shares[k]*columns[X+3*(rows[k]+e)+c]
    for(let a=0;a<m;a++)way+=D[3*a+e]*turned[3*a+c]
    M[(Q+e)*size+P+c]=way;M[(P+c)*size+Q+e]=way
   }
  }
  return {own:order.map(({one})=>one.c),block:M}
 }
 /** As `give`, only along the directions in which the places are pushed: enough for locs that do not rub on each other, whose stems stay where they are.
  * @param {object[]} list - the touching places, each once [as in `give`]
  * @returns {object} {own, block: places squared numbers by rows, see `press` in coupling.js} [as in `give`]
  * @equation n^T J^T A^-1 J n, n = direction of a place
  * @source linear algebra; A is factored by `work`
  * @limits couple-straight
  */
 giveAlong(list){
  const {count,from,at,numbers:A}=this,size=list.length,M=new Float64Array(size*size),long=4*count
  if(columns.length<long*(size/4+1))columns=new Float64Array(2*long*(size/4+1))
  while(spots.length<size)spots.push(spotOf())
  const order=list.map((one,p)=>({one,spot:this.spread(one,spots[p])})).sort((p,q)=>p.spot.first-q.spot.first)
  // Always four places at a time; the first of them lies nearest to the root.
  for(let p=0;p<size;p+=4){
   const X=columns.subarray(p*count,p*count+long)
   X.fill(0)
   for(let n=0;n<4&&p+n<size;n++){
    const {one:{x,y,z},spot:{many,rows,shares}}=order[p+n]
    for(let k=0;k<many;k++){const r=4*rows[k]+n;X[r]+=shares[k]*x;X[r+4]+=shares[k]*y;X[r+8]+=shares[k]*z}
   }
   solveFour(A,from,at,X,count,order[p].spot.first)
  }
  for(let q=0;q<size;q++){
   const {one:{x,y,z},spot:{many,rows,shares}}=order[q]
   for(let p=0;p<=q;p++){
    const n=p&3,X=(p-n)*count+n
    let way=0
    for(let k=0;k<many;k++){const r=X+4*rows[k];way+=shares[k]*(x*columns[r]+y*columns[r+4]+z*columns[r+8])}
    M[q*size+p]=M[p*size+q]=way
   }
  }
  return {own:order.map(({one})=>one.c),block:M}
 }
 /** Adds the forces of the locs that the group touches to its solution.
  * @param {object[]} list - the touching places, with the force on the first loc of each pair [as in `give`, N]
  * @returns {undefined} changes side and load of its locs
  * @equation A^-1 J f, free necks as in `workNecks`
  * @source linear algebra
  * @limits none
  */
 lean(list){
  const {maps,necks,count,from,at,numbers:A,edge:E,lead:W,root:S}=this,m=6*necks.length,turns=new Float64Array(m)
  if(answer.length<count)answer=new Float64Array(2*count)
  const b=answer.fill(0,0,count)
  for(const one of list){
   const {many,rows,shares,neck:D}=this.spread(one,spot),f=one.force
   for(let k=0;k<many;k++)for(let c=0;c<3;c++)b[rows[k]+c]+=shares[k]*f[c]
   for(let a=0;a<m;a++)turns[a]+=D[3*a]*f[0]+D[3*a+1]*f[1]+D[3*a+2]*f[2]
  }
  solve(A,from,at,b,count)
  if(m){
   for(let a=0;a<m;a++)for(let g=0,s=a*count;g<count;g++)turns[a]-=E[s+g]*b[g]
   solveFull(S,m,turns)
   for(let a=0;a<m;a++)for(let g=0,s=a*count;g<count;g++)b[g]-=W[s+g]*turns[a]
   necks.forEach(({rod:{load}},t)=>{for(let a=0;a<6;a++)load[a]+=turns[6*t+a]})
  }
  for(const {rod:{side},to} of maps)for(let g=0;g<to.length;g++)side[g]+=b[to[g]]
 }
}
