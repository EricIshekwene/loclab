// One hair against the published numbers and against independent solutions.
// Run: node lab/scalp/strand.test.mjs
import assert from 'node:assert/strict'
import {uniform} from '../cycles.js'
import {constantsOf,defaults,normalQuantile} from './evidence.js'
import {coilForce,coilRatio,coilScale,fibreState,gramForce,hairLaw,limits,makeTies,poreDraw,slipLaw,slipTravel,stressAt,stretchAt,stubRetreat,tentTravel,testLength,wetnessAt} from './strand.js'

const settings=defaults(),fixed=constantsOf(),{abs,exp,log,PI,sqrt}=Math
const near=(value,wanted,tolerance,text)=>assert(abs(value-wanted)<=tolerance,`${text}: ${value}, wanted ${wanted} +- ${tolerance}`)
const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
const spread=list=>{const m=mean(list);return sqrt(mean(list.map(x=>(x-m)**2)))}

/** Root records with the published spreads, as the follicle module makes them.
 * @param {number} count - number of hairs [none]
 * @param {number} seed - picks the person [none]
 * @param {number} person - factor on the hold of all hairs of this person [ratio]
 * @returns {object} u, v, wide, thin, holdFactor, phase [rad, um, ratio, none]
 * @equation hold factor = person x exp(0.2 z); width = 98 exp(0.15 (0.89 a + 0.45 b)), thickness = 58 exp(0.15 (0.89 a - 0.45 b))
 * @source scalp plan L8 and L11
 * @limits for tests only
 */
function records(count,seed,person=1){
 const draw=(i,salt)=>uniform(seed,i,salt)+2**-33,array=f=>Float64Array.from({length:count},(_,i)=>f(i))
 // As in the root records: both sides share 80 % of their variance.
 const side=(sign,i)=>exp(settings.hairSpread*(sqrt(.8)*normalQuantile(draw(i,1))+sign*sqrt(.2)*normalQuantile(draw(i,6))))
 return {u:array(i=>.2*draw(i,2)),v:array(i=>.2*draw(i,3)),wide:array(i=>settings.hairWide*side(1,i)),thin:array(i=>settings.hairThin*side(-1,i)),
  holdFactor:array(i=>person*exp(settings.holdHairSpread*normalQuantile(draw(i,4)))),
  phase:array(i=>{const p=100*draw(i,5);return p<settings.readyShare?3:p<settings.restingShare?2:p<settings.restingShare+2?1:0})}
}

// 1. Curl, against the worked example of research file 06 (85 x 49 um, curl radius 0.93 mm).
const fibre=fibreState(settings),[wide,thin]=[.085,.049],area=PI/4*wide*thin
const scale=coilScale(fibre.modulus*PI*wide*thin**3/64,fixed.coilRest,settings.curlRadius)
const coil=[.7,.9,.99].map(x=>1000*coilForce(x,fixed.coilRest,scale))
near(coil[0],.5,.05,'curl force at 0.7 [mN]');near(coil[1],2.2,.1,'curl force at 0.9 [mN]');near(coil[2],17,.5,'curl force at 0.99 [mN]')
for(const x of [.4,.7,.9,.99,.999])near(coilRatio(coilForce(x,.39,scale),.39,scale),x,1e-12,'curl law and its inverse')
const flow=fibre.yieldStress*area/gramForce,snap=fixed.breakStress*area/gramForce
near(flow,38,.6,'force at which the example hair starts to flow [gf]');near(snap,59,.6,'force that snaps the example hair [gf]')
for(const stress of [1,100,115,120,130,160,200])near(stressAt(stretchAt(stress,fibre),fibre),stress,1e-9,'stretch law and its inverse')
near(stressAt(.45,fibre),176,6,'stress at the breaking stretch [MPa] against 06-007')

