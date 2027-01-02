// GLSL shared by the skin and by the hair roots, so both move with the same
// numbers. Text only: no THREE, no DOM. The page puts these strings into a
// WebGL 2 shader. A plain JavaScript copy of the movement function is here
// too, so a test can check the maths without a graphics card.
import {beside,movementAt,spotOn,towards} from './chart.js'
const {atan2,hypot,sqrt}=Math

/** Every simplification in the shared shader functions.
 * @returns {object[]} one entry per simplification [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'root-over-skin',where:'rootPlace',what:'A root hair that the moving loc would push into the skin is lifted to 0.05 mm over it, or to its own height at rest if that is less. Heights are taken along the line from the middle of the head. The skin under a hair is looked for four times.',
  why:'Hair does not go through skin, and a million points cannot be solved one by one.',effect:'Such hairs lie flat on the skin. On the steepest parts of the head 0.05 mm is 0.04 mm.',evidence:'derived'},
 {id:'normal-guard',where:'scalpBent, scalpBentAt',what:'The bent normal is only computed where the skin faces outward from the head centre by more than 0.15 (cosine).',
  why:'Inside the ears and nostrils one direction from the middle of the head meets the skin several times.',effect:'Those folds keep their rest normal.',evidence:'assumption'}
]

/** Names of the uniforms that carry the scalp movement, for both shaders.
 * @returns {string[]} uniform names [none]
 * @equation none, bookkeeping
 * @source INTERFACE.md, agreed with the interface work
 * @limits renaming one breaks the hair shader of the page
 */
export const shiftUniforms=['uScalpField0','uScalpField1','uScalpHalf','uScalpFrame']

/** GLSL: from a point on the head to scalp coordinates and back to directions.
 * @returns {string} GLSL text [none]
 * @equation u = atan(x, |yz|), v = atan(y, z) about the centre (0, 8, 53) mm
 * @source inverse of surface(x, a) in lab/grid.js
 * @limits the point must be on the unscaled head (width and depth factors removed)
 */
export const scalpCoordinates=/* glsl */`
const vec3 SCALP_CENTRE=vec3(0.,8.,53.);
/** Scalp coordinates of a point on the unscaled head.
 * @param {vec3} p - place [mm]
 * @returns {vec2} u and v [rad]
 * @equation u = atan(x, |yz|), v = atan(y, z) about the centre
 * @source inverse of surface(x, a) in lab/grid.js
 * @limits undefined at the centre itself
 */
vec2 scalpUV(vec3 p){
 vec3 q=p-SCALP_CENTRE;
 return vec2(atan(q.x,length(q.yz)),atan(q.y,q.z));
}
`

/** GLSL: how far the skin has moved at a place of the head, and how it is bent there.
 * @returns {string} GLSL text with scalpSpot, scalpLevel, scalpRadius, scalpFieldOf, scalpField, scalpShiftAbout, scalpShift, scalpBeside, scalpBent and scalpTurn [none]
 * @equation see chart.js: D = mix(whole head, fine grid, inside); normal = (Pa + Da) x (Pb + Db) for two directions a and b along the skin
 * @source PLAN section 5 (grids: xyz movement in mm, w strain)
 * @limits see limits: normal-guard, and in chart.js: chart-rim, chart-blend, chart-linear
 */
