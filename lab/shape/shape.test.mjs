// Tests of the head shapes. Run: node --test lab/shape/shape.test.mjs
// Every number that is compared with something says where the something comes from. Lengths in mm.
// The rows of HELD-OUT.md under "Heads" are not computed here. The tape over the head is tried on a sphere only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import data from '../data.js'
import {partition as todayPartition,surface as todaySurface} from '../grid.js'
import {frontEdgeAt,scalpNormal,scalpPoint} from '../scalp/regions.js'
import {readVolume} from '../volume.js'
import {createField} from './field.js'
import {fitHead,fitKit} from './fit.js'
import {arcOver,measure,prepare,shapeNames} from './measure.js'
import {average,drawHead,evenRandom,groupOf,groups,normalOf,presets} from './population.js'
import {accepted,headShape,partition,readTemplate} from './head.js'
import {wideMap} from './template.js'
const {PI,abs,cos,hypot,max,min,sin,sqrt}=Math

const root=new URL('../../',import.meta.url),built=name=>new URL('src/generated/'+name,root)
if(!existsSync(built('scalp.bin')))execFileSync(process.execPath,['lab/assets.mjs'],{cwd:root})
const bytes=name=>{const b=readFileSync(built(name));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}
const template=readTemplate({head:bytes('head.bin'),face:bytes('face.bin'),volume:await readVolume(bytes('scalp.bin'))})
const engine=readFileSync(new URL('sim-engine.js',root),'utf8')
const today=headShape({},template),same=(a,b)=>Object.is(a,b)||(a===0&&b===0)
// Heads used below: every preset, drawn men and women, and far corners of what is accepted.
const corners=[{length:172,breadth:166},{length:226,breadth:140},{circumference:500},{circumference:645},{earToTop:108},{earToTop:153},{backBulge:8},{backBulge:44},{neck:290},{neck:470},
 {hairlineHeight:55,hairlineWidth:110,templeRecession:-15},{hairlineHeight:112,hairlineWidth:150,templeRecession:45},{napeHeight:-45},{napeHeight:0},{shoulder:310,shoulderSlope:40},{shoulder:480,shoulderSlope:10},{earToShoulder:140},{earToShoulder:225}]
const drawn=Array.from({length:200},(_,i)=>drawHead(i+1))
const make=person=>headShape(person,template)
const chance=evenRandom(2026),between=(low,high,n)=>low+(high-low)*chance('test',n)

test('without settings every number is the number of today, bit for bit',()=>{
 for(const head of [{},undefined,{preset:'today'},{length:undefined,sex:null}]){const h=headShape(head,template);assert.equal(h.usual,true);assert.equal(h.key,'today')}
 // Scalp: the function in lab/grid.js and the one of the scalp thread, on the whole map and past its edges.
 let places=0
 for(let j=0;j<=1001;j++)for(let i=0;i<=402;i++){
  const u=-1.34+2.68*i/402,v=-1.12+3.32*j/1001,p=today.surface(u,v),q=scalpPoint(u,v);places++
  assert(same(p[0],q[0])&&same(p[1],q[1])&&same(p[2],q[2]),`${u} ${v}: ${p} is not ${q}`)
  if(i<402&&j<1001){const r=todaySurface(u,v);if(!(same(p[0],r.x)&&same(p[1],r.y)&&same(p[2],r.z)))assert.fail(`${u} ${v}: ${p} is not ${r.toArray()}`)}
 }
 assert(places>400000)
 for(const [u,v] of [[2,0],[-2,3],[0,-3],[0,2.2],[1.34,2.2],[-1.34,-1.12],[.3,.4],[1,1.9]]){assert.deepEqual(today.surface(u,v),scalpPoint(u,v));assert.deepEqual(today.normal(u,v),scalpNormal(u,v));assert.deepEqual(today.normal(u,v,[0,0,0],.05),scalpNormal(u,v,[0,0,0],.05))}
 assert.deepEqual(today.range,{u:[-1.34,1.34],v:[-1.12,2.2]})
 assert.equal(today.shell.columns*today.shell.rows,data.shell.length);assert(data.shell.every((r,i)=>same(r,today.shell.radii[i])))
 // Sections.
 for(const settings of [{count:134,pattern:0},{count:90,pattern:1},{count:200,pattern:2}])assert.deepEqual(partition(settings,today),todayPartition(settings))
 assert.equal(partition({count:134,pattern:0}),data.slots)
 for(let u=-1.3;u<1.31;u+=.1)assert.equal(today.lines.front(u),frontEdgeAt(u))
 // Coarse shell: the list written in sim-engine.js.
 const list=JSON.parse(engine.match(/const shell = new Uint16Array\((\[[\d,\s]+\])\)/)[1]);assert.equal(list.length,3280);assert.deepEqual([...today.ring],list)
 // Mesh and face: the very arrays.
 for(const name of ['positions','normals','uv','index'])assert.equal(today.mesh[name],template[name])
 assert.equal(today.face,template.face);assert.equal(today.body,null);assert.equal(today.scaleAt(10,20,30),1)
})

