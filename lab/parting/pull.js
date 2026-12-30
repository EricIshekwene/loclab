// A dimensionless quasistatic experiment on two isolated root paths.
// E = sum(length * (1 - old tangent · new tangent)) - load · mark motion.
// Every edge keeps its material length and the first vertex stays pinned.
// For a net load f at an interior mark, minimization on each unit sphere
// gives tangent_i = normalize(old_i + weight_i f). weight_i is 1 before
// the marked edge, the material fraction on that edge, and 0 afterwards.
import {Vector3 as V,Matrix3} from 'three'
import {witness} from './contacts.js'
import {hairId} from '../follicles.js'
const vec=p=>new V(...p)
const shift=(line,m)=>vec(line[m.edge]).lerp(vec(line[m.edge+1]),m.fraction)

export function extractPair(pair,geometry,hit){
 const [i,j]=[hit.serialA,hit.serialB]
 const {edgeA,edgeB}=hit
 if(hit.a!==hairId(pair[0],i)||hit.b!==hairId(pair[1],j))throw Error('The selected sections changed. Scan again.')
 const lines=geometry.map((g,t)=>{
   const k=t?j:i,{N,hairs}=g.userData,edge=t?edgeB:edgeA
   if(!Number.isInteger(k)||k<0||k>=hairs||!Number.isInteger(edge)||edge<0||edge>=N)
     throw Error('Invalid contact site. Scan again.')
   const p=g.attributes.position.array,f=g.attributes.flow.array
   const start=k*(N+1)
   return {id:t?hit.b:hit.a,owner:pair[t].id,center:pair[t].p.slice(),edge,
     fraction:t?hit.beta:hit.alpha,
     points:Array.from({length:N+1},(_,a)=>[...p.subarray(6*(start+a),6*(start+a)+3)]),
     radiusMm:Array.from({length:N+1},(_,a)=>Math.abs(f[8*(start+a)+3]))}
 })
 const [a,b]=geometry
 const site=witness(a.attributes.position.array,a.attributes.flow.array,6*(i*(a.userData.N+1)+edgeA),
   b.attributes.position.array,b.attributes.flow.array,6*(j*(b.userData.N+1)+edgeB))
 if(!site||site.alpha!==hit.alpha||site.beta!==hit.beta)
   throw Error('The selected contact changed. Scan again.')
 return lines
}

function strand(h){
 const rest=h.points.map(vec),edge=[]
 const mark=shift(h.points,h)
 for(let i=0;i<rest.length-1;i++){
   const u=rest[i+1].clone().sub(rest[i]),length=u.length()
   if(length===0)throw Error('A sample has no length. Try another pair.')
   const w=i<h.edge?1:i===h.edge?h.fraction:0
   edge.push({u:u.divideScalar(length),length,w})
 }
 return function response(load,jac=null,line=false){
   if(line&&!load.lengthSq())return {points:h.points.map(p=>p.slice()),mark:mark.toArray(),
     displacement:[0,0,0],maxEdgeErrorMm:0,pinDriftMm:0}
   const points=line?[h.points[0].slice()]:null,step=new V(),delta=new V(),pos=rest[0].clone()
   const e=jac?.elements
   let maxEdgeErrorMm=0
   for(const {u,length,w} of edge){
     if(!w&&!line)break
     step.copy(u).addScaledVector(load,w)
     const norm=step.length()
     if(norm<1e-10)throw Error('Indeterminate tangent. Try less load.')
     step.divideScalar(norm)
     if(e){
       const {x,y,z}=step,k=length*w*w/norm
       e[0]+=k*(1-x*x);e[4]+=k*(1-y*y);e[8]+=k*(1-z*z)
       e[1]-=k*x*y;e[2]-=k*x*z;e[5]-=k*y*z
     }
     if(line){
       pos.addScaledVector(step,length)
       maxEdgeErrorMm=Math.max(maxEdgeErrorMm,Math.abs(pos.distanceTo(vec(points.at(-1)))-length))
       points.push(pos.toArray())
     }
     delta.addScaledVector(step.sub(u),length*w)
   }
   if(!line)return delta
   const actual=shift(points,h)
   return {points,mark:actual.toArray(),displacement:actual.sub(mark).toArray(),maxEdgeErrorMm,
     pinDriftMm:vec(points[0]).distanceTo(rest[0])}
 }
}

