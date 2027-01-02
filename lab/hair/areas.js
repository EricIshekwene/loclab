// How density, speed and growing time of hair change over the scalp.
//
// Three places were measured on 427 people of African descent (crown, back at ear height, temple). Everything between them is
// a smooth change from one to the next, and at the named places it has exactly their value.
import {alone,areas} from './variables.js'
import {cos,exp,rise,sin} from './mathx.js'
import {bell,draw,purposes as P} from './random.js'
const {PI,abs,max,sqrt}=Math

/** Where the named places lie on the head map: u from the middle to the side, v from the forehead (-) over the top to the nape (+) [rad]. @source assumption, read off the head of the simulator */
export const spots=Object.freeze([['front',0,-.95],['front',.55,-.9],['temple',1.02,-.72],['side',1.2,.3],['crown',0,.35],['crown',.5,.45],['back',0,1.35],['back',.7,1.3],['nape',0,2.05],['nape',.6,2]])
/** Way over which one place passes into the next [rad]. @source assumption */
const reach=.32

const traits=['speed','density','time']
/** Every spot with its mirror image on the other side of the head, so that nothing jumps at the middle line: [number of the spot, u, v]. */
const mirrored=spots.flatMap(([,a,b],i)=>a?[[i,a,b],[i,-a,b]]:[[i,a,b]])
/** Share of every spot in a place. */
function weightsAt(u,v){
 const far=mirrored.map(([,a,b])=>((u-a)**2+(v-b)**2)/reach**2),near=Math.min(...far),w=new Float64Array(spots.length);let sum=0
 mirrored.forEach(([i],j)=>{const g=exp(-.5*(far[j]-near));w[i]+=g;sum+=g});return w.map(x=>x/sum)
}
/** What each spot has to put into the mean so that the mean at every spot is the value of its place. Without this a small place such as the temple would take too much from its neighbours.
 * @equation W x = values, W = shares of all spots at every spot; solved by elimination
 */
const parts=(()=>{
 const n=spots.length,A=spots.map(([name,a,b])=>[...weightsAt(a,b),...traits.map(t=>areas[name][t])])
 for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(abs(A[r][c])>abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];for(let r=0;r<n;r++)if(r!==c){const f=A[r][c]/A[c][c];for(let k=c;k<A[r].length;k++)A[r][k]-=f*A[c][k]}}
 return Object.fromEntries(traits.map((t,j)=>[t,A.map((row,i)=>row[n+j]/row[i])]))
})()

/** Speed, density and growing time at a place against the mean of the head.
 * @param {number} u - from side to side [rad] @param {number} v - from front to back [rad]
 * @returns {{speed:number,density:number,time:number}}
 * @equation mean of the spots, each weighted with exp(-(distance/reach)^2/2)
 * @source 01-J03, J04; growing time from the share of resting hairs at the three places, 01-A05 to A08
 */
export function areaAt(u,v){const w=weightsAt(u,v),sum=t=>{let s=0;for(let i=0;i<w.length;i++)s+=w[i]*parts[t][i];return s};return {speed:sum('speed'),density:max(.2,sum('density')),time:sum('time')}}

/** Waves from which the shorter places of a head are made up, and how many of them go round the head at most. @source assumption: then places differ that are about 5 cm apart, and a loc is the same all over */
const waves=12,around=4
const known=new Map()
/** How long the hair at a place is on day 0 against the longest hair of the head: in some places more of it has broken off. Another head has its short places elsewhere.
 * @param {number} seed - number of the head @param {number} u @param {number} v - place on the head [rad] @param {number} most - how much shorter the shortest places are [share] @returns {number} from 1 - most to 1
 * @equation 1 - most x rise(g), g = sum of waves over the round head in random directions, standard deviation 1
 * @limits that the crown breaks most is only said by advice pages and left out, as is the edge of the hair
 */
export function lengthAt(seed,u,v,most){
 if(!(most>0))return 1;let list=known.get(seed)
 if(!list){list=Array.from({length:waves},(_,i)=>[0,1,2].map(c=>around/sqrt(3)*bell(seed,P.lengths,i,c)).concat(2*PI*draw(seed,P.lengths,i,3)));if(known.size>200)known.clear();known.set(seed,list)}
 const x=sin(u),y=sin(v)*cos(u),z=cos(v)*cos(u);let g=0;for(const [a,b,c,phase] of list)g+=cos(a*x+b*y+c*z+phase);return 1-most*rise(g*sqrt(2/waves),-1.6,1.6)
}

/** Name of the part of the head that a place belongs to: that of the nearest named place. The temples belong to the sides. The left side is that of the locs whose names begin with L (u < 0): left as seen from the front.
 * @returns {string} one of `regions` in events.js
 */
export function regionAt(u,v){
 const x=u<0?-u:u;let best='',near=Infinity;for(const [name,a,b] of spots){const d=(x-a)**2+(v-b)**2;if(d<near){near=d;best=name}}
 return best==='temple'||best==='side'?(u<0?'left side':'right side'):best
}

/** Parts of the head on which the hair is kept short, for every choice of `area` in variables.js. */
const short=[[],['nape'],['left side','right side'],['left side','right side','back','nape'],['right side']].map(list=>new Set(list))
/** Length at which clippers keep the hair of a section, 0 where it is a loc. The clippers follow the parts, so a section is short when its middle lies in such a part of the head.
 * @param {object} v - values of the person, see variables.js @param {number[]} box - of the section: u, v, width, height [rad] @returns {number} [mm]
 */
export const keptAt=(v,[a,b])=>short[v.area]?.has(regionAt(a,b))?v.restMm:0
/** Values of a section whose hair is kept short. Nobody has made a loc of it, and nobody twists it or draws its roots apart; what is so short has grown since the last treatment. @param {object} v - values of the person @param {number} mm - length of this hair on day 0 */
export const keptShort=(v,mm)=>({...v,start:alone,startMm:mm,startUneven:0,startAreas:0,startAbove:0,startGel:0,before:0,retwistEvery:0,separateBy:0})

/** Share of the holes that hold no hair at a random moment.
 * @equation empty = chance x gap / (growing + resting + chance x gap), all as mean times; resting holds the days a ready hair waits (`ratesOf` in clock.js)
 * @source renewal of the hair cycle; the times see variables.js
 */
export function emptyShare(v){const gap=v.gapChance*v.gapMonths,wait=v.fallDays/30.4375;return gap/(v.growMonths+max(.25*v.restMonths,v.restMonths-wait)+wait+gap)}
