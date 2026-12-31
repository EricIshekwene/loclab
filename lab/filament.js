// One released scalp fibre. Geometry is in head-local mm; velocity is in
// world mm/s. Neither the pin nor other hairs receive a reaction force.
// A hair that starts on the scalp cannot go below the plane through its pore.
// One that starts on a loc has no such plane: its state says `wall: false`.
import {Vector3 as V, Quaternion} from 'three'

const pivot = new V(0,8,53)
const vec = a => new V().fromArray(a)
const sum = a => a.reduce((s,h) => s+h,0)
const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x))
const maxSpeed = 2250, maxPoints = 8192
const copyHead = h => ({position:h.position.slice(),quaternion:h.quaternion.slice()})
const finite = (a,n=3,limit=2500) => Array.isArray(a) && a.length===n &&
  Array.from(a).every(x => Number.isFinite(x) && Math.abs(x)<=limit)
function validHead(h) {
  return finite(h?.position) && finite(h?.quaternion,4,1.001) &&
    Math.abs(Math.hypot(...h.quaternion)-1)<1e-5
}
function sideways(n) {
  return new V(Math.abs(n.x)>.9?0:1,Math.abs(n.x)>.9?1:0,0).projectOnPlane(n).normalize()
}

// Preserve both ends. Add material near the foot by solving for the radius
// of a tapered coil in the scalp tangent basis. This is a geometric
// extrapolation of the actual groom, not a biological growth rate model.
function addCurl(points,n,extra) {
  const length = points.slice(1).map((x,i) => x.distanceTo(points[i]))
  const total = sum(length)
  let end=1, span=length[0]
  while (end<length.length && span<Math.min(.64*total,3+.55*extra))
    span+=length[end++]
  // Preserve the original source vertices, subdividing the longest edges
  // where the extra arclength will be inserted.
  const splits = Array(end).fill(1)
  const count = Math.min(Math.max(0,300-points.length),Math.max(8-end,Math.ceil(3*extra)))
  if (end+count<2) throw new RangeError('Insufficient samples for root coil')
  for (let k=0;k<count;k++) {
    let j=0
    for (let i=1;i<end;i++) if (length[i]/splits[i]>length[j]/splits[j]) j=i
    splits[j]++
  }
  const u=sideways(n), v=new V().crossVectors(n,u)
  const expanded=[points[0]], wave=[new V()]
  let s=0
  const turns=Math.min((end+count)/7,.7+extra/4.8)
  for (let i=0;i<end;i++) {
    for (let j=1;j<=splits[i];j++) {
      const t=j/splits[i], a=(s+t*length[i])/span
      const angle=2*Math.PI*turns*a
      expanded.push(j===splits[i] ? points[i+1] : points[i].clone().lerp(points[i+1],t))
      wave.push(u.clone().multiplyScalar(Math.cos(angle))
        .addScaledVector(v,.83*Math.sin(angle)).multiplyScalar(Math.sin(Math.PI*a)**2))
    }
    s+=length[i]
  }
  wave.at(-1).set(0,0,0)
  const edge=new V(), delta=new V()
  const arc = r => {
    let out=0
    for (let i=1;i<expanded.length;i++)
      out+=edge.subVectors(expanded[i],expanded[i-1]).addScaledVector(
        delta.subVectors(wave[i],wave[i-1]),r).length()
    return out
  }
  let lo=0, hi=1
  while (arc(hi)<span+extra) hi*=2
  for (let k=0;k<52;k++) {
    const mid=(lo+hi)/2
    if (arc(mid)<span+extra) lo=mid
    else hi=mid
  }
  for (let i=1;i<expanded.length-1;i++) expanded[i].addScaledVector(wave[i],hi)
  return expanded.concat(points.slice(end+1))
}

// EI / (mass per length) in mm^4/s^2. Switch-hair benchmark from
// Goldstein, Warren & Ball (2012), p. 1, https://arxiv.org/abs/1204.0371
// 8e-9 N m^2 / 6.5e-6 kg/m * 1e12 mm^4/m^4. The paper's commercial
// switch is a comparison material. Neither choice calibrates a loc.
export const filamentFlexure=Object.freeze({illustrative:1.4e8,switchHair:1.23e9})
const validFlexure=k=>Number.isFinite(k) && k>=1e7 && k<=1e10

