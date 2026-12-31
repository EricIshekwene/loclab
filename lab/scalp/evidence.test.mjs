// Checks the list of numbers. Run: node lab/scalp/evidence.test.mjs
// Part 1: every entry is complete, honest in form and can be traced to a page.
// Part 2: defaults are compared with the numbers printed in their sources, and derived ones are computed again.
// Part 3: settings from outside, random draws and locks.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkSettings,constantsOf,defaults,descriptors,evidence,groups,layerTable,layoutTable,limits,normalQuantile,normalShare,pressTable,randomize,references,relations} from './evidence.js'

const {abs,exp,hypot,log,max,min,PI,round,sqrt}=Math
const near=(found,wanted,room,what)=>assert(abs(found-wanted)<=room,`${what}: ${found}, expected ${wanted} within ${room}`)
const base=defaults(),fixed=constantsOf(),keys=Object.keys(base)
const text=readFileSync(new URL('./evidence.js',import.meta.url),'utf8')

// ---------------------------------------------------------------- part 1: the list itself

// The other modules are written against these names and defaults (plan, section 5).
const contract={scalpThickness:1,skinTension:.0166,skinLock:13.9,skinStretch:1.05,skinShear:.003,skinSoftness:8.6,liftLock:4,pressStiffness:1,fatShear:2,
 slideFree:6,slideResistance:.15,slideLock:1,scalpMass:.28,slideDamping:.6,relaxFastShare:.48,relaxFastTime:4,relaxSlowShare:.47,relaxSlowTime:270,
 exitBlend:.75,exitScatter:8,directionScatter:25,bulbDepth:2.65,bulbDepthSpread:.36,follicleTurn:1,bulbHook:1,unitDensity:78,restingShare:18,readyShare:.8,
 holdGrowing:.41,holdResting:.26,holdPersonSpread:.1,holdHairSpread:.2,slipAt20mN:1.9,slipAtRelease:2.5,breakNormal:80,breakNormalSpread:16,breakWeak:52,
 breakWeakSpread:12,weakShare:.17,hairModulus:2.7,hairWide:98,hairThin:58,hairSpread:.15,curlRadius:.93,wetness:0,gripLimit:14.8,locPull:4,locBend:2,locFriction:.3,locHold:26,padWidth:16,
 skinFrictionStart:.5,skinFriction:.4,bladeEdge:.5,skinTone:30,skinToneSpread:2.5,oil:60,flakes:.2,poreVisibility:.7}
assert.deepEqual(base,contract)

const kinds=['measured','derived','assumption'],count={}
for(const [key,entry] of Object.entries(evidence)){
 for(const field of ['group','title','unit','kind','who','source','url','note'])assert(typeof entry[field]==='string'&&entry[field].trim(),`${key}.${field} is empty`)
 for(const field of ['value','min','max'])assert(Number.isFinite(entry[field]),`${key}.${field} is not a number`)
 assert(kinds.includes(entry.kind),`${key}: ${entry.kind}`)
 assert(entry.group in groups,`${key}: unknown group ${entry.group}`)
 assert(/^https:\/\/\S+$/.test(entry.url),`${key}: ${entry.url}`)
 assert(entry.min<=entry.value&&entry.value<=entry.max,`${key}: default outside its range`)
 assert(entry.rows.length&&entry.rows.every(row=>references[row]),`${key}: a row has no citation`)
 assert(entry.spread.text,`${key}: no sentence about its spread`)
 // A number that nobody measured may not call itself measured or derived, and its link must say that it is only the nearest reading.
 if(entry.who.startsWith('nobody')){
  assert.equal(entry.kind,'assumption',`${key}: nobody measured it, so it is an assumption`)
  assert(entry.source.startsWith('Nearest reading: '),key)
 }
 assert(Object.isFrozen(entry),`${key} can be changed by accident`)
 const kind=(entry.setting?'settings ':'fixed ')+entry.kind
 count[kind]=(count[kind]??0)+1
}
for(const key of keys){
 const {value,min:low,max:high,step,spread}=evidence[key]
 for(const place of [value,high])near((place-low)/step,round((place-low)/step),1e-6,`${key}: ${place} on the grid of the slider`)
 if(spread.shape==='normal')assert(spread.sd>0,key)
 else if(spread.shape==='lognormal')assert(spread.sigma>0&&value>0,key)
 else assert(['uniform','loguniform'].includes(spread.shape)&&low<=spread.low&&spread.low<spread.high&&spread.high<=high,`${key}: spread outside the slider`)
}
for(const [row,{what,found,who,source,url}] of Object.entries(references))assert(what&&typeof found==='string'&&who&&source&&/^https:\/\/\S+$/.test(url),row)

