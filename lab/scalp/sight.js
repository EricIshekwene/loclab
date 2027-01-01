// What each point of the head sees of its surroundings past the head itself. Without it the
// light of the room shines through the head: the skin under the jaw mirrors a sky that the neck
// hides, and a pale line runs along the jaw and down the nose. The result is a smooth rule for
// every point, small enough to travel with the mesh: a number for each direction, and one for
// even light from everywhere. No picture library in here.
const {PI,abs,ceil,cos,floor,hypot,max,min,round,sin,sqrt}=Math

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'sight-smooth',where:'sightOf',what:'What a point sees is stored as a smooth function of the direction with nine numbers.',why:'It has to be small, and the lights it is used for are large and soft.',effect:'The edge between seen and hidden is about 45 degrees wide. The sharp shadow of the main lights comes from shadow pictures, not from here.',evidence:'derived'},
 {id:'sight-grid',where:'sightOf',what:'The head is looked at from 160 sides with a raster of 1.6 mm. A surface hides a point only when it is at least 1.5 mm in front of it.',why:'It has to be ready within about a second.',effect:'The line between the lips and other folds narrower than about 2 mm keep a little more light than they should.',evidence:'derived'},
 {id:'sight-plain',where:'sightOf',what:'It is worked out for the head as it comes, without hair and without its stretching to another width or depth.',why:'Hair moves, and width and depth change the head by a few percent.',effect:'Shade from hair is added elsewhere.',evidence:'derived'}
]

/** Directions that are spread evenly over a sphere.
 * @param {number} count - how many [none]
 * @returns {number[][]} unit vectors [none]
 * @equation z_i = 1 - (2 i + 1) / count, angle_i = i x pi (3 - sqrt 5)
 * @source Fibonacci sphere, for example Gonzalez 2010, Math Geosci 42:49-64
 * @limits none
 */
export function directionsOn(count){
 return Array.from({length:count},(_,i)=>{const z=1-(2*i+1)/count,r=sqrt(1-z*z),a=i*PI*(3-sqrt(5));return [r*cos(a),r*sin(a),z]})
}

/** The nine functions of a direction that the result is made of.
 * @param {number} x - direction to the side [none]
 * @param {number} y - direction to the back [none]
 * @param {number} z - direction up [none]
 * @returns {number[]} 1, x, y, z, xy, yz, zx, x^2 - y^2, 3 z^2 - 1 [none]
 * @equation spherical harmonics up to the second order, without their factors
 * @source Ramamoorthi and Hanrahan 2001, An efficient representation for irradiance environment maps, SIGGRAPH
 * @limits none
 */
export const parts=(x,y,z)=>[1,x,y,z,x*y,y*z,z*x,x*x-y*y,3*z*z-1]

/** How much of a direction a point sees.
 * @param {ArrayLike<number>} c - nine numbers of the point, see `sightOf` [none]
 * @param {number[]} d - unit vector [none]
 * @returns {number} 0 hidden to 1 free [share]
 * @equation sum of c_i x parts_i(d), kept between 0 and 1
 * @source `sightOf`
 * @limits sight-smooth; only for directions in front of the surface
 */
export const sees=(c,d)=>{const p=parts(...d);let sum=0;for(let i=0;i<9;i++)sum+=c[i]*p[i];return min(1,max(0,sum))} // not a limit: a share is between 0 and 1

/** Looks at a closed surface from one side and notes for every spot of a raster how far out the surface reaches there.
 * @param {ArrayLike<number>} position - points, three numbers each [mm]
 * @param {ArrayLike<number>} index - corners of the triangles, three numbers each [none]
 * @param {number[]} d - unit vector towards the viewer [none]
 * @param {number} cell - width of a spot [mm]
 * @returns {object} {far: height of the surface along d per spot [mm], across, up: the two directions of the raster [none], low: its corner [mm], wide, tall: spots}
 * @equation height = x . d, the highest one of all triangles that cover the middle of the spot
 * @source geometry
 * @limits none
 */
