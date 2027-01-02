// The face of a loc that was cut through: where it lies in the drawn body, and the ends of the hairs on it. A loc can
// end at a cut because a hand cut it, or only in the picture, where it would hang in front of a window in the scalp.
// The body of every drawing is a row of rings, see `lightCore` and `fullCore` in lab/section.js and `tube` in
// lab/hair/drawing.js. Each ring has as many points, lies square to the loc and carries its joint as fourth number.
import {uniform} from '../cycles.js'
import {widest} from '../strands.js'
import {jointOf} from './gaps.js'
const {PI,abs,atan2,ceil,cos,hypot,max,min,round,sin,sqrt}=Math

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'face-flat',where:'faceAt, cutFace',what:'A cut goes straight through a loc, square to its middle line. The face is flat, no hair stands out of it and none is pressed together.',
  why:'Photos of cut locs show flat ends that hold together. Nobody measured how far scissors press a loc, or how far single hairs spring back.',effect:'A real face is a little rounder and rougher.',evidence:'assumption'},
 {id:'face-chance',where:'endsByChance',what:'The closed inside of an older loc has no hairs of its own. The ends on its face are drawn by chance, one in every field of a net, so that together they cover the share of the face that is hair.',
  why:'Only its surface and its root hairs are followed one by one.',effect:'Number, size and share of the ends fit. Their places are not those of certain hairs. Locs that are made of their own hairs show the real ones.',evidence:'derived'},
 {id:'face-askew',where:'endsByChance, endsOfHairs',what:'A hair that crosses a cut askew has a long end. By chance the lean goes up to 60 degrees, for followed hairs up to 76, which is an end four times as long as wide.',
  why:'A hair that runs along the cut would have an endless end.',effect:'None that can be seen: few hairs run that way.',evidence:'assumption'},
 {id:'face-light',where:'endsByChance, endsOfHairs',what:'The cut end of a hair throws 4.7 % of the light back to all sides, and the light of its inside comes on top. Each end is up to a quarter lighter or darker than that.',
  why:'This is the share that a smooth surface of hair mirrors (index 1.55). A cut surface is rough, so it spreads it. Nobody measured it.',effect:'The ends are a little lighter than the sides of black hair.',evidence:'derived'},
 {id:'face-held',where:'looseAt',what:'A piece of hair that a cut parts from its root stays when it touches the closed body of its loc. Any other such piece is gone at once.',
  why:'In the loc the hairs around it hold it. Between the skin and the loc nothing does.',effect:'Out of a real cut a few of the shortest pieces would fall as well, and some would hang on their neighbours.',evidence:'assumption'}
]

/** Share of the light that a surface of hair throws back when the light falls straight on it.
 * @type {number} share of light [share]
 * @equation ((n - 1) / (n + 1))^2, n = 1.55
 * @source Fresnel; index 1.55 from Marschner and others, "Light scattering from human hair fibers", ACM Transactions on Graphics 22 (2003)
 * @limits face-light
 */
export const mirrored=((1.55-1)/(1.55+1))**2
/** Light of an end that one full step of its colour stands for.
 * @type {number} share of light at colour 255 [share]
 * @equation a colour of 0 to 255 stands for 0 to this share
 * @source a storage choice
 * @limits none: no end is lighter than white hair
 */
export const brightest=.5
/** How much of each colour comes out of a hair again, compared with the shades of lab/groom.js.
 * @type {number[]} shares for red, green and blue [share]
 * @equation light from inside an end = colour x share
 * @source `colourIn` in src/viewer/hair-materials.ts, which draws whole hairs the same way
 * @limits face-light
 */
const bodyLight=[.40,.44,.485]
/** How far an end lies over the ground of the face, so that the two do not fight for the same pixels.
 * @type {number} [mm]
 * @equation none, a drawing choice
 * @source this file
 * @limits face-flat
 */
const over=.012

/** How many points each ring of a body has.
 * @param {Float32Array} place - points of the body, four numbers each, the fourth is the joint [mm, none]
 * @returns {number} points in a ring, the first and the last lie at the same place [count]
 * @equation number of points before the joint changes
 * @source the order of the points in lab/section.js and lab/hair/drawing.js
 * @limits a body needs two rings at different joints, which every drawing has
 */
