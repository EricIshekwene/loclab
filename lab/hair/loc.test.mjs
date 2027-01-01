import test from 'node:test'
import assert from 'node:assert/strict'
import {Loc} from './loc.js'
import {lawList,laws} from './laws.js'
import {Life} from './life.js'
import {checkTangles,sameLoc} from './test-tools.mjs'
import {usual} from './variables.js'

const count=240,make=(o={})=>{const n=o.count??count;return new Loc({seed:5,id:3,values:usual,count:n,run:Float64Array.from({length:n},(_,k)=>(k*7)%9),...o})}
const same=sameLoc

test('no hair gets lost in the books: what grew stands, lies in the loc or has fallen out',()=>{
 const l=make(),begin=Array.from(l.clock.generation),had=Array.from(l.first,x=>x>0)
 for(const day of [0,1,40,200,900,2500]){
  l.to(day);const c=l.counts();let ever=0;for(let k=0;k<count;k++){const g=l.clock.generation[k];ever+=Math.max(0,g)-Math.max(0,begin[k])+(had[k]||begin[k]<0&&g>=0?1:0)}
  assert.equal(c.standing+c.held+c.lost,ever,`day ${day}`)
 }
})
test('the hair in the pieces is the hair of the hairs',()=>{
 for(const day of [0,90,700]){
  const l=make().to(day),c=l.clock,G=c.growth;let long=0,volume=0
  const add=(k,mm)=>{long+=mm;volume+=mm*l.area[k]};for(let k=0;k<count;k++)if(!l.out[k]&&c.generation[k]>=0&&c.born[k]<=day){if(l.breaks[k]){add(k,l.lengthOf(k));continue}const old=c.generation[k]===0&&l.first[k]>0,grown=G.at(Math.min(day,Math.max(0,c.stops[k]))) ;add(k,old?l.first[k]+grown*l.speed[k]:(grown-G.at(c.born[k]))*l.speed[k])}
  for(const f of l.fallen)add(f.k,(f.root-f.tip)*f.speed)
  let hair=0,sum=0;for(let i=0;i<l.size;i++){hair+=l.hair[i];sum+=l.volume[i]}
  // A tip that was never cut is thinner, so the volume may be a little less than length times full thickness.
  assert.ok(Math.abs(hair/long-1)<.01,`day ${day}: ${hair} mm in the pieces, ${long} in the hairs`);assert.ok(sum/volume<1.001&&sum/volume>.8,`day ${day}: ${sum} mm3 in the pieces, ${volume} in the hairs`)
 }
})
test('day by day gives the same loc as one long step, and the same number gives the same loc',()=>{
 const one=make().to(150),many=make();for(let d=1;d<=150;d++)many.to(d);same(one,many,'day by day')
 same(one,make().to(150),'made again');same(one,make({same:make()}).to(150),'made from a copy of day 0')
 assert.notDeepEqual(one.counts(),make({seed:6}).to(150).counts());assert.notDeepEqual(one.counts(),make({id:4}).to(150).counts())
})
test('what lies beyond every tangle is counted on one by one as it is counted anew, also on hairs with more than 254 of them, with knots and after a cut',()=>{
 // A loc that works on for many days counts on. One that is put away every evening counts all of it anew in the morning.
 const few=60,hooked=()=>{const l=make({count:few,laws:{...laws,knots:.002}}).to(900);l.hooks(0,0,l.skin,0,{perMm:3});return l}
 const many=l=>{const on=new Map();let knots=0;for(let j=0;j<l.tangles;j++){const x=l.tangle(j);knots+=x.knot;if(x.kind!=='hook')for(const h of [x.a,x.b])on.set(h,(on.get(h)??0)+1)}return {knots,long:[...on.values()].filter(n=>n>254).length}}
 for(const [what,begin] of [['hooked',hooked],['hooked and cut',()=>hooked().cut(60)]]){
  const one=begin();assert.ok(many(one).knots>5&&many(one).long>5,`${what}: ${JSON.stringify(many(one))}`);one.to(960);const daily=begin();for(let d=901;d<=960;d++)daily.to(d);same(one,daily,what);checkTangles(one)
 }
})
test('there is no last day: twenty years run through and the loc keeps growing',()=>{
 const l=make({count:120});let before=0;for(const year of [1,5,10,20]){const c=l.to(365*year).counts();assert.ok(c.length>before&&Number.isFinite(c.length)&&Number.isFinite(c.width),`year ${year}`);before=c.length}
 const growth=l.skin;assert.ok(growth>2000&&growth<2400,`the average hair has made ${growth} mm`)
})
test('hairs never hold each other in more places than they touch, and never in fewer than none',()=>{
 for(const day of [30,150,600]){const l=make().to(day);for(let i=0;i<l.size;i++){assert.ok(l.holds[i]>=0,`piece ${i}`);if(l.hairs[i]>=1)assert.ok(l.holds[i]<=laws.windShare/.05*l.packing[i],`piece ${i}: ${l.holds[i]} holds per mm at a packing of ${l.packing[i]}`);assert.ok(l.order[i]>=0&&l.order[i]<=1);assert.ok(l.packing[i]>0&&l.packing[i]<.5);assert.ok(l.contour[i]>=1)}}
})
test('new growth at the skin is loose, and an old loc is not',()=>{
 let young=0,old=0;for(let id=0;id<6;id++){const l=make({id}).to(700),b=l.body(),top=l.skin;const near=b.filter(p=>p.place>top-8),far=b.filter(p=>p.place>top-160&&p.place<top-100);young+=near.reduce((s,p)=>s+p.holds,0)/near.length/6;old+=far.reduce((s,p)=>s+p.holds,0)/far.length/6}
 assert.ok(young<.05,`holds per mm at the skin ${young}`);assert.ok(old>.15,`holds per mm in hair of about 400 days ${old}`)
})
test('hair that is never washed, slept on or touched never locks',()=>{
 const still={...usual,washEvery:3650,firstWash:3650,nightMoves:0,touches:0,headrest:0,sportHours:0,coverHours:0,flakes:0,retwistEvery:0},l=make({values:still,life:new Life({seed:5,values:still})}).to(200);let most=0;for(const p of l.body())if(p.place<-10)most=Math.max(most,p.holds);assert.ok(most<1e-6,`${most} holds per mm without any movement`)
})
test('every free number has its range, and its value lies in it',()=>{
 for(const l of lawList){assert.ok(l.value>=l.low&&l.value<=l.high,l.key);if(l.fits)assert.ok(l.value>=l.fits[0]&&l.value<=l.fits[1]&&l.fits[0]>=l.low&&l.fits[1]<=l.high,l.key+' lies outside what fits');assert.ok(l.now&&l.goal&&l.label,l.key)}
})
test('a whole head of locs shares one fast program, because a browser allows only about a hundred',()=>{
 const Usual=WebAssembly.Instance;let made=0;WebAssembly.Instance=class extends Usual{constructor(...a){super(...a);made++}}
 try{const life=new Life({seed:5,values:usual}),locs=Array.from({length:140},(_,id)=>new Loc({seed:5,id,values:usual,count:60,life}));for(const day of [3,50])for(const l of locs)l.to(day);assert.ok(made<=1,`${made} programs for 140 locs`)}finally{WebAssembly.Instance=Usual}
})
test('locs that take turns give the same as one after the other',()=>{
 const life=new Life({seed:6,values:usual}),make=()=>[0,1,2].map(id=>new Loc({seed:6,id,values:usual,count:300+90*id,life})),a=make(),b=make();for(let day=1;day<=160;day+=3)for(const l of a)l.to(day);for(const l of b)l.to(160)
 for(let i=0;i<3;i++){assert.deepEqual([...a[i].holds.subarray(0,a[i].size)],[...b[i].holds.subarray(0,b[i].size)]);assert.deepEqual(a[i].fallen,b[i].fallen);assert.equal(a[i].lost,b[i].lost)}
})
test('a rolled root opens in the next wash, an interlocked one mostly stays',()=>{
 // Order in the youngest 2 to 10 mm, right after the third retwist and after the next wash that comes without one.
 const kept=by=>{
  const values={...usual,retwistBy:by},life=new Life({seed:5,values});let twist=0,wash=0;for(let d=1;d<400&&!wash;d++){const a=life.before(d),b=life.before(d+1);if(b.retwists.length===3&&a.retwists.length===2)twist=d+1;else if(twist&&b.washes.length>a.washes.length)wash=d+1}
  let before=0,after=0;for(let id=0;id<5;id++){const l=make({values,life,id}),order=()=>{const p=l.body().filter(x=>x.place>l.skin-10&&x.place<l.skin-2);return p.reduce((q,x)=>q+x.order,0)/p.length};l.to(twist);const root=l.skin;before+=order()/5;l.to(wash);const p=l.body().filter(x=>x.place>root-10&&x.place<root-2);after+=p.reduce((q,x)=>q+x.order,0)/p.length/5}
  return {twist,wash,before,after}
 }
 for(const by of [0,1]){const r=kept(by);assert.ok(r.before>.65&&r.after<.5*r.before,`by ${by}: ${JSON.stringify(r)}`)}
 const r=kept(2);assert.ok(r.before>.5&&r.after>.7*r.before,JSON.stringify(r))
})
test('a retwist also rolls about the first inch of the loc, and leaves what is locked and what is still in order as it is',()=>{
 const l=make({count:400}).to(33),was=l.body().map(p=>({...p}));l.retwist();const now=l.body();let below=0
 for(let i=now.length-1;i>=0;i--){const a=was[i],b=now[i];assert.ok(b.order>=a.order-1e-12,`the order of piece ${i} falls`);if(a.place<0){below+=b.long;if(below<20&&a.holds<.02)assert.ok(b.order>=.85,`${below.toFixed(0)} mm below the new growth: order ${b.order}`);if(below>30)assert.equal(b.order,a.order)}}
})
