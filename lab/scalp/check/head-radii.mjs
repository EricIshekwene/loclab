// Makes lab/scalp/head-radii.js: how far the skin of the whole head lies from
// the middle of the head, in every direction. The measured head map (`shell` in
// lab/data.js) only holds the scalp with hair. The skin that glides over the
// skull goes on below it: over the forehead down to the brows, over the temples
// and behind the ears.
//
// Both come from the same head, mint.glb. This script reads its distance volume
// (lab/skin.cjs): along every ray from the middle it takes the first place where
// the head ends. Where that is an ear, the skin under it is not known. There a
// thin plate is laid through the skin around the ear, so the ear counts as
// something that sits on the scalp.
//
//   node lab/scalp/check/head-radii.mjs          writes the file
//
// Units: mm, rad.
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const {PI,sin,cos,abs,floor,log,round}=Math

/** Every simplification and every number held back in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'radii-ear',where:'onEar, sideWithoutEar, radii',what:'The ears are cut out as an ellipse and the skin is laid as a thin plate under them.',why:'The scan shows the ear, not the skin that it sits on.',
  effect:'The skin behind an ear is a guess from the skin around it, 6 mm and more away.',evidence:'assumption'},
 {id:'radii-below',where:'wayOut, radii',what:'A ray that leaves no head within 140 mm gets 140 mm.',why:'Downwards the rays run along the neck to where the scan was cut off.',effect:'None: nothing glides below the nape line.',evidence:'derived'},
 {id:'radii-halves',where:'crossing',what:'The place where the head ends is found by halving 30 times.',why:'It always ends.',effect:'None: half a millimetre halved 30 times is far below the steps of the volume.',evidence:'derived'},
 {id:'radii-volume',where:'volume',what:'The distance volume has places 1.25 mm apart, knows steps of 0.125 mm and ends outside the head.',why:'It is the same one that keeps locs out of the head.',effect:'The radii agree with the measured head map to 0.04 mm for 9 places in 10, and to 0.14 mm at most.',evidence:'derived'}
]

/** Middle of the head.
 * @type {number[]} x, y, z [mm]
 * @equation none, chosen
 * @source lab/grid.js
 * @limits none
 */
export const middle=[0,8,53]
/** Fineness of the stored map.
 * @returns {object} {steps: steps over half a turn [none], unit: parts of a millimetre [none], most: largest radius [mm]}
 * @equation none, numerical choices
 * @source this file
 * @limits radii-below
 */
export const choices={steps:78,unit:128,most:140}
/** An ear as an ellipse, seen from the side.
 * @returns {object} {y, z: its middle; long, high: half its length along both} [mm]
 * @equation none, read off the scan with 6 mm to spare
 * @source mint.glb: the ears fill y 0 to 32 and z -14 to 40
 * @limits radii-ear
 */
export const ear={y:16,z:13,long:22,high:33}

/** Makes the distance volume of the head readable between its places.
 * @param {object} field - lab/skin.cjs: {size [none], step [mm], min [mm], d: distances in steps of 1/8 mm [mm / 8]}
 * @returns {Function} gap(x, y, z), distance from the surface of the head, negative inside [mm]
 * @equation straight-line mix of the eight nearest places
 * @source lab/skin.py
 * @limits radii-volume
 */
export function volume(field){
 const {size,step,min:from,d}=field,[nx,ny,nz]=size,layer=nx*ny
 /** Distance from the surface of the head.
  * @param {number} x - place, sideways [mm]
  * @param {number} y - backwards [mm]
  * @param {number} z - upwards [mm]
  * @returns {number} distance, negative inside; 20 beside the volume [mm]
  * @equation straight-line mix of the eight nearest places
  * @source lab/skin.py
  * @limits radii-volume
  */
 return (x,y,z)=>{
  const a=(x-from[0])/step,b=(y-from[1])/step,c=(z-from[2])/step,i=floor(a),j=floor(b),k=floor(c)
  if(i<0||j<0||k<0||i>=nx-1||j>=ny-1||k>=nz-1)return 20 // see limits: radii-volume
  const n=i+nx*j+layer*k,u=a-i,t=b-j,w=c-k,low=(1-t)*((1-u)*d[n]+u*d[n+1])+t*((1-u)*d[n+nx]+u*d[n+nx+1])
  const m=n+layer,high=(1-t)*((1-u)*d[m]+u*d[m+1])+t*((1-u)*d[m+nx]+u*d[m+nx+1])
  return .125*((1-w)*low+w*high)
 }
}
/** First zero of a function that grows.
 * @param {Function} f - the function [unit of its own]
 * @param {number} inside - place where it is negative [unit of its argument]
 * @param {number} outside - place where it is not [unit of its argument]
 * @returns {number} place of the zero [unit of its argument]
 * @equation halved 30 times
 * @source bisection (established)
 * @limits radii-halves
 */