const validDiameter=d=>Number.isFinite(d) && d>=.01 && d<=.3
export function makeFilament(points,normal,looseMm=0,effectiveFlexure=filamentFlexure.illustrative,diameterMm=.074,wall=true) {
  if (!Array.isArray(points) || points.length<2 || points.length>maxPoints ||
      !finite(normal) || Math.hypot(...normal)<1e-9 ||
      !validDiameter(diameterMm) || !validFlexure(effectiveFlexure) || !Number.isFinite(looseMm) || looseMm<0 || looseMm>100)
    throw new RangeError('Invalid scalp hair, normal or extra mm')
  const n=vec(normal).normalize(), p=[]
  for (const x of points) {
    if (!finite(x)) throw new TypeError('Expected finite scalp coordinates in mm')
    const y=vec(x)
    if (p.length && y.distanceTo(p.at(-1))<1e-7) throw new RangeError('Coincident hair samples')
    p.push(y)
  }
  // If a curved patch passes below this local approximation, preserve
  // the material budget when bringing those samples out of the plane.
  if (wall && p.some(x=>x.dot(n)<p[0].dot(n)-1e-10))
    project(p,{normal:n.toArray(),rest:points,lengths:p.slice(1).map((x,i)=>x.distanceTo(p[i]))},[])
  const shape=looseMm ? addCurl(p,n,looseMm) : p
  const rest=shape.map(x=>x.toArray())
  const state={line:rest.map(x=>x.slice()),rest,
    lengths:shape.slice(1).map((x,i)=>x.distanceTo(shape[i])),
    normal:n.toArray(),looseMm,effectiveFlexure,diameterMm,velocity:rest.map(()=>[0,0,0]),frame:null,...(wall?{}:{wall:false})}
  if (!validateFilament(state)) throw new RangeError('Invalid hair geometry')
  return state
}

export function resetFilament(state,head) {
  for (const v of state.velocity) v.fill(0)
  state.frame=validHead(head)?copyHead(head):null
  return state
}

export function validateFilament(f) {
  if (!Array.isArray(f?.line) || !Array.isArray(f.rest) || !Array.isArray(f.lengths) ||
      !Array.isArray(f.velocity) || !finite(f.normal) || Math.abs(Math.hypot(...f.normal)-1)>1e-7 ||
      !validDiameter(f.diameterMm) || !validFlexure(f.effectiveFlexure) || !Number.isFinite(f.looseMm) || f.looseMm<0 || f.looseMm>100 ||
      (f.frame!==null && !validHead(f.frame))) return false
  const count=f.line.length
  if (count<2 || count>maxPoints || f.rest.length!==count ||
      f.velocity.length!==count || f.lengths.length!==count-1) return false
  const n=vec(f.normal)
  for (let i=0;i<count;i++) {
    if (!finite(f.rest[i]) || !finite(f.line[i]) || !finite(f.velocity[i]) ||
        Math.hypot(...f.velocity[i])>maxSpeed+1e-6) return false
    if (!i) {
      if (!vec(f.line[0]).equals(vec(f.rest[0])) || Math.hypot(...f.velocity[0])) return false
    } else {
      const h=f.lengths[i-1]
      if (!Number.isFinite(h) || h<1e-7) return false
      for (const x of [f.rest,f.line]) {
        if (f.wall!==false && vec(x[i]).dot(n)<vec(x[0]).dot(n)-1e-7 ||
            Math.abs(vec(x[i]).distanceTo(vec(x[i-1]))-h)>1e-7) return false
      }
    }
  }
  return sum(f.lengths)<=2400 && sum(f.lengths)>f.looseMm
}

// A tapered obstacle is the convex hull of its endpoint balls. For a point
// at perpendicular distance rho from the axis, the closest supporting ball
// is shifted along the axis by rho*dr/sqrt(length^2-dr^2). One endpoint may
// fully contain the other. Use its plane to keep the *whole* next edge out.
function obstaclesNear(state,obstacles) {
  const root=vec(state.rest[0]), reach=sum(state.lengths), radius=state.diameterMm/2, list=[]
  for (const item of obstacles||[]) {
    const {line,radii}=item
    for (let i=1;i<line.length;i++) {
      const a=vec(line[i-1]), b=vec(line[i]), d=b.clone().sub(a), h=d.length()
      const r0=radii[i-1]+radius, r1=radii[i]+radius, dr=r1-r0
      if (a.distanceTo(root)>reach+h+Math.max(r0,r1)) continue
      if (Math.abs(dr)>=h) list.push({a:r1>r0?b:a,r:Math.max(r0,r1),h:0})
      else list.push({a,r:r0,h,d:d.divideScalar(h),slope:dr/h,
        offset:dr/Math.sqrt(h*h-dr*dr)})
    }
  }
  return list
}

