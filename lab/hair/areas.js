// How speed and density of hair change over the scalp.
//
// Three places were measured on 427 people of African descent (crown, back at ear height, temple). Everything between them is
// a smooth change from one to the next.
import {areas} from './variables.js'
import {exp} from './mathx.js'

/** Where the named places lie on the head map: u from the middle to the side, v from the forehead (-) over the top to the nape (+) [rad]. @source assumption, read off the head of the simulator */
export const spots=Object.freeze([['front',0,-.95],['front',.55,-.9],['temple',1.02,-.72],['side',1.2,.3],['crown',0,.35],['crown',.5,.45],['back',0,1.35],['back',.7,1.3],['nape',0,2.05],['nape',.6,2]])
/** Way over which one place passes into the next [rad]. @source assumption */
const reach=.32

/** Speed and density at a place against the mean of the head.
 * @param {number} u - from side to side [rad] @param {number} v - from front to back [rad]
 * @returns {{speed:number,density:number}}
 * @equation mean of the places, each weighted with exp(-(distance/reach)^2/2)
 * @source 01-J03, J04
 */
export function areaAt(u,v){
 const x=u<0?-u:u;let w=0,speed=0,density=0,near=Infinity
 for(const [,a,b] of spots){const d=((x-a)**2+(v-b)**2)/reach**2;if(d<near)near=d}
 for(const [name,a,b] of spots){const d=((x-a)**2+(v-b)**2)/reach**2,g=exp(-.5*(d-near));w+=g;speed+=g*areas[name].speed;density+=g*areas[name].density}
 return {speed:speed/w,density:density/w}
}

/** Name of the part of the head that a place belongs to: that of the nearest named place. The temples belong to the sides. The left side is that of the locs whose names begin with L (u < 0): left as seen from the front.
 * @returns {string} one of `regions` in events.js
 */
export function regionAt(u,v){
 const x=u<0?-u:u;let best='',near=Infinity;for(const [name,a,b] of spots){const d=(x-a)**2+(v-b)**2;if(d<near){near=d;best=name}}
 return best==='temple'||best==='side'?(u<0?'left side':'right side'):best
}

/** Share of the holes that hold no hair at a random moment.
 * @equation empty = chance x gap / (growing + resting + waiting + chance x gap), all as mean times
 * @source renewal of the hair cycle; the times see variables.js
 */
export function emptyShare(v){const gap=v.gapChance*v.gapMonths;return gap/(v.growMonths+v.restMonths+v.fallDays/30.4+gap)}
