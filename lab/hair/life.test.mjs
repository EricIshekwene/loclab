// Days and nights: how often something rubs, where on the head, and how habits follow each other.
import test from 'node:test'
import assert from 'node:assert/strict'
import {airStiff,loosens} from './agents.js'
import {gate,grips,hanging,leans,Life,mist,nightShare,sleeping,strokesOf,styled,sweat,washing} from './life.js'
import {Loc} from './loc.js'
import {usual} from './variables.js'
const near=(a,b,by=1e-9,text)=>assert.ok(Math.abs(a-b)<=by,text??`${a} is not ${b}`)

test('a place carries the nights that are spent on it, and every place carries a little',()=>{
 const at=(n,lying)=>nightShare(n,usual,lying),s=usual.sideShare;near(at([1,0,0]),s/2);near(at([-1,0,0]),s/2);near(at([0,1,0]),.93-s);near(at([0,-1,0]),.07);assert.equal(at([0,0,1]),.02)
 near(at([-1,0,0],0),.2*s/2+.8);near(at([1,0,0],0),.2*s/2);assert.ok(at([.6,.6,.5])>at([.3,.3,.9]));near(hanging.share(usual),(s+.93-s)/3);assert.equal(leans([0,1,0]),1);assert.equal(leans([1,0,0]),0)
 let sum=0;for(let i=0;i<4;i++)sum+=at([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]][i]);near(sum,1)
})
test('longer and harder washing rubs more and presses harder, but less than in proportion',()=>{
 const [a]=washing(usual),[b]=washing(usual,{minutes:6,pressure:2*usual.washHand});assert.equal(b.rubs,2*a.rubs);assert.ok(b.kPa>1.7*a.kPa&&b.kPa<2*a.kPa);assert.ok(a.wet)
 const n=sleeping(usual,{cover:0}),satin=sleeping(usual,{cover:1}),bonnet=sleeping(usual,{cover:2});assert.ok(gate(n.grip)>4*gate(satin.grip),`cotton ${gate(n.grip)}, satin ${gate(satin.grip)}`);assert.equal(bonnet.rubs,satin.rubs/2);assert.equal(gate(.5),0);assert.equal(gate(3),1);assert.ok(grips.wool>grips.cotton)
 assert.equal(sleeping(usual,{hours:3.75}).rubs,sleeping(usual).rubs/2)
})
test('everything else that happens in a day comes with its length and its strength',()=>{
 const [walk]=strokesOf.moving({minutes:10,what:0}),[run]=strokesOf.moving({minutes:10,what:1});assert.ok(run.g>4*walk.g&&run.rubs>walk.rubs);assert.equal(strokesOf.scratching(3)[0].rubs,3*strokesOf.scratching(1)[0].rubs);assert.equal(strokesOf.leaning(4,usual)[0].at,'back')
 assert.ok(sweat({minutes:45,what:1})>.6&&sweat({minutes:45,what:1})<1);assert.ok(sweat({minutes:45,what:0})<.15);assert.equal(mist(50),0);assert.ok(mist(95)>mist(75))
})
test('a hairstyle holds a loc where the style has it',()=>{
 const back=[0,.85,.53],side=[-.8,.3,.5],front=[0,-.8,.6],at=(what,normal,long=250)=>styled(what,normal,long)
 // The way to the band goes round the head. A loc that does not reach it stays out.
 const [near,far,farther]=[back,side,front].map(n=>at(0,n).band);assert.ok(near<30&&far>2*near&&farther>1.5*far&&farther<250,`${near}, ${far} and ${farther} mm`);assert.equal(at(0,front,100),null);assert.ok(at(0,back,60))
 // A ponytail hangs free behind its band, a bun is wound up to the end; a roll lies on the scalp and reaches the roots, a twist begins a little further out and needs some length.
 const [one,bun,thick,twist]=[0,1,2,3].map(what=>at(what,side));assert.equal(one.band,bun.band);assert.ok(one.to<250&&bun.to>250);assert.equal(thick.from,0);assert.equal(thick.band,undefined);assert.ok(twist.from>0&&twist.from<30&&twist.band>200);assert.equal(at(3,side,30),null);assert.ok(at(2,side,30))
 // Its small moves only work there: a roll that is worn for two weeks winds up hair all along the loc, a ponytail only beside its band.
 const v={...usual,retwistEvery:0},grown=care=>new Loc({seed:11,values:v,count:200,normal:back,care,life:new Life({seed:11,values:v,care})}).to(700),none=grown([])
 const moved=what=>{const l=grown([{id:1,order:1,head:true,day:700,kind:'style',what,tightness:0,hours:336,every:0,times:0}]),more=(from,to)=>{let sum=0;for(let i=l.pieceAt(l.placeFromSkin(to));i<l.pieceAt(l.placeFromSkin(from));i++)sum+=Math.abs(l.holds[i]-none.holds[i]);return sum};return {root:more(2,20),end:more(40,90)}},roll=moved(2),tail=moved(0)
 assert.ok(roll.root>0&&roll.end>0&&tail.root>0,JSON.stringify({roll,tail}));assert.equal(tail.end,0,'behind its band a ponytail hangs free')
})
test('habits come again after their interval, and a wash always comes before a retwist',()=>{
 const v={...usual,washEvery:14,firstWash:10,retwistEvery:5},life=new Life({seed:3,values:v}),{washes,retwists}=life.before(3000);assert.equal(washes[0],10);near(retwists.length,3000/35,6);near(washes.length,3000/14,45)
 for(const day of retwists)assert.ok(washes.includes(day),`day ${day}`);for(let i=1;i<retwists.length;i++){const gap=retwists[i]-retwists[i-1];assert.ok(gap>35*.4&&gap<35*1.6,`${gap} days`)}
 const late=new Life({seed:3,values:v});assert.equal(late.washed(washes[90]),true);assert.deepEqual(late.before(3000),{washes,retwists},'asked from the end or from the beginning');assert.notDeepEqual(new Life({seed:4,values:v}).before(3000).washes,washes)
 const none=new Life({seed:3,values:{...v,washEvery:0,retwistEvery:0}});assert.deepEqual(none.before(5000),{washes:[],retwists:[]});assert.equal(none.nextStrain(40),Infinity)
})
test('a wash that somebody asks for moves the next one of the habit',()=>{
 const v={...usual,washEvery:20,firstWash:20,retwistEvery:0},plain=new Life({seed:5,values:v}).before(200).washes,asked=new Life({seed:5,values:v,care:[{kind:'wash',day:31}]}),{washes}=asked.before(200);assert.equal(plain[0],20);assert.deepEqual(washes.slice(0,2),[20,30],'on the day before the head is 31 days old');assert.ok(washes[2]-30>=10&&washes[2]-30<=30);assert.ok(!asked.washed(30)&&asked.washed(20),'the one that was asked for is an event and no habit')
 const other=new Life({seed:5,values:v,care:[{kind:'habits',day:100,washEvery:5,retwistEvery:0,retwistBy:0,nightCover:0,separateBy:0}]});assert.equal(other.at(99).washEvery,20);assert.equal(other.at(100).nightCover,0);assert.ok(other.before(200).washes.filter(d=>d>=100).length>=15)
})
test('other air, sun and water count from their day on, and the habits stay as they are',()=>{
 const life=new Life({seed:5,values:usual,care:[{kind:'surroundings',day:100,humidity:85,sunHours:6,dust:9,hardWater:1},{kind:'habits',day:200,washEvery:5,retwistEvery:0,retwistBy:0,nightCover:0,separateBy:0},{kind:'surroundings',day:300,humidity:20}]})
 const at=day=>{const {humidity,sunHours,dust,hardWater,washEvery}=life.at(day);return [humidity,sunHours,dust,hardWater,washEvery]},first=at(99);assert.deepEqual(first,[usual.humidity,usual.sunHours,usual.dust,usual.hardWater,usual.washEvery]);assert.deepEqual(at(100),[85,6,9,1,usual.washEvery]);assert.deepEqual(at(250),[85,6,9,1,5]);assert.deepEqual(at(300),[20,6,9,1,5],'what is not named stays')
 // Hair is a tenth stiffer in dry air and much softer in damp air, and never stiffer in damper air.
 assert.equal(loosens(50),1);near(loosens(20),.87,.02);near(loosens(82),1.82,.03);near(loosens(100),3.57,.05);for(let h=0;h<100;h++)assert.ok(loosens(h+1)>=loosens(h)-1e-12,`${h} %`)
 near(airStiff(20),1.1,.02);near(airStiff(50),1,1e-12);near(airStiff(82),.76,.02);near(airStiff(100),.45,.03);for(let h=0;h<100;h++)assert.ok(airStiff(h+1)<=airStiff(h)+1e-12,`${h} %`)
})
test('every day brings its strokes, the same for whoever asks and whenever',()=>{
 const v={...usual,sportHours:3,headrest:2,flakes:2,coverHours:4},life=new Life({seed:9,values:v}),kinds=new Set();for(let day=0;day<28;day++)for(const s of life.on(day).strokes)kinds.add(s.kind);for(const k of ['night','touch','scratch','lean','move','cover'])assert.ok(kinds.has(k),k)
 const again=new Life({seed:9,values:v});for(const day of [27,3,15])assert.deepEqual(again.on(day).strokes,life.on(day).strokes);const luck=Array.from({length:400},(_,d)=>life.luck(d)),mean=luck.reduce((a,b)=>a+b)/400;near(mean,1,.05);assert.equal(life.on(5),life.on(5))
 const touch=x=>new Life({seed:9,values:{...usual,touches:x}}).on(1).strokes.find(s=>s.kind==='touch').rubs;assert.equal(touch(0),0);assert.equal(touch(20),2*touch(10))
})
