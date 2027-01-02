// How the neck of a loc is turned. The neck is one solid piece and has one pose, but
// the hairs below it remember how it got there: a loc that was turned round once looks
// as before, while its root hairs are wound round each other. So the turn is told in
// two parts: which way the loc points, and how far it is wound about itself.
//
// Both are counted from the direction straight out of the skin. A loc can point
// anywhere but into the head, so on a whole head there is no place in its reach where
// the count could jump, and no second pose in which a wound loc could come to rest.
//
// Hairs that are wound by more than about a third of a turn touch each other. From
// there on they cannot run straight from the skin to the loc any more: they lie round
// each other like the threads of a rope, get longer with every further turn, draw the
// loc to the skin and turn it back.
//
// Units: mm, N, rad.
const {PI,abs,atan2,hypot,max,sqrt}=Math

/** Numbers of the winding. from: winding at which straight hairs would run through each other. soft: half the width of the change from straight to wound. packing: share of hair in a tightly wound bundle. round: way over which the pull of a hair that passes the middle of its loc turns to the other side.
 * @returns {object} {from [rad], soft [rad], packing [share], round [mm]}
 * @equation from = arccos(r / a) + arccos(r / b) with a, b = distances of pore and hair end from the axis, r = distance of the wound hair; 120 degrees for a = 2 b and r = 0.57 b
 * @source contact of turned filaments: Dawadi, Biswas, Chopin, Kudrolli 2025, equation 1, https://arxiv.org/html/2501.04650v1; packing: fibres with more and more twist come close to 0.7 to 0.8, as reported in Hussain et al. 2014, https://core.ac.uk/download/229217249.pdf; soft and round are numerical choices
 * @limits turn-coil, turn-packing
 */
export const coil={from:2*PI/3,soft:PI/6,packing:.7,round:.3}

/** Every simplification, every cap and every number held back in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'turn-inwards',where:'Turn.read',what:'A loc that points straight into the head has no winding that could be counted, and close to that direction a small turn changes the count a lot.',
  why:'Every way to count the winding of a body has one such direction. This one lies inside the head.',effect:'None on a whole head: drawn into it with all the force of a hand, three locs came to at most 106 degrees from the direction straight out of the skin, and the count fails at 180. In the view of two locs the skin ends beside the roots. A loc that is drawn under the piece can come to 174 degrees there, and its winding then jumps.',evidence:'derived'},
 {id:'turn-count',where:'Turn.read',what:'The winding is followed up to one whole turn to each side. Past it, it would go on from the other side.',
  why:'It is read from the turn of the neck, and after two whole turns the neck is in the same pose with the same sign again.',effect:'A hand cannot yet wind a loc by more than one turn. A loc that swings does not get there, its wound hairs turn it back.',evidence:'derived'},
 {id:'turn-coil',where:'coiled, woundLength, woundPull',what:'Up to 90 degrees of winding the hairs run straight, past 150 degrees they lie round each other, and in between one goes over into the other. The same angles for all hairs of a loc.',
  why:'Turned threads were seen to touch before half a turn and to lie round each other from then on. Where exactly depends on the place of each hair.',effect:'The moment that turns a loc back is right in size and in its growth, but a few tens of degrees early or late for single hairs.',evidence:'derived'},
 {id:'turn-packing',where:'coilsOf',what:'In a wound bundle every hair keeps its place between middle and edge, and hair fills 0.7 of the bundle.',
  why:'Yarns come close to 0.7 to 0.8 with much twist. Wound root hairs of a loc were never measured.',effect:'With 0.5 a hair would lie 18 % further out and get longer a little sooner.',evidence:'assumption'},
 {id:'turn-rub',where:'woundPull',what:'Wound hairs slide on each other without friction, and the loc has no body that they could lie on.',
  why:'How much rubbing holds a wound bundle was not measured.',effect:'A real retwisted root stays wound when it is let go. This one turns back.',evidence:'assumption'}
]

/** Length of a vector of three.
 * @param {ArrayLike<number>} v - the vector [unit of its own]
 * @returns {number[]} the same direction with length 1 [none]
 * @equation v / |v|
 * @source geometry
 * @limits not defined for a vector without length
 */
function unit(v){const size=hypot(v[0],v[1],v[2]);return [v[0]/size,v[1]/size,v[2]/size]}