test('without settings the distance is the one the engine computes, bit for bit',()=>{
 const text=engine.slice(engine.indexOf('function meshSupport('),engine.indexOf('// Return inward intrusion depth')).replace('if(gap>r*1.3)return 0;','if(r===null)return gap;')
 assert(text.includes('r===null'),'meshSupport in sim-engine.js was changed')
 const {d,size,min:lo,step}=template.volume,old=new Function('sdf','floor','sqrt','max',text+';return meshSupport')({d,size,min:lo,step},Math.floor,sqrt,max),shape={width:1,depth:1};let far=0
 for(let n=0;n<200000;n++){
  const p=[between(-100,100,3*n),between(-120,120,3*n+1),between(-160,160,3*n+2)],g=today.gap(...p),o=old(p,null,shape);if(!same(g,o))assert.fail(`${p}: ${g} is not ${o}`);if(g>15)far++
 }
 assert(far>1000)
})

test('warp and unwarp undo each other within 1e-6 mm',()=>{
 let worst=0,n=0;const a=[0,0,0],b=[0,0,0]
 for(const person of [...drawn.slice(0,20),...corners])for(let h=make(person),k=0;k<400;k++){
  const p=[between(-240,240,n++),between(-240,240,n++),between(-400,240,n++)];h.warp(...p,a);h.unwarp(...a,b);worst=max(worst,hypot(p[0]-b[0],p[1]-b[1],p[2]-b[2]));h.unwarp(...p,a);h.warp(...a,b);worst=max(worst,hypot(p[0]-b[0],p[1]-b[1],p[2]-b[2]))
 }
 console.log('  largest way off after there and back:',worst.toExponential(1),'mm');assert(worst<1e-6)
})

test('every measure is met within 0.5 mm on the finished mesh; a line that cannot be reached is listed',()=>{
 let worst=0,which='',heads=0,lines=0,slopes=0;const people=[...Object.keys(presets).flatMap(preset=>['male','female'].map(sex=>({preset,sex}))),...drawn,...corners]
 for(const person of people){
  const h=make(person),m=h.measures,listed=h.missed.map(x=>x.name);heads++
  for(const name of [...shapeNames,'shoulder','earToShoulder'])if(person[name]!==undefined){
   const off=abs(m[name]-person[name]);if(off>worst){worst=off;which=name}
   assert(off<.5,`${name}: wanted ${person[name]}, got ${m[name]}`)}
  for(const name of ['hairlineHeight','hairlineWidth','templeRecession','napeHeight'])if(person[name]!==undefined)assert(abs(m[name]-person[name])<.501||listed.includes(name),name+' is missed and not listed')
  if(person.shoulderSlope!==undefined)assert(abs(m.shoulderSlope-person.shoulderSlope)<1.001||listed.includes('shoulderSlope'))
  if(listed.includes('shoulderSlope'))slopes++
  if(listed.includes('hairlineWidth')||listed.includes('templeRecession'))lines++
  assert(!(person.preset&&listed.length)&&listed.every(n=>['hairlineWidth','templeRecession','shoulderSlope'].includes(n)),JSON.stringify(h.missed))
 }
 console.log(`  ${heads} heads, largest miss of a shape measure ${worst.toFixed(3)} mm (${which}); ${lines} heads with a hairline width or recession that does not fit on them, ${slopes} whose shoulder slope does not go with the shoulder height`);assert(lines<.06*heads&&slopes<.2*heads)
})
test('shoulder point and slope lie on the finished skin',()=>{
 let off=0,slope=0
 for(const person of [...drawn.slice(0,60),...corners]){const h=make(person),[x,y,z]=h.measures.shoulderPoint;off=max(off,abs(h.gap(x,y,z)),abs(h.gap(-x,y,z)));if(person.shoulderSlope)slope=max(slope,abs(h.measures.shoulderSlope-person.shoulderSlope))}
 console.log(`  shoulder point off by ${off.toFixed(3)} mm, slope by up to ${slope.toFixed(1)} degrees`);assert(off<.5)
})
test('near lists of the measuring find the same as a search over the whole mesh',()=>{
 const wide=prepare(template,true),{kit}=fitKit(template);let worst=0
 for(const person of [{},...drawn.slice(0,40),...corners]){const P=make(person).mesh.positions,a=measure(P,kit),b=measure(P,wide);for(const name of shapeNames){worst=max(worst,abs(a[name]-b[name]));assert(abs(a[name]-b[name])<.05,`${name}: ${a[name]} and ${b[name]}`)}}
 console.log('  largest difference',worst.toFixed(4),'mm')
})

