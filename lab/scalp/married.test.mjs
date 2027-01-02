// Locs that have grown together are solved as one band of equations. Is that the same as all their equations at once?
// Every result against a full matrix that this file writes by itself, free necks included.
//
//   node --test lab/scalp/married.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {Simulation} from '../simulation.js'
import {Married,limits} from './married.js'
import {Rods,choices} from './rods.js'
import {defaults} from './evidence.js'

const engine=globalThis.LabEngine,{abs,hypot,max,min,round,sqrt}=Math,wide=5,row=14
/** Random numbers that are the same in every run. */
const dice=seed=>()=>{seed=(seed*16807)%2147483647;return seed/2147483647}
/** Solves a full set of equations for several right sides, with exchange of lines. */
const solveAll=(K,rights)=>{
 const n=K.length,A=K.map((line,i)=>[...line,...rights.map(b=>b[i])])
 for(let i=0;i<n;i++){
  let p=i;for(let k=i+1;k<n;k++)if(abs(A[k][i])>abs(A[p][i]))p=k
  const line=A[i];A[i]=A[p];A[p]=line
  for(let k=i+1;k<n;k++){const f=A[k][i]/A[i][i];if(f)for(let c=i;c<n+rights.length;c++)A[k][c]-=f*A[i][c]}
 }
 return rights.map((_,r)=>{const x=new Float64Array(n);for(let i=n-1;i>=0;i--){let sum=A[i][n+r];for(let c=i+1;c<n;c++)sum-=A[i][c]*x[c];x[i]=sum/A[i][i]}return x})
}
/** Two locs of the simulator in the middle of a swing, both necks free, with ties between them from the root to the tip. */
const swinging=()=>{
 const sim=new Simulation(engine,'pair').open(),r=dice(7)
 for(const [id,way] of [['L01.06',1],['R01.06',-1]]){
  const h=sim.find(id),at=sim.hold({kind:'loc',id,index:8})
  for(let i=1;i<=10;i++){sim.drag(at.map((v,c)=>v+h.n[c]*i+(c?0:way*i/2)));sim.integrate()}
  sim.letGo()
 }
 const solver=sim.solver,[A,B]=solver.rods
 assert.ok(A.neck&&B.neck,'both locs move their own neck')
 const ties=[];for(let i=1;i<=min(A.n,B.n);i++)if(i<7||i%3){
  const s=r(),u=r(),j=min(B.n,max(1,i+round(2*r()-1))),at=(rod,i,s)=>[0,1,2].map(c=>rod.x[3*i-3+c]+s*(rod.x[3*i+c]-rod.x[3*i-3+c])),p=at(A,i,s),q=at(B,j,u)
  ties.push({A,i,s,B,j,u,stiff:.02+.3*r(),ref:p.map((x,c)=>x-q[c]+.2*(r()-.5))})
 }
 return {solver,A,B,ties,r}
}
/** All equations of two locs and their ties as one full matrix, written down from the numbers of each loc and from the places of the ties. */
const full=(rods,ties)=>{
 const starts=[0,wide*rods[0].free],necks=rods.map((_,k)=>wide*(rods[0].free+rods[1].free)+6*k),free=rods.every(rod=>rod.neck),n=wide*(rods[0].free+rods[1].free)+(free?12:0),K=Array.from({length:n},()=>new Float64Array(n)),b=new Float64Array(n)
 rods.forEach((rod,k)=>{
  const own=wide*rod.free,o=starts[k],m=necks[k]
  for(let g=0;g<own;g++){b[o+g]=rod.side[g];for(let d=0;d<row&&d<=g;d++)K[o+g][o+g-d]=K[o+g-d][o+g]=rod.band[g*row+d]}
  if(!free)return
  for(let a=0;a<6;a++){b[m+a]=rod.load[a];for(let c=0;c<6;c++)K[m+a][m+c]=rod.core[6*max(a,c)+min(a,c)]+rod.hold[6*a+c];for(let g=0;g<10;g++)K[o+g][m+a]=K[m+a][o+g]=rod.edge[6*g+a]}
 })
 /** How a place of a loc moves: for each direction a list of unknowns and how much of each. */
 const moves=(k,i,s)=>{
  const rod=rods[k],out=[[],[],[]]
  for(const [joint,share] of [[i-1,1-s],[i,s]]){
   if(joint>rod.stem){for(let c=0;c<3;c++)out[c].push([starts[k]+wide*(joint-rod.stem-1)+c,share]);continue}
   if(!free)continue
   const m=necks[k],[x,y,z]=[0,1,2].map(c=>rod.x[3*joint+c]-rod.middle[c]) // shift + turn x arm
   for(let c=0;c<3;c++)out[c].push([m+c,share])
   out[0].push([m+4,share*z],[m+5,-share*y]);out[1].push([m+5,share*x],[m+3,-share*z]);out[2].push([m+3,share*y],[m+4,-share*x])
  }
  return out
 }
 /** How two places move against each other, as one line of numbers for each direction. */
 const against=({A,i,s,B,j,u})=>{const J=[0,1,2].map(()=>new Float64Array(n));for(const [rod,p,q,sign] of [[A,i,s,1],[B,j,u,-1]])if(rods.includes(rod))moves(rods.indexOf(rod),p,q).forEach((list,c)=>{for(const [g,w] of list)J[c][g]+=sign*w});return J}
 for(const tie of ties){
  const J=against(tie),at=(rod,i,s,c)=>rod.x[3*i-3+c]+s*(rod.x[3*i+c]-rod.x[3*i-3+c])
  for(let c=0;c<3;c++){
   const force=-tie.stiff*(at(tie.A,tie.i,tie.s,c)-at(tie.B,tie.j,tie.u,c)-tie.ref[c]),hit=[...J[c].keys()].filter(g=>J[c][g])
   for(const g of hit){b[g]+=J[c][g]*force;for(const e of hit)K[g][e]+=tie.stiff*J[c][g]*J[c][e]}
  }
 }
 /** The numbers of a solution that belong to one loc: its joints, then its neck. */
 const part=(x,k)=>[...x.subarray(starts[k],starts[k]+wide*rods[k].free),...(free?x.subarray(necks[k],necks[k]+6):[])]
 return {K,b,against,part}
}
/** Largest difference of two lists, and the largest number in them. */
const apart=(a,b)=>{assert.equal(a.length,b.length);let most=0,size=0;for(let k=0;k<a.length;k++){most=max(most,abs(a[k]-b[k]));size=max(size,abs(b[k]))}return [most,size]}
/** Touching places all over two locs: between both, and between one of them and something else. */
const touching=(A,B,r)=>Array.from({length:14},(_,c)=>{
 const n=[r()-.5,r()-.5,r()-.5],l=hypot(...n),i=1+Math.floor(A.n*r()),j=1+Math.floor(B.n*r())
 return {A:c%7===5?{id:'else'}:A,i,s:r(),B:c%7===6?{id:'else'}:B,j,u:r(),x:n[0]/l,y:n[1]/l,z:n[2]/l,c,force:[0,0,0]}
})

