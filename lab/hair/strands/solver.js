// The strand solver for Node and the browser. The work is done by strands.wasm
// (source: strands.c); this file only fills its arrays and reads them.
//
//   const {open} = await strandSolver()
//   const s = open({hairs: [{length: 10, nodes: 41, curvature: [.9, 0], twist: .3}], gravity: [0, 0, -9810]})
//   s.hold(0); s.hold(1); s.holdSpin(0)         // the root is held
//   s.advance(.1, 1e-3); s.x                    // positions, x y z of every node [mm]
//
// Units: mm, N, s, MPa, g/cm3. Node 0 of a hair is its root end: the scales point
// away from it. For long runs the same scene runs natively with threads: see
// `build.mjs` and `nativeRun` in `native.mjs`. Nothing here is a safety limit.
const {PI,hypot}=Math

const arrays=['start','x','v','spin','second','twistNow','edgeLength','halfWidth','halfThickness','natural','material','holdBy','holdSpinBy','load','guide','tools','settings','info','energy','reaction','tension','links','hairOf','aim']
const stride={x:3,v:3,second:3,natural:3,load:3,aim:3,reaction:4,material:6}
const whole=new Set(['start','holdBy','holdSpinBy','hairOf'])
const settingAt={gravity:0,inertia:3,drag:4,newtonSteps:5,newtonTolerance:6,rounds:7,tolerance:8,sweeps:9,moveLimit:10,margin:11,pushOut:12,sliding:13,lightLoad:14,adhesion:15,selfSkip:16,overRelax:17,contacts:18,spinRub:19,wrap:20,brake:23}
const infoAt={time:0,step:1,steps:2,rejected:3,newtonSteps:4,rounds:5,left:6,contacts:7,pairs:8,colours:9,gap:10,move:11,lists:12,softened:13,unsettled:14,closest:16,braked:17,again:18}
const energyAt={motion:0,stretch:1,bend:2,twist:3,height:4,guide:5,work:6,rub:7,drag:8,load:9}
const kinds={mover:0,plane:1,cylinder:2,sphere:3,capsule:4}
const toolAt={kind:0,from:1,to:4,normal:4,radius:7,friction:8,scales:9,velocity:10,turn:13,centre:16,swing:19,frequency:22,phase:23,force:24,torque:27,through:39}
const toolSize=40

/** What a hair is made of when nothing else is given, and how two hairs rub.
 * @returns {object} {young, shear, density, halfWidth, halfThickness, friction, scales}: stiffness against stretch and shear [MPa], density [g/cm3], half axes [mm], middle friction, effect of the scales [ratio]
 * @equation friction middle = 0.18 (1 + 2.1)/2 = 0.279, scales = (2.1 - 1)/(2.1 + 1) = 0.355; against = middle (1 + scales), with = middle (1 - scales)
 * @source 02-COI (section 98 x 58 um, PLAN 3.2); 03-FRI-030, 035 (0.18), 03-FRI-047 (2.1); 11-R90 (4 GPa, assumed there)
 * @limits strands-fibre: shear stiffness 1.0 GPa and density 1.3 g/cm3 are assumptions of this file; friction was never measured on 4C hair
 */
export const usualHair={young:4000,shear:1000,density:1.3,halfWidth:.049,halfThickness:.029,friction:.279,scales:.355}

/** What water does to the friction of hair.
 * @param {object} hair - {friction, scales} dry [ratio]
 * @returns {object} {friction, scales} wet [ratio]
 * @equation friction x 1.45; against/with ratio x 1.2: scales = (r - 1)/(r + 1), r = 1.2 (1 + s)/(1 - s)
 * @source 03-FRI-031, 034 (1.45); 03-FRI-046 (1.2, wool)
 * @limits strands-wet: the wider scale effect was measured on wool only
 */
export function wetFriction({friction,scales}){const r=1.2*(1+scales)/(1-scales);return {friction:1.45*friction,scales:(r-1)/(r+1)}}