// 2. Slide and tent, against 05-55 (hair and skin together moved 1.9 mm at 2 grams), 06-047 and 02-P03.
const first20mN=settings.slipAt20mN-tentTravel(fixed.slipLoad)
for(const hold of [.05,.1,.26,.41,.8]){
 const law=slipLaw(hold,first20mN,settings.slipAtRelease)
 near(slipTravel(.0196,law)+tentTravel(.0196),1.9,1e-9,'travel of hair and skin at 2 grams [mm]');near(slipTravel(hold,law),2.5,1e-9,'travel at release [mm]')
}
near(slipTravel(.0196,slipLaw(.003,1.8,3.5)),1.8,1e-9,'a nearly loose root still follows the measured point')
near(fixed.tentForce/.1,32.8/60.4,1e-3,'head skin against forearm skin in the same suction cup')
near(tentTravel(fixed.tentForce),.75,.003,'height of the skin tent [mm]')
near(tentTravel(2*fixed.tentForce),.75*2**(1/1.4),.004,'height of the skin tent at twice the pull [mm]')
near(tentTravel(.5*fixed.tentForce,1),.75*.5**(1/1.4)-.5*fixed.tentForce,.003,'the mesh gives a part of the tent [mm]')
let last=0
for(let f=0;f<1;f+=.001){const t=tentTravel(f,8);assert(t>=last-1e-15,'the tent never shrinks under a growing pull');last=t}

// 3. The whole chain: table against exact law, inverse, slope, energy.
const hairs=hairLaw(records(700,11),settings),count=700
const contour=Float64Array.from({length:count},(_,i)=>8+25*uniform(5,i,6)),rest=contour.map((_,i)=>.39+.5*uniform(6,i,7))
const ties=makeTies({hairs,contour,rest,sheetGive:2}),distance=new Float64Array(count),force=new Float64Array(count),stiffness=new Float64Array(count)
let worst=0,worstSmall=0,worstSlope=0,worstInverse=0,asked=0
const other=new Float64Array(count),scrap=new Float64Array(count)
for(let round=0;round<120;round++){
 for(let i=0;i<count;i++){
  const pull=5e-5*(1.6*hairs.yieldN[i]/5e-5)**uniform(round,i,8)*(round%10?1:.01)
  scrap[i]=pull;distance[i]=ties.extension(i,pull)
 }
 ties.at(distance,force,stiffness)
 for(let i=0;i<count;i++){
  asked++
  if(scrap[i]>=5e-5)worst=Math.max(worst,abs(force[i]/scrap[i]-1));else worstSmall=Math.max(worstSmall,abs(force[i]-scrap[i]))
  if(round<4)worstInverse=Math.max(worstInverse,abs(ties.forceAt(i,distance[i])/scrap[i]-1))
 }
 const h=1e-6,low=new Float64Array(count)
 ties.at(distance.map(d=>d+h),other,scrap);ties.at(distance.map(d=>d-h),low,scrap)
 for(let i=0;i<count;i++)if(low[i]>0&&(other[i]<hairs.yieldN[i]||low[i]>hairs.yieldN[i]))worstSlope=Math.max(worstSlope,abs((other[i]-low[i])/(2*h)/stiffness[i]-1))
}
assert(worst<2e-4,`table error ${worst}`);assert(worstSmall<1e-8,`table error of tiny pulls ${worstSmall} N`)
assert(worstInverse<1e-9,`inverse ${worstInverse}`);assert(worstSlope<1e-3,`slope ${worstSlope}`)
for(let i=0;i<40;i++){
 let before=-1
 distance.fill(0)
 for(let k=0;k<=400;k++){
  distance[i]=(ties.start(i)-1+k*(ties.extension(i,1.5*hairs.yieldN[i])-ties.start(i)+1)/400)
  ties.at(distance,force,stiffness)
  assert(force[i]>=before&&stiffness[i]>=0,'the pull never falls while the hair is drawn out');before=force[i]
  assert((force[i]===0)===(distance[i]<=ties.start(i)),'a loose hair pulls with exactly nothing')
 }
 // Energy against a plain sum of force times distance.
 if(i>7)continue
 const end=ties.extension(i,.2),from=ties.start(i),steps=1500
 let sum=0
 for(let k=0;k<steps;k++)sum+=ties.forceAt(i,from+(k+.5)*(end-from)/steps)*(end-from)/steps
 assert(abs(ties.energy(i,end)/sum-1)<3e-3,`energy ${ties.energy(i,end)} against ${sum}`)
}
for(let i=0;i<count;i++)distance[i]=ties.extension(i,.02*uniform(9,i,9))
let quickest=Infinity
for(let trial=0;trial<30;trial++){
 const begin=performance.now()
 for(let k=0;k<20;k++)ties.at(distance,force,stiffness)
 quickest=Math.min(quickest,(performance.now()-begin)/20)
}
assert(quickest<.3,`700 hairs took ${quickest} ms`)
const split=ties.parts(0,.2)
near(split.coil+split.stretch+split.slip+split.tent,ties.extension(0,.2)-ties.start(0),1e-12,'the four parts add up')

