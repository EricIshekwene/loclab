// What a loc does to its roots. The loc engine moves the locs but knows no forces.
// This file reads the forces from the pose: a loc that hangs still, swings, lies on
// the head or is held by a hand has one weight and one way to be carried.
//
// How? Walk along the loc from its tip to its root and add up what every piece needs:
// its weight, and the push that speeds it up. Where the loc touches the head, the head
// takes the part that presses into it. What is left at the root is what the hairs of
// the root have to hold.
//
// A pull by a hand is not read from the pose. The pose has no stretch, so it cannot
// tell a slack loc from one that is about to tear out. The hand is a spring in the
// skin solver (`leash` in skin.js). Here is only the way of the loc from the root to
// the hand: straight when nothing is in between, round the head when the head is.
import {constantsOf} from './evidence.js'
import {fibreState,gramForce} from './strand.js'

const {abs,acos,atan2,exp,floor,hypot,max,min,sqrt,PI}=Math
const fixed=constantsOf()

/** Numbers of this file that are choices, not measurements.
 * @returns {object} {columns, rows: size of the map of the head [none]; near: height over the skin, on top of the loc's own radius, at which a loc counts as lying on the head [mm]; beads: points on the way round the head [none]; rounds: how often they are pulled tight [none]}
 * @equation none, choices
 * @source the engine keeps a loc 0.15 to 0.55 mm over the skin, so 0.9 catches every loc that rests on it
 * @limits carry-touch, carry-way
 */
export const choices={columns:97,rows:121,near:.9,beads:40,rounds:60}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'carry-map',where:'headMap',what:'The head is read once into a map of radii and directions with 97 x 121 places. Between them the map is straight. A place beyond the map counts as its edge.',why:'The question "how far is this point from the skin" is asked thousands of times per second.',effect:'The skin is off by 0.01 mm on average and by up to 0.6 mm at the sharpest edges. Below the ears and on the neck there is no map: a loc there never counts as touching.',evidence:'derived'},
 {id:'carry-crop',where:'headMap',what:'In the view with two locs the head ends where the drawn piece of scalp ends. The piece is a block with sides and an underside, see `blocksOf` in regions.js. Next to it and below it a loc hangs free.',why:'The loc engine lets locs hang past the piece as well, because nothing else is there.',effect:'A loc pulled right under the piece goes round its edge. On a full head the same loc would lie on the head and could be pulled sideways and up only.',evidence:'derived'},
 {id:'carry-touch',where:'locLoad',what:'A loc lies on the head where its surface is closer than 0.9 mm to the skin. There the head takes the whole part of the load that presses into it, and nothing sideways.',why:'The engine keeps a small gap and has no contact forces that could be read.',effect:'Friction between a resting loc and the head is left out, so its root carries a little too much. The weight of a whole dry loc is about 0.02 N.',evidence:'assumption'},
 {id:'carry-other-locs',where:'locLoad',what:'A loc that lies on other locs is treated as if it hung free of them.',why:'At rest every loc carries its own weight, see `hang-alone` in hang.js. What locs push on each other while they move is not handed to the scalp.',effect:'Lower locs get too little load and upper ones too much, by at most the weight of one loc.',evidence:'assumption'},
 {id:'carry-own-hairs',where:'ownWeight, ownStiffness',what:'A loc of real hairs takes its weight and its stiffness from its own hairs. The sliders for the weight of a loc (`density`) and for its felt (`locBend`) do nothing to it. Water makes it as much heavier, and as much softer, as it does to any other loc.',why:'The growth of the loc already says how much hair lies at every place and how firmly it is held there.',effect:'Two locs of the same thickness can weigh and bend differently. How stiff the felt in such a loc is was never measured either, see lab/hair/bending.js.',evidence:'assumption'},
 {id:'carry-soft-loc',where:'locStiffness, usualRadius',what:'How stiff a loc is against bending is a guess: its hairs side by side, and the felt between them, which makes a loc 7 mm thick `locBend` times as stiff as its hairs alone. At 4 mm that is 1.3 times, at 12 mm 3.9 times.',why:'Nobody has bent a loc in a test. That felt grows with the fourth power of the thickness, and loose hairs with the second, follows from the theory of beams.',effect:'It decides how far the root turns along when a hand lifts a slack loc, and whether a thick and long loc stands by its own stiffness. Under a pull of more than about 0.1 N the pull decides.',evidence:'assumption'},
 {id:'carry-held-slack',where:'locLoad',what:'A loc that hangs slack between root and hand loads its root with the weight from the root to its lowest point only.',why:'The hand carries the rest.',effect:'The small sideways pull of the sagging part, a few thousandths of a newton, is left out.',evidence:'derived'},
 {id:'carry-way',where:'pullWay',what:'The shortest way round the head is found with 40 points that are pulled tight 60 times.',why:'There is no formula for a real head.',effect:'The way is at most about 1 mm too long on 200 mm.',evidence:'derived'},
 {id:'carry-hair-under',where:'pullWay',what:'A loc that is pulled across the head slides on a smooth head. The hair of other locs under it is not there.',why:'Contact forces between locs are not known.',effect:'In truth it would lie some mm higher and rub more.',evidence:'assumption'}
]