export function ringSize(place){
 let k=1
 while(4*k<place.length&&place[4*k+3]===place[3])k++
 return k
}

/** Which triangles of a body touch the stretch of the loc between two joints.
 * @param {Float32Array} place - points of the body, four numbers each, the fourth is the joint [mm, none]
 * @param {number} from - first joint that is there, with a fraction [none]
 * @param {number} to - last joint that is there, with a fraction [none]
 * @returns {{start: number, count: number}} first entry in the list of corners, and how many [count]
 * @equation rings a to b, a = last ring at or before `from`, b = first ring at or behind `to`; 6 corners for each side of the ring
 * @source the order of the triangles in lab/section.js and lab/hair/drawing.js
 * @limits up to one ring too much on both sides; the shader cuts exactly
 */
export function bodyRange(place,from,to){
 const n=ringSize(place),rings=place.length/4/n
/** Joint of a ring.
 * @param {number} k - number of the ring [none]
 * @returns {number} its joint, with a fraction [none]
 * @equation fourth number of its first point
 * @source the order of the points in lab/section.js
 * @limits none
 */
 const w=k=>place[4*n*k+3]
 if(!(to>from))return {start:0,count:0}
 let a=0,b=rings-1
 while(a<rings-1&&w(a+1)<=from)a++
 while(b>0&&w(b-1)>=to)b--
 return {start:6*(n-1)*a,count:6*(n-1)*max(0,b-a)} // not a limit: a stretch before the first ring or behind the last has no triangles
}

/** Where a cut runs through the body of a loc, as the loc was drawn before anything moved it.
 * @param {Float32Array} place - points of the body, four numbers each, the fourth is the joint [mm, none]
 * @param {number} joint - place of the cut, with a fraction [none]
 * @param {number} side - 1 for the end of a loc, whose face looks along it, -1 for its beginning [none]
 * @returns {{middle: number[], axis: number[], right: number[], up: number[], rim: Float64Array}} middle of the face, the way it looks, two directions in it, and its outline as x and y in these two directions [mm]
 * @equation every point of the outline lies between the same points of the two rings beside the cut, by the share of the way between their joints
 * @source geometry
 * @limits face-flat
 */
export function faceAt(place,joint,side=1){
 const n=ringSize(place),rings=place.length/4/n
 let k=0
 while(k<rings-2&&place[4*n*(k+1)+3]<=joint)k++
 const a=4*n*k,b=a+4*n,f=min(1,max(0,(joint-place[a+3])/(place[b+3]-place[a+3]||1))) // not a limit: a cut before the first or behind the last ring gets the face of that ring
 const points=Array.from({length:n-1},(_,i)=>[0,1,2].map(c=>place[a+4*i+c]+f*(place[b+4*i+c]-place[a+4*i+c])))
 const middle=[0,1,2].map(c=>points.reduce((sum,p)=>sum+p[c],0)/(n-1)),way=[0,0,0]
 for(let i=0;i<n-1;i++)for(let c=0;c<3;c++)way[c]+=place[b+4*i+c]-place[a+4*i+c]
/** Makes a direction one long.
 * @param {number[]} v - a direction [mm]
 * @returns {number[]} the same direction [none]
 * @equation v / |v|
 * @source geometry
 * @limits none
 */
 const unit=v=>{const s=hypot(...v)||1;return v.map(x=>x/s)},axis=unit(way).map(x=>side*x) // not a limit: two rings at one place have no direction, and nothing of them can be seen
 const first=points[0].map((x,c)=>x-middle[c]),lean=first[0]*axis[0]+first[1]*axis[1]+first[2]*axis[2],right=unit(first.map((x,c)=>x-lean*axis[c]))
 const up=[axis[1]*right[2]-axis[2]*right[1],axis[2]*right[0]-axis[0]*right[2],axis[0]*right[1]-axis[1]*right[0]],rim=new Float64Array(2*(n-1))
 points.forEach((p,i)=>{for(let c=0;c<3;c++){rim[2*i]+=(p[c]-middle[c])*right[c];rim[2*i+1]+=(p[c]-middle[c])*up[c]}})
 return {middle,axis,right,up,rim}
}

