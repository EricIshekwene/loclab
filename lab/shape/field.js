// The one smooth factor that turns today's head into another head.
//
// Every point moves along its ray from the middle of the head: p = middle + s (p0 - middle).
// s = exp(h), and h is a sum of the 28 smoothest waves on a sphere that are the same on both
// sides of the body (spherical harmonics up to degree 6). So s is always positive, has no kink,
// and a point keeps its direction. Because the volume grows by s x s x s everywhere, nothing can
// fold over, whatever the numbers are.
//
// Directions are unit vectors in head axes: x to the wearer's left, y to the back, z up.
const {PI,exp,sqrt}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'field-degree',where:'degree',what:'The factor has no detail finer than about 30 degrees, 45 mm on the scalp.',
  why:'A dozen measurements cannot say more. In scans, standard measurements predicted the scalp to 1.6 mm (09-P08).',effect:'Bumps, dents and ridges of single people are missing. Those of today\'s head stay on every head.',evidence:'assumption'},
 {id:'field-mirror',where:'waves',what:'Left and right are stretched alike.',why:'No measurement in 09-heads tells the sides apart.',effect:'No head with one flat side. The small differences of today\'s mesh stay.',evidence:'assumption'},
 {id:'field-one-factor',where:'at',what:'Everything on one ray gets the same factor, also ear, nose and neck.',
  why:'Agreed format: angles and textures keep their place.',effect:'An ear cannot grow by itself. A wider neck is also a longer neck.',evidence:'derived'}
]

/** Highest wave in the field.
 * @type {number} degree of the spherical harmonics [none]
 * @equation none
 * @source an assumption, see limits: field-degree
 * @limits see limits: field-degree
 */
export const degree=6
/** Number of waves: one for every l up to `degree` and every m from 0 to l.
 * @type {number} waves [none]
 * @equation (degree + 1)(degree + 2) / 2
 * @source counting
 * @limits none
 */
export const size=(degree+1)*(degree+2)/2

/** Degree l of every wave, in the order of the coefficients.
 * @type {number[]} l [none]
 * @equation wave l, m stands at l(l+1)/2 + m
 * @source counting
 * @limits none
 */
export const degrees=Array.from({length:degree+1},(_,l)=>Array(l+1).fill(l)).flat()

/** Polynomials in z of all waves.
 * @returns {Float64Array[]} coefficients of z^0, z^1, ... per wave [none]
 * @equation wave = N P(z) Re (y + i x)^m; P from (l-m) P_l = (2l-1) z P_(l-1) - (l+m-1) P_(l-2); mean of wave^2 over the sphere = 1
 * @source standard recursion of the associated Legendre functions
 * @limits none
 */
const waves=(()=>{
 const out=[],factorial=n=>n<2?1:n*factorial(n-1)
 const P=Array.from({length:degree+1},()=>[])
 for(let m=0;m<=degree;m++)for(let l=m;l<=degree;l++){
  const c=new Float64Array(degree+1)
  if(l===m){let odd=1;for(let k=1;k<2*m;k+=2)odd*=k;c[0]=odd}
  else for(let j=0;j<=degree;j++)c[j]=((2*l-1)*(j?P[l-1][m][j-1]:0)-(l+m-1)*(P[l-2]?.[m]?.[j]??0))/(l-m)
  P[l][m]=c
 }
 for(let l=0;l<=degree;l++)for(let m=0;m<=l;m++)out.push(P[l][m].map(x=>x*sqrt((2*l+1)*(m?2:1)*factorial(l-m)/factorial(l+m))))
 return out
})()

/** A field with given coefficients.
 * @param {ArrayLike<number>} coefficients - weight of each wave [none]
 * @returns {object} {coefficients, scale(x, y, z), at(x, y, z, out)}; `at` writes the slope of h along the sphere and returns s [none, per rad]
 * @equation h = sum over m of a_m(z) Re (y + i x)^m; s = exp(h); slope = grad h - (grad h . d) d
 * @source geometry
 * @limits x, y, z must be a unit vector
 */
export function createField(coefficients){
 const D=degree,a=new Float64Array((D+1)*(D+1))
 for(let l=0,k=0;l<=D;l++)for(let m=0;m<=l;m++,k++)for(let j=0;j<=D-m;j++)a[m*(D+1)+j]+=coefficients[k]*waves[k][j]
 const scale=(x,y,z)=>{
  let h=0,A=1,B=0
  for(let m=0;m<=D;m++){
   let p=0;for(let j=D-m,k=m*(D+1)+j;j>=0;j--,k--)p=p*z+a[k]
   h+=p*A
   const next=y*A-x*B;B=x*A+y*B;A=next
  }
  return exp(h)
 }
 const at=(x,y,z,out)=>{
  let h=0,gx=0,gy=0,gz=0,A=1,B=0,before=0,other=0
  for(let m=0;m<=D;m++){
   let p=0,q=0;for(let j=D-m,k=m*(D+1)+j;j>=0;j--,k--){q=q*z+p;p=p*z+a[k]}
   h+=p*A;gz+=q*A;gx-=p*m*other;gy+=p*m*before
   before=A;other=B
   const next=y*A-x*B;B=x*A+y*B;A=next
  }
  const along=gx*x+gy*y+gz*z
  out[0]=gx-along*x;out[1]=gy-along*y;out[2]=gz-along*z
  return exp(h)
 }
 return Object.freeze({coefficients:Float64Array.from(coefficients),scale,at})
}

/** Value of every wave in one direction.
 * @param {number} x - to the left, part of a unit vector [none]
 * @param {number} y - to the back [none]
 * @param {number} z - up [none]
 * @param {Float64Array} out - receives `size` numbers [none]
 * @returns {Float64Array} `out` [none]
 * @equation see `waves`
 * @source see `waves`
 * @limits none
 */
export function wavesAt(x,y,z,out=new Float64Array(size)){
 const A=[1];let B=0
 for(let m=0;m<degree;m++){A.push(y*A[m]-x*B);B=x*A[m]+y*B}
 for(let l=0,k=0;l<=degree;l++)for(let m=0;m<=l;m++,k++){let p=0;for(let j=degree;j>=0;j--)p=p*z+waves[k][j];out[k]=p*A[m]}
 return out
}

/** Slope of every wave along the sphere in one direction.
 * @param {number} x - to the left, part of a unit vector [none]
 * @param {number} y - to the back [none]
 * @param {number} z - up [none]
 * @returns {number[][]} one vector per wave [per rad]
 * @equation see `createField`
 * @source see `createField`
 * @limits none
 */
export function slopesAt(x,y,z){
 const one=new Float64Array(size),out=[]
 for(let k=0;k<size;k++){one.fill(0);one[k]=1;const g=[0,0,0];unit[k]??=createField(one);unit[k].at(x,y,z,g);out.push(g)}
 return out
}
const unit=[]