function surfaceGap(x,o,w) {
  w.subVectors(x,o.a)
  let r=o.r
  if (o.h) {
    const along=w.dot(o.d)
    w.addScaledVector(o.d,-along)
    const t=clamp(along+w.length()*o.offset,0,o.h)
    w.addScaledVector(o.d,along-t)
    r+=t*o.slope
  }
  return w.length()-r
}

// Project a unit edge direction onto a spherical cap, preserving length.
function cap(d,n,limit) {
  if (d.dot(n)>=limit) return
  d.projectOnPlane(n)
  if (d.lengthSq()<1e-18) d.copy(sideways(n))
  d.setLength(Math.sqrt(Math.max(0,1-limit*limit))).addScaledVector(n,limit)
}

function project(p,state,objects) {
  const n=vec(state.normal), floor=n.dot(p[0]), d=new V(), w=new V(), wall=state.wall!==false
  for (let i=1;i<p.length;i++) {
    const a=p[i-1], h=state.lengths[i-1], bound=Math.min(0,(floor-a.dot(n))/h)
    d.subVectors(p[i],a)
    if (d.lengthSq()<1e-20) d.subVectors(vec(state.rest[i]),vec(state.rest[i-1]))
    d.normalize()
    if (wall) cap(d,n,bound)
    const contacts=[]
    for (const o of objects) {
      const gap=surfaceGap(a,o,w)
      if (gap>=h) continue
      const outward=w.lengthSq()>1e-20?w.clone().normalize():n
      contacts.push([outward,Math.min(1,-gap/h)])
    }
    // Pin, length and scalp win if an incoming obstacle creates an
    // infeasible contact. Do not infer a successful part from this solve.
    if (contacts.length) {
      for (let k=0;k<12;k++) {
        let changed=false
        for (const [outward,limit] of contacts) if (d.dot(outward)<limit-1e-10) {
          cap(d,outward,limit)
          changed=true
        }
        if (wall) cap(d,n,bound)
        if (!changed) break
      }
    }
    p[i].copy(a).addScaledVector(d,h)
  }
}

function validGrab(f,index,target) {
  return Number.isInteger(index) && index>0 && index<f.line.length && finite(target,3,1e6)
}

// Forward/backward reach for a grab anywhere on the centreline. The distal
// section follows the actual displacement of the grip. A stretched chain
// stops at the arc-length bound. The final pass enforces the scalp and
// nearby guide contacts, even when the requested point becomes unreachable.
function grip(p,f,index,target) {
  const n=vec(f.normal), root=p[0], delta=target.clone().sub(root)
  const wall=f.wall!==false
  if (wall) delta.addScaledVector(n,Math.max(0,-n.dot(delta)))
  const reach=sum(f.lengths.slice(0,index)), offset=p[index].clone(), d=new V()
  if (delta.length()>=reach-1e-9) {
    delta.normalize()
    for (let i=1;i<=index;i++) p[i].copy(p[i-1]).addScaledVector(delta,f.lengths[i-1])
  } else {
    const goal=delta.add(root), change=d.subVectors(goal,offset)
    // Seed an arch under axial compression so even a straight fibre
    // can fold without a random perturbation or flipping to the far side.
    const chord=offset.clone().sub(root), axis=chord.clone().normalize()
    let arch=n.clone().projectOnPlane(axis)
    if (arch.lengthSq()<1e-10) arch=sideways(axis)
    const axial=chord.length()>.998*reach
    arch.setLength(axial ? Math.sqrt(Math.max(0,chord.lengthSq()-goal.distanceToSquared(root)))*.38 : 0)
    let arclength=0
    for (let i=1;i<=index;i++) {
      arclength+=f.lengths[i-1]
      const t=arclength/reach
      p[i].addScaledVector(change,t).addScaledVector(arch,Math.sin(Math.PI*t))
    }
    for (let k=0;k<60;k++) {
      p[index].copy(goal)
      for (let j=index-1;j>=1;j--) {
        d.subVectors(p[j],p[j+1])
        if (d.lengthSq()<1e-20) d.subVectors(vec(f.rest[j]),vec(f.rest[j+1]))
        p[j].copy(p[j+1]).add(d.setLength(f.lengths[j]))
      }
      for (let j=1;j<=index;j++) {
        d.subVectors(p[j],p[j-1])
        if (d.lengthSq()<1e-20) d.subVectors(vec(f.rest[j]),vec(f.rest[j-1]))
        d.normalize()
        if (wall) cap(d,n,Math.min(0,(n.dot(root)-n.dot(p[j-1]))/f.lengths[j-1]))
        p[j].copy(p[j-1]).addScaledVector(d,f.lengths[j-1])
      }
      if (p[index].distanceToSquared(goal)<1e-12) break
    }
  }
  offset.sub(p[index])
  for (let j=index+1;j<p.length;j++) p[j].sub(offset)
}