// 4. Holds and snapping forces of 10,000 hairs of 200 people, against 05-12, 06-007, 06-009, 06-010 and 05-17.
// The published forces (65 +- 13 and 36 +- 8 gf) belong to thinner hair. By area and stress they are 80 +- 16 and 52 +- 12 gf for a hair of 98 x 58 um.
const grams=[],sound=[],weakOnes=[],everyone=200*50
let snapped=0,shortSnapped=0
for(let person=0;person<200;person++){
 const many=records(50,1000+person,exp(settings.holdPersonSpread*normalQuantile(uniform(77,person,1)+2**-33)))
 const law=hairLaw(many,settings,{contour:new Float64Array(50).fill(testLength)}),short=hairLaw(many,settings,{contour:new Float64Array(50).fill(12)})
 for(let i=0;i<50;i++){
  if(many.phase[i]!==3)grams.push(law.hold[i]/gramForce)
  ;(law.weak[i]?weakOnes:sound).push(law.breakN[i]/gramForce)
  if(law.breakN[i]<law.hold[i])snapped++
  if(short.breakN[i]<short.hold[i])shortSnapped++
  assert(law.breakAt[i]>0&&law.breakAt[i]<testLength,'a hair snaps between pore and loc')
  if(many.phase[i]===3)assert(law.hold[i]>0&&law.hold[i]<=.005,'a hair that is ready to fall holds at most 5 mN')
 }
}
near(mean(grams),39.9,1.2,'mean hold of single hairs [gf] against 05-12');near(spread(grams),10.8,1,'spread of the hold [gf] against 05-12')
const usualArea=PI/4*.098*.058
near(mean(sound),fixed.breakStress*usualArea/gramForce,1.6,'mean snapping force of sound hairs [gf] against 176 MPa of 06-007');near(spread(sound)/mean(sound),13/65,.015,'its spread against 06-009 [share]')
near(mean(weakOnes),fixed.yieldStress*usualArea/gramForce,1.6,'mean snapping force of weak hairs [gf] against the start of flow, 06-010');near(spread(weakOnes)/mean(weakOnes),8/36,.025,'its spread against 06-010 [share]')
near(weakOnes.length/everyone,.17,.015,'share of weak hairs per 50 mm against 06-011')
// Black African adults in the UK: hairs snapped in 3 of 12 people while about ten were pulled from each, so in about 3 % of the pulls (0.6 to 8 %).
near(shortSnapped/everyone,.03,.012,'share of pulls that snap the hair before the root lets go, against 05-17')
// The forces belong to the hair and not to the setting: hair as thin as in the study snaps at the forces that the study printed.
const slim=hairLaw({...records(4000,5),wide:new Float64Array(4000).fill(85),thin:new Float64Array(4000).fill(49)},{...settings,hairWide:85,hairThin:49}),strong=[...slim.breakN].filter((_,i)=>!slim.weak[i]),frail=[...slim.breakN].filter((_,i)=>slim.weak[i])
near(mean(strong)/gramForce,65,8,'snapping force of a hair of 85 x 49 um [gf] against 06-009');near(mean(frail)/gramForce,36,4,'the same for weak ones [gf] against 06-010')
// Roots give in proportion to their length.
const two=hairLaw({u:[.1,.1],v:[.2,.2],wide:[98,98],thin:[58,58],holdFactor:[1,1],phase:[0,2],rootLength:[3.4,1.25]},settings),way=(i,force)=>slipTravel(force,{length:two.slipLength[i],force:two.slipForce[i]})
near(way(0,two.hold[0]),2.5,1e-9,'travel of a usual growing root at release [mm]');near(way(1,two.hold[1]),2.5*1.25/3.4,1e-9,'travel of a resting root at release [mm]');assert(way(1,two.hold[1])<1.25,'a root cannot slide further than it is long')

