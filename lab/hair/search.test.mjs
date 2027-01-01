// Looking for a head with results that somebody has locked.
import assert from 'node:assert/strict'
import test from 'node:test'
import {partition,withShares} from '../grid.js'
import {base,hairBase,scalpBase} from '../settings.js'
import {levers} from './levers.js'
import {findHead,growHere,judge,leastMove,results,wanted} from './search.js'
import {scales} from './slopes.js'
import {stageNames} from './stages.js'

const settings={...base,...scalpBase,...hairBase,'hair.on':true,count:120,ageDays:400},near=(a,b,d,what)=>assert.ok(Math.abs(a-b)<=d,`${what}: ${a}, not ${b}`)
/** Grows only a few locs also where the whole head is asked for, so that a test does not take minutes. */
const some=n=>(a,days,o)=>growHere(a,days,o.ids?o:{...o,few:o.few||n})

test('the smallest move meets a goal exactly, leaves locked values alone and says what is still missing',()=>{
 // A made-up person: two values count, one of them twice as much, and nothing bends.
 const at=key=>levers.findIndex(l=>l.key===key),[a,b]=[at('hair.density'),at('hair.washRubs')],slope=Array(levers.length).fill(0);slope[a]=2;slope[b]=1
 const person={free:[a,b],way:(i,m)=>m*scales[levers[i].key][1]}
 const {moves,size,left}=leastMove(person,[{b:slope,short:5}]);near(moves[0],2,1e-6,'the value that counts twice');near(moves[1],1,1e-6,'the other one');near(size,Math.sqrt(5),1e-6,'length');near(left[0],0,1e-6,'missing')
 const one=leastMove({...person,free:[b]},[{b:slope,short:2}]);near(one.moves[0],2,1e-6,'with the first one locked')
 const far=leastMove({...person,free:[b]},[{b:slope,short:9}]);near(far.moves[0],3.5,1e-6,'at its farthest');near(far.left[0],5.5,1e-6,'missing then')
 assert.equal(leastMove(person,[{b:slope,short:-1,least:true}]).size,0,'more than enough needs no move')
})
test('wishes are checked, and get what was left out',()=>{
 assert.deepEqual(wanted({width:{value:8}}),[{key:'width',value:8,within:.5,every:true}]);assert.throws(()=>wanted({width:{value:0}}),/Width goes from 1/);assert.throws(()=>wanted({colour:{value:1}}),/no result/);assert.throws(()=>wanted({stage:{value:7}}),/Stage goes from 0 to 4/)
 assert.equal(results[0].options,stageNames);for(const {key,help} of results){const [first]=help.split('. ');assert.ok(first.split(' ').length<10&&!/[():;]/.test(first)&&help.endsWith('.'),`${key}: "${first}"`)}
 const rows=[{width:7.6,stage:3},{width:8.4,stage:4},{width:8.6,stage:3},{width:8,stage:2}],j=judge(wanted({width:{value:8},stage:{value:3}}),rows);assert.equal(j.good,2);assert.equal(j.fits,false);near(j.spans.width[1],8.15,1e-9,'mean width')
 assert.equal(judge(wanted({width:{value:8,every:false}}),rows).fits,true,'the mean alone is right')
})
test('locs of 8 mm on a head of 120: the person is moved, what is locked stays, and the same number gives the same head',{timeout:240e3},async()=>{
 const locks=new Set(['count','ageDays','hair.growthSpeed','hair.start']),ask={settings,locks,wants:{width:{value:8}},seed:31,grow:some(8)},rounds=[],h=await findHead({...ask,onRound:r=>rounds.push(r)})
 assert.equal(h.fits,true,JSON.stringify(h.spans));assert.equal(h.good,h.of);assert.equal(h.day,400);assert.equal(h.settings.count,120);assert.equal(h.settings['hair.growthSpeed'],settings['hair.growthSpeed']);assert.equal(h.settings['hair.start'],settings['hair.start']);assert.equal(h.settings['hair.partStray'],0,'every loc gets the same number of hairs only between clean parts')
 assert.ok(h.size>0&&h.size<3,`moved by ${h.size}`);near(h.size,Math.sqrt(Object.values(h.moves).reduce((a,m)=>a+m*m,0)),1e-3,'all moves together');assert.ok(rounds.length>=2&&rounds.at(-1).step==='head')
 const again=await growHere(h,[400],{ids:h.rows.map(r=>r.id)});for(const {id,rows:[r]} of again)assert.deepEqual({id,...r},h.rows.find(x=>x.id===id),'the case that comes back is that head')
 const twin=await findHead(ask);assert.deepEqual(twin.settings,h.settings);assert.deepEqual(twin.edits,h.edits)
 // The names of its own shares belong to its parting.
 const names=new Set(partition(withShares(h.settings,h.edits)).map(c=>c.id));for(const id of Object.keys(h.edits))assert.ok(names.has(id),id)
})
test('mature locs 60 days after the last retwist: the day moves, and the retwists end when this person does not wait that long',{timeout:240e3},async()=>{
 const h=await findHead({settings,locks:new Set(['count']),wants:{stage:{value:3},since:{value:60}},seed:12,grow:some(4)});assert.equal(h.fits,true,JSON.stringify(h.spans))
 for(const r of h.rows){assert.equal(r.since,60);assert.ok(r.stage>=3,stageNames[r.stage])}
})
test('what hair cannot do comes back as the nearest head, and says so',{timeout:240e3},async()=>{
 // 120 round locs of 30 mm side by side would need 848 cm2 of scalp, and this head has about 550.
 const h=await findHead({settings,locks:new Set(['count','ageDays']),wants:{width:{value:30}},seed:5,grow:some(4)});assert.equal(h.fits,false);assert.equal(h.good,0);assert.ok(h.spans.width[1]>12&&h.spans.width[2]<29.5,`widest ${h.spans.width[2]}`);assert.ok(h.size>4,`moved by ${h.size}`)
})