/** Product of two turns: first q, then p.
 * @param {ArrayLike<number>} p - unit quaternion w, x, y, z [none]
 * @param {ArrayLike<number>} q - unit quaternion w, x, y, z [none]
 * @param {number} way - 1 for p q, -1 for p q^-1 [none]
 * @returns {number[]} the product, w, x, y, z [none]
 * @equation (a, v)(b, w) = (a b - v.w, a w + b v + v x w)
 * @source algebra of quaternions
 * @limits none
 */
export function afterTurn([a,b,c,d],[w,x,y,z],way=1){
 x*=way;y*=way;z*=way
 return [a*w-b*x-c*y-d*z,a*x+b*w+c*z-d*y,a*y-b*z+c*w+d*x,a*z+b*y-c*x+d*w]
}

/** Turn that belongs to a matrix of turning.
 * @param {ArrayLike<number>} M - nine numbers by rows [none]
 * @returns {number[]} unit quaternion w, x, y, z [none]
 * @equation the largest of the four numbers comes from the diagonal, the other three from sums and differences beside it
 * @source geometry; the usual way that never divides by a small number
 * @limits none
 */
export function quaternionOf([a,b,c,d,e,f,g,h,i]){
 const q=a+e+i>0?[1+a+e+i,h-f,c-g,d-b]:a>=e&&a>=i?[h-f,1+a-e-i,b+d,c+g]:e>=i?[c-g,b+d,1-a+e-i,f+h]:[d-b,c+g,f+h,1-a-e+i],size=sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3])
 return q.map(x=>x/size)
}

/** How much of a winding lies in hairs that are wound round each other.
 * @param {number} angle - winding of the loc [rad]
 * @param {Float64Array} out - receives three numbers [rad, none, 1/rad]
 * @returns {Float64Array} out: wound part (the rest shows as straight hairs), its slope, and the slope of the slope [rad, none, 1/rad]
 * @equation with x = |angle|, a = from - soft: 0 up to a; (x - a)^2 / (4 soft) up to from + soft; x - from beyond
 * @source `coil`; the curve in between is the simplest one without a kink
 * @limits turn-coil
 */
export function coiled(angle,out){
 const far=abs(angle)-coil.from+coil.soft,wide=2*coil.soft
 if(far<=0)out[0]=out[1]=out[2]=0
 else if(far>=wide){out[0]=far-coil.soft;out[1]=1;out[2]=0}
 else{out[0]=far*far/(2*wide);out[1]=far/wide;out[2]=1/wide}
 return out
}

/** Distance from the middle at which every hair of a loc lies when its hairs are wound round each other.
 * @param {object} hairs - the hairs of one loc [see below]
 * @param {ArrayLike<number>} hairs.local - ends of the hairs in the loc, measured from the middle of the neck, 3 per hair [mm]
 * @param {ArrayLike<number>} hairs.wide - long side of their cross-sections [um]
 * @param {ArrayLike<number>} hairs.thin - short side of their cross-sections [um]
 * @param {ArrayLike<number>} axis - direction of the loc at its neck, length 1 [none]
 * @returns {Float64Array} one distance per hair [mm]
 * @equation distance = own distance from the axis x min(1, tight radius / radius of the neck); tight radius = sqrt(sum of pi/4 wide thin / (packing pi)); radius of the neck = sqrt(2 x mean square distance), as for ends spread evenly over a disc
 * @source geometry of a bundle; `coil.packing`
 * @limits turn-packing
 */
export function coilsOf({local,wide,thin},axis){
 const count=wide.length,far=new Float64Array(count)
 let square=0,hair=0
 for(let i=0,j=0;i<count;i++,j+=3){
  const along=local[j]*axis[0]+local[j+1]*axis[1]+local[j+2]*axis[2]
  far[i]=sqrt(max(0,local[j]**2+local[j+1]**2+local[j+2]**2-along*along)) // not a limit: keeps rounding out of the root
  square+=far[i]**2/count;hair+=wide[i]*thin[i]*1e-6/4
 }
 const share=Math.min(1,sqrt(hair/coil.packing)/sqrt(2*square||1)) // not a limit: a neck without width has no hair beside its axis; a bundle that is tight already stays as it is
 for(let i=0;i<count;i++)far[i]*=share
 return far
}