/** Numbers for the friction of a hair from its values with and against the scales.
 * @param {number} along - friction when something moves from root to tip [ratio]
 * @param {number} against - friction the other way [ratio]
 * @returns {object} {friction, scales} [ratio]
 * @equation friction = (along + against)/2, scales = (against - along)/(against + along)
 * @source definition of the directional effect, 03-FRI-047
 * @limits none
 */
export const scaleFriction=(along,against)=>({friction:(along+against)/2,scales:(against-along)/(against+along)})

/** Radius and rise per turn of a coil with even curvature and twist.
 * @param {number} curvature - natural curvature [1/mm]
 * @param {number} twist - natural twist [rad/mm]
 * @returns {object} {radius, pitch} [mm]
 * @equation radius = k/(k^2 + t^2), pitch = 2 pi t/(k^2 + t^2)
 * @source geometry of the helix, 11-R12
 * @limits none
 */
export const coilOf=(curvature,twist)=>{const w=curvature*curvature+twist*twist;return {radius:curvature/w,pitch:2*PI*twist/w}}

/** Stiffness of one hair from its section.
 * @param {object} hair - {young, shear, halfWidth, halfThickness} [MPa, MPa, mm, mm]
 * @returns {object} {stretch, bendWide, bendThin, twist}: EA [N], EI in the plane of the wide axis, EI in the plane of the thin axis, GJ [N mm2]
 * @equation EA = E pi a b; EI = E pi/4 a^3 b and E pi/4 a b^3; GJ = G pi a^3 b^3/(a^2 + b^2)
 * @source beam theory of an ellipse
 * @limits strands-solid: the hair is taken as one even material
 */
export function stiffnessOf({young,shear,halfWidth:a,halfThickness:b=a}){
 return {stretch:young*PI*a*b,bendWide:young*PI/4*a**3*b,bendThin:young*PI/4*a*b**3,twist:shear*PI*a**3*b**3/(a*a+b*b)}
}

/** Known gaps between this solver and real hair.
 * @returns {object} name: sentence
 * @equation none
 * @source this file, strands.c and README.md
 * @limits none
 */
export const limits={
 'strands-fibre':'Shear stiffness 1.0 GPa and density 1.3 g/cm3 are assumptions; friction was measured on straight or wavy hair, never on 4C hair.',
 'strands-wet':'Water changes friction, and only that. Swelling, softening and the lost set must be given by the caller through the material and natural shape.',
 'strands-solid':'One even material per hair, elastic without end: no flow, no break, no memory. The caller must watch the tension.',
 'strands-section':'The distance of two hairs uses the half width of each ellipse towards the other. Exact for crossed hairs, near for hairs side by side.',
 'strands-lever':'Friction acts on the surface for the turn about the hair axis. The small bending moment of friction along the hair (force x half width) is left out.',
 'strands-blend':'How friction changes between with, across and against the scales is a cosine; only the ends were measured.',
 'strands-time':'Implicit Euler: motion loses energy to the step size. Swinging hair needs short steps, slow rubbing does not.',
 'strands-slow':'In the slow mode the mass is small and a drag holds the hair back. Speeds of snapping hairs then mean nothing; forces at rest do.',
 'strands-brake':'With `brake` a place that jumps is slowed down by a drag of its own. The shape at rest is the same, the way to it and the heat are not. Leave it off where the work of a tool counts.',
 'strands-loop':'The loop between hairs and contacts can stop at its round limit before all agree; state().unsettled counts this. Hairs that snap may overlap for a few steps, but never pass each other.',
 'strands-knot':'The pull of a tight knot with friction comes out 1.6 to 1.9 times the published formula (README.md, "What is open"). Do not use it until that is settled.',
 'strands-adhesion':'Sticking force is one number per touching place, not per length, and ends when the gap passes 5 % of the hair width.'
}

/** Opens the solver. The compiled module is kept, every scene gets its own memory.
 * @param {BufferSource|WebAssembly.Module} [source] - strands.wasm, if it is already in memory [none]
 * @returns {Promise<object>} {open, reopen, module}: functions that make a scene from a description or from saved bytes
 * @equation none
 * @source WebAssembly standard
 * @limits one thread; up to 4 GB of memory for a scene
 */
