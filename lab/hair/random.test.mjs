import assert from 'node:assert/strict'
import test from 'node:test'
import * as x from './mathx.js'
import {bell,bellAt,draw,hash,nameNumber,purposes,shareBelow} from './random.js'

const apart=(a,b)=>{const f=new Float64Array([a,b]),i=new BigInt64Array(f.buffer);const d=i[0]-i[1];return Number(d<0n?-d:d)}
test('own exp, log, sin, cos stay within 1 or 2 last digits of the platform',()=>{
 let worst={exp:0,log:0,sin:0,cos:0}
 for(let k=0;k<200000;k++){
  const u=draw(1,99,k),v=draw(2,99,k),e=40*u-30,l=x.exp(60*v-30),a=2000*u-1000
  worst.exp=Math.max(worst.exp,apart(x.exp(e),Math.exp(e)));worst.log=Math.max(worst.log,apart(x.log(l),Math.log(l)))
  // Near a zero of sine the distance in last digits says nothing, there the absolute error counts.
  for(const f of ['sin','cos'])worst[f]=Math.max(worst[f],Math.abs(x[f](a)-Math[f](a))/1.1102230246251565e-16)
 }
 assert.ok(worst.exp<=2&&worst.log<=2&&worst.sin<=2&&worst.cos<=2,JSON.stringify(worst))
 assert.equal(x.exp(0),1);assert.equal(x.exp(-800),0);assert.equal(x.exp(800),Infinity);assert.equal(x.log(1),0);assert.equal(x.log(0),-Infinity);assert.ok(Number.isNaN(x.log(-1)));assert.equal(x.pow(0,2),0);assert.equal(x.pow(5,0),1)
 for(const v of [1e-310,5e-324,1e300])assert.ok(apart(x.log(v),Math.log(v))<=2)
 for(const v of [-710,-740,709.7])assert.ok(Math.abs(x.exp(v)/Math.exp(v)-1)<1e-3)
})
test('hash gives the published numbers of MurmurHash3',()=>{
 assert.equal(hash(0,0),0x2362F9DE);assert.equal(hash(0x5082EDEE,0x87654321),0x2362F9DE);assert.equal(hash(0,0x87654321),0xF55B516B);assert.equal(hash(0),0);assert.equal(hash(1),0x514E28B7);assert.equal(hash(0,-1),0x76293B50)
})
test('bell curve: known values, mean and spread',()=>{
 for(const [p,z] of [[.5,0],[.975,1.959963984540054],[.025,-1.959963984540054],[.999,3.090232306167813],[1e-9,-5.997807015007687]])assert.ok(Math.abs(bellAt(p)-z)<1e-12,`${p}: ${bellAt(p)}`)
 let a=0,b=0,c=0;const n=200000;for(let k=0;k<n;k++){const z=bell(7,purposes.speed,k,3);a+=z;b+=z*z;c+=z*z*z*z}
 assert.ok(Math.abs(a/n)<.008&&Math.abs(b/n-1)<.012&&Math.abs(c/n-3)<.07,`${a/n} ${b/n} ${c/n}`)
})
test('draws are even, and neighbours know nothing of each other',()=>{
 const n=120000,way=[[1,0,0],[0,1,0],[0,0,1]]
 for(const [i,j,k] of way){
  const box=new Float64Array(64);let xy=0,x1=0,x2=0,last=null
  for(let t=0;t<n;t++){const v=draw(2026,purposes.grow,5+t*i,3+t*j,8+t*k);box[Math.floor(64*v)]++;x1+=v;x2+=v*v;if(last!==null)xy+=v*last;last=v}
  let chi=0;for(const c of box)chi+=(c-n/64)**2/(n/64)
  const m=x1/n,r=(xy/n-m*m)/(x2/n-m*m)
  assert.ok(chi<110&&chi>30,`uneven: chi2 ${chi} for 63`);assert.ok(Math.abs(r)<4/Math.sqrt(n),`linked: ${r}`)
 }
 // Other head, other purpose: no link either.
 let s=0,q=0;for(let t=0;t<n;t++){s+=(draw(1,6,t)-.5)*(draw(2,6,t)-.5);q+=(draw(1,6,t)-.5)*(draw(1,7,t)-.5)}
 assert.ok(Math.abs(12*s/n)<4/Math.sqrt(n)&&Math.abs(12*q/n)<4/Math.sqrt(n))
})
test('the share of people below a value is the way back from a draw on the bell curve',()=>{
 for(const p of [1e-9,1e-4,.01,.2,.5,.77,.975,.9999])assert.ok(Math.abs(shareBelow(bellAt(p))/p-1)<1e-6,`${p}: ${shareBelow(bellAt(p))}`);assert.equal(shareBelow(0),.5);assert.ok(Math.abs(shareBelow(1)+shareBelow(-1)-1)<1e-12)
})
test('purposes are all different, names too',()=>{
 assert.equal(new Set(Object.values(purposes)).size,Object.keys(purposes).length)
 assert.notEqual(nameNumber('ab'),nameNumber('ba'));assert.notEqual(nameNumber(''),nameNumber('a'))
})