/** Middle line and thickness of the closed body of a loc, ring by ring.
 * @param {object} core - body of one drawing [see below]
 * @param {Float32Array} core.place - its points, four numbers each, the fourth is the joint [mm, none]
 * @param {Uint8Array} core.colour - their colours. The fourth byte is the width of this body as a share of the loc, times 255: under drawn hairs it is narrower [none]
 * @returns {{joint: Float64Array, middle: Float64Array, reach: Float64Array}} for each ring its joint, its middle, and how far the loc reaches from there [none, mm]
 * @equation reach = largest way from the middle to a point of the ring / share
 * @source `lightCore` and `fullCore` in lab/section.js, `tube` in lab/hair/drawing.js
 * @limits an uneven loc counts as round, with its largest width
 */
export function bodyOf({place,colour}){
 const n=ringSize(place),rings=place.length/4/n,joint=new Float64Array(rings),middle=new Float64Array(3*rings),reach=new Float64Array(rings)
 for(let k=0;k<rings;k++){
  const a=4*n*k
  joint[k]=place[a+3]
  for(let i=0;i<n-1;i++)for(let c=0;c<3;c++)middle[3*k+c]+=place[a+4*i+c]/(n-1)
  for(let i=0;i<n-1;i++)reach[k]=max(reach[k],hypot(place[a+4*i]-middle[3*k],place[a+4*i+1]-middle[3*k+1],place[a+4*i+2]-middle[3*k+2])) // not a limit: the farthest point of the ring
  reach[k]/=max(.1,colour[a+3]/255) // not a limit: a narrower body is not drawn at all, see `tube`
 }
 return {joint,middle,reach}
}

/** Middle and thickness of a body at one joint.
 * @param {object} body - result of `bodyOf` [see below]
 * @param {Float64Array} body.joint - joint of each ring [none]
 * @param {Float64Array} body.middle - its middle, three numbers for each ring [mm]
 * @param {Float64Array} body.reach - how far the loc reaches from there [mm]
 * @param {number} joint - the joint, with a fraction [none]
 * @param {number[]} out - gets the middle and the thickness there [mm]
 * @returns {number[]} `out`: x, y, z, and how far the loc reaches from there [mm]
 * @equation between the two rings beside the joint, by the share of the way
 * @source geometry
 * @limits before the first and behind the last ring: as at that ring
 */
export function bodyAt({joint:at,middle,reach},joint,out){
 const rings=at.length
 let k=max(0,min(rings-2,Math.floor((joint-at[0])/(at[1]-at[0]||1)))) // not a limit: a first guess, the two loops below find the ring
 while(k>0&&at[k]>joint)k--
 while(k<rings-2&&at[k+1]<=joint)k++
 const f=min(1,max(0,(joint-at[k])/(at[k+1]-at[k]||1))) // not a limit: before the first and behind the last ring the body is as at that ring
 for(let c=0;c<3;c++)out[c]=middle[3*k+c]+f*(middle[3*k+3+c]-middle[3*k+c])
 out[3]=reach[k]+f*(reach[k+1]-reach[k])
 return out
}

/** Reads the places of the points of a drawing.
 * @param {object} strands - hairs of one drawing, result of `packHairs` in lab/strands.js [see below]
 * @param {(Uint32Array|undefined)} strands.pack - points packed into four words of 32 bits, used when `place` is missing [none]
 * @param {(Float32Array|null)} strands.place - points as four plain numbers, the fourth is the joint [mm, none]
 * @param {number[]} strands.low - lowest corner of the box round all points [mm]
 * @param {number[]} strands.size - size of that box [mm]
 * @returns {function(number, number[]): number[]} takes the number of a point and a list, writes its place into the list and gives the list back [mm]
 * @equation packed: low + size (a / 32767 / 2 + 1 / 2), a = number in 16 bits
 * @source `packHairs` in lab/strands.js
 * @limits packed drawings: to 1/65534 of the box
 */
