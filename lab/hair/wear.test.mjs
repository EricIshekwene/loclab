// What years do to a loc: weathering, hairs that break, lint, and the pull it bears.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Loc} from './loc.js'
import {slide} from './roots.js'
import {books,checkTangles,sameLoc} from './test-tools.mjs'
import {usual} from './variables.js'
import {combing,layersLeft,loadOf,opensHalf,scales,sun,sunOf,wearOf} from './wear.js'

/** A loc from the side of the head, where a night wears most. `fast` = it ages so many times faster than usual. */
const make=({fast=1,wear={},values={},...o}={})=>new Loc({seed:5,id:3,values:{...usual,...values},count:160,normal:[1,0,0],run:Float64Array.from({length:160},(_,k)=>(k*7)%9),wear:{wearOff:fast*scales.perStroke,...wear},...o})
const names=l=>l.fallen.map(f=>[f.k,f.gen,f.part].join())
/** Mean of a list over the pieces from `a` to `b` mm from the end of the loc, weighted with their hair. */
const mean=(l,list,a,b)=>{let z=0,s=0,w=0;for(const p of l.body()){z+=p.long;if(z>=a&&z<b){s+=list[p.i]*l.hair[p.i];w+=l.hair[p.i]}}return s/w}

test('hairs break at the surface, under the comb and in a tear, and no hair gets lost in the books',()=>{
 const l=make({fast:12,wear:{pulls:12}});let parts=0
 for(const year of [1,2,4,6,8]){
  l.to(365*year);const {far}=books(l),n=names(l);assert.ok(far<.01,`year ${year}: a hole misses ${far} mm`);checkTangles(l,`year ${year}`);assert.equal(new Set(n).size,n.length,'two pieces of hair with one name')
  let hair=0,long=0;for(let i=0;i<l.size;i++)hair+=l.hair[i];for(let h=0;h<l.count+l.fallenCount;h++)if(h>=l.count||l.lengthOf(h)>0)long+=l.mmOn(h,-1e9,1e9);assert.ok(Math.abs(hair/long-1)<1e-9,`year ${year}: ${hair} mm in the pieces, ${long} in the hairs`);parts=Math.max(parts,l.counts().parts)
 }
 const w=l.wear;assert.ok(w.combed>0,'nothing broke under the comb');assert.ok(w.wornOff>100,`${w.wornOff} hairs wore through`);assert.ok(w.tears>0&&w.tornMm>0,'it never tore');assert.ok(w.tornMm<=l.cutMm+1e-9);assert.ok(parts>50,`${parts} broken ends lie in the loc`)
})
test('day by day, in one long step and from a copy on the way: the same loc, also while hairs break and it tears',()=>{
 const o={fast:12,wear:{pulls:12}},one=make(o).to(1500),many=make(o);for(let d=1;d<=1500;d++)many.to(d);sameLoc(one,many,'day by day');assert.ok(one.wear.wornOff>0&&one.wear.tears>0);assert.deepEqual(one.wear,many.wear)
 const half=make(o).to(701);sameLoc(make({...o,state:half.copy()}).to(1500),one,'from a copy of day 701')
})
test('old ends are more worn than new growth, cotton wears more than satin, and a loc at the side more than one at the top',()=>{
 const l=make({values:{nightCover:0}}).to(5*365),end=mean(l,l.worn,2,20),root=mean(l,l.worn,l.counts().length-20,l.counts().length);assert.ok(end>5*root,`${end} layers off at the end, ${root} near the skin`);assert.ok(mean(l,l.wornIn,2,20)<.2*end)
 const satin=make({values:{nightCover:1}}).to(5*365);assert.ok(mean(satin,satin.worn,2,20)<.6*end)
 // Where the head does not lie at night. The rest of the day rubs everywhere, so it is left out here.
 const quiet={nightCover:0,headrest:0,sportHours:0,flakes:0,touches:0},near=l=>mean(l,l.worn,l.counts().length-15,l.counts().length);assert.ok(near(make({values:quiet,normal:[0,0,1]}).to(5*365))<.3*near(make({values:quiet}).to(5*365)))
 // On cotton the outer hairs of the oldest ends have two of their seven layers left after ten years. Nobody measured it: that is where the assumption puts it.
 const old=make({values:{nightCover:0}}).to(10*365);assert.ok(layersLeft(mean(old,old.worn,2,20))<2.5&&layersLeft(end)>3,`${layersLeft(end)} layers left after 5 years, ${layersLeft(mean(old,old.worn,2,20))} after 10`)
})
test('sun takes strength from the outer hairs alone, and none from hair that never sees it',()=>{
 const l=make().to(5*365),dark=make({values:{sunHours:0}}).to(5*365),out=mean(l,l.sound,2,20);assert.ok(Math.abs(out/Math.exp(-5*365*sunOf(usual.sunHours))-1)<.1,`${out}`);assert.equal(mean(l,l.soundIn,2,20),1);assert.equal(mean(dark,dark.sound,2,20),1);assert.ok(mean(l,l.dark,2,20)<out&&mean(dark,dark.dark,2,20)===1)
 // The source: ten weeks in the summer sun of 35,200 langleys took 38 % of the force on average (four groups), ten weeks of winter with 10,200 langleys 7 %.
 const left=dose=>Math.exp(-sun.perDose*dose);assert.ok(Math.abs(1-left(3.52)-.304)<.01);assert.ok(Math.abs(1-left(1.02)-.0998)<.005)
})
test('a comb breaks as many hairs as the lengths of combed hair tell, more of weakened hair, and none where nothing is loose',()=>{
 // A loc that was left alone for 40 days is combed ten times as much as usual, so that there is something to count.
 const day=300,loose=l=>{let mm=0,n=0;for(let k=0;k<l.count;k++)if(l.lengthOf(k)>0){const from=Math.max(l.tipOf(k),l.lastWindings(k,1)[0]??-1e9);mm+=l.mmOn(k,from,1e9);n++}return [mm,n]}
 let broke=0,expected=0,weak=0;for(let id=0;id<12;id++){
  const o={id,values:{retwistEvery:0,separateBy:0}},l=make(o).to(day),[mm]=loose(l),was=l.wear.combed;for(let i=0;i<20;i++){const q=make({...o,from:l,wear:{}});q.happen({kind:'retwist',how:1})}
  const many=make({...o,wear:{catches:20*combing.catches}}).to(day),before=many.wear.combed;many.happen({kind:'retwist',how:1});broke+=many.wear.combed-before;expected+=20*combing.catches*mm/50*Math.exp(-1/combing.at);assert.equal(was,0)
  const bleached=make({...o,wear:{catches:20*combing.catches}}).to(day);bleached.sound.fill(.64);bleached.soundIn.fill(.64);bleached.happen({kind:'retwist',how:1});weak+=bleached.wear.combed
 }
 assert.ok(broke>.6*expected&&broke<1.7*expected,`${broke} hairs broke, ${expected.toFixed(1)} expected from the mean hair`);assert.ok(weak>3*broke,`${weak} bleached hairs broke against ${broke}`)
})
test('a loc bears what its hairs bear: a thin neck little, a healthy body much, and its last millimetres almost nothing',()=>{
 const l=make({count:600,run:undefined}).to(730),s=l.strength(),b=l.body(),L=l.counts().length,at=mm=>{let z=0;for(const p of b){z+=p.long;if(z>=mm)return p.i}return b.at(-1).i};assert.ok(s[at(L/2)]>40&&s[at(L/2)]<200,`${s[at(L/2)]} N in the middle`);assert.ok(s[at(1.5)]<1,`${s[at(1.5)]} N at the end`);assert.ok(s[at(1.5)]<s[at(6)]&&s[at(6)]<s[at(20)])
 // 10 N need 20 taut hairs of .5 N (08-J09: 16 to 29); because not all are taut at once it takes more here.
 const thin=make({count:34,run:undefined}).to(730),neck=thin.strength()[thin.body().at(-3).i],standing=thin.counts().standing;assert.ok(neck>3&&neck<standing*.7,`${neck} N at a neck of ${standing} hairs`)
})
test('where a strong pull meets a weak place, what lies beyond it goes, hairs in the skin stay, and the loc grows on',()=>{
 const l=make({fast:12,wear:{pulls:20}});let seen=0;for(let q=4;q<30&&seen<3;q++){
  // The same day without the pull: a wash or a retwist on it makes a loc longer or shorter as well.
  l.to(91*q-1);const was=l.wear,standing=l.counts().standing,whole=make({fast:12,state:structuredClone(l.copy())});whole.set('pulls',.01);whole.to(91*q);l.to(91*q);if(l.wear.tornMm>was.tornMm+50){seen++;assert.ok(l.counts().standing>=standing-2);assert.ok(l.counts().length<whole.counts().length+.5,`day ${91*q}: ${l.counts().length} mm, whole ${whole.counts().length}`)}
 }
 assert.ok(seen>0);const length=l.counts().length,{tears}=l.wear;l.to(l.day+89);assert.equal(l.wear.tears,tears);assert.ok(l.counts().length>length,'until the next strong pull it grows')
})
test('lint gathers with the years, less under a bonnet, and weighs nothing in the books',()=>{
 const l=make({values:{nightCover:0}}).to(3*365),b=make({values:{nightCover:2}}).to(3*365);assert.ok(mean(l,l.lint,2,30)>2*mean(b,b.lint,2,30));assert.ok(mean(l,l.lint,2,30)>.5&&mean(l,l.lint,2,30)<20)
})
test('wet new growth stretches under a heavy loc, so long locs gain more of the growth than short ones',()=>{
 const gain=(wear,a,b)=>{const l=make({count:300,run:undefined,wear}),x=l.to(a).counts().length,y=l.to(b).counts().length;return (y-x)/(l.clock.growth.at(b)-l.clock.growth.at(a))},more=(a,b)=>gain({},a,b)/gain({load:0},a,b),young=more(100,465),old=more(1800,2165);assert.ok(old>1.06&&old>young+.03,`the weight adds ${young} in year 1, ${old} in year 6`)
 // A coil of 4C hair stands half of the way between its own height and straight at about .5 mN when it is wet; a wider one gives way sooner.
 const half=opensHalf(usual,slide.bend);assert.ok(half>.3e-3&&half<.8e-3);assert.ok(opensHalf({turnMm:9.2,coilRise:.26},slide.bend)<.6*half);assert.ok(loadOf(usual,.0045,1)>0);assert.equal(wearOf({rubs:1,kPa:4.5,reach:13,grip:1.7}),1)
})
