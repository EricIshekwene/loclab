// From the project root: node lab/filament.test.cjs   (Node 24)
'use strict'
const assert=require('node:assert/strict')
const {Vector3:V,CatmullRomCurve3}=require('three')
const {makeFilament,resetFilament,poseFilament,stepFilament,validateFilament,filamentFlexure,filamentResponse}=require('./filament.js')
const {clearance}=require('./clearance.js')
const {rootedFibres}=require('./groom.js')
const {slots}=require('./data.js').default
const head={position:[0,0,0],quaternion:[0,0,0,1]}
const tilted={position:[32,6,-15],quaternion:[0,Math.SQRT1_2,0,Math.SQRT1_2]}
const plus=(a,b)=>a.map((x,i)=>x+b[i])
const distance=(a,b)=>new V(...a).distanceTo(new V(...b))
const arc=points=>points.slice(1).reduce((s,x,i)=>s+distance(x,points[i]),0)
const speed=f=>Math.max(...f.velocity.map(x=>Math.hypot(...x)))
const deviation=f=>Math.max(...f.line.map((x,i)=>distance(x,f.rest[i])))
const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const evidence={beam:[],grips:[],contact:[],groom:[],replay:{},maxLengthErrorMm:0,
  maxMaterialErrorMm:0,maxRootDriftMm:0,checks:0}
function check(f) {
  assert(validateFilament(f))
  const n=new V(...f.normal),root=new V(...f.rest[0])
  const drift=distance(f.line[0],f.rest[0])
  assert.equal(drift,0)
  evidence.maxRootDriftMm=Math.max(drift,evidence.maxRootDriftMm)
  for(let i=1;i<f.line.length;i++) {
    assert(new V(...f.line[i]).sub(root).dot(n)>-1e-9)
    const error=Math.abs(distance(f.line[i],f.line[i-1])-f.lengths[i-1])
    assert(error<1e-9)
    evidence.maxLengthErrorMm=Math.max(error,evidence.maxLengthErrorMm)
  }
  evidence.checks++
}
function budget(points,f) {
  const error=Math.abs(arc(f.rest)-arc(points)-f.looseMm)
  assert(error<1e-9)
  evidence.maxMaterialErrorMm=Math.max(error,evidence.maxMaterialErrorMm)
}

// Independent small-deflection cantilever check. For a straight, homogeneous
// beam of length L with uniform gravity load mu*g, delta = g L^4/(8 EI/mu).
// Horizontal beam tangent to the Y-normal plane leaves gravity unconstrained.
// This checks discretization, unit conversion and load direction. It does
// not establish that either coefficient is appropriate for the groom.
for (const [material,K] of Object.entries(filamentFlexure)) {
  let previous=Infinity
  for (const segments of [8,16,32,64]) {
    const L=20,gravity=.981
    const f=makeFilament(sample(segments,t=>[L*t,5,100]),[0,1,0],0,K)
    for (let j=0;j<100;j++) stepFilament(f,head,gravity)
    check(f)
    const prediction=1000*gravity*L**4/(8*K), measured=100-f.line.at(-1)[2]
    const relativeError=Math.abs(measured/prediction-1)
    assert(relativeError<previous*.30)
    previous=relativeError
    if (segments===64) assert(relativeError<.0003)
    evidence.beam.push({material,K,segments,L,gravity,prediction,measured,relativeError})
  }
}

