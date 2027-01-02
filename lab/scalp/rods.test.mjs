// Are the springy locs right? Slopes against small moves, balance, sag, swing and twist
// against formulas of beams, contacts and friction against their laws, sleep, saving, and
// the pull that once made a loc jump by 107 mm.
//
//   node --test lab/scalp/rods.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {Simulation} from '../simulation.js'
import {hairSquare,locStiffness} from './carry.js'
import {defaults} from './evidence.js'
import {slipAt,springOf} from './grip.js'
import {Rod,Rods,atHome,carryAcross,choices,firmness,limits,strain} from './rods.js'

const {abs,atan2,cos,hypot,max,min,sin,sqrt,PI}=Math
const engine=globalThis.LabEngine
const unit=v=>{const l=hypot(...v);return v.map(x=>x/l)}
const near=(got,want,share,what)=>assert.ok(abs(got-want)<=share*abs(want),`${what}: ${got}, wanted ${want} within ${share*100} %`)
/** A straight loc along x whose first free place is at 0. */
const level=(n,mm,z=0,y=0)=>Array.from({length:n+1},(_,i)=>[(i-1)*mm/(n-1),y,z])
/** The guides of a view of the simulator, without a living scalp. */
const caseOf=view=>{const sim=new Simulation(engine,view,{scalp:false}).open(),{settings,strands}=sim,count=strands.reduce((s,h)=>s+2*h.line.length,0)
 return {settings,strands,make:list=>{const rods=new Rods({strands:list,settings,base:{gravity:9.81,stiffness:settings.stiffness,density:settings.density},scalp:defaults(),ground:engine.ground(list,null,count),links:engine.links(list,settings),stemOf:()=>settings.growth+choices.stem});rods.reset(undefined,undefined,true);return rods}}}
/** A loc of 37 joints from the crown, as it hangs there. */
const [hanging]=caseOf('pair').strands,curved=()=>hanging.rest.map(p=>p.slice())

// ---- One rod by itself ----

const here={matrix:[1,0,0,0,1,0,0,0,1],origin:[0,8,53]},head={from:here,to:here},still=()=>0
/** Stiffness of a loc of the simulator with this radius. */
const usualBend=radius=>locStiffness({radius,square:hairSquare(defaults()),density:.23},defaults())
const alone=(line,{B=usualBend(3.7),weight=0,stem=5,density=230}={})=>{const rod=new Rod({id:'a',line,rest:line,L:0,r:3.7},stem);rod.fit(density,weight,()=>B);return rod}
const step=(rod,dt,g,{fade=0,extra=null,rounds=6}={})=>{
 rod.begin(dt,[0,0,-g],head,0,still)
 for(let k=0;k<rounds;k++){rod.gather(dt,fade);extra?.(rod);if(rod.move()<choices.close)break}
 return rod.end(dt,head)
}
const farthest=(a,b)=>{let most=0;for(let i=0;i<a.length;i+=3)most=max(most,hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2]));return most}

test('bend and twist change with every place and every turn as the formulas say',()=>{
 const x=Float64Array.of(0,0,0,.3,4,1,2,7,-1),m=new Float64Array(9),tan=(x,k)=>unit([0,1,2].map(c=>x[3*k+c]-x[3*k-3+c]))
 for(const k of [1,2]){const t=tan(x,k),s=unit([.3,.1,.9]),l=s[0]*t[0]+s[1]*t[1]+s[2]*t[2];m.set(unit(s.map((v,c)=>v-l*t[c])),3*k)}
 carryAcross(m,6,tan(x,2),tan(x,2),.7)
 const own=strain(x,m,1).slice(),h=1e-6
 let worst=0
 for(let j=0;j<3;j++)for(let c=0;c<3;c++){
  const at=way=>{const y=x.slice(),n=m.slice();y[3*j+c]+=way;for(const k of [1,2])carryAcross(n,3*k,tan(x,k),tan(y,k),0);return strain(y,n,1).slice(0,3)},a=at(h),b=at(-h)
  for(let i=0;i<3;i++){const E=own[3+3*i+c],H=own[12+3*i+c];worst=max(worst,abs((a[i]-b[i])/(2*h)-[-E,E-H,H][j]))}
 }
 for(const k of [1,2]){
  const at=angle=>{const n=m.slice();carryAcross(n,3*k,tan(x,k),tan(x,k),angle);return strain(x,n,1).slice(0,3)},a=at(h),b=at(-h)
  for(let i=0;i<3;i++)worst=max(worst,abs((a[i]-b[i])/(2*h)-own[(k===1?21:24)+i]))
 }
 assert.ok(worst<1e-8,'worst slope is off by '+worst)
})