test('a group is solved like all its equations at once, with the necks of both locs free',()=>{
 const {A,B,ties,r}=swinging(),rods=[A,B]
 assert.ok(ties.length>20&&ties.some(({i})=>i<=A.stem)&&ties.some(({j})=>j===B.stem+1),'ties from the stem to the tip')
 for(const rod of rods)rod.gather(1/180,.035)
 const all=full(rods,ties),list=touching(A,B,r),size=3*list.length,J=list.flatMap(all.against),[x,...ways]=solveAll(all.K,[all.b,...J]),one=new Married(rods,ties,{wide,row})
 one.work()
 rods.forEach((rod,k)=>{const [far,most]=apart([...rod.side,...rod.load],all.part(x,k));assert.ok(rod.worked&&most>.01&&far<1e-7*most,`the move of ${rod.id} is off by ${far} of ${most}`)})
 // How far every place gives way when one of them is pushed.
 const {own,block}=one.give(list.slice());let worst=0,largest=0
 assert.deepEqual(own.slice().sort((a,b)=>a-b),list.map(({c})=>c),'every place once')
 for(let p=0;p<size;p++)for(let q=0;q<size;q++){const P=3*own[p/3|0]+p%3,Q=3*own[q/3|0]+q%3,right=J[P].reduce((sum,w,g)=>sum+w*ways[Q][g],0);worst=max(worst,abs(block[p*size+q]-right));largest=max(largest,abs(right))}
 assert.ok(largest>.01&&worst<1e-7*largest,`a place gives way by ${worst} of ${largest} mm/N too much or too little`)
 // Forces on all places at once.
 for(const place of list)place.force=[r()-.5,r()-.5,r()-.5]
 const before=rods.map(rod=>[...rod.side,...rod.load]);one.lean(list)
 rods.forEach((rod,k)=>{
  const right=all.part(x.map((v,g)=>ways.reduce((sum,w,q)=>sum+w[g]*list[q/3|0].force[q%3],0)),k),[far,most]=apart([...rod.side,...rod.load].map((v,g)=>v-before[k][g]),right)
  assert.ok(most>.01&&far<1e-7*most,`forces move ${rod.id} by ${far} of ${most} too much or too little`)
 })
})

