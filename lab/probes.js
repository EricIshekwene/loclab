// Two passive, one-way test hairs. Positions are head-local mm, velocities are
// world mm/s. Each pin follows its guide. Only the local scalp plane collides.
import {Vector3 as V, Quaternion} from 'three'

const N = 18, stepSize = [1.05, 1.25], center = new V(0, 8, 53), maxSpeed = 2250
const vec = a => new V().fromArray(a)
const copyHead = h => ({position:h.position.slice(), quaternion:h.quaternion.slice()})
function validVec(a, bound=2500, n=3) {
  if (!Array.isArray(a) || a.length !== n) return false
  for (const x of a) if (!Number.isFinite(x) || Math.abs(x)>bound) return false
  return true
}

// Build undeformed offsets from immutable section data, never from a paused pose.
function form(pair, i) {
  const s = pair[i], n = vec(s.n).normalize(), base = vec(s.p)
  const tangent = vec(pair[1-i].p).sub(base).projectOnPlane(n)
  if (tangent.lengthSq() < 1e-9)
    tangent.set(Math.abs(n.x) > .9 ? 0 : 1, Math.abs(n.x) > .9 ? 1 : 0, 0).projectOnPlane(n)
  tangent.normalize()
  const side = new V().crossVectors(n, tangent)
  const axis = tangent.clone().multiplyScalar(.68).addScaledVector(n, .57).addScaledVector(side, .46).normalize()
  const u = new V().crossVectors(axis, n).normalize(), v = new V().crossVectors(axis, u)
  const phase = ((Math.imul(s.seed || 0, 2654435761) >>> 0) / 4294967296) * 2 * Math.PI
  const h = stepSize[i], rest = [new V()]
  for (let j=1; j<=N; j++) {
    const a = phase + (i ? -1.97 : 1.53) * 2 * Math.PI * j/N
    const d = axis.clone().addScaledVector(u, .83*Math.cos(a)).addScaledVector(v, .77*Math.sin(a))
    rest.push(rest[j-1].clone().add(d.setLength(h)))
  }
  return {h, rest, n, tangent, plane:n.dot(base)+.06}
}

// Resolve length and plane together by shortening the normal component and
// restoring the tangential part. The exact pin always takes priority.
function forward(p, {h, rest, n, tangent, plane}) {
  const floor = Math.min(plane, p[0].dot(n)), d = new V()
  for (let j=1; j<=N; j++) {
    d.subVectors(p[j], p[j-1])
    if (d.lengthSq() < 1e-15) d.subVectors(rest[j], rest[j-1])
    d.setLength(h)
    const dz = Math.min(0, floor-p[j-1].dot(n))
    if (d.dot(n) < dz) {
      d.projectOnPlane(n)
      if (d.lengthSq() < 1e-15) d.copy(tangent)
      d.setLength(Math.sqrt(Math.max(0, h*h-dz*dz))).addScaledVector(n, dz)
    }
    p[j].addVectors(p[j-1], d)
  }
}

export function makeProbes(pairStrands) {
  return pairStrands.map((s,i) => {
    const shape = form(pairStrands, i), root = vec(s.line[1])
    const p = shape.rest.map(d => root.clone().add(d))
    forward(p, shape)
    return {id:i ? 'F02' : 'F01', fromId:s.id, fromIndex:1, line:p.map(x => x.toArray()),
      velocity:Array.from({length:N}, () => [0,0,0]), frame:null}
  })
}

// Synchronize a teleport or paused edit without injecting momentum.
export function anchor(probes, pairStrands, head) {
  probes.forEach((f,i) => {
    const pin = vec(pairStrands[i].line[1]), delta = pin.clone().sub(vec(f.line[0]))
    if (delta.lengthSq()) {
      const p = f.line.map(x => vec(x).add(delta))
      p[0].copy(pin)
      forward(p, form(pairStrands, i))
      p.forEach((x,j) => x.toArray(f.line[j]))
    }
    f.velocity.forEach(v => v.fill(0))
    f.frame = copyHead(head)
  })
  return probes
}

// Alternating backward and forward length projections for a tip-only grip.
// Unreachable requests stop at the scalp or at the chain's full extension.
function fit(p, shape, goal, passes) {
  const {h, n, plane, rest} = shape, pin = p[0]
  const dz = Math.min(0, plane-pin.dot(n)), reach = N*h
  const d = goal.clone().sub(pin).clampLength(0,reach)
  if (d.dot(n)<dz) {
    const radius = Math.sqrt(Math.max(0, reach*reach-dz*dz))
    d.subVectors(goal,pin).projectOnPlane(n).clampLength(0,radius).addScaledVector(n,dz)
  }
  goal.copy(pin).add(d)
  if (d.length() >= reach-1e-9) {
    d.setLength(h)
    for (let j=1; j<=N; j++) p[j].copy(pin).addScaledVector(d,j)
    return
  }
  d.subVectors(goal, p[N])
  for (let j=1; j<=N; j++) p[j].addScaledVector(d, j/N)
  for (let k=0; k<passes; k++) {
    p[N].copy(goal)
    for (let j=N-1; j>0; j--) {
      d.subVectors(p[j], p[j+1])
      if (d.lengthSq() < 1e-15) d.subVectors(rest[j], rest[j+1])
      p[j].copy(p[j+1]).add(d.setLength(h))
    }
    forward(p, shape)
    if (p[N].distanceToSquared(goal) < 1e-8) break
  }
}

