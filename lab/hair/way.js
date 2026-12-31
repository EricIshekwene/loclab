// Axes along a loc: where its middle runs, and which way is across. shape.js makes hairs along a straight loc; this file bends them.
import {cross} from './vectors.js'
const {ceil,floor,hypot,max,min}=Math

/** Distance of the kept places along the loc [mm]. */
const fine=.5

/** A straight loc that stands upright on flat skin: across = x and y, along = z. */
export const upright={length:Infinity,at(z,out){out.fill(0);out[2]=z;out[3]=out[7]=out[11]=1;return out}}

/** Axes along the bent middle line of a loc.
 * @param {number[][]} line - points of the guide, evenly spaced along the loc [mm] @param {number} length - of the loc [mm]
 * @param {number[]} side - direction on the skin that counts as x of the section @param {number[]} normal - direction out of the skin
 * @returns {{length:number,at:(z:number,out:Float64Array)=>Float64Array}} `at(z, out)` fills out with 12 numbers: middle, across x, across y, along [mm, none]
 * @equation smooth curve through the points with slopes (next - last)/2, the same one that the drawing uses to move hairs with their guide; the axes across follow it without turning about it (parallel transport)
 * @limits beyond the tip the last direction runs on
 */
export function bent(line,length,side,normal){
 const n=line.length-1,m=max(2,ceil(length/fine)),A=new Float64Array(12*(m+1)),p=i=>line[min(n,max(0,i))]
 let ux=side[0],uy=side[1],uz=side[2],ox=normal[0],oy=normal[1],oz=normal[2]
 for(let q=0;q<=m;q++){
  const at=q/m*n,i=min(n-1,floor(at)),t=at-i,a=p(i),b=p(i+1),before=i?p(i-1):a,after=i+2<=n?p(i+2):b,o=12*q,T=[0,0,0]
  for(let c=0;c<3;c++){
   const f=i?.5*(b[c]-before[c]):b[c]-a[c],g=i+2<=n?.5*(after[c]-a[c]):b[c]-a[c],d=b[c]-a[c],r=1-t
   A[o+c]=a[c]+d*t*t*(3-2*t)+t*r*(r*f-t*g);T[c]=6*d*t*r+(r*r-2*t*r)*f+(t*t-2*t*r)*g
  }
  const l=hypot(...T);if(l>1e-9){T[0]/=l;T[1]/=l;T[2]/=l}else{T[0]=ox;T[1]=oy;T[2]=oz}
  // Smallest turn that takes the last direction to this one.
  const c=ox*T[0]+oy*T[1]+oz*T[2],[x,y,z]=cross([ox,oy,oz],T);if(c>-.999){const k=(x*ux+y*uy+z*uz)/(1+c),wx=y*uz-z*uy,wy=z*ux-x*uz,wz=x*uy-y*ux;ux=c*ux+wx+k*x;uy=c*uy+wy+k*y;uz=c*uz+wz+k*z}
  const d=ux*T[0]+uy*T[1]+uz*T[2];ux-=d*T[0];uy-=d*T[1];uz-=d*T[2];const w=hypot(ux,uy,uz)||1;ux/=w;uy/=w;uz/=w
  const v=cross(T,[ux,uy,uz]);for(let k=0;k<3;k++){A[o+3+k]=[ux,uy,uz][k];A[o+6+k]=v[k];A[o+9+k]=T[k]};[ox,oy,oz]=T
 }
 const step=length/m
 return {length,at(z,out){
  const q=min(m,max(0,z/step)),i=min(m-1,floor(q)),t=q-i,a=12*i,b=a+12;for(let k=0;k<12;k++)out[k]=A[a+k]+t*(A[b+k]-A[a+k])
  if(z>length||z<0){const d=z<0?z:z-length;out[0]+=d*out[9];out[1]+=d*out[10];out[2]+=d*out[11]}
  return out
 }}
}
