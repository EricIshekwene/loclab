// The axes along a loc: they follow its middle line without turning about it, so that hairs are carried along and not twisted.
import test from 'node:test'
import assert from 'node:assert/strict'
import {bent,upright} from './way.js'
const near=(a,b,by,text)=>assert.ok(Math.abs(a-b)<=by,`${text??''} ${a} is not ${b}`),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const frame=(way,z)=>{const o=way.at(z,new Float64Array(12));return {p:o.slice(0,3),x:o.slice(3,6),y:o.slice(6,9),t:o.slice(9,12)}}

test('a straight loc has the axes of the skin all the way',()=>{
 const line=Array.from({length:21},(_,i)=>[1,2,3+2*i]),way=bent(line,40,[1,0,0],[0,0,1]);for(const z of [0,.3,11.1,40,45,-2]){const {p,x,y,t}=frame(way,z);near(p[0],1,1e-9);near(p[1],2,1e-9);near(p[2],3+z,1e-9);assert.deepEqual([...x].map(Math.round),[1,0,0]);assert.deepEqual([...y].map(Math.round),[0,1,0]);assert.deepEqual([...t].map(Math.round),[0,0,1])}
 const {p,x,t}=frame(upright,7);assert.deepEqual([...p],[0,0,7]);assert.deepEqual([...x],[1,0,0]);assert.deepEqual([...t],[0,0,1])
})
test('along an arc the axes stay square to each other and to the way, and the one that stands out of the arc does not move',()=>{
 const R=30,a=x=>[R*(1-Math.cos(x)),0,R*Math.sin(x)],n=40,end=2.4,line=Array.from({length:n+1},(_,i)=>a(i/n*end)),way=bent(line,R*end,[1,0,0],[0,0,1]);let last=null
 for(let z=0;z<=R*end;z+=.7){
  const {p,x,y,t}=frame(way,z),q=a(z/R);for(let c=0;c<3;c++)near(p[c],q[c],.03,`at ${z} mm`);near(t[0],Math.sin(z/R),.03);near(t[2],Math.cos(z/R),.03)
  near(dot(x,t),0,.01);near(dot(x,y),0,.01);near(dot(y,t),0,.01);near(dot(x,x),1,.01);near(y[1],1,1e-3,'out of the arc');if(last&&z>R*end/n&&z<R*end*(1-1/n))near(Math.hypot(x[0]-last[0],x[1]-last[1],x[2]-last[2]),.7/R,.01,'turns with the arc and no more');last=x
 }
})
test('a line that winds like a corkscrew does not wind the axes with it',()=>{
 // The direction of a helix goes round a circle. Axes that are carried along without twist have turned by the solid angle inside of it, in the same sense (Gauss and Bonnet): 2 pi (1 - cos of the slope) for each turn.
 const r=8,h=5,turns=2,n=800,slope=Math.atan2(r,h),L=turns*2*Math.PI*Math.hypot(r,h),line=Array.from({length:n+1},(_,i)=>{const w=i/n*turns*2*Math.PI;return [r*Math.cos(w),r*Math.sin(w),h*w]}),t0=[0,Math.sin(slope),Math.cos(slope)],way=bent(line,L,[1,0,0],t0)
 const a=frame(way,0),b=frame(way,L);for(let c=0;c<3;c++)near(b.t[c],a.t[c],.02);const angle=Math.atan2(dot(b.x,a.y),dot(b.x,a.x)),want=turns*2*Math.PI*(1-Math.cos(slope)),off=(angle-want)%(2*Math.PI);near(Math.min(Math.abs(off),2*Math.PI-Math.abs(off)),0,.03,'turned about the way')
})
test('beyond the tip it goes straight on',()=>{const line=[[0,0,0],[0,1,5],[0,4,9],[0,8,12]],way=bent(line,16,[1,0,0],[0,0,1]),a=frame(way,16),b=frame(way,20);for(let c=0;c<3;c++)near(b.p[c]-a.p[c],4*a.t[c],1e-9);assert.deepEqual([...b.t],[...a.t])})