/** Map of the head for quick questions about places near the skin.
 * @param {object} options - the head [see below]
 * @param {Function} options.surface - surface(u, v, out), point of the scalp [rad, mm]
 * @param {number[]} options.middle - point from which the map is measured [mm]
 * @param {object} options.reach - {u, v}: ends of the map [rad]
 * @param {number} options.width - factor on the width of the head [ratio]
 * @param {number} options.depth - factor on the length of the head [ratio]
 * @param {(number[][]|null)} options.boxes - pieces of scalp that are there: [u, v, width, length] of each; null for a whole head [rad]
 * @param {(object[]|null)} options.deep - {thick} of every piece, see `blocksOf` in regions.js; null for a head that is solid below its skin [mm]
 * @returns {object} {columns, rows, reach, radius (one per place), normal (3 per place), placeOf(point, out) -> inside, height(point, normal) -> distance from the skin or Infinity} [mm, none]
 * @equation height = (|p - c| - radius) (n . direction), for a head on which every ray from the middle meets the skin once; inside a block the nearest of its faces counts
 * @source geometry
 * @limits carry-map, carry-crop
 */
export function headMap({surface,middle,reach,width=1,depth=1,boxes=null,deep=null}){
 const {columns,rows}=choices,radius=new Float32Array(columns*rows),normal=new Float32Array(3*columns*rows),du=(reach.u[1]-reach.u[0])/(columns-1),dv=(reach.v[1]-reach.v[0])/(rows-1)
 const p=[0,0,0],a=[0,0,0],b=[0,0,0],c=[0,0,0],d=[0,0,0]
 for(let j=0,n=0;j<rows;j++)for(let i=0;i<columns;i++,n++){
  const u=reach.u[0]+i*du,v=reach.v[0]+j*dv,s=.01
  surface(u,v,p)
  radius[n]=hypot(p[0]-middle[0],p[1]-middle[1],p[2]-middle[2])
  surface(min(u+s,reach.u[1]-1e-9),v,a);surface(max(u-s,reach.u[0]+1e-9),v,b);surface(u,min(v+s,reach.v[1]-1e-9),c);surface(u,max(v-s,reach.v[0]+1e-9),d) // not a limit: the slope at the edge is taken from inside
  const ax=a[0]-b[0],ay=a[1]-b[1],az=a[2]-b[2],bx=c[0]-d[0],by=c[1]-d[1],bz=c[2]-d[2],x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,size=hypot(x,y,z)||1 // not a limit: guards 0/0
  normal[3*n]=x/size;normal[3*n+1]=y/size;normal[3*n+2]=z/size
 }
 const place=[0,0]
 /** Scalp angles under a point.
  * @param {number[]} point - x, y, z in head axes [mm]
  * @param {number[]} out - receives u and v [rad]
  * @returns {boolean} false when the point lies over a part of the head that the map does not hold
  * @equation u = atan2(x/width, hypot(y/depth, z)), v = atan2(y/depth, z), measured from the middle
  * @source `surface` in lab/grid.js, solved for the angles
  * @limits carry-map
  */
 function placeOf(point,out){
  const x=(point[0]-middle[0])/width,y=(point[1]-middle[1])/depth,z=point[2]-middle[2]
  out[0]=atan2(x,sqrt(y*y+z*z));out[1]=atan2(y,z)
  return out[0]>=reach.u[0]&&out[0]<=reach.u[1]&&out[1]>=reach.v[0]&&out[1]<=reach.v[1]
 }
 /** Does a scalp place lie on a piece?
  * @param {number[]} box - the piece: [u, v, width, length] [rad]
  * @param {number} a - place from side to side [rad]
  * @param {number} b - place from front to back [rad]
  * @returns {boolean} true on it and on its edge [none]
  * @equation none, comparison
  * @source geometry
  * @limits none
  */
 const over=([u,v,wide,long],a,b)=>abs(a-u)<=abs(wide)/2&&abs(b-v)<=abs(long)/2
 /** Distance of a point under the skin of a piece from the nearest face of the block.
  * @param {number} piece - number of the piece over which the point lies [none]
  * @param {number} high - height over the resting skin, negative [mm]
  * @param {number} x - the point seen from the middle of the head, its width taken out [mm]
  * @param {number} y - the same from front to back, its length taken out [mm]
  * @param {number} z - the same upwards [mm]
  * @param {number[]} out - holds the outward direction of the skin and receives the one of the nearest face [none]
  * @returns {number} distance, negative inside the block, positive below it [mm]
  * @equation the nearest of skin, underside (at the thickness of the block) and those sides behind which no other piece goes on; way to a side = angle left x distance from the axis of that angle
  * @source geometry
  * @limits carry-crop
  */
 function below(piece,high,x,y,z,out){
  const [u,v,wide,long]=boxes[piece],low=deep[piece].thick+high,rho=hypot(y,z),d=hypot(x,rho),[a,b]=place
  let side=Infinity,sx=0,sy=0,sz=0
  for(const sign of [-1,1])for(const across of [true,false]){
   const left=across?(abs(wide)/2-sign*(a-u))*d:(abs(long)/2-sign*(b-v))*rho
   if(left>=side||boxes.some(box=>over(box,across?u+sign*(abs(wide)/2+.002):a,across?b:v+sign*(abs(long)/2+.002))))continue
   side=left
   if(across){sx=sign*rho/d;sy=-sign*x*y/(d*rho);sz=-sign*x*z/(d*rho)}else{sx=0;sy=sign*z/rho;sz=-sign*y/rho}
  }
  if(low>0&&-high<=low&&-high<=side)return high
  if(low<=side){for(let c=0;c<3;c++)out[c]=-out[c];return -low}
  out[0]=sx;out[1]=sy;out[2]=sz
  return -side
 }
 /** Distance of a point from the resting skin.
  * @param {number[]} point - x, y, z in head axes [mm]
  * @param {number[]} out - receives the outward direction of the skin [none]
  * @returns {number} height over the skin, negative inside, Infinity where the map ends; under the skin of a block the distance from its nearest face [mm]
  * @equation (|p - c| - radius) (n . direction), see `below` for a block
  * @source geometry
  * @limits carry-map, carry-crop
  */
 function height(point,out){
  const piece=placeOf(point,place)?boxes?boxes.findIndex(box=>over(box,place[0],place[1])):0:-1
  if(piece<0)return Infinity
  const x=(place[0]-reach.u[0])/du,y=(place[1]-reach.v[0])/dv,i=min(floor(x),columns-2),j=min(floor(y),rows-2),r=x-i,t=y-j,k=j*columns+i // not a limit: the last cell holds its own end
  const w0=(1-r)*(1-t),w1=r*(1-t),w2=(1-r)*t,w3=r*t,q=k+columns,near=w0*radius[k]+w1*radius[k+1]+w2*radius[q]+w3*radius[q+1]
  for(let c=0;c<3;c++)out[c]=w0*normal[3*k+c]+w1*normal[3*k+3+c]+w2*normal[3*q+c]+w3*normal[3*q+3+c]
  const dx=point[0]-middle[0],dy=point[1]-middle[1],dz=point[2]-middle[2],far=sqrt(dx*dx+dy*dy+dz*dz)
  const high=(far-near)*(dx*out[0]+dy*out[1]+dz*out[2])/far
  return deep&&high<0?below(piece,high,dx/width,dy/depth,dz,out):high
 }
 return {columns,rows,reach,radius,normal,placeOf,height}
}