export const scalpMovement=/* glsl */`
uniform highp sampler2D uScalpField0; // the whole head, on a flat map round the crown
uniform highp sampler2D uScalpField1; // the fine grid round the place that a hand pulls
uniform vec2 uScalpHalf; // half the width of both maps. 0 means no movement.
uniform mat3 uScalpFrame; // turns a direction so that the middle of the fine map looks up
/** Place of a direction on a map.
 * @param {vec3} e - unit vector from the middle of the unscaled head, turned so that the middle of the map looks up [none]
 * @param {float} wide - half the width of the map, 0 when it is not there [none]
 * @param {ivec2} size - places along each side [count]
 * @returns {vec3} place in cells, and the share with which the map counts there, 0 beside it [none]
 * @equation e.xy sqrt(2 / (1 + e.z)), Lambert's equal-area map; the share runs from 0 to 1 over the two outermost cells
 * @source function mix in chart.js
 * @limits see limits in chart.js: chart-rim, chart-blend
 */
vec3 scalpSpot(vec3 e,float wide,ivec2 size){
 if(wide<=0.||e.z<-.99)return vec3(0.);
 float last=float(size.x-1);
 vec2 grid=(e.xy*sqrt(2./(1.+e.z))/wide+1.)*.5*last,edge=min(grid,last-grid);
 return vec3(grid,smoothstep(0.,2.,min(edge.x,edge.y)));
}
/** Reads one movement grid between its points.
 * @param {sampler2D} field - grid as a texture [mm]
 * @param {vec2} grid - place in cells [none]
 * @returns {vec4} movement [mm] and strain [none]
 * @equation straight-line mix of the four nearest points
 * @source PLAN section 5
 * @limits see limits in chart.js: chart-linear
 */
vec4 scalpLevel(highp sampler2D field,vec2 grid){
 ivec2 low=min(ivec2(grid),textureSize(field,0)-2);
 vec2 part=grid-vec2(low);
 vec4 a=mix(texelFetch(field,low,0),texelFetch(field,low+ivec2(1,0),0),part.x);
 vec4 b=mix(texelFetch(field,low+ivec2(0,1),0),texelFetch(field,low+ivec2(1,1),0),part.x);
 return mix(a,b,part.y);
}
/** Movement and strain of the skin in a direction.
 * @param {vec3} e - unit vector from the middle of the unscaled head [none]
 * @returns {vec4} movement [mm] and strain [none]
 * @equation fine grid over that of the whole head; only the fine one knows a strain
 * @source movementAt in chart.js, number for number
 * @limits see limits in chart.js: chart-rim, chart-blend
 */
vec4 scalpFieldOf(vec3 e){
 vec4 moved=vec4(0.);
 vec3 spot=scalpSpot(e,uScalpHalf.x,textureSize(uScalpField0,0));
 if(spot.z>0.){moved=spot.z*scalpLevel(uScalpField0,spot.xy);moved.w=0.;}
 spot=scalpSpot(uScalpFrame*e,uScalpHalf.y,textureSize(uScalpField1,0));
 if(spot.z>0.)moved=mix(moved,scalpLevel(uScalpField1,spot.xy),spot.z);
 return moved;
}
/** Movement and strain of the skin at a scalp place.
 * @param {vec2} uv - scalp place, u and v [rad]
 * @returns {vec4} movement [mm] and strain [none]
 * @equation scalpFieldOf in the direction (sin u, sin v cos u, cos v cos u)
 * @source surface(x, a) in lab/grid.js
 * @limits as scalpFieldOf
 */
vec4 scalpField(vec2 uv){return scalpFieldOf(vec3(sin(uv.x),sin(uv.y)*cos(uv.x),cos(uv.y)*cos(uv.x)));}
/** Movement of the skin at a scalp place.
 * @param {vec2} uv - scalp place, u and v [rad]
 * @returns {vec3} movement [mm]
 * @equation first three numbers of scalpField
 * @source PLAN section 5
 * @limits as scalpFieldOf
 */
vec3 scalpShift(vec2 uv){return scalpField(uv).xyz;}
/** Movement of the skin under or over a place.
 * @param {vec3} p - place on the unscaled head [mm]
 * @returns {vec3} movement [mm]
 * @equation first three numbers of scalpFieldOf along the line from the middle of the head through p
 * @source PLAN section 5
 * @limits as scalpFieldOf
 */
vec3 scalpShiftAbout(vec3 p){return scalpFieldOf(normalize(p-SCALP_CENTRE)).xyz;}
/** Distance of the resting skin from the middle of the head.
 * @param {vec3} e - unit vector from the middle of the unscaled head [none]
 * @returns {float} distance [mm]; 0 when nothing moves, and beyond the map
 * @equation fourth number of the grid of the whole head
 * @source radiusAt in chart.js
 * @limits see limits in chart.js: chart-rim, chart-linear
 */
float scalpRadius(vec3 e){
 vec3 spot=scalpSpot(e,uScalpHalf.x,textureSize(uScalpField0,0));
 return spot.z>0.?scalpLevel(uScalpField0,spot.xy).w:0.;
}
/** Two directions along the head, square to a third one and to each other.
 * @param {vec3} e - unit vector from the middle of the head [none]
 * @returns {mat2x3} both as unit vectors: near the crown to the side and to the back [none]
 * @equation the shortest turn that takes the upward axis to e, used on the two other axes
 * @source beside in chart.js, number for number
 * @limits none on the head: only straight down it has no answer
 */
mat2x3 scalpBeside(vec3 e){
 vec3 s=vec3(e.xy,e.z+1.)/max(1e-3,1.+e.z);
 return mat2x3(vec3(1.,0.,0.)-e.x*s,vec3(0.,1.,0.)-e.y*s);
}
// Outward normal of the moved skin. n and the answer are in millimetre space,
// p is on the unscaled head, toMm holds the head width and depth factors.
/** Outward normal of the moved skin.
 * @param {vec3} n - rest normal in millimetre space [none]
 * @param {vec3} p - rest place on the unscaled head [mm]
 * @param {vec3} toMm - width, depth and height factors of the head [none]
 * @returns {vec3} unit normal [none]
 * @equation (Pa + Da) x (Pb + Db), changes of place and movement when the direction turns by 1 rad towards a and b
 * @source derived from p = c + r(e) e, with the change of r taken from the rest normal
 * @limits see limits: normal-guard; in chart.js: chart-linear
 */
vec3 scalpBent(vec3 n,vec3 p,vec3 toMm){
 if(uScalpHalf.x<=0.&&uScalpHalf.y<=0.)return n;
 vec3 q=p-SCALP_CENTRE,flat3=normalize(n*toMm);
 float r=length(q);
 vec3 e=q/r;
 float facing=dot(flat3,e);
 if(facing<.15)return n;
 bool fine=scalpSpot(uScalpFrame*e,uScalpHalf.y,textureSize(uScalpField1,0)).z>0.;
 float cell=fine?2.*uScalpHalf.y/float(textureSize(uScalpField1,0).x-1):2.*uScalpHalf.x/float(textureSize(uScalpField0,0).x-1);
 mat2x3 way=scalpBeside(e);
 vec3 da=(scalpFieldOf(normalize(e+cell*way[0])).xyz-scalpFieldOf(normalize(e-cell*way[0])).xyz)/(2.*cell);
 vec3 db=(scalpFieldOf(normalize(e+cell*way[1])).xyz-scalpFieldOf(normalize(e-cell*way[1])).xyz)/(2.*cell);
 if(dot(da,da)+dot(db,db)<1e-8)return n;
 vec3 pa=r*(way[0]-e*dot(flat3,way[0])/facing)*toMm+da;
 vec3 pb=r*(way[1]-e*dot(flat3,way[1])/facing)*toMm+db;
 return normalize(cross(pa,pb));
}
// Turn a direction with the skin: the shortest rotation from n0 to n1.
/** Turns a direction with the skin.
 * @param {vec3} v - direction at rest [none]
 * @param {vec3} n0 - rest normal [none]
 * @param {vec3} n1 - normal of the moved skin [none]
 * @returns {vec3} turned direction [none]
 * @equation shortest rotation from n0 to n1
 * @source standard rotation formula
 * @limits turns round the hair of the normal itself are not known
 */
vec3 scalpTurn(vec3 v,vec3 n0,vec3 n1){
 float c=dot(n0,n1);
 if(c<-.999)return -v;
 vec3 s=n0+n1;
 return v-s*(dot(s,v)/(1.+c))+n1*(2.*dot(n0,v));
}
`

