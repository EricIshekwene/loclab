// Everything that can be set about a person, and everything that can happen to a head, has to do something. Here each variable and each
// option of each event is changed once, and the loc has to come out different. What a change does to the loc is checked for the direction that is known.
import test from 'node:test'
import assert from 'node:assert/strict'
import {pool,treatments,weakened} from './agents.js'
import {eventKinds,lasting} from './events.js'
import {Life} from './life.js'
import {Loc} from './loc.js'
import {plotOf} from './roots.js'
import {books,checkTangles,sameLoc} from './test-tools.mjs'
import {usual,variables} from './variables.js'
const count=200,side=12,normal=[-.75,.44,.5],seed=2026

/** A section 12 mm wide with a neighbour on two sides. */
const places=Array.from({length:count},(_,k)=>[((k*.6180339887)%1-.5)*side,((k+.5)/count-.5)*side]),turn=side/90
const plot=plotOf({u:places.map(p=>p[0]/90),v:places.map(p=>p[1]/90),position:places.flatMap(([x,y])=>[x,y,0]),count},[0,0,turn,turn],[{id:'B',box:[turn,0,turn,turn]},{id:'C',box:[0,turn,turn,turn]}])
const made=(values={},care=[],o={})=>{const v={...usual,...values},own=care.map((e,i)=>({id:i+1,order:i,head:true,...e}));return new Loc({seed,id:7,values:v,count,normal,plot,life:new Life({seed,values:v,care:own}),care:own,...o})}
/** Are two locs alike in every number that they keep? */
const alike=(a,b)=>{const [x,y]=[a,b].map(l=>l.state.own);return a.size===b.size&&a.fallenCount===b.fallenCount&&a.tangles===b.tangles&&x.every((list,i)=>i===3||i===4||list.length===y[i].length&&list.every((n,j)=>Object.is(n,y[i][j])))}
/** Mean of a list of the loc over its length. */
const along=(l,name)=>{let sum=0,long=0;for(const p of l.body()){sum+=l[name][p.i]*p.long;long+=p.long}return long?sum/long:0}

/** What a person has to be like, or what has to be looked at, for a variable to matter. Everything else matters for the usual person within a year. */
const needs={beforeMm:{before:2},coverWhat:{coverHours:4},oldSlowing:{age:70},separateBy:{}}
/** These do nothing to the life of a loc. They are seen elsewhere: how hairs lie (shape.test.mjs), their colour and how many there are (case.test.mjs, loose.test.mjs, fibre.test.mjs), where on the head hair is shorter (areas.test.mjs), how clean the parts are (stray.test.mjs), and where clippers keep the hair short (sizes.test.mjs). */
const elsewhere=['sex','curlSpread','curlAlong','flipChance','whiteFrom','startAreas','partStray','area','restMm']
const another=(x,{min:low,max:high,options})=>options?(x+1)%options.length:x>0&&2*x<=high?2*x:x>low?(x+low)/2:low+(high-low)/4

test('every value of a person changes what becomes of a loc',()=>{
 const base=new Map(),of=context=>{const key=JSON.stringify(context);if(!base.has(key))base.set(key,made(context).to(365));return base.get(key)},dead=[]
 for(const v of variables){if(elsewhere.includes(v.key))continue
  const context=needs[v.key]??{},x={...usual,...context}[v.key],l=made({...context,[v.key]:another(x,v)}).to(365);if(alike(l,of(context)))dead.push(v.key)
 }
 assert.deepEqual(dead,[])
})

