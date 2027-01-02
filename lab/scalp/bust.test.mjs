// The locs meet the whole bust that is drawn, with the foot that it stands on. Run: node --test lab/scalp/bust.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {floorAt,footOf,joined,nearest} from '../head/foot.js'
import {Simulation} from '../simulation.js'
import {known,readHead} from '../skin.mjs'

const {PI,abs,atan2,hypot,min,round}=Math,E=globalThis.LabEngine,V=globalThis.LocLabSkin,ground=E.ground([{width:1,depth:1}],null,0)
const head=readHead(),foot=footOf(head,floorAt),bust=joined(head,foot),P=bust.place,T=bust.index
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
// Distance to the drawn bust, negative inside: the nearest of all its triangles, and the solid angle that they take up.
const real=p=>{let turn=0,far=Infinity;for(let k=0;k<T.length;k+=3){const [A,B,C]=[0,1,2].map(c=>[0,1,2].map(x=>P[3*T[k+c]+x])),a=sub(A,p),b=sub(B,p),c=sub(C,p),x=hypot(...a),y=hypot(...b),z=hypot(...c),w=nearest(p,A,B,C);turn+=2*atan2(dot(a,cross(b,c)),x*y*z+dot(a,b)*z+dot(b,c)*x+dot(c,a)*y);far=min(far,hypot(...a.map((_,i)=>a[i]*w[0]+b[i]*w[1]+c[i]*w[2])))}return round(turn/(4*PI))?-far:far}

test('the distance that the locs feel is that of the drawn bust, also at its foot',()=>{
 // Around points of the neck and of the foot, a few millimetres outside and inside. If this fails after a change of the foot, run: node lab/skin.mjs
 const corners=[...new Set(T)].filter(i=>P[3*i+2]<-62),seen={foot:0,inside:0},start=head.place.length/3
 // Deep inside, half way between two sides of the bust, the volume is smoothed by up to half a millimetre. At the skin it must be right.
 const worst=[[0],[0]]
 for(let k=0;k<160;k++){const i=corners[round(k*(corners.length-1)/159)],deep=[-7,-2,1,4,9][k%5],p=[0,1,2].map(c=>P[3*i+c]+deep*bust.normal[3*i+c]),far=real(p),felt=ground.gap(p),off=abs(far-felt);seen.foot+=i>=start;seen.inside+=far<0;const at=worst[+(abs(far)>3)];if(off>at[0])at.splice(0,4,off,p,far,felt)}
 assert.ok(seen.foot>60&&seen.inside>40,JSON.stringify(seen));[.3,.7].forEach((most,k)=>assert.ok(worst[k][0]<most,`${worst[k][1]}: ${worst[k][2]} mm, felt ${worst[k][3]}`))
})
test('around the bust there is room up to the walls of the volume, so nothing outside of it is near',()=>{
 const {size:[nx,ny,nz],d}=V,near=[];for(let l=0;l<nz;l++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if((i<1||j<1||l<1||i>nx-3||j>ny-3||l>nz-3)&&d[(l*ny+j)*nx+i]<125)near.push([i,j,l])
 assert.deepEqual(near.slice(0,3),[]);assert.equal(ground.gap([500,0,0]),known)
})
test('long locs at the nape lie on the foot, not in it',()=>{
 // On day 240 four of them hung through it, one by 9 mm, as long as only the scanned head was known here.
 const sim=new Simulation(E,'head').open({ageDays:240}),low=sim.strands.filter(h=>h.line.at(-1)[2]<-100);assert.ok(low.length>10,`${low.length} locs reach down there`)
 for(const h of low)h.line.forEach((p,j)=>{if(j>5){const into=h.radii[j]-ground.gap(p);assert.ok(into<.3,`${h.id}, joint ${j}: ${into} mm in the bust`)}})
})
