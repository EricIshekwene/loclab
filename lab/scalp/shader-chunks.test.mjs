// Shared shader functions, checked through their JavaScript copy. Run: node lab/scalp/shader-chunks.test.mjs
// The copy and the shader itself are compared on the graphics card by: node lab/scalp/preview.mjs --check
import assert from 'node:assert/strict'
import {limits,shiftUniforms,scalpCoordinates,scalpMovement,scalpOpening,noiseFunctions,scalpUV,scalpShiftAt,scalpBentAt} from './shader-chunks.js'
import {chartAbout,crown,directionAt,spotOn,towards} from './chart.js'
import {surface} from '../grid.js'
const {sin,cos,hypot,abs,max}=Math
let worst=0
const near=(a,b,eps,what)=>{assert.ok(abs(a-b)<=eps,`${what}: ${a} is not within ${eps} of ${b}`);worst=max(worst,abs(a-b)/eps)}
const grid=(frame,half,n,fill)=>{const data=new Float32Array(4*n*n),e=[0,0,0],step=2*half/(n-1);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const p=i*step-half,q=j*step-half;data.set(fill(p,q,directionAt(frame,p,q,e)),4*(j*n+i))}return {frame,half,n,data}}
/** Scalp place of a point on the map of a grid. */
const onMap=(frame,p,q)=>{const [x,y,z]=directionAt(frame,p,q,[0,0,0]);return scalpUV(x,y+8,z+53)}

// 1. Scalp coordinates undo the surface of lab/grid.js.
for(const [u,v] of [[0,0],[-.7,.4],[1.1,-.9],[.3,2.05]]){const p=surface(u,v),[a,b]=scalpUV(p.x,p.y,p.z);near(a,u,1e-9,'u');near(b,v,1e-9,'v')}

// 2. A field that is straight on the map comes back exactly between the points, on both grids, also above the ears, where u runs out.
const plane=(p,q)=>[1+2*p-q,.5*p,3*q,.1*p+.2*q],place=[.5,-.4],wide=grid(crown,1.85,97,plane),fine=grid(chartAbout(...place),.3,41,plane)
for(const [levels,frame,spots] of [[[wide],crown,[[.011,.017],[-.29,-.19],[-1.0,1.5],[1.4142,.03]]],[[wide,fine],fine.frame,[[.011,.017],[-.19,-.19],[.25,.1]]]])for(const [p,q] of spots){
 const out=scalpShiftAt(levels,...onMap(frame,p,q));plane(p,q).slice(0,3).forEach((x,k)=>near(out[k],x,3e-6,'movement'))
}
// The fourth number is a stretch in the fine window only. In the wide grid it is the distance from the middle of the head.
near(scalpShiftAt([wide],.011,.017)[3],0,1e-12,'no stretch in the wide grid');near(scalpShiftAt([wide,fine],...onMap(fine.frame,.011,.017))[3],plane(.011,.017)[3],2e-6,'stretch in the window')

// 3. At the rim of the map of the whole head the movement runs out over two cells. Beyond it nothing moves.
const one=grid(crown,1,41,()=>[1,0,0,0]),cell=.05
near(scalpShiftAt([one],...onMap(crown,.9999,0))[0],0,1e-4,'rim');near(scalpShiftAt([one],...onMap(crown,1-cell,0))[0],.5,1e-6,'half way');near(scalpShiftAt([one],...onMap(crown,1-2*cell,0))[0],1,1e-6,'inside');near(scalpShiftAt([one],...onMap(crown,1.5,0))[0],0,1e-12,'far')
near(scalpShiftAt([one],3.1,0)[0],0,1e-12,'under the chin');assert.deepEqual(scalpShiftAt([],0,0),[0,0,0,0]);assert.deepEqual(scalpShiftAt([null,null],0,0),[0,0,0,0])

// 4. The fine window replaces the wide grid inside and fades at its rim without a jump.
const two=grid(chartAbout(.2,.1),.3,31,()=>[2,0,0,0]),there=(p,q)=>scalpShiftAt([one,two],...onMap(two.frame,p,q))[0]
near(there(0,0),2,1e-6,'window');near(there(-.2999,0),1,1e-3,'rim');near(there(-.28,0),1.5,1e-6,'middle of the rim')

// 5. Bent normals against exact answers on a ball of 90 mm: blowing it up changes nothing, a straight
//    stretch and shear A turns the normal to inverse-transpose(A) n. Also above the ear, where lines of equal u and v run together.
const r=90,point=(u,v)=>[r*sin(u),8+r*sin(v)*cos(u),53+r*cos(v)*cos(u)],unit=towards
const grow=grid(crown,1.6,161,(p,q,e)=>[...e.map(x=>4*x),0]),shear=grid(crown,1.6,161,(p,q,[x,,z])=>[.2*r*z,0,.1*r*x,0])
let turn=0
for(const [u,v] of [[.1,.2],[-.5,.6],[.4,-.7],[1.5707,.3],[-1.57,-.4]]){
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