export function poseFilament(state,index,target,obstacles=[]) {
  if (!validGrab(state,index,target)) return state
  // A position-only backward sweep can fold one short edge through 150°
  // when the cursor changes direction. Relax elastic bending along the
  // entire fibre first. These iterations solve a held pose, not elapsed time.
  const travel=vec(state.line[index]).distanceTo(vec(target))
  if(travel>1e-6){
    const still={position:[0,0,0],quaternion:[0,0,0,1]}
    resetFilament(state,still)
    const it=Math.min(36,10+Math.ceil(travel*1.2))
    for(let j=0;j<it;j++)stepFilament(state,still,0,{index,target},1/360,obstacles)
  }
  const p=state.line.map(vec)
  grip(p,state,index,vec(target))
  project(p,state,obstaclesNear(state,obstacles))
  p.forEach((x,i)=>x.toArray(state.line[i]))
  return resetFilament(state,null)
}

// One linearized backward Euler step with inextensibility multipliers.
// Interleave (dx,dy,dz,lambda) per mobile node: the second difference
// energy couples at most two neighbours, giving half-bandwidth eight.
// Solve the symmetric band in place by LDL^T without forming an inverse.
function solveBand(A,b) {
  const count=b.length
  for (let i=0;i<count;i++) {
    const diag=A[i*9], end=Math.min(i+9,count)
    for (let j=i+1;j<end;j++) {
      const k=9*j+j-i
      if (A[k]===0) continue
      const factor=A[k]/diag
      for (let t=j;t<end;t++) A[9*t+t-j]-=factor*A[9*t+t-i]
      A[k]=factor
      b[j]-=factor*b[i]
    }
    b[i]/=diag
  }
  for (let i=count-1;i>0;i--)
    for (let j=Math.max(0,i-8);j<i;j++) b[j]-=A[9*i+i-j]*b[i]
}

// Rest curvature is a head-local tangent difference, not a torsion law.
// The default response is illustrative. The switch comparison combines
// Bertails et al. (2006) damping parameters with Goldstein et al.'s mass
// per length. These constants come from separate studies, not one tested
// specimen. Drag is relative to still world air. Time is in seconds.
export const filamentResponse=Object.freeze({
  illustrative:Object.freeze({relaxation:.035,drag:31}),
  switchHair:Object.freeze({relaxation:.0125,drag:5e-5/6.5e-6})
})