export function seenFrom(position,index,d,cell){
 const steep=abs(d[2])>.9?[1,0,0]:[0,0,1] // not a limit: any direction that is not along the view will do
 /** Vector that stands across two others.
  * @param {number[]} a - vector [none]
  * @param {number[]} b - vector [none]
  * @returns {number[]} a x b [none]
  * @equation definition
  * @source geometry
  * @limits none
  */
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
 /** Vector of length 1 in the same direction.
  * @param {number[]} a - vector, not zero [none]
  * @returns {number[]} a / |a| [none]
  * @equation definition
  * @source geometry
  * @limits none
  */
 const unit=a=>{const l=hypot(...a);return a.map(x=>x/l)}
 const across=unit(cross(steep,d)),up=cross(d,across),points=position.length/3,flat=new Float32Array(3*points),low=[Infinity,Infinity],high=[-Infinity,-Infinity]
 for(let i=0;i<points;i++){
  const x=position[3*i],y=position[3*i+1],z=position[3*i+2],a=x*across[0]+y*across[1]+z*across[2],b=x*up[0]+y*up[1]+z*up[2]
  flat[3*i]=a;flat[3*i+1]=b;flat[3*i+2]=x*d[0]+y*d[1]+z*d[2]
  if(a<low[0])low[0]=a;if(b<low[1])low[1]=b;if(a>high[0])high[0]=a;if(b>high[1])high[1]=b // not a limit: the frame that holds all points
 }
 low[0]-=2*cell;low[1]-=2*cell
 const wide=ceil((high[0]-low[0])/cell)+3,tall=ceil((high[1]-low[1])/cell)+3,far=new Float32Array(wide*tall).fill(-1e9)
 for(let t=0;t<index.length;t+=3){
  const i=3*index[t],j=3*index[t+1],k=3*index[t+2],ax=(flat[i]-low[0])/cell,ay=(flat[i+1]-low[1])/cell,bx=(flat[j]-low[0])/cell,by=(flat[j+1]-low[1])/cell,cx=(flat[k]-low[0])/cell,cy=(flat[k+1]-low[1])/cell,area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
  if(area===0)continue
  const left=ceil(min(ax,bx,cx)),right=floor(max(ax,bx,cx)),down=ceil(min(ay,by,cy)),top=floor(max(ay,by,cy)) // not a limit: the spots that a triangle can cover
  for(let y=down;y<=top;y++)for(let x=left;x<=right;x++){
   const u=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/area,v=((bx-ax)*(y-ay)-(by-ay)*(x-ax))/area
   if(u<-1e-6||v<-1e-6||u+v>1+1e-6)continue // not a limit: this spot lies outside the triangle
   const h=flat[i+2]+u*(flat[j+2]-flat[i+2])+v*(flat[k+2]-flat[i+2]),at=y*wide+x
   if(h>far[at])far[at]=h // not a limit: the outermost surface counts
  }
 }
 return {far,across,up,low,wide,tall}
}

/** Solves a small symmetric set of equations.
 * @param {Float64Array} m - matrix, n x n, changed [none]
 * @param {Float64Array} b - right side, changed into the result [none]
 * @param {number} n - how many [none]
 * @returns {Float64Array} b [none]
 * @equation Cholesky, m = L L^T
 * @source standard
 * @limits the matrix must be positive definite
 */
function solve(m,b,n){
 for(let i=0;i<n;i++){
  for(let j=0;j<=i;j++){let s=m[n*i+j];for(let k=0;k<j;k++)s-=m[n*i+k]*m[n*j+k];m[n*i+j]=i===j?sqrt(s):s/m[n*j+j]}
  let s=b[i];for(let k=0;k<i;k++)s-=m[n*i+k]*b[k];b[i]=s/m[n*i+i]
 }
 for(let i=n-1;i>=0;i--){let s=b[i];for(let k=i+1;k<n;k++)s-=m[n*k+i]*b[k];b[i]=s/m[n*i+i]}
 return b
}

/** What every point of a surface sees past the surface itself.
 * @param {object} mesh - the surface
 * @param {ArrayLike<number>} mesh.position - points, three numbers each [mm]
 * @param {ArrayLike<number>} mesh.normal - normals, three numbers per point [none]
 * @param {ArrayLike<number>} mesh.index - corners of the triangles, three numbers each [none]
 * @param {object} [how] - how closely it is looked at
 * @param {number} [how.sides=160] - number of directions [none]
 * @param {number} [how.cell=1.6] - width of a spot of the raster [mm]
 * @param {number} [how.gap=1.5] - how far in front something must be to hide a point [mm]
 * @returns {Float32Array} ten numbers per point: nine for `sees`, and the share of even light that arrives [none]
 * @equation the nine numbers make sum of w (seen - sum c_i parts_i)^2 smallest over all directions in front of the surface, w = cosine to the normal; share = sum w seen / sum w
 * @source least squares; share is the usual ambient occlusion with cosine weights
 * @limits sight-smooth, sight-grid, sight-plain
 */
