import assert from 'node:assert/strict'
import test from 'node:test'
import {checkEvents,eventKinds} from './events.js'
import {variables} from './variables.js'

test('every kind can be shown and starts with values it accepts itself',()=>{
 assert.equal(new Set(eventKinds.map(k=>k.kind)).size,eventKinds.length)
 for(const k of eventKinds){
  assert.ok(k.label&&k.help&&k.group,k.kind)
  for(const o of k.options){assert.ok(o.label&&o.evidence&&o.source&&o.ready===true,`${k.kind} ${o.key}`);assert.ok(!/\d\d-[A-Z]/.test(o.source+o.who),`${k.kind} ${o.key}: a row number instead of words`);if(!o.options)assert.ok(o.min<o.max&&o.value>=o.min&&o.value<=o.max&&o.step>0,`${k.kind} ${o.key}`)}
  for(const o of k.options)for(const [key,values] of Object.entries(o.only??{})){const other=k.options.find(x=>x.key===key);assert.ok(key!==o.key&&other?.options&&values.length<other.options.length&&values.every(v=>other.options[v]),`${k.kind} ${o.key} only counts for ${key} ${values}`)}
  const where=k.where==='locs'?{where:{locs:k.kind==='split'?['L01.06']:['L01.06','R01.06']}}:{},[e]=checkEvents([{day:3,kind:k.kind,...where}]);assert.equal(e.id,1);for(const o of k.options)assert.equal(e[o.key],o.value)
 }
})
test('sorting keeps the order of one day; ids are given and kept',()=>{
 const list=[{day:9,kind:'pluck'},{day:2,kind:'cutloose',mm:8,id:1},{day:9,kind:'cutloose'}],out=checkEvents(list);assert.deepEqual(out.map(e=>[e.day,e.kind,e.id]),[[2,'cutloose',1],[9,'pluck',2],[9,'cutloose',3]]);assert.equal(list[0].id,undefined)
})
test('wrong events are refused with a reason',()=>{
 for(const [bad,why] of [[[{day:1,kind:'fly'}],/not known/],[[{day:-1,kind:'pluck'}],/whole number/],[[{day:1.5,kind:'pluck'}],/whole number/],[[{day:1,kind:'cutloose',mm:0}],/goes from/],[[{day:1,kind:'cutloose',cm:2}],/has no "cm"/],
  [[{day:1,kind:'shed',where:{region:'nape'}}],/whole head/],[[{day:1,kind:'pluck',where:{region:'chin'}}],/no part/],[[{day:1,kind:'pluck',where:{}}],/either/],[[{day:1,kind:'pluck',id:4},{day:2,kind:'pluck',id:4}],/same number/],[[{day:4,kind:'repair'}],/needs the names/],[[{day:4,kind:'newpart',count:4}],/goes from/],[[{day:4,kind:'newpart',where:{region:'back'}}],/whole head/],[[{day:4,kind:'start',count:4}],/at least 5/],[[{day:4,kind:'start',count:60,where:{locs:['L01.06']}}],/whole head/],[[{day:0,kind:'sleep'}],/from 1 on/],[[{day:4,kind:'pluck',holes:[3]}],/one loc at a time/],['x',/list/]])assert.throws(()=>checkEvents(bad),why)
 assert.throws(()=>checkEvents([{day:1,kind:'combine',where:{locs:['A']}}]),/at least two/);assert.throws(()=>checkEvents([{day:1,kind:'split'}]),/needs the names/)
})
test('the first sentence of every explanation says it in at most nine plain words',()=>{
 // Names that say it all.
 const plain=['newpart count']
 const look=(what,help)=>{
  assert.ok(help,`${what} has no explanation`);const [first]=help.replace(/^0 = [^.]+\. /,'').split('. '),words=first.split(' ').length;assert.ok(words<10,`${what}: ${words} words, "${first}"`);assert.ok(!/[():;]/.test(first),`${what}: "${first}"`)
  assert.ok(/[.]$/.test(help)&&!/ {2}|\.\./.test(help),`${what}: "${help}"`);const [,none]=/^0 = ([^.]+)\./.exec(help)??[];if(none)assert.ok(none.length<12,`${what}: "${none}" is too long for the place of a unit`)
 }
 for(const v of variables)look(v.key,v.help);for(const k of eventKinds){look(k.kind,k.help);for(const o of k.options)if(!plain.includes(`${k.kind} ${o.key}`))look(`${k.kind} ${o.key}`,o.help);else assert.equal(o.help,'')}
})
