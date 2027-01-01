// Where a drawn hair is now. The viewer makes the hairs of a loc once, for one pose. After
// that it moves every point with its guide and, close to the skin, with the skin. This file
// is the same law in plain JavaScript, so that a pointer takes the hair that it touches on
// the screen, and a pulled hair starts from where it was seen.
//
// The GLSL of the law is `rootMovement` in shader-chunks.js, the guide part of it is
// `along`, `turn` and `look` in src/viewer. A test compares both.
//
// Lengths in mm, places in head axes.
const {abs,floor,hypot,max,min,sqrt}=Math

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {root: joints of the guide over which a root hair passes from the skin to the loc [none]; near: joints up to which a hair is kept from sinking into the skin [none]; over: height that it keeps at least, or its own height at rest if that is less [mm]; group: pieces of a hair that are looked at together while picking [none]; away: distance from the middle of a loc within which its root hairs start [mm]; tent: shortest way over which the skin rises to its full height [mm]; half: half the width of a hair [mm]; beside: score of a hair for every millimetre that the pointer misses it by [1/mm]; missed: what is added for those, more than any distance on the screen [none]; sight: part of a ray that is searched for the skin, before and behind the middle of the head [mm]; pace: distance of the places on it [mm]}
 * @equation none, choices
 * @source root: src/viewer/hair-materials.ts, the hairs were drawn like that before the skin could move
 * @limits drawn-root, drawn-over, drawn-hidden
 */
export const choices={root:1.75,near:6,over:.05,group:4,away:10,tent:3,half:.04,beside:1000,missed:1e7,sight:160,pace:2}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'drawn-root',where:'movement',what:'Between its pore and the loc a root hair is drawn as a mix of two movements: that of the skin at the pore, that of the loc from 1.75 joints of the guide on (about 6 mm).',why:'The viewer moves a million points and cannot solve every hair.',effect:'Under a strong pull the root hairs keep some of their coil where real ones would be straight. The forces do not come from the drawing.',evidence:'assumption'},
 {id:'drawn-over',where:'movement',what:'A root hair that the turning loc would push into the skin is lifted to 0.05 mm over it.',why:'Hair does not go through skin.',effect:'Such hairs lie flat on the skin.',evidence:'derived'},
 {id:'drawn-hidden',where:'skinOnRay',what:'Hairs that lie behind the place where the pointer enters the skin cannot be taken. That place is looked for every 2 mm, 0.4 mm below the skin. The page says itself how far away the skin is that it draws: in Two locs only the two drawn pieces of skin hide a hair, and where no skin is drawn nothing does.',why:'A pointer must not take a hair on the far side of the head, and it must be able to take every hair that is seen.',effect:'None that can be seen.',evidence:'derived'},
 {id:'drawn-group',where:'movement, hairUnder',what:'Four pieces of a hair in a row are passed over when their first point is further from the pointer than they can reach.',why:'Speed: 400,000 points per pick.',effect:'None as long as the skin rises over at least 3 mm and the root hairs start within 10 mm of the middle of their loc.',evidence:'derived'}
]

/** Smooth step between two values.
 * @param {number} a - start [unit of its own]
 * @param {number} b - end [unit of a]
 * @param {number} x - value [unit of a]
 * @returns {number} 0 before a, 1 beyond b [none]
 * @equation t^2 (3 - 2 t), t = (x - a) / (b - a) kept between 0 and 1
 * @source smoothstep of GLSL
 * @limits none
 */
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)} // not a limit: definition of the function

/** Shortest turn from one unit direction to another.
 * @param {number[]} a - before [none]
 * @param {number[]} b - after [none]
 * @returns {number[]} quaternion x, y, z, w [none]
 * @equation (a x b, 1 + a . b), made unit
 * @source `setFromUnitVectors` of three.js, which the viewer uses
 * @limits opposite directions turn round some axis across them
 */
function turnBetween(a,b){
 let w=1+a[0]*b[0]+a[1]*b[1]+a[2]*b[2],x,y,z
 // not a limit: opposite directions have no shortest turn, any axis across them does
 if(w<1e-8){w=0;if(abs(a[0])>abs(a[2])){x=-a[1];y=a[0];z=0}else{x=0;y=-a[2];z=a[1]}}
 else{x=a[1]*b[2]-a[2]*b[1];y=a[2]*b[0]-a[0]*b[2];z=a[0]*b[1]-a[1]*b[0]}
 const size=hypot(x,y,z,w)
 return [x/size,y/size,z/size,w/size]
}
/** One turn after another.
 * @param {number[]} p - later turn, quaternion x, y, z, w [none]
 * @param {number[]} q - earlier turn [none]
 * @returns {number[]} p q [none]
 * @equation product of quaternions
 * @source geometry
 * @limits none
 */