export const pointsOf=({pack,place,low,size})=>place
 ?(v,out)=>{out[0]=place[4*v];out[1]=place[4*v+1];out[2]=place[4*v+2];return out}
 :(v,out)=>{const a=pack[4*v];out[0]=low[0]+size[0]*((a<<16>>16)/32767*.5+.5);out[1]=low[1]+size[1]*((a>>16)/32767*.5+.5);out[2]=low[2]+size[2]*((pack[4*v+1]<<16>>16)/32767*.5+.5);return out}

/** How far from its middle line a loc holds the hairs that touch it.
 * @param {number} reach - thickness of its closed body there [mm]
 * @returns {number} distance from the middle line [mm]
 * @equation 1.02 reach + 0.1
 * @source a little more than the body, because the hairs that lie on it are wider than a point
 * @limits face-held
 */
export const holdOf=reach=>1.02*reach+.1

/** Pieces of hair that nothing holds any more when only a part of a loc is there.
 * @param {object} strands - hairs of one drawing, result of `packHairs` in lab/strands.js, see `endsOfHairs` [none]
 * @param {object} body - result of `bodyOf` [none, mm]
 * @param {number} least - thickness from which the body holds hairs: thinner than that it only fills the middle of a bundle [mm]
 * @param {number} from - first joint that is there, with a fraction [none]
 * @param {number} to - last joint that is there, with a fraction [none]
 * @returns {number[][]} the pieces as entries of the same form as in `gapsOf` in gaps.js, sorted [none]
 * @equation a hair falls into pieces where it crosses `from` and `to`. A piece stays when it begins in a pore, or when one of its points or the place where it was cut lies within `holdOf` of the middle line
 * @source geometry
 * @limits face-held
 */
export function looseAt(strands,body,least,from,to){
 const {pack,place,points,slots}=strands,words=place?2:4,tail=place?0:2,read=pointsOf(strands),pores=new Set(),rows=[],p=[0,0,0],q=[0,0,0],m=[0,0,0,0]
 for(let k=0;k<slots.length;k+=2)if(slots[k+1])pores.add(slots[k])
/** Tells whether the loc holds a hair where it was cut between two of its points.
 * @param {number} v - number of the second of them [none]
 * @returns {boolean} true when it does [none]
 * @equation place at the share (c - j_a) / (j_b - j_a) of the way, c = `from` or `to`, whichever lies between the joints j_a and j_b
 * @source geometry
 * @limits face-held; between two points a hair is straight
 */
 const heldAt=v=>{
  const a=jointOf(strands,v-1),b=jointOf(strands,v),c=min(a,b)<from?from:to,f=(c-a)/(b-a)
  if(bodyAt(body,c,m)[3]<least)return false
  read(v-1,p);read(v,q)
  return hypot(p[0]+f*(q[0]-p[0])-m[0],p[1]+f*(q[1]-p[1])-m[1],p[2]+f*(q[2]-p[2])-m[2])<=holdOf(m[3])
 }
 for(let first=0,last;first<points;first=last+1){
  last=first
  while(last<points-1&&!(pack[words*last+tail+1]>>>31))last++
  let start=-1,held=false
  for(let v=first;v<=last+1;v++){
   const joint=v<=last?jointOf(strands,v):NaN,there=joint>=from&&joint<=to
   if(there){
    if(start<0){start=v;held=v===first?pores.has(v):heldAt(v)}
    if(!held&&bodyAt(body,joint,m)[3]>=least){read(v,p);held=hypot(p[0]-m[0],p[1]-m[1],p[2]-m[2])<holdOf(m[3])}
   }else if(start>=0){
    if(!held&&v<=last)held=heldAt(v)
    // A hair that no cut touches is whole.
    if(!held&&(start>first||v<=last))rows.push([start,min(v,last)+1,start-1,-v])
    start=-1
   }
  }
 }
 return rows
}

/** Tells which places on drawn hairs are hidden.
 * @param {number[][]} rows - entries [first point, number after the last, where the hair stops, where it goes on], sorted: see `fateCheck` in src/viewer/hair-materials.ts [none]
 * @returns {function(number, number): boolean} takes the number of a point and the share of the way to the next one; true when that place is not drawn. The numbers must grow from call to call [none]
 * @equation a stretch that is out: stop < v + f < go; a hair with a stump: v + f > stop unless the rest is still in the loc
 * @source `partOf` in src/viewer/hair-materials.ts
 * @limits none
 */
