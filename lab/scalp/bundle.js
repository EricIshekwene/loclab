// All hairs of one loc between their pores and the neck, the place above the skin
// where they are gathered into the loc. The neck moves as one solid piece.
//
// Who carries the load? Nothing here hands out shares. Every hair has its own
// length, angle, curl, thickness and root. When the neck moves, each hair is drawn
// out by its own amount and answers with its own pull. Tight hairs start first,
// loose hairs join later, so the load is uneven, as in combing tests (07-B01 to B04).
//
// Where does the looseness come from? The caller gives the length of each hair and
// the straight distance it spans. The difference is what has grown out since the
// loc was last tightened, plus the bends of the hair on its way into the loc.
// Growing hairs get longer, resting hairs do not. So resting hairs become the tight
// ones, and they are also the ones whose roots hold less.
//
// What does the pose we see at rest mean? It has been held for days or weeks, and
// washing sets curls to the shape they are held in (06-053, 06-024). So the drawn
// pose is the rest shape of every curl, with one correction: the loc's own weight
// already hangs on the hairs. Without it the neck would stand a little higher and
// more upright. `weight` finds that pose once. It is the one in which curls and
// standing hairs are free of load, so that in the drawn pose they carry the loc.
import {constantsOf} from './evidence.js'
import {Hold} from './hold.js'
import {gramForce,hairLaw,makeTies,readyPhase} from './strand.js'
import {quaternionOf,Turn} from './turn.js'

const {PI,abs,cos,hypot,max,min,pow,sin,sqrt}=Math
const fixed=constantsOf()

/** Straightest end distance over hair length that a drawn hair may have.
 * @returns {number} end distance over length [ratio]
 * @equation none, a cut on the input
 * @source assumption: a drawn hair that is straighter than this has no curl left to give
 * @limits bundle-short-hair
 */
export const straightest=.98

/** Pressing law of the skin under the end of the loc, for a loc that sinks onto its roots.
 * @returns {object} {soft, thickness, share, power, firm} [N/mm2, mm, ratio, none, N/mm2]
 * @equation p = E/h w + firm max(0, w/h - 0.10)^1.5
 * @source scalp plan L4: 02-S01 (E), crown thickness 5.76 mm, 09-D01 to 09-D04 (firm)
 * @limits bundle-seat
 */
export const seatLaw={thickness:5.76,share:fixed.pressSoftShare,power:fixed.pressExponent,firm:2.5}

// Working space of `descend`, reused so that thousands of small solves leave no waste.
const L=new Float64Array(36),K=new Float64Array(36)

/** Finds the step that lowers the energy of a small spring system.
 * @param {Float64Array} matrix - 6 x 6 stiffness, row by row [N/mm, N, N mm]
 * @param {Float64Array} missing - missing force and moment [N, N mm]
 * @param {number} reach - lever arm that makes turns comparable with shifts [mm]
 * @returns {object} {step, shift}: three shifts and three angles; stiffness that had to be added, 0 for a stable pose [mm, rad, ratio]
 * @equation (K + shift D) step = missing; shift = 0, 0.001, 0.01 ... until all Cholesky pivots of the even part of K + shift D are positive
 * @source textbook (modified Newton method)
 * @limits bundle-solver: the added stiffness changes the way to the balance, never the balance
 */
function descend(matrix,missing,reach){
 const base=(abs(matrix[0])+abs(matrix[7])+abs(matrix[14]))/3+1e-12,step=Float64Array.from(missing)
 for(let shift=0;;shift=shift?10*shift:1e-3){
  if(!(shift<1e15&&base<Infinity))throw Error('The stiffness of the neck is not a number')
  let positive=true
  for(let r=0;r<6&&positive;r++)for(let c=0;c<=r;c++){
   let sum=.5*(matrix[6*r+c]+matrix[6*c+r])
   if(r===c)sum+=shift*base*(r<3?1:reach*reach)
   for(let k=0;k<c;k++)sum-=L[6*r+k]*L[6*c+k]
   if(r!==c)L[6*r+c]=sum/L[7*c]
   else if(sum>1e-10*base*(r<3?1:reach*reach))L[7*r]=sqrt(sum)
   else{positive=false;break}
  }
  if(!positive)continue
  // The way down exists. The full matrix gives the best step, also when a moment makes it uneven.
  K.set(matrix)
  for(let r=0;r<6;r++)K[7*r]+=shift*base*(r<3?1:reach*reach)
  for(let c=0;c<6;c++)for(let r=c+1;r<6;r++){
   const part=K[6*r+c]/K[7*c]
   for(let k=c;k<6;k++)K[6*r+k]-=part*K[6*c+k]
   step[r]-=part*step[c]
  }
  for(let r=5;r>=0;r--){for(let k=r+1;k<6;k++)step[r]-=K[6*r+k]*step[k];step[r]/=K[7*r]}
  return {step,shift}
 }
}

/** All hairs between the skin and one loc.
 * @param {object} options - all inputs in one object [none]
 * @param {object} options.records - root records of the hairs of this loc: position, normal, wide, thin, holdFactor, phase, weak, u, v [mm, none, um, um, ratio, none, none, rad, rad]
 * @param {object} options.anchors - {point, origin, radius}: hair ends in the loc measured from the neck centre, 3 per hair; neck centre on the head; radius of the loc, worked out from the hair ends when left out [mm]. {axis, out}: direction of the loc and direction straight out of the skin; with them the built-in solver counts the turn of the neck as lean and winding, like skin.js, without them as one axis and one angle [none]
 * @param {Float64Array} options.contour - length of each hair between pore and loc [mm]
 * @param {Float64Array} options.chord - straight distance each hair spans in the drawn pose; worked out from the geometry when left out [mm]
 * @param {object} options.settings - scalp settings, see evidence.js [as named there]
 * @param {(number|Float64Array)} options.sheetGive - rise of the mesh node under one hair [mm/N]
 * @param {Float64Array} options.generation - number of the hair in its pore, 0 for the first [none]
 * @param {object} options.weight - {force, moment, known} that already hang on the neck in the drawn pose, or null; known: true when all that carries the loc at rest has been counted [N, N mm, none]
 * @param {(object|null)} options.hold - how the loc holds every hair, what `Hold` in hold.js takes; null for hairs that are fixed in the loc [N, mm, mm, N]
 * @returns {object} the bundle: law, settle, drop, fail, tear, loadShare, energy, reaction, rigidity, snapshot, restore and the arrays hairs, tension, alive, offset, standing. `atRest` is the force and moment to put on the neck in a solver that knows pulls only, so that the drawn pose stays where it is: add every further load to it. `support` is the push of the standing hairs on the neck in the drawn pose, which the weight has bent; it changes when hairs are lost. `prop` = {stiffness, turn, push} is the spring that helps them: its stiffness, the turn of the neck in which it is free of load as a unit quaternion w, x, y, z, and its push in the drawn pose, three forces (zero) and three moments. A solver that lets hairs push and stand puts weight, `support` and the push of `prop` on the neck [N, 0/1, mm, N/mm, N mm, N mm/rad, none]
 * @equation pull on the neck = sum of all pulls; moment = sum of arm x pull; each pull by laws L8, L9 and L10 in series
 * @source scalp plan L8 to L12, see strand.js
 * @limits bundle-rest-shape, bundle-short-hair, bundle-solid-neck, bundle-straight, bundle-origin, bundle-rest-lean, bundle-prop, bundle-standing
 */
