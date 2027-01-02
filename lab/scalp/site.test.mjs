// Tests of one place of the scalp with a single hair on it. Run: node lab/scalp/site.test.mjs
//
// Compared with: fixtures/reference-axisymmetric.json, made by another solver that shares no code with this one
// (check/axisymmetric.py: flat skin, ring by ring, the pull spread as a true bell curve); the height of the skin under
// pulled forearm hairs, brought to the head with the suction test that was made on both (02-P03); balance of forces.
// Places with a whole loc are tested in neck.test.mjs and surface-sim.test.mjs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {constantsOf,defaults} from './evidence.js'
import {slideTaper,scalpPoint,tissueAt} from './regions.js'
import {Site,choices,hairTies,limits} from './site.js'
import {SkinSheet,headMiddle,headReach,makeWindow} from './skin.js'

const {PI,abs,cos,exp,hypot,sin}=Math,settings=defaults(),fixed=constantsOf()
const reference=JSON.parse(readFileSync(new URL('./fixtures/reference-axisymmetric.json',import.meta.url))),q=reference.parameters
/** Flat skin with the numbers of the second solver. */
const flat={...settings,skinSoftness:q.kn*q.h*1e3,skinStretch:q.l0,skinTension:q.A,skinLock:q.B,skinShear:q.S,liftLock:q.c3,fatShear:q.ks*2500,pressStiffness:1}
const plane=(u,v,out)=>{out[0]=u;out[1]=v;out[2]=0;return out}
/** A growing hair of usual size without a weak place near the skin, held 8 mm above its pore. */
const usual={wide:98,thin:58,holdFactor:1,phase:0,weak:.9,rootLength:fixed.rootLength,contour:30}
/** One window of real scalp with one hair whose far end a hand holds straight above the pore. */
const place=(uv,more={})=>{
 const site=new Site({surface:scalpPoint,tissueAt,slideTaper,settings,center:uv,middle:headMiddle,reach:headReach}),m=3*(site.mesh.count>>1),out=Array.from(site.mesh.normal.subarray(m,m+3)),pore=scalpPoint(...uv,[0,0,0]),end=pore.map((x,k)=>x+8*out[k])
 site.tieHair({...usual,uv,end,...more})
 const far=[0,0,0]
 return {site,out,pore,end,
  /** Moves the hand to a height above its first place and finds the balance. */
  to(way,dt=0,side=[0,0,0]){site.moveHair(end.map((x,k)=>x+way*out[k]+side[k]));assert(site.solve(dt),site.report.reason);return site.hair.tension},
  /** Height of the skin at the pore, the small tent of the hair included. */
  up(){site.sheet.shift(...uv,far);return far.reduce((sum,x,k)=>sum+x*out[k],0)+(site.hair?.chain.parts(0,site.hair.tension).tent??0)}}
}
/** Pulls until the hair carries a given force. */
const pullTo=(one,force)=>{let low=0,high=60;for(let i=0;i<40&&high-low>1e-4;i++){const mid=(low+high)/2;if(one.to(mid)>force)high=mid;else low=mid}one.to(low);return one.up()}

test('the pull of one hair is spread over 19 places as a bell curve',()=>{
 const {uv,local,share}=hairTies([3,-2],plane),s=choices.spread/2
 assert.equal(share.length,19);assert(abs(share.reduce((a,b)=>a+b,0)-1)<1e-12)
 // The middle of the pull lies in the pore, and its width is that of a bell curve with SD s, cut off at 2.5 s: SD per direction 0.98 s.
 let x=0,y=0,wide=0;for(let i=0;i<19;i++){assert.deepEqual([uv[2*i]-3,uv[2*i+1]+2].map(v=>+v.toFixed(9)),[local[3*i],local[3*i+1]].map(v=>+v.toFixed(9)));x+=share[i]*local[3*i];y+=share[i]*local[3*i+1];wide+=share[i]*(local[3*i]**2+local[3*i+1]**2)/2}
 assert(hypot(x,y)<1e-12)
 const cut=2.5,bell=1-cut*cut/2*exp(-cut*cut/2)/(1-exp(-cut*cut/2))
 console.log(`SD of the pull ${Math.sqrt(wide).toFixed(3)} mm, a bell curve cut off at ${cut} SD has ${(s*Math.sqrt(bell)).toFixed(3)} mm`)
 assert(abs(Math.sqrt(wide)/(s*Math.sqrt(bell))-1)<.05)
})