/** A loc that has grown for a while, as a beginning for everything that is tried on it. `open` was never separated from its neighbours, `rough` neither, and there some of its hairs hold on until they break. */
const starts={usual:{day:200,values:{}},open:{day:700,values:{separateBy:0,retwistEvery:0}},rough:{day:1800,values:{separateBy:0,retwistEvery:0,friction:3}},face:{day:200,values:{},normal:[.7,-.5,.5]}},begun=Object.fromEntries(Object.entries(starts).map(([name,{day,values,normal:n=normal}])=>[name,made(values,[],{normal:n}).to(day).copy()]))
/** Goes on with one of them: what happens today, and what comes of it after some days. */
function goOn(name,list,days=30){
 const {day,values,normal:n=normal}=starts[name],care=list.map(e=>({day,...e})),l=made(values,care,{normal:n,state:structuredClone(begun[name])});for(const e of l.care)if(e.day===day&&!lasting[e.kind])l.happen(e)
 const now=made(values,care,{normal:n,state:l.copy()});return {now,later:l.to(day+days)}
}
/** Where an option only matters under certain conditions: another loc, something done before it, or a value of its own. `tries` = several such values: a hand that is far too weak or far too strong does the same either way, so the option has to matter for one of them. */
const cases={
 combine:{on:'open',with:{with:['B']}},addhair:{on:'open'},repair:{on:'open',with:{atMm:60}},'repair atMm':{other:90},'repair what':{before:[{kind:'cut',fromTipMm:40}]},'repair overlapMm':{with:{what:1},before:[{kind:'cut',fromTipMm:40}],other:10},'bald backMonths':{with:{months:1},other:1},split:{on:'open',before:[{kind:'combine',how:0,upToMm:0,with:['B']}],with:{with:['B'],tool:0,force:80}},'split upToMm':{with:{force:160}},'split tool':{tries:[60,75,90,120,160].map(force=>({force}))},separate:{on:'open',with:{force:1.5}},'separate liftMm':{tries:[1.5,3,6,12].map(force=>({force})),other:10},'separate speed':{on:'rough',tries:[1,2,4,8,15,30].map(force=>({force})),other:300},'separate damp':{on:'rough',tries:[1,2,4,8,15,30].map(force=>({force}))},'snag atMm':{tries:[5,15,40,80,150].map(force=>({force}))},dry:{before:[{kind:'wash',minutes:3,pressure:5,product:1}],with:{how:2}},
 'dry minutes':{with:{how:2},other:20},'interlock passes':{on:'open',other:1},'combout minutes':{other:2},'fungus weeks':{other:2},'snag force':{other:1},style:{on:'open'},'colour strength':{with:{what:0}},'sleep side':{tries:[{},{on:'face'}]},'pluck away':{with:{hairs:120}},'snap away':{with:{hairs:120}}}
/** New parts concern the whole head and no loc by itself, and so does a start with another number of locs: see newparts.test.mjs. */
const things=eventKinds.filter(k=>k.ready&&!['cutloose','newpart'].includes(k.kind)),ofHead=['start count']
const ofKind=(k,o={})=>({kind:k.kind,...Object.fromEntries(k.options.map(x=>[x.key,x.value])),...(k.kind==='sleep'&&{day:starts.usual.day+1}),...o})

test('every event does something to a loc, and so does every choice it offers; no hair is lost in the books',()=>{
 const dead=[],none=Object.fromEntries(Object.keys(starts).map(name=>[name,goOn(name,[])]))
 for(const k of things){
  const {on='usual',before=[],with:own={}}=cases[k.kind]??{},run=(o,from=on,first=before)=>goOn(from,[...first,ofKind(k,o)]),one=run(own);checkTangles(one.now,k.kind);checkTangles(one.later,k.kind)
  for(const l of [one.now,one.later]){const {far}=books(l);assert.ok(far<.01,`${k.kind}: ${far} mm of hair of one hole are missing`)}
  const without=before.length?goOn(on,before):none[on];if(!lasting[k.kind]&&alike(one.now,without.now)&&alike(one.later,without.later))dead.push(k.kind)
  for(const o of k.options){if(!o.ready||ofHead.includes(`${k.kind} ${o.key}`))continue
   const {on:from=on,with:more={},tries=[{}],before:first=before,other=o.key==='every'?7:o.key==='times'?2:o.value===0?min(o.max,max(o.step,10*o.step)):2*o.value<=o.max?2*o.value:o.min}=cases[k.kind+' '+o.key]??{},same=o.key!=='times'&&from===on&&first===before
   const contextOf=({on,...x})=>({...own,...more,...x,...(o.key==='times'&&{every:7})}),checked=(x,value)=>{const r=run({...contextOf(x),[o.key]:value},x.on??from,first),{far}=books(r.later);assert.ok(far<.01,`${k.kind} ${o.key} ${value}: ${far} mm of hair of one hole are missing`);return r},twins=(a,b)=>alike(a.now,b.now)&&alike(a.later,b.later)
   // Of an option with choices every choice has to do something that no other one does.
   if(o.options){let same=null;for(const x of tries){const all=o.options.map((_,i)=>checked(x,i)),pairs=all.flatMap((a,i)=>all.slice(i+1).flatMap((b,j)=>twins(a,b)?[`${o.options[i]} = ${o.options[i+1+j]}`]:[]));same=same?same.filter(p=>pairs.includes(p)):pairs;if(!same.length)break}
    dead.push(...same.map(p=>`${k.kind} ${o.key}: ${p}`));continue}
   if(!tries.some(x=>!twins(same&&!Object.keys(more).length&&!Object.keys(x).length?one:run(contextOf(x),from,first),checked(x,other))))dead.push(`${k.kind} ${o.key}`)
  }
 }
 assert.deepEqual(dead,[])
})
const {floor,max,min}=Math