export async function strandSolver(source){
 let module=source instanceof WebAssembly.Module?source:null
 if(!module){
  let bytes=source;const url=new URL('./strands.wasm',import.meta.url)
  if(!bytes)bytes=url.protocol==='file:'?await (await import(/* @vite-ignore */'node:fs/promises')).readFile(url):await (await fetch(url)).arrayBuffer()
  module=await WebAssembly.compile(bytes)
 }
 const start=()=>new WebAssembly.Instance(module,{}).exports
 return {module,open:scene=>new Strands(start(),scene),reopen:bytes=>new Strands(start(),null,bytes)}
}

const spreadOut=(value,count,at)=>typeof value==='number'?value:value[at<count?at:count-1]

/** One scene: hairs, tools and time. Made by `strandSolver().open(scene)`.
 * scene.hairs: list of {points | length + nodes + from + along, second, natural: 'curl' | 'as given', curvature [k1, k2] [1/mm], twist [rad/mm] (numbers or one per node), and the fields of `usualHair`}.
 * scene.tools: list of {kind: plane | cylinder | sphere | capsule | mover, from, to, normal, radius, friction, scales, velocity, turn, centre, swing, frequency, phase, through}. `through` = number of the one hair that this tool does not touch.
 * All other fields are settings by name, see README.md.
 */