test('the drawn pose is in balance: nothing moves under its own weight, and a push swings back',()=>{
 const rod=alone(curved(),{weight:9.81}),home=rod.x.slice()
 for(let i=0;i<360;i++)step(rod,1/180,9810)
 assert.ok(farthest(rod.x,home)<1e-7,'it moved by '+farthest(rod.x,home))
 for(let i=1;i<rod.v.length;i+=3)rod.v[i]=60*i/rod.v.length
 const second=()=>{let most=0;for(let i=0;i<180;i++){step(rod,1/180,9810,{fade:.035});most=max(most,farthest(rod.x,home))}return most},ways=[second(),second(),second(),second()]
 assert.ok(ways[0]>1,'the push must move it, not '+ways[0])
 for(let k=1;k<4;k++)assert.ok(ways[k]<ways[k-1]*.8,'the swing must die down: '+ways)
})

test('a level loc sags, swings and twists as the formulas of beams say',()=>{
 const n=36,L=100,mm=L/(n-1),heavy=PI*3.7**2*230e-12
 // Sag of the tip: w L^4 / 8 B, for a small weight.
 const rod=alone(level(n,L),{B:200,stem:mm/2}),w=heavy*9810*.05
 for(let i=0;i<2000;i++)step(rod,1/180,9810*.05,{fade:.1})
 near(rod.x.at(-1),-w*L**4/8/200,.002,'sag of the tip [mm]')
 // Slowest swing: 3.516 sqrt(B / m L^4) / 2 pi.
 const swing=alone(level(n,L),{B:16,stem:mm/2}),h=1/2000,times=[]
 for(let j=0;j<=n;j++)swing.v[3*j+2]=20*(max(0,(j-1)*mm)/L)**2
 for(let i=0,t=0,last=0;i<4000;i++){step(swing,h,0);t+=h;const z=swing.x.at(-1);if(last<0&&z>=0)times.push(t-h*z/(z-last));last=z}
 near((times.length-1)/(times.at(-1)-times[0]),3.516*sqrt(16/heavy/L**4)/2/PI,.004,'swings per second')
 // Twist by a turning load at the tip: M L / G, half a piece less, because the load sits on the last piece.
 const twisted=alone(level(n,L),{B:16,stem:mm/2})
 for(let i=0;i<50;i++)step(twisted,1/180,0,{extra:r=>{r.side[5*(r.free-1)+3]+=.05}})
 const m=twisted.across,a=3*twisted.stem,b=3*n
 near(atan2(m[a+1]*m[b+2]-m[a+2]*m[b+1],m[a+1]*m[b+1]+m[a+2]*m[b+2]),.05*(L-mm/2)/(16*choices.twist),.001,'twist [rad]')
})

test('a loc keeps the length of every piece, also in a violent jerk',()=>{
 const rod=alone(curved(),{weight:9.81})
 for(let i=0;i<40;i++){
  const goal=[30*sin(i),40*cos(2*i),60*(i%2)]
  step(rod,1/180,9810,{fade:.035,rounds:8,extra:r=>r.spring(20,1,[5,0,5,0,0,5],goal.map((g,c)=>max(-30,min(30,5*(g-r.x[60+c])))))})
  for(let j=rod.stem+1;j<=rod.n;j++)near(hypot(...[0,1,2].map(c=>rod.x[3*j+c]-rod.x[3*j-3+c])),rod.long[j],1e-12,'length of piece '+j)
 }
})

// ---- Several rods, and the ground ----