test('200 drawn heads and the corners: smooth, no triangle flips, no dents, scalp on the skin',()=>{
 const {positions:P,index:I}=template,count=I.length/3,facing=(P,N,t)=>{
  const [a,b,c]=[3*I[t],3*I[t+1],3*I[t+2]],x=P[b]-P[a],y=P[b+1]-P[a+1],z=P[b+2]-P[a+2],p=P[c]-P[a],q=P[c+1]-P[a+1],r=P[c+2]-P[a+2],nx=y*r-z*q,ny=z*p-x*r,nz=x*q-y*p,mx=N[a]+N[b]+N[c],my=N[a+1]+N[b+1]+N[c+1],mz=N[a+2]+N[b+2]+N[c+2]
  return (nx*mx+ny*my+nz*mz)/(hypot(nx,ny,nz)*hypot(mx,my,mz)||1)}
 // Depth of the scalp below its own outline, in twelve planes through the middle.
 const dent=h=>{let worst=0
  for(let a=0;a<12;a++){const c=cos(a*PI/12),s=sin(a*PI/12),list=[],hull=[]
   for(let k=-24;k<=24;k++){const e=k*.05,u=Math.asin(sin(e)*c),v=Math.atan2(sin(e)*s,cos(e));if(v<h.range.v[0]||v>1.3)continue;const p=h.surface(u,v),r=hypot(p[0],p[1]-8,p[2]-53);list.push([r*sin(e),r*cos(e)])}
   for(const q of list){while(hull.length>1){const A=hull.at(-2),B=hull.at(-1);if((B[0]-A[0])*(q[1]-A[1])-(B[1]-A[1])*(q[0]-A[0])>=0)hull.pop();else break}hull.push(q)}
   for(const q of list){let i=0;while(i<hull.length-2&&hull[i+1][0]<q[0])i++;const A=hull[i],B=hull[i+1];worst=max(worst,abs((B[0]-A[0])*(q[1]-A[1])-(B[1]-A[1])*(q[0]-A[0]))/hypot(B[0]-A[0],B[1]-A[1]))}}
  return worst}
 const usual=new Float64Array(count),plain=dent(today);for(let t=0;t<count;t++)usual[t]=facing(P,template.normals,3*t)
 let flips=0,slope=0,bend=0,least=9,most=0,deepest=0,highest=0,dents=0;const ears=[],near=[0,0,0]
 for(const person of [...drawn,...corners]){
  const h=make(person),{positions,normals}=h.mesh
  for(let t=0;t<count;t++)if(usual[t]>.2&&facing(positions,normals,3*t)<=0)flips++
  // Along rings through all directions: change of the factor per radian, and change of that change.
  for(let a=0;a<12;a++)for(let k=0,before,last;k<=120;k++){const e=k*PI/60,s=h.scaleAt(1e3*sin(e)*cos(a*PI/12),8+1e3*sin(e)*sin(a*PI/12),53+1e3*cos(e));least=min(least,s);most=max(most,s);if(last!==undefined){const now=(s-last)/(PI/60);slope=max(slope,abs(now));if(before!==undefined)bend=max(bend,abs(now-before)/(PI/60));before=now}last=s}
  // Scalp between the lines against the distance of the mesh.
  for(let i=-13;i<=13;i++)for(let j=0;j<=24;j++){const u=i/10,v=h.lines.front(u)+(h.lines.back(u)-h.lines.front(u))*j/24;if(h.lines.nearEar(u,v))continue;h.surface(u,v,near);const g=h.gap(...near);deepest=min(deepest,g);highest=max(highest,g)}
  // Ear: largest against smallest factor over the ear.
  const s=[[-78,18,40],[-80,25,20],[-72,10,-8],[-70,6,18],[-85,30,38]].map(p=>h.scaleAt(...p));ears.push(max(...s)/min(...s)-1);dents=max(dents,dent(h)-plain)
 }
 ears.sort((a,b)=>a-b)
 console.log(`  factor ${least.toFixed(3)} to ${most.toFixed(3)}, steepest ${slope.toFixed(3)} per rad, bend ${bend.toFixed(2)} per rad2, dents ${dents.toFixed(1)} mm deeper than today, scalp ${deepest.toFixed(2)} to ${highest.toFixed(2)} mm off the skin, unevenness over one ear ${(100*ears[ears.length>>1]).toFixed(1)} % in the middle, ${(100*ears.at(-1)).toFixed(1)} % at most, flips ${flips}`)
 assert.equal(flips,0);assert(least>.6&&most<1.5);assert(slope<.8&&bend<3);assert(dents<1.5,'a dent');assert(deepest>-.3&&highest<.3,'the scalp leaves the skin');assert(ears.at(-1)<.2,'an ear is bent')
})

