// The shape of one hair, as it leaves the skin and keeps it.
//
// A hair is made at its root and never changed further out. So a place on it is named by `m`, the mm of hair that were
// made before it: m = 0 is the first tip, the place at the skin is m = made. When the hair grows, new places are added at
// the root and all old ones keep their curl, their thickness and their coil direction. The same curve serves the drawing,
// the tables and the strand physics (`natural` in strands/).
//
// Curvature and twist are those of the relaxed hair, per mm. A regular coil has both constant; real hair changes from
// place to place, and its coil turns over to the other hand now and then.
import {bell,draw,purposes as P} from './random.js'
import {exp,log,rise} from './mathx.js'
const {PI,floor,max,min,sqrt}=Math

/** Coil of the person: curvature [1/mm], twist [rad/mm], radius and pitch [mm] of a free turn.
 * @equation radius = L sqrt(1 - r^2) / 2 pi, pitch = r L, curvature = 2 pi sqrt(1 - r^2)/L, twist = 2 pi r/L; L = hair in one turn, r = height of the turn over L
 * @source geometry of the helix; L and r see variables.js
 */
export function coil({turnMm:L,coilRise:r}){const w=2*PI/L,c=sqrt(1-r*r);return {curvature:w*c,twist:w*r,radius:c/w,pitch:r*L}}

/** Size of the coil of one hair against that of the person: above 1 is tighter.
 * A hole keeps most of its curl from hair to hair, because the shape of the hole makes it.
 * @equation exp(s (0.9 z_hole + 0.436 z_hair) - s^2/2)
 * @source spread 02-COI-034; that nine tenths stay with the hole is an assumption
 */
export const tightness=(v,seed,who,generation)=>exp(v.curlSpread*(.9*bell(seed,P.curl,who)+.4358898943540674*bell(seed,P.curl,who,generation+1))-v.curlSpread*v.curlSpread/2)

/** Length over which the curl of a hair stays alike [mm], and length on which the coil turns over to the other hand [mm]. @source 02-COI-036 gives at least 4; 8 is an assumption. 02-COI-019: 0.3 to 1 mm, assumption */
export const alike=8,turnover=.6

/** Natural curvature and twist along a hair at m = from, from + step, ...
 * @param {object} v - values of the person @param {number} seed - number of the head @param {number} who - number of the hole @param {number} generation - number of the hair in its hole
 * @param {number} from - first place [mm made before it] @param {number} step - distance of the places [mm], may be negative @param {number} count - how many places
 * @param {Float32Array} [k] - takes the curvature [1/mm] @param {Float32Array} [t] - takes the twist [rad/mm], sign = hand of the coil
 * @equation curvature = coil x tightness x exp(s n(m) - s^2/2), n = joined bell draws every 8 mm; twist = coil x tightness x hand(m); in every turn the hand changes with the chance `flipChance`, at a random place, along 0.6 mm
 * @source 02-COI-034, 036, 016, 060, 093
 */
export function curl(v,seed,who,generation,from,step,count,k=new Float32Array(count),t=new Float32Array(count)){
 const c=coil(v),own=tightness(v,seed,who,generation),s=v.curlAlong,L=v.turnMm/own
 const low=max(0,min(from,from+step*(count-1))),high=max(from,from+step*(count-1)),first=draw(seed,P.hand,who,generation)<.5?1:-1
 // Places where the hand changes, up to the last place asked for.
 const flips=[];for(let q=0;q*L<=high+turnover&&v.flipChance>0;q++)if(draw(seed,P.flip,who,generation,q)<v.flipChance)flips.push((q+draw(seed,P.flipAt,who,generation,q))*L)
 let knot=NaN,a=0,b=0,f=0,hand=first
 const back=step<0;if(back){f=flips.length;hand=f%2?-first:first}
 for(let i=0;i<count;i++){
  const m=max(0,from+i*step),q=floor(m/alike);if(q!==knot){knot=q;a=bell(seed,P.curlAlong,who,generation,q);b=bell(seed,P.curlAlong,who,generation,q+1)}
  const w=rise(m,q*alike,(q+1)*alike),n=((1-w)*a+w*b)/sqrt((1-w)*(1-w)+w*w)
  if(back)while(f>0&&flips[f-1]>m){f--;hand=-hand}else while(f<flips.length&&flips[f]<=m){f++;hand=-hand}
  // Near a change the twist runs through zero in a straight line.
  let part=1;if(f>0)part=min(part,(m-flips[f-1])/(turnover/2));if(f<flips.length)part=min(part,(flips[f]-m)/(turnover/2))
  k[i]=c.curvature*own*exp(s*n-s*s/2);t[i]=c.twist*own*hand*part
 }
 return {curvature:k,twist:t,low}
}