const usual={gravity:9.81,stiffness:.52,damping:.4,density:230},open={run:work=>work(),touch:()=>0,rest:()=>0}
/** Settings of a loc whose hairs lie loosely side by side and have only a share of their usual stiffness. */
const limp=share=>({locBend:1,hairModulus:share*defaults().hairModulus})
/** A flat floor at z = 0. */
const floor={run:work=>work(),touch(p,r){const deep=r-p[2];if(!(deep>0))return 0;p[2]+=deep;return deep},rest:(p,r)=>max(0,r-p[2])}
const guide=(id,line,r=3.7)=>({id,line:line.map(p=>p.slice()),rest:line.map(p=>p.slice()),L:0,r})
const rodsOf=(strands,{settings=usual,base=usual,scalp={},ground=open,stem=4,...more}={})=>{const rods=new Rods({strands,settings:{...settings},base,scalp:{...defaults(),...scalp},ground,stemOf:()=>stem,...more});rods.reset(undefined,undefined,true);return rods}

test('the slider keeps the meaning of its two ends',()=>{
 near(firmness(.52),1,1e-12,'start');near(firmness(0),.3448,.001,'soft end');near(firmness(1),2.769,.001,'stiff end')
})

test('a loc that is pressed on another dents it as deep as the law says',()=>{
 // A stiff one that cannot give way, and a limp one on top. Without the pull of the earth only the hand presses.
 const light={...usual,gravity:0},under=guide('A',level(10,45)),over=guide('B',Array.from({length:21},(_,i)=>[2.5,(i-10)*5,7.5]))
 const rods=rodsOf([under,over],{settings:light,base:light,scalp:limp(.05)}),A=rods.byId.get('A')
 for(let k=A.stem;k<A.n;k++)A.stiff[k]=1e7
 const goal=[2.5,0,7.5-.9]
 for(let i=0;i<200;i++)rods.step(1/90,undefined,undefined,{id:'B',index:10,target:goal})
 const dent=7.4-(over.line[10][2]-under.line[1][2]),{stiff,soft,deep}=choices.locs,push=stiff*(dent-soft/2)*(1+(dent/deep)**2),hand=springOf((10-rods.byId.get('B').stem)*5,defaults()).stiff*(over.line[10][2]-goal[2])
 assert.ok(dent>.5&&dent<.9,'dent '+dent)
 near(hand,push,.03,'push of the hand and push of the other loc [N]')
})

test('friction holds a loc on a slope until the slope is too steep',()=>{
 // Weight that leans sideways, on a loc that is limp, straight by nature and lies on a floor with its whole weight.
 const bare={...usual,gravity:0}
 const slide=(lean,mu)=>{
  const line=level(12,60,3.7),h=guide('A',line),q=[sin(-lean/2),0,0,cos(lean/2)],rods=rodsOf([h],{ground:floor,base:bare,scalp:{...limp(.02),locFriction:mu}})
  rods.reset(undefined,q,true)
  const way=[0,1].map(()=>{for(let i=0;i<90;i++)rods.step(1/90,undefined,q);return abs(h.line.at(-1)[1])})
  return {first:way[0],then:way[1]-way[0]}
 }
 const free=slide(.1,0),held=slide(.1,.3),close=slide(.25,.3),steep=slide(.6,.3)
 assert.ok(free.first>4,'without friction it must slide, not '+free.first)
 // It gives way by a hair's breadth until friction has taken over, and then it stands. Once it crept on for ever.
 assert.ok(held.first<.02&&held.then<1e-4,`a third of the largest friction must hold it, it moved by ${held.first} mm in a second and by ${held.then} mm in the next one`)
 assert.ok(close.first<.1&&close.then<1e-3,`nine tenths of the largest friction must hold it, it moved by ${close.first} mm in a second and by ${close.then} mm in the next one`)
 assert.ok(steep.first>4,'twice the largest friction must let it slide, not '+steep.first)
})