// Words. Paper titles keep theirs, so the table of papers is left out.
const own=text.slice(0,text.indexOf('const papers='))+text.slice(text.indexOf('function refer(')),paragraph=/\bsafe|unsafe|damag|\bharm|\brisk|injur|danger/i.exec(own)
assert(!paragraph,`word that judges: ${paragraph?.[0]} near "${own.slice(paragraph?.index-40,paragraph?.index+40)}"`)
assert(!/[\u2014\u2013]/.test(text),'a long dash')
for(const {id,where,what,why,effect,evidence:kind} of limits)assert(id&&where&&what&&why&&effect&&kinds.includes(kind),id)
assert.equal(new Set(limits.map(({id})=>id)).size,limits.length)
for(const id of new Set(own.match(/evidence-[a-z]+(?:-[a-z]+)*/g)))assert(limits.some(entry=>entry.id===id),`${id} is named but not listed`)
console.log(`${keys.length} settings and ${Object.keys(fixed).length} fixed numbers, all traced to ${new Set(Object.values(references).map(({url})=>url)).size} pages:`,JSON.stringify(count))

// Panels for the interface: plain data, small groups, every setting once.
const panel=descriptors()
assert.deepEqual(JSON.parse(JSON.stringify(panel)),panel)
assert.deepEqual(panel.flatMap(({settings})=>settings.map(({key})=>key)).sort(),[...keys].sort())
assert(panel.every(({id,title,note,settings})=>/^[a-z-]+$/.test(id)&&title&&note&&settings.length>=1&&settings.length<=6))

// Region tables: the layers add up, the ranges hold, groups of hairs stay between 1 and 5.
let cells=0,seen=0
for(const [region,layers] of Object.entries(layerTable)){
 const {whole,skull,slide,...rest}=layers
 near(Object.values(rest).reduce((sum,{mm})=>sum+mm,0),whole.mm,.02,`${region}: layers against the whole`)
 for(const [layer,cell] of Object.entries(layers)){
  assert(cell.low<=cell.mm&&cell.mm<=cell.high&&kinds.includes(cell.kind)&&cell.how&&cell.rows.every(row=>references[row]),`${region}.${layer}`)
  assert(!cell.from||layerTable[cell.from][layer].mm===cell.mm,`${region}.${layer} is not a copy of ${cell.from}`)
  cells++
  seen+=cell.status==='M'
 }
}
for(const [region,{factor,factorLow,factorHigh,units,angle,angleLow,angleHigh,direction,rows,kinds:sure}] of Object.entries(layoutTable)){
 assert(factorLow<=factor&&factor<=factorHigh&&angleLow<=angle&&angle<=angleHigh,region)
 const inGroup=fixed.hairDensity*factor/units
 assert(inGroup>=1&&inGroup<=5,`${region}: ${inGroup} hairs in a group`)
 assert(direction.length===3&&(region==='crown'||hypot(...direction)>.5),region)
 for(const [column,list] of Object.entries(rows)){
  assert(list.every(row=>references[row])&&kinds.includes(sure[column]),`${region}.${column}`)
  assert(list.length||sure[column]==='assumption',`${region}.${column} has no row, so it must be an assumption`)
 }
}
for(const [region,{K,low,high,kind,rows}] of Object.entries(pressTable))assert(low<=K&&K<=high&&kinds.includes(kind)&&rows.every(row=>references[row]),region)
near(cells,77,0,'cells of the layer table')
near(seen,Number(/evidence-layers: (\d+) of 77/.exec(text)[1]),0,'measured cells, as written above the table')
console.log(`layers add up in 7 regions; ${seen} of ${cells} cells were measured in their own region`)

