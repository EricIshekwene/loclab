// node --test lab/hair/inputs.test.mjs   Is every input there that was asked for, and does a test show what it does? Inputs that no other test looks at are tried here.
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {loadEngine} from '../engine.js'
import {base,bounds} from '../settings.js'
import {partition} from '../grid.js'
import {scalpBase,scalpSettings} from '../scalp/settings.js'
import {Simulation} from '../simulation.js'
import {sectionsOf} from '../design.js'
import {eventKinds} from './events.js'
import {insideAll} from './inside.js'
import {inputs,left,open} from './inputs.js'
import {Life} from './life.js'
import {Loc} from './loc.js'
import {drawPerson} from './person.js'
import {rootHairs} from './root-hairs.js'
import {plotOf} from './roots.js'
import {results} from './search.js'
import {hairBase,rootKeys} from './settings.js'
import {head,usual as case_} from './test-tools.mjs'
import {usual,variables} from './variables.js'
const {PI,abs,asin,hypot,max,min,sqrt}=Math,mean=list=>list.reduce((a,b)=>a+b,0)/list.length,middle=list=>[...list].sort((a,b)=>a-b)[list.length>>1]

/** A loc by itself: so many holes on a square section, on the side of the head. */
function loc(values={},care=[],{count=200,side=12,normal=[-.75,.44,.5],seed=11}={}){
 const v={...usual,...values},own=care.map((e,i)=>({id:i+1,order:i,head:true,...Object.fromEntries(eventKinds.find(k=>k.kind===e.kind).options.map(o=>[o.key,o.value])),...e})),places=Array.from({length:count},(_,k)=>[((k*.6180339887)%1-.5)*side,((k+.5)/count-.5)*side]),turn=side/90
 const plot=plotOf({u:places.map(p=>p[0]/90),v:places.map(p=>p[1]/90),position:places.flatMap(([x,y])=>[x,y,0]),count},[0,0,turn,turn],[{id:'B',box:[turn,0,turn,turn]},{id:'C',box:[0,turn,turn,turn]}])
 return new Loc({seed,id:7,values:v,count,normal,plot,life:new Life({seed,values:v,care:own}),care:own})
}
const along=(l,name,from=0,to=Infinity)=>{let sum=0,long=0,at=0;const body=l.body();for(let i=body.length-1;i>=0;i--){const p=body[i];if(at>=from&&at<to){sum+=l[name][p.i]*p.long;long+=p.long}at+=p.long}return long?sum/long:0}

