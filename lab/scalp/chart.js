// Flat maps of the head that carry the movement of the skin. Skin moves all
// over the head, also right above the ears, where lines of equal u and v run
// together. So a movement is never kept on a map of u and v, but on a flat map
// round its own middle: one round the crown for the whole head, and a fine one
// round the place that a hand pulls.
//
// The map is the one of Lambert (1772): pieces of equal size stay of equal size,
// and a place is found without any sine or angle. That counts, because the
// graphics card looks it up for every point of a million hairs.
//
// A movement grid is {frame, half, n, data}: nine numbers that turn the head so
// that the middle of the map looks up, half the width of the map, places along
// each side, and four numbers per place.
const {cos,floor,min,max,sin,sqrt}=Math

/** Every simplification of the movement grids, here and in their shader.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'chart-rim',where:'movementAt, scalpFieldOf, choices.rim',what:'The grid of the whole head ends 135 degrees away from the crown, on chin and neck. Across its two outermost cells the movement fades to zero.',
  why:'The scalp is tied to the skull well above that line, so nothing moves there.',effect:'None to speak of: the scalp glides down to 125 degrees, behind the ears, where the glide runs out. The fade begins at 124 degrees.',evidence:'derived'},
 {id:'chart-blend',where:'movementAt, scalpFieldOf',what:'The fine grid takes over from the wide one across its two outermost cells.',
  why:'Two grids of different spacing never agree to the last digit.',effect:'A small blend band at the edge of the fine grid. Nothing when both agree there.',evidence:'assumption'},
 {id:'chart-linear',where:'movementAt, scalpFieldOf, scalpBent',what:'Between grid places the movement runs in straight lines. The angle of the skin uses a difference across two cells.',
  why:'It matches the mesh of the solver and needs no float filtering, which many phones lack.',effect:'A tent top narrower than one cell of the fine grid (1.1 mm) is flattened. On the wide grid, with cells of 3.5 mm at the crown, a glide of 10 mm is off by up to 0.9 mm at the brow, where it runs out, and by less than 0.25 mm at 99 of 100 places.',evidence:'derived'}
]

/** Frame of the map round the crown, which shows the whole head.
 * @type {number[]} sideways, backwards and upwards as unit vectors [none]
 * @equation none, the axes of the head
 * @source lab/grid.js, `surface`
 * @limits none
 */
export const crown=[1,0,0,0,1,0,0,0,1]
/** Frame of the map round a place of the head.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @returns {number[]} three unit vectors, one after the other: along u, along v, and away from the middle of the head [none]
 * @equation derivatives of (sin u, sin v cos u, cos v cos u), made unit
 * @source `surface` in lab/grid.js
 * @limits none
 */
export function chartAbout(u,v){
 const a=sin(u),b=cos(u),c=sin(v),d=cos(v)
 return [b,-c*a,-d*a,0,d,-c,a,c*b,d*b]
}
/** How far from its middle a map shows a place that lies an angle away.
 * @param {number} angle - angle between the two directions from the middle of the head [rad]
 * @returns {number} distance on the map, 2 at the opposite side [none]
 * @equation 2 sin(angle / 2)
 * @source Lambert's equal-area map of a ball
 * @limits none
 */
export const wayOn=angle=>2*sin(angle/2)
/** Direction from the middle of the head that a place on a map stands for.
 * @param {number[]} frame - result of `chartAbout` [none]
 * @param {number} p - place along the first axis of the map [none]
 * @param {number} q - place along the second axis [none]
 * @param {number[]} out - receives the unit vector [none]
 * @returns {number[]} out [none]
 * @equation (p a + q b) sqrt(1 - s / 4) + c (1 - s / 2), s = p^2 + q^2
 * @source Lambert's equal-area map of a ball, solved for the direction
 * @limits outside the map (s above 4) the opposite side of the head is meant
 */
export function directionAt(frame,p,q,out){
 const s=min(4,p*p+q*q),k=sqrt(1-s/4),c=1-s/2 // not a limit: corners of the map show nothing
 for(let i=0;i<3;i++)out[i]=k*(p*frame[i]+q*frame[3+i])+c*frame[6+i]
 return out
}
/** The same movement map, number for number?
 * @param {object} a - grid {frame, half, n} [none]
 * @param {object} b - another one [none]
 * @returns {boolean} true when every place means the same on both [none]
 * @equation none, comparison
 * @source this file
 * @limits none
 */
export const sameMap=(a,b)=>a.half===b.half&&a.n===b.n&&a.frame.every((x,k)=>x===b.frame[k])
/** Two directions along the head, square to a third one and to each other.
 * @param {number[]} e - unit vector from the middle of the head [none]
 * @returns {number[][]} both as unit vectors: near the crown to the side and to the back [none]
 * @equation the shortest turn that takes the upward axis to e, used on the two other axes
 * @source standard rotation formula
 * @limits straight down there is no answer, and none is asked for there: the nearest one is given
 */
export function beside([x,y,z]){
 const s=1/max(1e-3,1+z) // not a limit: guards 1/0 under the chin
 return [[1-x*x*s,-x*y*s,-x*(z+1)*s],[-x*y*s,1-y*y*s,-y*(z+1)*s]]
}
/** Direction from the middle of the head to a scalp place.
 * @param {number} u - place from side to side [rad]
 * @param {number} v - place from front to back [rad]
 * @returns {number[]} unit vector [none]
 * @equation (sin u, sin v cos u, cos v cos u)
 * @source `surface` in lab/grid.js
 * @limits none
 */