/** The turn of one neck in two parts. All small turns are about axes that stand still. */
export class Turn{
 /** Starts with the neck at rest.
  * @param {object} [rest] - the neck at rest [see below]
  * @param {ArrayLike<number>} [rest.axis] - direction of the loc at its neck [none]
  * @param {ArrayLike<number>} [rest.out] - direction straight out of the skin; the loc itself when left out [none]
  * @returns {Turn} fields: way = direction of the loc now; rise = cosine of its angle to `out`; side = out x way; wound = winding [rad]; mine = winding per small turn; at = place of the neck among all turns, see `read` [rad]; map = how `at` changes with a small turn, 3 x 3 by rows
  * @equation none, bookkeeping
  * @source this file
  * @limits not defined for a loc that points straight into the head at rest
  */
 constructor({axis=[0,0,1],out=axis}={}){
  this.axis=unit(axis);this.out=unit(out)
  const [a,b,c]=this.axis,[n,p,r]=this.out,turn=[1+n*a+p*b+r*c,p*c-r*b,r*a-n*c,n*b-p*a],size=hypot(...turn)
  this.first=turn.map(x=>x/size)
  this.way=new Float64Array(3);this.side=new Float64Array(3);this.mine=new Float64Array(3);this.rise=1;this.wound=0
  this.at=new Float64Array(3);this.map=new Float64Array(9);this.plain=new Float64Array(9);this.part=new Float64Array(3)
  this.home=new Float64Array(3);this.back=Float64Array.of(1,0,0,0,1,0,0,0,1);this.slopes=new Float64Array(3)
  this.read([1,0,0,0])
  this.home=this.at.slice();this.back=inverse(this.plain)
  this.read([1,0,0,0])
 }
 /** Reads a turn.
  * @param {ArrayLike<number>} q - turn of the neck since rest as a unit quaternion w, x, y, z, followed without a jump in its sign [none]
  * @returns {Turn} this, with all fields of the new pose
  * @equation way = q axis q*; the smallest turn from out to way is p = (1 + rise, out x way) / size; p* q p0 = (cos(wound/2), sin(wound/2) out); lean = (angle between out and way) (out x way) / |out x way|; at = C0^-1 (lean + wound out - the same at rest), C = slope of lean + wound out by a small turn, C0 = C at rest; so `at` is the turn itself as long as it is small
  * @source split of a turn into swing and twist (geometry, established); a quaternion and its negative are the same pose, reached by ways that cannot be changed into each other (established)
  * @limits turn-inwards, turn-count
  */
 read(q){
  const {axis,out,first:f,way:e,side:s,mine:m,at,map,plain:C,back:B,home,slopes}=this,w=q[0],x=q[1],y=q[2],z=q[3],a=axis[0],b=axis[1],c=axis[2],n=out[0],p=out[1],r=out[2]
  const u=2*(y*c-z*b),v=2*(z*a-x*c),t=2*(x*b-y*a)
  const e0=e[0]=a+w*u+y*t-z*v,e1=e[1]=b+w*v+z*u-x*t,e2=e[2]=c+w*t+x*v-y*u
  const s0=s[0]=p*e2-r*e1,s1=s[1]=r*e0-n*e2,s2=s[2]=n*e1-p*e0,rise=this.rise=n*e0+p*e1+r*e2,open=this.open=max(1e-9,1+rise)
  // The turn that is left when the lean is taken off.
  const g0=w*f[0]-x*f[1]-y*f[2]-z*f[3],g1=w*f[1]+x*f[0]+y*f[3]-z*f[2],g2=w*f[2]-x*f[3]+y*f[0]+z*f[1],g3=w*f[3]+x*f[2]-y*f[1]+z*f[0]
  const wound=this.wound=2*atan2(open*(n*g1+p*g2+r*g3)-n*(s1*g3-s2*g2)-p*(s2*g1-s0*g3)-r*(s0*g2-s1*g1),open*g0+s0*g1+s1*g2+s2*g3)
  m[0]=(e0+n)/open;m[1]=(e1+p)/open;m[2]=(e2+r)/open
  bow(rise,sqrt(s0*s0+s1*s1+s2*s2),slopes)
  const long=slopes[0],k=slopes[1],even=long*rise
  C[0]=even-long*e0*n-k*s0*s0+n*m[0];C[1]=-long*e0*p-k*s0*s1+n*m[1];C[2]=-long*e0*r-k*s0*s2+n*m[2]
  C[3]=-long*e1*n-k*s1*s0+p*m[0];C[4]=even-long*e1*p-k*s1*s1+p*m[1];C[5]=-long*e1*r-k*s1*s2+p*m[2]
  C[6]=-long*e2*n-k*s2*s0+r*m[0];C[7]=-long*e2*p-k*s2*s1+r*m[1];C[8]=even-long*e2*r-k*s2*s2+r*m[2]
  const h0=long*s0+wound*n-home[0],h1=long*s1+wound*p-home[1],h2=long*s2+wound*r-home[2]
  for(let i=0;i<3;i++){
   const j=3*i,b0=B[j],b1=B[j+1],b2=B[j+2]
   at[i]=b0*h0+b1*h1+b2*h2
   for(let c=0;c<3;c++)map[j+c]=b0*C[c]+b1*C[3+c]+b2*C[6+c]
  }
  return this
 }
 /** Moment about the middle of the neck that belongs to a load on `at`.
  * @param {ArrayLike<number>} load - slope of an energy by `at` [N mm]
  * @param {Float64Array} out - receives the moment [N mm]
  * @returns {Float64Array} out [N mm]
  * @equation map^T load
  * @source chain rule
  * @limits none
  */
 moment(load,out){
  const J=this.map,p=load[0],q=load[1],r=load[2]
  out[0]=J[0]*p+J[3]*q+J[6]*r;out[1]=J[1]*p+J[4]*q+J[7]*r;out[2]=J[2]*p+J[5]*q+J[8]*r
  return out
 }
 /** Load on `at` that belongs to a moment in this pose.
  * @param {ArrayLike<number>} moment - turning load about the middle of the neck [N mm]
  * @param {Float64Array} out - receives the load [N mm]
  * @returns {Float64Array} out [N mm]
  * @equation map^-T moment
  * @source chain rule
  * @limits none
  */
 load(moment,out){
  const I=inverse(this.map),p=moment[0],q=moment[1],r=moment[2]
  out[0]=I[0]*p+I[3]*q+I[6]*r;out[1]=I[1]*p+I[4]*q+I[7]*r;out[2]=I[2]*p+I[5]*q+I[8]*r
  return out
 }
 /** How the moment of a load on `at` changes when the neck turns a little.
  * @param {ArrayLike<number>} load - load on `at` that stays as it is [N mm]
  * @param {Float64Array} out - receives a symmetric 3 x 3 matrix by rows [N mm]
  * @returns {Float64Array} out [N mm]
  * @equation even part of d(map^T load) / d(small turn); with x = back^T load, e = way, n = out, s = side, c = rise, f, f', f'' = `bow`, [a, b] = (a b^T + b a^T) / 2: -(2 f' c + f) [x, s] + 2 f' (e . x) [n, s] - f [n, e x x] + f'' (s . x) s s^T - f' (s . x) c 1 + f' (s . x) [e, n] + (n . x) / (1 + c) [mine, s]
  * @source derivative of `read`, checked against small turns in turn.test.mjs
  * @limits none
  */
 bend(load,out){
  const {back:B,way:e,side:s,out:n,mine:m,rise:c,slopes,open,part:x}=this,f=slopes[0],g=slopes[1],h=slopes[2],p=load[0],q=load[1],r=load[2]
  x[0]=B[0]*p+B[3]*q+B[6]*r;x[1]=B[1]*p+B[4]*q+B[7]*r;x[2]=B[2]*p+B[5]*q+B[8]*r
  const a=e[0]*x[0]+e[1]*x[1]+e[2]*x[2],b=s[0]*x[0]+s[1]*x[1]+s[2]*x[2],o=(n[0]*x[0]+n[1]*x[1]+n[2]*x[2])/open
  const y=[e[1]*x[2]-e[2]*x[1],e[2]*x[0]-e[0]*x[2],e[0]*x[1]-e[1]*x[0]]
  for(let i=0;i<3;i++)for(let j=i;j<3;j++)out[3*i+j]=out[3*j+i]=(i===j?-g*b*c:0)+h*b*s[i]*s[j]+.5*(-(2*g*c+f)*(x[i]*s[j]+s[i]*x[j])+2*g*a*(n[i]*s[j]+s[i]*n[j])-f*(n[i]*y[j]+y[i]*n[j])+g*b*(e[i]*n[j]+n[i]*e[j])+o*(m[i]*s[j]+s[i]*m[j]))
  return out
 }
 /** How `mine` changes when the neck turns a little.
  * @param {number} load - moment about the axis of the winding that stays as it is [N mm]
  * @param {Float64Array} out - receives a symmetric 3 x 3 matrix by rows [N mm]
  * @returns {Float64Array} out [N mm]
  * @equation load / (1 + rise) times the even part of mine side^T
  * @source derivative of mine = (way + out) / (1 + rise)
  * @limits none
  */
 curl(load,out){
  const {mine:m,side:s,open}=this,k=load/open/2
  for(let i=0;i<3;i++)for(let j=i;j<3;j++)out[3*i+j]=out[3*j+i]=k*(m[i]*s[j]+s[i]*m[j])
  return out
 }
}

