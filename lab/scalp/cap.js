// The scalp as one stiff cap that glides over the skull.
// Skin, fat and galea hang together, so the whole scalp slides as one piece on
// the loose layer below. It can only turn about the middle of the head: three
// unknowns. Near the neck line, the ears and the brow it is tied down and stays
// put. The first millimetres are easy, then the loose layer locks. The cap has
// weight and damping, so it swings back when a loc is let go.
//
// Units: mm, N, s, rad, kg. A turning moment is in N mm.
import {beside,placeTo,towards} from './chart.js'
import {headMiddle,headReach,hold} from './skin.js'
const {ceil,max,sqrt}=Math

/** Fixed numbers of the cap that are not settings.
 * @returns {object} {spacing [mm], test [mm], crown [rad], slope [rad]}
 * @equation none, numerical choices: spacing of the sample points; slide past the free one at which the lock is matched; place where the settings are meant; how far to each side the direction of the skull is taken from
 * @source PLAN.md L6 names the crown; the rest was chosen here and is checked in cap.test.mjs
 * @limits see limits: cap-samples, cap-lock-shape, cap-slope
 */
export const capNumbers={spacing:8,test:2,crown:[0,0],slope:.15}

/** Names of the numbers that carry the swing of the cap from one time step to the next.
 * @type {string[]} [none]
 * @equation none, names
 * @source this file, `finish`
 * @limits none
 */
const carried=['speed','turnBefore','speedBefore','old']

/** Every simplification and every number held back in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'cap-rigid',where:'Cap',what:'The whole scalp turns as one stiff piece. It does not stretch while it glides.',why:'Three unknowns are enough for a glide that was measured as one number per head.',
  effect:'A pull at the side moves the far side too. On a real head the glide probably dies out with distance.',evidence:'assumption'},
 {id:'cap-tangent',where:'matrix',what:'The part of the turn that would lift the scalp off the skull or push it in is taken away.',why:'The head is not a ball. Without this the scalp would leave the skull by up to 1.6 times its glide on the steepest slopes.',
  effect:'Small change to PLAN.md L6, which has the plain turn. At the crown both give the same.',evidence:'derived'},
 {id:'cap-small-turn',where:'matrix, advance',what:'The glide follows the turn in a straight line, and the frame of the skin does not turn with it.',why:'The turn stays under 0.12 rad for a glide of 10 mm.',effect:'Lengths are off by up to 0.6 %, directions by up to 7 degrees at 10 mm.',evidence:'derived'},
 {id:'cap-samples',where:'Cap',what:'The loose layer is summed over sample points about 8 mm apart.',why:'Fast enough for every solver step.',effect:'Half the spacing changes the glide at the crown by the amount printed in cap.test.mjs.',evidence:'derived'},
 {id:'cap-lock-shape',where:'constructor',what:'The lock is matched to the setting slideLock at one slide, 2 mm past the free one, as the mean of front to back and side to side.',why:'The setting speaks of the force at the crown, the model needs a pressure at every place.',
  effect:'At other slides the force at the crown differs from the setting by the amount printed in cap.test.mjs.',evidence:'assumption'},
 {id:'cap-lock-law',where:'constructor, evaluate, energy',what:'That the loose layer locks, and how hard, was never measured on an intact scalp.',why:'Only the free glide and loads on cut scalp edges are known.',effect:'Slides beyond 6 mm are a guess.',evidence:'assumption'},
 {id:'cap-no-friction',where:'Cap',what:'Pressing on the scalp does not make it glide harder. The dry friction of 0.06 seen in one test is contained in slideResistance.',why:'The test pressed with 20 N. Its split into spring and friction was not published.',
  effect:'Too easy to move under a hard press, too hard under none, and it always glides back to the middle.',evidence:'assumption'},
 {id:'cap-mass',where:'Cap',what:'The weight is spread evenly over all of the scalp that can move. The swing of all three turns has one frequency.',why:'Thickness differs by a factor of two at most.',effect:'Swing times are rough. Nobody recorded one.',evidence:'assumption'},
 {id:'cap-damping',where:'Cap',what:'Damping is a share of the mass (2 z w0 J).',why:'One number is all that the setting offers.',effect:'The same damping ratio in every direction as long as the glide is free, less when it locks.',evidence:'assumption'},
 {id:'cap-time-steps',where:'begin',what:'Two-step time rule. When a step is more than twice the one before, one step of the simpler rule is taken.',why:'The two-step rule can swing up when steps grow by more than 2.4 times.',effect:'Steps longer than about 0.02 s damp the swing too much. The place of rest does not change.',evidence:'derived'},
 {id:'cap-at-once',where:'begin',what:'A step of zero or endless time leaves out mass and damping and stops the swing.',why:'Both ask for the balance, not for the way to it.',effect:'After such a step the cap is at rest. A balance that is found once more within a step, because a hair has failed in it, keeps both, see `again`.',evidence:'derived'},
 {id:'cap-solve',where:'solve',what:'At most 60 Newton steps and 40 shortenings of a step when the cap is moved without skin.',why:'A loop needs an end.',effect:'If it is reached, `converged` is false and the left-over moment is returned.',evidence:'derived'},
 {id:'cap-slope',where:'look',what:'The direction along the skull is taken from the skin 0.15 rad (14 mm) to each side.',why:'The scalp glides over bone. The scan also shows things that lie on the bone, such as a step of a few mm at the hairline, and along those the glide would jump from place to place.',
  effect:'Over the brow and other narrow ridges the glide runs straighter than the skin. With 0.02 rad the skin at the hairline would be squeezed by up to 1.3 in a glide of 7 mm, with 0.15 by 0.33 at most.',evidence:'assumption'},
 {id:'cap-map-edge',where:'matrixAt',what:'A place outside `reach` takes the glide of the nearest place on its edge.',why:'A surface that is only known on a part of the head has no neighbours there.',effect:'None in the simulator, which gives the whole head. Tests with a smaller map.',evidence:'derived'}
]

/** The sliding scalp: three turns, a spring that locks, weight and damping.
 * Use it alone with solve(), or hand it to a SkinSheet as `sheet.cap`, which then solves skin, necks and cap together.
 */