/** What the pieces of a loc weigh that knows its own hairs.
 * @param {object} h - guide of the loc; inside.mass = dry weight per mm at every joint, from lab/hair/bending.js [g/mm]
 * @param {object} settings - scalp settings: wetness [share]
 * @returns {(Function|null)} weight per length of the piece that ends at joint j, with its water [kg/mm]; null for a loc that is only known by its thickness
 * @equation mean of both ends of the piece x (1 + (w - 1) wetness), w = weight of a soaked loc over that of a dry one
 * @source the hairs of the loc, what products have left on it and its beads, see `gramsAt` in lab/hair/bending.js; wetWeight in evidence.js
 * @limits carry-own-hairs
 */
export function ownWeight(h,settings){
 const m=h.inside?.mass
 if(!m)return null
 const water=1e-3*(1+(fixed.wetWeight-1)*settings.wetness)
 return j=>(m[j]+m[j-1])/2*water
}
/** How stiff the pieces of a loc are that knows its own hairs.
 * @param {object} h - guide of the loc; inside.bend = stiffness against bending at every joint, dry, from lab/hair/bending.js [N mm2]
 * @param {object} settings - scalp settings: hairModulus, wetness, weakShare [GPa, share, share]
 * @returns {(Function|null)} bending moment per curvature at joint j, as wet as it is now [N mm2]; null for a loc that is only known by its thickness
 * @equation B dry x modulus of the hair now / modulus of dry hair
 * @source `bendingAt` in lab/hair/bending.js; `fibreState` in strand.js
 * @limits carry-own-hairs
 */