export class Strands{
 #e;#h;#views={};#memory
 /** @param {object} exports - functions of the module @param {object|null} scene - description @param {Uint8Array} [saved] - bytes of `save()` */
 constructor(exports,scene,saved){
  this.#e=exports
  if(saved){
   const at=exports.ss_room(saved.byteLength+64);new Uint8Array(exports.memory.buffer).set(saved,at);this.#h=exports.ss_unpack(at,1);exports.ss_drop(at)
   if(!this.#h)throw new Error('This is no saved strand scene')
  }else this.#build(scene)
 }
 #build({hairs,tools=[],...settings}){
  if(!hairs?.length)throw new Error('A scene needs at least one hair')
  const counts=hairs.map(h=>h.points?(typeof h.points[0]==='number'?h.points.length/3:h.points.length):h.nodes),e=this.#e
  counts.forEach((n,k)=>{if(!Number.isInteger(n)||n<3)throw new Error(`Hair ${k} needs at least 3 nodes`)})
  const at=e.ss_room(4*counts.length);new Int32Array(e.memory.buffer).set(counts,at/4)
  this.#h=e.ss_create(counts.length,at,tools.length,1)
  const {x,second,natural,material,halfWidth,halfThickness,start}=this
  let shape=0
  hairs.forEach((given,k)=>{
   const h={...usualHair,...given},n=counts[k],o=start[k];if(given.halfWidth!==undefined&&given.halfThickness===undefined)h.halfThickness=h.halfWidth
   const mode=h.natural??(h.curvature||h.twist?'curl':'straight');shape|=mode==='as given'?2:h.points?0:1
   if(h.points)for(let i=0;i<n;i++)for(let c=0;c<3;c++)x[3*(o+i)+c]=typeof h.points[0]==='number'?h.points[3*i+c]:h.points[i][c]
   else{const from=h.from??[0,0,0],along=h.along??[0,0,1],l=hypot(...along),d=h.length/(n-1);for(let i=0;i<n;i++)for(let c=0;c<3;c++)x[3*(o+i)+c]=from[c]+along[c]/l*d*i}
   const first=h.second??[1,0,0]
   for(let i=0;i<n;i++){
    for(let c=0;c<3;c++)second[3*(o+i)+c]=first[c]
    halfWidth[o+i]=spreadOut(h.halfWidth,n,i);halfThickness[o+i]=spreadOut(h.halfThickness,n,i)
    if(mode==='curl'){const [k1,k2]=h.curvature??[0,0];natural[3*(o+i)]=spreadOut(k1,n,i);natural[3*(o+i)+1]=spreadOut(k2,n,i);natural[3*(o+i)+2]=spreadOut(h.twist??0,n,i)}
   }
   for(const [c,v] of [h.young,h.shear,h.density,h.friction,h.scales].entries())if(!(v>=0)||!Number.isFinite(v))throw new Error(`Hair ${k}: material number ${c} is not usable`)
   material.set([h.young,h.shear,h.density,h.friction,h.scales,0],6*k)
  })
  for(let i=0;i<x.length;i++)if(!Number.isFinite(x[i]))throw new Error('A position is not a number')
  if(shape===3)throw new Error('Give either points or a length to all hairs of a scene, and one kind of natural shape')
  tools.forEach((t,k)=>this.tool(k,t));for(const [name,value] of Object.entries(settings))this.set(name,value)
  e.ss_ready(this.#h,shape,1)
 }
 /** Live array of the scene by name; read it again after any call, the memory may have moved. */
 viewOf(name){
  const buffer=this.#e.memory.buffer;if(buffer!==this.#memory){this.#views={};this.#memory=buffer}
  const known=this.#views[name];if(known&&name!=='links')return known
  const at=this.#e.ss_array(this.#h,arrays.indexOf(name)),nodes=this.nodes
  const size=name==='start'?this.hairs+1:name==='material'?6*this.hairs:name==='tools'?toolSize*this.toolCount:['settings','info','energy'].includes(name)?32:name==='links'?0:(stride[name]??1)*nodes
  return this.#views[name]=new (whole.has(name)?Int32Array:Float64Array)(buffer,at,size)
 }
 get hairs(){return new Int32Array(this.#e.memory.buffer,this.#h,3)[0]}
 get nodes(){return new Int32Array(this.#e.memory.buffer,this.#h,3)[1]}
 get toolCount(){return new Int32Array(this.#e.memory.buffer,this.#h,3)[2]}
 /** Changes a setting by name (README.md, "Settings"). */
 set(name,value){
  if(!(name in settingAt))throw new Error(`Unknown setting ${name}`)
  const list=name==='gravity'||name==='wrap'?value:[+value];if([...list].some(v=>!Number.isFinite(v)))throw new Error(`Setting ${name} is not a number`)
  if(name==='wrap'){let longest=0;for(const l of this.edgeLength)longest=Math.max(longest,l);if(list.length<2||list.length>3||list.some(w=>w<0||w>0&&w<6*longest))throw new Error('wrap needs two or three widths in mm, each 0 (open) or at least six times the longest edge')}
  this.settings.set(list,settingAt[name]);return this
 }
 /** Reads tool k, or changes the fields that are given. */
 tool(k,change){
  const T=this.tools,o=toolSize*k
  if(change){
   for(const [name,value] of Object.entries(change)){
    if(!(name in toolAt))throw new Error(`Unknown tool field ${name}`)
    if(name==='kind'){if(!(value in kinds))throw new Error(`Unknown kind of tool ${value}`);T[o]=kinds[value]}
    else if(name==='through')T[o+toolAt.through]=value===null?0:value+1
    else{const list=typeof value==='number'?[value]:value;if([...list].some(v=>!Number.isFinite(v)))throw new Error(`Tool field ${name} is not a number`);T.set(list,o+toolAt[name])}
   }
   if(change.normal){const l=hypot(...change.normal);T.set(change.normal.map(v=>v/l),o+4)}
   if(change.from&&!change.centre)T.set(change.from,o+16)
  }
  const three=i=>Array.from(T.subarray(o+i,o+i+3))
  return {kind:Object.keys(kinds)[T[o]],from:three(1),to:three(4),radius:T[o+7],velocity:three(10),centre:three(16),force:three(24),torque:three(27)}
 }
 /** Holds a node: by nothing that moves (default), by tool k, or lets it go (null). */
 hold(node,by=-2){this.holdBy[node]=by===null?-1:by;return this}
 /** Holds the turn of an edge about its own axis, as `hold`. */
 holdSpin(edge,by=-2){this.holdSpinBy[edge]=by===null?-1:by;return this}
 /** Tells the solver that lengths, sections, natural curls or stiffness were changed. */
 refresh(){this.#e.ss_material(this.#h);return this}
 /** One step. False when it moved something too far and was taken back. */
 step(dt){return this.#e.ss_step(this.#h,dt)===1}
 /** Runs for `seconds` with steps of at most dt. Throws when the steps become too short to get on. */
 advance(seconds,dt){const done=this.#e.ss_advance(this.#h,seconds,dt);if(done<seconds*(1-1e-6))throw new Error(`The strand solver stopped after ${done} of ${seconds} s: something moves too fast for any step, or starts inside a tool or another hair`);return this}
 /** Energies, work and heat [N mm]: motion, stretch, bend, twist, height, guide, work, rub, drag, load, and `stored` = sum of the first six. */
 energies(){this.#e.ss_measure(this.#h);const E=this.energy,o={};for(const k in energyAt)o[k]=E[energyAt[k]];o.stored=E[0]+E[1]+E[2]+E[3]+E[4]+E[5];return o}
 /** Mass [t], middle [mm], momentum [N s] and turning momentum about 0 [N mm s]. */
 momentum(){this.#e.ss_measure(this.#h);const I=this.info;return {mass:I[29],middle:Array.from(I.subarray(26,29)),momentum:Array.from(I.subarray(20,23)),turning:Array.from(I.subarray(23,26))}}
 /** Counters and state of the last step. */
 state(){const I=this.info,o={};for(const k in infoAt)o[k]=I[infoAt[k]];return o}
 /** Force of the holder on a held node [N], and its turning moment about the edge [N mm]. */
 pull(node){return {force:Array.from(this.reaction.subarray(4*node,4*node+3)),moment:this.reaction[4*node+3]}}
 /** Turns by which nodes i0..i1 wind round nodes j0..j1 (Gauss integral, 11-R55); `far` moves the second stretch by [x, y] first, for patches whose borders wrap round. */
 winding(i0,i1,j0,j1,[x,y]=[0,0]){return this.#e.ss_winding(this.#h,i0,i1,j0,j1,x,y)}
 /** Places where two hairs touch, joined to stretches: {a, b, fromA, toA, fromB, toB, turns, contacts, force, gap, linked}. `linked` = more than half a turn (11-R55). */
 linksNow(reach=1){
  const n=this.#e.ss_links(this.#h,reach),at=n?this.#e.ss_array(this.#h,arrays.indexOf('links')):0,L=new Float64Array(this.#e.memory.buffer,at,10*n),list=[]
  for(let k=0;k<n;k++){const [a,b,fromA,toA,fromB,toB,turns,contacts,force,gap]=L.subarray(10*k,10*k+10);list.push({a,b,fromA,toA,fromB,toB,turns,contacts,force,gap,linked:Math.abs(turns)>.5})}
  return list
 }
 /** Every touching place with force: {edge, other, place, otherPlace, normal, push, rub, sticks}. `other` below 0 is tool -1 - other. */
 contactsNow(){
  const n=this.#e.ss_contacts(this.#h,0,0),at=this.#e.ss_room(80*n+64);this.#e.ss_contacts(this.#h,at,n);const L=new Float64Array(this.#e.memory.buffer,at,10*n).slice(),list=[];this.#e.ss_drop(at)
  for(let k=0;k<n;k++){const o=L.subarray(10*k,10*k+10);list.push({edge:o[0],other:o[1],place:o[2],otherPlace:o[3],normal:[o[4],o[5],o[6]],push:o[7],rub:o[8],sticks:o[9]===1})}
  return list
 }
 /** The whole scene as bytes: for `reopen`, for files and for the native program. */
 save(){const n=this.#e.ss_pack(this.#h,0),at=this.#e.ss_room(n+64);this.#e.ss_pack(this.#h,at);const bytes=new Uint8Array(this.#e.memory.buffer,at,n).slice();this.#e.ss_drop(at);return bytes}
 /** Compares force and stiffness of a hair with differences of its energy: worst relative errors. */
 check(hair=0,step=1e-6){const at=this.#e.ss_room(16);this.#e.ss_check(this.#h,hair,step,at);const [force,stiffness]=new Float64Array(this.#e.memory.buffer,at,2);this.#e.ss_drop(at);return {force,stiffness}}
}
for(const name of arrays)Object.defineProperty(Strands.prototype,name,{get(){return this.viewOf(name)}})