// 5. Water: 06-057 (stiffness), 06-011 (early breaks), 06-020 (flow), 06-015 (snapping).
for(const [humidity,modulus] of [[60,3.8],[71,3.25],[82,2.9],[96,2.1],[100,1.65]]){
 const soft=fibreState({...settings,wetness:wetnessAt(humidity)}).modulus
 near((settings.hairModulus*1000-soft)/(settings.hairModulus*1000-1200),(3.8-modulus)/(3.8-1.65),.002,'loss of stiffness at '+humidity+' % humidity')
}
near(1-exp(-testLength*fibreState({...settings,wetness:wetnessAt(80)}).weakPerMm),.02,1e-9,'weak hairs at 80 % humidity')
const soaked=hairLaw(records(700,3),{...settings,wetness:1}),dry=hairLaw(records(700,3),settings)
assert(soaked.weak.every(w=>!w),'soaked hairs have no early breaks')
near(soaked.yieldN[5]/dry.yieldN[5],.45,1e-12,'force at which a wet hair starts to flow');near(soaked.fibre.modulus,1200,1e-9,'wet stiffness [MPa]')
near(1-exp(-120*dry.fibre.weakPerMm),1-.83**(120/50),1e-12,'share of weak hairs in a 120 mm piece')

// 6. The same person gives the same hairs, in any order; the next hair of a pore is another hair.
const twin=records(700,3),order=[...Array(700).keys()].reverse(),turned=Object.fromEntries(Object.entries(twin).map(([k,v])=>[k,Float64Array.from(order,i=>v[i])]))
const back=hairLaw(turned,settings)
for(const i of [0,1,350,699])assert(back.breakN[699-i]===dry.breakN[i]&&back.hold[699-i]===dry.hold[i],'numbers belong to the pore, not to the place in the list')
assert(poreDraw(twin,4,9,0)!==poreDraw(twin,4,9,1));near(stubRetreat(2,0),2,1e-12,'a stub starts where the hair snapped');assert(stubRetreat(2,1)<1.05&&stubRetreat(2,600)<.02)
for(const entry of limits)for(const key of ['id','where','what','why','effect','evidence'])assert(entry[key]?.length,'limits entry without '+key)
assert(limits.every(entry=>['measured','derived','assumption'].includes(entry.evidence)))
assert(new Set(limits.map(l=>l.id)).size===limits.length)

console.log(`strand: ok. curl ${coil.map(x=>x.toFixed(2)).join('/')} mN at 0.7/0.9/0.99 (published 0.5/2.2/17); flow ${flow.toFixed(1)} and snap ${snap.toFixed(1)} gf (38, 59); hold ${mean(grams).toFixed(1)} +- ${spread(grams).toFixed(1)} gf (39.9 +- 10.8); snap of 98 x 58 um hair ${mean(sound).toFixed(0)} +- ${spread(sound).toFixed(0)} gf, weak ${mean(weakOnes).toFixed(0)} +- ${spread(weakOnes).toFixed(0)} gf; snaps before the root lets go: ${(100*shortSnapped/everyone).toFixed(1)} % at 12 mm (05-17: about 3) and ${(100*snapped/everyone).toFixed(1)} % at 50 mm; table error ${(100*worst).toFixed(3)} %, 700 hairs in ${quickest.toFixed(3)} ms`)
