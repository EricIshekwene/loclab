// Is the pull of a hand the right one, and does it grow as fast as the file says?
// Values and slopes against small differences, the law of a bent loc against two that are known.
//
//   node --test lab/scalp/grip.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {Taut,choices,gapAt,limits,pointPull,pullOf,pushesBack,slipAt,springOf} from './grip.js'
import {uniform} from '../cycles.js'

const {abs,cos,exp,hypot,log,max,min,pow,sin,sqrt}=Math
const draw=(i,salt)=>uniform('grip',i,salt),wide=(low,high,x)=>low*pow(high/low,x),spread=x=>wide(.01,20,x),near=(a,b,limit,what)=>assert(abs(a-b)<=limit,`${what}: ${a} against ${b}`)
const settings={locPull:4,gripLimit:14.8}

test('a loc in the fingers is a spring, and a hair between loc and hand makes it softer',()=>{
 assert.deepEqual(springOf(0,settings),{long:0,stiff:40,most:14.8});near(springOf(50,settings).stiff,8,1e-12,'50 mm of loc [N/mm]')
 const hair=springOf(50,settings,{length:12,give:.5,limitN:.6})
 assert.equal(hair.long,12);assert.equal(hair.most,.6);near(1/hair.stiff,1/8+.5,1e-12,'both give way one after the other [mm/N]')
 assert.equal(springOf(50,settings,{length:12,give:.5,limitN:90}).most,14.8,'the fingers slip before a strong hair snaps')
})

test('the pull grows without a jump or a corner up to the limit, and no further',()=>{
 for(let i=0;i<40;i++){
  const stiff=wide(.5,40,draw(i,1)),most=wide(.05,15,draw(i,2)),slip=slipAt(stiff,most),at=[0,0],pull=gap=>pullOf(gap,stiff,most,at)[0];let last=0
  for(let k=1;k<=130;k++){
   const gap=slip*k/100,here=pull(gap),slope=at[1],h=1e-6*slip,rise=(pull(gap+h)-pull(gap-h))/(2*h)
   near(slope,rise,2e-5*stiff,`slope at ${k} % of the way to the slip`);assert(here>=last&&here<=most,'never less for more way, never more than the limit');last=here
   if(gap*stiff<=(1-choices.soft)*most)near(here,stiff*gap,1e-12*most,'a plain spring below')
  }
  near(pull(slip),most,1e-12*most,'the limit is reached where the loc slips');near(at[1],0,1e-9*stiff,'there it grows no more');assert.equal(pull(-1),0,'a hand does not push')
 }
})

/** Energy of a spring from a point of a body to a hand, after the body has moved. Its coordinates are three shifts and three parts of a turn about the middle of the body. */
const energy=({arm,hand,stiff,most,long},q)=>{
 const angle=hypot(...q.slice(3)),axis=angle?q.slice(3).map(x=>x/angle):[1,0,0],c=cos(angle),s=sin(angle),dot=axis.reduce((sum,x,k)=>sum+x*arm[k],0)
 const cross=[axis[1]*arm[2]-axis[2]*arm[1],axis[2]*arm[0]-axis[0]*arm[2],axis[0]*arm[1]-axis[1]*arm[0]]
 const gap=hypot(...arm.map((x,k)=>hand[k]-q[k]-(x*c+cross[k]*s+axis[k]*dot*(1-c))))-long
 // The pull is a parabola of the gap in the round corner, so three places give its area exactly.
 const edge=(1-choices.soft)*most/stiff,at=[0,0],pull=x=>pullOf(x,stiff,most,at)[0]
 return gap<=edge?stiff*gap*gap/2:stiff*edge*edge/2+(gap-edge)/6*(pull(edge)+4*pull((edge+gap)/2)+pull(gap))
}