/** From a direction to the angle that it leans: the factor by which out x way has to be multiplied, and its slopes.
 * @param {number} c - cosine of the angle [none]
 * @param {number} s - its sine, never negative [none]
 * @param {Float64Array} out - receives factor, slope and slope of the slope by c [none]
 * @returns {Float64Array} out [none]
 * @equation f = t / sin t with c = cos t; f' = -(s - t c) / s^3; f'' = t / s^3 - 3 c (s - t c) / s^5; near t = 0 the series f = sum a_n (1 - c)^n, a_0 = 1, a_(n+1) = a_n (n + 1) / (2 n + 3)
 * @source geometry; series of arccos(c) / sqrt(1 - c^2) (established)
 * @limits turn-inwards
 */
function bow(c,s,out){
 const u=1-c
 if(u<.1){
  let a=1,power=1,f=1,g=0,h=0,before=0
  // Fourteen terms are exact to rounding here.
  for(let n=0;n<14;n++){const next=a*(n+1)/(2*n+3);h+=(n+1)*n*next*before;before=power;g-=(n+1)*next*power;power*=u;f+=next*power;a=next}
  out[0]=f;out[1]=g;out[2]=h
  return out
 }
 const size=max(s,1e-9),t=atan2(size,c),left=size-t*c // not a limit: see turn-inwards
 out[0]=t/size;out[1]=-left/size**3;out[2]=t/size**3-3*c*left/size**5
 return out
}

