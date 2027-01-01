// How much hair stands off a loc.
import assert from 'node:assert/strict'
import test from 'node:test'
import {frizzOf,frizzOfShape} from './frizz.js'
import {insideFor,loadedInside} from './inside.js'
import {valuesOf} from './settings.js'
import {head,usual} from './test-tools.mjs'

const none={kind:'habits',day:0,washEvery:14,retwistEvery:0,retwistBy:0},id='R02.12'
test('a young coil has more frizz than an old loc, and a loc that nobody retwists has more than one that is retwisted',async()=>{
 await insideFor(valuesOf(usual));const at=(events,day)=>{const x=head(events)(id,day);return {...frizzOf(x.h,{...usual,ageDays:day}),x}}
 const young=at([],20),old=at([],365),wild=at([{...none,nightCover:1}],365)
 assert.ok(young.frizz>2*old.frizz,`${young.frizz} and ${old.frizz}`);assert.ok(wild.frizz>1.3*old.frizz,`${wild.frizz} and ${old.frizz}`);for(const f of [young,old,wild])assert.ok(f.hairs>0&&f.hairs<=f.x.loc.holes+f.x.loc.fallenCount)
 // Between the roots of a loc that nobody retwists runs the hair of its neighbours. That is no frizz: the count begins further out.
 assert.ok(wild.from>10*old.from&&wild.from<wild.x.shape.length-5,`${wild.from} of ${wild.x.shape.length}, ${old.from}`)
 // Less than 5 mm of free loc say nothing.
 const S={...old.x.shape,wide:old.x.shape.rolled.map((w,i)=>old.x.shape.s[i]<old.x.shape.length-3?2*w:w)};assert.equal(frizzOfShape(S,loadedInside(valuesOf(usual))).frizz,null)
})