const source=sample(39,t=>[12*t+.48*Math.sin(28*t),2*t+.42*Math.cos(28*t),145+12*t])
const original=structuredClone(source)
for(const added of [0,.1,1,5,10,54]) {
  const f=makeFilament(source,[0,0,2],added)
  assert.deepEqual(f,makeFilament(source,[0,0,2],added))
  assert.deepEqual(f.line[0],source[0])
  assert.deepEqual(f.line.at(-1),source.at(-1))
  if (!added) assert.deepEqual(f.rest,source)
  if (added) assert(f.line.length>source.length)
  assert(f.line.length<=300)
  budget(source,f)
  check(f)
  for(const part of [.5,1]) {
    const item=structuredClone(f), i=Math.floor(part*(item.line.length-1))
    const target=plus(item.line[i],[-.8,1.2,.3])
    assert.equal(item,poseFilament(item,i,target))
    const staticError=distance(item.line[i],target)
    assert(staticError<.001)
    check(item)
    // Start the live grip from the untouched state as well.
    const moving=structuredClone(f)
    for (let j=0;j<180;j++) {
      stepFilament(moving,head,9.81,{index:i,target})
      check(moving)
    }
    const holdError=distance(moving.line[i],target), heldSpeed=speed(moving)
    assert(holdError<.001)
    assert(heldSpeed<.01)
    for (let j=0;j<150;j++) stepFilament(moving,head,0)
    check(moving)
    const releaseError=deviation(moving)
    assert(releaseError<.001)
    assert.deepEqual(moving.rest,f.rest)
    evidence.grips.push({added,part,staticError,holdError,heldSpeed,releaseError})
  }
}
assert.deepEqual(source,original)

// Reproduce the near-taut hold which used to alternate between two shapes.
// Run --stress to sweep one hundred seeded holds and subsequent releases.
const swept=sample(64,t=>[12*t+.48*Math.sin(28*t),2*t+.42*Math.cos(28*t),145+12*t])
{
  const f=makeFilament(swept,[0,0,1],3.6627329103648663)
  const grip={index:45,target:[10.669694834254518,-1.6672303796264287,154.47268034145236]}
  for (let i=0;i<120;i++) stepFilament(f,head,9.81,grip)
  check(f)
  assert(speed(f)<.001)
  evidence.tautSpeedMmSecond=speed(f)
}
if(process.argv.includes('--stress')) {
  let seed=396120
  const R=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const stress=evidence.stress={seed,cases:100,worstSettledSpeed:0,worstReleaseError:0}
  for(let i=0;i<stress.cases;i++){
    const extra=i%5 ? R()*12 : 54
    const f=makeFilament(swept,[0,0,1],extra,i%2?filamentFlexure.illustrative:filamentFlexure.switchHair)
    const index=Math.min(f.line.length-1,Math.floor((f.line.length-1)*(.25+R()*.8)))
    const target=f.rest[index].map(x=>x+10*(R()-.5))
    for(let j=0;j<360;j++) stepFilament(f,head,9.81,{index,target})
    check(f)
    stress.worstSettledSpeed=Math.max(speed(f),stress.worstSettledSpeed)
    for(let j=0;j<180;j++) stepFilament(f,head,0)
    check(f)
    stress.worstReleaseError=Math.max(deviation(f),stress.worstReleaseError)
  }
  assert(stress.worstSettledSpeed<.1)
  assert(stress.worstReleaseError<.001)
}

// The initial local tangent approximation must not silently discard length.
const under=[[0,0,100],[0,0,99],[1,0,98],[3,0,101]]
const lifted=makeFilament(under,[0,0,1],2)
check(lifted)
budget(under,lifted)
const line=sample(80,t=>[20*t,0,120])
const extended=makeFilament(line,[0,0,1])
poseFilament(extended,80,[13,0,120])
assert(distance(extended.line.at(-1),[13,0,120])<.001)
poseFilament(extended,80,[950,0,-550])
assert(distance(extended.line.at(-1),line.at(-1))<.001)
check(extended)