test('a pull at one point loads the body, and answers its movements, as its energy says',()=>{
 for(let i=0;i<60;i++){
  const arm=[3,4,5].map(s=>30*(draw(i,s)-.5)),way=[6,7,8].map(s=>draw(i,s)-.5),size=hypot(...way),stiff=wide(1,40,draw(i,9)),most=wide(.5,15,draw(i,10)),long=i%2?8*draw(i,11):0
  // Half of them in the plain part of the spring, half in the round corner.
  const gap=(i%4<2?.1+.75*draw(i,12):.92+.15*draw(i,12))*most/stiff,far=long+gap,dir=way.map(x=>x/size),hand=arm.map((x,k)=>x+far*dir[k]),at=pullOf(gap,stiff,most,[0,0])
  const own=pointPull({size:at[0],hard:at[1],far,way:dir,arm}),spring={arm,hand,stiff,most,long},h=q=>q<3?1e-3*gap:1e-3*gap/hypot(...arm)
  const moved=(list)=>{const q=[0,0,0,0,0,0];for(const [k,x] of list)q[k]+=x;return energy(spring,q)},unit=k=>k<3?1:hypot(...arm)
  for(let r=0;r<6;r++){
   near(own.load[r],-(moved([[r,h(r)]])-moved([[r,-h(r)]]))/(2*h(r)),3e-4*most*unit(r),`load ${r}`)
   for(let c=0;c<6;c++){
    const a=h(r),b=h(c),bend=(moved([[r,a],[c,b]])-moved([[r,a],[c,-b]])-moved([[r,-a],[c,b]])+moved([[r,-a],[c,-b]]))/(4*a*b)
    near(own.stiff[6*r+c],bend,4e-3*stiff*unit(r)*unit(c),`stiffness ${r}, ${c} of pull ${i}`)
   }
  }
 }
})

test('a held loc pulls at the neck as it does now, and for every other distance the search ends',()=>{
 let fewest=99,highest=0,asked=0
 for(let i=0;i<400;i++){
  const stiff=wide(1,40,draw(i,21)),most=draw(i,22)<.3?wide(.01,1,draw(i,23)):14.8,share=.3+.7*draw(i,24),base=most*wide(1e-3,.99,draw(i,25)),slack=wide(1e-4,20,draw(i,26)),power=.3+2.7*draw(i,27)
  // A loc whose slack goes away with this power: its pull and its stiffness at this moment.
  const r=choices.soft,y=base/most,gap=(y<=1-r?y:1+r-2*sqrt(r*(1-y)))*most/stiff,at=pullOf(gap,stiff,most,[0,0]);near(at[0],base,1e-9*most,'the way that belongs to a pull')
  const law=new Taut({stiff,most,gap,over:gap-slack,pull:base,hard:1/(1/at[1]+power*slack/base),share})
  near(law.power,base<choices.least?law.power:power,1e-6*power,'the power is found from the stiffness')
  if(base<choices.least)continue
  near(law.pull(gap-slack),share*base,1e-7*share*most,'the pull at the present distance');near(law.slope,share/(1/at[1]+power*slack/base),1e-6*share*stiff,'and its growth')
  let last=0
  for(const way of [-3,-1,-.3,-.01,.01,.3,1,3]){
   const over=gap-slack+way*max(.05,min(5,slack)),now=law.pull(over),{slope,rounds}=law,h=1e-5*max(.05,min(5,slack))
   assert(rounds<choices.tries-1,`the search had not ended after ${rounds} rounds`);if(rounds){asked++;fewest=min(fewest,rounds);highest=max(highest,rounds)}
   assert(now>=last-1e-12*most&&now<=share*most*(1+1e-12),'a longer way pulls harder, never harder than the fingers hold');last=now
   const rise=(law.pull(over+h)-law.pull(over-h))/(2*h);near(slope,rise,1e-3*share*stiff,`slope of case ${i}, ${way} beside the present distance`)
  }
 }
 console.log(`${asked} searches ended after ${fewest} to ${highest} rounds`)
 const stated=limits.find(({id})=>id==='grip-tries').effect.match(/after (\d+) to (\d+) rounds/).slice(1).map(Number)
 assert(fewest>=stated[0]&&highest<=stated[1],`limits say ${stated[0]} to ${stated[1]} rounds, here it were ${fewest} to ${highest}`)
})

test('from one moment the law finds the whole way of a stiff thread and of a hanging one',()=>{
 // A stiff thread whose end is bent off by an angle a is shorter by a^2 sqrt(B / T) / 4. One that hangs through under its weight w is shorter by w^2 L^3 / (24 T^2).
 const stiff=8,most=14.8,bent=pull=>.8**2*sqrt(17/pull)/4,hung=pull=>1.1e-4**2*150**3/(24*pull*pull)
 for(const [name,slack,power,now,others] of [['stiff',bent,.5,2,[.05,.3,1,5,12]],['hanging',hung,2,.02,[.004,.01,.05,1,12]]]){
  const rise=(slack(now*(1-1e-5))-slack(now*(1+1e-5)))/(2e-5*now),law=new Taut({stiff,most,gap:now/stiff,over:now/stiff-slack(now),pull:now,hard:1/(1/stiff+rise),share:1})
  near(law.power,power,1e-5,`power of a ${name} thread`)
  for(const pull of others)near(law.pull(pull/stiff-slack(pull)),pull,2e-4*pull,`pull of a ${name} thread [N]`)
 }
})

