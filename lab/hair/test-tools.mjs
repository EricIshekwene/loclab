// What several tests of this folder need.
import assert from 'node:assert/strict'
import {sectionsOf} from '../design.js'
import {scalpBase} from '../scalp/settings.js'
import {base} from '../settings.js'
import {checkEvents} from './events.js'
import {grownTo} from './grown.js'
import {Loc} from './loc.js'
import {hairBase} from './settings.js'

/** Settings of the usual head, grown from its own hairs, and the same on a day. */
export const usual={...base,...scalpBase,...hairBase,'hair.on':true},at=day=>({...usual,ageDays:day})
/** A loc of the usual head by name, with what is done to the head, as `loc(name, day)`: what `grownTo` gives, and its guide `h`. Every list begins from nothing, so no loc of an earlier test is used again; but the loc that is given goes on growing when a later day is asked for, see `asNow`.
 * @param {object[]} [events] - what is done, as in events.js, options may be left out @param {object} [more] - other settings of the head */
export const head=(events=[],more={})=>{const list=checkEvents(events);return (id,day)=>{const s={...at(day),...more},h=sectionsOf(s,{},list).map(x=>x.h).find(h=>h.id===id);return h&&{...grownTo(h,s),h}}}
/** A loc as it is now, while the kept one grows on. @param {object} x - what `head` gave @returns {Loc} */
export const asNow=({given,loc,h})=>new Loc({...given,life:loc.life,care:h.care??[],state:loc.copy()})

/** Length of every hair of every hole [mm], from the clock on one side and from the lists of the loc on the other. For hair without a hole here: what it had when it came, and what is left of it or was lost since.
 * @returns {{far:number,made:number}} far = largest difference of one hole, made = all hair that ever grew
 */
export function books(l){
 const c=l.clock,G=c.growth;let far=0,made=0;const held=new Float64Array(l.count);for(const f of l.fallen){const r=l.run[f.k]+f.born;held[f.k]+=(f.old?Math.max(0,Math.min(f.root,r)-f.tip):0)+f.speed*Math.max(0,f.root-Math.max(f.tip,r))}
 for(let k=l.holes;k<l.count;k++)far=Math.max(far,Math.abs(l.guests.mm[k-l.holes]-held[k]-l.gone[k]-l.cutOff[k]))
 for(let k=0;k<l.holes;k++){
  let ever=0;for(const h of c.life(k,l.day)){const from=h.generation===0&&l.first[k]>0?0:Math.max(0,h.born),to=Math.min(h.stops,l.day);ever+=(h.generation===0&&l.first[k]>0?l.first[k]:0)+h.speed*Math.max(0,G.at(Math.max(from,to))-G.at(from))}
  const r=l.run[k]+l.moved[k],tip=l.tipOf(k),top=l.rootOf(k),old=c.generation[k]===0&&l.first[k]>0,stands=!l.out[k]&&c.generation[k]>=0&&c.born[k]<=l.day?(old?Math.max(0,Math.min(r,top)-tip):0)+c.speed[k]*Math.max(0,top-Math.max(tip,old?r:0)):0
  far=Math.max(far,Math.abs(ever-stands-held[k]-l.gone[k]-l.cutOff[k]-l.elsewhere[k]));made+=ever
 }
 return {far,made}
}

/** Are two locs the same, bit for bit: every hair, every piece, every loose end and every tangle? @param {object} a @param {object} b @param {string} what - is said when they are not */
export function sameLoc(a,b,what){
 const [x,y]=[a,b].map(l=>l.copy().own),names=['numbers of the loc','holes','pieces','fallen hairs','loose ends','tangles'];assert.equal(a.day,b.day,what);assert.equal(a.size,b.size,`${what}: pieces`);assert.equal(a.fallenCount,b.fallenCount,`${what}: fallen hairs`)
 for(let i=1;i<x.length;i++){assert.equal(x[i].length,y[i].length,`${what}: ${names[i]}`);for(let j=0;j<x[i].length;j++)if(!Object.is(x[i][j],y[i][j]))assert.fail(`${what}: ${names[i]}, number ${j} is ${x[i][j]}, not ${y[i][j]}`)}
 assert.deepEqual(a.counts(),b.counts(),what);assert.deepEqual(a.parted,b.parted,what)
}
/** Every rule that the list of tangles has to keep at any time. @returns {{tip:number,root:number,hook:number,knots:number}} how many of each kind there are */
export function checkTangles(l,what=''){
 const out={tip:0,root:0,hook:0,knots:0},piece=new Int32Array(l.size),hooked=new Int32Array(l.size),on=new Map(),hairs=l.count+l.fallenCount;let was=-Infinity
 for(let j=0;j<l.tangles;j++){
  const t=l.tangle(j),[a,b]=[t.a,t.b].map(h=>l.hairAt(h)),say=`${what} day ${l.day}, tangle ${j}: ${JSON.stringify(t)}`;assert.ok(t.a<hairs&&t.b<hairs,say);assert.notEqual(a.k,b.k,`${say}: two hairs of one hole`)
  for(const h of [a,b])assert.ok(t.place>=h.tip-1e-3&&t.place<=h.root+1e-3,`${say}: not on its hair, ${h.tip} to ${h.root}`)
  assert.ok(t.since>=0&&t.since<=l.day,`${say}: from the future`);assert.ok(t.to<l.plot.ids.length,`${say}: no such neighbour`);assert.ok(t.place>=was,`${say}: out of order`);was=t.place
  if(t.kind!=='hook')for(const h of [t.a,t.b]){const key=h+' '+t.place;assert.ok(!on.has(key),`${say}: two windings at one place`);on.set(key,j)}
  const i=Math.max(0,Math.min(l.size-1,Math.floor(t.place/2+1e-12)-l.at(0)/2));piece[i]++;hooked[i]+=t.kind==='hook';out[t.kind]++;if(t.knot){out.knots++;assert.notEqual(t.kind,'hook',`${say}: a hook with a knot`)}
 }
 for(let i=0;i<l.size;i++){assert.equal(l.tangled[i],piece[i],`${what} day ${l.day}: tangles of piece ${i}`);assert.equal(l.hooked[i],hooked[i],`${what} day ${l.day}: hooks of piece ${i}`);}
 return out
}