// A positive rotation about Y turns world down into local +X. Resetting
// orientation clears momentum but preserves every editable local point.
const upright=sample(64,t=>[0,0,145+20*t])
const inertial=makeFilament(upright,[0,0,1])
stepFilament(inertial,head,0)
stepFilament(inertial,{...head,position:[2,0,0]},0)
assert(inertial.line.at(-1)[0]<-.1)
const copy=structuredClone(inertial.line)
resetFilament(inertial,tilted)
assert.deepEqual(inertial.line,copy)
assert.equal(speed(inertial),0)
for (let i=0;i<100;i++) stepFilament(inertial,tilted,0)
assert(deviation(inertial)<1e-7)
for (let i=0;i<100;i++) stepFilament(inertial,tilted,9.81)
assert(inertial.line.at(-1)[0]>.1)
check(inertial)
const rotated=resetFilament(makeFilament(upright,[0,0,1]),head)
stepFilament(rotated,{position:head.position,quaternion:[0,Math.sin(.03),0,Math.cos(.03)]},0)
assert(rotated.line.at(-1)[0]<-.1)
check(rotated)

// A hair initially translating with its pin through still world air sees
// a backward load. At this step it must match a stationary hair subject
// to the equivalent uniform acceleration, in a rotated reference frame.
evidence.airDrag=[]
for (const [material,K] of Object.entries(filamentFlexure)) {
  const dt=1/90,U=90
  const travelling=resetFilament(makeFilament(upright,[0,0,1],0,K),head)
  for (const v of travelling.velocity.slice(1)) v[0]=U
  stepFilament(travelling,{...head,position:[U*dt,0,0]},0)
  const frame={position:[0,0,0],quaternion:[0,-Math.SQRT1_2,0,Math.SQRT1_2]}
  const fixed=resetFilament(makeFilament(upright,[0,0,1],0,K),frame)
  const {drag,relaxation}=filamentResponse[material]
  stepFilament(fixed,frame,U*drag/1000)
  check(travelling)
  check(fixed)
  const maximumDifference=Math.max(...fixed.line.map((x,i)=>distance(x,travelling.line[i])))
  const lag=-travelling.line.at(-1)[0]
  assert(lag>1e-5)
  assert(maximumDifference<1e-8)
  evidence.airDrag.push({material,drag,relaxation,U,lag,maximumDifference})
}

// Edge-versus-edge verification independent of the solver's supporting
// planes. Check both taper directions and the equal-radius case through a
// deliberately intersecting initial condition and the subsequent settling.
for (const radii of [[1,1],[.5,2],[2,.5]]) {
  const points=sample(64,t=>[16*t,0,100+6*t])
  const f=makeFilament(points,[0,0,1],0,undefined,.084)
  const obstacle={id:'neighbour',line:[[8,-4,102],[8,4,102]],radii,L:8}
  const snapshot=structuredClone(obstacle)
  const gap=()=>clearance([{id:'hair',line:f.line,r:f.diameterMm/2,L:arc(points)},obstacle]).gap
  const initial=gap()
  assert(initial<0)
  poseFilament(f,64,f.line.at(-1),[obstacle])
  let minimum=gap()
  for (let i=0;i<120;i++) {
    stepFilament(f,head,9.81,null,1/90,[obstacle])
    check(f)
    minimum=Math.min(minimum,gap())
  }
  assert(minimum>=-1e-8)
  assert(speed(f)<.001)
  assert.deepEqual(obstacle,snapshot)
  evidence.contact.push({radii,initial,minimum,settled:gap(),speed:speed(f)})
}
// A collapsed centre segment is its larger endpoint ball.
const sphere={id:'ball',line:[[8,0,102],[8,0,102]],radii:[.1,1],L:0}
const round=makeFilament(sample(64,t=>[16*t,0,100+6*t]),[0,0,1])
poseFilament(round,64,round.line.at(-1),[sphere])
assert(clearance([{id:'hair',line:round.line,L:arc(round.rest),r:.037},sphere]).gap>=-1e-8)
check(round)