export const towards=(u,v)=>[sin(u),sin(v)*cos(u),cos(v)*cos(u)]
/** Scalp place that lies in a direction from the middle of the head.
 * @param {number[]} e - direction, any length [none]
 * @returns {number[]} u and v [rad]
 * @equation u = atan(x, |yz|), v = atan(y, z)
 * @source `surface` in lab/grid.js, solved for the angles
 * @limits none
 */
export const placeTo=([x,y,z])=>[Math.atan2(x,sqrt(y*y+z*z)),Math.atan2(y,z)]
/** Place of a direction on a map.
 * @param {number[]} frame - result of `chartAbout` [none]
 * @param {number} x - direction from the middle of the unscaled head, sideways; x, y, z have length 1 [none]
 * @param {number} y - the same backwards [none]
 * @param {number} z - the same upwards [none]
 * @param {number[]} out - receives the place along both axes of the map [none]
 * @returns {number[]} out [none]
 * @equation (a . d, b . d) sqrt(2 / (1 + c . d))
 * @source Lambert's equal-area map of a ball
 * @limits the opposite side of the head has no place
 */
export function spotOn(frame,x,y,z,out){
 const k=sqrt(2/max(1e-9,1+frame[6]*x+frame[7]*y+frame[8]*z)) // not a limit: guards 1/0 on the opposite side
 out[0]=k*(frame[0]*x+frame[1]*y+frame[2]*z);out[1]=k*(frame[3]*x+frame[4]*y+frame[5]*z)
 return out
}
/** Adds what a grid holds at a place to a result.
 * @param {object} grid - {frame, half, n, data} [as named at the head of this file]
 * @param {number} x - direction from the middle of the unscaled head, sideways; x, y, z have length 1 [none]
 * @param {number} y - the same backwards [none]
 * @param {number} z - the same upwards [none]
 * @param {number[]} out - holds four numbers from the grid below and receives the mix [unit of the grid]
 * @returns {number} share with which this grid counts here, 0 outside it [none]
 * @equation out = out (1 - w) + w (straight mix of the four nearest places), w = t^2 (3 - 2t), t = cells from the edge / 2
 * @source PLAN section 5
 * @limits chart-blend, chart-rim, chart-linear
 */
function mix(grid,x,y,z,out){
 const {frame:f,half,n,data}=grid,up=f[6]*x+f[7]*y+f[8]*z
 if(up<-.99)return 0 // not a limit: the opposite side of the head is on no grid
 const k=sqrt(2/(1+up)),scale=(n-1)/(2*half),s=(k*(f[0]*x+f[1]*y+f[2]*z)+half)*scale,t=(k*(f[3]*x+f[4]*y+f[5]*z)+half)*scale,edge=min(s,n-1-s,t,n-1-t)/2
 if(!(edge>0))return 0
 const w=edge<1?edge*edge*(3-2*edge):1,i=min(n-2,floor(s)),j=min(n-2,floor(t)),p=s-i,q=t-j,a=4*(j*n+i),b=a+4*n,e=(1-p)*(1-q),g=p*(1-q),h=(1-p)*q,l=p*q // not a limit: the last cell holds its own end
 for(let c=0;c<4;c++)out[c]+=w*(e*data[a+c]+g*data[a+4+c]+h*data[b+c]+l*data[b+4+c]-out[c])
 return w
}
/** Movement of the skin in a direction from the middle of the head.
 * @param {(object|null)[]} levels - the wide grid and the fine one, null for one that is not there [mm]
 * @param {number} x - direction, any length, on the unscaled head: sideways [mm]
 * @param {number} y - backwards [mm]
 * @param {number} z - upwards [mm]
 * @param {number[]} out - receives x, y, z of the movement [mm] and the strain of the skin [none]
 * @returns {number[]} out [mm]
 * @equation the wide grid, and over it the fine one; only the fine one knows a strain
 * @source PLAN section 5; number for number the same as `scalpFieldOf` in shader-chunks.js
 * @limits chart-blend, chart-rim, chart-linear
 */
export function movementAt(levels,x,y,z,out){
 const far=sqrt(x*x+y*y+z*z)||1 // not a limit: guards 0/0
 x/=far;y/=far;z/=far
 out[0]=out[1]=out[2]=out[3]=0
 if(levels[0])mix(levels[0],x,y,z,out)
 // The fourth number of the wide grid is a distance, not a strain.
 out[3]=0
 if(levels[1])mix(levels[1],x,y,z,out)
 return out
}
const four=[0,0,0,0]
/** Distance of the resting skin from the middle of the head.
 * @param {object} wide - the grid of the whole head [mm]
 * @param {number} x - direction, any length, on the unscaled head: sideways [mm]
 * @param {number} y - backwards [mm]
 * @param {number} z - upwards [mm]
 * @returns {number} distance, 0 beyond the grid [mm]
 * @equation fourth number of the wide grid
 * @source function wide in index.js
 * @limits chart-rim, chart-linear
 */
export function radiusAt(wide,x,y,z){
 const far=sqrt(x*x+y*y+z*z)||1 // not a limit: guards 0/0
 four.fill(0)
 const w=mix(wide,x/far,y/far,z/far,four)
 return w?four[3]/w:0
}
/** Which directions stand behind the places of a map.
 * @param {number[]} frame - result of `chartAbout` [none]
 * @param {number} half - half the width of the map [none]
 * @param {number} n - places along each side [none]
 * @returns {Float64Array} u and v of every place, row by row [rad]
 * @equation `directionAt`, then `placeTo`
 * @source `surface` in lab/grid.js, solved for the angles
 * @limits none
 */
export function placesOf(frame,half,n){
 const out=new Float64Array(2*n*n),d=[0,0,0],step=2*half/(n-1)
 for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k+=2){
  directionAt(frame,i*step-half,j*step-half,d)
  out.set(placeTo(d),k)
 }
 return out
}