/** Inverse of a 3 x 3 matrix.
 * @param {ArrayLike<number>} M - nine numbers by rows [none]
 * @returns {Float64Array} nine numbers by rows [none]
 * @equation cofactors over the determinant
 * @source linear algebra
 * @limits not defined for a matrix without an inverse
 */
function inverse(M){
 const [a,b,c,d,e,f,g,h,i]=M,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,k=1/(a*A+b*B+c*C)
 return Float64Array.of(A*k,(c*h-b*i)*k,(b*f-c*e)*k,B*k,(a*i-c*g)*k,(c*d-a*f)*k,C*k,(b*g-a*h)*k,(a*e-b*d)*k)
}

/** Length of a hair that is wound round the axis of its loc.
 * @param {number} x - straight way from the skin to the end of the hair in the loc, as if only the straight part of the winding was there [mm]
 * @param {number} y - its second part [mm]
 * @param {number} z - its third part [mm]
 * @param {ArrayLike<number>} way - direction of the loc, length 1 [none]
 * @param {number} far - way round the axis: distance from it times wound part of the winding [mm]
 * @returns {number} length [mm]
 * @equation sqrt(a^2 + (b + far)^2) with a = part of the way along the axis, b = part across it; b is taken as sqrt(b^2 + round^2)
 * @source length of a thread = root of (height^2 + way across^2), the way across goes on along the circle once the threads touch: Dawadi, Biswas, Chopin, Kudrolli 2025, equations 20 and 32, https://arxiv.org/html/2501.04650v1
 * @limits turn-coil
 */
export function woundLength(x,y,z,way,far){
 const a=x*way[0]+y*way[1]+z*way[2],square=x*x+y*y+z*z
 return sqrt(square+2*far*sqrt(max(0,square-a*a)+coil.round**2)+far*far) // not a limit: keeps rounding out of the root
}

