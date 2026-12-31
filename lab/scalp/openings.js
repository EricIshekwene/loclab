// The openings in the skin, taken from the hairs as they are drawn. The skin shows
// a hole exactly where a hair comes out, and a root lies under exactly that hole.
const {atan2,hypot}=Math

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'opening-round',where:'openingsOf',what:'Both widths of a hair are its drawn width.',
  why:'The drawing knows one width per hair, the root records know a wide and a thin side.',effect:'The dark spot in an opening is round.',evidence:'derived'},
 {id:'opening-single',where:'openingsOf',what:'Every hair has an opening of its own.',
  why:'The hairs of a loc are placed one by one by lab/groom.js.',effect:'Two or three hairs that share an opening on a real scalp stand next to each other here.',evidence:'derived'}
]

/** Collects the openings of the root hairs of one loc.
 * @param {object} drawn - the drawn hairs [see below]
 * @param {ArrayLike} drawn.points - drawn points, hair after hair [mm]
 * @param {number} drawn.stride - numbers from one point to the next [none]
 * @param {number} drawn.steps - pieces per hair; a hair has one point more [none]
 * @param {number} drawn.count - number of hairs [count]
 * @param {ArrayLike} drawn.normals - outward skin direction at every hair, 3 each [none]
 * @param {ArrayLike} drawn.widths - width of every hair [mm]
 * @param {ArrayLike} [drawn.lengths] - length of every hair, 0 for an opening without a hair [mm]
 * @param {number} [drawn.sunk=0] - how deep under the skin the drawing starts [mm]
 * @param {number} [drawn.width=1] - width of this head over the plain one [factor]
 * @param {number} [drawn.depth=1] - depth of this head over the plain one [factor]
 * @returns {object} {count, u, v, position 3n, exit 3n, wide, thin, phase}, as `poreMap` reads it; phase 4 = no hair here now [rad, mm, um]
 * @equation u = atan(x / hypot(y - 8, z - 53)), v = atan((y - 8)/(z - 53)) on the plain head; exit = direction of the first drawn piece
 * @source the map of lab/grid.js
 * @limits opening-round, opening-single
 */
export function openingsOf({points,stride,steps,count,normals,widths,lengths=null,sunk=0,width=1,depth=1}){
 const out={count,u:new Float32Array(count),v:new Float32Array(count),position:new Float32Array(3*count),exit:new Float32Array(3*count),wide:new Float32Array(count),thin:new Float32Array(count),phase:new Uint8Array(count)}
 for(let k=0;k<count;k++){
  const a=k*(steps+1)*stride,b=a+stride,at=3*k,d=[0,0,0]
  for(let c=0;c<3;c++){out.position[at+c]=points[a+c]+sunk*normals[at+c];d[c]=points[b+c]-points[a+c]}
  const size=hypot(...d)
  // A hair without length has no direction of its own. Its opening looks straight out.
  for(let c=0;c<3;c++)out.exit[at+c]=size>0?d[c]/size:normals[at+c]
  const x=out.position[at]/width,y=(out.position[at+1]-8)/depth,z=out.position[at+2]-53
  out.u[k]=atan2(x,hypot(y,z));out.v[k]=atan2(y,z)
  out.wide[k]=out.thin[k]=1000*widths[k]
  if(lengths&&!(lengths[k]>0))out.phase[k]=4
 }
 return out
}

/** All buffers of a list of openings, to hand it to another thread without a copy.
 * @param {object} openings - result of openingsOf [mm]
 * @returns {ArrayBuffer[]} buffers [none]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
export const openingBuffers=openings=>Object.values(openings).filter(x=>ArrayBuffer.isView(x)).map(x=>x.buffer)