export function ownStiffness(h,settings){
 const b=h.inside?.bend
 if(!b)return null
 const soft=fibreState(settings).modulus/fibreState({...settings,wetness:0}).modulus
 return j=>b[j]*soft
}

/** Force and turning load that a loc puts on its root in the pose it has now.
 * @param {object} options - the loc and the world around it [see below]
 * @param {number[][]} options.line - points of the loc from the pore to the tip [mm]
 * @param {number[]} options.radii - radius of the loc at every point [mm]
 * @param {number[]} options.neck - place about which the turning load is counted [mm]
 * @param {number[]} options.gravity - direction and size of the weight in head axes [m/s2]
 * @param {number} options.density - density of the loc, water included [g/cm3]
 * @param {(Float64Array|null)} options.speeding - acceleration of every point in head axes, 3 per point, or null for a loc at rest [mm/s2]
 * @param {(object|null)} options.map - what the loc can lie on: {height(point, normal, radius) -> distance from the skin}, such as the result of `headMap`; null leaves the head out [mm]
 * @param {number} options.held - number of the point in a hand, 0 for none [none]
 * @param {number} options.from - first point whose weight counts [none]
 * @param {(Function|null)} options.own - result of `ownWeight`; null weighs the loc by its thickness and its density [kg/mm]
 * @param {number[]} options.ends - shares of the first and of the last piece where a loc that was cut begins and ends [share]
 * @param {(Float64Array|null)} options.support - receives what the head carries at every point, 3 per point; null when nobody asks [N]
 * @returns {object} {force, moment, weightN, resting}: load on the root [N, N mm], weight of the loc [N], points that lie on the head [none]
 * @equation F = sum m (g - a), half of the mass of every piece at each of its ends, less at every touching point the part of the sum so far that presses into the skin; M = sum (x - neck) x f. A piece that is there from share a to share b has b - a of its mass, (a + b) / 2 of that on its outer end
 * @source statics of a hanging chain; frictionless support; the same masses as in rods.js
 * @limits carry-touch, carry-other-locs, carry-held-slack; with a hand on the loc the moment is not known from here, only the force is
 */
