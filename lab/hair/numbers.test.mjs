// The list of every number in the growth engine: does it say what the program says, and is none missing?
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {bare,numbers,numbersOf,physical,stretches} from './numbers.js'

const here=new URL('./',import.meta.url),sourceOf=new Map(),read=file=>{if(!sourceOf.has(file))sourceOf.set(file,readFileSync(new URL(file,here),'utf8'));return sourceOf.get(file)}
// Lists of their own, in which every row already has its source and its range; texts; files that a program wrote; tests.
const own=['variables.js','laws.js','events.js','inputs.js','sources.js','numbers.js','days.js','slopes.js','build.mjs']
const files=readdirSync(here).filter(f=>/\.(js|mjs|c)$/.test(f)&&!/\.test\.mjs$|^test-tools/.test(f)&&!own.includes(f))
const placeOf=r=>read(r.file).indexOf(r.text)+r.at

test('every row names one place in the program and says the number that stands there',()=>{
 const seen=new Set()
 for(const r of numbers){
  const source=read(r.file),a=source.indexOf(r.text);assert.ok(a>=0,`${r.file}: "${r.text}" is not there any more`);assert.ok(source.indexOf(r.text,a+1)<0,`${r.file}: "${r.text}" stands there twice`)
  const [found]=/^(0x[0-9a-f]+|\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?)/i.exec(source.slice(a+r.at))??[];assert.equal(Number(found),r.value,`${r.file}: "${r.text}" says ${found}, the list ${r.value}`)
  const key=r.file+(a+r.at);assert.ok(!seen.has(key),`${r.file}: two rows for "${r.text}"`);seen.add(key);assert.equal(bare(source)[a+r.at],source[a+r.at],`${r.file}: "${r.text}" stands in a comment`)
 }
})

test('no number of the program is missing in the list',()=>{
 for(const file of files){
  const source=read(file),known=new Set(numbers.filter(r=>r.file===file).map(placeOf));let left=numbersOf(source).filter(n=>!known.has(n.at))
  for(const s of stretches.filter(s=>s.file===file)){
   const a=s.from?source.indexOf(s.from):0,b=s.to?source.indexOf(s.to,a):source.length-1;assert.ok(a>=0&&b>=0,`${file}: the stretch from "${s.from}" to "${s.to}" is not there`);if(s.from)assert.ok(source.indexOf(s.from,a+1)<0,`${file}: "${s.from}" stands there twice`)
   const low=source.lastIndexOf('\n',a-1)+1,next=source.indexOf('\n',b),high=next<0?source.length:next,inside=left.filter(n=>n.at>=low&&n.at<high);assert.equal(inside.length,s.count,`${file}: numbers from "${s.from}" to "${s.to}"`);left=left.filter(n=>!inside.includes(n))
  }
  assert.deepEqual(left.map(n=>`${file} line ${n.line}: ${n.value}`),[],'numbers that nobody explains')
 }
})

test('a number that says something about hair has words, a unit and a range that holds it',()=>{
 for(const r of numbers){
  assert.ok(r.what,`${r.file}: "${r.text}" has no words`);assert.ok(['measured','derived','professional','hypothesis','assumption','unit','maths','computing','same'].includes(r.evidence),r.evidence)
  if(r.low!==null)assert.ok(r.low<=r.value&&r.value<=r.high&&r.low<r.high,`${r.file}: ${r.value} is not between ${r.low} and ${r.high} ("${r.text}")`)
  if(r.evidence==='professional'||r.evidence==='measured')assert.ok(r.ids||r.note,`${r.file}: "${r.text}" is called ${r.evidence} and names nobody`)
 }
 const free=numbers.filter(r=>r.evidence==='assumption'&&r.low===null);assert.ok(free.length<60,`${free.length} assumptions have no range`)
 assert.ok(numbers.filter(r=>physical.includes(r.evidence)).length>400)
})