function crossing(f,inside,outside){
 for(let k=0;k<30;k++){const half=(inside+outside)/2;if(f(half)>0)outside=half;else inside=half}
 return (inside+outside)/2
}
/** First place along a ray from the middle where the head ends.
 * @param {Function} gap - result of `volume` [mm]
 * @param {number} u - direction from side to side [rad]
 * @param {number} v - direction from front to back [rad]
 * @returns {number} distance from the middle [mm]
 * @equation steps of 0.5 mm from 30 mm on, then `crossing`
 * @source this file
 * @limits radii-below
 */
export function wayOut(gap,u,v){
 const {most}=choices,x=sin(u),y=sin(v)*cos(u),z=cos(v)*cos(u)
 /** Distance of a place of this ray from the surface of the head.
  * @param {number} r - way from the middle [mm]
  * @returns {number} distance, negative inside [mm]
  * @equation gap(middle + r direction)
  * @source this file
  * @limits none
  */
 const at=r=>gap(r*x,middle[1]+r*y,middle[2]+r*z)
 let r=30
 while(r<most&&at(r)<=0)r+=.5
 return r<most?crossing(at,r-.5,r):most
}
/** Is a place on an ear, seen from the side?
 * @param {number} y - place, backwards [mm]
 * @param {number} z - upwards [mm]
 * @param {number} more - how many times as large the ellipse is taken [none]
 * @returns {boolean} true inside the ellipse [none]
 * @equation ((y - y0) / long)^2 + ((z - z0) / high)^2 < more^2
 * @source `ear`
 * @limits radii-ear
 */
export const onEar=(y,z,more=1)=>((y-ear.y)/ear.long)**2+((z-ear.z)/ear.high)**2<more*more
/** Solves a full set of equations.
 * @param {number[][]} rows - one row per equation, the right side last; changed here [unit of its own]
 * @returns {number[]} the unknowns [unit of its own]
 * @equation elimination with exchange of rows
 * @source Gauss (established)
 * @limits none
 */
function solve(rows){
 const n=rows.length
 for(let k=0;k<n;k++){
  let best=k
  for(let i=k+1;i<n;i++)if(abs(rows[i][k])>abs(rows[best][k]))best=i
  ;[rows[k],rows[best]]=[rows[best],rows[k]]
  for(let i=k+1;i<n;i++){const f=rows[i][k]/rows[k][k];if(f)for(let j=k;j<=n;j++)rows[i][j]-=f*rows[k][j]}
 }
 for(let k=n-1;k>=0;k--){for(let j=k+1;j<n;j++)rows[k][n]-=rows[k][j]*rows[j][n];rows[k][n]/=rows[k][k]}
 return rows.map(row=>row[n])
}
/** One term of the thin plate.
 * @param {number} y - place, backwards [mm]
 * @param {number} z - upwards [mm]
 * @param {number[]} at - y and z of a support of the plate [mm]
 * @returns {number} r^2 log r [mm2]
 * @equation r^2 log r, 0 at the support itself
 * @source Duchon 1977, splines minimizing rotation-invariant semi-norms in Sobolev spaces
 * @limits none
 */
function plate(y,z,[p,q]){
 const s=(y-p)**2+(z-q)**2
 return s?s*log(s)/2:0 // not a limit: the value that r^2 log r runs to
}
/** The side of the head without its ear: a thin plate through the skin around it.
 * @param {Function} gap - result of `volume` [mm]
 * @param {number} side - -1 or 1 [none]
 * @returns {Function} way(y, z) of the skin from the middle plane [mm]
 * @equation x = a + b y + d z + sum c r^2 log r, which bends as little as possible
 * @source Duchon 1977
 * @limits radii-ear
 */