/** GLSL: where a point of a root hair is on skin that has moved.
 * @returns {string} GLSL text with scalpPlain, scalpHeight and rootPlace [none]
 * @equation p' = (1 - k) (p + D(p)) + k q, then not below the skin; k = share of the loc
 * @source the same law as `movement` in drawn.js, a test compares both
 * @limits see limits: root-over-skin
 */
export const rootMovement=/* glsl */`
uniform vec2 uUnitToMm; // width and depth factors of the head
/** Takes the width and depth factors of the head out of a place.
 * @param {vec3} p - place in head axes [mm]
 * @returns {vec3} the same place on the unscaled head [mm]
 * @equation x / width, 8 + (y - 8) / depth
 * @source viewer.ts, the head is scaled about (0, 8)
 * @limits none
 */
vec3 scalpPlain(vec3 p){return vec3(p.x/uUnitToMm.x,8.+(p.y-8.)/uUnitToMm.y,p.z);}
/** Height of a point over the resting skin, along the line from the middle of the head.
 * @param {vec3} p - place in head axes [mm]
 * @param {vec3} up - receives the direction of that line [none]
 * @returns {float} height, negative inside the head [mm]
 * @equation |p - c| - R, R the distance of the resting skin from the middle on the unscaled head, seen in the direction of p
 * @source geometry
 * @limits see limits: root-over-skin
 */
float scalpHeight(vec3 p,out vec3 up){
 vec3 q=p-SCALP_CENTRE;
 float far=length(q);
 up=q/far;
 return far-scalpRadius(normalize(scalpPlain(p)-SCALP_CENTRE));
}
/** Place of a point of a root hair now.
 * @param {vec3} p - where the loc alone would carry it [mm]
 * @param {vec3} rest - where it was when the hair was made [mm]
 * @param {float} at - place on the guide, counted in joints [none]
 * @param {float} share - how much it follows the loc, 0 skin to 1 loc [none]
 * @returns {vec3} place [mm]
 * @equation (1 - share) (rest + D(rest)) + share p, lifted to at least min(height at rest, 0.05 mm) over the moved skin
 * @source movement in drawn.js
 * @limits see limits: root-over-skin; beyond 6 joints from the pore the skin is not looked at
 */
vec3 rootPlace(vec3 p,vec3 rest,float at,float share){
 bool still=uScalpHalf.x<=0.;
 if(share<1.)p=mix(still?rest:rest+scalpShiftAbout(scalpPlain(rest)),p,share);
 if(still||at>6.)return p;
 vec3 up,d=scalpShiftAbout(scalpPlain(p));
 for(int look=0;look<3;look++)d=scalpShiftAbout(scalpPlain(p-d));
 float low=min(scalpHeight(rest,up),.05),high=scalpHeight(p-d,up);
 return high<low?p+(low-high)*up:p;
}
`