// ---------------------------------------------------------------- part 2: against the sources

/** First, second or third number that a source printed, as copied into the citation.
 * @param {string} row - row of the research tables [none]
 * @param {number} place - which number of the text, 0 is the first [none]
 * @returns {number} the printed number [unit inside `found`]
 */
const printed=(row,place=0)=>Number(references[row].found.match(/\d+(?:\.\d+)?/g)[place])

// Settings called measured: the default must be the printed number, rounded. [row, place, factor to our unit, room]
const measured={relaxSlowTime:['02-V02',0,1,0],unitDensity:['04-U38',0,1,.5],restingShare:['04-G01',0,1,0],slipAt20mN:['05-55',0,1,0],
 weakShare:['06-011',0,.01,0],hairModulus:['06-006',0,.001,.05],hairWide:['04-S01',0,1,3],gripLimit:['07-H20',0,1,.05],oil:['08-R16',0,1,1]}
for(const [key,[row,place,factor,room]] of Object.entries(measured)){
 assert(evidence[key].rows.includes(row),`${key} does not name ${row}`)
 near(base[key],printed(row,place)*factor,room+1e-9,key)
}
near(base.hairWide*base.hairThin*PI/4,printed('04-S04'),.05*printed('04-S04'),'area of the oval hair [um2]')
// These have no single number in the citation. The edge radius is the smallest of the cutting test, 0.5 um.
const byHand=['hairThin','bladeEdge']
assert.deepEqual(keys.filter(key=>evidence[key].kind==='measured').sort(),[...Object.keys(measured),...byHand].sort(),'every measured setting is compared here')
for(const [key,row,factor] of [['growthRate','04-G03',.001],['openingWidth','03-W10',.001],['whorlBehind','04-W09',10],['whorlClockwise','04-W01',.01],['razorForce','06-035',.001],
 ['wetModulus','06-003',1],['bundleCutBase','06-137',1],['skinDensity','01-L155',1],['fatDensity','01-L156',1],['fibreDensity','07-W15',1],['breakStress','06-007',1],['regrowthDays','05-95',1]])
 near(fixed[key],printed(row)*factor,.035*printed(row)*factor,key)