test('the distance: size and direction against the moved mesh',()=>{
 const near=[],farther=[],turn=[];let exact=0;const n=[0,0,0]
 for(const person of [drawn[0],drawn[7],{length:226,breadth:140}]){
  const h=make(person),{positions:P,index:I}=h.mesh
  for(let k=0;k<160;k++){
   const u=between(-1.2,1.2,7*k),v=between(-.9,1.7,7*k+1),up=k%2?between(0,2,7*k+2):between(2,10,7*k+2),s=h.surface(u,v),m=h.normal(u,v),p=s.map((x,i)=>x+up*m[i])
   if(p[2]<20&&abs(p[0])>50)continue
   let best=[1e9];for(let t=0;t<I.length;t+=3){const a=3*I[t];if(abs(P[a]-p[0])>30||abs(P[a+1]-p[1])>30||abs(P[a+2]-p[2])>30)continue;const w=toTriangle(p,P,a,3*I[t+1],3*I[t+2]);if(w[0]<best[0])best=w}
   const g=h.gap(...p,n);(k%2?near:farther).push(abs(g-best[0]));if(best[0]>.5)turn.push(Math.acos(min(1,n[0]*best[1]+n[1]*best[2]+n[2]*best[3]))*180/PI)
   // The direction is the slope of "today's distance at the place it came from". Tiny differences stay inside one cell of the lattice.
   const e=1e-4,f=(...q)=>today.gap(...h.unwarp(...q,[0,0,0])),q=[0,1,2].map(i=>{const a=[...p],b=[...p];a[i]+=e;b[i]-=e;return f(...a)-f(...b)}),l=hypot(...q);if(g<14)exact=max(exact,hypot(q[0]/l-n[0],q[1]/l-n[1],q[2]/l-n[2]))
  }
 }
 const top=a=>a.sort((x,y)=>x-y).at(-1),part=(a,q)=>a.sort((x,y)=>x-y)[Math.floor(q*a.length)]
 console.log(`  off by at most ${top(near).toFixed(2)} mm within 2 mm of the skin, ${top(farther).toFixed(2)} mm within 10 mm; direction: ${part(turn,.5).toFixed(1)} degrees in the middle, ${part(turn,.95).toFixed(1)} in 95 of 100, ${exact.toExponential(1)} against differences`)
 assert(top(near)<.35);assert(top(farther)<1);assert(part(turn,.5)<4&&part(turn,.95)<12);assert(exact<1e-3)
})
// Distance to a triangle and the direction from there.
function toTriangle(p,P,a,b,c){
 const A=[P[a],P[a+1],P[a+2]],B=[P[b],P[b+1],P[b+2]],C=[P[c],P[c+1],P[c+2]],sub=(x,y)=>[x[0]-y[0],x[1]-y[1],x[2]-y[2]],dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2],cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]]
 const from=q=>{const d=sub(p,q),l=hypot(...d);return [l,d[0]/l,d[1]/l,d[2]/l]},line=(x,y)=>{const d=sub(y,x),t=max(0,min(1,dot(sub(p,x),d)/dot(d,d)));return from([x[0]+t*d[0],x[1]+t*d[1],x[2]+t*d[2]])}
 const e=sub(B,A),f=sub(C,A),w=sub(p,A),m=cross(e,f),mm=dot(m,m);if(!mm)return line(A,B)
 const g=dot(cross(e,w),m)/mm,h=dot(cross(w,f),m)/mm;if(g>=0&&h>=0&&g+h<=1){const t=dot(w,m)/mm;return from([p[0]-t*m[0],p[1]-t*m[1],p[2]-t*m[2]])}
 return [line(A,B),line(B,C),line(C,A)].reduce((x,y)=>x[0]<y[0]?x:y)
}