/** GLSL: is this place inside the opening of the cutaway? Skin and hairs there are hidden.
 * @returns {string} GLSL text with scalpOpened(uv) [none]
 * @equation (a, b) = M (uv - centre); opened when |a| < half width and -depth < b < 0
 * @source the same straight map as cutFrame in geometry.js, so skin edge and cut face meet
 * @limits one opening at a time
 */
export const scalpOpening=/* glsl */`
uniform vec4 uCutMatrix;  // millimetres along and across the cut per radian of u and v
uniform vec4 uCutPlace;   // u, v of the middle, half width, length of the opening. Half width 0 = closed.
/** Place on the cut.
 * @param {vec2} uv - scalp place, u and v [rad]
 * @returns {vec2} along and across the cut [mm]
 * @equation M (uv - centre)
 * @source cutFrame in geometry.js
 * @limits see limits of geometry.js: cut-flat-map
 */
vec2 scalpCutPlace(vec2 uv){
 vec2 d=uv-uCutPlace.xy;
 return vec2(dot(uCutMatrix.xy,d),dot(uCutMatrix.zw,d));
}
/** Tells whether the skin is cut away here.
 * @param {vec2} uv - scalp place, u and v [rad]
 * @returns {bool} true inside the opening
 * @equation |a| < half width and -length < b < 0
 * @source cutaway in geometry.js
 * @limits one opening at a time
 */
bool scalpOpened(vec2 uv){
 if(uCutPlace.z<=0.)return false;
 vec2 at=scalpCutPlace(uv);
 return abs(at.x)<uCutPlace.z&&at.y<0.&&at.y>-uCutPlace.w;
}
`