export class Cap{
 /** Samples the scalp and turns the settings, which are forces at the crown, into numbers per area.
  * @param {object} options - what the scalp looks like and how it glides [see below]
  * @param {Function} options.surface - surface(u, v, out), point of the scalp [rad, mm]
  * @param {Function} options.slideTaper - slideTaper(u, v), 1 where the scalp glides, 0 where it is tied down [rad, share]
  * @param {object} options.settings - slideFree, slideResistance, slideLock, scalpMass, slideDamping [mm, N/mm, N/mm2, kg, ratio]
  * @param {object} options.reach - {u, v} ends of the head map [rad]
  * @param {Array} options.middle - point about which the scalp turns [mm]
  * @param {number} options.spacing - distance of the sample points [mm]
  * @returns {Cap} cap at rest
  * @equation kt = slideResistance x compliance of the crown at kt = 1; kl from F s = kt w K w + kl sum(a max(0, |s| - free)^2 |s|) at s = free + 2 mm; mass per area = scalpMass / area that can move
  * @source PLAN.md L6; 01-L122 to L126, 02-G01 to G03, 02-F01; virtual work
  * @limits see limits: cap-rigid, cap-samples, cap-lock-shape, cap-lock-law, cap-no-friction, cap-mass, cap-damping
  */
 constructor({surface,slideTaper,settings,reach=headReach,middle=headMiddle,spacing=capNumbers.spacing}){
  this.surface=surface;this.taper=slideTaper;this.middle=middle;this.reach=reach;this.arm=0
  this.turn=new Float64Array(3);this.start=new Float64Array(3);this.torque=new Float64Array(3);this.stiffness=new Float64Array(9);this.load=new Float64Array(3)
  this.speed=new Float64Array(3);this.now=new Float64Array(3);this.speedNow=new Float64Array(3);this.turnBefore=new Float64Array(3);this.speedBefore=new Float64Array(3);this.old=new Float64Array(3);this.way=new Float64Array(3)
  this.lastStep=0;this.pace=[0,0,0];this.step=0;this.found=new Float64Array(3);this.past={lastStep:0};for(const key of carried)this.past[key]=new Float64Array(3)
  this.frame={point:new Float64Array(3),normal:new Float64Array(3),a:new Float64Array(3),b:new Float64Array(3)};this.place=new Float64Array(9)
  const [low,high]=reach.u,[first,last]=reach.v,crown=this.look(...capNumbers.crown).point,arm=this.arm=sqrt(this.gap(crown,middle))
  const nu=ceil((high-low)*arm/spacing),nv=ceil((last-first)*arm/spacing),du=(high-low)/nu,dv=(last-first)/nv,samples=[],areas=[],corner=[0,1,2,3].map(()=>new Float64Array(3)),mid=new Float64Array(3),normal=new Float64Array(3),S=new Float64Array(9)
  let moving=0
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
   const u=low+(i+.5)*du,v=first+(j+.5)*dv,share=slideTaper(u,v)
   if(share===0)continue
   corner.forEach((p,k)=>surface(hold(u+(k%2-.5)*du,low,high),hold(v+((k>>1)-.5)*dv,first,last),p))
   // half the cross product of the diagonals: area and direction of the cell
   const [p,q,r,s]=corner,x=[0,1,2].map(k=>s[k]-p[k]),y=[0,1,2].map(k=>r[k]-q[k]),area=this.across(x,y,normal)/2
   for(let k=0;k<3;k++)mid[k]=(p[k]+q[k]+r[k]+s[k])/4
   this.matrix(mid,0,normal,0,share,S,0)
   samples.push(...S);areas.push(area);moving+=area
  }
  this.samples=Float64Array.from(samples);this.areas=Float64Array.from(areas);this.area=moving
  const unit=this.unit=new Float64Array(9)
  areas.forEach((a,i)=>{for(let r=0;r<3;r++)for(let c=0;c<3;c++)for(let k=0;k<3;k++)unit[3*r+c]+=a*samples[9*i+3*k+r]*samples[9*i+3*k+c]})
  // A force of 1 N at the crown, front to back and side to side, with a spring of 1 N/mm3 below.
  const at=this.matrixAt(...capNumbers.crown,this.place,0),{slideFree:free,slideResistance,slideLock}=settings,s=free+capNumbers.test
  const pulls=[[1,0,0],[0,1,0]].map(t=>{const m=[0,1,2].map(k=>at[k]*t[0]+at[3+k]*t[1]+at[6+k]*t[2]),w=solve3(unit,m,new Float64Array(3));return {w,give:m[0]*w[0]+m[1]*w[1]+m[2]*w[2]}})
  this.free=free;this.spring=slideResistance*(pulls[0].give+pulls[1].give)/2
  this.lock=0
  for(const {w,give} of pulls){
   let past=0
   for(let i=0;i<areas.length;i++){const long=this.slideOf(9*i,w,s/give);past+=areas[i]*max(0,long-free)**2*long}
   this.lock+=((slideResistance*s+slideLock*(s-free)**2)*s-this.spring*s*s/give)/past/2
  }
  // kg mm2 / s2 is 0.001 N mm
  this.inertia=1e-3*settings.scalpMass/moving;this.rate=sqrt(this.spring/this.inertia);this.drag=2*settings.slideDamping*this.rate*this.inertia
 }
 /** Point and outward direction of the scalp at a place.
  * @param {number} u - side coordinate [rad]
  * @param {number} v - front to back coordinate [rad]
  * @returns {object} {point [mm], normal [none]}, the same object every time
  * @equation normal = Pa x Pb from the places `slope` to both sides, along two directions square to each other; at the edge of the map from there to one side
  * @source none, geometry
  * @limits see limits: cap-map-edge, cap-slope
  */
 look(u,v){
  const {surface,frame}=this,{point,normal,a,b}=frame,[low,high]=this.reach.u,[first,last]=this.reach.v,far=capNumbers.slope
  // First to the edge of the map, then to both sides of it: so one of the two places always lies inside.
  u=hold(u,low,high);v=hold(v,first,last)
  const e=towards(u,v),along=[]
  for(const way of beside(e)){
   for(const [side,out] of [[far,a],[-far,b]]){const [p,q]=placeTo(e.map((t,k)=>t+side*way[k]));surface(hold(p,low,high),hold(q,first,last),out)}
   along.push([a[0]-b[0],a[1]-b[1],a[2]-b[2]])
  }
  this.across(...along,normal);surface(u,v,point)
  return frame
 }
 /** Squared distance of two points.
  * @param {Array} a - first point [mm]
  * @param {Array} b - second point [mm]
  * @returns {number} squared distance [mm2]
  * @equation |a - b|^2
  * @source none, geometry
  * @limits none
  */
 gap(a,b){return (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2}
 /** Direction and size of a cross product.
  * @param {Array} x - first vector [mm]
  * @param {Array} y - second vector [mm]
  * @param {Float64Array} out - receives the unit vector [none]
  * @returns {number} size of x cross y [mm2]
  * @equation x cross y
  * @source none, geometry
  * @limits none
  */
 across(x,y,out){
  const a=x[1]*y[2]-x[2]*y[1],b=x[2]*y[0]-x[0]*y[2],c=x[0]*y[1]-x[1]*y[0],size=sqrt(a*a+b*b+c*c)
  out[0]=a/size;out[1]=b/size;out[2]=c/size
  return size
 }
 /** How a point of the scalp glides when the cap turns by a small angle.
  * @param {Array} points - list of points [mm]
  * @param {number} p - place of the point in the list [none]
  * @param {Array} normals - list of outward directions [none]
  * @param {number} n - place of the direction in the list [none]
  * @param {number} taper - share of the glide there [share]
  * @param {Float64Array} out - receives nine numbers by rows [mm per rad]
  * @param {number} at - where to write them [none]
  * @returns {Float64Array} out [mm per rad]
  * @equation S w = taper (1 - n n^T) (w x (P - middle))
  * @source PLAN.md L6, kept along the skull
  * @limits see limits: cap-tangent, cap-small-turn
  */
 matrix(points,p,normals,n,taper,out,at){
  const m=this.middle,x=taper*(points[p]-m[0]),y=taper*(points[p+1]-m[1]),z=taper*(points[p+2]-m[2]),a=normals[n],b=normals[n+1],c=normals[n+2]
  const e=c*y-b*z,f=a*z-c*x,g=b*x-a*y
  out[at]=-a*e;out[at+1]=z-a*f;out[at+2]=-y-a*g
  out[at+3]=-z-b*e;out[at+4]=-b*f;out[at+5]=x-b*g
  out[at+6]=y-c*e;out[at+7]=-x-c*f;out[at+8]=-c*g
  return out
 }
 /** The same for a place on the scalp.
  * @param {number} u - side coordinate [rad]
  * @param {number} v - front to back coordinate [rad]
  * @param {Float64Array} out - receives nine numbers by rows [mm per rad]
  * @param {number} at - where to write them [none]
  * @returns {Float64Array} out [mm per rad]
  * @equation see matrix
  * @source PLAN.md L6
  * @limits see limits: cap-map-edge
  */
 matrixAt(u,v,out,at){
  const {point,normal}=this.look(u,v)
  return this.matrix(point,0,normal,0,this.taper(u,v),out,at)
 }
 /** Glide of the scalp at a place.
  * @param {number} u - side coordinate [rad]
  * @param {number} v - front to back coordinate [rad]
  * @param {Array} out - receives [x, y, z] [mm]
  * @returns {Array} out
  * @equation S turn
  * @source PLAN.md L6
  * @limits see limits: cap-small-turn
  */
 slide(u,v,out){
  const S=this.matrixAt(u,v,this.place,0),[x,y,z]=this.turn
  for(let k=0;k<3;k++)out[k]=S[3*k]*x+S[3*k+1]*y+S[3*k+2]*z
  return out
 }
 /** Adds a force at a place on the scalp to the outside moment, for example the weight of a loc outside the skin window.
  * @param {number} u - side coordinate [rad]
  * @param {number} v - front to back coordinate [rad]
  * @param {Array} force - [x, y, z] [N]
  * @returns {Float64Array} load, the outside moment so far [N mm]
  * @equation load += S^T force
  * @source virtual work
  * @limits clear it with load.fill(0)
  */
 loadAt(u,v,force){
  const S=this.matrixAt(u,v,this.place,0),{load}=this
  for(let k=0;k<3;k++)load[k]+=S[k]*force[0]+S[3+k]*force[1]+S[6+k]*force[2]
  return load
 }
 /** Length of the glide of a sample point.
  * @param {number} at - place of the point in samples [none]
  * @param {Float64Array} turn - turn of the cap [rad]
  * @param {number} scale - factor on the turn [none]
  * @returns {number} glide [mm]
  * @equation |S turn| scale
  * @source PLAN.md L6
  * @limits none
  */
 slideOf(at,turn,scale){
  const {samples:S}=this,x=turn[0],y=turn[1],z=turn[2]
  return scale*sqrt((S[at]*x+S[at+1]*y+S[at+2]*z)**2+(S[at+3]*x+S[at+4]*y+S[at+5]*z)**2+(S[at+6]*x+S[at+7]*y+S[at+8]*z)**2)
 }
 /** Prepares a time step: how speed and swing follow from the turn at its end.
  * @param {number} dt - time step; 0 or Infinity = balance only [s]
  * @returns {undefined} fills pace, now and speedNow
  * @equation x' = (c x - now) / dt with c = (1 + 2r)/(1 + r), now = (1 + r) x0 - r^2/(1 + r) x1, r = dt / last step; the same rule again for x''
  * @source two-step backward differentiation with changing steps (established)
  * @limits see limits: cap-time-steps, cap-at-once
  */
 begin(dt){
  const {old,speed,turnBefore,speedBefore,now,speedNow,lastStep}=this,moving=dt>0&&dt<Infinity
  this.step=moving?dt:0
  const r=moving&&lastStep>0&&dt<=2*lastStep?dt/lastStep:0,c=(1+2*r)/(1+r),one=1+r,two=r*r/(1+r)
  this.pace[0]=moving?c/dt:0
  for(let k=0;k<3;k++){now[k]=moving?(one*old[k]-two*turnBefore[k])/dt:0;speedNow[k]=moving?(one*speed[k]-two*speedBefore[k])/dt:0}
 }
 /** Remembers the turn as the start of a solver step.
  * @returns {undefined}
  * @equation none, bookkeeping
  * @source none
  * @limits none
  */
 mark(){this.start.set(this.turn)}
 /** Turns the cap along a direction from the marked start.
  * @param {Float64Array} way - list that holds the direction [none]
  * @param {number} at - place of the direction in the list [none]
  * @param {number} scale - how far along it [rad]
  * @returns {undefined} changes turn
  * @equation turn = start + scale way
  * @source none, bookkeeping
  * @limits see limits: cap-small-turn
  */
 advance(way,at,scale){for(let k=0;k<3;k++)this.turn[k]=this.start[k]+scale*way[at+k]}
 /** Moment that holds the cap back, and its stiffness, at the present turn.
  * @returns {undefined} fills torque and stiffness [N mm, N mm per rad]
  * @equation torque = sum(a psi'(s)/s S^T S w) + D w' + J w'' - load; psi' = kt s + kl max(0, s - free)^2
  * @source PLAN.md L6; J = mass per area times sum(a S^T S), D = 2 z w0 J
  * @limits see limits: cap-lock-law
  */
 evaluate(){
  const {samples:S,areas,turn,torque,stiffness:K,unit,spring,lock,free,load,pace,now,speedNow,inertia,drag}=this,x=turn[0],y=turn[1],z=turn[2],c=pace[0]
  const kt=spring+c*drag+c*c*inertia
  for(let k=0;k<9;k++)K[k]=kt*unit[k]
  for(let r=0;r<3;r++){
   // w'' = c w' - speedNow and w' = c w - now
   let sum=-load[r]
   for(let k=0;k<3;k++){const slow=c*turn[k]-now[k];sum+=unit[3*r+k]*(spring*turn[k]+drag*slow+inertia*(c*slow-speedNow[k]))}
   torque[r]=sum
  }
  for(let i=0,s=0;i<areas.length;i++,s+=9){
   const p=S[s]*x+S[s+1]*y+S[s+2]*z,q=S[s+3]*x+S[s+4]*y+S[s+5]*z,r=S[s+6]*x+S[s+7]*y+S[s+8]*z,long=sqrt(p*p+q*q+r*r)
   if(long<=free)continue
   const over=long-free,f=areas[i]*lock*over*over/long,g=(areas[i]*lock*2*over-f)/(long*long)
   const a=S[s]*p+S[s+3]*q+S[s+6]*r,b=S[s+1]*p+S[s+4]*q+S[s+7]*r,d=S[s+2]*p+S[s+5]*q+S[s+8]*r
   torque[0]+=f*a;torque[1]+=f*b;torque[2]+=f*d
   K[0]+=g*a*a;K[1]+=g*a*b;K[2]+=g*a*d;K[3]+=g*b*a;K[4]+=g*b*b;K[5]+=g*b*d;K[6]+=g*d*a;K[7]+=g*d*b;K[8]+=g*d*d
   for(let m=0;m<3;m++)for(let n=0;n<3;n++)K[3*m+n]+=f*(S[s+m]*S[s+n]+S[s+3+m]*S[s+3+n]+S[s+6+m]*S[s+6+n])
  }
 }
 /** Accepts the turn as the end of the time step.
  * @returns {undefined} changes speed and the history
  * @equation x' = (c x - now) / dt
  * @source see begin
  * @limits see limits: cap-at-once
  */
 finish(){
  const {turn,speed,turnBefore,speedBefore,now,pace,step,past,found}=this
  for(const key of carried)past[key].set(this[key])
  past.lastStep=this.lastStep;found.set(turn)
  for(let k=0;k<3;k++){
   const fast=step?pace[0]*turn[k]-now[k]:0
   speedBefore[k]=step?speed[k]:0;speed[k]=fast
   turnBefore[k]=step?this.old[k]:turn[k];this.old[k]=turn[k]
  }
  this.lastStep=step
 }
 /** Goes back to the start of the step that was accepted last, so that its end can be found once more, for example without a hair that has failed in it. The turn that was found stays as the first guess.
  * Time does not stand still for a mass: a balance without it would let the whole scalp jump to where the pull holds it at rest, after every single hair that comes out.
  * @returns {undefined} changes the history; pace, now and speedNow are still those of that step. `finish` ends it again
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 again(){
  for(const key of carried)this[key].set(this.past[key])
  this.lastStep=this.past.lastStep
 }
 /** Returns to the turn of the last balance, when a search for the next one has failed.
  * @returns {undefined} changes turn
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 back(){this.turn.set(this.found)}
 /** Finds the turn of the cap under its outside moment, without skin and necks.
  * @param {number} dt - time step; 0 or Infinity = balance [s]
  * @param {boolean} again - the end of the last step once more, under the moment of now; dt is then the one of that step [none]
  * @returns {object} {converged, newton, leftNmm} [none, N mm]
  * @equation torque(turn) = 0 by Newton's method, steps shortened until the energy falls
  * @source established
  * @limits see limits: cap-solve
  */
 solve(dt=Infinity,again=false){
  if(again)this.again();else this.begin(dt)
  const {torque,way}=this
  const small=1e-10*(sqrt(dot3(this.load,this.load))+this.spring*this.unit[0]*.01)
  this.evaluate()
  let newton=0
  while(dot3(torque,torque)>small*small&&newton<60){
   newton++
   solve3(this.stiffness,torque,way)
   const first=dot3(way,torque)
   this.mark()
   let far=1
   for(let k=0;k<40;k++){this.advance(way,0,-far);this.evaluate();if(-dot3(way,torque)<=.9*first)break;far/=2}
  }
  const left=sqrt(dot3(torque,torque)),converged=left<=small
  if(converged)this.finish()
  return {converged,newton,leftNmm:left}
 }
 /** Energy stored in the loose layer.
  * @returns {number} energy [N mm]
  * @equation sum(a (kt/2 s^2 + kl/3 max(0, s - free)^3))
  * @source PLAN.md L6
  * @limits without the energy of motion
  */
 energy(){
  let sum=0
  for(let i=0;i<this.areas.length;i++){const s=this.slideOf(9*i,this.turn,1);sum+=this.areas[i]*(this.spring/2*s*s+this.lock/3*max(0,s-this.free)**3)}
  return sum
 }
 /** Everything the next time step depends on, except the outside moment.
  * @returns {object} plain numbers
  * @equation none, bookkeeping
  * @source none
  * @limits none
  */
 snapshot(){
  const {turn,speed,turnBefore,speedBefore,old,lastStep}=this
  return {turn:Array.from(turn),speed:Array.from(speed),turnBefore:Array.from(turnBefore),speedBefore:Array.from(speedBefore),old:Array.from(old),lastStep}
 }
 /** Goes back to a stored state.
  * @param {object} saved - result of snapshot [rad, rad/s, s]
  * @returns {undefined}
  * @equation none, bookkeeping
  * @source none
  * @limits none
  */
 restore(saved){
  this.turn.set(saved.turn);this.found.set(saved.old)
  // A step that is found once more right after this starts here.
  for(const key of carried){this[key].set(saved[key]);this.past[key].set(saved[key])}
  this.lastStep=this.past.lastStep=saved.lastStep
 }
}

/** Inner product of two vectors.
 * @param {Array} a - first vector [N mm]
 * @param {Array} b - second vector [N mm]
 * @returns {number} product [N2 mm2]
 * @equation a . b
 * @source established
 * @limits none
 */
function dot3(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}

/** Solves three equations.
 * @param {Float64Array} M - symmetric positive matrix, nine numbers by rows [N mm per rad]
 * @param {Array} b - right side [N mm]
 * @param {Float64Array} out - receives the answer [rad]
 * @returns {Float64Array} out [rad]
 * @equation Cramer's rule
 * @source established
 * @limits none
 */
function solve3(M,b,out){
 const [a,d,g,,e,h,,,i]=M,p=e*i-h*h,q=g*h-d*i,r=d*h-g*e,s=a*i-g*g,t=d*g-a*h,u=a*e-d*d,det=a*p+d*q+g*r
 out[0]=(p*b[0]+q*b[1]+r*b[2])/det;out[1]=(q*b[0]+s*b[1]+t*b[2])/det;out[2]=(r*b[0]+t*b[1]+u*b[2])/det
 return out
}
