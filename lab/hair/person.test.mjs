import assert from 'node:assert/strict'
import test from 'node:test'
import {drawPerson,keptAside,wrong} from './person.js'
import {areas,usual,variables} from './variables.js'

const people=Array.from({length:3000},(_,k)=>drawPerson(k+1)),mean=v=>v.reduce((a,b)=>a+b,0)/v.length,sd=v=>{const m=mean(v);return Math.sqrt(mean(v.map(x=>(x-m)**2)))}
test('every row is complete: unit, range, spread, source, evidence, help',()=>{
 const kinds=['chance','input'],levels=['person','area','loc','hair','along','day'],evidence=['measured','derived','professional','assumption','input']
 for(const v of variables){
  for(const k of ['key','card','label','source','help','spread'])assert.ok(v[k],`${v.key}: ${k} is missing`)
  assert.ok(kinds.includes(v.kind)&&levels.includes(v.level)&&evidence.includes(v.evidence),v.key);assert.ok(v.min<v.max&&v.value>=v.min&&v.value<=v.max&&v.step>0,v.key)
 }
 assert.equal(new Set(variables.map(v=>v.key)).size,variables.length)
 for(const card of new Set(variables.map(v=>v.card)))assert.ok(variables.filter(v=>v.card===card&&v.common).length<=5)
 for(const a of Object.values(areas))assert.ok(a.speed>.8&&a.density>.5&&a.evidence)
})
test('people spread as measured',()=>{
 const g=people.map(p=>p.growthSpeed),d=people.map(p=>p.density);assert.ok(Math.abs(mean(g)-298)<4&&Math.abs(sd(g)-49)<3,`${mean(g)} ${sd(g)}`);assert.ok(Math.abs(mean(d)-167)<4&&Math.abs(sd(d)-41)<4,`${mean(d)} ${sd(d)}`)
 const m=people.filter(p=>p.sex===1).map(p=>p.growMonths),w=people.filter(p=>p.sex===0).map(p=>p.growMonths);assert.ok(Math.abs(mean(m)/mean(w)-.8)<.05,'men grow for a shorter time')
 for(const p of people)for(const v of variables)assert.equal(wrong(v.key,p[v.key]),null)
 const young=people.filter(p=>p.age<30).map(p=>p.whiteShare),old=people.filter(p=>p.age>60).map(p=>p.whiteShare);assert.ok(mean(young)<.02&&mean(old)>.2)
})
test('locking: the locked row holds, every other row stays as it was, unless it depends on it',()=>{
 for(const v of variables){
  const at=v.options?1:(v.min+v.max)/2,p=drawPerson(77),q=drawPerson(77,{locked:{[v.key]:at}});assert.equal(q[v.key],at)
  const moved=variables.filter(w=>w.key!==v.key&&p[w.key]!==q[w.key]).map(w=>w.key),allowed={sex:['growMonths'],age:['whiteShare']}[v.key]??[];assert.ok(moved.every(k=>allowed.includes(k)),`${v.key} moved ${moved}`)
 }
 const h=drawPerson(5,{locked:{head:{length:210}}});assert.equal(h.head.length,210)
})
test('heads differ, and the same number is the same person',()=>{
 assert.deepEqual(drawPerson(42),drawPerson(42));assert.notDeepEqual(drawPerson(42).head,drawPerson(43).head)
 const l=people.slice(0,1500).filter(p=>p.sex===1).map(p=>p.head.length);assert.ok(sd(l)>5&&sd(l)<9,`spread of head length ${sd(l)} mm`)
})
test('kept-aside heads are refused, wrong values too',()=>{
 for(const s of [9001,9050,9112]){assert.ok(keptAside(s));assert.throws(()=>drawPerson(s),/kept aside/)}
 assert.doesNotThrow(()=>drawPerson(9000));assert.throws(()=>drawPerson(1.5));assert.throws(()=>drawPerson(1,{locked:{growthSpeed:9999}}),/goes from/);assert.throws(()=>drawPerson(1,{locked:{nothing:1}}),/no variable/)
 assert.ok(Object.keys(usual).length===variables.length)
})