// Derived settings, computed again from the printed numbers.
const men=109,women=93
near((printed('01-L122')*men+printed('01-L123')*women)/(men+women)/2,base.slideFree,.3,'free slide: half of the travel at the back of the head [mm]')
near(printed('04-T01')*1e-4*5.7e-3*1000,base.scalpMass,.005,'mass of the scalp [kg]')
near(.002*(layerTable.vertex.dermis.mm),base.skinShear,1e-4,'shear stiffness of the skin [N/mm]')
near(100*printed('05-80')/55,base.readyShare,.01,'hairs ready to fall [%]')
near(2*sqrt(printed('09-F27')*100/PI),base.padWidth,.6,'width of the fingertip [mm]')
near(base.skinFrictionStart*.85,base.skinFriction,.03,'sliding grip')
// One turn of a 4C coil holds 6.34 mm of hair and is 2.45 mm high: a regular spring of this radius.
const turn=printed('06-146'),pitch=turn*fixed.coilRest
near(sqrt(turn**2-pitch**2)/(2*PI),base.curlRadius,.01,'curl radius [mm]')
// Hold: growing and resting hairs mixed must give what was measured on 12 Black African adults, 39.9 gf with SD 10.8 to 10.9.
const gramForce=9.81e-3,resting=base.restingShare/100,wide=exp((base.holdPersonSpread**2+base.holdHairSpread**2)/2)
const mean=wide*((1-resting)*base.holdGrowing+resting*base.holdResting),square=wide**4*((1-resting)*base.holdGrowing**2+resting*base.holdResting**2)
near(mean/gramForce,printed('05-12'),.5,'mean hold of all hairs [gf]')
near(sqrt(square-mean**2)/gramForce,(printed('05-12',2)-printed('05-12',1))/2,.5,'SD of the hold [gf]')
near(base.holdResting/base.holdGrowing,printed('05-02')/printed('05-01'),.01,'resting over growing')
// Snapping: the stress at which a hair snaps, or starts to flow, times the area of the usual hair. The spreads keep their share of the force in the study.
const oval=base.hairWide*base.hairThin*PI/4*1e-6
near(base.breakNormal,printed('06-007')*oval/gramForce,.5,'snapping force of a sound hair [gf]')
near(base.breakWeak,fixed.yieldStress*oval/gramForce,.5,'snapping force of a weak hair [gf]')
for(const [key,row] of [['breakNormal','06-009'],['breakWeak','06-010']])near(base[`${key}Spread`]/base[key],printed(row,2)/printed(row)-1,.01,`${key}: spread over force`)
// Tent of one hair: 0.1 N for 0.75 mm on forearms, and the force that the head needs for the same lift in the suction test made on both.
near(.1*printed('02-P03')/printed('02-P03',1),fixed.tentForce,1e-4,'pull that raises the tent on a head [N]')
near(fixed.tentTravel*(printed('06-049')*1e-3/.1)**(1/fixed.tentExponent),printed('06-047')*1e-3,.2,'tent on the forearm at the end of a pull [mm]')
// Scissors: 0.216 N at the blunt edge of 9.7 um.
near(fixed.scissorForce+fixed.scissorBluntness*9.7**2,.216,.002,'force on one hair with a blunt edge [N]')
// Slide: the two numbers in the note, solved from F = resistance x s + lock x (s - free)^2.
const slideAt=force=>base.slideFree+(sqrt(base.slideResistance**2+4*base.slideLock*(force-base.slideResistance*base.slideFree))-base.slideResistance)/(2*base.slideLock)
near(slideAt(2.5),7.2,.05,'slide at 2.5 N [mm]')
near(slideAt(10),8.9,.05,'slide at 10 N [mm]')

/** Plays a test on a piece of skin that eases by the time law of relaxation() in skin.js.
 * Independent of skin.js: plain small steps in time, and the easing written as a delay q of the force: force = f - a q, q' = (f - q) / t1.
 * @param {object[]} acts - what is done and for how long: {stretch or load, from: load at the start, time} [none, none, none, s]
 * @param {number} power - force without easing = strain^power [none]
 * @param {number} step - time step [s]
 * @returns {object[]} for each act the force at its start and the movement at its start and end [share of the first force or movement]
 */