export function turnAfter([a,b,c,d],[e,f,g,h]){
 return [a*h+d*e+b*g-c*f,b*h+d*f+c*e-a*g,c*h+d*g+a*f-b*e,d*h-a*e-b*f-c*g]
}
/** Turns a vector.
 * @param {ArrayLike} q - quaternion x, y, z, w [none]
 * @param {number} x - vector, first number [mm]
 * @param {number} y - second number [mm]
 * @param {number} z - third number [mm]
 * @param {number[]} out - receives the turned vector [mm]
 * @returns {number[]} out [mm]
 * @equation p + 2 q x (q x p + w p)
 * @source `turned` in src/viewer/fibre.glsl.ts
 * @limits none
 */
export function turned(q,x,y,z,out){
 const a=q[1]*z-q[2]*y+q[3]*x,b=q[2]*x-q[0]*z+q[3]*y,c=q[0]*y-q[1]*x+q[3]*z
 out[0]=x+2*(q[1]*c-q[2]*b);out[1]=y+2*(q[2]*a-q[0]*c);out[2]=z+2*(q[0]*b-q[1]*a)
 return out
}

/** How every joint of a guide has turned between two poses.
 * @param {number[][]} from - points of the guide in the pose that its hairs were made for [mm]
 * @param {number[][]} to - its points now [mm]
 * @returns {number[][]} quaternion x, y, z, w per joint [none]
 * @equation one frame is carried along both curves without twisting; the turn between them
 * @source `twist` in src/viewer/guides.ts, number for number
 * @limits a twist of the loc about itself is not in it
 */
export function turnsOf(from,to){
 const n=from.length,out=[]
 /** Direction of a guide at a joint.
  * @param {number[][]} line - its points [mm]
  * @param {number} i - number of the joint [none]
  * @returns {number[]} unit direction [none]
  * @equation from the joint before to the joint after
  * @source src/viewer/guides.ts
  * @limits none
  */
 const heading=(line,i)=>{
  const a=line[max(i-1,0)],b=line[min(i+1,n-1)],w=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],size=hypot(...w)||1 // not a limit: the first and last joint have one neighbour; guards 0/0
  return w.map(x=>x/size)
 }
 let turn=null,r0=null,l0=null
 for(let i=0;i<n;i++){
  const r=heading(from,i),l=heading(to,i)
  if(!i)turn=turnBetween(r,l)
  else{
   const next=turnAfter(turnAfter(turnBetween(l0,l),turn),turnBetween(r,r0)),size=hypot(...next),same=next[0]*turn[0]+next[1]*turn[1]+next[2]*turn[2]+next[3]*turn[3]<0?-1:1
   turn=next.map(x=>same*x/size)
  }
  out.push(turn);r0=r;l0=l
 }
 return out
}

/** Point of the smooth curve through a guide.
 * @param {number[][]} line - points of the guide [mm]
 * @param {number} at - place, counted in joints [none]
 * @param {number[]} out - receives the point [mm]
 * @returns {number[]} out [mm]
 * @equation Catmull-Rom curve
 * @source `along` in src/viewer/fibre.glsl.ts, number for number
 * @limits none
 */
export function along(line,at,out=[0,0,0]){
 const last=line.length-1,i=min(last,floor(at)),t=at-i,a=line[i],b=line[min(i+1,last)],before=i>0?line[i-1]:null,after=i+2<=last?line[i+2]:null,s=t*t*(3-2*t) // not a limit: a point beyond the tip lies at the tip
 for(let k=0;k<3;k++){
  const f=before?.5*(b[k]-before[k]):b[k]-a[k],g=after?.5*(after[k]-a[k]):b[k]-a[k]
  out[k]=a[k]+s*(b[k]-a[k])+t*(1-t)*((1-t)*f-t*g)
 }
 return out
}