test('one hair on flat skin against the second solver',()=>{
 const mesh=makeWindow({surface:plane,tissueAt:()=>({whole:q.h,dermis:1.53,fat:2.5,press:65}),slideTaper:()=>1,center:[0,0],settings:flat,middle:null})
 const worst={point:[0,0],between:[0,0]}
 for(const [name,at] of [['point',[0,0]],['between',[.7,.7]]]){
  const {uv,share}=hairTies(at,plane)
  for(const [F,...wanted] of reference.cases.hair){
   const sheet=new SkinSheet(mesh,flat),o=[0,0,0];share.forEach((s,i)=>sheet.loadAt(uv[2*i],uv[2*i+1],[0,0,F*s]));assert(sheet.solve(0).converged)
   ;[0,1,2,3,5].forEach((d,i)=>{let z=0;for(let k=0;k<8;k++){sheet.shift(at[0]+d*cos(k*PI/4),at[1]+d*sin(k*PI/4),o);z+=o[2]/8}const miss=100*(z/wanted[i]-1),slot=i?1:0;if(abs(miss)>abs(worst[name][slot]))worst[name][slot]=miss})
  }
 }
 console.log(`0.006 to 0.5 N, largest difference: pore on a point of the mesh ${worst.point[0].toFixed(1)} % at the tip, ${worst.point[1].toFixed(1)} % 1 to 5 mm away; between four points ${worst.between.map(x=>x.toFixed(1)).join(' % and ')} %`)
 assert(abs(worst.point[0])<=5.5&&abs(worst.between[0])<=10.5&&abs(worst.point[1])<=5&&abs(worst.between[1])<=5,'the numbers of site-one-rings')
})

test('height of the skin under one pulled hair against pulled forearm hairs',()=>{
 // Forearm law of strand.js: 0.75 mm x (F / F0)^(1 / 1.4), with F0 for the head (evidence.js, tentForce).
 const law=F=>fixed.tentTravel*(F/fixed.tentForce)**(1/fixed.tentExponent),lines=[]
 for(const [name,uv,room] of [['crown',[.1,.2],.18],['front',[.05,-.85],.12],['temple',[1.05,-.2],.29],['nape',[.1,1.75],.25]]){
  const one=place(uv),rows=[.02,.05,.1,.22].map(F=>[F,pullTo(one,F)])
  lines.push(`${name} ${rows.map(([F,z])=>`${z.toFixed(2)} (${law(F).toFixed(2)})`).join(', ')}`)
  for(const [F,z] of rows)assert(abs(z/law(F)-1)<room,`${name} at ${F} N: ${z} mm against ${law(F)}`)
 }
 console.log(`skin at the pore at 0.02, 0.05, 0.1, 0.22 N, forearm data for the head in brackets, mm: ${lines.join('; ')}`)
})

test('hand, hair and skin carry the same force, and everything goes home',()=>{
 const one=place([.1,.2]),{site,out}=one,side=[.6,-.3,.1],n=site.sheet
 for(let i=1;i<=30;i++)one.to(24.5*i/30,1/30,side.map(x=>x*i/3))
 const T=site.hair.tension,hand=site.body.springForce,{force,sumN}=site.rootForce()
 console.log(`pull ${T.toFixed(4)} N, skin ${one.up().toFixed(2)} mm up`)
 assert(T>.05&&abs(sumN/T-1)<1e-9)
 // All parts of the patch point at the hand, so their sum is a little shorter than the pull.
 assert(hypot(...force)<=T&&hypot(...force)>.99*T,'pull on the skin')
 for(let k=0;k<3;k++)assert(abs(force[k]-hand[k])<1e-4*T,`hand and skin differ along axis ${k}`)
 assert(n.report.balanceN<1e-3*T)
 // The skin next to the hair rides along, less and less with the distance.
 const o=[0,0,0],across=.011,ride=[0,1,2,4].map(k=>{n.shift(.1+k*across,.2,o);return o.reduce((sum,x,a)=>sum+x*out[a],0)})
 assert(ride[0]>ride[1]&&ride[1]>ride[2]&&ride[2]>ride[3]&&ride[3]>0,`neighbours ride along: ${ride}`)
 site.untieHair();for(let i=0;i<40;i++)assert(site.solve(60))
 assert(site.stir()<1e-3,`skin left ${site.stir()} mm from home`)
})

