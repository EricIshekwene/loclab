// node --test lab/hair/parting.test.mjs   Locs that are made one on a certain day.
import assert from 'node:assert/strict'
import test from 'node:test'
import {sectionsOf} from '../design.js'
import {partition} from '../grid.js'
import {scalpBase} from '../scalp/settings.js'
import {base} from '../settings.js'
import {checkEvents} from './events.js'
import {grownTo} from './grown.js'
import {between,joined} from './roots.js'
import {hairBase} from './settings.js'
import {books,checkTangles} from './test-tools.mjs'

const usual={...base,...scalpBase,...hairBase,'hair.on':true},pair=['L01.06','R01.06'],at=(s,day)=>({...s,ageDays:day})
/** Neighbours of the usual head with what is done to them, as `locs(day)`. */
const grown=(events,ids=pair,values={})=>{const s={...usual,...values},list=checkEvents(events),parts=sectionsOf(at(s,1000),{},list,ids.map(id=>partition(s).find(h=>h.id===id))).map(x=>x.h);return day=>parts.map(h=>grownTo(h,at(s,day)).loc)}
const combine=(day,o={})=>({day,kind:'combine',where:{locs:pair},...o})
/** How far over the skin two locs hold together like one, without a gap [mm]. */
const oneUpTo=([A,B],ids=pair)=>{const {grips}=between(A,B,...ids);let n=0;while(n<grips.length&&grips[n]>=joined.grown)n++;return 5*n}

test('a hook makes two locs one body at once; only twisted round each other they need months',()=>{
 // Young locs of 200 days: with the hook most of their length holds at once, without it nothing does.
 const hooked=grown([combine(200)]),twisted=grown([combine(200,{how:1})]),apart=grown([])
 const now=oneUpTo(hooked(200)),length=hooked(200)[0].counts().length;assert.ok(now>.25*length,`${now} of ${length} mm`);assert.equal(oneUpTo(twisted(200)),0);assert.equal(oneUpTo(apart(200)),0)
 const later=oneUpTo(twisted(382));assert.ok(later>=.25*length,`after half a year only twisted locs hold together over ${later} mm`);assert.ok(oneUpTo(hooked(382))>=later);assert.equal(oneUpTo(apart(382)),0,'this head separates its roots after every wash')
})
test('no hair gets lost, and each of the two knows the other',()=>{
 for(const how of [0,1])for(const loc of grown([combine(120,{how})])(200)){assert.deepEqual(loc.one,pair.filter(id=>loc.plot.ids.includes(id)));checkTangles(loc,`way ${how}`);const {far}=books(loc);assert.ok(far<.01,`${far} mm of hair of one hole are missing`)}
 // Only up to a height: further out the locs stay two.
 const [A]=grown([combine(200,{upToMm:20})])(200),edge=A.placeFromSkin(20);for(let i=0;i<A.size;i++)if(A.hair[i]>0)assert.equal(A.joins[i]>0,A.at(i)+2>edge,`${A.skin-A.at(i)} mm from the skin`)
})
test('whoever separates the roots after that leaves the two together, and parts them from all the others',()=>{
 const ids=[...pair,'L01.05'],[A,B,C]=grown([combine(150)],ids)(400),own=between(A,B,...pair),other=between(C,A,'L01.05','L01.06');assert.ok(own.root>joined.grown,`${own.root} N`);assert.ok(other.root<joined.touching,`${other.root} N`)
})
test('only locs that stand side by side can be combined, and at least two',()=>{
 assert.throws(()=>checkEvents([{day:10,kind:'combine',where:{locs:['L01.06']}}]),/at least two/)
 assert.throws(()=>grown([{day:10,kind:'combine',where:{locs:['L01.06','L04.02']}}],['L01.06','L04.02'])(20),/does not stand beside/)
})