// The stuck sites must have equal displacement. Solve for their equal
// and opposite reaction. The sum of their tangent compliances is the
// Jacobian. No contact is manufactured when the solve is ill-conditioned.
function balance(A,B,force){
 const reaction=new V(),J=new Matrix3(),f=new V()
 function residual(a,jac){
   return A(f.copy(force).sub(a),jac).sub(B(a,jac))
 }
 for(let n=0;n<32;n++){
   J.set(0,0,0,0,0,0,0,0,0)
   const error=residual(reaction,J),length=error.length()
   if(length<1e-10)return reaction
   const e=J.elements
   e[3]=e[1];e[6]=e[2];e[7]=e[5]
   // The vanishing regularizer handles parallel straight paths.
   for(const i of [0,4,8])e[i]+=1e-12
   const correction=error.applyMatrix3(J.invert())
   let scale=1
   for(;scale>1e-7;scale*=.5){
     const trial=reaction.clone().addScaledVector(correction,scale)
     if(residual(trial).length()<length){reaction.copy(trial);break}
   }
   if(scale<=1e-7)break
 }
 throw Error('The pinned paths could not hold this contact. Reduce the load or choose another pair.')
}

export function pull(input,{side=0,load=.04,limit=.05}={}){
 if(![0,1].includes(side)||!Number.isFinite(load)||load<0||load>.2||
    !Number.isFinite(limit)||limit<0||limit>.2)throw Error('Use a load and grip limit between 0 and 0.2.')
 const a=input[side],b=input[1-side]
 if(!a?.owner||!b?.owner||a.owner===b.owner)throw Error('Select hairs in two different locs.')
 function radius(h){return h.radiusMm[h.edge]*(1-h.fraction)+h.radiusMm[h.edge+1]*h.fraction}
 const distance=shift(a.points,a).distanceTo(shift(b.points,b))
 if(!(distance<=radius(a)+radius(b)+1e-12))throw Error('There is no contact at these marks.')
 const A=strand(a),B=strand(b)
 const axis=vec(a.center).sub(vec(b.center)).normalize()
 if(!axis.length())throw Error('The pull direction is undefined.')
 function frame(strength,reaction){
   const driver=A(axis.clone().multiplyScalar(strength).sub(reaction),null,true)
   const neighbour=B(reaction,null,true),d=vec(driver.displacement),n=vec(neighbour.displacement)
   return {load:strength,reaction:reaction.toArray(),reactionMagnitude:reaction.length(),
     hairs:side?[neighbour,driver]:[driver,neighbour],driverAlongPullMm:d.dot(axis),
     neighbourMotionMm:n.length(),relativeMotionMm:d.distanceTo(n),
     markedGapMm:vec(driver.mark).distanceTo(vec(neighbour.mark))-radius(a)-radius(b)}
 }
 const isolated=frame(load,new V())
 let last=0,reaction=new V(),state=load===0?'idle':limit===0?'off':'held'
 if(state==='held'){
   // Check the loading path, then bracket the first observed threshold
   // crossing. After breakaway the unclamped receiver returns to rest.
   const solve=t=>balance(A,B,axis.clone().multiplyScalar(t))
   for(let i=1;i<=12;i++){
     let target=load*i/12
     const trial=solve(target)
     if(trial.length()<=limit){last=target;reaction=trial;continue}
     state='slipped'
     for(let j=0;j<25;j++){
       const mid=(target+last)/2,t=solve(mid)
       if(t.length()>limit)target=mid
       else{last=mid;reaction=t}
     }
     break
   }
 }
 const held=frame(last,reaction)
 if(held.relativeMotionMm>1e-8)throw Error('Grip constraints failed. The part stays unresolved.')
 const end=state==='held'?held:isolated
 return {state,status:'unresolved',side,axis:axis.toArray(),load,limit,isolated,held,end,
   resistanceMm:isolated.driverAlongPullMm-end.driverAlongPullMm}
}