function predict(f,head,q,gravity,dt,held,objects) {
  const {relaxation,drag}=f.effectiveFlexure===filamentFlexure.switchHair ?
    filamentResponse.switchHair : filamentResponse.illustrative
  const previous=f.frame||head, rot=new Quaternion().fromArray(previous.quaternion).normalize()
  const translation=vec(previous.position).sub(vec(head.position)), inv=q.clone().invert()
  const lengths=f.lengths, count=lengths.length
  const p=f.line.map(vec), y=p.map((v,i)=>v.clone().sub(vec(f.rest[i])))
  const old=p.map(x=>x.clone().sub(pivot).applyQuaternion(rot).add(translation))
  const A=new Float64Array(36*count), b=new Float64Array(4*count)
  const d=new V(), predicted=new V(), frameShift=new V()
  for (let i=0;i<count;i++) {
    const h=lengths[i], mass=.5*(h+(lengths[i+1]||0))
    predicted.copy(old[i+1]).addScaledVector(vec(f.velocity[i+1]),dt)
    predicted.z-=1000*gravity*dt*dt
    predicted.applyQuaternion(inv).add(pivot).sub(p[i+1])
    // World drag resists the entire world-space increment. The matrix
    // accounts for local motion. The RHS adds the old position in the new
    // frame minus the old head-local point, covering translation and turn.
    frameShift.copy(old[i+1]).applyQuaternion(inv).add(pivot).sub(p[i+1])
    predicted.addScaledVector(frameShift,dt*drag)
    // Mobile mass and linearized length constraint. The root is eliminated.
    d.subVectors(p[i+1],p[i]).normalize()
    for (let a=0;a<3;a++) {
      const k=4*i+a, constraint=4*i+3
      A[9*k]=mass*(1+dt*drag)
      A[9*constraint+3-a]=d.getComponent(a)
      if (i>0) A[9*constraint+7-a]=-d.getComponent(a)
      b[k]=mass*predicted.getComponent(a)
    }
  }
  // Smooth, one-way normal pressure in a 0.08 mm contact layer. The
  // tangent stiffness of a quadratic force law is implicit, with normal
  // damping. This spreads a contact load through the bending solve before
  // the final geometric projection and prevents repeated impulse spikes.
  const wall=vec(f.normal), floor=wall.dot(p[0])
  for (let i=0;i<count;i++) {
    const x=p[i+1], h=lengths[i]
    for (let j=f.wall===false?0:-1;j<objects.length;j++) {
      const gap=j<0 ? x.dot(wall)-floor : surfaceGap(x,objects[j],d)
      const layer=j<0 ? Math.min(.08,vec(f.rest[i+1]).dot(wall)-floor) : .08
      const depth=layer-gap
      if (depth<=0) continue
      if (j<0 || d.lengthSq()<1e-20) d.copy(wall)
      else d.normalize()
      const force=f.effectiveFlexure*dt*h*(depth/.08)**2/48
      for (let a=0;a<3;a++) {
        const k=4*i+a, u=force*d.getComponent(a)
        b[k]+=dt*u
        for (let l=0;l<=a;l++) A[9*k+a-l]+=2*(dt+relaxation)*u*d.getComponent(l)/depth
      }
    }
  }
  // At the root penalize tangent change over the half step. Inside
  // the chain penalize changes to adjacent tangent differences over
  // their mean arc. Both terms use the actual nonuniform rest lengths.
  for (let i=0;i<count;i++) {
    const left=lengths[i-1]||0, right=lengths[i]
    const scale=2*f.effectiveFlexure*dt/(left+right)
    const c=i ? [1/right,-1/right-1/left,1/left] : [1/right]
    d.set(0,0,0)
    for (let j=0;j<=Math.min(i,2);j++) d.addScaledVector(y[i-j+1],c[j])
    for (let j=0;j<=Math.min(i,2);j++) for (let a=0;a<3;a++) {
      const k=4*(i-j)+a
      b[k]-=dt*scale*c[j]*d.getComponent(a)
      for (let l=j;l<=Math.min(i,2);l++)
        A[9*k+4*(l-j)]+=(dt+relaxation)*scale*c[j]*c[l]
    }
  }
  // A compliant support at the present grip enters the implicit solve.
  // The reach pass then moves that support toward the requested target.
  // This prevents the free end imposing a new impulse at every hold.
  if (held) {
    const reach=sum(lengths.slice(0,held))
    const spring=1e5*(reach+f.effectiveFlexure*dt*(dt+relaxation)/(reach**3))
    for (let a=0;a<3;a++) A[9*(4*(held-1)+a)]+=spring
  }
  if (held) {
    // Recover geometric stiffness under tension. Without this term a
    // nearly straight, taut curl can flip either side of the chord on
    // alternate frames. In the length-constraint null space the transverse
    // tangent projector acts as the identity. Exclude compressive loads
    // from this positive stiffness correction.
    const forces=b.slice()
    solveBand(A.slice(),forces)
    for (let i=0;i<count;i++) {
      const tension=Math.max(0,forces[4*i+3])/lengths[i]
      for (let a=0;a<3;a++) {
        const k=4*i+a
        A[9*k]+=tension
        if (i>0) {
          A[9*(k-4)]+=tension
          A[9*k+4]-=tension
        }
      }
    }
  }
  solveBand(A,b)
  for (let i=0;i<count;i++) p[i+1].add(d.fromArray(b,4*i).clampLength(0,dt*maxSpeed))
  return {p,old}
}

export function stepFilament(state,head,gravity,grab=null,dt=1/90,obstacles=[]) {
  if (!validHead(head) || !Number.isFinite(gravity) || !Number.isFinite(dt) || dt<=0)
    return state
  dt=clamp(dt,1/480,1/30)
  const q=new Quaternion().fromArray(head.quaternion).normalize()
  const held=grab && validGrab(state,grab.index,grab.target) ? grab.index : 0
  const objects=obstaclesNear(state,obstacles)
  const {p,old}=predict(state,head,q,gravity,dt,held,objects)
  if (held) {
    const x=vec(state.line[grab.index])
    const goal=vec(grab.target).sub(x).multiplyScalar(1-Math.exp(-220*dt))
      .clampLength(0,dt*440).add(x)
    grip(p,state,grab.index,goal)
  }
  project(p,state,objects)
  const v=new V()
  for (let i=1;i<p.length;i++) {
    v.copy(p[i]).sub(pivot).applyQuaternion(q).sub(old[i]).divideScalar(dt)
      .clampLength(0,maxSpeed).toArray(state.velocity[i])
    p[i].toArray(state.line[i])
  }
  state.frame=copyHead(head)
  return state
}