export function sideWithoutEar(gap,side){
 const places=[]
 for(let z=-40;z<=70;z+=5)for(let y=-25;y<=60;y+=5)if(!onEar(y,z)&&onEar(y,z,1.45)){
  let x=40
  while(x<102&&gap(side*x,y,z)<=0)x+=.5
  places.push([y,z,crossing(r=>gap(side*r,y,z),x-.5,x)])
 }
 const n=places.length,rows=places.map(([y,z,x])=>[...places.map(p=>plate(y,z,p)),1,y,z,x])
 for(let k=0;k<3;k++)rows.push([...places.map(([y,z])=>[1,y,z][k]),0,0,0,0])
 const c=solve(rows)
 return (y,z)=>places.reduce((sum,p,i)=>sum+c[i]*plate(y,z,p),c[n]+c[n+1]*y+c[n+2]*z)
}
/** Radii of the whole head.
 * @param {object} field - lab/skin.cjs [as named at `volume`]
 * @returns {Float64Array} row by row: u from -90 to 90 degrees in every row, v from -180 to 180 [mm]
 * @equation `wayOut`; where that place or the skin under it is on an ear, the plate of that side
 * @source this file
 * @limits radii-ear, radii-below
 */
export function radii(field){
 const {steps}=choices,gap=volume(field),sides=new Map([-1,1].map(side=>[side,sideWithoutEar(gap,side)])),out=new Float64Array((steps+1)*(2*steps+1))
 for(let j=0,n=0;j<=2*steps;j++)for(let i=0;i<=steps;i++,n++){
  const u=(i/steps-.5)*PI,v=(j/steps-1)*PI,x=sin(u),y=sin(v)*cos(u),z=cos(v)*cos(u),r=wayOut(gap,u,v)
  out[n]=r
  if(abs(x)<.5)continue
  const side=sides.get(x<0?-1:1),bare=crossing(s=>s*abs(x)-side(middle[1]+s*y,middle[2]+s*z),40,120)
  if(onEar(middle[1]+bare*y,middle[2]+bare*z)||abs(r*x)>50&&onEar(middle[1]+r*y,middle[2]+r*z))out[n]=bare
 }
 return out
}
/** Packs radii as text.
 * @param {Float64Array} all - result of `radii` [mm]
 * @returns {string} two bytes per radius, low one first, in base 64 [none]
 * @equation round(r unit)
 * @source this file
 * @limits none: the steps are 1/128 mm
 */
export function packed(all){
 const bytes=new Uint8Array(2*all.length)
 all.forEach((r,n)=>{const whole=round(r*choices.unit);bytes[2*n]=whole&255;bytes[2*n+1]=whole>>8})
 return Buffer.from(bytes).toString('base64')
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 createRequire(import.meta.url)('../../skin.cjs')
 const all=radii(globalThis.LocLabSkin),text=packed(all).replace(/.{1,160}/g,line=>` '${line}',\n`),{steps,unit}=choices
 writeFileSync(new URL('../head-radii.js',import.meta.url),`// Made by lab/scalp/check/head-radii.mjs from the distance volume of mint.glb. Do not edit by hand.

/** Distance of the skin from the middle of the head, for the whole head without its ears.
 * @returns {object} {steps: steps over half a turn, unit: parts of a millimetre, text: two bytes per place, low one first; row by row, u from -90 to 90 degrees in every row, v from -180 to 180} [none]
 * @equation first place where the head ends along the ray from (0, 8, 53); a thin plate under the ears
 * @source lab/scalp/check/head-radii.mjs, which says how
 * @limits see limits of regions.js: region-beyond-map
 */
export const headRadii={steps:${steps},unit:${unit},text:[
${text}].join('')}
`)
 console.log(all.length,'radii, from',all.toSorted()[0].toFixed(1),'to',all.toSorted().at(-1).toFixed(1),'mm')
}
