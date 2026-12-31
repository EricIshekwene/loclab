// The diary of lost hairs against the growth module and the published time to a new hair.
// Run: node lab/scalp/ledger.test.mjs
import assert from 'node:assert/strict'
import {cycleProduction} from '../cycles.js'
import {createLedger,limits,phaseDays,regrowth} from './ledger.js'

const near=(value,wanted,tolerance,text)=>assert(Math.abs(value-wanted)<=tolerance,`${text}: ${value}, wanted ${wanted} +- ${tolerance}`)
const life=k=>day=>cycleProduction(day,0,12345,k,.256,false,false,false)
// A hair that is growing on day 100 and still 200 days later, and one that is resting on day 100.
const find=test=>{for(let k=0;;k++)if(test(life(k)))return k}
const growing=find(at=>at(1).phase==='anagen'&&at(400).phase==='anagen'&&at(400).generation===0)
const resting=find(at=>at(100).phase==='telogen'&&at(120).phase==='telogen')

// 1. Nothing happened: the hair of the growth module stands there.
{
 const diary=createLedger(),state=diary.stateAt('L1/H0001',100,life(growing))
 assert.equal(state.state,'whole');assert.equal(state.visibleMm,null,'the length of an old hair is not known here')
 near(diary.stateAt('L1/H0001',100,{at:life(growing),startMm:80}).visibleMm,80+life(growing)(100).activeMm,1e-12,'length with a given start')
}

// 2. A snapped growing hair keeps growing from its stub, by exactly the growth of the growth module.
{
 const diary=createLedger(),id='L1/H0002',at=life(growing)
 assert(diary.record({type:'break',hair:id,arcMm:6.5,forceN:.35},100))
 assert.equal(diary.stateAt(id,99,at).state,'whole','before the day of the event nothing has changed')
 for(const day of [100,130,250,400]){
  const state=diary.stateAt(id,day,at)
  assert.equal(state.state,'stub');near(state.visibleMm,6.5+at(day).activeMm-at(100).activeMm,1e-12,'length of the stub on day '+day)
 }
 near((diary.stateAt(id,400,at).visibleMm-6.5)/300,.256,.03,'growth of the stub [mm/day] against 04-G03')
 // Cut again, shorter. A cut above the tip of the stub misses.
 diary.record({type:'cut',hair:id,arcMm:2},150);diary.record({type:'cut',hair:id,arcMm:50},160)
 const state=diary.stateAt(id,200,at)
 near(state.visibleMm,2+at(200).activeMm-at(150).activeMm,1e-12,'length after a second cut');assert.equal(state.ignored,1);assert.equal(state.since,150)
}

// 3. A snapped resting hair does not grow. Its successor replaces it when it is shed.
{
 const diary=createLedger(),id='L1/H0003',at=life(resting),first=at(100).generation
 diary.record({type:'break',hair:id,arcMm:4},100)
 near(diary.stateAt(id,115,at).visibleMm,4,1e-12,'a resting stub keeps its length')
 let shed=100
 while(at(shed).generation===first)shed++
 assert(shed-100<=91,'a resting hair is shed within the resting time');assert.equal(diary.stateAt(id,shed-1,at).state,'stub')
 const next=diary.stateAt(id,shed+60,at)
 assert.equal(next.state,'new');near(next.visibleMm,at(shed+60).activeMm,1e-12,'length of the hair that follows');assert.equal(next.generation,first+1)
}