test('means, spreads and links of 10,000 drawn heads against the table',()=>{
 // These four are drawn again when they do not fit on the head, so their table values cannot come out. They are reported.
 const cut=['hairlineHeight','hairlineWidth','templeRecession']
 for(const name of ['black men','black women','all men','all women']){
  const g=groupOf(name),N=10000,k=g.names.length,sum=new Float64Array(k),X=[],again={}
  for(let s=0;s<N;s++){const p=drawHead(0,{},name,(what,n)=>{if(what!=='head size'&&n===1)again[what.slice(5)]=(again[what.slice(5)]??0)+1;return chance(`${what} of person ${s}`,n)}),x=g.names.map(n=>p[n]);x.forEach((v,i)=>{sum[i]+=v});X.push(x)}
  const mean=Array.from(sum,v=>v/N),C=g.names.map(()=>new Float64Array(k));for(const x of X)for(let i=0;i<k;i++)for(let j=0;j<=i;j++)C[i][j]+=(x[i]-mean[i])*(x[j]-mean[j])/(N-1)
  let m=0,d=0,r=0,where=['','','']
  for(let i=0;i<k;i++){
   if(cut.includes(g.names[i]))continue
   const a=abs(mean[i]-g.mean[i])/(g.sd[i]/sqrt(N)),b=abs(sqrt(C[i][i])/g.sd[i]-1);if(a>m){m=a;where[0]=g.names[i]}if(b>d){d=b;where[1]=g.names[i]}
   for(let j=0;j<i;j++){if(cut.includes(g.names[j]))continue;const c=abs(C[i][j]/sqrt(C[i][i]*C[j][j])-g.covariance[i][j]/(g.sd[i]*g.sd[j]));if(c>r){r=c;where[2]=g.names[i]+' and '+g.names[j]}}}
  console.log(`  ${name}: means within ${m.toFixed(1)} standard errors (${where[0]}), spreads within ${(100*d).toFixed(1)} % (${where[1]}), links within ${r.toFixed(3)} (${where[2]})`)
  console.log('    drawn again: '+cut.map(n=>{const i=g.names.indexOf(n);return `${n} ${(100*(again[n]??0)/N).toFixed(1)} %, mean ${mean[i].toFixed(1)} for ${g.mean[i]}, SD ${sqrt(C[i][i]).toFixed(1)} for ${g.sd[i]}`}).join('; '))
  assert(m<4&&d<.03&&r<.04)
 }
})

test('locks are kept, the rest follows by the measured links, the same seed gives the same head',()=>{
 const g=groupOf('black men'),a=drawHead(5,{length:215,shoulder:400}),b=drawHead(5);assert.equal(a.length,215);assert.equal(a.shoulder,400);assert.deepEqual(drawHead(5),b);assert.notDeepEqual(drawHead(6),b)
 // Mean of the others when the length is locked 2 SD high: regression by hand.
 const N=6000,L=g.names.indexOf('length'),sum={};for(let s=0;s<N;s++){const p=drawHead(0,{sex:'male',length:g.mean[L]+2*g.sd[L]},undefined,(what,n)=>chance(`${what} of ${s}`,n));for(const n of ['circumference','breadth','earToBack','neck'])sum[n]=(sum[n]??0)+p[n]/N}
 for(const n in sum){const i=g.names.indexOf(n),wanted=g.mean[i]+2*g.covariance[i][L]/g.sd[L];assert(abs(sum[n]-wanted)<4*g.sd[i]/sqrt(N),`${n}: ${sum[n]} instead of ${wanted}`)}
 // An own source of random numbers is used and nothing else.
 let asked=0;const own=drawHead(1,{},undefined,()=>{asked++;return .5}),mean=average('female');assert(asked>20);for(const n of ['length','breadth','neck','shoulder'])assert(abs(own[n]-mean[n])<1e-6)
 assert(abs(normalOf(.975)-1.959963985)<1e-7&&abs(normalOf(1e-6)+4.753424309)<1e-6)
 for(const name in groups)assert.equal(drawHead(3,{},name).sex,groups[name].sex)
})