/** How the drawn root hairs of one loc have moved since they were made.
 * @param {object} options - the loc and the skin [see below]
 * @param {number[][]} options.from - points of the guide that the hairs were made for [mm]
 * @param {number[][]} options.to - its points now [mm]
 * @param {(object|null)} options.scalp - scalp with `skinAt` and `built.map`, or null for a head that does not give way [none]
 * @returns {object} {still: true when nothing has moved [none], place(x, y, z, at, out): where the point (x, y, z) of a hair that belongs to place `at` of the guide is now [mm], near(x, y, z, at, out): the same without the skin, much faster [mm], turnAt(at): how the loc has turned there [quaternion], slack: how far the two can lie apart [mm], stretch: how much longer than before a piece of a hair can be drawn, at most [ratio]}
 * @equation slack = 2 S + `choices.over`, stretch = 1 + 1.5 (G + S + 2 sin(a / 2) `choices.away`) / w + S / `choices.tent`, S = largest movement of the skin, G and a = largest shift and turn of the first four joints, w = length of the guide over which k rises; p' = (1 - k) (p + D(p)) + k (g' + away'), away = p - g, away' = away + k (R away - away); g and g' = point `at` of the guide before and now, R = its turn, k = smoothstep(0, 1.75, at), D = movement of the skin; then p' is lifted to at least min(height at rest, 0.05 mm) over the skin
 * @source `look` in src/viewer/hair-materials.ts for the loc, index.js for the skin
 * @limits drawn-root, drawn-over
 */