/** How the length of a wound hair changes: seven slopes.
 * @param {number} x - straight way, see `woundLength` [mm]
 * @param {number} y - its second part [mm]
 * @param {number} z - its third part [mm]
 * @param {ArrayLike<number>} way - direction of the loc, length 1 [none]
 * @param {number} far - way round the axis [mm]
 * @param {number} length - result of `woundLength` [mm]
 * @param {Float64Array} out - receives the slopes by the straight way (3), by a small turn of `way` alone (3) and by `far` (1) [none, mm, none]
 * @returns {Float64Array} out [none, mm, none]
 * @equation by g: (g + far/b g') / L, g' = g - a way; by the turn: -far a / (b L) (way x g); by far: (b + far) / L
 * @source derivative of `woundLength`
 * @limits turn-coil, turn-rub
 */
export function woundPull(x,y,z,way,far,length,out){
 const [p,q,r]=way,a=x*p+y*q+z*r,b=sqrt(max(0,x*x+y*y+z*z-a*a)+coil.round**2),k=far/b,one=1/length,t=-k*a*one // not a limit: keeps rounding out of the root
 out[0]=one*(x+k*(x-a*p));out[1]=one*(y+k*(y-a*q));out[2]=one*(z+k*(z-a*r))
 out[3]=t*(q*z-r*y);out[4]=t*(r*x-p*z);out[5]=t*(p*y-q*x)
 out[6]=one*(b+far)
 return out
}

/** Stiffness of a wound hair: how the seven slopes of its energy change with the same seven movements.
 * @param {number} x - straight way, see `woundLength` [mm]
 * @param {number} y - its second part [mm]
 * @param {number} z - its third part [mm]
 * @param {ArrayLike<number>} way - direction of the loc, length 1 [none]
 * @param {number} far - way round the axis [mm]
 * @param {number} length - result of `woundLength` [mm]
 * @param {number} force - pull of the hair at this length [N]
 * @param {number} slope - how its pull grows with its length [N/mm]
 * @param {ArrayLike<number>} pull - result of `woundPull` [none, mm, none]
 * @param {Float64Array} out - receives a symmetric 7 x 7 matrix by rows, in the order of `woundPull` [N/mm, N, N mm]
 * @param {boolean} careful - true leaves out the part that can be negative: how the pull turns with the loc [none]
 * @returns {Float64Array} out [N/mm, N, N mm]
 * @equation slope l l^T + force/L (H - l l^T), the second part only where no turn is in it when `careful`; l = the seven slopes of L, H = second derivatives of L^2 / 2 = (|g|^2 + 2 far b + far^2) / 2; with g' = g - a way, s = way x g: by g, g: 1 + far/b (1 - way way^T) - far/b^3 g' g'^T; by g, turn: far (a/b [way x] + a/b^3 g' s^T - 1/b way s^T); by turn, turn: far (a^2/b (1 - way way^T) - (a^2/b^3 + 1/b) s s^T - a/b [way, g']); by g, far: g'/b; by turn, far: -a/b s; by far, far: 1
 * @source derivative of `woundPull`, checked against small movements in turn.test.mjs
 * @limits turn-coil
 */
export function woundStiffness(x,y,z,way,far,length,force,slope,pull,out,careful=false){
 const [p,q,r]=way,a=x*p+y*q+z*r,g=[x-a*p,y-a*q,z-a*r],s=[q*z-r*y,r*x-p*z,p*y-q*x],one=1/sqrt(max(0,x*x+y*y+z*z-a*a)+coil.round**2),three=one**3,even=force/length // not a limit: keeps rounding out of the root
 const cross=[0,-r,q,r,0,-p,-q,p,0]
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const flat=(i===j?1:0)-way[i]*way[j]
  out[7*i+j]=(i===j?1:0)+far*(one*flat-three*g[i]*g[j])
  out[7*i+3+j]=out[7*(3+j)+i]=far*(a*one*cross[3*i+j]+a*three*g[i]*s[j]-one*way[i]*s[j])
  out[7*(3+i)+3+j]=far*(a*a*one*flat-(a*a*three+one)*s[i]*s[j]-a*one*(way[i]*g[j]+g[i]*way[j])/2)
 }
 for(let i=0;i<3;i++){out[7*i+6]=out[42+i]=one*g[i];out[7*(3+i)+6]=out[45+i]=-a*one*s[i]}
 out[48]=1
 for(let i=0;i<7;i++)for(let j=0;j<7;j++){const both=pull[i]*pull[j],turns=i>2&&i<6||j>2&&j<6;out[7*i+j]=slope*both+(careful&&turns?0:even*(out[7*i+j]-both))}
 return out
}