test('settings that make no sense are refused in plain words',()=>{
 for(const [head,words] of [[{lenght:200},/no setting called "lenght"/],[{length:NaN},/length must be a number/],[{length:'200'},/length must be a number/],[{length:2000},/150 to 245/],[{neck:-5},/neck must be/],[{preset:'giant'},/no head called "giant"/],[{sex:'x'},/male or female/]])assert.throws(()=>make(head),words)
 assert.throws(()=>drawHead(1,{},'martians'),/no group called/);assert.throws(()=>headShape({length:200},{}),/positions/);assert.throws(()=>readTemplate({head:new ArrayBuffer(8)}))
 // A tape shorter than the outline cannot be. The nearest head comes back and says so.
 const h=make({length:220,breadth:170,circumference:500});assert(h.missed.length>0);assert(h.mesh.positions.every(Number.isFinite))
 for(const [name,[low,high]] of Object.entries(accepted))for(const value of [low,high]){const e=make({[name]:value});assert(e.mesh.positions.every(Number.isFinite)&&e.body.positions.every(Number.isFinite)&&Number.isFinite(e.lines.front(.5))&&Number.isFinite(e.gap(0,150,-60)),name+' '+value)}
})

test('tape over a ball: the arc between two points is the known one',()=>{
 // Ball of 80 mm: the tape from side to side over the top is half a circle, over a tilted plane too.
 const P=[],I=[],n=160,m=80;for(let j=0;j<=m;j++)for(let i=0;i<n;i++){const a=2*PI*i/n,b=PI*j/m;P.push(80*sin(b)*cos(a),80*sin(b)*sin(a),80*cos(b))}
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n;I.push(a,a+n,b,b,a+n,b+n)}
 for(const over of [[0,0,80],[0,-56.5,56.5],[0,-80,1]])assert(abs(arcOver(P,I,[-80,0,0],[80,0,0],over)-80*PI)<.2)
})

test('sections on other heads: same names, on the scalp, between the lines',()=>{
 let out=-9
 for(const person of [drawn[2],drawn[3],{preset:'high-hairline'},{preset:'low-hairline',sex:'female'}])for(const settings of [{count:134,pattern:0},{count:200,pattern:2}]){
  const h=make(person),a=partition(settings,h),b=todayPartition(settings);assert.deepEqual(a.map(s=>s.id),b.map(s=>s.id))
  // The drawn list of 134 sections reaches up to 0.018 rad over the lines already today. No more than that.
  const over=(s,end)=>{const [u,v,,d]=s.box;return max(0,end?v+d/2-today.lines.back(u):today.lines.front(u)-v+d/2)}
  a.forEach((s,i)=>{assert.deepEqual(Object.keys(s).sort(),['box','grid','id','n','p','seed']);assert.equal(s.seed,b[i].seed);assert.equal(s.grid.length,49);const q=h.surface(s.box[0],s.box[1]);assert(hypot(q[0]-s.p[0],q[1]-s.p[1],q[2]-s.p[2])<1e-9);assert(s.box[3]>0&&abs(hypot(...s.n)-1)<1e-9)
   const [u,v,,d]=s.box;out=max(out,h.lines.front(u)-v+d/2-over(b[i],0),v+d/2-h.lines.back(u)-over(b[i],1))})
 }
 console.log(`  sections reach at most ${out.toExponential(1)} rad further over a line than today`);assert(out<1e-9)
})