test('a loc whose numbers break stands still for one step and spoils nothing else',()=>{
 const rods=rodsOf([guide('A',curved()),guide('B',curved().map(([x,y,z])=>[x,y+30,z]))]),[A,B]=rods.rods
 for(const rod of [A,B])for(let i=1;i<rod.v.length;i+=3)rod.v[i]=60*i/rod.v.length
 rods.byId.get('A').awake=rods.byId.get('B').awake=true
 const {spring}=A;A.spring=()=>{};const {gather}=A;let once=true
 A.gather=function(...a){gather.apply(this,a);if(once){once=false;this.side[7]=NaN}}
 rods.step(1/90)
 A.gather=gather;A.spring=spring
 assert.equal(rods.mended,1)
 for(let i=0;i<30;i++)rods.step(1/90)
 for(const {strand} of [A,B])assert.ok(strand.line.flat().every(Number.isFinite),strand.id+' has lost a number')
 assert.equal(rods.mended,1)
})

// ---- The locs of the simulator ----

test('a loc whose weight or stiffness is no number is refused by its name',()=>{
 const {make,strands:[h]}=caseOf('pair'),own=()=>({mass:h.line.map(()=>1e-2),bend:h.line.map(()=>10)})
 assert.ok(make([{...h,inside:own()}]).massKg>0)
 for(const [key,word] of [['mass','weight'],['bend','stiffness']])for(const wrong of [NaN,Infinity,-1]){
  const inside=own();inside[key][9]=wrong
  assert.throws(()=>make([{...h,inside}]),RangeError(`The ${word} of loc ${h.id} is not a number.`))
 }
})

test('all 134 locs hold their drawn shape, and every one swings back after a push',()=>{
 const {strands,settings}=caseOf('head')
 for(const h of strands){
  const rod=new Rod(h,settings.growth+choices.stem);rod.fit(230,9.81,usualBend)
  const home=rod.x.slice()
  for(let i=0;i<20;i++)step(rod,1/180,9810)
  assert.ok(farthest(rod.x,home)<1e-6,h.id+' moved by itself')
  for(let i=0;i<rod.v.length;i++)rod.v[i]=40*sin(i*1.7)*i/rod.v.length
  let first=0,last=0
  for(let i=0;i<270;i++){step(rod,1/180,9810,{fade:.035,rounds:2});const way=farthest(rod.x,home);if(i<90)first=max(first,way);if(i>=180)last=max(last,way)}
  assert.ok(last<.6*first,`${h.id} does not calm down: ${first} mm, then ${last} mm`)
 }
})

test('two locs: pull, hand back, let go, and in the end both lie exactly in their place',()=>{
 // Not closer to the root: the piece between the stem and joint 6 is tight before it has gone 12 mm.
 const {strands,make}=caseOf('pair'),rods=make(strands),h=strands[0],index=8,start=h.line[index].slice(),up=mm=>start.map((x,c)=>x+h.n[c]*mm)
 for(let i=0;i<30;i++)rods.step(1/90)
 assert.ok(strands.every(s=>atHome(s,null)),'nothing may move without a hand')
 for(let i=1;i<=30;i++)rods.step(1/90,undefined,undefined,{id:h.id,index,target:up(i*.5)})
 assert.ok(hypot(...h.line[index].map((x,c)=>x-start[c]))>12,'the hand must take the loc along')
 for(let i=29;i>=0;i--)rods.step(1/90,undefined,undefined,{id:h.id,index,target:up(i*.5)})
 for(let i=0;i<45;i++)rods.step(1/90,undefined,undefined,{id:h.id,index,target:start})
 const back=hypot(...h.line[index].map((x,c)=>x-start[c]))
 assert.ok(back<.05,'hand back at the start, the held point is off by '+back)
 let steps=0
 while(!rods.quiet&&steps<900){rods.step(1/90);steps++}
 assert.ok(rods.quiet,'the locs must come to rest within 10 s')
 assert.ok(strands.every(s=>atHome(s,null)),'at rest they lie in their place')
})