test('with firm stems a group gives way along the directions of its places as it does in all directions',()=>{
 const {A,B,ties,r}=swinging(),rods=[A,B];for(const rod of rods){rod.neck=null;rod.gather(1/180,.035)}
 const all=full(rods,ties),list=touching(A,B,r),one=new Married(rods,ties,{wide,row}),[x]=solveAll(all.K,[all.b]);one.work()
 rods.forEach((rod,k)=>{const [far,most]=apart(rod.side,all.part(x,k));assert.ok(most>.01&&far<1e-7*most,`the move of ${rod.id} is off by ${far} of ${most}`)})
 const size=3*list.length,{own,block}=one.give(list.slice()),along=one.giveAlong(list.slice()),n=own.map(c=>[list[c].x,list[c].y,list[c].z]),many=list.length
 assert.deepEqual(along.own,own)
 let worst=0,largest=0
 for(let p=0;p<many;p++)for(let q=0;q<many;q++){let right=0;for(let a=0;a<3;a++)for(let b=0;b<3;b++)right+=n[p][a]*block[(3*p+a)*size+3*q+b]*n[q][b];worst=max(worst,abs(along.block[p*many+q]-right));largest=max(largest,abs(right))}
 assert.ok(largest>.01&&worst<1e-9*largest,`${worst} of ${largest} mm/N apart`)
 // The same for a loc by itself.
 for(const rod of rods){
  rod.gather(1/180,.035);rod.work()
  const mine=list.filter(one=>one.A===rod||one.B===rod),{own,block}=rod.give(mine.slice()),along=rod.giveAlong(mine.slice()),size=3*mine.length
  assert.deepEqual(along.own,own)
  for(let p=0;p<mine.length;p++)for(let q=0;q<mine.length;q++){let right=0;const P=list[own[p]],Q=list[own[q]],a=[P.x,P.y,P.z],b=[Q.x,Q.y,Q.z];for(let c=0;c<3;c++)for(let e=0;e<3;e++)right+=a[c]*block[(3*p+c)*size+3*q+e]*b[e];assert.ok(abs(along.block[p*mine.length+q]-right)<1e-9*largest)}
 }
})

test('a neck whose hairs would tip over keeps only what can hold it, or stays where it is',()=>{
 for(const firm of [true,false]){
  const {A,B,ties}=swinging(),{neck}=A
  // Hairs that push the wrong way: in the first case only until what can be negative is left out.
  A.neck={origin:neck.origin,rest:neck.rest,push(shift,turn,push,hold,soft){neck.push(shift,turn,push,hold,soft);if(!firm||!soft)for(let k=0;k<36;k+=7)hold[k]-=1e6}}
  for(const rod of [A,B])rod.gather(1/180,.035)
  const one=new Married([A,B],ties,{wide,row});one.work()
  for(const rod of [A,B])assert.ok([...rod.side,...rod.load].every(x=>abs(x)<100),`${rod.id} moves by a few mm at most`)
  assert.equal(A.tipped,1);assert.ok(B.load.some(x=>abs(x)>1e-6),'the other neck moves')
  if(firm)assert.ok(A.load.some(x=>abs(x)>1e-6),'with the hairs that hold it the neck moves');else assert.ok(A.load.every(x=>abs(x)<1e-20),'this neck stays')
 }
})