export function createBundle({records,anchors,contour,chord=null,settings,sheetGive=0,generation=null,weight=null,hold:held=null}){
 const count=contour.length,pore=records.position,local=anchors.point,origin=anchors.origin??null
 if(records.wide.length!==count||local.length!==3*count||pore.length!==3*count)throw RangeError('Every hair needs a pore, a length and an end in the loc')
 if(!origin&&!chord)throw RangeError('Give the straight distance of every hair or the place of the neck')
 const distance=new Float64Array(count),way=new Float64Array(3*count),arm=Float64Array.from(local)
 const tension=new Float64Array(count),stiffness=new Float64Array(count),offset=new Float64Array(count),alive=new Uint8Array(count).fill(1)
 const pose={shift:new Float64Array(3),turn:Float64Array.of(1,0,0,0,1,0,0,0,1)}
 if(origin)place()
 const span=Float64Array.from(chord??distance),length=Float64Array.from(contour),rest=new Float64Array(count),drawn=new Float64Array(count)
 let lengthened=0
 for(let i=0;i<count;i++){
  if(!(length[i]>0&&span[i]>0))throw RangeError(`Hair ${i} has a length of ${length[i]} mm and spans ${span[i]} mm`)
  if(origin&&abs(span[i]-distance[i])>.5)throw RangeError(`Hair ${i} spans ${distance[i]} mm between pore and loc, but its given distance is ${span[i]} mm`)
  if(length[i]*straightest<span[i]){length[i]=span[i]/straightest;lengthened++}
  // A curl held open for weeks takes the open shape. A hair with more length than
  // its curl can take up hangs loose, and starts to pull only at 0.39 of its length.
  drawn[i]=span[i]/length[i];rest[i]=max(fixed.coilRest,drawn[i])
 }
 const rest3=way.slice(),hairs=hairLaw(records,settings,{contour:length,generation}),hold=held&&new Hold(held),ties=makeTies({hairs,contour:length,rest,sheetGive,hold})
 const strength=Float64Array.from(hairs.hold,(hold,i)=>min(hold,hairs.breakN[i]))
 const residual=new Float64Array(6),matrix=new Float64Array(36),support=new Float64Array(6),standing=new Float64Array(36)
 // stalks: the share of every single hair in `standing`. firm: `standing` without the hairs that are ready to fall. aid: spring of the prop against moving aside. rise: how far the weight has moved the neck. prop: see `hang`.
 const stalks=new Float64Array(origin?36*count:0),aid=new Float64Array(3),firm=new Float64Array(36),rise=new Float64Array(6),left=new Float64Array(6),prop={stiffness:0,turn:Float64Array.of(1,0,0,0),push:new Float64Array(6)},upright=Float64Array.of(1,0,0,0,1,0,0,0,1),leaned=new Float64Array(9)
 // How the neck is turned, as the running scalp counts it.
 const lay=anchors.axis?new Turn(anchors):null,moved=new Float64Array(6),own=new Float64Array(3),curl=new Float64Array(9)
 const pads=[],padPush=new Float64Array(6),padSlope=new Float64Array(6),padArm=new Float64Array(18)
 let outward=null,height=0,reach=1,padArea=0,seatN=0
 if(origin){
  // Mean direction out of the skin, height of the neck over the pores, and the lever arm of the hairs.
  const n=[0,0,0],middle=[0,0,0]
  for(let i=0;i<count;i++)for(let a=0;a<3;a++){n[a]+=records.normal?records.normal[3*i+a]:way[3*i+a];middle[a]+=pore[3*i+a]/count}
  const size=hypot(...n)
  outward=n.map(x=>x/size)
  height=outward.reduce((sum,x,a)=>sum+x*(origin[a]-middle[a]),0)
  let arms=0,wide=0
  for(let i=0;i<count;i++){
   const across=outward[0]*local[3*i]+outward[1]*local[3*i+1]+outward[2]*local[3*i+2],square=local[3*i]**2+local[3*i+1]**2+local[3*i+2]**2
   arms+=square/count;wide+=(square-across**2)/count
  }
  reach=max(1,sqrt(arms))
  // Ends spread evenly over a round neck have a mean square distance of half its radius squared.
  // Six pads on a ring at 0.71 of the radius stand for the flat end of the loc: same area, same stiffness against tilting.
  const radius=anchors.radius??sqrt(2*wide),aside=abs(outward[0])<.8?[1,0,0]:[0,1,0],lean=outward[0]*aside[0]+outward[1]*aside[1]
  const e=aside.map((x,a)=>(x-lean*outward[a])/sqrt(1-lean*lean)),g=[outward[1]*e[2]-outward[2]*e[1],outward[2]*e[0]-outward[0]*e[2],outward[0]*e[1]-outward[1]*e[0]]
  padArea=Math.PI*radius*radius/6
  for(let k=0;k<6;k++)pads.push(e.map((x,a)=>radius*Math.SQRT1_2*(x*cos(k*Math.PI/3)+g[a]*sin(k*Math.PI/3))))
  for(let i=0;i<count;i++)stand(i)
  addUp()
 }

 /** Works out the sideways stiffness of one hair, which leaves the skin at a fixed angle and is held in the loc.
  * @param {number} i - number of the hair [none]
  * @returns {undefined} fills its 6 x 6 numbers in `stalks` [N/mm, N, N mm]
  * @equation energy = 2B/c^3 (3 u.u - 3c u.s + c^2 s.s), u = sideways shift of the end, s = change of its slope, c = distance, B = E I x0
  * @source rod clamped at both ends; a coil bends like a rod whose stiffness is E I times its pitch x0
  * @limits bundle-standing: for the drawn pose, not updated while hairs straighten
  */
 function stand(i){
  const j=3*i,d=rest3.subarray(j,j+3),c=span[i],[x,y,z]=local.subarray(j,j+3),B=hairs.bending[i]*rest[i],w=4*B/c**3
  // Rows of u and s for the six movements of the neck.
  const u=[],shifts=[[1,0,0],[0,1,0],[0,0,1],[0,-z,y],[z,0,-x],[-y,x,0]],slopes=[[0,0,0],[0,0,0],[0,0,0],[0,-d[2],d[1]],[d[2],0,-d[0]],[-d[1],d[0],0]]
  for(const v of shifts){const along=v[0]*d[0]+v[1]*d[1]+v[2]*d[2];u.push(v.map((q,a)=>q-along*d[a]))}
  /** Dot product of two vectors.
   * @param {number[]} a - first vector [none]
   * @param {number[]} b - second vector [none]
   * @returns {number} sum of the three products [none]
   * @equation a . b
   * @source algebra
   * @limits none
   */
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  for(let r=0;r<6;r++)for(let k=0;k<6;k++)stalks[36*i+6*r+k]=w*(3*dot(u[r],u[k])-1.5*c*(dot(u[r],slopes[k])+dot(slopes[r],u[k]))+c*c*dot(slopes[r],slopes[k]))
 }

 /** Adds up the sideways stiffness of the hairs that are there, always in the order of their numbers. A sum of rounded numbers depends on its order: taken off one by one as they came out, a case that was saved in the middle of a pull went on with other last digits than the case itself.
  * @returns {undefined} fills the 6 x 6 matrices `standing` and `firm`, the second without the hairs that are ready to fall [N/mm, N, N mm]
  * @equation S = sum of the shares of the single hairs + spring of the prop against moving aside
  * @source `stand`, `hang`
  * @limits bundle-standing, bundle-ready-loose
  */
 function addUp(){
  standing.fill(0);firm.fill(0)
  for(let i=0;i<count;i++)if(alive[i]){const at=36*i,stays=records.phase[i]!==readyPhase;for(let k=0;k<36;k++){const part=stalks[at+k];standing[k]+=part;if(stays)firm[k]+=part}}
  for(let a=0;a<3;a++){standing[7*a]+=aid[a];firm[7*a]+=aid[a]}
 }

 /** Push of the standing hairs in the drawn pose. The weight of the loc has bent them.
  * @returns {undefined} fills `support` [N, N mm]
  * @equation support = - S rise - left, S = sideways stiffness of the hairs that are there and not ready to fall, left = what the search of `hang` has left over (below 1e-9 of the weight)
  * @source `stand`, `hang`
  * @limits bundle-standing, bundle-ready-loose
  */
 function bent(){for(let r=0;r<6;r++){let sum=left[r];for(let k=0;k<6;k++)sum+=firm[6*r+k]*rise[k];support[r]=-sum}}

 /** Takes a hair out for good: it has failed or was cut.
  * @param {number} i - number of the hair [none]
  * @returns {undefined} the hair no longer pulls, pushes or stands
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 function drop(i){
  if(!alive[i])return
  alive[i]=0;tension[i]=0;stiffness[i]=0
  if(origin){addUp();bent()}
 }

 /** Puts the hair ends where the present pose of the neck has them.
  * @returns {undefined} fills distance, way and arm [mm, none, mm]
  * @equation end = neck + shift + turn x local; distance = |end - pore|
  * @source geometry
  * @limits bundle-solid-neck, bundle-straight
  */
 function place(){
  const {shift,turn}=pose,[ox,oy,oz]=origin
  for(let i=0,j=0;i<count;i++,j+=3){
   const a=local[j],b=local[j+1],c=local[j+2]
   const x=turn[0]*a+turn[1]*b+turn[2]*c,y=turn[3]*a+turn[4]*b+turn[5]*c,z=turn[6]*a+turn[7]*b+turn[8]*c
   const dx=ox+shift[0]+x-pore[j],dy=oy+shift[1]+y-pore[j+1],dz=oz+shift[2]+z-pore[j+2],far=sqrt(dx*dx+dy*dy+dz*dz)
   arm[j]=x;arm[j+1]=y;arm[j+2]=z;distance[i]=far
   way[j]=dx/far;way[j+1]=dy/far;way[j+2]=dz/far
  }
 }

 /** Lets hairs that are squeezed shorter than their rest shape push back.
  * @param {Float64Array} reachOf - distance of every hair [mm]
  * @param {Float64Array} force - pulls; loose hairs get a small negative number [N]
  * @param {Float64Array} slope - stiffness; loose hairs get that of their coil [N/mm]
  * @param {number} start - first place in the arrays [none]
  * @returns {number} sum of all pushes, not positive [N]
  * @equation the coil law of L8 below the drawn span: F = Fc (((1 - x0)/(1 - x))^0.8 - 1) < 0
  * @source assumption: the same spring works both ways; no test of squeezed hair was found
  * @limits bundle-push: at most about a third of Fc per hair
  */
 function push(reachOf,force,slope,start=0){
  let sum=0
  for(let i=0,j=start;i<count;i++,j++){
   if(!alive[i]||force[j]>0)continue
   // Between its drawn span and 0.39 of its length a truly loose hair neither pulls nor pushes. Nor does one that the loc has let out, as long as it has slack.
   const ratio=max(0,(reachOf[j]+offset[i])/length[i])
   if(ratio>drawn[i]&&(drawn[i]<rest[i]||hold))continue
   const grown=pow((1-drawn[i])/(1-ratio),fixed.coilExponent)
   force[j]=ties.coilN[i]*(grown-1)
   slope[j]=fixed.coilExponent*ties.coilN[i]*grown/((1-ratio)*length[i])
   sum+=force[j]
  }
  return sum
 }

 /** Pull and stiffness of every hair for given distances. Called by the skin solver many times per step.
  * @param {Float64Array} extension - distance from skin point to loc point, one per hair [mm]
  * @param {Float64Array} force - filled with the pull [N]
  * @param {Float64Array} slope - filled with the slope of the pull [N/mm]
  * @param {object} options - may be left out [none]
  * @param {number} options.start - place of the first hair of this loc in the arrays [none]
  * @param {boolean} options.push - true lets squeezed hairs push back [none]
  * @returns {number} sum of all pulls of this loc [N]
  * @equation laws L8, L9 and L10 in series
  * @source strand.js, `makeTies`
  * @limits tension only unless `push` is asked for; hairs that have failed give 0 and 0
  */
 function law(extension,force,slope,{start=0,push:squeezed=false}={}){
  const sum=ties.at(extension,force,slope,{start,offset,alive})
  for(let i=0;i<count;i++)tension[i]=force[start+i]
  return squeezed?sum+push(extension,force,slope,start):sum
 }

 /** Notes in a balance that was found how far the loc has let out every hair.
  * @param {ArrayLike<number>} extension - distance from skin point to loc point, one per hair [mm]
  * @returns {number} largest length that a hair has come out further, 0 for hairs that are fixed in the loc [mm]
  * @equation see `take` in strand.js
  * @source hold.js
  * @limits hold-plastic, hold-late
  */
 function take(extension){return ties.take(extension,{offset,alive})}

 /** Adds up what is missing for balance in the present pose.
  * @param {Float64Array} load - force and moment on the neck [N, N mm]
  * @returns {number} size of what is missing, moments divided by the lever arm of the hairs [N]
  * @equation missing = load + support + seat - standing x movement - sum(pull) ; missing moment = moment + push of the prop - sum(arm x pull); push of the prop = - k sin(angle) axis = - k/2 (Q - Q^T) as a vector, Q = turn from the pose in which it is free of load. With lean and winding the moments of support and standing act on these two: times map^T, see `moment` in turn.js
  * @source statics of a solid body
  * @limits bundle-seat, bundle-prop, bundle-winding
  */
 function balance(load){
  place()
  ties.at(distance,tension,stiffness,{offset,alive});push(distance,tension,stiffness)
  moved.set(pose.shift);moved.set(lay?lay.read(quaternionOf(pose.turn)).at:turned(),3)
  for(let a=0;a<6;a++){
   residual[a]=load[a]+support[a]
   for(let k=0;k<6;k++)residual[a]-=standing[6*a+k]*moved[k]
  }
  if(lay){
   for(let a=0;a<3;a++)own[a]=residual[3+a]-load[3+a]
   lay.moment(own,own)
   for(let a=0;a<3;a++)residual[3+a]=load[3+a]+own[a]
  }
  if(prop.stiffness){
   const t=pose.turn,Q=leaned,half=prop.stiffness/2
   for(let r=0;r<3;r++)for(let c=0;c<3;c++)Q[3*r+c]=t[3*r]*upright[3*c]+t[3*r+1]*upright[3*c+1]+t[3*r+2]*upright[3*c+2]
   residual[3]-=half*(Q[7]-Q[5]);residual[4]-=half*(Q[2]-Q[6]);residual[5]-=half*(Q[3]-Q[1])
  }
  for(let i=0,j=0;i<count;i++,j+=3){
   const f=tension[i],x=f*way[j],y=f*way[j+1],z=f*way[j+2],a=arm[j],b=arm[j+1],c=arm[j+2]
   residual[0]-=x;residual[1]-=y;residual[2]-=z
   residual[3]-=b*z-c*y;residual[4]-=c*x-a*z;residual[5]-=a*y-b*x
  }
  seatN=0
  for(let k=0;k<6;k++){
   const [a,b,c]=pads[k],t=pose.turn,x=t[0]*a+t[1]*b+t[2]*c,y=t[3]*a+t[4]*b+t[5]*c,z=t[6]*a+t[7]*b+t[8]*c
   const sunk=-height-outward[0]*(pose.shift[0]+x)-outward[1]*(pose.shift[1]+y)-outward[2]*(pose.shift[2]+z),over=max(0,sunk/seatLaw.thickness-seatLaw.share)
   padArm.set([x,y,z],3*k);padPush[k]=padSlope[k]=0
   if(sunk<=0)continue
   const push=padArea*(settings.skinSoftness*.001/seatLaw.thickness*sunk+seatLaw.firm*settings.pressStiffness*pow(over,seatLaw.power)),[p,q,r]=outward
   padPush[k]=push;seatN+=push
   padSlope[k]=padArea/seatLaw.thickness*(settings.skinSoftness*.001+seatLaw.firm*settings.pressStiffness*seatLaw.power*pow(over,seatLaw.power-1))
   residual[0]+=push*p;residual[1]+=push*q;residual[2]+=push*r
   residual[3]+=push*(y*r-z*q);residual[4]+=push*(z*p-x*r);residual[5]+=push*(x*q-y*p)
  }
  return hypot(residual[0],residual[1],residual[2],residual[3]/reach,residual[4]/reach,residual[5]/reach)
 }

 /** How the missing load changes when the neck moves a little.
  * @returns {undefined} fills the 6 x 6 matrix [N/mm, N, N mm]
  * @equation K = sum of G^T (k d d^T + f/e (1 - d d^T)) G + turning of the arms, G = [1, -arm x]; prop: k/2 (trace(Q) 1 - Q) for the turns, Q as in `balance`
  * @source derivative of `balance`, checked against differences in the test
  * @limits none
  */
 function tangent(){
  const m=matrix
  m.fill(0)
  /** Adds one spring between the neck and a fixed point.
   * @param {number} along - stiffness along the spring minus `across` [N/mm]
   * @param {number} across - stiffness against swinging sideways, pull over length [N/mm]
   * @param {number} f - pull of the spring on the neck, negative for a push [N]
   * @param {number} dx - direction of the pull, from the fixed point to the neck [none]
   * @param {number} dy - same, second number [none]
   * @param {number} dz - same, third number [none]
   * @param {number} x - arm from the neck centre [mm]
   * @param {number} y - same, second number [mm]
   * @param {number} z - same, third number [mm]
   * @returns {undefined} adds to the matrix [N/mm, N, N mm]
   * @equation P = along d d^T + across 1; blocks P, -P [arm], [arm] P, -[arm] P [arm] + arm g^T - (arm.g) 1 with g = f d
   * @source as `tangent`
   * @limits none
   */
  const add=(along,across,f,dx,dy,dz,x,y,z)=>{
   const xx=along*dx*dx+across,xy=along*dx*dy,xz=along*dx*dz,yy=along*dy*dy+across,yz=along*dy*dz,zz=along*dz*dz+across
   // Columns of -P [arm]: what a small turn does to the pull.
   const a3=y*xz-z*xy,a4=z*xx-x*xz,a5=x*xy-y*xx,b3=y*yz-z*yy,b4=z*xy-x*yz,b5=x*yy-y*xy,c3=y*zz-z*yz,c4=z*xz-x*zz,c5=x*yz-y*xz
   m[0]+=xx;m[1]+=xy;m[2]+=xz;m[3]+=a3;m[4]+=a4;m[5]+=a5
   m[7]+=yy;m[8]+=yz;m[9]+=b3;m[10]+=b4;m[11]+=b5
   m[14]+=zz;m[15]+=c3;m[16]+=c4;m[17]+=c5
   const px=f*dx,py=f*dy,pz=f*dz,dot=x*px+y*py+z*pz
   m[21]+=y*c3-z*b3+x*px-dot;m[22]+=y*c4-z*b4+x*py;m[23]+=y*c5-z*b5+x*pz
   m[27]+=z*a3-x*c3+y*px;m[28]+=z*a4-x*c4+y*py-dot;m[29]+=z*a5-x*c5+y*pz
   m[33]+=x*b3-y*a3+z*px;m[34]+=x*b4-y*a4+z*py;m[35]+=x*b5-y*a5+z*pz-dot
  }
  for(let i=0,j=0;i<count;i++,j+=3){
   const f=tension[i],across=f/distance[i]
   if(f||stiffness[i])add(stiffness[i]-across,across,f,way[j],way[j+1],way[j+2],arm[j],arm[j+1],arm[j+2])
  }
  for(let k=0;k<6;k++)if(padPush[k])add(padSlope[k],0,-padPush[k],...outward,...padArm.subarray(3*k,3*k+3))
  m[6]=m[1];m[12]=m[2];m[13]=m[8]
  for(let r=3;r<6;r++)for(let c=0;c<3;c++)m[r*6+c]=m[c*6+r]
  if(lay)lean(m);else follow(m)
  if(prop.stiffness){const Q=leaned,half=prop.stiffness/2,sum=Q[0]+Q[4]+Q[8];for(let r=0;r<3;r++)for(let c=0;c<3;c++)m[6*(3+r)+3+c]+=half*((r===c?sum:0)-Q[3*r+c])}
 }

 /** Adds the stiffness of the standing hairs for a turn that is counted as one axis and one angle.
  * @param {Float64Array} m - 6 x 6 matrix by rows, changed in place [N/mm, N, N mm]
  * @returns {undefined} adds to m
  * @equation m += S (1, D), D = how the axis times the angle changes with a further small turn
  * @source derivative of `turned`; for a large turn the last three columns follow the turning axis
  * @limits none
  */
 function follow(m){
  const [x,y,z]=turned(),angle=hypot(x,y,z),bow=angle>1e-3?1/angle**2-(1+cos(angle))/(2*angle*sin(angle)):1/12
  const D=[1-bow*(y*y+z*z),z/2+bow*x*y,-y/2+bow*x*z,-z/2+bow*x*y,1-bow*(x*x+z*z),x/2+bow*y*z,y/2+bow*x*z,-x/2+bow*y*z,1-bow*(x*x+y*y)]
  for(let r=0;r<6;r++)for(let c=0;c<3;c++){m[6*r+c]+=standing[6*r+c];for(let k=0;k<3;k++)m[6*r+3+c]+=standing[6*r+3+k]*D[3*k+c]}
 }

 /** Adds the stiffness of the standing hairs for a turn that is counted as lean and winding.
  * @param {Float64Array} m - 6 x 6 matrix by rows, changed in place [N/mm, N, N mm]
  * @returns {undefined} adds to m
  * @equation m += B^T S B + bend(S movement - support), B = (1, map), see turn.js
  * @source `springStiffness` in skin.js, the same spring
  * @limits none
  */
 function lean(m){
  const J=lay.map,B=new Float64Array(36),H=new Float64Array(36)
  B[0]=B[7]=B[14]=1
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)B[6*(3+r)+3+c]=J[3*r+c]
  for(let r=0;r<6;r++)for(let c=0;c<6;c++)for(let k=0;k<6;k++)H[6*r+c]+=standing[6*r+k]*B[6*k+c]
  for(let r=0;r<6;r++)for(let c=0;c<6;c++)for(let k=0;k<6;k++)m[6*r+c]+=B[6*k+r]*H[6*k+c]
  for(let r=0;r<3;r++){own[r]=-support[3+r];for(let k=0;k<6;k++)own[r]+=standing[6*(3+r)+k]*moved[k]}
  lay.bend(own,curl)
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)m[6*(3+r)+3+c]+=curl[3*r+c]
 }

 /** Moves the neck by a small step from a given pose.
  * @param {object} from - {shift, turn} [mm, none]
  * @param {Float64Array} step - three shifts and three angles [mm, rad]
  * @param {number} part - share of the step to take [ratio]
  * @returns {undefined} changes `pose`
  * @equation turn = exp(part x angles) x turn (Rodrigues); below 1e-9 rad the first terms of the series are used
  * @source geometry
  * @limits bundle-tiny-turn
  */
 function move(from,step,part){
  for(let a=0;a<3;a++)pose.shift[a]=from.shift[a]+part*step[a]
  const x=part*step[3],y=part*step[4],z=part*step[5],angle=hypot(x,y,z),s=angle>1e-9?sin(angle)/angle:1,c=angle>1e-9?(1-cos(angle))/angle**2:.5
  const q=[1-c*(y*y+z*z),c*x*y-s*z,c*x*z+s*y,c*x*y+s*z,1-c*(x*x+z*z),c*y*z-s*x,c*x*z-s*y,c*y*z+s*x,1-c*(x*x+y*y)],t=from.turn
  for(let r=0;r<3;r++)for(let k=0;k<3;k++)pose.turn[3*r+k]=q[3*r]*t[k]+q[3*r+1]*t[3+k]+q[3*r+2]*t[6+k]
 }

 /** Walks downhill in energy from the present pose to the balance under one load.
  * @param {Float64Array} load - force and moment on the neck [N, N mm]
  * @param {number} goal - size of the missing load at which to stop [N]
  * @param {number} most - largest number of steps [none]
  * @returns {object} {missing, steps} [N, none]
  * @equation Newton steps; each is cut while the missing load points back against it, which means that the lowest energy on that line was passed
  * @source textbook (line search on the work of the missing load)
  * @limits bundle-solver
  */
 function walk(load,goal,most){
  let missing=balance(load),steps=0
  while(missing>goal&&steps<most){
   steps++
   tangent()
   const {step}=descend(matrix,residual,reach),from={shift:pose.shift.slice(),turn:pose.turn.slice()}
   /** Work of the missing load along the step: positive while the energy still falls.
    * @returns {number} work [N mm]
    * @equation missing . step
    * @source statics
    * @limits none
    */
   const work=()=>residual.reduce((sum,x,a)=>sum+x*step[a],0)
   const first=work()
   let part=min(1,stepLimit/(hypot(step[0],step[1],step[2])+reach*hypot(step[3],step[4],step[5])))
   for(let tries=0;tries<20;tries++){
    move(from,step,part);missing=balance(load)
    const now=work()
    if(now>=-.5*first)break
    part*=max(.25,first/(first-now))
   }
  }
  return {missing,steps}
 }

 /** Balance of a loc that nobody touches, under any force and moment, on a skin that does not move.
  * @param {number[]} force - all forces on the neck together, weight included [N]
  * @param {number[]} moment - moment about the neck centre [N mm]
  * @param {object} options - may be left out [none]
  * @param {number} options.most - largest number of steps [none]
  * @returns {object} {tension, shift, turn, seatN, steps, converged, stable, missingN, free}: pull per hair (negative = pushes; the same list is filled again by the next call), movement of the neck from the drawn pose, turn as a rotation vector, force on the skin under the loc, true when a small push does not make it fall over [N, mm, rad, N, none, none, none, N, none]
  * @equation sum of pulls = force; sum of arm x pull = moment
  * @source statics of a solid body
  * @limits bundle-solver, bundle-push, bundle-seat, bundle-still-skin
  */
 function settle(force,moment=[0,0,0],{most=60}={}){
  if(!origin)throw Error('settle needs anchors.origin, the place of the neck on the head')
  const load=Float64Array.of(...force,...moment),goal=1e-9+1e-7*hypot(...force,...moment.map(x=>x/reach))
  if(!alive.some(Boolean))return {tension,shift:[...pose.shift],turn:turned(),seatN:0,steps:0,converged:false,stable:false,missingN:hypot(...force),free:true}
  // Start from the last pose: it is close when the head tilts slowly.
  let {missing,steps}=walk(load,goal,most)
  if(!(missing<=goal)){
   // Start again from the drawn pose and raise the load bit by bit. This also heals a broken pose.
   pose.shift.fill(0);pose.turn.set([1,0,0,0,1,0,0,0,1])
   for(const part of [.003,.01,.03,.1,.3,1]){
    const next=walk(load.map((x,a)=>part*x-(1-part)*(support[a]+prop.push[a])),part<1?1e-3*goal/1e-7*part:goal,most)
    missing=next.missing;steps+=next.steps
   }
  }
  tangent()
  return {tension,shift:[...pose.shift],turn:turned(),seatN,steps,converged:missing<=goal,stable:!descend(matrix,residual,reach).shift,missingN:missing,free:false}
 }

 /** Stiffness of the whole neck in the present pose, with the skin held still.
  * @returns {Float64Array} 6 x 6 matrix, row by row: force and moment on the neck per shift and turn [N/mm, N, N mm]
  * @equation derivative of minus `reaction`
  * @source as `tangent`, checked against differences of `reaction` in the test
  * @limits needs anchors.origin
  */
 function rigidity(){
  balance(new Float64Array(6));tangent()
  return matrix.slice()
 }

 /** Turn of the neck from the drawn pose as one vector.
  * @returns {number[]} axis times angle [rad]
  * @equation logarithm of the rotation matrix
  * @source geometry
  * @limits loses its axis at half a turn
  */
 function turned(){
  const t=pose.turn,x=t[7]-t[5],y=t[2]-t[6],z=t[3]-t[1],size=hypot(x,y,z),angle=Math.atan2(size,t[0]+t[4]+t[8]-1)
  return size>1e-12?[x,y,z].map(v=>v*angle/size):[0,0,0]
 }

 /** Hangs the loc's own weight on its root hairs: finds the pose from which the weight has moved the neck into the drawn one.
  * The hairs carry everything they can. They tilt when the neck turns, and also when it moves aside. When one of the two would have to be more than `most`, a prop beside them helps against it, just as much as it takes to keep that angle.
  * @param {number[]} force - weight of the loc and other steady loads [N]
  * @param {number[]} moment - their moment about the neck centre [N mm]
  * @param {number} most - largest angle of each kind, from `leanLimit` [rad]
  * @returns {object} {stretchMm, way, riseMm, leanDeg, propNmm, propN, missingN}: largest stretch or squeeze of a hair under the weight; movement of the neck from the pose without weight into the drawn one, three shifts and three angles, and the size of both; moment and force that the prop holds; what the search has left over, which a constant push then holds [mm; mm, rad; mm, deg; N mm, N; N]
  * @equation lowest energy over q = (shift, turn) of sum U_i(J_i . q) + q^T S q / 2 - weight . q under |turn| <= most and |shift| / l <= most, l = mean length of the root hairs; so sum f_i J_i + S q + (p shift / l^2, p' turn) = weight with p, p' >= 0, each 0 below its limit. f = law of a hair, J = (direction, arm x direction) and 0 for a hair that is ready to fall, S = sideways stiffness of the other hairs. The prop is a spring p / l^2 against moving aside, and k sin(angle) against turning with k = p' |turn| / sin|turn|
  * @source scalp plan, rule "rest state is the pose we see"; p and p' in turns by Newton's method on 1/angle - 1/most, as for the step of a trust region (More and Sorensen 1981, Argonne ANL-81-83, https://inldigitallibrary.inl.gov/Reports/ANL-81-83.pdf)
  * @limits bundle-rest-lean, bundle-prop, bundle-ready-loose
  */
 function hang(force,moment,most){
  const load=[...force,...moment],J=new Float64Array(6*count),goal=1e-12+1e-11*hypot(...force,...moment.map(x=>x/reach))
  place()
  // A hair that is ready to fall has slid out until it was slack: it keeps its row of zeros.
  for(let i=0,j=0;i<count;i++,j+=3)if(records.phase[i]!==readyPhase)J.set([way[j],way[j+1],way[j+2],arm[j+1]*way[j+2]-arm[j+2]*way[j+1],arm[j+2]*way[j]-arm[j]*way[j+2],arm[j]*way[j+1]-arm[j+1]*way[j]],6*i)
  // Help against moving aside and against turning. What both count as tilt of the root hairs: shift / their length, and the turn as it is.
  const help=[0,0]
  const thin=(count/length.reduce((sum,x)=>sum+x,0))**2,share=[thin,thin,thin,1,1,1]
  /** Fills the stretch of all hairs for one movement of the neck and adds up what is missing.
   * @param {ArrayLike<number>} at - three shifts and three angles [mm, rad]
   * @returns {number} size of the missing load [N]
   * @equation missing = weight - sum f_i J_i - S q - (p shift / l^2, p' turn)
   * @source as `hang`
   * @limits none
   */
  const miss=at=>{
   for(let i=0;i<count;i++){offset[i]=0;for(let a=0;a<6;a++)offset[i]+=J[6*i+a]*at[a]}
   ties.at(distance,tension,stiffness,{offset,alive});push(distance,tension,stiffness)
   for(let a=0;a<6;a++){
    residual[a]=load[a]-help[a/3|0]*share[a]*at[a]
    for(let k=0;k<6;k++)residual[a]-=firm[6*a+k]*at[k]
    for(let i=0;i<count;i++)residual[a]-=tension[i]*J[6*i+a]
   }
   return hypot(residual[0],residual[1],residual[2],residual[3]/reach,residual[4]/reach,residual[5]/reach)
  }
  /** Goes downhill in energy to the balance with the present prop.
   * @returns {number} size of the load that is still missing [N]
   * @equation Newton steps, each cut while the missing load points back against it, as in `walk`
   * @source as `walk`
   * @limits bundle-solver
   */
  const sink=()=>{
   let missing=miss(rise)
   for(let round=0;round<80&&missing>goal;round++){
    slope()
    const {step}=descend(matrix,residual,reach),from=rise.slice(),first=step.reduce((sum,x,a)=>sum+x*residual[a],0)
    let part=min(1,stepLimit/(hypot(step[0],step[1],step[2])+reach*hypot(step[3],step[4],step[5])))
    for(let tries=0;tries<20;tries++){
     for(let a=0;a<6;a++)rise[a]=from[a]+part*step[a]
     missing=miss(rise)
     const now=step.reduce((sum,x,a)=>sum+x*residual[a],0)
     if(now>=-.5*first)break
     part*=max(.25,first/(first-now))
    }
   }
   return missing
  }
  /** Stiffness of hairs and prop together at the present movement.
   * @returns {undefined} fills `matrix` [N/mm, N, N mm]
   * @equation sum k_i J_i J_i^T + S + diag(p / l^2, p')
   * @source derivative of `miss`
   * @limits none
   */
  const slope=()=>{
   matrix.set(firm)
   for(let i=0;i<count;i++)for(let r=0;r<6;r++)for(let c=0;c<6;c++)matrix[6*r+c]+=stiffness[i]*J[6*i+r]*J[6*i+c]
   for(let a=0;a<6;a++)matrix[7*a]+=help[a/3|0]*share[a]
  }
  /** How far the weight has tilted the root hairs.
   * @param {number} kind - 0 by moving the neck aside, 1 by turning it [none]
   * @returns {number} angle [rad]
   * @equation |shift| / mean length of the hairs, or |turn|
   * @source as `hang`
   * @limits bundle-rest-lean
   */
  const tilt=kind=>sqrt([0,1,2].reduce((sum,a)=>sum+share[3*kind+a]*rise[3*kind+a]**2,0))
  /** Does this kind of tilt need more help, or less?
   * @param {number} kind - as in `tilt` [none]
   * @returns {boolean} false when it is below its limit without help, or right at it with help
   * @equation |angle / most - 1| > 1e-9
   * @source as `hang`
   * @limits bundle-solver
   */
  const wrong=kind=>help[kind]>0?abs(tilt(kind)/most-1)>1e-9:tilt(kind)>most
  let missing=sink()
  // The hairs alone would tilt too far: find the help that keeps them at the largest angle.
  for(let round=0;round<40&&(wrong(0)||wrong(1));round++)for(const kind of [1,0])if(wrong(kind)){
   slope()
   const push=Float64Array.from(rise,(x,a)=>(a/3|0)===kind?share[a]*x:0),{step}=descend(matrix,push,reach),soft=step.reduce((sum,x,a)=>sum+x*push[a],0),angle=tilt(kind) // not a limit: picks the three numbers of this kind
   help[kind]=max(0,help[kind]+(angle/most-1)*angle*angle/soft)
   missing=sink()
  }
  left.set(residual)
  ties.rested(distance,offset,alive)
  const [aside,turned]=help,angle=tilt(1)
  // Against moving aside the prop is a part of the standing hairs from here on.
  for(let a=0;a<3;a++)aid[a]=aside*share[a]
  addUp()
  if(turned){
   const s=sin(angle/2)/angle
   prop.stiffness=turned*angle/sin(angle);prop.turn.set([cos(angle/2),-s*rise[3],-s*rise[4],-s*rise[5]])
   for(let a=3;a<6;a++)prop.push[a]=-turned*rise[a]
   const [w,x,y,z]=prop.turn
   upright.set([1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)])
  }
  bent()
  return {stretchMm:offset.reduce((a,b)=>max(a,abs(b)),0),way:Array.from(rise),riseMm:hypot(rise[0],rise[1],rise[2]),leanDeg:angle*180/PI,propNmm:turned*angle,propN:aside*share[0]*hypot(rise[0],rise[1],rise[2]),missingN:missing}
 }

 /** Lets hairs fail one after another, the most overloaded one first, and shares the load anew each time.
  * @param {object} options - all inputs in one object [none]
  * @param {number[]} options.force - load on the neck for the built-in solver [N]
  * @param {number[]} options.moment - its moment about the neck centre [N mm]
  * @param {number} options.handN - pull of the hand [N]
  * @param {number} options.gripN - pull at which the hand slips along the loc [N]
  * @param {Function} options.resolve - own solver, called with the events so far after every failure; returns {extension, handN, enough}: distance of every hair in its balance, pull of the hand, and true when no further hair shall fail in this call [mm, N, none]
  * @param {Float64Array} options.extension - distance of every hair in the balance your solver stands in now; without it the pulls of the last call of `law` count [mm]
  * @param {number} options.most - largest number of events [none]
  * @param {number} options.perSolve - failures between two solves [none]
  * @returns {Array} events {type, hair, forceN, arcMm} in order, with the marks solves, capped, stillOver, unsettled and free; type is slip (hand), break (hair) or release (root); a hair that the loc holds less than its root does not fail, it slides; arcMm = length of the stub [N, mm, none]
  * @equation next to fail = largest pull / min(hold, snapping force) above 1
  * @source scalp plan L11 to L13; hold 05-12, snap 06-009, grip of a hand L13
  * @limits bundle-fail-order, bundle-fail-count, bundle-jerk, bundle-sliding
  */
 function fail({force=null,moment=[0,0,0],handN=0,gripN=settings.gripLimit,resolve=null,extension=null,most=count,perSolve=1}={}){
  const events=Object.assign([],{solves:0,capped:false,stillOver:0,unsettled:0,free:false})
  /** Finds the balance after a change, with the caller's solver or the built-in one.
   * @returns {undefined} refreshes the pulls of all hairs
   * @equation see `settle`
   * @source as `settle`
   * @limits as `settle`
   */
  const again=()=>{
   events.solves++
   if(resolve){
    const told=resolve(events)??{} // not a limit: a solver may return nothing
    handN=told.handN??handN // not a limit: a solver without a hand keeps the number it was given
    events.capped=!!told.enough
    if(told.extension)ties.at(told.extension,tension,stiffness,{offset,alive})
   }else{
    if(settle(force,moment).missingN>rough*hypot(...force))events.unsettled++
    take(distance)
   }
  }
  if(resolve&&extension)ties.at(extension,tension,stiffness,{offset,alive})
  if(!resolve){
   if(!force)throw Error('fail needs a load for the built-in solver, or your own solver in `resolve`')
   again()
  }
  if(handN>gripN){
   // The hand cannot pull harder than it grips. It slides along the loc, and what the
   // hairs feel is the grip, so the load has to be lowered before any hair is judged.
   events.push({type:'slip',hair:-1,forceN:gripN,arcMm:0})
   if(!resolve)return events
   again()
  }
  while(true){
   const over=[]
   for(let i=0;i<count;i++){
    if(Number.isNaN(tension[i]))throw Error(`The pull of hair ${i} is not a number`)
    if(alive[i]&&tension[i]>strength[i])over.push(i)
   }
   if(!over.length){events.capped=false;return events}
   if(events.length>=most||events.capped){events.capped=true;events.stillOver=over.length;return events}
   over.sort((a,b)=>tension[b]/strength[b]-tension[a]/strength[a]||a-b)
   for(const i of over.slice(0,perSolve)){
    const snaps=hairs.breakN[i]<hairs.hold[i]
    drop(i)
    events.push({type:snaps?'break':'release',hair:i,forceN:strength[i],arcMm:snaps?hairs.breakAt[i]:0})
    if(events.length>=most)break
   }
   if(!alive.some(Boolean)){events.free=true;return events}
   again()
  }
 }

 /** Pulls the loc in one direction until the last hair has let go.
  * @param {number[]} direction - direction of the pull [none]
  * @param {object} options - may be left out [none]
  * @param {number} options.closeness - how near the most loaded hair must come to its strength [ratio]
  * @returns {object} {peakN, events, unsettled}: highest pull on the way; every failure with loadN, the pull at that moment, and travelMm of the neck; solves that missed the balance by more than 1 % [N, N, mm, none]
  * @equation at each failure: largest pull / strength = 1; the load is found by closing a bracket
  * @source fibre bundle theory (10-L01, 10-L02), here with real geometry instead of equal sharing
  * @limits bundle-jerk; the hand is taken as stiff, so the pull may fall between two failures; only for hairs that are fixed in the loc, since one that slides never fails; no hair is left afterwards, so take a `snapshot` first
  */
 function tear(direction,{closeness=1e-4}={}){
  if(hold)throw Error('tear needs hairs that are fixed in the loc: one that slides never fails')
  const size=hypot(...direction),d=direction.map(x=>x/size),events=[]
  let load=.05,peakN=0,unsettled=0
  /** Largest pull over strength at a load.
   * @param {number} pull - pull on the loc [N]
   * @returns {object} {ratio, hair} [ratio, none]
   * @equation max of pull_i / strength_i
   * @source as `fail`
   * @limits none
   */
  const worst=pull=>{
   if(settle(d.map(x=>x*pull)).missingN>rough*pull)unsettled++
   let hair=-1,ratio=0
   for(let i=0;i<count;i++)if(alive[i]&&tension[i]>ratio*strength[i]){ratio=tension[i]/strength[i];hair=i}
   return {ratio,hair}
  }
  while(alive.some(Boolean)){
   let low=0,high=Infinity,now=worst(load)
   while(abs(now.ratio-1)>closeness){
    if(now.ratio>1)high=load;else low=load
    // Pulls grow nearly in step with the load, so this guess is close. The bracket keeps it honest.
    let next=load/now.ratio
    if(!(next>low&&next<high))next=high<Infinity?(low+high)/2:2*load
    if(high-low<1e-9*load)break
    load=next;now=worst(load)
   }
   const i=now.hair,snaps=hairs.breakN[i]<hairs.hold[i]
   peakN=max(peakN,load)
   events.push({type:snaps?'break':'release',hair:i,forceN:strength[i],arcMm:snaps?hairs.breakAt[i]:0,loadN:load,travelMm:pose.shift[0]*d[0]+pose.shift[1]*d[1]+pose.shift[2]*d[2]})
   drop(i)
  }
  return {peakN,events,unsettled}
 }

 /** How evenly the hairs share the load.
  * @param {Float64Array} pulls - pull per hair, the last solution when left out [N]
  * @returns {object} {hairs, pulling, sumN, mean, largest, topTenth, evenness}: hairs that still hold; hairs that pull with more than 0.1 mN; sum, mean and largest pull; share carried by the most loaded tenth; 1 when all carry the same [none, none, N, N, N, share, ratio]
  * @equation evenness = (sum f)^2 / (n sum f^2)
  * @source bookkeeping; measured counterpart in combing 07-B01 to 07-B04
  * @limits pushes count as zero; all numbers are 0 when no hair pulls
  */
 function loadShare(pulls=tension){
  const list=Array.from(pulls).filter((_,i)=>alive[i]).map(f=>max(0,f)).sort((a,b)=>b-a),sumN=list.reduce((a,b)=>a+b,0),squares=list.reduce((a,b)=>a+b*b,0)
  const top=list.slice(0,Math.ceil(list.length/10)).reduce((a,b)=>a+b,0)
  const pulling=list.filter(f=>f>1e-4).length
  if(!sumN)return {hairs:list.length,pulling,sumN,mean:0,largest:0,topTenth:0,evenness:0}
  return {hairs:list.length,pulling,sumN,mean:sumN/list.length,largest:list[0],topTenth:top/sumN,evenness:sumN**2/(list.length*squares)}
 }

 /** Force and moment that hairs and skin together put on the neck in the pose of the last `settle`.
  * @returns {number[]} force and moment about the neck centre, the opposite of the load [N, N mm]
  * @equation seat + support - standing x movement - sum(pull), and the same for the moment, with the push of the prop
  * @source statics of a solid body
  * @limits needs anchors.origin; bundle-prop
  */
 function reaction(){
  balance(new Float64Array(6))
  return Array.from(residual)
 }

 /** Load that the pulling hairs alone carry in the drawn pose.
  * @returns {number[]} force and moment about the neck centre [N, N mm]
  * @equation sum f d ; sum arm x f d, over hairs with f > 0
  * @source statics of a solid body
  * @limits pushes, standing roots and the prop are left out
  */
 function pulledAtRest(){
  const sum=[0,0,0,0,0,0]
  ties.at(distance,tension,stiffness,{offset,alive})
  for(let i=0,j=0;i<count;i++,j+=3){
   const x=tension[i]*way[j],y=tension[i]*way[j+1],z=tension[i]*way[j+2],a=arm[j],b=arm[j+1],c=arm[j+2]
   for(const [k,q] of [x,y,z,b*z-c*y,c*x-a*z,a*y-b*x].entries())sum[k]+=q
  }
  return sum
 }

 const hung=weight&&origin?hang(weight.force,weight.moment??[0,0,0],weight.known?leanLimit.known:leanLimit.guessed):{stretchMm:0,way:[0,0,0,0,0,0],riseMm:0,leanDeg:0,propNmm:0,propN:0,missingN:0} // not a limit: no moment was given
 const atRest=origin?pulledAtRest():null
 return {count,hairs,ties,hold,atRest,support,prop,strength,contour:length,rest,offset,alive,tension,distance,standing,law,take,settle,drop,fail,tear,loadShare,reaction,rigidity,
  restReport:{...hung,lengthened,loose:rest.reduce((n,x,i)=>n+Number(span[i]<x*length[i]*(1-1e-9)),0)},
  /** Energy stored in all hairs that still hold.
   * @param {Float64Array} extension - distance of every hair, the last pose when left out [mm]
   * @returns {number} energy counted from loose hairs [N mm]
   * @equation sum of the energies of single hairs
   * @source strand.js, `energy`
   * @limits pushes of squeezed hairs are left out, and what was lost to friction while hairs were drawn out of the loc
   */
  energy(extension=distance){
   let sum=0
   for(let i=0;i<count;i++)if(alive[i])sum+=ties.energy(i,extension[i]+offset[i])
   return sum
  },
  /** Copy of everything that can change.
   * @returns {object} {alive, shift, turn} and, where the loc holds its hairs by friction, hold = {most, slid} [0/1, mm, none, N, mm]
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  snapshot:()=>({alive:alive.slice(),shift:pose.shift.slice(),turn:pose.turn.slice(),...(hold?{hold:hold.snapshot()}:{})}),
  /** Goes back to a copy, for example to undo a failure.
   * @param {object} saved - result of `snapshot` [0/1, mm, none]
   * @returns {undefined} nothing
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  restore(saved){
   pose.shift.set(saved.shift);pose.turn.set(saved.turn)
   if(saved.hold)ties.relax(saved.hold)
   let changed=false
   for(let i=0;i<count;i++)if(alive[i]!==saved.alive[i]){alive[i]=saved.alive[i];changed=true}
   if(origin&&changed)addUp()
   bent()
  }}
}

/** Longest single step of the solver. Turns are counted at the hair ends.
 * @returns {number} way of the neck [mm]
 * @equation none, a cut on the step
 * @source this file
 * @limits bundle-solver
 */
const stepLimit=3
/** Largest angle by which the load of a resting loc may have tilted its root hairs in the drawn pose. What they cannot hold within it, something beside them holds.
 * @returns {object} of each of the two kinds in `hang` {guessed: for a loc of which nobody has worked out what carries it; known: for one of which that is known, see `layBed` in bed.js [rad]}
 * @equation 15 and 120 degrees
 * @source assumption
 * @limits bundle-rest-lean, bundle-prop
 */
export const leanLimit={guessed:PI/12,known:2*PI/3}

/** Missing load, as a share of the whole, at which a balance is good enough while hairs fail one after another.
 * @returns {number} share of the load [ratio]
 * @equation none, a tolerance
 * @source this file
 * @limits bundle-rough
 */
const rough=.01

/** Weight of a piece of loc.
 * @param {number} volume - volume of the loc [mm3]
 * @param {number} wetness - 0 for dry, 1 for soaked [share]
 * @returns {number} weight [N]
 * @equation W = volume x 0.23 g/cm3 x 9.81 m/s2 x (1 + (w - 1) wetness), w = weight of a soaked loc over that of a dry one
 * @source scalp plan L15; both numbers stand in evidence.js
 * @limits an even density along the loc
 */
export function locWeight(volume,wetness=0){
 return volume*fixed.locDensity*1e-3*gramForce*(1+(fixed.wetWeight-1)*wetness)
}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {Array} [{id, where, what, why, effect, evidence}] [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'bundle-rest-shape',where:'createBundle',what:'Every curl and every standing hair has its shape from the pose that the neck would have without the weight of its loc. Only a hair that spans less than 0.39 of its length is truly loose.',why:'The pose was held for days to weeks and set again at every wash. The force left in the curls was never measured.',effect:'At rest the hairs carry the weight of the loc and nothing else: some pull, some are squeezed and push, and all are bent a little. A freshly tightened loc also carries leftover tension, which is not shown.',evidence:'assumption'},
 {id:'bundle-short-hair',where:'createBundle',what:'A hair that was drawn straighter than 0.98 of its length is made longer until it is not. `restReport.lengthened` counts them.',why:'The drawn neck may lie further out than a short hair can reach.',effect:'Such hairs take load first. They would otherwise pull without limit at rest.',evidence:'assumption'},
 {id:'bundle-solid-neck',where:'createBundle, place',what:'The neck is one solid piece and every hair end is fixed in it.',why:'How firmly a hair sits inside a loc was never measured.',effect:'Load is shared a little more evenly than in a soft neck.',evidence:'assumption'},
 {id:'bundle-sliding',where:'createBundle, fail',what:'In a loc of the older kind no hair slides or pulls out of the loc itself. Where `hold` is given it does.',why:'Only for locs that the growth engine has grown does anybody know what lies inside and holds a hair there, see hold.js.',effect:'In the older kind a hair near the outside may in truth slip out of the loc before its root lets go.',evidence:'assumption'},
 {id:'bundle-straight',where:'createBundle, place',what:'A hair pulls along the straight line from its pore to its end. It does not press on other hairs.',why:'Contact between 700 hairs is beyond a live model.',effect:'Friction and bunching among the root hairs are missing. They would spread the load over neighbours.',evidence:'assumption'},
 {id:'bundle-origin',where:'createBundle, settle',what:'The built-in solver needs the place of the neck (`anchors.origin`), which the shared plan did not list.',why:'Moments need an arm.',effect:'Without it `law` and `fail` with your own solver still work, `settle` stops with a message.',evidence:'derived'},
 {id:'bundle-rest-lean',where:'createBundle, hang, leanLimit',what:'The weight of a loc has tilted its root hairs by at most 15 degrees through turning the neck out of the pose in which they have their shape, and by at most 15 degrees through moving it aside, which is a quarter of their length. The dry locs of a usual head have turned their neck by these 15 degrees and moved it by 2.5 to 3.7 mm. `restReport` tells both.',why:'Nobody has measured how far a loc rises when its weight is taken away. Root hairs alone are so soft against tilting that a loc would tip over by 37 to 145 degrees before they stop it (15 locs of a usual head). The 15 degrees were chosen because real locs hang down again after they were touched. With 30 degrees a soaked loc and a two-year-old one fell over and stayed down.',effect:'The drawn pose is always the balance at rest. With 10 or 30 degrees instead of 15 a hand that lifts a loc by 2 to 10 mm feels up to 20 % more or 25 % less, 5 mN at 2 mm. A hard pull does not change. The stretch of a hair is counted along its direction in the drawn pose, so a loc without weight comes to rest a little beside the pose in which its hairs have their shape.',evidence:'assumption'},
 {id:'bundle-prop',where:'createBundle, hang, balance, tangent',what:'What the hairs cannot hold within these angles is held by a prop beside them, which is as firm as the resting pose asks for. Against turning it is a spring k sin(angle) from the pose without weight that goes along with the skin. Its hold grows up to a quarter turn and is gone from half a turn on, until the loc comes back. Against moving aside it makes the standing hairs firmer.',why:'What else keeps a loc from tipping over was never measured: new growth that clings together in clumps, the loc beside it, or the head. Hair fills only about 3 % of the space under a loc, too little for a cushion that could hold it alone (law of van Wyk 1946 for squeezed wool, core.ac.uk/download/80918115.pdf). The drawn locs may also stand out further from the skin than locs that have found their shape by hanging.',effect:'The prop holds nearly the whole turning moment of a resting loc, 0.2 to 0.8 N mm, and nothing of the weight of a dry loc. Of a soaked one it holds 16 to 68 % (8 locs of a usual head). Without it a loc would tip over by itself. It decides how firmly a loc stands that no hand holds. Under a pull of more than about 0.1 N the hairs decide.',evidence:'assumption'},
 {id:'bundle-ready-loose',where:'createBundle, hang',what:'A hair that is ready to fall carries nothing while the loc rests. It pulls only once the loc has moved away from the drawn pose.',why:'Its root holds 0 to 5 mN. Under the steady weight of a loc it slides out by the tenth of a millimetre that makes it slack. How fast such a root slides was never measured.',effect:'Such a hair comes out at the first touch without moving the loc. When it still had a share of the weight, up to 4 of 5 mN on one straight hair, a one-year loc came to rest half a degree beside its place.',evidence:'assumption'},
 {id:'bundle-push',where:'push',what:'Hairs that are squeezed shorter than their rest shape push back with the same coil law, down to a span of zero.',why:'A loc stands up on its roots, so squeezed hairs do push. No test was found.',effect:'700 hairs push with at most 0.09 N at fresh roots and 0.24 N after 90 days of growth. The loc sinks onto the skin at 0.03 to 0.07 N, about the weight of a dry loc. The skin solver gets no pushes unless it asks for them.',evidence:'assumption'},
 {id:'bundle-standing',where:'stand, balance, tangent',what:'Every hair also resists a sideways shift of the neck like a thin rod held at both ends. This stiffness is worked out once for the drawn pose and stays the same however far the neck moves. What a prop holds against moving aside is in it, see bundle-prop.',why:'Without it a loc that presses towards the scalp would fall over at once. Hairs leave the skin at a fixed angle.',effect:'Matters for untouched locs only (forces under about 0.1 N). A loc that a hand pulls is ruled by the pull along the hairs. The skin solver can add `standing` to its own neck.',evidence:'derived'},
 {id:'bundle-seat',where:'createBundle, balance, tangent',what:'When the neck has sunk to the level of the pores, the skin pushes back by the pressing law of the crown, on six pads that stand for the flat round end of the loc. They slide sideways freely. The radius is worked out from the hair ends when it is not given.',why:'Without it a pressed loc would sink through the scalp.',effect:'One thickness (5.76 mm) for the whole head. Used by the built-in solver only.',evidence:'assumption'},
 {id:'bundle-winding',where:'settle, turned, place',what:'The built-in solver does not know whether hairs are wound round each other. It reads a turn as at most half a turn, and every hair as a straight line. Two poses that are one whole turn apart are the same to it.',why:'It is meant for the many locs that nobody touches. Their necks turn by a few degrees.',effect:'None for those. A loc that a hand pulls or winds is solved by skin.js, which counts lean and winding (see turn.js).',evidence:'derived'},
 {id:'bundle-still-skin',where:'settle',what:'The built-in solver keeps the skin still.',why:'It is meant for the many locs that nobody touches.',effect:'Their neck moves a little less than on soft skin: 0.15 mm less under a hanging loc of 0.04 N in a trial with the skin solver.',evidence:'derived'},
 {id:'bundle-solver',where:'descend, walk, hang, settle, stepLimit',what:'At most 60 Newton steps (the caller can change that) of at most 3 mm, each cut at most 20 times. If that fails, the load is raised in six stages from the drawn pose. `converged` and `missingN` tell the outcome. The resting pose is searched in at most 80 steps for each of at most 40 pairs of stiffnesses of the prop; `restReport.missingN` tells what is left over.',why:'The hairs stiffen a thousandfold when they straighten.',effect:'The missing load at the end is below 1e-7 of the load. The start pose can change the last digits.',evidence:'derived'},
 {id:'bundle-tiny-turn',where:'move, tangent',what:'For turns below 1e-9 rad (movement) and 1e-3 rad (stiffness) the first terms of the series stand for the exact formula.',why:'The exact formula divides nothing by nothing there.',effect:'Below rounding for the movement, below one millionth for the stiffness.',evidence:'derived'},
 {id:'bundle-fail-order',where:'fail',what:'The hair with the largest pull over strength fails first. Slip of the hand is judged before the hairs.',why:'Under a growing pull this is the first one to reach its strength when all pulls grow in step.',effect:'With a large overload in one step the order of two close hairs may be swapped. `tear` finds the exact order.',evidence:'derived'},
 {id:'bundle-rough',where:'fail, tear, rough',what:'While hairs fail one after another, a balance within 1 % of the load is good enough. `unsettled` counts the solves that missed even that.',why:'When only the last hair or two hold, the loc can spin round them freely and no exact pose exists.',effect:'Concerns the last hairs of a root that is torn out completely. In all other cases the balance is met to 1e-7.',evidence:'derived'},
 {id:'bundle-fail-count',where:'fail',what:'`most` and `perSolve` cap the failures per call and per solve, and a solver of the caller can end the call with `enough`. As delivered there is no cap: one failure per solve until nothing is overloaded.',why:'A caller may have to keep a frame short.',effect:'When the cap stops the call, `capped` is true and `stillOver` tells how many hairs are still overloaded.',evidence:'derived'},
 {id:'bundle-jerk',where:'fail, tear',what:'After a failure the load is shared anew in balance. The short jerk of a snapping hair is left out.',why:'The jerk lasts milliseconds and was not measured.',effect:'Real failures may come in slightly larger bursts.',evidence:'assumption'},
 {id:'bundle-reach',where:'createBundle',what:'The lever arm used to compare moments with forces is at least 1 mm.',why:'It must not be zero when all hairs end in one point.',effect:'Changes when the solver stops, not what it finds.',evidence:'derived'},
 {id:'bundle-small',where:'loadShare',what:'A hair counts as pulling from 0.1 mN on.',why:'A sum needs a line between loaded and loose.',effect:'Changes the count of pulling hairs only.',evidence:'assumption'}
]
