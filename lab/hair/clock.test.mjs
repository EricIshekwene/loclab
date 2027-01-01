import assert from 'node:assert/strict'
import test from 'node:test'
import {Clock,Growth,lives,month,never,phases,ratesOf,whiteAt,whiteSince,year} from './clock.js'

const usual={growthSpeed:298,speedSpread:.075,speedThickness:.33,growMonths:18,growSpread:.92,shortShare:0,restMonths:2.5,restSpread:1.1,gapChance:.8,gapMonths:2.8,gapSpread:1,fallDays:14,season:0,startDayOfYear:1,holeLoss:0,age:30,oldSlowing:0}
const make=(change={},count=40000,more={})=>new Clock({seed:11,values:{...usual,...change},count,...more})
const shares=c=>{const n=[0,0,0,0,0];for(let k=0;k<c.count;k++)n[c.phase(k)]++;return n.map(v=>v/c.count)}
const near=(a,b,tolerance,what)=>assert.ok(Math.abs(a-b)<=tolerance,`${what}: ${a}, wanted ${b} +- ${tolerance}`)

test('shares of the phases stay what the means demand, from day 0 to 10 years',()=>{
 const c=make(),wait=14/month,sum=18+2.5+.8*2.8
 for(const day of [0,30,200,1000,3650]){const s=shares(c.to(day))
  near(s[0],18/sum,.008,`growing, day ${day}`);near(s[1]+s[2],(2.5-wait)/sum,.006,`resting, day ${day}`);near(s[3],wait/sum,.004,`ready, day ${day}`);near(s[4],.8*2.8/sum,.006,`empty, day ${day}`)}
})
test('share of resting hair and shedding meet the measured values (01-J02, 01-J11, 01-J18)',()=>{
 const c=make().to(500),s=shares(c),seen=1-s[4];near((s[1]+s[2]+s[3])/seen,.122,.006,'rest among visible hairs')
 let fallen=0;const count=k=>{if(c.falls[k]>500&&c.falls[k]<=865)fallen++};c.to(1500,count);for(let k=0;k<c.count;k++)count(k);near(fallen/c.count/seen,.585,.03,'fallen hairs per visible hair and year')
})
test('speed: mean and spread over hairs, and length is exactly speed times time',()=>{
 const c=make();let a=0,b=0;for(let k=0;k<c.count;k++){a+=c.speed[k];b+=c.speed[k]**2};a/=c.count;near(a,1,.002,'mean');near(Math.sqrt(b/c.count-a*a),.075,.002,'spread')
 c.to(100);const k=c.generation.findIndex((g,i)=>g===0&&c.stops[i]>100&&c.born[i]<0),l=c.made(k);c.to(130);near(c.made(k)-l,30*.298*c.speed[k],1e-9,'30 days')
})
test('one step or thirty, forward or back: the same holes, number for number',()=>{
 const a=make({season:.25,holeLoss:.22},5000),b=make({season:.25,holeLoss:.22},5000)
 a.to(1000);for(let d=0;d<=1000;d+=1)b.to(d)
 const same=()=>{for(const name of lives)assert.deepEqual(a[name],b[name],name)}
 same();a.to(4000).to(1000);same()
})
test('any day: 200 years are calculated, no limit anywhere',()=>{
 const c=make({},3000).to(200*year),g=c.generation.reduce((x,y)=>x+y,0)/c.count;near(g,200*12/(18+2.5+.8*2.8),3,'hairs per hole in 200 years')
 near(shares(c)[0],18/22.74,.025,'growing after 200 years');assert.ok(Number.isFinite(c.made(5)))
})
test('rest ends when the hair has fallen: the days it waits are part of it, and both together spread as asked',()=>{
 const c=make({},20000),all=[];c.to(8000,k=>{if(c.generation[k]>0&&c.born[k]<5000)all.push((c.falls[k]-c.stops[k])/month)});const mean=all.reduce((a,x)=>a+x,0)/all.length,sd=Math.sqrt(all.reduce((a,x)=>a+(x-mean)**2,0)/all.length)
 near(mean,2.5,.03,'rest and waiting');near(sd,1.1,.05,'their spread')
})
test('where hair grows for a longer time, fewer hairs rest, and its life can be told hole by hole',()=>{
 const count=30000,at=f=>make({},count,{time:new Float64Array(count).fill(f)}).to(900),rest=c=>{const s=shares(c);return (s[1]+s[2]+s[3])/(1-s[4])},long=at(1.2),short=at(.86)
 near(rest(long),2.5/(18*1.2+2.5),.006,'crown');near(rest(short),2.5/(18*.86+2.5),.006,'temple')
 for(let k=0;k<3000;k++){const l=short.life(k,900).at(-1);assert.equal(l?.falls,short.generation[k]<0?undefined:short.falls[k]);assert.equal(l?.speed,short.generation[k]<0?undefined:short.speed[k])};const again=make({},count,{same:short});assert.deepEqual(again.to(2000).born,short.to(2000).born)
})
test('books of one hole: life() tells the same as to()',()=>{
 const c=make({season:.25},300).to(5000)
 for(const k of [0,17,120,299]){const l=c.life(k,5000),z=l.at(-1);assert.equal(z.generation,c.generation[k]);assert.equal(z.born,c.born[k]);assert.equal(z.falls,c.falls[k])
  for(let i=1;i<l.length;i++)assert.ok(l[i].born>=l[i-1].falls&&l[i].generation===l[i-1].generation+1)}
})
test('short growing phases: both ends of the open range (CHECK-1, correction 1)',()=>{
 // Fallen hairs under 30 mm: 8 % for the log-normal alone, about 30 % for the man in Fig. 2A.
 // Only hairs born before day 3,000 count, and all of them get the time to fall, otherwise long lives would be missing.
 const part=w=>{const c=make({shortShare:w},20000);let n=0,s=0;c.to(14000,k=>{if(c.generation[k]>0&&c.born[k]<3000){n++;if(c.made(k)<30)s++}});return s/n}
 near(part(0),.084,.008,'log-normal');const high=part(.3);assert.ok(high>.24&&high<.36,`with 30 % short: ${high}`)
 // The mean of all cycles stays 18 months.
 const c=make({shortShare:.3});let n=0,s=0;c.to(8000,k=>{if(c.generation[k]>0&&c.born[k]<4000){n++;s+=c.stops[k]-c.born[k]}});near(s/n/month,18,.8,'mean growing time')
})
test('season: more hairs fall in late summer, growth itself keeps its mean',()=>{
 const c=make({season:.25,startDayOfYear:1},60000),by=new Float64Array(12);c.to(year);c.to(8*year,k=>{const d=c.falls[k];if(d>=year&&d<5*year)by[Math.floor(d%year/year*12)]++})
 const summer=by[7]+by[8]+by[9],winter=by[1]+by[2]+by[3];assert.ok(summer/winter>1.3&&summer/winter<2.2,`late summer over winter ${summer/winter}`)
 const flat=make({season:0},60000),n=new Float64Array(12);flat.to(year);flat.to(8*year,k=>{const d=flat.falls[k];if(d>=year&&d<5*year)n[Math.floor(d%year/year*12)]++});const m=n.reduce((x,y)=>x+y)/12;assert.ok(Math.max(...n)/m<1.06&&Math.min(...n)/m>.94,'no season: no wave')
})
test('washing takes ready hairs out, so fewer wait, and the next hair comes sooner by the time saved',()=>{
 const pulls=Array.from({length:400},(_,i)=>({day:i*7,share:.8})),x=shares(make({},30000).to(700)),y=shares(make({},30000,{pulls}).to(700))
 assert.ok(y[3]<.75*x[3],`${y[3]} of ${x[3]}`);near(y[0],x[0]/(1-x[3]+y[3]),.006,'growing')
})
test('a plucked hair comes back by the clock: 9 of 10 within 129 days',()=>{
 const count=4000,free=make({},count),touched=Array.from({length:count},(_,who)=>({who,day:50,kind:'pluck'})),c=make({},count,{touched}).to(50.5)
 let had=0;free.to(50);for(let k=0;k<count;k++)if(free.phase(k)!==phases.empty){had++;assert.equal(c.phase(k),phases.empty)}
 c.to(50+129);let back=0;for(let k=0;k<count;k++)if(free.phase(k)!==phases.empty&&c.phase(k)!==phases.empty)back++;near(back/had,.9,.02,'back after 129 days')
})
test('hair turns white with age: hole by hole, from the root, never back, and no hair changes its colour',()=>{
 const values={age:40,whiteFrom:44,season:.25,holeLoss:.22},c=make(values,20000),stands=k=>c.phase(k)!==phases.empty,was=new Map();let before=0
 assert.ok(c.white.every(x=>x===never),'none is white at 40')
 for(const years of [4,10,20,30,40]){
  c.to(years*year);let white=0,all=0,wanted=0;const speed=[0,0],n=[0,0]
  for(let k=0;k<c.count;k++){if(!stands(k))continue;const is=c.generation[k]>=c.white[k];all++;white+=is;wanted+=whiteAt(c.values,c.born[k]);speed[+is]+=c.speed[k];n[+is]++}
  near(white/all,wanted/all,.012,`white after ${years} years`);assert.ok(white/all>=before,`${white/all} after ${before}`);before=white/all
  if(n[1]>3000)near(speed[1]/n[1]/(speed[0]/n[0]),1.1,.01,'white hair grows 10 % faster')
  for(const [k,g] of was)assert.equal(c.white[k],g,`hole ${k} changed its mind`);for(let k=0;k<c.count;k++)if(c.white[k]<=c.generation[k])was.set(k,c.white[k])
 }
 assert.ok(before>.95,`${before} are white at 80`);const first=[...was].filter(([,g])=>g>0).length;assert.ok(first>15000,`${first} holes turned white with a later hair`)
 const other=make(values,20000).to(40*year);assert.deepEqual(other.white,c.white);assert.ok(c.to(0).white.every(x=>x===never),'back at 40')
 // The share of white hair of an older case gives an age, and that age the same share.
 for(const share of [.01,.2,.5,.9,1])near(whiteAt({age:60,whiteFrom:whiteSince(share,60)},0),share,1e-9,'there and back')
})
test('growth of an average hair: before 0, between days, ageing',()=>{
 const g=new Growth(usual);near(g.at(-10),-2.98,1e-12,'before 0');near(g.at(.5),.149,1e-9,'half a day');near(g.at(12*year),12*year*.298,1e-6,'nothing changes from 30 to 42')
 // The speed of a person is that at the age of 30. Younger people grow 3 % faster, older ones slower year by year.
 for(const [age,wanted] of [[18,1/.97],[22,1/.97],[30,1],[50,1],[70,.96],[100,.9]])near(new Growth({...usual,age,oldSlowing:.2}).rate(0)/.298,wanted,1e-12,`speed at ${age}`)
 const young=new Growth({...usual,age:20}).at(12*year);assert.ok(young>12*year*.298&&young<12*year*.298/.97);near(new Growth({...usual,age:60,oldSlowing:.2}).rate(10*year)/.298,.96,1e-12,'ten years later')
 assert.ok(ratesOf(usual).grow.mean===18*month)
})