export function poseTip(probes, pairStrands, head, id, target) {
  const i = probes.findIndex(f => f.id === id)
  if (i < 0 || !validVec(target, 1e6)) return probes
  anchor(probes, pairStrands, head)
  const line = probes[i].line, p = line.map(vec)
  fit(p, form(pairStrands, i), vec(target), 24)
  p.forEach((x,j) => x.toArray(line[j]))
  return probes
}

// Fixed-step position-based dynamics. Stiffness and damping are illustrative.
// The pin and parent loc receive no reaction from the test hair.
export function advance(probes, pairStrands, head, gravity, grab=null, dt=1/90) {
  if (!(Number.isFinite(dt) && dt>0 && Number.isFinite(gravity))) return probes
  dt = Math.max(1/240, Math.min(1/45, dt))
  const q = new Quaternion().fromArray(head.quaternion).normalize(), inverse = q.clone().invert()
  const drag = Math.exp(-15*dt), d = new V()
  probes.forEach((f,i) => {
    const shape = form(pairStrands, i), {rest,h} = shape
    const prev = f.frame || head, oldQ = new Quaternion().fromArray(prev.quaternion).normalize()
    const shift = vec(prev.position).sub(vec(head.position))
    // Previous world locations relative to the new pivot before rotation.
    const old = f.line.map(a => vec(a).sub(center).applyQuaternion(oldQ).add(shift))
    const pin = vec(pairStrands[i].line[1]), p = [pin]
    for (let j=1; j<=N; j++) {
      const x = old[j].clone().addScaledVector(vec(f.velocity[j-1]), dt*drag)
      x.z -= 1000*gravity*dt*dt
      x.applyQuaternion(inverse).add(center)
      const before = vec(f.line[j])
      x.sub(before).clampLength(0, 5).add(before)
      const k = dt*dt*(900+4200*(1-j/N)**2)
      p.push(x.lerp(d.addVectors(pin, rest[j]), k/(1+k)))
    }
    // Restore local curvature, then split axial error over free neighbours.
    for (let pass=0; pass<5; pass++) {
      for (let l=1; l<=N; l++) {
        const j = pass%2 ? N+1-l : l
        if (j<N) {
          d.subVectors(p[j], rest[j]).addScaledVector(p[j-1], -.5).addScaledVector(p[j+1], -.5)
          d.addScaledVector(rest[j-1], .5).addScaledVector(rest[j+1], .5).multiplyScalar(.24)
          p[j].sub(d)
          if (j>1) p[j-1].addScaledVector(d,.5)
          p[j+1].addScaledVector(d,.5)
        }
        d.subVectors(p[j],p[j-1])
        const len = d.length()
        if (len < 1e-8) continue
        d.multiplyScalar((1-h/len)*(j===1 ? 1 : .5))
        p[j].sub(d)
        if (j>1) p[j-1].add(d)
      }
    }
    if (grab?.id === f.id && validVec(grab.target, 1e6)) {
      const goal = vec(grab.target).sub(p[N]).multiplyScalar(.78).clampLength(0, 4).add(p[N])
      fit(p, shape, goal, 6)
    } else forward(p, shape)
    for (let j=1; j<=N; j++)
      d.subVectors(p[j], center).applyQuaternion(q).sub(old[j]).multiplyScalar(1/dt)
        .clampLength(0,maxSpeed).toArray(f.velocity[j-1])
    p.forEach((x,j) => x.toArray(f.line[j]))
    f.frame = copyHead(head)
  })
  return probes
}

// Imported state must match both ordered owners, the saved sampling and pins.
export function validateProbes(probes, pairStrands) {
  if (!Array.isArray(probes) || probes.length!==2 || !Array.isArray(pairStrands) ||
      pairStrands.length!==2 || pairStrands[0]?.id === pairStrands[1]?.id) return false
  for (let i=0; i<2; i++) {
    const f = probes[i], s = pairStrands[i]
    if (!f || typeof f !== 'object' || Object.keys(f).length !== 6 ||
        f.id !== (i ? 'F02' : 'F01') || typeof f.fromId !== 'string' ||
        !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,39}$/.test(f.fromId) ||
        f.fromId !== s?.id || f.fromIndex !== 1 || !validVec(s.line?.[1]) ||
        !Array.isArray(f.line) || f.line.length !== N+1 ||
        !Array.isArray(f.velocity) || f.velocity.length !== N) return false
    for (let j=0; j<=N; j++) {
      if (!validVec(f.line[j])) return false
      if (j===0) {
        if (vec(f.line[0]).distanceTo(vec(s.line[1])) > .0005) return false
      } else if (Math.abs(vec(f.line[j]).distanceTo(vec(f.line[j-1]))-stepSize[i]) > 1e-5 ||
                 !validVec(f.velocity[j-1], maxSpeed+1e-6) ||
                 vec(f.velocity[j-1]).length() > maxSpeed+1e-6) return false
    }
    if (f.frame !== null) {
      const t = f.frame
      if (!t || typeof t !== 'object' || Object.keys(t).length !== 2 ||
          !validVec(t.position) || !validVec(t.quaternion,1.001,4) ||
          Math.abs(Math.hypot(...t.quaternion)-1) > 1e-5) return false
    }
  }
  return true
}