export function hiddenBy(rows){
 let k=0
/** Looks up one place.
 * @param {number} v - number of a point, never smaller than in the call before [none]
 * @param {number} f - share of the way to the next point [share]
 * @returns {boolean} true when that place is not drawn [none]
 * @equation see `hiddenBy`
 * @source see `hiddenBy`
 * @limits none
 */
 return (v,f)=>{
  while(k<rows.length&&rows[k][1]<=v+1)k++
  const row=rows[k],x=v+f
  return !!row&&v+1>=row[0]&&x>row[2]&&(row[3]<0?x<-row[3]:row[3]<=.5)
 }
}

/** How far a face reaches from its middle in one direction.
 * @param {ArrayLike<number>} rim - outline, x and y for each point, in order around the middle [mm]
 * @param {number} angle - direction in the face [rad]
 * @returns {number} way from the middle to the outline [mm]
 * @equation where the ray meets the side of the outline that it goes through
 * @source geometry
 * @limits an outline that turns back on itself as seen from the middle has no single answer; the bodies of locs never do
 */
export function rimAt(rim,angle){
 const x=cos(angle),y=sin(angle),n=rim.length/2
 let most=0
 for(let i=0;i<n;i++){
  const j=(i+1)%n,a=rim[2*i],b=rim[2*i+1],c=rim[2*j],d=rim[2*j+1],s=x*b-y*a,t=x*d-y*c
  if(s*t>0||s===t)continue
  const f=s/(s-t),reach=(a+f*(c-a))*x+(b+f*(d-b))*y
  most=max(most,reach) // not a limit: the same line also meets the outline on the other side of the middle, where the way is negative
 }
 return most
}

/** Ends of hairs on the face of a closed body, drawn by chance.
 * @param {object} face - result of `faceAt` [see below]
 * @param {ArrayLike<number>} face.rim - its outline, x and y for each point [mm]
 * @param {object} hair - what the loc is made of [see below]
 * @param {number} hair.long - long side of a hair [mm]
 * @param {number} hair.thin - short side of a hair [mm]
 * @param {number} hair.share - part of the cross section that is hair [share]
 * @param {number} [hair.seed=1] - seed of the loc [none]
 * @returns {object[]} ends {x, y, a, b, turn, tone}: place in the face, half of the long and of the short side, direction of the long side, colour from 0 to 255 [mm, rad]
 * @equation one end in every field of side sqrt(pi/4 long thin E / share); long side = long / cos(lean), cos^2(lean) even between 1/4 and 1, so E = mean of 1/cos = 4/3
 * @source Saltykov's rule that hairs without a preferred place cover the same share of every cut as of the volume; the number of hairs for each mm2 follows from it
 * @limits face-chance, face-askew, face-light
 */
export function endsByChance({rim},{long,thin,share,seed=1}){
 if(!(share>0))return []
 const field=sqrt(PI/4*long*thin*4/3/share),list=[]
 let reach=0
 for(let i=0;i<rim.length;i+=2)reach=max(reach,hypot(rim[i],rim[i+1]))
 const most=ceil(reach/field)
 for(let i=-most;i<=most;i++)for(let j=-most;j<=most;j++){
  const name=(i+4096)*8192+j+4096
/** Draws one number for this field of the net.
 * @param {number} salt - which number [none]
 * @returns {number} even between 0 and 1 [none]
 * @equation `uniform` of the seed of the loc and the name of the field
 * @source `uniform` in lab/cycles.js
 * @limits none
 */
  const draw=salt=>uniform(seed,name,salt),x=(i+.7*(draw(811)-.5))*field,y=(j+.7*(draw(812)-.5))*field
  if(hypot(x,y)>rimAt(rim,atan2(y,x))-thin/2)continue
  const lean=sqrt(.25+.75*draw(813)),light=mirrored*(.75+.5*draw(814))
  list.push({x,y,a:long/2/lean,b:thin/2,turn:2*PI*draw(815),tone:[1.04,1,.95].map(c=>255*light*c/brightest)})
 }
 return list
}

