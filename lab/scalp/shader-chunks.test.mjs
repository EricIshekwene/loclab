// Shared shader functions, checked through their JavaScript copy. Run: node lab/scalp/shader-chunks.test.mjs
// The copy and the shader itself are compared on the graphics card by: node lab/scalp/preview.mjs --check
import assert from 'node:assert/strict'
import {limits,shiftUniforms,scalpCoordinates,scalpMovement,scalpOpening,noiseFunctions,scalpUV,scalpShiftAt,scalpBentAt} from './shader-chunks.js'
import {surface} from '../grid.js'
const {sin,cos,hypot,abs,max}=Math
let worst=0
const near=(a,b,eps,what)=>{assert.ok(abs(a-b)<=eps,`${what}: ${a} is not within ${eps} of ${b}`);worst=max(worst,abs(a-b)/eps)}
const grid=(u0,v0,du,dv,nu,nv,fill)=>{const data=new Float32Array(4*nu*nv);for(let j=0;j<nv;j++)for(let i=0;i<nu;i++)data.set(fill(u0+i*du,v0+j*dv),4*(j*nu+i));return {u0,v0,du,dv,nu,nv,data}}

// 1. Scalp coordinates undo the surface of lab/grid.js.
for(const [u,v] of [[0,0],[-.7,.4],[1.1,-.9],[.3,2.05]]){const p=surface(u,v),[a,b]=scalpUV(p.x,p.y,p.z);near(a,u,1e-9,'u');near(b,v,1e-9,'v')}

// 2. A straight-line field comes back exactly between the points, on both grids.
const plane=(u,v)=>[1+2*u-v,.5*u,3*v,.1*u+.2*v],wide=grid(-1.34,-1.12,.04,.04,68,84,plane),fine=grid(-.3,-.2,.015,.015,41,41,plane)
for(const levels of [[wide],[wide,fine]])for(const [u,v] of [[.011,.017],[-.29,-.19],[-1.0,1.5],[.299,.1]]){const out=scalpShiftAt(levels,u,v);plane(u,v).slice(0,3).forEach((x,k)=>near(out[k],x,2e-6,'movement'))}
// The fourth number is a stretch in the fine window only. In the wide grid it is the distance from the middle of the head.
near(scalpShiftAt([wide],.011,.017)[3],0,1e-12,'no stretch in the wide grid');near(scalpShiftAt([wide,fine],.011,.017)[3],plane(.011,.017)[3],2e-6,'stretch in the window')

// 3. Outside the grid the movement ends at 0.20 rad, without a jump at the edge.
const one=grid(-1,-1,.05,.05,41,41,()=>[1,0,0,0])
near(scalpShiftAt([one],1.0001,0)[0],1,1e-4,'edge');near(scalpShiftAt([one],1.1,0)[0],.5,1e-6,'half way');near(scalpShiftAt([one],1.2,0)[0],0,1e-6,'end');near(scalpShiftAt([one],0,1.5)[0],0,1e-12,'far')
assert.deepEqual(scalpShiftAt([],0,0),[0,0,0,0])

// 4. The fine window replaces the wide grid inside and fades at its rim without a jump.
const two=grid(-.3,-.3,.02,.02,31,31,()=>[2,0,0,0])
near(scalpShiftAt([one,two],0,0)[0],2,1e-6,'window');near(scalpShiftAt([one,two],-.2999,0)[0],1,1e-3,'rim');near(scalpShiftAt([one,two],-.28,0)[0],1.5,1e-6,'middle of the rim')

// 5. Bent normals against exact answers on a ball of 90 mm: blowing it up changes nothing, a straight
//    stretch and shear A turns the normal to inverse-transpose(A) n.
const r=90,point=(u,v)=>[r*sin(u),8+r*sin(v)*cos(u),53+r*cos(v)*cos(u)],unit=(u,v)=>[sin(u),sin(v)*cos(u),cos(v)*cos(u)]
const grow=grid(-1,-1,.02,.02,101,101,(u,v)=>[...unit(u,v).map(x=>4*x),0]),shear=grid(-1,-1,.02,.02,101,101,(u,v)=>{const [x,,z]=unit(u,v);return [.2*r*z,0,.1*r*x,0]})
let turn=0
for(const [u,v] of [[.1,.2],[-.5,.6],[.4,-.7]]){
 const n=unit(u,v);scalpBentAt([grow],n,point(u,v)).forEach((x,k)=>near(x,n[k],2e-4,'blown-up ball'))
 // A = [[1,0,.2],[0,1,0],[.1,0,1]]; its inverse-transpose is [[1,0,-.1],[0,.98,0],[-.2,0,1]]/.98
 const m=[n[0]-.1*n[2],.98*n[1],n[2]-.2*n[0]],s=hypot(...m);scalpBentAt([shear],n,point(u,v)).forEach((x,k)=>near(x,m[k]/s,3e-4,'sheared ball'))
 turn=max(turn,Math.acos(n[0]*m[0]/s+n[1]*m[1]/s+n[2]*m[2]/s))
}
assert.ok(turn>.05,'the shear must really turn the normal')
const away=[-1,0,0];assert.equal(scalpBentAt([shear],away,point(.6,0)),away)

// 6. The text holds the names other files rely on.
for(const name of shiftUniforms)assert.ok(scalpMovement.includes(name+';'),name)
assert.match(scalpCoordinates,/vec2 scalpUV\(vec3 p\)/);assert.match(scalpMovement,/vec3 scalpShift\(vec2 uv\)/);assert.match(scalpOpening,/bool scalpOpened\(vec2 uv\)/);assert.match(noiseFunctions,/float valueNoise\(vec3 p\)/)
for(const l of limits){for(const key of ['id','where','what','why','effect','evidence'])assert.ok(l[key],l.id+' lacks '+key);assert.match(l.evidence,/^(measured|derived|assumption)$/)}
console.log(`shader-chunks: coordinates, movement, window blend and bent normals correct (largest error ${(100*worst).toFixed(0)} % of its allowance)`)