test('of a pressed loc the root gets only the part of the stiffness that pushes back',()=>{
 const arm=10,wide=[1,1,1,arm,arm,arm],times=(S,x)=>x.map((_,r)=>x.reduce((sum,y,c)=>sum+S[6*r+c]*y,0))
 for(let i=0;i<40;i++){
  // Six directions at right angles to each other, with turns measured at the arm, and a stiffness along each: some pull the root on.
  const ways=[]
  for(let k=0;k<6;k++){
   const v=Array.from({length:6},(_,c)=>draw(i,40+6*k+c)-.5)
   for(const w of ways){const dot=v.reduce((sum,x,c)=>sum+x*w[c],0);for(let c=0;c<6;c++)v[c]-=dot*w[c]}
   const size=hypot(...v);ways.push(v.map(x=>x/size))
  }
  const hard=ways.map((_,k)=>(i%4&&draw(i,90+k)<.4?-1:1)*spread(draw(i,100+k))),S=new Float64Array(36),top=max(...hard.map(abs))
  for(let r=0;r<6;r++)for(let c=0;c<6;c++)for(let k=0;k<6;k++)S[6*r+c]+=hard[k]*ways[k][r]*ways[k][c]*wide[r]*wide[c]
  const own=pushesBack(S,arm)
  for(let k=0;k<6;k++){
   // A small way along one of the six: the answer is its own stiffness, or nothing where that is negative.
   const answer=times(own,ways[k].map((x,c)=>x/wide[c]))
   answer.forEach((x,r)=>near(x/wide[r],max(0,hard[k])*ways[k][r],1e-10*top,`direction ${k} of stiffness ${i}, ${hard[k]} N/mm`))
  }
  if(hard.every(x=>x>0))own.forEach((x,k)=>near(x,S[k],1e-10*top*arm*arm,'a root that only pushes back keeps all of it'))
 }
})

test('a way from neck to hand that is longer than the loc is no pull',()=>{
 // The way over a head that was guessed 5 mm too long: the loc pulls with 0.4 N, not with the 5 mm times 8 N/mm.
 const law=new Taut({stiff:8,most:14.8,gap:.05,over:5,pull:.4,hard:8,share:1})
 near(law.pull(5),.4,1e-12,'pull now [N]');near(law.pull(5.1),1.2,1e-12,'0.1 mm further [N]');near(law.pull(4.9),0,1e-12,'0.1 mm back it is slack')
 // In the stiff piece at the root nothing can be slack, however the numbers of the last step differ.
 const firm=new Taut({stiff:8,most:14.8,gap:.5,over:.2,pull:4,hard:8,share:1,straight:true});near(firm.pull(.2),4,1e-12,'pull now [N]');near(firm.pull(.3),4.8,1e-12,'and as stiff as the hand [N]')
})

test('of a loc that is bent tightly in the hand only a part of the pull arrives, and the law starts there',()=>{
 // A pull through the head on a one-year loc: the hand pulls as hard as it can hold, 0.18 N of it arrive at the root. The law once started at the 14.8 N, and the scalp looked for its balance for seconds.
 const stiff=21.1,most=14.8
 for(const pull of [.18,.02,3,13.9])for(const over of [-.5,-12]){
  const gap=gapAt(most*.9999,stiff,most),law=new Taut({stiff,most,gap,over,pull,hard:.05,share:1})
  near(law.pull(over),pull,1e-6*most,`pull now, ${over} mm before the loc is straight [N]`);assert(law.pull(over+1)>pull&&law.pull(over-1)<pull)
 }
 for(let i=0;i<200;i++){const stiff=wide(.5,40,draw(i,51)),most=wide(.05,15,draw(i,52)),pull=most*draw(i,53);near(pullOf(gapAt(pull,stiff,most),stiff,most,[0,0])[0],pull,1e-12*most,'there and back [N]')}
 near(gapAt(most,stiff,most),slipAt(stiff,most),1e-12,'the largest pull belongs to the place where the loc slips [mm]')
})

test('a loc without slack is the spring of the hand alone',()=>{
 const law=new Taut({stiff:8,most:14.8,gap:.5,over:.5,pull:4,hard:8,share:.9})
 near(law.pull(1),.9*8,1e-12,'pull [N]');near(law.slope,.9*8,1e-12,'growth [N/mm]');assert.equal(law.pull(-1),0);assert.equal(law.pull(100),.9*14.8);assert.equal(law.slope,0)
 // Nothing is known yet about a loc that hardly pulls.
 assert.equal(new Taut({stiff:8,most:14.8,gap:0,over:-3,pull:0,hard:0,share:1}).power,choices.slack)
 near(log(exp(1)),1,1e-15,'numbers')
})