test('the equations of a group stay a narrow band, however long its locs are',()=>{
 let groups=0,ties=0
 for(const [view,days] of [['pair',[1825,7300]],['head',[730]]])for(const ageDays of days){
  const {settings,strands}=new Simulation(engine,view,{scalp:false}).open({ageDays,hangs:false}),count=strands.reduce((sum,h)=>sum+2*h.line.length,0)
  const rods=new Rods({strands,settings,base:{gravity:9.81,stiffness:settings.stiffness,density:settings.density},scalp:defaults(),ground:engine.ground(strands,null,count),links:engine.links(strands,settings),stemOf:()=>settings.growth+choices.stem})
  for(const rod of rods.rods){rod.awake=rod.busy=true;rod.gather(1/180,.035)}
  const bodies=rods.wed(rods.rods),seen=bodies.flatMap(body=>body.rods??[body])
  assert.deepEqual(seen.map(({id})=>id).sort(),rods.rods.map(({id})=>id).sort(),'every loc belongs to one group or to none')
  for(const one of bodies)if(one.rods){
   groups++;ties+=one.ties.length
   const mean=one.numbers.length/one.count;assert.ok(mean<10*one.rods.length+8,`${one.rods.length} locs of day ${ageDays} need ${mean} numbers per line`)
   for(const {A,B} of one.ties)assert.ok(A.body===one&&B.body===one)
  }
  for(const {A,B} of rods.ties)assert.equal(A.body,B.body,'a tie never leaves its group')
 }
 assert.ok(groups>30&&ties>900,`only ${groups} groups with ${ties} ties`)
})

test('a loc takes the one it has grown into along, and both lie down again',()=>{
 const own=engine.links,sim=new Simulation(engine,'pair').open()
 // Ties as two locs of some years have them, on locs of the first day: older ones cost a test many seconds.
 engine.links=([a,b])=>Array.from({length:min(a.line.length,b.line.length)-4},(_,k)=>{const i=k+4,s=.37*i%1,u=.61*i%1,p=a.rest[i-1].map((x,c)=>x+s*(a.rest[i][c]-x)),q=b.rest[i-1].map((x,c)=>x+u*(b.rest[i][c]-x));return {a:0,i,s,b:1,j:i,u,stiff:.1,ref:p.map((x,c)=>x-q[c])}})
 try{
  const held=sim.find('L01.06'),other=sim.find('R01.06'),at=sim.hold({kind:'loc',id:held.id,index:18}),far=h=>max(...h.line.map((p,j)=>hypot(...p.map((x,c)=>x-h.rest[j][c]))))
  for(let k=1;k<=30;k++){sim.drag([at[0]-k,at[1]-k/2,at[2]+k/5]);sim.integrate()}
  assert.ok(sim.solver.ties.length>20&&sim.solver.mended===0);assert.ok(far(other)>20,`the other loc came along by only ${far(other)} mm`)
  sim.letGo();let steps=0;while(sim.solver&&steps++<1200)sim.integrate()
  assert.ok(steps<1200,'the clock ends');for(const h of [held,other])assert.ok(far(h)<.5,`${h.id} ends ${far(h)} mm beside its place`)
  assert.equal(sim.living.lost().length,0)
 }finally{engine.links=own}
})

test('every cut and assumption of this file is written down',()=>{
 for(const entry of limits)for(const key of ['id','where','what','why','effect','evidence'])assert.ok(entry[key]?.length>3,`${entry.id}: ${key}`)
})