test('a hair that is pulled further than it can bear ends at that force',()=>{
 for(const [what,more,type] of [['comes out by the root',{},'release'],['snaps at a weak place',{weak:0,holdFactor:3,contour:60},'break']]){
  const one=place([.1,.2],more),{site}=one,{strength}=site.hair;let events=[]
  for(let way=1;way<=90&&!events.length;way++){one.to(way,1/30);events=site.breakHairs()}
  assert.equal(events[0]?.type,type,what);assert(abs(events[0].forceN/strength-1)<=choices.exact+1e-9,`${what} at ${events[0].forceN} N instead of ${strength}`)
  assert.equal(site.hair.tension,0);console.log(`${what} at ${(events[0].forceN/9.81e-3).toFixed(1)} grams`)
 }
})

test('a search ends after a number of rounds: the place stays as it was and goes on with the next step',()=>{
 const usually=choices.rounds
 for(const step of [1,6]){
  const one=place([.1,.2]),{site,end,out}=one;for(let i=1;i<=6;i++)one.to(i*step,1/30)
  const kept=structuredClone(site.snapshot()),pull=site.hair.tension,height=one.up();let rounds=0
  const {solve}=site.sheet;site.sheet.solve=function(...a){const r=solve.apply(this,a);rounds+=r.newton;return r}
  try{
   // No search ends within two rounds: the skin, the hair and the hand are where they were.
   choices.rounds=2;site.moveHair(end.map((x,k)=>x+7*step*out[k]));assert.equal(site.solve(1/30),false)
   assert(rounds<=2,`${rounds} rounds`);assert.equal(site.failed,1);assert.equal(site.hair.tension,pull);assert.equal(one.up(),height)
   assert.deepEqual(site.sheet.snapshot().d,kept.sheet.d)
  }finally{choices.rounds=usually}
  // The next step finds its balance and carries more.
  rounds=0;one.to(7*step,1/30);assert(rounds>0&&rounds<=usually&&site.hair.tension>pull);assert.equal(site.failed,1)
 }
 // A hair that reaches what it can bear within a step: the search for that moment has an end too, and then the hair fails in the next step.
 const one=place([.1,.2]),{site}=one;let way=0
 while(!(site.hair.tension>.97*site.hair.strength))one.to(way+=.5,1/30)
 let rounds=0;const {solve}=site.sheet;site.sheet.solve=function(...a){const r=solve.apply(this,a);rounds+=r.newton;return r}
 one.to(way+6,1/30);assert(rounds<=2*usually,`${rounds} rounds`);assert.equal(site.breakHairs().length,1)
})

test('a stored place goes the same way again',()=>{
 const one=place([.1,.2]),walk=(from,to)=>{const list=[];for(let i=from;i<=to;i++)list.push(one.to(i,1/30),one.up());return list}
 walk(1,8);const saved=structuredClone(one.site.snapshot()),first=walk(9,20);one.site.restore(saved)
 assert.deepEqual(walk(9,20),first)
})

test('every simplification has all its fields',()=>{
 for(const {id,where,what,why,effect,evidence} of limits)assert(id&&where&&what&&why&&effect&&['measured','derived','assumption'].includes(evidence),id)
 assert.equal(new Set(limits.map(({id})=>id)).size,limits.length)
})
