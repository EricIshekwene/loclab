// node --test lab/hair/tangles.test.mjs   Every tangle of a loc: two hairs, a place, a day.
import assert from 'node:assert/strict'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {hairBase} from '../settings.js'
import {Simulation} from '../simulation.js'
import {careOf} from './care.js'
import {checkEvents} from './events.js'
import {guideFor,grownTo} from './grown.js'
import {laws} from './laws.js'
import {Life} from './life.js'
import {Loc} from './loc.js'
import {recordOf} from './record.js'
import {crossing} from './roots.js'
import {tanglesOf} from './tangles.js'
import {books,checkTangles,head} from './test-tools.mjs'
import {usual} from './variables.js'
const {abs,hypot,max}=Math

const engine=await loadEngine(),sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:60}),base=sim.settings,[one]=sim.strands
/** A loc of its own with as few hairs as a test needs, at a place of the head that carries an average share of the night. */
const count=260,run=Float64Array.from({length:count},(_,k)=>4*((k*.618)%1)),sections=[{id:'L01.06',box:[0,0,1,1]}]
const make=({seed=5,events=[],values={},more={},...o}={})=>{const v={...usual,...values},care=careOf(checkEvents(events),sections,()=>count).get('L01.06')??[];return new Loc({seed,id:1,values:v,count,run,normal:[-.32,.67,.67],life:new Life({seed,values:v,care:care.filter(e=>e.head)}),care,laws:{...laws,...more},...o})}

test('whatever is done to a loc, every tangle keeps to its two hairs, and no hair gets lost',()=>{
 const acts=[{day:60,kind:'wash',product:2},{day:75,kind:'retwist',how:1},{day:90,kind:'interlock'},{day:100,kind:'pluck',hairs:20},{day:110,kind:'snap',hairs:15,leftMm:9},{day:120,kind:'cut',fromTipMm:10},{day:130,kind:'shed',share:30},{day:140,kind:'childbirth'},{day:150,kind:'rain',minutes:30}]
 for(const seed of [3,4]){const l=make({seed,events:acts,more:{knots:.05}});let kinds={};for(const {day} of acts){l.to(day);kinds=checkTangles(l,`seed ${seed}`);assert.ok(books(l).far<1e-5)}l.to(260);kinds=checkTangles(l,`seed ${seed}`);assert.ok(kinds.tip>50&&kinds.root>50&&kinds.hook>50&&kinds.knots>5,JSON.stringify(kinds))}
})
test('a tangle stays the same pair of hairs at the same place since the day on which it formed',()=>{
 const l=make({seed:6}).to(150),name=(x,h)=>{const {k,gen}=x.hairAt(h);return `${k} ${gen}`},all=x=>new Map(Array.from({length:x.tangles},(_,j)=>{const t=x.tangle(j);return [[name(x,t.a),name(x,t.b),t.kind,t.place.toFixed(2)].join(' '),t]}))
 const before=all(l),after=all(l.to(200));let same=0;for(const [key,t] of after){const old=before.get(key);if(t.since<150)assert.ok(old,`${key} is from day ${t.since}, but nobody knew it on day 150`);if(old){same++;assert.equal(old.since,t.since,key)}}
 assert.ok(same>.3*before.size,`${same} of ${before.size} are still there`)
})
test('every hair of a loc can be asked what it is tangled with, and the other hair says the same',()=>{
 // Nobody separates the roots and nobody retwists, so that there are tangles with the neighbours too.
 const s={...base,ageDays:160,'hair.retwistEvery':0,'hair.separateBy':0},rows=recordOf(one,s),{loc}=grownTo(one,s);const called=x=>`${x.hole} ${x.generation} ${x.part}`;let own=0,out=0;const known=new Map();assert.equal(new Set(rows.map(called)).size,rows.length,'every hair has a name of its own');for(const r of rows){const t=tanglesOf(one,s,r);assert.ok(t,`${r.id} ${r.generation} ${r.part}`);assert.equal(t.standing,!['fallen','broken off'].includes(r.state));known.set(called(r),t)}
 for(const [key,t] of known){let was=-1;for(const x of t.tangles){
  assert.ok(x.mm>=was-1e-9,'from the root end to the tip');was=x.mm;assert.ok(x.height>=0&&x.since>=0&&x.since+x.days===160)
  if(!x.with){assert.ok(loc.plot.ids.includes(x.to));out++;continue}
  own++;const back=known.get(called(x.with)).tangles.find(y=>y.with&&called(y.with)===key&&abs(y.height-x.height)<1e-9&&y.since===x.since);assert.ok(back,`${x.with.id} does not know ${key}`);assert.equal(back.kind,x.kind);if(x.kind==='winding')assert.notEqual(back.winds,x.winds)
 }}
 assert.ok(own>500&&out>0);assert.equal((own+out)/2,loc.tangles,'every tangle stands on two hairs; one with a neighbour on two hairs of this loc, because as many hairs reach in as out')
 assert.equal(tanglesOf(one,s,{hole:0,generation:99}),null)
})
const still={washEvery:365,firstWash:365,nightMoves:0,touches:0,headrest:0,sportHours:0,coverHours:0,flakes:0}
test('without friction, or without movement, no loc forms',()=>{
 const grown=values=>make({values:{retwistEvery:0,...values}}).to(364),usually=grown({}).counts(),slippery=grown({friction:0}),quiet=grown(still)
 assert.ok(usually.locked>.3,`${usually.locked} of the hair is locked`);assert.ok(slippery.counts().locked<.15*usually.locked,`${slippery.counts().locked} is locked without friction`)
 assert.equal(quiet.tangles,0);assert.equal(quiet.counts().locked,0);assert.ok(crossing(make({values:{friction:0}}).to(200)).every(x=>!x.force))
})
test('a shed hair stays in the loc as long as something holds it, and drops out when nothing does',()=>{
 const shed=(values,seed)=>{const l=make({seed,values:{retwistEvery:0,...values}}).to(300);let bound=0;for(let q=0;q<l.fallenCount;q++)bound+=l.tanglesOn(count+q).length>0;return {stay:l.fallenCount,bound,gone:l.lost}}
 for(const seed of [7,8]){
  const usually=shed({},seed),slippery=shed({friction:0},seed),quiet=shed(still,seed)
  assert.ok(usually.stay>20&&usually.bound>.8*usually.stay,`${usually.bound} of ${usually.stay} are tangled, ${usually.gone} dropped out`);assert.ok(slippery.stay<.4*usually.stay&&slippery.gone>usually.gone,`${slippery.stay} stay without friction, ${usually.stay} with it`)
  assert.equal(quiet.gone,0,'nothing moves them out');assert.equal(quiet.bound,0)
 }
})

test('a day in the life of an old loc is not much more work than one of a young loc, although it holds many times the tangles',()=>{
 // Once it was forty times as much, because every hook was looked at again and again, and ten years of a head took nine minutes. Time of the processor is asked for, so that other programs count little.
 const of=head([]),work=day=>{const from=process.cpuUsage(),{tangles}=of('R02.12',day).loc,{user,system}=process.cpuUsage(from);return {ms:(user+system)/1000,tangles}}
 const young=work(2*365),[,old]=[8,10].map(years=>work(years*365));assert.ok(old.tangles>5*young.tangles,`${young.tangles} and ${old.tangles} tangles`);assert.ok(old.ms<12*young.ms,`the first two years take ${young.ms.toFixed()} ms, the ninth and tenth ${old.ms.toFixed()}`)
})
