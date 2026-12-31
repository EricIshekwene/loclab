// exp, log, sin, cos, pow and the angle of a direction from + - x / and the square root only.
//
// Why: Node and Chrome give different last digits for Math.exp, log, sin, cos and pow (measured: 3 to 10 % of all
// calls). Growth adds up millions of such numbers, and a hair that lands on the other side of a limit changes the
// head. With these functions the same head number gives the same head everywhere.
// The square root is exact in every browser, because the processor does it.
//
// Accuracy: within 2 units in the last place of what the platform gives in the ranges the engine uses, see mathx.test.mjs.
const ln2hi=6.93147180369123816490e-01,ln2lo=1.90821492927058770002e-10,ln2=.6931471805599453
/** Powers of two from 2^-1074 to 2^1023, made by doubling, so every one is exact. */
const two=new Float64Array(2098);two[1074]=1;for(let k=1075;k<2098;k++)two[k]=2*two[k-1];for(let k=1073;k>=0;k--)two[k]=two[k+1]/2
const real=new Float64Array(1),bits=new Uint32Array(real.buffer),high=new Uint8Array(new Uint32Array([1]).buffer)[0]===1?1:0

/** e to the power x.
 * @equation x = k ln 2 + r, |r| <= ln 2 / 2; e^r = 1 + 2r / (R - r), R from five terms; result times 2^k
 * @source fdlibm e_exp.c, Sun Microsystems 1993, free to use
 */
export function exp(x){
 if(!(x>-745.2))return x!==x?NaN:0
 if(x>709.782712893384)return Infinity
 const k=Math.round(x/ln2),h=x-k*ln2hi,l=k*ln2lo,r=h-l,t=r*r
 const c=r-t*(1.66666666666666019037e-01+t*(-2.77777777770155933842e-03+t*(6.61375632143793436117e-05+t*(-1.65339022054652515390e-06+t*4.13813679705723846039e-08))))
 const y=1-((l-r*c/(2-c))-h)
 return k>1022?y*2*two[k-1+1074]:k<-1021?y*two[k+100+1074]*two[-100+1074]:y*two[k+1074]
}

/** Natural logarithm.
 * @equation x = 2^k (1 + f), s = f / (2 + f), ln(1 + f) = f - f^2/2 + s (f^2/2 + R(s^2))
 * @source fdlibm e_log.c, Sun Microsystems 1993, free to use
 */
export function log(x){
 if(!(x>0))return x===0?-Infinity:NaN
 if(x===Infinity)return x
 let k=0;if(x<2.2250738585072014e-308){x*=18014398509481984;k=-54}
 real[0]=x;let hx=bits[high];k+=(hx>>>20)-1023;hx&=0xfffff
 const i=hx+0x95f64&0x100000;bits[high]=hx|i^0x3ff00000;k+=i>>>20
 const f=real[0]-1,s=f/(2+f),z=s*s,w=z*z,h=.5*f*f
 const R=w*(3.999999999940941908e-01+w*(2.222219843214978396e-01+w*1.531383769920937332e-01))+z*(6.666666666666735130e-01+w*(2.857142874366239149e-01+w*(1.818357216161805012e-01+w*1.479819860511658591e-01)))
 return k*ln2hi-((h-(s*(h+R)+k*ln2lo))-f)
}

/** a to the power b for a > 0 (0 to a positive power is 0).
 * @equation a^b = e^(b ln a)
 * @limits relative error grows with |b ln a|, about 1e-16 per unit; the engine stays below 20
 */
export const pow=(a,b)=>b===0?1:a===0?(b>0?0:Infinity):exp(b*log(a))

const S=[-1.66666666666666324348e-01,8.33333333332248946124e-03,-1.98412698298579493134e-04,2.75573137070700676789e-06,-2.50507602534068634195e-08,1.58969099521155010221e-10]
const C=[4.16666666666666019037e-02,-1.38888888888741095749e-03,2.48015872894767294178e-05,-2.75573143513906633035e-07,2.08757232129817482790e-09,-1.13596475577881948265e-11]
const kernelSin=(x,y)=>{const z=x*x,v=z*x,r=S[1]+z*(S[2]+z*(S[3]+z*(S[4]+z*S[5])));return x-((z*(.5*y-v*r)-y)-v*S[0])}
const kernelCos=(x,y)=>{const z=x*x,r=z*(C[0]+z*(C[1]+z*(C[2]+z*(C[3]+z*(C[4]+z*C[5]))))),h=.5*z,w=1-h;return w+(((1-w)-h)+(z*r-x*y))}
const turn=[1.57079632673412561417e+00,6.07710050630396597660e-11,2.02226624879595063154e-21]
const quarter=(x,wantCos)=>{
 const n=Math.round(x/1.5707963267948966),r=x-n*turn[0],w=n*turn[1],a=r-w,b=n*turn[2]-((r-a)-w),y=a-b,tail=(a-y)-b,q=(n%4+4+(wantCos?1:0))%4
 return q===0?kernelSin(y,tail):q===1?kernelCos(y,tail):q===2?-kernelSin(y,tail):-kernelCos(y,tail)
}
/** Sine of an angle in radians.
 * @equation the angle is brought into -pi/4 to pi/4 with pi/2 in three parts, then a polynomial
 * @source fdlibm k_sin.c, k_cos.c, e_rem_pio2.c, Sun Microsystems 1993, free to use
 * @limits angles up to about 100,000 radians; beyond that the last digits get lost
 */
export const sin=x=>quarter(x,false)
/** Cosine, see `sin`. */
export const cos=x=>quarter(x,true)

/** Angle of the direction (x, y), from the x axis to the y axis, -pi to pi; 0 for (0, 0).
 * @equation t = smaller side over larger side; atan t = 4 atan u with u = t / (1 + sqrt(1 + t^2)) taken twice, then the series up to u^17
 * @limits error below 1e-12
 */
export function angle(x,y){
 const a=x<0?-x:x,b=y<0?-y:y,big=a>b?a:b;if(!(big>0))return 0
 let t=(a>b?b:a)/big;t/=1+Math.sqrt(1+t*t);t/=1+Math.sqrt(1+t*t);const z=t*t;let s=0;for(let k=17;k>0;k-=2)s=s*z+(k&2?-1:1)/k
 s*=4*t;if(b>a)s=1.5707963267948966-s;if(x<0)s=3.141592653589793-s;return y<0?-s:s
}

/** Smooth step that rises from 0 to 1 as x goes from a to b.
 * @equation t = (x - a)/(b - a) between 0 and 1; 3 t^2 - 2 t^3
 */
export const rise=(x,a,b)=>{const t=x<=a?0:x>=b?1:(x-a)/(b-a);return t*t*(3-2*t)}