function play(acts,power,step){
 let late=0,crept=0
 return acts.map(({stretch,load,from=load,time})=>{
  const count=round(time/step),place=i=>{
   if(stretch!==undefined)return [stretch,(stretch-crept)*abs(stretch-crept)**(power-1)]
   const f=from+(load-from)*i/count+base.relaxFastShare*late
   return [crept+(f&&f*abs(f)**(1/power-1)),f]
  }
  const [start,first]=place(0),force=first-base.relaxFastShare*late
  for(let i=0;i<count;i++){
   const [way,f]=place(i)
   late+=(f-late)*step/base.relaxFastTime
   crept+=(base.relaxSlowShare*way-crept)*step/base.relaxSlowTime
  }
  return {force,start,end:place(count)[0]}
 })
}
// Forehead skin pressed lightly for 10 s: 80.5 % back after 6 s at age 20 (row 02-V07).
const [press,free]=play([{load:1,time:10},{load:0,time:6}],1,.001),rebound=100*(1-free.end/press.end)
near(rebound,printed('02-V07'),1,'rebound after 6 s [%]')
// Scalp wounds: closed, held, freed for a minute, closed again. Closing force 0.56, 0.39, 0.35 of the first (row 02-V01), gap 30 % smaller after 300 s and 42 % after 1800 s (02-V03).
// These two columns belong to force ~ gap^1.6 and gap^1.9 (ln 0.56 / ln 0.70 and ln 0.35 / ln 0.58), so the power is 1.75 here.
const acts=[300,300,1200].flatMap(time=>[{stretch:1,time},{load:0,time:60}]),parts=play([...acts,{stretch:1,time:1}],1.75,.01),wound=parts.filter((_,i)=>i%2===0).map(({force})=>force),gap=parts.filter((_,i)=>i%2).map(({end})=>end)
for(const [i,share] of [[1,1-printed('02-V01')/100],[2,.39],[3,.35]])near(wound[i],share,.08,`closing force number ${i+1}, share of the first`)
near(gap[0],printed('02-V03')/100,.03,'gap that stays closed after 300 s');near(gap[2],.42,.03,'gap that stays closed after 1800 s')
// Forehead skin under suction: raised in 15 s, held for 10 s, off for 3 s (rows 02-V17 and 02-V18). 2 = power of the skin law between 3 and 40 kPa (skin.test.mjs).
const [rise,hold,off]=play([{from:0,load:1,time:15},{load:1,time:10},{load:0,time:3}],2,.001),grown=100*(hold.end/rise.end-1),back=100*(hold.end-off.end)/rise.end
near(grown,printed('02-V17'),2,'growth under steady suction [%]')
// Known misfit (limits: evidence-settling): the skin of the model goes back by 48 %, foreheads by 38.
near(back,48,1,'way back in 3 s, as written in the limits [%]')
console.log(`skin over time: gap ${gap.map(x=>x.toFixed(2)).join(', ')} (0.30, not printed, 0.42); suction ${grown.toFixed(1)} % and ${back.toFixed(1)} % (10.1, 38.2)`)
console.log(`against the sources: rebound ${rebound.toFixed(1)} % (80.5); closing force ${wound.slice(1).map(x=>x.toFixed(2)).join(', ')} (0.56, 0.39, 0.35); mean hold ${(mean/gramForce).toFixed(1)} gf (39.9), SD ${(sqrt(square-mean**2)/gramForce).toFixed(1)} (10.8); hair area ${round(base.hairWide*base.hairThin*PI/4)} um2 (4690)`)
// Skin law against the living scalp edge that it was fitted to: 10 patients, 15 cm freed, places read from figure S1 of the source (row 02-F03).
// A strip 150 mm long and 85 mm wide, free to get narrower. The edge is counted from where it lay before the cut.
const edge=[[4.95,18.7],[9.9,24.8],[14.8,27.8],[19.6,30.5],[29.6,32.7],[39.4,33.8],[49.2,33.9]]

/** Mean distance between the law and the measured edge.
 * @param {number} rest - natural stretch of the skin [none]
 * @returns {number} mean miss over seven loads [mm]
 */