test('a saved moment goes on in the same way, number for number',()=>{
 const {strands,make}=caseOf('pair'),rods=make(strands),h=strands[0],start=h.line[8].slice()
 for(let i=1;i<=40;i++)rods.step(1/90,undefined,undefined,{id:h.id,index:8,target:start.map((x,c)=>x+[9,-6,20][c]*i/40)})
 for(let i=0;i<7;i++)rods.step(1/90)
 rods.checkpoint()
 const copy=structuredClone(strands.map(({_mat,_start,...rest})=>rest)),other=make(copy)
 for(let i=0;i<60;i++){rods.step(1/90);other.step(1/90)}
 assert.deepEqual(copy.map(s=>s.line),strands.map(s=>s.line))
})

test('the last small move of a loc that falls asleep reaches its line, also right after a saved moment',()=>{
 // Heavier than when it was laid, a loc falls asleep beside its place. A saved moment wakes it, and in the next step it sleeps again after a move of less than a thousandth of a millimetre.
 const {strands,settings,make}=caseOf('pair'),rods=make(strands),h=strands[0],rod=rods.byId.get(h.id),beside=()=>max(...h.line.map((p,j)=>max(...p.map((x,c)=>abs(x-rod.x[3*j+c])))))
 settings.gravity=13
 let steps=0,slept=0,again=0
 while(slept<12&&steps++<3000){
  const saved=slept>0;if(saved)rods.checkpoint()
  const was=rod.awake;rods.step(1/90)
  if(was&&!rod.awake){slept++;if(saved)again++}
  assert.equal(beside(),0,'the line is not where the loc is, step '+steps+', fallen asleep '+slept+' times')
 }
 assert.ok(slept===12&&again>4&&!rod.settled,`fallen asleep ${slept} times, ${again} times in the step after a saved moment`)
})

test('within a step the hand goes evenly from where it was to where it is',()=>{
 // A hand that jumps to its new place at the start of every step tugs at the loc 90 times a second. In a hard pull its free end then whips four times as fast.
 const halves=even=>{
  const {strands,settings}=caseOf('pair'),h=strands[0],count=strands.reduce((s,t)=>s+2*t.line.length,0),start=h.rest[20],places=[];let last=null
  // Without "handOf" nobody tells the rods where the hand was: it jumps.
  const facade={lift:()=>false,rootOf:()=>null,neckOf:()=>null,stirs:()=>false,...even?{handOf:id=>id===h.id?last:null}:{},most:0,swept:0}
  const rods=new Rods({strands,settings,base:{gravity:9.81,stiffness:settings.stiffness,density:settings.density},scalp:defaults(),facade,ground:engine.ground(strands,null,count),links:engine.links(strands,settings),stemOf:()=>settings.growth+choices.stem}),rod=rods.byId.get(h.id),{piece}=rods
  const held=()=>Array.from(rod.x.subarray(60,63)),before=held()
  rods.piece=(...now)=>{piece.apply(rods,now);places.push(held())}
  for(let i=1;i<=12;i++){const target=start.map((x,c)=>x+[2,0,.5][c]*i);rods.step(1/90,undefined,undefined,{id:h.id,index:20,target});last=target}
  assert.equal(rods.mended,0);assert.equal(places.length,12*choices.parts)
  // How far the held point goes in the first and in the second half of a step, once the pull is steady, and in the very first step.
  const way=k=>hypot(...places[k].map((x,c)=>x-(places[k-1]??before)[c]))
  return [0,1].map(half=>[6,7,8,9,10].reduce((sum,i)=>sum+way(2*i+half),0)/5).concat(way(0),way(1))
 }
 const jumps=halves(false),even=halves(true),told=list=>list.map(x=>x.toFixed(2)).join(' and ');console.log(`way of the held point in the halves of a step: ${told(jumps.slice(0,2))} mm behind a hand that jumps, ${told(even.slice(0,2))} behind an even one. In the first step: ${told(jumps.slice(2))}, and ${told(even.slice(2))}`)
 assert.ok(jumps[0]>3*jumps[1],'with jumps: '+jumps);assert.ok(even[0]<1.3*even[1]&&even[1]<1.3*even[0],'evenly: '+even)
 // A hand that has just taken the loc starts where it took it, not where it goes.
 assert.ok(even[2]<.6*jumps[2]&&even[2]<1.3*even[3],'in the first step: '+even.slice(2)+', with a jump '+jumps.slice(2))
})

