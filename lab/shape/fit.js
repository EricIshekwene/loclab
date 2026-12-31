// Finds the smoothest field that gives a head the wanted measurements.
//
// "Smoothest" means: least bending of h over the whole sphere, plus some weight on any slope of h, more
// of it inside the ears and the face, so that these are stretched almost evenly. Each measurement then
// has one smooth shape of influence, and the field is a sum of these nine shapes.
import {createField,degrees,size,slopesAt,wavesAt} from './field.js'
import {measure,prepare,shapeNames} from './measure.js'
import {middle} from './template.js'
const {abs,exp,hypot,max}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'fit-smoothest',where:'influence',what:'Between the measured places the head takes the smoothest shape.',why:'Nothing was measured there.',effect:'Real heads differ from it by 1 to 2 mm even when all measurements agree (09-P08).',evidence:'assumption'},
 {id:'fit-even',where:'weights',what:'Uneven stretching costs energy everywhere, and more in ears and face.',why:'Ears and face should keep their shape. Without the part for the whole head a narrow skull over a wide face gets a dent above the ears.',effect:'Over 200 drawn heads the factor differs by up to 15 % between the two ends of one ear.',evidence:'assumption'},
 {id:'fit-close',where:'fitHead',what:'The search stops when every measure is met within 0.02 mm, or after 30 steps. What is then missed by more than 0.5 mm is listed in `missed`.',
  why:'People measure to 1 or 2 mm (09-A46 to A49).',effect:'Contradicting wishes, such as a tape shorter than the outline, give the nearest head and a list of misses.',evidence:'derived'}
]

/** Weight on uneven stretching.
 * @type {object} {whole, ears, face} [none]
 * @equation energy = mean of (Laplacian of h)^2 + whole x mean of |slope of h|^2, both over the sphere, + weight x mean of |slope of h|^2 over the ears and over the face
 * @source an assumption: 24 sets were tried on 200 drawn heads; these give no dent, no missed measure and the most even ears
 * @limits see limits: fit-even
 */
export const weights=Object.freeze({whole:40,ears:30,face:30})

/** Solves A x = b for a small symmetric or general matrix.
 * @param {number[][]} A - square matrix, not changed [none]
 * @param {number[][]} B - right sides as columns, not changed [none]
 * @returns {number[][]} X with A X = B [none]
 * @equation Gauss with row exchange
 * @source textbook
 * @limits throws when the matrix cannot be solved
 */
export function solve(A,B){
 const n=A.length,M=A.map((r,i)=>[...r,...B[i]])
 for(let c=0;c<n;c++){
  let p=c;for(let r=c+1;r<n;r++)if(abs(M[r][c])>abs(M[p][c]))p=r
  if(abs(M[p][c])<1e-14)throw Error('These numbers depend on each other and cannot be solved.');[M[c],M[p]]=[M[p],M[c]]
  for(let r=0;r<n;r++)if(r!==c){const f=M[r][c]/M[c][c];if(f)for(let k=c;k<M[r].length;k++)M[r][k]-=f*M[c][k]}
 }
 return M.map((r,i)=>r.slice(n).map(x=>x/r[i]))
}

const kits=new WeakMap()
/** Everything about a template that every fit needs, made once.
 * @param {object} template - today's head [mm]
 * @returns {object} {kit, today, field shapes, corner directions} [mixed]
 * @equation influence = E^-1 J^T; E: bending and unevenness of the waves, J: change of each measure per wave
 * @source calculus of the smoothest function through given values (thin plate on a sphere)
 * @limits see limits: fit-smoothest, fit-even
 */