function edgeMiss(rest){
 return edge.reduce((sum,[force,place])=>{
  let low=1,high=2
  for(let i=0;i<60;i++){
   const l=(low+high)/2,pull=85*base.skinTension*exp(base.skinLock*(l*l+2/l-3))*(l-1/l**2)
   if(pull<force)low=l
   else high=l
  }
  return sum+abs(150*(low/rest-1)-place)/edge.length
 },0)
}
near(edgeMiss(1.08),0,1,'skin law on the living scalp edge, at the stretch that fits it best [mm]')
// Known misfits, printed so that nobody forgets them (limits: evidence-rest-stretch, evidence-settling).
console.log(`known misfit: the skin law follows a living scalp edge within ${edgeMiss(1.08).toFixed(1)} mm when skin at rest is stretched by 1.08, but misses it by ${edgeMiss(base.skinStretch).toFixed(1)} mm at the default ${base.skinStretch}`)
const area=base.hairWide*base.hairThin*PI/4*1e-6
console.log(`known misfit: after suction the skin goes back by ${back.toFixed(0)} % in 3 s, measured were ${printed('02-V18')}`)
console.log(`snapping: ${base.breakNormal} gf is ${round(base.breakNormal*gramForce/area)} MPa on the usual hair and ${base.breakWeak} gf ${round(base.breakWeak*gramForce/area)} MPa; the study printed ${printed('06-009')} and ${printed('06-010')} gf without the size of its hair`)

// ---------------------------------------------------------------- part 3: settings from outside, draws, locks

// Printed quantiles of the bell curve (NIST and other tables, 15 digits).
for(const [share,z] of [[.5,0],[.975,1.959963984540054],[.95,1.644853626951472],[.001,-3.090232306167813],[.9999,3.719016485455709],[1e-6,-4.753424308822899]])
 near(normalQuantile(share),z,1.2e-9*max(1,abs(z))+1e-15,`quantile of ${share}`)
for(const z of [-3,-1.2,-.1,0,.7,2.4])near(normalShare(z),.5*(1+erf(z/sqrt(2))),1e-7,`share below ${z}`)

/** Error function by its power series, as a second opinion.
 * @param {number} x - argument, up to about 3 [none]
 * @returns {number} erf(x) [none]
 */
function erf(x){
 let term=x,sum=x
 for(let n=1;n<80;n++){term*=-x*x/n;sum+=term/(2*n+1)}
 return 2/sqrt(PI)*sum
}

assert.deepEqual(checkSettings(base),{settings:base,changes:[],filled:[]})
for(const nothing of [undefined,null,{}])assert.deepEqual(checkSettings(nothing),{settings:base,changes:[],filled:keys})
const odd=checkSettings({...base,slideFree:50,skinTone:-3,oil:NaN,wetness:'0.4',padWidth:null,slidefree:6,skinFriction:.9,skinFrictionStart:.6})
assert.deepEqual(odd.changes,[
 {key:'slidefree',from:6,to:undefined,reason:'not a scalp setting'},
 {key:'slideFree',from:50,to:10,reason:'above the range'},
 {key:'wetness',from:'0.4',to:0,reason:'not a number, default used'},
 {key:'padWidth',from:null,to:16,reason:'not a number, default used'},
 {key:'skinTone',from:-3,to:15,reason:'below the range'},
 {key:'oil',from:NaN,to:60,reason:'not a number, default used'},
 {key:'skinFriction',from:.9,to:.6,reason:relations[0].why}
])
assert.deepEqual(Object.keys(odd.settings),keys)
assert(odd.settings.slideFree===10&&odd.settings.skinFriction===.6&&!('slidefree' in odd.settings))
const {slideFree,...older}=base
assert.deepEqual(checkSettings(older),{settings:base,changes:[],filled:['slideFree']})
// Whatever comes in, what comes out is inside the ranges and in order, and a second check has nothing left to say.
for(let seed=0;seed<200;seed++){
 const wild=Object.fromEntries(keys.map((key,i)=>[key,evidence[key].min+(evidence[key].max-evidence[key].min)*(((seed*37+i*101)%97)/40-.7)])),{settings,changes}=checkSettings(wild)
 for(const key of keys)if(settings[key]!==wild[key])assert(changes.some(change=>change.key===key),`${key} changed in silence`)
 assert.deepEqual(checkSettings(settings).changes,[])
}