export function locLoad({line,radii,neck,gravity,density,speeding=null,map=null,held=0,from=1,own=null,ends=[0,1],support=null}){
 const force=[0,0,0],moment=[0,0,0],n=[0,0,0],last=line.length-1
 let weightN=0,resting=0,end=last
 const g=hypot(...gravity)
 if(held>0&&g>0){
  // The lowest point between root and hand: what hangs beyond it hangs on the hand.
  let low=-Infinity
  for(let j=0;j<=min(held,last);j++){ // not a limit: the hand cannot hold a point behind the tip
   const drop=(line[j][0]*gravity[0]+line[j][1]*gravity[1]+line[j][2]*gravity[2])/g
   if(drop>low){low=drop;end=j}
  }
 }
 /** Adds one force at one place to the load.
  * @param {number[]} p - place [mm]
  * @param {number} x - force [N]
  * @param {number} y - same, second number [N]
  * @param {number} z - same, third number [N]
  * @returns {undefined} changes force and moment
  * @equation F += f, M += (p - neck) x f
  * @source statics
  * @limits none
  */
 const put=(p,x,y,z)=>{
  const a=p[0]-neck[0],b=p[1]-neck[1],c=p[2]-neck[2]
  force[0]+=x;force[1]+=y;force[2]+=z
  moment[0]+=b*z-c*y;moment[1]+=c*x-a*z;moment[2]+=a*y-b*x
 }
 /** Adds weight and swing of one half of a piece.
  * @param {number[]} p - joint at its end [mm]
  * @param {number} j - number of that joint [none]
  * @param {number} mass - its mass [kg]
  * @returns {undefined} changes force and moment
  * @equation f = m (g - a)
  * @source Newton's law
  * @limits none
  */
 const pull=(p,j,mass)=>{
  /** Speeding up of the joint along one axis.
   * @param {number} k - axis: 0 x, 1 y, 2 z [none]
   * @returns {number} acceleration, 0 when none was given [m/s2]
   * @equation mm/s2 / 1000
   * @source the caller, see `speeding`
   * @limits none
   */
  const a=k=>speeding?speeding[3*j+k]*1e-3:0 // not a limit: no speeding was given
  put(p,mass*(gravity[0]-a(0)),mass*(gravity[1]-a(1)),mass*(gravity[2]-a(2)))
 }
 /** Lets the head carry what presses on it at a joint.
  * @param {number[]} p - the joint [mm]
  * @param {number} j - its number [none]
  * @returns {undefined} changes force, moment and resting
  * @equation f = - (F . n) n when F presses into the skin
  * @source statics, frictionless support
  * @limits carry-touch
  */
 const lean=(p,j)=>{
  if(map.height(p,n,radii[j])>radii[j]+choices.near)return
  const press=force[0]*n[0]+force[1]*n[1]+force[2]*n[2]
  if(press>=0)return
  resting++
  put(p,-press*n[0],-press*n[1],-press*n[2])
  if(support)for(let k=0;k<3;k++)support[3*j+k]=-press*n[k]
 }
 for(let j=last;j>=from;j--){
  const p=line[j],q=line[j-1],long=hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),r=(radii[j]+radii[j-1])/2
  const a=j===1?ends[0]:0,b=j===last?ends[1]:1
  // Mass in kg from mm3 and g/cm3; force in N from m/s2.
  const mass=(own?own(j)*long:PI*r*r*long*density*1e-6)*(b-a),outer=(a+b)/2
  weightN+=mass*g
  if(j>end)continue
  pull(p,j,mass*outer)
  if(map)lean(p,j)
  pull(q,j-1,mass*(1-outer))
 }
 return {force,moment,weightN,resting}
}

/** Way of a pulled loc from its root to the hand, round the head when the head is in between.
 * @param {number[]} from - place where the loc leaves its root hairs [mm]
 * @param {number[]} hand - place of the hand [mm]
 * @param {object} map - result of `headMap` [none]
 * @param {number} radius - radius of the loc [mm]
 * @param {number} friction - friction of the loc on the head [ratio]
 * @returns {object} {length [mm], first: place towards which the root is pulled [mm], beyond: rest of the way from there to the hand [mm], share: pull at the root over pull of the hand [ratio], bend: angle by which the head turns the loc [rad], press: places where the loc presses on the head, {point [mm], normal [none], share: pressing force over pull of the hand [ratio], along: direction of the rubbing force on the skin [none]}}
 * @equation shortest line outside the head; pull behind an arc = pull before it x exp(-friction x angle) (Euler and Eytelwein)
 * @source geometry; rope over a drum (established)
 * @limits carry-way, carry-hair-under
 */
