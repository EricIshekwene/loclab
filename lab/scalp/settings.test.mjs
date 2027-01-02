// The scalp settings of a case: names, groups, older files, and what a person reads when a file has a wrong value.
// Run: node lab/scalp/settings.test.mjs
import assert from 'node:assert/strict'
import {relations} from './evidence.js'
import {completed,drawScalp,hasScalp,limits,prefix,scalpBase,scalpGroups,scalpKeys,scalpOf,scalpSettings,startLocks,withoutScalp,wrongIn} from './settings.js'
import {squareSettings} from './square-settings.js'
const began=performance.now()

// 1. Every setting stands in one group of at most six, and has a name, a sentence, a range and a source.
assert.deepEqual(scalpGroups.flatMap(g=>g.keys).sort(),[...scalpKeys].sort());assert.ok(scalpGroups.every(g=>g.label&&g.help&&g.keys.length>0&&g.keys.length<=6))
for(const s of scalpSettings){assert.ok(s.key.startsWith(prefix)&&s.label&&s.help&&s.source&&s.step>0,s.key);assert.ok(s.min<=s.value&&s.value<=s.max,s.key);assert.equal(scalpBase[s.key],s.value);assert.ok(['measured','derived','assumption'].includes(s.evidence),s.key)}
assert.equal(new Set(scalpSettings.map(s=>s.label)).size,scalpSettings.length,'two settings have the same name')
// The page shows the first sentence of an explanation at once and the rest only when it is asked for. So that sentence is short and plain, and says what the setting does.
// A start like "0 = off." stands in front of it and is no sentence.
for(const {key,id,help} of [...scalpGroups,...scalpSettings,...squareSettings]){
 const first=help.replace(/^-?[0-9.]+ = [^.]*\. /,'').match(/^.*?\.(?= |$)/)?.[0]??'',words=first.split(' ').length
 assert.ok(words>1&&words<10,`${key??id}: "${first||help}" has ${words} words`);assert.ok(!/[():;]/.test(first),`${key??id}: "${first}" is no plain sentence`)
}

// 2. A case without scalp settings stays without. Short and full names belong together.
assert.equal(hasScalp({length:150}),false);assert.equal(hasScalp({length:150,...scalpBase}),true);assert.deepEqual(withoutScalp({length:150,...scalpBase}),{length:150})
assert.deepEqual(Object.keys(scalpOf({length:150,...scalpBase})).map(k=>prefix+k),scalpKeys)

// 3. A file from before a setting existed gets its usual value. Every other gap is told.
{const {[prefix+'locHold']:hold,...older}=scalpBase;assert.equal(completed(older)[prefix+'locHold'],hold);assert.equal(wrongIn(completed(older)),null);assert.ok(wrongIn(older).includes('is missing in this file'))
const {[prefix+'skinTension']:gone,...broken}=scalpBase;assert.ok(gone);assert.ok(wrongIn(completed(broken)).includes('is missing in this file'))}

// 4. What is wrong is a sentence with the name that the person sees on the slider, never the name in the code.
assert.equal(wrongIn(scalpBase),null)
for(const s of scalpSettings)for(const [value,says] of [[s.max+s.step,' in this file. It can be '+s.min+' to '+s.max],[s.min-s.step,' in this file. It can be '],['much','is not a number'],[NaN,'is not a number']]){
 const text=wrongIn({...scalpBase,[s.key]:value});assert.ok(text.includes('"'+s.label+'"')&&text.includes(says)&&text.endsWith('.')&&!text.includes(s.key),text)
}
for(const {low,high,why} of relations){
 const a=scalpSettings.find(s=>s.key===prefix+low),b=scalpSettings.find(s=>s.key===prefix+high),text=wrongIn({...scalpBase,[a.key]:Math.min(a.max,b.max),[b.key]:Math.max(b.min,a.min)})
 assert.equal(text,'"'+a.label+'" is higher than "'+b.label+'" in this file, but '+why+'.')
}
assert.equal(wrongIn({...scalpBase,[prefix+'glue']:3}),'LocLab does not know the scalp setting glue in this file.')

// 5. Another random head: what is locked stays, the rest is inside its range and fits together, and one seed always gives the same head.
{const locks=new Set([...startLocks,prefix+'skinTension']),start={...scalpBase,[prefix+'skinTension']:.025},one=drawScalp(start,locks,7),two=drawScalp(start,locks,8)
assert.deepEqual(drawScalp(start,locks,7),one);assert.notDeepEqual(one,two);for(const key of locks)assert.equal(one[key],start[key],key);assert.equal(wrongIn(one),null);assert.equal(wrongIn(two),null)
const heads=[one,two,drawScalp(start,locks,9),drawScalp(start,locks,10)];for(const key of scalpKeys)assert.equal(heads.some(h=>h[key]!==start[key]),!locks.has(key),key+' is never drawn')}
for(const {id,where,what,why,effect,evidence} of limits)assert.ok(id.startsWith('settings-')&&where&&what&&why&&effect&&['measured','derived','assumption'].includes(evidence))
console.log('Scalp settings: '+scalpKeys.length+' settings in '+scalpGroups.length+' groups, files and sentences passed.',((performance.now()-began)/1000).toFixed(1)+' s')