// Take actual ribbon centreline and normal samples generated by the groom
// on the two designated crown cells. The guide used here is a controlled
// straight fixture, not a claim concerning any particular saved scene.
for(const id of ['L01.06','R01.06']) {
  const s={patch:true,width:1,depth:1,growth:10,finish:.6,frizz:.35,texture:.65,
    part:.3,curl:.72,projection:.6,arealRoots:true,fibreDensity:150}
  const h={...slots.find(x=>x.id===id),row:0,L:151,r:4}
  const curve=new CatmullRomCurve3([0,.5,1].map(t=>new V(...h.p).addScaledVector(new V(...h.n),h.L*t)))
  let seed=h.seed
  const R=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const g=rootedFibres(h,s,curve,R)
  const {hairs,N,follicles,diameters}=g.userData,p=g.attributes.position.array
  let maxReturnError=0,active=0
  for(let j=0;j<hairs;j++) {
    const points=Array.from({length:N+1},(_,i)=>Array.from(p.slice(6*(j*(N+1)+i),6*(j*(N+1)+i)+3)))
    const normal=Array.from(follicles.slice(3*j,3*j+3))
    const f=makeFilament(points,normal,j%2?0:54,undefined,diameters[j])
    assert.deepEqual(f.line[0],points[0])
    assert.equal(f.diameterMm,diameters[j])
    budget(points,f)
    check(f)
    if (j%79===0) {
      const middle=Math.floor(f.line.length/2)
      poseFilament(f,middle,plus(f.line[middle],[.4,1,.3]))
      for(let i=0;i<130;i++) stepFilament(f,head,0)
      check(f)
      maxReturnError=Math.max(maxReturnError,deviation(f))
      active++
    }
  }
  assert(maxReturnError<.001)
  evidence.groom.push({id,constructed:hairs,active,maxReturnError})
  g.dispose()
}

// Store mid-motion, restore without hidden solver history, and resume.
function motion(f,start) {
  for(let i=start;i<start+40;i++) {
    const a=.08*Math.sin(.14*i)
    const moving={position:[3*Math.sin(.11*i),.2*i,0],quaternion:[Math.sin(a),0,0,Math.cos(a)]}
    const grip=i%27<9?{index:18,target:plus(f.rest[18],[2,1,0])}:null
    stepFilament(f,moving,9.81,grip,1/120)
    check(f)
  }
}
const trial=makeFilament(source,[0,0,1],4,filamentFlexure.switchHair)
motion(trial,0)
const restored=JSON.parse(JSON.stringify(trial))
motion(trial,40)
motion(restored,40)
assert.deepEqual(restored,trial)
evidence.replay={frames:80,saveAt:40,identical:true}

// Reject malformed state and ignore impossible external commands.
for (const bad of [null,{},1,[],{line:[]}]) assert.equal(validateFilament(bad),false)
for (const mutate of [
  f=>f.rest.pop(),f=>f.line.pop(),f=>f.lengths.pop(),f=>f.velocity.pop(),
  f=>f.diameterMm=-1,f=>f.effectiveFlexure=null,f=>f.looseMm=-1,f=>f.normal.fill(0),
  f=>f.line[0][0]+=.01,f=>f.line[1][0]='0',f=>f.velocity[0][2]=1,
  f=>f.velocity[1][1]=3000,f=>f.rest[1]=null,f=>f.frame.quaternion.fill(0),
  f=>f.frame.position[0]=Infinity,f=>f.lengths[0]=NaN
]) {
  const broken=structuredClone(trial)
  mutate(broken)
  assert.equal(validateFilament(broken),false)
}
assert.throws(()=>makeFilament(source,[0,0,0]))
assert.throws(()=>makeFilament(source,[0,0,1],-1))
assert.throws(()=>makeFilament([[0,0,0],[0,0,0]],[0,0,1]))
poseFilament(trial,0,[1,2,3])
poseFilament(trial,3,[0,NaN,2])
stepFilament(trial,head,NaN)
stepFilament(trial,head,9.81,null,-.005)
assert.deepEqual(restored,trial)
console.log(JSON.stringify(evidence,null,2))