/** Ends of the hairs that are drawn one by one, where they cross a cut.
 * @param {object} strands - hairs of one drawing, result of `packHairs` in lab/strands.js [see below]
 * @param {(Uint32Array|undefined)} strands.pack - points packed into four words of 32 bits, or the rest of each point in two words when `place` is there [none]
 * @param {(Float32Array|null)} strands.place - points as four plain numbers, the fourth is the joint [mm, none]
 * @param {number[]} strands.low - lowest corner of the box round all points [mm]
 * @param {number[]} strands.size - size of that box [mm]
 * @param {number} strands.points - number of points [count]
 * @param {number} joint - place of the cut, with a fraction [none]
 * @param {object} face - result of `faceAt` [see below]
 * @param {number[]} face.middle - its middle [mm]
 * @param {number[]} face.axis - the way it looks [none]
 * @param {number[]} face.right - first direction in it [none]
 * @param {number[]} face.up - second direction in it [none]
 * @param {number[][]} [rows=[]] - hairs and stretches that are not drawn, see `hiddenBy` [none]
 * @returns {object[]} ends {x, y, z, a, b, turn, tone}: place from the middle of the face along its two directions and out of it, half of the long and of the short side, direction of the long side, colour from 0 to 255 [mm, rad]
 * @equation place between two points by the share of the way between their joints; long side = width / |cos(lean)|, lean = angle between the hair and the way the face looks
 * @source geometry
 * @limits face-askew, face-light; the width of a drawn hair is that of a round one, so its end is an oval only where it runs askew
 */
export function endsOfHairs(strands,joint,{middle,axis,right,up},rows=[]){
 const {pack,place,points}=strands,words=place?2:4,tail=place?0:2,list=[],read=pointsOf(strands),hidden=hiddenBy(rows)
/** Inner product of two directions.
 * @param {number[]} a - first [mm]
 * @param {number[]} b - second [none]
 * @returns {number} length of a along b [mm]
 * @equation a . b
 * @source geometry
 * @limits none
 */
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 if(!(points>1))return list
 let before=jointOf(strands,0)-joint
 for(let v=0;v<points-1;v++){
  const now=jointOf(strands,v+1)-joint,was=before,look=pack[words*v+tail+1]
  before=now
  // The last point of a hair is not joined to the next one.
  if(was<0===now<0||look>>>31)continue
  const f=was/(was-now)
  if(hidden(v,f))continue
  const p=read(v,[0,0,0]),q=read(v+1,[0,0,0]),way=[0,1,2].map(c=>q[c]-p[c]),long=hypot(...way)||1,o=[0,1,2].map(c=>p[c]+f*way[c]-middle[c]) // not a limit: two points at one place have no direction
  const width=max(0,pack[words*v+tail]>>24)/127*widest,lean=max(.25,abs(dot(way,axis))/long)
  if(!(width>0))continue
  const light=mirrored*(.75+.5*uniform(7,v,816))
  list.push({x:dot(o,right),y:dot(o,up),z:dot(o,axis),a:width/2/lean,b:width/2,turn:atan2(dot(way,up),dot(way,right)),
   tone:[0,1,2].map(c=>min(255,255*(light+(look>>>8*c&255)/255*bodyLight[c])/brightest))}) // not a limit: white hair is the lightest, and 255 is white
 }
 return list
}

/** The face of a cut as a shape: its ground and the ends of hairs that lie on it.
 * @param {object} face - result of `faceAt` [see below]
 * @param {number[]} face.middle - its middle [mm]
 * @param {number[]} face.axis - the way it looks [none]
 * @param {number[]} face.right - first direction in it [none]
 * @param {number[]} face.up - second direction in it [none]
 * @param {Float64Array} face.rim - its outline, x and y for each point [mm]
 * @param {number} joint - place of the cut, with a fraction [none]
 * @param {object[]} ends - ends from `endsByChance` or `endsOfHairs` [mm, rad]
 * @param {boolean} [ground=true] - with the flat ground under them [none]
 * @returns {{place: Float32Array, normal: Int8Array, at: Float32Array, tone: Uint8Array, index: (Uint16Array|Uint32Array)}} points with the joint of the cut as fourth number, the way they look as bytes, their place in the face, their colour (0 for the ground) and the corners of the triangles [mm]
 * @equation ground: a fan round the middle; end: an oval of 8 corners
 * @source geometry
 * @limits face-flat; an oval of 8 corners is 10 % smaller than the real one, so it is drawn that much larger
 */