test('the body joins the neck without a step and hides its cut end',()=>{
 let poke=-9,open=0,heads=0;const steps=[];const turns=[];const cutEnd=new Set(),{positions:Q,index:I}=template
 for(let t=0;t<I.length;t+=3){const [a,b,c]=[3*I[t],3*I[t+1],3*I[t+2]];if(max(Q[a+2],Q[b+2],Q[c+2])>-80)continue;const x=Q[b]-Q[a],y=Q[b+1]-Q[a+1],z=Q[b+2]-Q[a+2],p=Q[c]-Q[a],q=Q[c+1]-Q[a+1],r=Q[c+2]-Q[a+2],n=[y*r-z*q,z*p-x*r,x*q-y*p];if((.43*n[1]-.9*n[2])/hypot(...n)>.75)for(const i of [a,b,c])cutEnd.add(i)}
 assert(cutEnd.size>300)
 for(const person of [{preset:'average-man'},{preset:'average-woman'},...drawn.slice(0,60)]){
  const h=make(person),{positions:P,normals:N,index}=h.body,M=h.mesh.positions,n=[0,0,0],m=[0,0,0]
  for(const i of cutEnd)poke=max(poke,h.gap(M[i],M[i+1],M[i+2]))
  // First row: 1.2 mm under the skin. Moved back out it must lie on the neck of the head mesh: that is the step. Mesh: no loose edges but the first row.
  const edges=new Map();for(let t=0;t<index.length;t+=3)for(let k=0;k<3;k++){const a=index[t+k],b=index[t+(k+1)%3],key=a<b?a+' '+b:b+' '+a;edges.set(key,(edges.get(key)??0)+1)}
  assert([...edges.values()].every(c=>c<=2))
  if(++heads<=12)for(let j=0;j<96;j+=2){const p=[0,1,2].map(q=>P[3*j+q]+1.2*N[3*j+q]);let best=9;for(let t=0;t<I.length;t+=3){const a=3*I[t];if(abs(M[a]-p[0])<20&&abs(M[a+1]-p[1])<20&&abs(M[a+2]-p[2])<20)best=min(best,toTriangle(p,M,a,3*I[t+1],3*I[t+2])[0])}steps.push(best)}
  for(let i=0;i<96*45;i++){const k=3*i;if(i>=96&&P[k+2]>P[3*96*44+2]+1)open=max(open,abs(h.gap(P[k],P[k+1],P[k+2])))}
  // Direction along lines from the neck down to the shoulder, corners 4 to 7 mm apart.
  for(let j=0;j<96;j++)for(let i=1;i<20;i++){const a=3*(i*96+j),b=a+288;turns.push(Math.acos(min(1,N[a]*N[b]+N[a+1]*N[b+1]+N[a+2]*N[b+2]))*180/PI)}
 }
 turns.sort((a,b)=>a-b);steps.sort((a,b)=>a-b);const usual=turns[Math.floor(.99*turns.length)],kink=turns.at(-1)
 console.log(`  step from neck to body ${steps[Math.floor(.99*steps.length)].toFixed(2)} mm in 99 of 100 places, ${steps.at(-1).toFixed(2)} mm at most, mesh ${open.toFixed(3)} mm from the skin, cut end at most ${poke.toFixed(2)} mm outside, turn between neighbouring corners below ${usual.toFixed(0)} degrees in 99 of 100, ${kink.toFixed(0)} at most`)
 assert(steps[Math.floor(.99*steps.length)]<.3&&steps.at(-1)<1.2);assert(open<.1);assert(poke<=.3)
 // Not as smooth as wished: high shoulders on a short wide neck leave a crease. It is a limit of body.js (body-crease), not a step.
 assert(usual<35&&kink<65)
})

test('time for one head',()=>{
 const clock=f=>{const t=performance.now();f();return performance.now()-t},list={shape:[],mesh:[],body:[],lines:[],distance:[]};make(drawn[0]).body
 for(const person of drawn.slice(100,140)){let h;list.shape.push(clock(()=>{h=make(person)}));list.mesh.push(clock(()=>h.mesh));list.lines.push(clock(()=>{h.lines;h.measures.scalpArea}));list.body.push(clock(()=>h.body));list.distance.push(clock(()=>{for(let k=0;k<1e5;k++)h.gap(20,100+k%20,60)})/100)}
 const mid=a=>a.sort((x,y)=>x-y)[a.length>>1];console.log(`  shape ${mid(list.shape).toFixed(0)} ms, mesh ${mid(list.mesh).toFixed(1)} ms, lines and area ${mid(list.lines).toFixed(0)} ms, body ${mid(list.body).toFixed(0)} ms, one distance ${mid(list.distance).toFixed(2)} thousandths of a ms`)
 assert(mid(list.shape)<500)
})