export function movement({from,to,scalp=null}){
 let far=0
 for(let j=0;j<from.length;j++)far=max(far,abs(to[j][0]-from[j][0]),abs(to[j][1]-from[j][1]),abs(to[j][2]-from[j][2]))
 const bent=far>1e-5,skin=!!scalp?.moved,turns=bent?turnsOf(from,to):null,a=[0,0,0],b=[0,0,0],c=[0,0,0],d=[0,0,0],q=[0,0,0,1],spot=[0,0,0],uv=[0,0]
 /** Where a point of a hair would be now if the skin had not moved.
  * @param {number} x - its place when the hair was made [mm]
  * @param {number} y - second number [mm]
  * @param {number} z - third number [mm]
  * @param {number} at - place on the guide that it belongs to, counted in joints [none]
  * @param {number[]} out - receives the place [mm]
  * @param {number} share - how much the point follows the loc: 0 skin, 1 loc; less than 0 for the usual change from one to the other [none]
  * @returns {number[]} out [mm]
  * @equation as `movement` with D = 0
  * @source as `movement`
  * @limits as `movement`
  */
 function near(x,y,z,at,out=[0,0,0],share=-1){
  out[0]=x;out[1]=y;out[2]=z
  if(!bent)return out
  const k=share<0?smooth(0,choices.root,at):share,i=min(from.length-1,floor(at)),t=at-i,m=turns[i],o=turns[min(i+1,from.length-1)] // not a limit: the last joint has no next one
  for(let c=0;c<4;c++)q[c]=m[c]+t*(o[c]-m[c])
  const size=sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3])
  for(let c=0;c<4;c++)q[c]/=size
  along(from,at,a);along(to,at,b)
  const u=x-a[0],v=y-a[1],w=z-a[2],free=1-k
  turned(q,u,v,w,c)
  // The pore end belongs to the skin, the other end to the loc.
  out[0]=b[0]+u+k*(c[0]-u);out[1]=b[1]+v+k*(c[1]-v);out[2]=b[2]+w+k*(c[2]-w)
  out[0]+=free*(x-out[0]);out[1]+=free*(y-out[1]);out[2]+=free*(z-out[2])
  return out
 }
 /** Where a point of a hair is now.
  * @param {number} x - its place when the hair was made [mm]
  * @param {number} y - second number [mm]
  * @param {number} z - third number [mm]
  * @param {number} at - place on the guide that it belongs to, counted in joints [none]
  * @param {number[]} out - receives the place now [mm]
  * @param {number} share - as in `near`; 0 for what still stands of a hair that was cut, 1 for a hair that is out of its pore but still in the loc [none]
  * @returns {number[]} out [mm]
  * @equation as `movement`
  * @source as `movement`
  * @limits as `movement`
  */
 function place(x,y,z,at,out=[0,0,0],share=-1){
  near(x,y,z,at,out,share)
  const free=skin?1-(share<0?smooth(0,choices.root,at):share):0
  if(free>0){
   spot[0]=x;spot[1]=y;spot[2]=z
   scalp.skinAt(spot,d)
   out[0]+=free*d[0];out[1]+=free*d[1];out[2]+=free*d[2]
  }
  if(!skin||at>choices.near)return out
  // Which skin lies under it now, and how high is it over that?
  const low=min(above(x,y,z),choices.over)
  scalp.lift(out,d)
  const x1=out[0]-d[0],y1=out[1]-d[1],z1=out[2]-d[2],height=above(x1,y1,z1)
  if(height<low){
   const far=hypot(x1,y1-8,z1-53),more=(low-height)/far
   out[0]+=more*x1;out[1]+=more*(y1-8);out[2]+=more*(z1-53)
  }
  return out
 }
 /** Height of a point over the resting skin, along the line from the middle of the head.
  * @param {number} x - place [mm]
  * @param {number} y - second number [mm]
  * @param {number} z - third number [mm]
  * @returns {number} height, negative inside the head [mm]
  * @equation |p - c| - R(u, v), R from the fourth number of the wide grid
  * @source `scalpHeight` in shader-chunks.js, number for number
  * @limits root-over-skin in shader-chunks.js
  */
 function above(x,y,z){
  const {u0,v0,du,dv,nu,nv,data}=scalp.levels[0]
  spot[0]=x;spot[1]=y;spot[2]=z
  scalp.built.map.placeOf(spot,uv)
  const a=min(nu-1,max(0,(uv[0]-u0)/du)),b=min(nv-1,max(0,(uv[1]-v0)/dv)),i=min(nu-2,floor(a)),j=min(nv-2,floor(b)),r=a-i,t=b-j,k=4*(j*nu+i)+3,q=k+4*nu // not a limit: beyond the grid its edge counts
  return hypot(x,y-8,z-53)-((1-r)*(1-t)*data[k]+r*(1-t)*data[k+4]+(1-r)*t*data[q]+r*t*data[q+4])
 }
 /** How the loc has turned at one place since the hairs were made.
  * @param {number} at - place on the guide, counted in joints [none]
  * @returns {number[]} quaternion x, y, z, w [none]
  * @equation mix of the turns of the two nearest joints, made unit
  * @source as `movement`
  * @limits a twist of the loc about itself is not in it
  */
 function turnAt(at){
  if(!bent)return [0,0,0,1]
  const i=min(from.length-1,floor(at)),t=at-i,m=turns[i],o=turns[min(i+1,from.length-1)],mix=m.map((x,c)=>x+t*(o[c]-x)),size=hypot(...mix) // not a limit: the last joint has no next one
  return mix.map(x=>x/size)
 }
 // How fast the mix of the two movements changes along a hair says how much it can be drawn out.
 let shift=0,turn=0,long=0
 for(let j=0;j<min(4,from.length);j++){
  shift=max(shift,hypot(to[j][0]-from[j][0],to[j][1]-from[j][1],to[j][2]-from[j][2]))
  if(bent)turn=max(turn,2*hypot(turns[j][0],turns[j][1],turns[j][2]))
 }
 long=hypot(from[1][0]-from[0][0],from[1][1]-from[0][1],from[1][2]-from[0][2])
 const most=skin?scalp.most:0
 return {still:!bent&&!skin,place,near,turnAt,slack:skin?2*most+choices.over:0,stretch:1+1.5*(shift+most+turn*choices.away)/(choices.root*long)+most/choices.tent}
}

/** Points of one drawn hair as they are now.
 * @param {object} g - hair of a loc, made by `rootedFibres` in lab/groom.js [none]
 * @param {number} serial - number of the hair [none]
 * @param {object} move - result of `movement` [none]
 * @returns {number[][]} points from the pore to the tip [mm]
 * @equation see `movement`
 * @source this file
 * @limits as `movement`
 */
export function hairNow(g,serial,move){
 const {N,packed}=g.userData,p=g.attributes.position.array,at=g.attributes.labIndex.array,stride=packed?3:6,turn=packed?1:4,out=[]
 for(let i=0;i<=N;i++){
  const j=serial*(N+1)+i,x=p.subarray(j*stride,j*stride+3)
  out.push(move.still?[x[0],x[1],x[2]]:move.place(x[0],x[1],x[2],at[j*turn]))
 }
 return out
}