test('the skin is read again at a place that has moved along it, and only there',()=>{
 // Under a loc the skin counts as flat. A tight loc moves by millimetres in one piece of time, and there the head has turned away.
 const {strands,make}=caseOf('head'),rods=make(strands),{ground}=rods,free=p=>ground.gap(p)
 let moved=0,same=0,worst=0
 for(const rod of rods.byId.values()){
  rods.feel(rod,1/180,.5)
  const near=[];for(let p=2*rod.stem+1;p<=2*rod.n;p++)if(rod.gap[p]<.5)near.push(p)
  if(!near.length)continue
  const old=rod.gap.slice(),p=near[0],n=Array.from(rod.face.subarray(3*p,3*p+3)),side=unit([n[1],-n[0],0]),home=rod.x.slice()
  /** Shifts the loc as a whole, looks again and puts it back. Gives the largest difference between what was read and the true distance at the places that are near. */
  const shift=way=>{
   for(let i=0;i<rod.x.length;i+=3)for(let c=0;c<3;c++)rod.x[i+c]=home[i+c]+way[c]
   rod.path+=hypot(...way);rods.again(rod)
   let off=0;for(const q of near){const spot=rods.spotOf(rod,rod.x,q,[0,0,0]),far=free(spot)-rods.radiusOf(rod,q);if(far<.8)off=max(off,rod.gap[q]===Infinity?9:abs(rod.gap[q]-far))}
   rod.x.set(home);return off
  }
  // 1 mm along the skin: still the old planes. 6 mm: new ones, which tell the true distance.
  shift(side);assert.deepEqual(rod.gap,old,rod.id+': read again after 1 mm');same++
  worst=max(worst,shift(side.map(v=>6*v)));moved++
  rods.feel(rod,1/180,.5)
  // Straight out of the plane by 3 mm the plane stays the same.
  const q=near[0],a=Array.from(rod.face.subarray(3*q,3*q+3)),gap=rod.gap[q];shift(a.map(v=>-3*v));assert.equal(rod.gap[q],gap,rod.id+': read again straight below')
 }
 assert.ok(moved>10&&same===moved,moved+' locs lie on the head');assert.ok(worst<.5,'the distance read is off by '+worst+' mm')
})

test('a loc slips through the fingers as far as they cannot hold what pulls before them against what pulls behind them',()=>{
 const {strands,make}=caseOf('pair'),rods=make(strands),h=strands[0],rod=rods.byId.get(h.id),{n}=rod,at=Array.from(rod.x.subarray(60,63)),{most}=rods.handAt(rod,{index:20,target:at})
 /** The hand is 3 mm further away than it can pull the loc. Gives the way that slips, and the joint in the hand after it. */
 const slip=(before,behind,index=20,way=[1,0,0])=>{
  const i=3*index,much=slipAt(rods.handAt(rod,{index,target:at}).stiff,most),grab={index,target:[0,1,2].map(c=>rod.x[i+c]+(much+3)*way[c]),slid:0,all:0,slips:true}
  rod.pull.fill(0);rod.pull[index-1]=before*most;if(index<n)rod.pull[index+1]=behind*most
  const told=rods.slide(rod,grab);assert.ok(abs(told-grab.slid)<1e-12);return [grab.slid,grab.index]
 }
 // All of the pull arrives before the fingers: 3 mm slip, whichever way the loc points behind them, also when it is folded in the hand.
 const along=unit([0,1,2].map(c=>rod.x[60+c]-rod.x[57+c]))
 for(const way of [along,along.map(v=>-v),[0,0,1]]){const [mm,index]=slip(1,0,20,way);near(mm,3,1e-9,'slip [mm]');near((index-20)*rod.long[20],3,1e-9,'joint in the hand')}
 // As tight behind the hand as before it: nothing for the fingers to hold. Half of it behind them: half of the way.
 assert.deepEqual(slip(1,1),[0,20]);near(slip(1,.5)[0],1.5,1e-9,'half the slip [mm]')
 // It never slips towards the root, and at the tip there is nothing left that could slip.
 assert.deepEqual(slip(0,1),[0,20]);assert.deepEqual(slip(1,0,n),[0,n])
})