// Random heads: repeatable, inside the slider, on its grid, in order.
const draws=4000,heads=Array.from({length:draws},(_,seed)=>randomize(seed)),fits=key=>heads.map(head=>head[key])
assert.deepEqual(randomize(7),randomize(7))
assert.notDeepEqual(randomize(7),randomize(8))
for(const seed of [0,-5,2**31,123456789])assert.deepEqual(checkSettings(randomize(seed)).changes,[],`seed ${seed}`)
for(const head of heads){
 for(const key of keys){
  const {min:low,max:high,step}=evidence[key],place=(head[key]-low)/step
  assert(head[key]>=low&&head[key]<=high&&abs(place-round(place))<1e-6,`${key}: ${head[key]}`)
 }
 for(const {low,high} of relations)assert(head[low]<=head[high],low)
}
const average=list=>list.reduce((sum,x)=>sum+x,0)/list.length,deviation=list=>{const middle=average(list);return sqrt(average(list.map(x=>(x-middle)**2)))}
let widest=0
for(const key of keys){
 const {value,min:low,max:high,step,spread}=evidence[key],list=fits(key)
 // What the curve should give inside the slider, by adding up 20,000 thin slices. Pairs in order change their curves, so they are left out.
 if(relations.some(pair=>pair.low===key||pair.high===key))continue
 const bell=spread.shape==='normal'||spread.shape==='lognormal',from=bell?low:spread.low,to=bell?high:spread.high
 let weight=0,first=0,second=0
 for(let i=0;i<20000;i++){
  const x=from+(to-from)*(i+.5)/20000
  const w=spread.shape==='normal'?exp(-(((x-value)/spread.sd)**2)/2):spread.shape==='lognormal'?exp(-((log(x/value)/spread.sigma)**2)/2)/x:spread.shape==='loguniform'?1/x:1
  weight+=w;first+=w*x;second+=w*x*x
 }
 const middle=first/weight,width=sqrt(second/weight-middle**2)
 // Four standard errors, plus the rounding to the step of the slider.
 near(average(list),middle,4*width/sqrt(draws)+step/4,`${key}: mean of the draws`)
 near(deviation(list)/width,1,.06+(step/width)**2/12,`${key}: width of the draws`)
 widest=max(widest,abs(average(list)-middle)/width)
 // No pile at the ends: the last step holds no more draws than the three beside it together.
 const steps=list.map(x=>round((x-low)/step)),last=round((high-low)/step),at=n=>steps.filter(x=>x===n).length
 assert(at(0)<=at(1)+at(2)+at(3)+8&&at(last)<=at(last-1)+at(last-2)+at(last-3)+8,`${key}: draws pile up at an end`)
}

// Locks: as a set, a list or an object. Locked values stay exactly as they are, even odd ones, and do not disturb the other draws.
const current={...base,slideFree:4.4321,hairThin:88,restingShare:3,skinFrictionStart:.2,note:'kept'}
const locked=['slideFree','hairThin','restingShare','skinFrictionStart']
for(const form of [new Set(locked),locked,Object.fromEntries([...locked.map(key=>[key,true]),['oil',false]])])for(let seed=0;seed<300;seed++){
 const head=randomize(seed,form,current)
 for(const key of locked)assert.equal(head[key],current[key],key)
 assert(head.hairWide>=88&&head.readyShare<=3&&head.skinFriction<=.2&&head.note==='kept')
 assert.equal(head.skinTone,heads[seed].skinTone)
}
assert.deepEqual(randomize(3,new Set(keys),current),current)
assert.equal(randomize(3,['hairThin'],{hairThin:200}).hairWide,evidence.hairWide.max)
assert.deepEqual(current,{...base,slideFree:4.4321,hairThin:88,restingShare:3,skinFrictionStart:.2,note:'kept'})
console.log(`${draws} random heads: inside every slider, on its steps, means within ${(100*widest).toFixed(1)} % of a standard deviation, locks exact`)
console.log('ok evidence')
