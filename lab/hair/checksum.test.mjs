// One number for a whole loc: it has to change with every bit, and it must not change with the day on which somebody asked.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Checksum,locSum} from './checksum.js'
import {head} from './test-tools.mjs'

const sum=(...lists)=>lists.reduce((c,l)=>typeof l==='string'?c.text(l):c.numbers(l),new Checksum()).value
test('every bit, the order and the borders between lists count',()=>{
 const a=[1,2,3];assert.equal(sum(a),sum([1,2,3]));assert.equal(sum(Float32Array.from(a)),sum(a),'numbers count, not how they are stored');assert.match(sum(a),/^[0-9a-f]{16}$/)
 for(const b of [[1,3,2],[1,2],[1,2,3,0],[1,2,3+1e-15],[1,2,-3]])assert.notEqual(sum(b),sum(a),String(b));assert.notEqual(sum([0]),sum([-0]));assert.notEqual(sum([1],[2]),sum([1,2]));assert.notEqual(sum('ab'),sum('ba'))
 const many=new Set(Array.from({length:20000},(_,i)=>sum([i])));assert.equal(many.size,20000)
})
test('it is the same number in every place where JavaScript runs',()=>{assert.equal(sum([0,-0,1.5,Math.PI,1e300,5e-324,-7],'loc'),'99d35e2f36f18dab')})
test('a loc that was asked for on the way has the sum of one that was not, and another day another sum',()=>{
 const way=head([]),at=way('L01.06',40);for(const day of [50,77,90])way('L01.06',day);const a=locSum(way('L01.06',120).loc).value;assert.equal(a,locSum(head([])('L01.06',120).loc).value);assert.notEqual(a,locSum(way('L01.06',121).loc).value);assert.ok(at)
})
