// Locking depends on the curl: a looser coil holds less, so its locs come later; straight hair hardly holds at all. And what goes with hands in
// the hair: how often a loc is pulled at.
import test from 'node:test'
import assert from 'node:assert/strict'
import {surface} from './agents.js'
import {coil} from './fibre.js'
import {Life} from './life.js'
import {Loc} from './loc.js'
import {sameLoc} from './test-tools.mjs'
import {usual} from './variables.js'

const turn=(curvature,twist)=>{const w=Math.hypot(curvature,twist);return {turnMm:2*Math.PI/w,coilRise:twist/w}}
/** Curls of the strand physics (strands/studies/hold.md), and straight hair. */
const curls={'4C':{},'4B':turn(.653,.248),'4A':turn(.56,.221),'3C':turn(.464,.131),straight:{turnMm:400,coilRise:.95}}
const places=[[.48,-.55,.69],[-.98,-.13,.15],[-.32,.67,.67]],count=300,run=Float64Array.from({length:count},(_,k)=>5*((k*.618)%1))
const made=(values={},{seed=11,place=2,care=[],...o}={})=>{const v={...usual,...values},own=care.map((e,i)=>({id:i+1,order:i,head:true,...e}));return new Loc({seed,id:place,values:v,count,normal:places[place],run,life:new Life({seed,values:v,care:own}),care:own,...o})}
const middle=list=>list.slice().sort((a,b)=>a-b)[list.length>>1]

test('the numbers of the curl law leave the usual 4C hair as it is, bit for bit',()=>{
 const was={...surface},first=made().to(200);assert.ok(Math.abs(coil(usual).curvature-.914)<.03,'the usual hair is the hair of the study')
 try{Object.assign(surface,{curlDrag:2,curlLeast:.3,curlTouch:.6,curlHooks:1,curlLasts:3,curlSprings:.6});sameLoc(made().to(200),first,'other numbers')
  const other=made(curls['3C']).to(200);Object.assign(surface,was);assert.notDeepEqual(made(curls['3C']).to(200).counts(),other.counts(),'for other hair they matter')
 }finally{Object.assign(surface,was)}
})
test('looser hair locks later: 4B and 4A up to three times as late as 4C, 3C later still, and straight hair not within a year',()=>{
 const days=[60,90,120,150,180,210,240,270,300,330,365,420,480,540,600,660,730],when={},locked={}
 for(const [name,values] of Object.entries(curls)){
  const firm=[],share=[];for(const seed of [11,12])for(let place=0;place<places.length;place++){const l=made(values,{seed,place});let day=Infinity;for(const d of days){l.to(d);const c=l.counts();if(day===Infinity&&c.locked>=.5)day=d;if(d===365)share.push(c.locked+.5*c.half);if(day<Infinity&&d>=365)break}firm.push(day)}
  when[name]=middle(firm);locked[name]=share.reduce((a,b)=>a+b)/share.length
 }
 const say=JSON.stringify({when,locked},(_,x)=>x===Infinity?'later':typeof x==='number'?+x.toFixed(2):x);assert.ok(when['4C']>=120&&when['4C']<=300,say)
 for(const name of ['4B','4A'])assert.ok(when[name]>=1.2*when['4C']&&locked[name]<locked['4C'],say);assert.ok(when['3C']>=when['4B'],say);assert.ok(locked['4B']>locked['4A']-.03&&locked['4A']>locked['3C']&&locked['3C']>2*locked.straight,say);assert.ok(locked.straight<.1,say)
 if(process.env.TELL)console.log(say)
})
test('hair that heat or a relaxer has straightened holds less where that happened',()=>{
 const before=made().to(200),hot=made({},{care:[{day:200,kind:'heat',degrees:230,seconds:60}],state:before.copy()});for(const e of hot.care)hot.happen(e);const a=before.strength(),b=hot.strength(),i=before.size>>1;assert.ok(hot.curled[i]<.3,`${hot.curled[i]} of the curl is left`);assert.ok(b[i]<.6*a[i],`${b[i]} N after ${a[i]} N`)
})
test('hands that touch twice as often pull at a loc twice as often, and a loc that nobody touches is never pulled at',()=>{
 const tears=touches=>{let n=0;for(const seed of [21,22,23]){const l=made({touches},{seed,wear:{pulls:12}}).to(1500);n+=l.wear.tears}return n},none=tears(0),some=tears(usual.touches),many=tears(4*usual.touches);assert.equal(none,0);assert.ok(some>0&&many>some,`${some} and ${many} times`)
})