test('with everything in the list, some of it again and again, single days give the same loc as one long step, also when it is saved and opened on the way',()=>{
 const care=things.filter(k=>k.kind!=='shave').map((k,i)=>({...ofKind(k,cases[k.kind]?.with),day:12+9*i,...(k.options.some(o=>o.key==='every')&&{every:40+i,times:i%3})})),values={dryHow:2,washWith:2,separateBy:3,retwistEvery:6}
 const long=made(values,care).to(430),short=made(values,care);for(let day=1;day<=430;day++)short.to(day);sameLoc(short,long,'day by day')
 let saved=made(values,care);for(const day of [30,31,118,200,289,430])saved=made(values,care,{state:structuredClone(saved.to(day).copy())});sameLoc(saved,long,'saved and opened five times')
 const {far}=books(long);assert.ok(far<.01,`${far} mm of hair of one hole are missing`);assert.ok(long.length!==0)
})

/** What is known, or follows from counting, about a loc before and after. */
const held=l=>along(l,'holds'),ordered=l=>along(l,'order'),length=l=>l.counts().length
test('what is known about a loc before and after comes out',()=>{
 const none=goOn('usual',[],60),after=(list,days=60)=>goOn('usual',list.map(e=>ofKind(eventKinds.find(k=>k.kind===e.kind),e)),days)
 // Water. Two-strand twists are almost half as long after rain in the second week; hair that a dryer has drawn out is longer until it gets wet.
 const twists=made({start:1,startMm:150,startUneven:.3,firstWash:300},[{...ofKind(eventKinds.find(k=>k.kind==='rain'),{minutes:30}),day:14}]),before=length(made({start:1,startMm:150,startUneven:.3,firstWash:300}));twists.to(14);const left=length(twists)/before;assert.ok(left>.45&&left<.8,`twists keep ${left} of their length in the rain`)
 const {now:blown}=after([{kind:'wash'},{kind:'dry',how:3}]),{now:hung}=after([{kind:'wash'}]);assert.ok(length(blown)>1.02*length(hung),'a blow dryer draws loose hair out')
 // Products and chemicals. What they take from the strength adds up: three pairs as they were measured, and 30 hours in a pool one by one like all at once.
 for(const [first,lost,far] of [[treatments[3](0),.625,.01],[treatments[0](0),.277,.02],[treatments[1](0),.338,.09]]){let left=weakened(1,first.sound,true);for(let hour=0;hour<30;hour++)left=weakened(left,pool(1).sound,true);assert.ok(Math.abs(1-left-lost)<far,`${1-left} of the strength is lost, measured ${lost}`);assert.ok(Math.abs(weakened(weakened(1,first.sound,true),pool(30).sound,true)-left)<1e-9)}
 for(let i=0,left=1;i<40;i++){const less=weakened(left,.562,true);assert.ok(less>0&&less<left);left=less}
 const oil=after([{kind:'product',what:1,grams:10}]);assert.ok(along(oil.now,'oil')>=along(none.now,'oil')&&along(oil.now,'residue')>along(none.now,'residue'))
 const clean=after([{kind:'deepclean'}]);assert.ok(along(clean.now,'residue')<.3*along(none.now,'residue')&&along(clean.now,'lint')<.6*along(none.now,'lint'))
 const bleached=after([{kind:'colour',what:0,strength:1}],300),usualYear=goOn('usual',[],300);assert.ok(along(bleached.now,'sound')<.75*along(none.now,'sound'));assert.ok(bleached.later.counts().parts>3*usualYear.later.counts().parts,'bleached hair breaks far more often')
 for(const e of [{kind:'colour',what:3},{kind:'heat',degrees:220,seconds:30}])assert.ok(length(after([e]).now)>1.15*length(none.now),`${e.kind}: without its coil hair is longer`)
 // Care.
 const kept=(e,day)=>{const l=made({retwistEvery:0},[{...ofKind(eventKinds.find(k=>k.kind==='retwist')),day:60},{...ofKind(eventKinds.find(k=>k.kind===e)),day:95}]).to(day),g=l.clock.growth;let sum=0,long=0;for(const p of l.body())if(p.place>=g.at(60)&&p.place<g.at(95)-4){sum+=p.order*p.long;long+=p.long}return sum/long}
 const lasts=e=>{const fresh=kept(e,95);let low=95,high=300;while(high-low>2){const day=floor((low+high)/2);if(kept(e,day)>fresh/2)low=day;else high=day}return high-95},roll=lasts('retwist'),knot=lasts('interlock');assert.ok(knot>3*roll,`half of the order is gone after ${roll} days in a rolled root and after ${knot} in an interlocked one`)
 // Air. A twist opens with the part of its bend that has not set, and in damp air less has. People who make locs retwist sooner there.
 const stays=humidity=>{const of=(seed,day)=>{const l=made({retwistEvery:0,humidity,washEvery:300},[{...ofKind(eventKinds.find(k=>k.kind==='retwist')),day:60}],{seed}).to(day),g=l.clock.growth;let sum=0,long=0;for(const p of l.body())if(p.place>=g.at(20)&&p.place<g.at(60)-4){sum+=p.order*p.long;long+=p.long}return sum/long};return [11,12,13].reduce((sum,seed)=>sum+of(seed,74)/of(seed,60)/3,0)},[mild,damp]=[50,88].map(stays);assert.ok(damp<.8*mild,`of the order of a retwist ${mild} is left after two weeks, in damp air ${damp}`)
 assert.ok(held(after([{kind:'crochet'}]).now)>1.05*held(none.now),'a hook makes a loc firmer at once')
 const long=goOn('open',[]).now,worked=part=>{const {now}=goOn('open',[ofKind(eventKinds.find(k=>k.kind==='crochet'),{part})]),by=(from,to)=>{let sum=0;for(let i=now.pieceAt(now.placeFromSkin(to));i<now.pieceAt(now.placeFromSkin(from));i++)sum+=now.holds[i]-long.holds[i];return sum};return [by(0,10),by(length(now)-12,length(now)-2)]}
 const [all,fresh,old,ends]=[0,1,2,3].map(worked);assert.ok(all[0]>0&&all[1]>0&&fresh[0]>0&&old[1]>0&&ends[1]>0,JSON.stringify([all,fresh,old,ends]));assert.equal(fresh[1],0,'new growth alone: the end stays as it was');assert.equal(old[0],0,'all but the new growth: the root stays as it was');assert.equal(ends[0],0,'the ends alone: the root stays as it was')
 const open=after([{kind:'combout',minutes:60}]);assert.ok(held(open.now)<.02&&open.now.counts().held===0,'what is combed out holds no longer, and the fallen hair is out');assert.ok(open.now.counts().standing===none.now.counts().standing,'the standing hair stays')
 const cut=goOn('open',[ofKind(eventKinds.find(k=>k.kind==='separate'),{tool:3,liftMm:0})]);assert.equal(cut.now.opening.left,0);assert.equal(cut.now.crossers().length,0,'scissors leave nothing that crosses');assert.ok(cut.now.opening.broke>20&&cut.now.opening.slid===0)
 const shaved=after([{kind:'shave',leftMm:6}]);for(let k=0;k<count;k++)assert.ok(shaved.now.lengthOf(k)<=6+1e-9);assert.equal(shaved.now.tangles,0);assert.ok(length(shaved.now)<6)
 // Body. Medicine takes up to nine tenths of the hair within weeks, and it is back some months after the end.
 const ill=after([{kind:'medicine',share:90,weeks:8}],40),well=after([{kind:'medicine',share:90,weeks:8}],56+180);assert.ok(ill.later.counts().standing<.35*none.now.counts().standing&&well.later.counts().standing>.8*none.now.counts().standing,`${ill.later.counts().standing} and ${well.later.counts().standing} hairs`)
 const ring=after([{kind:'fungus',share:50,weeks:2}],7);let dots=0;for(let k=0;k<count;k++){const mm=ring.now.lengthOf(k);if(mm>0&&mm<=1+1e-9)dots++}assert.ok(dots>.3*count,`${dots} black dots`)
 const torn=after([{kind:'snag',force:200,atMm:20}]);assert.ok(torn.now.wear.tears>none.now.wear.tears||torn.now.counts().standing<none.now.counts().standing,'200 N tear a loc or pull hairs out')
})