export function pullWay(from,hand,map,radius,friction){
 const count=choices.beads,beads=Array.from({length:count+1},(_,i)=>from.map((x,a)=>x+(hand[a]-x)*i/count)),n=[0,0,0],lift=radius+.15
 const straight=hypot(hand[0]-from[0],hand[1]-from[1],hand[2]-from[2])
 /** Pushes all inner points out of the head.
  * @returns {number} largest push [mm]
  * @equation p += (lift - height) n where height < lift
  * @source geometry
  * @limits carry-map
  */
 const clear=()=>{
  let worst=0
  for(let i=1;i<count;i++){
   const p=beads[i]
   for(let k=0;k<3;k++){
    const inside=lift-map.height(p,n)
    if(!(inside>1e-6))break
    for(let a=0;a<3;a++)p[a]+=inside*n[a]
    if(inside>worst)worst=inside
   }
  }
  return worst
 }
 const free={length:straight,first:hand,beyond:0,share:1,bend:0,press:[]}
 // The first bead sits next to the root, which is close to the skin anyway: it does not count as a crossing.
 let crossed=false
 for(let i=2;i<count&&!crossed;i++)if(map.height(beads[i],n)<lift-.5)crossed=true
 if(!crossed)return free
 clear()
 for(let round=0;round<choices.rounds;round++){
  for(let way=0;way<2;way++)for(let k=1;k<count;k++){
   const i=way?count-k:k,p=beads[i],a=beads[i-1],b=beads[i+1]
   for(let c=0;c<3;c++)p[c]+=.95*((a[c]+b[c])/2-p[c])
  }
  clear()
 }
 let length=0,bend=0
 const press=[],turn=new Float64Array(count+1),piece=beads.slice(1).map((p,i)=>hypot(p[0]-beads[i][0],p[1]-beads[i][1],p[2]-beads[i][2]))
 for(const x of piece)length+=x
 for(let i=1;i<count;i++){
  const a=beads[i-1],p=beads[i],b=beads[i+1],dot=((p[0]-a[0])*(b[0]-p[0])+(p[1]-a[1])*(b[1]-p[1])+(p[2]-a[2])*(b[2]-p[2]))/(piece[i-1]*piece[i]||1) // not a limit: guards 0/0
  turn[i]=acos(min(1,max(-1,dot))) // not a limit: keeps rounding out of acos
  if(map.height(p,n)>lift+.3)turn[i]=0
  bend+=turn[i]
 }
 // Pull at each bend, from the hand back to the root.
 let pull=1,first=count
 for(let i=count-1;i>0;i--){
  if(!turn[i])continue
  const p=beads[i],b=beads[i+1],after=pull*exp(-friction*turn[i])
  map.height(p,n)
  press.push({point:p.slice(),normal:n.slice(),share:pull*turn[i],along:b.map((x,c)=>(x-p[c])/(piece[i]||1)*(pull-after))}) // not a limit: guards 0/0
  pull=after;first=i
 }
 // The root is pulled towards a place far enough away that a small error of a bead does not turn the pull.
 let reach=0,at=0
 while(at<first&&at<count){reach+=piece[at];at++}
 while(reach<8&&at<count){reach+=piece[at];at++}
 return {length,first:beads[at],beyond:length-reach,share:pull,bend,press}
}

/** Mean of the squared widths of the hairs in a loc.
 * @param {object} settings - scalp settings
 * @param {number} settings.hairWide - middle of the long widths of the hairs [um]
 * @param {number} settings.hairThin - middle of the short widths [um]
 * @param {number} settings.hairSpread - spread of both, as standard deviation of the logarithm [share]
 * @returns {number} mean of w^2 + t^2 [mm2]
 * @equation (w^2 + t^2) exp(2 s^2), the mean of the spread that `rootRecords` in follicle.js draws from
 * @source mean of a log-normal spread (statistics)
 * @limits none
 */
export const hairSquare=({hairWide,hairThin,hairSpread})=>(hairWide**2+hairThin**2)*exp(2*hairSpread**2)*1e-6

/** Radius of the loc for which the setting `locBend` is given.
 * @returns {number} radius [mm]
 * @equation half of 7 mm
 * @source a usual loc of this project; the choice only says which loc the number of the setting belongs to
 * @limits carry-soft-loc
 */
export const usualRadius=3.5