test('every input that was asked for has a place, and every place and every test that the list names exists',()=>{
 const titles=new Map(),titlesOf=file=>{if(!titles.has(file)){const text=readFileSync(new URL(`${file}.test.mjs`,import.meta.url),'utf8');titles.set(file,new Set([...text.matchAll(/^test\((['"`])(.*?)\1,/gm)].map(m=>m[2].replace(/\\'/g,"'"))))}return titles.get(file)},wrong=[]
 const there={value:([key,choice])=>{const v=variables.find(v=>v.key===key);return v&&(choice===undefined||(v.options?choice<v.options.length:choice>=v.min&&choice<=v.max))},setting:([key,choice])=>key in base&&(choice===undefined||choice>=bounds(key)[0]&&choice<=bounds(key)[1]),scalp:([key])=>scalpSettings.some(x=>x.key===`scalp.${key}`),result:([key])=>results.some(r=>r.key===key),
  event:([kind,key,choice])=>{const k=eventKinds.find(k=>k.kind===kind&&k.ready),o=k?.options.find(o=>o.key===key);return k&&(key===undefined||o?.ready&&(choice===undefined||(o.options?choice<o.options.length:choice>=o.min&&choice<=o.max)))}}
 for(const {what,at,tests} of inputs){
  for(const [where,...rest] of at)if(!there[where]?.(rest))wrong.push(`${what}: there is no ${where} ${rest.join(' ')}`)
  if(!tests.length)wrong.push(`${what}: no test shows it`);for(const [file,title] of tests)if(!titlesOf(file).has(title))wrong.push(`${what}: ${file}.test.mjs has no test "${title}"`)
 }
 assert.deepEqual(wrong,[]);assert.equal(new Set(inputs.map(x=>x.list+x.what)).size,inputs.length);for(const {what,why} of [...left,...open])assert.ok(what&&why.length>20,what)
 // Nobody has to look for a value, a kind of care or a result that the list leaves out.
 const named=(where,i=0)=>new Set(inputs.flatMap(x=>x.at.filter(a=>a[0]===where).map(a=>a[i+1]))),kinds=named('event');assert.deepEqual(eventKinds.filter(k=>k.ready&&!kinds.has(k.kind)).map(k=>k.kind),['habits'],'new habits are the values of the person, from a day on');assert.deepEqual(results.filter(r=>!named('result').has(r.key)).map(r=>r.key),[])
})

test('hair of another build, and hairs that stand in other groups, grow into another loc',()=>{
 const of=more=>{const x=head([],more)('R02.12',200),c=x.loc.counts();return {...c,holds:along(x.loc,'holds'),holes:x.loc.holes}},now=of({})
 // Thicker hair weighs more, in proportion to its section; where hairs differ more, there is a little more of it. A stiffer tangle gives way less, so less is wound up in a stroke.
 const thick=of({'scalp.hairWide':120,'scalp.hairThin':71}),area=120*71/(98*58);assert.ok(thick.standing===now.standing&&abs(thick.grams/now.grams/area-1)<.03,`${thick.grams} and ${now.grams} g`)
 assert.ok(of({'scalp.hairSpread':.3}).grams>1.03*now.grams);const [soft,stiff]=[2,4.6].map(E=>of({'scalp.hairModulus':E}));assert.ok(soft.holds>now.holds&&now.holds>stiff.holds,`${soft.holds}, ${now.holds}, ${stiff.holds} holds per mm`)
 const groups=of({'scalp.unitDensity':55});assert.notEqual(groups.holds,now.holds);assert.ok(abs(groups.holes/now.holes-1)<.06,'as many hairs, but more in a group')
})

test('a wider or deeper head has more scalp, and hair on it',()=>{
 const holes=more=>{const s={...case_,...more};return sectionsOf(s,{},[]).slice(0,40).reduce((n,{h})=>n+head([],more)(h.id,0).loc.holes,0)},now=holes({});for(const key of ['width','depth']){const [small,large]=[.94,1.06].map(x=>holes({[key]:x}));assert.ok(small<.97*now&&large>1.03*now,`${key}: ${small}, ${now} and ${large} holes`)}
})

test('fewer locs stand further apart, as the area of the scalp says',()=>{
 const apart=count=>{const s={...case_,count,pattern:3},at=sectionsOf(s,{},[]).map(x=>x.h.p);assert.equal(at.length,count);return mean(at.map((p,i)=>min(...at.map((q,j)=>i===j?Infinity:hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])))))},[few,many]=[40,130].map(apart);assert.ok(abs(few/many/sqrt(130/40)-1)<.2,`${few} and ${many} mm`);assert.equal(partition({...case_,count:800}).length,800)
})

test('hair that leaves the skin in another direction stands in another direction',async()=>{
 await insideAll();const engine=await loadEngine(),leaning=more=>{
  const sim=new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:30,...more}),h=sim.strands[0],{N,hairs,lengths,follicles:n}=rootHairs(h,sim.settings).userData,p=rootHairs(h,sim.settings).attributes.position.array,up=[],along=[0,0,0];let many=0
  for(let k=0;k<hairs;k++)if(lengths[k]>.5){const a=3*k*(N+1),d=[0,1,2].map(c=>p[a+3+c]-p[a+c]),l=hypot(...d),out=(d[0]*n[3*k]+d[1]*n[3*k+1]+d[2]*n[3*k+2])/l,flat=[0,1,2].map(c=>d[c]/l-out*n[3*k+c]),f=hypot(...flat)||1;up.push(asin(min(1,out))*180/PI);flat.forEach((x,c)=>{along[c]+=x/f});many++}
  return {up:mean(up),spread:sqrt(mean(up.map(x=>(x-mean(up))**2))),together:hypot(...along)/many}}
 const now=leaning({}),flat=leaning({'scalp.exitBlend':0});assert.ok(flat.up<now.up-8,`${flat.up} and ${now.up} degrees over the skin`)
 const [even,uneven]=[0,20].map(x=>leaning({'scalp.exitScatter':x}).spread);assert.ok(uneven>1.1*even,`angles spread by ${even} and ${uneven} degrees`)
 const [same,any]=[0,60].map(x=>leaning({'scalp.directionScatter':x}).together);assert.ok(any<.95*same,`hairs point the same way by ${same} and ${any}`)
})

test('a value of skin or hair that is moved gives the same locs as a file that has it from the start',async()=>{
 await insideAll();const engine=await loadEngine(),open=more=>new Simulation(engine,'pair').open({...hairBase,'hair.on':true,ageDays:40,...more}),sim=open({}),seen=s=>JSON.stringify([s.sections.map(x=>x.key),s.strands.map(h=>[h.L,h.line,h.radii,[...h.inside.mass]])]),first=seen(sim)
 for(const key of rootKeys){const {min:low,max:high}=scalpSettings.find(x=>x.key===key),now=scalpBase[key],to=now+.3*(high-now>now-low?high-now:low-now);sim.set(key,to);const moved=seen(sim);assert.notEqual(moved,first,key);assert.equal(moved,seen(open({[key]:to})),key);sim.undo();assert.equal(seen(sim),first,`${key} taken back`)}
})