export function fitKit(template){
 if(kits.has(template.positions))return kits.get(template.positions)
 const P=template.positions,kit=prepare(template),{used}=kit,n=used.length,work=Float64Array.from(P),far=new Float64Array(3*n),waves=new Float64Array(n*size),one=new Float64Array(size)
 for(let i=0;i<n;i++){
  const k=3*used[i],x=P[k]-middle[0],y=P[k+1]-middle[1],z=P[k+2]-middle[2],r=hypot(x,y,z)
  far[3*i]=x;far[3*i+1]=y;far[3*i+2]=z;waves.set(wavesAt(x/r,y/r,z/r,one),i*size)
 }
 const today=measure(P,kit),shapes=(count,matrix,amount)=>{
  for(let i=0;i<n;i++){let h=0;for(let k=0;k<count;k++)h+=matrix[i*count+k]*amount[k];const s=exp(h),j=3*used[i];work[j]=middle[0]+s*far[3*i];work[j+1]=middle[1]+s*far[3*i+1];work[j+2]=middle[2]+s*far[3*i+2]}
  return work}
 const J=shapeNames.map(()=>new Array(size).fill(0)),amount=new Float64Array(size),e=2e-3
 for(let k=0;k<size;k++){
  amount.fill(0);amount[k]=e;const a=measure(shapes(size,waves,amount),kit,today.tapeHeight)
  amount[k]=-e;const b=measure(shapes(size,waves,amount),kit,today.tapeHeight)
  shapeNames.forEach((name,i)=>{J[i][k]=(a[name]-b[name])/(2*e)})
 }
 const E=degrees.map((l,i)=>degrees.map((_,j)=>i===j?(l*(l+1))**2+weights.whole*l*(l+1)+.05:0))
 const ears=[],face=[];for(let i=0;i<P.length;i+=3){const x=abs(P[i]),y=P[i+1],z=P[i+2];if(x>64&&y>-3&&y<35&&z>-16&&z<43)ears.push(i);else if(y<-45&&z<56&&z>-82&&x<62)face.push(i)}
 for(const [list,weight] of [[ears,weights.ears],[face,weights.face]]){
  const some=list.filter((_,i)=>i%7===0)
  for(const i of some){const x=P[i]-middle[0],y=P[i+1]-middle[1],z=P[i+2]-middle[2],r=hypot(x,y,z),g=slopesAt(x/r,y/r,z/r)
   for(let a=0;a<size;a++)for(let b=0;b<size;b++)E[a][b]+=weight/some.length*(g[a][0]*g[b][0]+g[a][1]*g[b][1]+g[a][2]*g[b][2])}
 }
 const influence=solve(E,Array.from({length:size},(_,k)=>J.map(row=>row[k])))
 // One unit of each shape changes its own measure by about 1 mm.
 const unit=shapeNames.map((_,m)=>{let s=0;for(let k=0;k<size;k++)s+=J[m][k]*influence[k][m];return s})
 const mix=influence.map(row=>row.map((x,m)=>x/unit[m])),count=shapeNames.length,onto=new Float64Array(n*count)
 for(let i=0;i<n;i++)for(let m=0;m<count;m++){let s=0;for(let k=0;k<size;k++)s+=waves[i*size+k]*mix[k][m];onto[i*count+m]=s}
 const out=Object.freeze({kit,today:Object.freeze(today),mix,place:amount=>shapes(count,onto,amount)})
 kits.set(template.positions,out)
 return out
}

/** Finds the field for a set of measures.
 * @param {object} wanted - one number per name in `shapeNames` [mm]
 * @param {object} template - today's head [mm]
 * @returns {object} {field, coefficients, measured, missed, steps}; `field` is null when nothing changes [mixed]
 * @equation Newton's method for nine unknowns, the slope matrix is taken at the first step and then improved (Broyden)
 * @source textbook
 * @limits see limits: fit-close
 */
export function fitHead(wanted,template){
 const {kit,today,mix,place}=fitKit(template),count=shapeNames.length,target=shapeNames.map(name=>wanted[name])
 if(shapeNames.every((name,i)=>abs(target[i]-today[name])<1e-9))return {field:null,coefficients:null,measured:today,missed:[],steps:0}
 const values=m=>shapeNames.map(name=>m[name]),miss=v=>v.reduce((a,x,i)=>max(a,abs(x-target[i])),0)
 let amount=new Float64Array(count),now=values(today),height=today.tapeHeight,slope=null,steps=0,best={amount,error:miss(now),now}
 for(;steps<30&&miss(now)>.02;steps++){
  if(!slope||steps%6===5){
   slope=shapeNames.map(()=>new Array(count).fill(0))
   const base=values(measure(place(amount),kit,height)),e=.5
   for(let k=0;k<count;k++){const a=Float64Array.from(amount);a[k]+=e;const b=values(measure(place(a),kit,height));for(let i=0;i<count;i++)slope[i][k]=(b[i]-base[i])/e}
  }
  let move;try{move=solve(slope,now.map((x,i)=>[target[i]-x])).map(r=>r[0])}catch{break}
  // Short steps far from the goal: the factor may change by about a third at once (root mean square over all directions).
  const change=hypot(...mix.map(row=>row.reduce((a,x,k)=>a+x*move[k],0))),part=change>.3?.3/change:1,next=amount.map((x,k)=>x+part*move[k]),m=measure(place(next),kit),after=values(m)
  const dx=next.map((x,k)=>x-amount[k]),l=dx.reduce((a,x)=>a+x*x,0),off=after.map((x,i)=>x-now[i]-slope[i].reduce((a,s,k)=>a+s*dx[k],0))
  for(let i=0;i<count;i++)for(let k=0;k<count;k++)slope[i][k]+=off[i]*dx[k]/l
  amount=next;now=after;height=m.tapeHeight
  const error=miss(now);if(!(error<1e6))break
  if(error<best.error)best={amount,error,now,m}
 }
 const coefficients=mix.map(row=>row.reduce((a,x,k)=>a+x*best.amount[k],0))
 return {field:createField(coefficients),coefficients,measured:Object.fromEntries(shapeNames.map((name,i)=>[name,best.now[i]])),steps,
  missed:shapeNames.flatMap((name,i)=>abs(best.now[i]-target[i])>.5?[{name,wanted:target[i],got:best.now[i]}]:[])}
}
