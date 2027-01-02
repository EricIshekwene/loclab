// The values of a person that somebody can turn a little to get another result, and how they are counted.
//
// A random person is a set of draws. Most of them can be a little larger or smaller (levers), some are a choice (choices). The
// search for a head with a wanted result moves the levers as little as it can and leaves the choices as they were drawn.
import {bellAt,draw,nameNumber,purposes as P} from './random.js'
import {log} from './mathx.js'
import {movable} from './person.js'
import {prefix} from './settings.js'
import {variables} from './variables.js'
const {hypot,max}=Math

/** These say how much the locs of one head differ, or what the hair beside them looks like. They move no result of the locs. */
const unequal=new Set(['partStray','restMm'])
/** Values that go into a result by their own size (bell, even), or by how many times larger they are (logbell). `count` is the number of locs of the head, the last two are the thickness of its hairs, which the living scalp keeps. */
export const levers=Object.freeze([
 ...variables.filter(v=>movable(v)&&!unequal.has(v.key)).map(v=>({key:prefix+v.key,times:v.spread.law==='logbell'})),
 {key:'scalp.hairWide',times:true},{key:'scalp.hairThin',times:true},{key:'count',times:true},
])
/** Values of which there are a few only, with their number. */
export const choices=Object.freeze(variables.filter(v=>v.options&&v.key!=='sex'&&v.key!=='area').map(v=>({key:prefix+v.key,options:v.options.length})))
/** A value in the scale in which it goes into a result. @param {{times:boolean}} lever @param {number} value */
export const leverOf=({times},value)=>times?log(max(1e-6,value)):value

const share=x=>log((x+.03)/(1.03-x))
/** Scale in which a result follows the levers in nearly straight lines: lengths by how many times larger they are; shares of a loc so that the last tenth counts as much as the first (half, locked and firm of `stageOf` in stages.js); what is left of the coil at the end like a length, because it fades by a part of itself. */
export const straight=Object.freeze({width:x=>log(max(.1,x)),length:x=>log(max(1,x)),frizz:x=>log(max(.01,x)),root:x=>x,half:share,locked:share,firm:share,coil:x=>log(max(.01,x))})

/** Places that together stand for a whole head, in the directions of the map of the scalp [rad]: on top, at the temple, the crown, low at the back, over the ear, at the forehead, the nape and behind the ear. On top the pillow hardly rubs and a loc takes about twice as long to lock as at the sides. */
const places=[[.2,0],[-.85,-.6],[.4,.8],[-.5,1.6],[1.15,.15],[-.35,-.7],[.3,1.95],[-1,.9]]
/** A few locs that stand for all of a head. @param {{h:{box:number[]}}[]} sections - of the whole head (`sectionsOf` in design.js) @param {number} n - how many, 8 at most @returns {object[]} those of the list that lie nearest to the places, each once */
export function placesOf(sections,n){
 const left=[...sections],out=[];for(const [u,v] of places.slice(0,n)){if(!left.length)break;let best=0,least=Infinity;left.forEach(({h},i)=>{const d=hypot(h.box[0]-u,h.box[1]-v);if(d<least){least=d;best=i}});out.push(...left.splice(best,1))}
 return out
}