test('hair of men is drawn with shorter growing times than that of women, and the rest alike',()=>{
 const people=sex=>Array.from({length:300},(_,i)=>drawPerson(i+1,{locked:{sex}})),[women,men]=[0,1].map(people),ratio=key=>middle(men.map(v=>v[key]))/middle(women.map(v=>v[key]));assert.ok(ratio('growMonths')>.7&&ratio('growMonths')<.9,`${ratio('growMonths')}`);for(const key of ['density','growthSpeed','turnMm','washEvery'])assert.ok(abs(ratio(key)-1)<.02,key)
})

test('clippers that go over the sides every two weeks leave locs on top of the head',()=>{
 const care=['left side','right side','nape'].map(region=>({kind:'shave',day:1,leftMm:3,every:14,times:0,where:{region}})),of=head(care),plain=head(),day=300,places=sectionsOf(case_,{},[]).map(x=>x.h),[top,side]=[places.find(h=>abs(h.n[0])<.3&&h.n[2]>.9),places.find(h=>h.n[0]>.9)].map(h=>h.id)
 assert.ok(of(side,day).loc.counts().length<9,'the sides are stubble');const [a,b]=[of(top,day),plain(top,day)].map(x=>x.loc.counts());assert.equal(a.length,b.length);assert.equal(a.hairs,b.hairs)
})

test('each of the ten ways to start gives a loc of its own',()=>{
 const names=variables.find(v=>v.key==='start').options,locs=names.map((_,start)=>loc({start,startMm:120})),seen=day=>locs.map(l=>{const {length,width,held,parts}=l.to(day).counts();return [length,width,held,parts,along(l,'order'),along(l,'holds')].map(x=>x.toFixed(3)).join()})
 for(const day of [0,30]){const all=seen(day);for(let i=0;i<all.length;i++)for(let j=0;j<i;j++)assert.notEqual(all[i],all[j],`${names[i]} and ${names[j]} on day ${day}`)}
 // By event as by value: what a start does on a later day to hair that is loose depends on the way.
 const later=[0,1,2,3,4,6,7,8,9].map(how=>along(loc({start:5,startMm:120},[{kind:'start',day:3,how}]).to(3),'contour').toFixed(3));assert.ok(new Set(later).size>=7,later.join())
})

test('tight retwists every two weeks cost hairs, those of every seven weeks do not',()=>{
 const of=(retwistEvery,retwistPull)=>mean([11,12,13].map(seed=>{const l=loc({retwistEvery,retwistPull},[],{seed}).to(730);return l.counts().standing})),usually=of(7,1),often=of(2,1.5);assert.ok(often<.9*usually,`${often} hairs stand in the root, ${usually} with a retwist every seven weeks`);assert.ok(of(7,0)<1.04*usually)
})

test('a loc that dries under the head gets flat, one that is dry at night stays round',()=>{
 const of=dryHow=>along(loc({dryHow,washEvery:3,retwistEvery:0}).to(200),'flat'),[air,blown]=[0,3].map(of);assert.ok(air>.008&&air>5*blown,`${air} and ${blown} flatter`)
})

test('an interlock that always goes the same way splits the root, one that goes round does not',()=>{
 const gap=pattern=>{const l=loc({retwistEvery:0},[{kind:'interlock',day:60,pattern}]).to(60);return max(...l.gap)},[two,three,four]=[0,1,2].map(gap);assert.ok(two>.3&&three<.1&&four<.1,`${two}, ${three}, ${four}`)
})

test('a loc that stays wet for more than a day begins to go mouldy, and a dryer or a deep clean helps',()=>{
 const thick={count:2600,side:36},of=(dryHow,care=[])=>along(loc({dryHow,washEvery:7,retwistEvery:0,waterUptake:1.5},care,thick).to(400),'mould'),wet=of(0);assert.ok(wet>.5,`${wet} days too wet`);assert.ok(of(2)<.3*wet,'a dryer');assert.ok(of(0,[{kind:'deepclean',day:400}])<.3*wet,'a deep clean')
 assert.equal(along(loc({washEvery:7,retwistEvery:0}).to(400),'mould'),0,'a thin loc dries in time')
})

test('a scar stays bare, and a bald patch that heals gets its hair back',()=>{
 const standing=(day,backMonths)=>loc({},[{kind:'bald',day:20,share:100,months:3,backMonths}]).to(day).counts().standing,usually=loc().to(1500).counts().standing;assert.equal(standing(1500,0),0);assert.ok(standing(120,6)<.1*usually&&standing(1500,6)>.8*usually,`${standing(120,6)}, ${standing(1500,6)} of ${usually}`)
})