/** Distance between a ray and a straight piece.
 * @param {number[]} o - start of the ray [mm]
 * @param {number[]} w - its unit direction [none]
 * @param {number[]} a - start of the piece [mm]
 * @param {number[]} b - its end [mm]
 * @param {object} out - receives far: distance [mm], along: place on the ray [mm], t: place on the piece, 0 to 1 [none]
 * @returns {object} out
 * @equation least distance of two lines; the end points count where the lines meet outside the piece
 * @source geometry
 * @limits places behind the start of the ray count as the start
 */
export function nearest(o,w,a,b,out={far:0,along:0,t:0}){
 const ex=b[0]-a[0],ey=b[1]-a[1],ez=b[2]-a[2],rx=a[0]-o[0],ry=a[1]-o[1],rz=a[2]-o[2]
 const ee=ex*ex+ey*ey+ez*ez,ew=ex*w[0]+ey*w[1]+ez*w[2],rw=rx*w[0]+ry*w[1]+rz*w[2],re=rx*ex+ry*ey+rz*ez,det=ee-ew*ew
 // The piece as seen along the ray: across = r - (r.w) w, piece across = e - (e.w) w.
 let t=det>1e-12*ee?min(1,max(0,(rw*ew-re)/det)):0 // not a limit: a piece ends at its ends
 let s=max(0,rw+t*ew) // not a limit: a ray starts at its start
 if(s===0&&ee>0)t=min(1,max(0,-re/ee)) // not a limit: the same
 const x=rx+t*ex-s*w[0],y=ry+t*ey-s*w[1],z=rz+t*ez-s*w[2]
 out.far=sqrt(x*x+y*y+z*z);out.along=s;out.t=t
 return out
}

/** Where a ray enters the skin.
 * @param {object} scalp - scalp with `lift` and `built.map` [none]
 * @param {object} ray - a ray in head axes
 * @param {number[]} ray.origin - where it starts [mm]
 * @param {number[]} ray.direction - unit vector [none]
 * @returns {number} distance from its origin to the place where it is 0.4 mm deep in the skin; Infinity when it passes the head [mm]
 * @equation first place on the ray with height over the moved skin < -0.4 mm, looked for every 2 mm within 160 mm before and behind the place nearest to the middle of the head
 * @source geometry
 * @limits drawn-hidden
 */
export function skinOnRay(scalp,{origin,direction}){
 const {map}=scalp.built,middle=[0,8,53],q=[0,0,0],d=[0,0,0],n=[0,0,0],near=middle.reduce((sum,x,k)=>sum+(x-origin[k])*direction[k],0)
 for(let t=max(0,near-choices.sight);t<near+choices.sight;t+=choices.pace){ // not a limit: the ray starts at its origin
  for(let k=0;k<3;k++)q[k]=origin[k]+t*direction[k]
  if(scalp.lift(q,d))for(let k=0;k<3;k++)q[k]-=d[k]
  if(map.height(q,n)<-.4)return t
 }
 return Infinity
}

/** How well a place on a hair fits a pointer. The smaller, the better.
 * @param {object} hit - result of `nearest`
 * @param {number} hit.far - how far the hair lies beside the pointer [mm]
 * @param {number} hit.along - how far away it is along the pointer [mm]
 * @param {number} pixel - size of a pixel of the screen at that distance [mm]
 * @returns {number} distance along the pointer for a hair that the pointer covers; a much larger number for one that it misses [none]
 * @equation covered when the distance beside the pointer is at most half a hair or one pixel, whichever is more: then the front-most hair wins, as on the screen; else 1e7 + 1000 x distance beside the pointer, so the nearest one wins
 * @source geometry; among hairs that the pointer misses the eye expects the nearest one, whatever its depth
 * @limits none
 */
export const fit=({far,along:deep},pixel=0)=>far<=max(choices.half,pixel)?deep:choices.missed+choices.beside*far // not a limit: the wider of hair and pixel is what the pointer covers