// ---- The pull of the video ----

/** Pulls the left loc of the pair away from the head and brings the hand back to where it began. */
const pulled=(sim,index,mm)=>{
 const id='L01.06',at=sim.hold({kind:'loc',id,index}),{n}=sim.find(id),line=()=>sim.find(id).line,drag=q=>{sim.drag(at.map((v,c)=>v+n[c]*q));sim.integrate()}
 let largest=0
 for(let i=1;i<=60;i++)drag(mm*i/60)
 for(let i=0;i<30;i++)drag(mm)
 for(let i=59;i>=0;i--)drag(mm*i/60)
 for(let i=0;i<45;i++)drag(0)
 // The hand can have slid along the loc. Where is the place that it holds now?
 const arc=sim.grip.index,j=min(line().length-2,Math.floor(arc)),place=line()[j].map((v,c)=>v+(arc-j)*(line()[j+1][c]-v))
 return {slid:arc-index,gap:hypot(...place.map((v,c)=>v-sim.grip.at[c]))}
}
const far=(a,b)=>max(...a.map((p,i)=>hypot(...p.map((v,k)=>v-b[i][k])))),copy=sim=>structuredClone(sim.find('L01.06').line)

test('a light pull: with the hand back at its start the loc is back too, and so it stays',()=>{
 const sim=new Simulation(engine,'pair').open(),first=copy(sim),{slid,gap}=pulled(sim,6,14)
 assert.equal(slid,0)
 assert.ok(gap<.05,'the loc is '+gap+' mm away from the hand')
 sim.letGo();let last=copy(sim),largest=0,steps=0
 while(sim.playing&&steps<4000){sim.integrate();const now=copy(sim);largest=max(largest,far(now,last));last=now;steps++}
 assert.ok(!sim.playing,'the clock must stop by itself')
 assert.ok(largest<1,'largest step after letting go: '+largest)
 assert.ok(far(copy(sim),first)<.3,'at the end it lies '+far(copy(sim),first)+' mm from its old place')
})

test('the pull that once made the loc jump by 107 mm in one step: calm in the hand, calm after it, and back on the head',()=>{
 const sim=new Simulation(engine,'pair').open(),first=copy(sim)
 sim.play()
 for(let i=0;i<30;i++)sim.integrate()
 assert.ok(far(copy(sim),first)<1e-6,'time alone moves nothing')
 // The loc lies on the head. The hand first stands its stem up, and then it pulls.
 const {slid,gap}=pulled(sim,4,32)
 assert.ok(slid>.2&&slid<3,'at 14.8 N the hand slides along the loc, here by '+slid+' joints')
 assert.ok(gap<.5,'the loc is '+gap+' mm away from the hand')
 sim.letGo()
 // No point may be faster than a fall from as far as the loc hangs away, and the swing has to die down.
 const largest=[],{mass}=sim.solver.byId.get('L01.06');let last=copy(sim),away=far(last,first)
 for(let s=0;s<4;s++){let most=0;for(let i=0;i<90;i++){sim.integrate();const now=copy(sim);most=max(most,far(now,last));away=max(away,far(now,first));last=now}largest.push(most)}
 assert.ok(largest[0]<sqrt(2*9810*away)/90,`largest step ${largest[0]} mm, ${away} mm away from its place`)
 for(let s=1;s<4;s++)assert.ok(largest[s]<max(.05,largest[s-1]*.7),'the swing must die down, largest steps per second: '+largest)
 // After 4 s only the skin still creeps. Friction holds the loc beside its place, but it lies on the head as low as before.
 const up=last.reduce((sum,p,j)=>sum+mass[j]*(p[2]-first[j][2]),0)/mass.reduce((a,m)=>a+m,0)
 assert.ok(far(last,first)<30&&up<1,`the tip is ${far(last,first)} mm away, the weight lies ${up} mm higher`)
 sim.pause()
 assert.ok(far(copy(sim),last)<1e-6,'stopping the clock must not move it')
})