// 4. A hair that came out leaves an empty pore: 90 % show a hair by day 129, group mean 112 to 139 days (L16).
const shown=[]
{
 const diary=createLedger(),count=4000,at=life(growing)
 for(let k=0;k<count;k++)diary.record({type:'release',hair:'L2/H'+k,arcMm:9},50)
 for(let k=0;k<count;k++){
  assert.equal(diary.stateAt('L2/H'+k,50,at).state,'empty')
  let low=0,high=400
  for(let turn=0;turn<20;turn++){const middle=(low+high)/2;if(diary.stateAt('L2/H'+k,50+middle,at).state==='empty')low=middle;else high=middle}
  shown.push(high)
 }
 shown.sort((a,b)=>a-b)
 near(shown.filter(d=>d<=129).length/count,.9,.015,'share of pores with a new hair by day 129');near(shown.reduce((a,b)=>a+b,0)/count,112,1,'mean days until a new hair shows')
 assert(shown[0]>=regrowth.middle-3*regrowth.spread-.01&&shown.at(-1)<=regrowth.middle+3*regrowth.spread+.01)
 // It then lives its own life: growing 730 to 1826 days, a pause, then the next hair.
 const id='L2/H7',first=d=>diary.stateAt(id,d,at),delay=[...Array(400).keys()].find(d=>first(50+d).state==='new')
 near(first(50+delay+100).visibleMm-first(50+delay).visibleMm,100*at(50).rate,1e-9,'growth of the new hair at the rate of its pore')
 let stop=50+delay
 while(first(stop).phase==='anagen')stop++
 assert(stop-50-delay>=phaseDays.anagen[0]-1&&stop-50-delay<=phaseDays.anagen[1]+1,`growing time ${stop-50-delay} days`)
 let fall=stop
 while(first(fall).generation===1)fall++
 assert(fall-stop>=phaseDays.catagen[0]+phaseDays.telogen[0]-1&&fall-stop<=phaseDays.catagen[1]+phaseDays.telogen[1]+1,`pause ${fall-stop} days`)
 assert.equal(first(fall+30).state,'new');assert.equal(first(fall+30).generation,2)
 // The new hair can be lost too. An empty pore cannot lose anything.
 diary.record({type:'release',hair:id},60);assert.equal(first(70).ignored,1)
 diary.record({type:'break',hair:id,arcMm:3},50+delay+200);assert.equal(first(50+delay+200).state,'stub');near(first(50+delay+200).visibleMm,3,1e-12,'a new hair can snap as well')
 diary.record({type:'release',hair:id},50+delay+300);assert.equal(first(50+delay+301).state,'empty');assert.equal(first(50+delay+480).state,'new')
}

// 5. Same input, same output: order of writing, saving and loading, taking back.
{
 const events=[[{type:'break',hair:'A/1',arcMm:5},30],[{type:'release',hair:'A/2'},40],[{type:'cut',hair:'A/1',arcMm:2},90],[{type:'release',hair:'A/3'},10]],one=createLedger(),two=createLedger(),at=life(growing)
 for(const [e,d] of events)one.record(e,d)
 for(const [e,d] of [...events].reverse())two.record(e,d)
 const picture=diary=>['A/1','A/2','A/3','A/4'].flatMap(id=>[0,35,95,160,900].map(d=>diary.stateAt(id,d,at)))
 assert.deepEqual(picture(one),picture(two),'the order of writing does not matter');assert.deepEqual(picture(one),picture(one))
 const saved=JSON.stringify(one),again=createLedger(JSON.parse(saved))
 assert.deepEqual(picture(again),picture(one),'saved and loaded');assert.equal(JSON.stringify(again),saved)
 assert.deepEqual(one.counts(35),{break:1,cut:0,release:1});assert.equal(one.size,4)
 assert.equal(one.undo(2).length,2);assert.equal(one.size,2);assert.equal(one.stateAt('A/3',20,at).state,'whole');near(one.stateAt('A/1',95,at).visibleMm,5+at(95).activeMm-at(30).activeMm,1e-12,'taking back a cut')
 assert.equal(one.record({type:'slip',hair:-1,forceN:14.8},5),false);assert.equal(one.size,2,'a slip of the hand changes no hair')
 assert.throws(()=>one.record({type:'torn',hair:'A/1'},5),/Unknown/);assert.throws(()=>one.record({type:'cut',hair:'A/1',arcMm:-1},5),/Stub/);assert.throws(()=>one.record({type:'cut',hair:7,arcMm:1},5),/name/);assert.throws(()=>one.record({type:'cut',hair:'A/1',arcMm:1},NaN),/day/);assert.throws(()=>one.stateAt('A/1',5),/function/)
}
for(const entry of limits)for(const key of ['id','where','what','why','effect','evidence'])assert(entry[key]?.length,'limits entry without '+key)
assert(limits.every(entry=>['measured','derived','assumption'].includes(entry.evidence)))

console.log(`ledger: ok. a snapped growing hair goes on growing with the growth module, a resting stub waits until it is shed; new hair by day 129 in ${(100*shown.filter(d=>d<=129).length/shown.length).toFixed(1)} % of pores (published 90), on average after ${(shown.reduce((a,b)=>a+b,0)/shown.length).toFixed(0)} days (112 to 139)`)