export function cutFace({middle,axis,right,up,rim},joint,ends,ground=true){
 const corners=8,n=rim.length/2,first=ground?n+1:0,total=first+corners*ends.length,place=new Float32Array(4*total),normal=new Int8Array(4*total),at=new Float32Array(2*total),tone=new Uint8Array(4*total)
 const index=new (total>65535?Uint32Array:Uint16Array)((ground?3*n:0)+3*(corners-2)*ends.length)
 let v=0,e=0
/** Adds one point.
 * @param {number} x - place in the face along its first direction [mm]
 * @param {number} y - and along its second direction [mm]
 * @param {number} z - and out of it [mm]
 * @param {number[]} colour - its colour, 0 to 255 [none]
 * @returns {void} writes into the arrays [none]
 * @equation middle + x right + y up + z axis
 * @source geometry
 * @limits none
 */
 const put=(x,y,z,colour)=>{
  for(let c=0;c<3;c++){place[4*v+c]=middle[c]+x*right[c]+y*up[c]+z*axis[c];normal[4*v+c]=round(127*axis[c]);tone[4*v+c]=colour[c]}
  place[4*v+3]=joint;at[2*v]=x;at[2*v+1]=y;tone[4*v+3]=255;v++
 }
 // The first point of the ring lies along `right`, and its points run to `up` at the end of a loc and away from it at its beginning. Every triangle has to look out of the face.
 if(ground){
  const turns=rim[0]*rim[3]-rim[1]*rim[2]>0
  put(0,0,0,[0,0,0])
  for(let i=0;i<n;i++){put(rim[2*i],rim[2*i+1],0,[0,0,0]);const a=1+i,b=1+(i+1)%n;index[e++]=0;index[e++]=turns?a:b;index[e++]=turns?b:a}
 }
 const fuller=sqrt(2*PI/corners/sin(2*PI/corners))
 for(const {x,y,z=0,a,b,turn,tone:colour} of ends){
  const c=cos(turn),s=sin(turn),start=v
  for(let i=0;i<corners;i++){const f=2*PI*i/corners,p=a*fuller*cos(f),q=b*fuller*sin(f);put(x+p*c-q*s,y+p*s+q*c,z+over,colour.map(t=>max(1,round(t))))} // not a limit: colour 0 means ground
  for(let i=2;i<corners;i++){index[e++]=start;index[e++]=start+i-1;index[e++]=start+i}
 }
 return {place,normal,at,tone,index}
}

/** Light on the face of a cut, as text for the shader of the page. It needs the lamps of `fibreLight` in src/viewer/fibre.glsl.ts.
 * @type {string} [none]
 * @equation see the function in it
 * @source this file
 * @limits face-light
 */
export const faceLight=/* glsl */`
/** Light that reaches a matt surface from the three lamps and from the room.
 * @param {vec3} N - the way the surface looks, in the room [none]
 * @param {float} open - how much of the room it sees [share]
 * @param {float} shade - how much of the first lamp gets here [share]
 * @param {float} behind - how much of the lamp behind gets here [share]
 * @returns {vec3} light, to be multiplied with the share that the surface throws back [none]
 * @equation sum of lamp x cos(angle), and the room as an even sky over an even ground
 * @source Lambert 1760, Photometria
 * @limits the weak lamp has no shadow of its own, as everywhere in this picture
 */
vec3 mattLight(vec3 N, float open, float shade, float behind) {
  return uKey * max(0., dot(N, uKeyFrom)) * shade + uRim * max(0., dot(N, uRimFrom)) * open * behind
    + uFill * max(0., dot(N, uFillFrom)) * (.35 + .65 * open) + mix(uGround, uSky, .5 + .5 * N.z) * open;
}
`