/** GLSL: repeatable random numbers and smooth noise from whole-number hashing.
 * @returns {string} GLSL text with hash and noise functions [none]
 * @equation PCG integer hash; trilinear value noise with a cubic fade
 * @source assumption, a pattern generator only
 * @limits random look, no measured spectrum behind it
 */
export const noiseFunctions=/* glsl */`
/** Mixes three whole numbers into three random ones.
 * @param {uvec3} v - any numbers [none]
 * @returns {uvec3} random whole numbers [none]
 * @equation PCG 3D hash
 * @source Jarzynski and Olano 2020, Hash Functions for GPU Rendering
 * @limits none
 */
uvec3 hash3u(uvec3 v){
 v=v*1664525u+1013904223u;
 v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;
 v^=v>>16u;
 v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;
 return v;
}
/** Three random numbers for a cell in space.
 * @param {vec3} cell - whole-number place [none]
 * @returns {vec3} 0 to 1 [none]
 * @equation hash3u / 2^32
 * @source see hash3u
 * @limits none
 */
vec3 hash33(vec3 cell){return vec3(hash3u(uvec3(ivec3(cell)+32768)))*(1./4294967295.);}
/** Three random numbers for a cell on a plane.
 * @param {vec2} cell - whole-number place [none]
 * @param {float} layer - number of the pattern [none]
 * @returns {vec3} 0 to 1 [none]
 * @equation see hash33
 * @source see hash3u
 * @limits none
 */
vec3 hash32(vec2 cell,float layer){return hash33(vec3(cell,layer));}
/** Smooth random values in space.
 * @param {vec3} p - place in cells [none]
 * @returns {float} 0 to 1 [none]
 * @equation cubic fade between eight random corners
 * @source assumption, a pattern generator only
 * @limits no measured spectrum behind it
 */
float valueNoise(vec3 p){
 vec3 i=floor(p),f=p-i;
 f=f*f*(3.-2.*f);
 vec4 a=vec4(hash33(i).x,hash33(i+vec3(1.,0.,0.)).x,hash33(i+vec3(0.,1.,0.)).x,hash33(i+vec3(1.,1.,0.)).x);
 i.z+=1.;
 vec4 b=vec4(hash33(i).x,hash33(i+vec3(1.,0.,0.)).x,hash33(i+vec3(0.,1.,0.)).x,hash33(i+vec3(1.,1.,0.)).x);
 a=mix(a,b,f.z);
 return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
}
/** Smooth random values on a plane.
 * @param {vec2} p - place in cells [none]
 * @param {float} layer - number of the pattern [none]
 * @returns {float} 0 to 1 [none]
 * @equation cubic fade between four random corners
 * @source assumption, a pattern generator only
 * @limits no measured spectrum behind it
 */
float valueNoise2(vec2 p,float layer){
 vec2 i=floor(p),f=p-i;
 f=f*f*(3.-2.*f);
 float a=hash32(i,layer).x,b=hash32(i+vec2(1.,0.),layer).x;
 float c=hash32(i+vec2(0.,1.),layer).x,d=hash32(i+vec2(1.,1.),layer).x;
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
// Cells round random points. x = distance to the nearest point, y = distance
// to the border with the next cell, zw = random numbers of the cell.
/** Cells round random points.
 * @param {vec2} p - place in cells [none]
 * @param {float} layer - number of the pattern [none]
 * @param {float} jitter - 0 even to 1 random [none]
 * @returns {vec4} distance to the point, distance to the border, two random numbers of the cell [none]
 * @equation Worley noise with exact border distance
 * @source assumption, a pattern generator only
 * @limits searches the 9 and 25 cells around
 */
vec4 cellNoise(vec2 p,float layer,float jitter){
 vec2 base=floor(p),part=p-base,best=vec2(0.),bestCell=vec2(0.);
 float first=1e9;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 c=vec2(x,y),at=c+.5+(hash32(base+c,layer).xy-.5)*jitter-part;
  float d=dot(at,at);
  if(d<first){first=d;best=at;bestCell=c;}
 }
 float border=1e9;
 for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
  vec2 c=bestCell+vec2(x,y),at=c+.5+(hash32(base+c,layer).xy-.5)*jitter-part,gap=at-best;
  if(dot(gap,gap)>1e-5)border=min(border,dot(.5*(best+at),normalize(gap)));
 }
 return vec4(sqrt(first),border,hash32(base+bestCell,layer+17.).xy);
}
`