test('a held loc answers to a movement of its neck as it says it will',()=>{
 // The neck gets a clamp instead of its root hairs. It is moved and turned by a little to both sides, the loc finds its balance with it, and what it puts on the clamp changes.
 const id='R01.06',t=1/30,apart=[0,0,0]
 for(const [index,way,mm] of [[10,[1,0,.5],25],[12,[1,0,.5],60],[3,[1,0,.5],20],[3,[0,1,1],5]]){
  const sim=new Simulation(engine,'pair').open(),at=sim.hold({kind:'loc',id,index}).slice(),u=unit(way)
  for(let i=1;i<=35;i++){sim.drag(at.map((x,c)=>x+u[c]*mm*min(1,i/15)));sim.integrate()}
  const {solver}=sim,rod=solver.byId.get(id),grab=solver.held.get(rod),told=solver.answer(id,t),{neck}=rod,keep=['x','across','pull','shift','turn'].map(k=>[k,Array.from(rod[k])]),from=Object.fromEntries(keep),hard=1e6
  const after=([a,b,c,d],[w,x,y,z])=>[a*w-b*x-c*y-d*z,a*x+b*w+c*z-d*y,a*y-b*z+c*w+d*x,a*z+b*y-c*x+d*w]
  const load=moved=>{
   for(const [k,list] of keep)rod[k].set(list)
   const goal=after([1,...moved.slice(3).map(x=>x/2)],from.turn)
   rod.neck={origin:neck.origin,rest:neck.rest,push(shift,turn,push,hold){
    const [w,...left]=after(goal,[turn[0],-turn[1],-turn[2],-turn[3]])
    hold.fill(0);for(let k=0;k<3;k++){hold[7*k]=hard;hold[7*(k+3)]=100*hard;push[k]=hard*(from.shift[k]+moved[k]-shift[k]);push[3+k]=200*hard*left[k]/w}
   }}
   let way=1;for(let k=0;k<60&&way>1e-10;k++){rod.gather(t,choices.fade*sim.settings.damping);solver.stand(rod);solver.touch(rod);solver.tie(rod);solver.grip(rod,grab,true);rod.work();way=rod.move()}
   assert.ok(way<1e-8,'the loc finds its balance');return Array.from(rod.gives)
  }
  solver.ground.run(()=>{
   const change=Array.from({length:6},(_,c)=>{const h=c<3?1e-3:1e-4,q=s=>Array.from({length:6},(_,k)=>k===c?s*h:0),plus=load(q(1)),minus=load(q(-1));return plus.map((x,r)=>(minus[r]-x)/(2*h))})
   // Turned first one way and then the other, or the other way round, a body ends in two poses. The mean of both is the change that an energy has.
   for(const [b,rows,cols] of [[0,0,0],[1,0,3],[2,3,3]]){
    let most=0,off=0
    for(let r=rows;r<rows+3;r++)for(let c=cols;c<cols+3;c++){const real=(change[c][r]+change[r][c])/2;most=max(most,abs(real));off=max(off,abs(real-told[6*r+c]))}
    apart[b]=max(apart[b],off/most)
   }
  })
  rod.neck=neck
 }
 console.log(`answer of a held loc against small differences, largest gap as a share of the largest part: moving ${(100*apart[0]).toFixed(1)} %, between moving and turning ${(100*apart[1]).toFixed(1)} %, turning ${(100*apart[2]).toFixed(1)} %`)
 assert.ok(apart[0]<.04&&apart[1]<.06&&apart[2]<.06,'differences: '+apart)
})

test('every cut and assumption of this file is written down',()=>{
 for(const {id,where,what,why,effect,evidence} of limits){assert.ok([id,where,what,why,effect].every(x=>typeof x==='string'&&x.length>3),id);assert.ok(['measured','derived','assumption'].includes(evidence),id)}
 assert.equal(new Set(limits.map(l=>l.id)).size,limits.length)
})