/** Stiffness of a loc against bending.
 * @param {object} loc - what the loc is made of [see below]
 * @param {number} loc.radius - radius of the loc [mm]
 * @param {number} loc.square - result of `hairSquare` [mm2]
 * @param {number} loc.density - density of the dry loc [g/cm3]
 * @param {object} settings - scalp settings: hairModulus, wetness, weakShare, locBend [GPa, share, share, ratio]
 * @returns {number} bending moment per curvature [N mm2]
 * @equation B = (1 + (locBend - 1) (r / 3.5 mm)^2) x E A (w^2 + t^2) / 32, A = area of hair in the cut = pi r^2 x density of the loc / density of hair; one hair has E pi w t^3 / 64 about one axis and E pi w^3 t / 64 about the other, here the mean. The first part are the hairs side by side, it grows with r^2. The second is the felt between them, a solid round rod, it grows with r^4
 * @source beam theory for hairs that lie side by side and slide on each other, and for a solid rod (established). Felt of packing f has a modulus of 3 K E f^3 (law of van Wyk 1946, https://core.ac.uk/download/80918115.pdf). locBend = 2 stands for K = 0.0015; four mats of needled plastic fibres had 0.0012 to 0.0051 (Alirezazadeh et al. 2018, https://core.ac.uk/download/297994214.pdf). How strong the felt of a loc is was never measured, so locBend is an assumption
 * @limits carry-soft-loc
 */
export function locStiffness({radius,square,density=fixed.locDensity},settings){
 return (1+(settings.locBend-1)*(radius/usualRadius)**2)*fibreState(settings).modulus*PI*radius*radius*density/fixed.fibreDensity*square/32
}

/** How firmly the root hairs of a loc hold its stem against turning, and about which point of it they let it turn.
 * @param {object} root - the root of the loc [see below]
 * @param {number} root.hairs - number of its root hairs [none]
 * @param {number} root.stem - how far up the loc they reach [mm]
 * @param {boolean} root.own - true for a loc of real hairs [none]
 * @param {object} settings - scalp settings: hairWide, hairThin, hairSpread, hairModulus, weakShare, wetness [um, um, share, GPa, share, share]
 * @returns {object} {at: how far up the stem that point lies [mm]; tip: turning moment per angle when the stem falls over to a side [N mm/rad]; spin: the same when it turns about itself [N mm/rad]}; null for stubble, where no root hair reaches up the loc: every hair stands in its own pore there, and the stem stands still
 * @equation B = E pi w t^3 / 64 exp(7.4 s^2), the mean bending stiffness of one hair; at = 0.32 l, tip = n B (1.7 / l + 0.064 per mm), spin = n B 15.5 mm / l^2, l = length of the stem. The first part of `tip` are hairs that bend, the second is the star of hairs around the stem that pull and push
 * @source the numbers were fitted to real bundles of root hairs (bundle.js) that were turned by 10 to 60 degrees: 19 roots with 530 to 653 hairs, stems of 10.6, 15.6 and 24.6 mm. Below 0.3 l the hairs of the far side get straight and hold ten times as firmly, above it the moment stays the same, and the weight of the loc draws it to the lowest of these points
 * @limits rod-root
 */
export function rootHold({hairs,stem,own=false},settings){
 if(!(stem>0))return null
 const {hairWide,hairThin,hairSpread}=settings,one=fibreState(settings).modulus*PI*hairWide*hairThin**3*1e-12/64*exp(7.4*hairSpread**2),all=hairs*one
 return own?{at:0,tip:43*all/stem,spin:45*all/stem}:{at:.32*stem,tip:all*(1.7/stem+.064),spin:15.5*all/stem**2}
}

/** Density of a loc with its water.
 * @param {number} wetness - 0 dry, 1 soaked [share]
 * @param {number} dry - density of the dry loc [g/cm3]
 * @returns {number} density [g/cm3]
 * @equation density = dry (1 + (w - 1) wetness), w = weight of a soaked loc over that of a dry one
 * @source locDensity and wetWeight in evidence.js, as `locWeight` in bundle.js
 * @limits an even density along the loc
 */
export const wetDensity=(wetness,dry=fixed.locDensity)=>dry*(1+(fixed.wetWeight-1)*wetness)

/** Weight of one gram, for readers who think in grams.
 * @returns {number} weight [N]
 * @equation 0.001 kg x 9.81 m/s2
 * @source strand.js
 * @limits none
 */
export const gram=gramForce