/** JavaScript copy of scalpUV: scalp coordinates of a point on the unscaled head.
 * @param {number} x - side [mm]
 * @param {number} y - front to back [mm]
 * @param {number} z - up [mm]
 * @returns {number[]} u and v [rad]
 * @equation u = atan(x, |yz|), v = atan(y, z) about (0, 8, 53)
 * @source inverse of surface(x, a) in lab/grid.js
 * @limits undefined at the centre itself
 */
export function scalpUV(x,y,z){
 return [atan2(x,hypot(y-8,z-53)),atan2(y-8,z-53)]
}

/** JavaScript copy of scalpField: movement and strain at a scalp point.
 * @param {(object|null)[]} levels - the grid of the whole head and the fine one, see chart.js, null for one that is not there [mm]
 * @param {number} u - side angle [rad]
 * @param {number} v - front to back angle [rad]
 * @param {number[]} out - receives x, y, z movement [mm] and strain [none]
 * @returns {number[]} the same array [mm]
 * @equation same as the GLSL
 * @source PLAN section 5
 * @limits same as the GLSL, see limits in chart.js
 */
export const scalpShiftAt=(levels,u,v,out=[0,0,0,0])=>movementAt(levels,...towards(u,v),out)

/** JavaScript copy of scalpBent: outward normal of the moved skin.
 * @param {(object|null)[]} levels - movement grids as for `scalpShiftAt` [mm]
 * @param {number[]} n - rest normal in millimetre space [none]
 * @param {number[]} p - rest point on the unscaled head [mm]
 * @param {number[]} toMm - head width, depth and height factors [none]
 * @returns {number[]} unit normal of the moved skin [none]
 * @equation (Pa + Da) x (Pb + Db), with P = C + r(e) e and the change of r from the rest normal
 * @source derived, see the GLSL
 * @limits returns the rest normal where the skin faces away from the head centre
 */
export function scalpBentAt(levels,n,p,toMm=[1,1,1]){
 const fine=levels[1],wide=levels[0]
 if(!fine&&!wide)return n
 const q=[p[0],p[1]-8,p[2]-53],r=hypot(...q),e=q.map(x=>x/r)
 let flat3=n.map((x,k)=>x*toMm[k]);const size=hypot(...flat3);flat3=flat3.map(x=>x/size)
/** Scalar product of two vectors.
 * @param {number[]} a - first vector [mm]
 * @param {number[]} b - second vector [none]
 * @returns {number} product [mm]
 * @equation a . b
 * @source none, geometry
 * @limits none
 */
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const facing=dot(flat3,e)
 if(facing<.15)return n
 const within=fine&&spotOn(fine.frame,...e,[0,0]).every(x=>Math.abs(x)<fine.half),grid=within||!wide?fine:wide,cell=2*grid.half/(grid.n-1),sides=[]
 for(const way of beside(e)){
  const a=movementAt(levels,e[0]+cell*way[0],e[1]+cell*way[1],e[2]+cell*way[2],[0,0,0,0]),b=movementAt(levels,e[0]-cell*way[0],e[1]-cell*way[1],e[2]-cell*way[2],[0,0,0,0]),f=dot(flat3,way)/facing
  sides.push(way.map((x,k)=>r*(x-e[k]*f)*toMm[k]+(a[k]-b[k])/(2*cell)))
 }
 const [a,b]=sides,c=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],length=sqrt(dot(c,c))
 return c.map(x=>x/length)
}