/** The drawn hair of a loc under a pointer.
 * @param {object} g - hair of the loc, made by `rootedFibres` in lab/groom.js [none]
 * @param {object} move - result of `movement` [none]
 * @param {object} ray - the pointer as a ray in head axes
 * @param {number[]} ray.origin - where it starts [mm]
 * @param {number[]} ray.direction - unit vector [none]
 * @param {object} reach - how near a hair has to be
 * @param {number} reach.tolerance - how far beside the ray a hair may be [mm]
 * @param {number} reach.pixel - size of a pixel of the screen at that distance [mm]
 * @param {(Function|null)} pieces - pieces(serial) -> how many pieces of a hair from the skin on can be taken, 0 for none; null when all of them can; a hair with less than all is a stump and stays with the skin [none]
 * @param {number} sight - how far along the ray one can see [mm]
 * @returns {(object|null)} {serial, index, t, at, score}: number of the hair; piece of it and place on that piece; the point there [mm]; the smaller the score, the better [none]; null when no hair is near
 * @equation the place with the least `fit` wins
 * @source `closestHair` in lab/individual.js, for hairs that have moved
 * @limits drawn-group
 */
export function hairUnder(g,move,{origin,direction},{tolerance,pixel=0},pieces=null,sight=Infinity){
 const {N,hairs,packed,lengths}=g.userData,p=g.attributes.position.array,joint=g.attributes.labIndex.array,stride=packed?3:6,turn=packed?1:4,a=[0,0,0],b=[0,0,0],c=[0,0,0],d=[0,0,0],hit={far:0,along:0,t:0},[ox,oy,oz]=origin,[wx,wy,wz]=direction,{group}=choices
 let follow=-1
 /** Reads one point of a hair where it is now.
  * @param {number} j - number of the point among all hairs [none]
  * @param {number[]} out - receives the point [mm]
  * @returns {undefined} nothing
  * @equation see `movement`
  * @source this file
  * @limits none
  */
 const read=(j,out)=>{const k=j*stride;if(move.still){out[0]=p[k];out[1]=p[k+1];out[2]=p[k+2]}else move.place(p[k],p[k+1],p[k+2],joint[j*turn],out,follow)}
 /** Reads one point of a hair where it would be on skin that has not moved.
  * @param {number} j - number of the point among all hairs [none]
  * @param {number[]} out - receives the point [mm]
  * @returns {undefined} nothing
  * @equation see `movement`
  * @source this file
  * @limits none
  */
 const guess=(j,out)=>{const k=j*stride;if(move.still){out[0]=p[k];out[1]=p[k+1];out[2]=p[k+2]}else move.near(p[k],p[k+1],p[k+2],joint[j*turn],out,follow)}
 /** Does the pointer pass a point within a distance?
  * @param {number[]} q - the point [mm]
  * @param {number} far - square of the distance [mm2]
  * @returns {boolean} true when it does
  * @equation |q - o|^2 - ((q - o) . w)^2 <= far^2
  * @source geometry
  * @limits none
  */
 const close=(q,far)=>{const x=q[0]-ox,y=q[1]-oy,z=q[2]-oz,s=x*wx+y*wy+z*wz;return x*x+y*y+z*z-s*s<=far}
 let best=null,score=Infinity,beside=tolerance
 for(let serial=0;serial<hairs;serial++){
  const count=pieces?min(N,pieces(serial)):N
  if(!count)continue
  follow=count<N?0:-1
  const first=serial*(N+1),long=(lengths?.[serial]>0?lengths[serial]:Infinity)*move.stretch,share=group/N // not a limit: old cases do not know the length of a hair, so all of it is looked at
  for(let i=0;i<count;i+=group){
   // First without the skin, which is ten times faster and enough for most of them. The pore speaks for the whole hair.
   guess(first+i,c)
   if(!i&&!close(c,(long+beside+move.slack)**2))break
   if(!close(c,(share*long+beside+move.slack)**2))continue
   let exact=false
   for(let j=i+1;j<=min(count,i+group);j++){
    guess(first+j,d)
    const far=nearest(origin,direction,c,d,hit).far
    c[0]=d[0];c[1]=d[1];c[2]=d[2]
    if(far>beside+move.slack){exact=false;continue}
    if(exact){a[0]=b[0];a[1]=b[1];a[2]=b[2]}else read(first+j-1,a)
    read(first+j,b);exact=true
    nearest(origin,direction,a,b,hit)
    if(hit.far<=beside&&hit.along>0&&hit.along<sight){
     const value=fit(hit,pixel)
     if(value<score){
      score=value;best={serial,index:j,t:hit.t,at:[0,1,2].map(c=>a[c]+hit.t*(b[c]-a[c])),score}
      // From the first hair that the pointer covers, only hairs that it covers too can be better.
      if(score<choices.missed)beside=max(choices.half,pixel)
     }
    }
   }
  }
 }
 return best
}