export function sightOf({position,normal,index},{sides=160,cell=1.6,gap=1.5}={}){
 const points=position.length/3,n=9,list=directionsOn(sides),out=new Float32Array(10*points),seen=new Uint8Array(points*sides)
 for(let s=0;s<sides;s++){
  const d=list[s],{far,across,up,low,wide}=seenFrom(position,index,d,cell)
  for(let i=0;i<points;i++){
   const nx=normal[3*i],ny=normal[3*i+1],nz=normal[3*i+2],facing=nx*d[0]+ny*d[1]+nz*d[2]
   if(facing<=0)continue
   // The point stands a little above the skin, so that the skin round it does not count.
   const x=position[3*i]+nx*gap*.5,y=position[3*i+1]+ny*gap*.5,z=position[3*i+2]+nz*gap*.5,a=(x*across[0]+y*across[1]+z*across[2]-low[0])/cell,b=(x*up[0]+y*up[1]+z*up[2]-low[1])/cell
   const h=x*d[0]+y*d[1]+z*d[2]+gap*.5+cell*min(3,.7*sqrt(1-min(1,facing*facing))/facing),p=floor(a),q=floor(b),fa=a-p,fb=b-q,at=q*wide+p // not a limit: a raster this coarse sees a slanted surface in steps, and the cosine of two unit vectors is at most 1
   const free=(far[at]>h?0:(1-fa)*(1-fb))+(far[at+1]>h?0:fa*(1-fb))+(far[at+wide]>h?0:(1-fa)*fb)+(far[at+wide+1]>h?0:fa*fb)
   seen[i*sides+s]=round(255*free)
  }
 }
 const basis=list.map(d=>parts(...d)),m=new Float64Array(n*n),b=new Float64Array(n)
 for(let i=0;i<points;i++){
  m.fill(0);b.fill(0)
  let light=0,all=0
  for(let s=0;s<sides;s++){
   const d=list[s],w=normal[3*i]*d[0]+normal[3*i+1]*d[1]+normal[3*i+2]*d[2]
   if(w<=0)continue
   const v=seen[i*sides+s]/255,p=basis[s];light+=w*v;all+=w
   for(let j=0;j<n;j++){b[j]+=w*v*p[j];for(let k=0;k<=j;k++)m[n*j+k]+=w*p[j]*p[k]}
  }
  // A small price on every change with the direction keeps the function calm at its edge.
  for(let j=1;j<n;j++)m[n*j+j]+=.004*all
  solve(m,b,n)
  for(let j=0;j<n;j++)out[10*i+j]=b[j]
  out[10*i+9]=all?light/all:1
 }
 return out
}

/** The same in one byte per number, as it travels with the mesh.
 * @param {Float32Array} sight - result of `sightOf` [none]
 * @returns {Int8Array} twelve bytes per point: nine numbers x 127 / 2, the share x 127, two spare [none]
 * @equation byte = round(127 x value / 2), the share round(127 x value)
 * @source this file
 * @limits numbers beyond 2 are cut, steps are 0.016
 */
export function packSight(sight){
 const points=sight.length/10,out=new Int8Array(12*points)
 /** One number as a byte.
  * @param {number} x - number [none]
  * @returns {number} whole number from -127 to 127 [none]
  * @equation round(127 x), x kept between -1 and 1
  * @source this file
  * @limits see `packSight`
  */
 const cut=x=>round(127*max(-1,min(1,x))) // not a limit: one byte holds -1 to 1; the test counts how many numbers are beyond it
 for(let i=0;i<points;i++){for(let j=0;j<9;j++)out[12*i+j]=cut(sight[10*i+j]/2);out[12*i+9]=cut(sight[10*i+9])}
 return out
}

/** The same rule for the graphics card. The three attributes hold the bytes of `packSight`.
 * @returns {string} GLSL: float roomSeen(vec3 direction), float roomLight() [none]
 * @equation as `sees`
 * @source `sees`, `packSight`
 * @limits the direction is a unit vector in the axes of the head
 */
export const sightShader=/* glsl */`
attribute vec4 sightA, sightB, sightC;
/** How much of a direction this point of the head sees past the head itself.
 * @param {vec3} d - unit vector in the axes of the head [none]
 * @returns {float} 0 hidden to 1 free [none]
 * @equation as sees in sight.js; the factor 2 undoes the packing
 * @source sees, packSight
 * @limits see limits: sight-smooth
 */
float roomSeen(vec3 d) {
  return clamp(2. * (sightA.x + dot(sightA.yzw, d) + dot(sightB, vec4(d.x * d.y, d.y * d.z, d.z * d.x, d.x * d.x - d.y * d.y)) + sightC.x * (3. * d.z * d.z - 1.)), 0., 1.);
}
/** Share of even light from everywhere that arrives at this point.
 * @returns {float} 0 dark to 1 free [none]
 * @equation tenth number of sightOf
 * @source sightOf, packSight
 * @limits see limits: sight-plain
 */
float roomLight() { return clamp(sightC.y, 0., 1.); }
`