/** Thickness along a hair against its mean thickness.
 * @param {object} v - values of the person @param {number} m - place [mm made before it] @param {number} share - how far the growing phase had gone when this place was made [0 to 1]
 * @param {boolean} [first] - false when the tip was cut: a cut hair has no fine start any more, but keeps the thickness of the place where it was cut
 * @equation d/d_mean = (0.4 + 0.6 rise(m, 0, newHairMm)) x sqrt((1 - thinning x share) / (1 - thinning / 2)). The widths that people measured are those of hairs of any age, so they stand for the mean over the growing time. days.c books the same section (`lay`)
 * @source full thickness after 60 to 80 mm: 01-F01; 20 % less section at the end: 01-F02; that a new hair starts with 0.4 of its thickness is an assumption, nobody measured the first centimetre
 */
export const thickness=(v,m,share)=>(.4+.6*rise(m,0,max(1e-6,v.newHairMm)))*sqrt(max(0,1-v.thinning*share)/(1-v.thinning/2))

/** The relaxed hair as a line, alone in the world: no neighbours, no weight.
 * @param {Float32Array} k - curvature [1/mm] @param {Float32Array} t - twist [rad/mm], both per place @param {number} step - distance of the places [mm]
 * @param {number[]} [along] - direction at the start @param {number[]} [bend] - direction towards which it bends there
 * @returns {Float32Array} x y z of every place [mm], first at 0
 * @equation dT/ds = k N, dN/ds = -k T + t B, B = T x N (Frenet), each step turned exactly about its axis (t, 0, k)
 */
export function line(k,t,step,along=[0,0,1],bend=[1,0,0],out=new Float32Array(3*k.length)){
 let [a,b,c]=along;const l=sqrt(a*a+b*b+c*c);a/=l;b/=l;c/=l;let [d,e,f]=bend;const s=a*d+b*e+c*f;d-=s*a;e-=s*b;f-=s*c;const n=sqrt(d*d+e*e+f*f);d/=n;e/=n;f/=n
 let g=b*f-c*e,h=c*d-a*f,i=a*e-b*d,x=0,y=0,z=0;out[0]=out[1]=out[2]=0
 for(let j=1;j<k.length;j++){
  const K=.5*(k[j-1]+k[j]),U=.5*(t[j-1]+t[j]),w=sqrt(K*K+U*U)*step
  // Middle direction of the step from a half turn, then the other half.
  for(let half=0;half<2;half++){
   if(w>1e-9){ // turn T, N, B about the axis (U T + K B)/|..| by w/2
    const q=w*step/(2*w),sx=U*a+K*g,sy=U*b+K*h,sz=U*c+K*i // rotation vector per mm, q = half a step in mm
    const rx=sx*q,ry=sy*q,rz=sz*q,r2=(rx*rx+ry*ry+rz*rz)/4,p=1/(1+r2) // Cayley turn: exact rotation, angle error below 1e-4 for steps of 0.4 mm
    const spin=(X,Y,Z)=>{const ux=ry*Z-rz*Y,uy=rz*X-rx*Z,uz=rx*Y-ry*X;return [X+p*(ux+.5*(ry*uz-rz*uy)),Y+p*(uy+.5*(rz*ux-rx*uz)),Z+p*(uz+.5*(rx*uy-ry*ux))]}
    ;[a,b,c]=spin(a,b,c);[d,e,f]=spin(d,e,f);g=b*f-c*e;h=c*d-a*f;i=a*e-b*d
   }
   if(!half){const chord=w>1e-6?1-(K*step)*(K*step)/24:1;x+=step*a*chord;y+=step*b*chord;z+=step*c*chord;out[3*j]=x;out[3*j+1]=y;out[3*j+2]=z}
  }
 }
 return out
}
