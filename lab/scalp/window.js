// A window in the scalp of the whole head: where it lies, which way it opens, what stands in it, and which hairs go
// away with the skin that is taken out. The shape of the cut itself comes from `cutaway` in geometry.js.
import {cutaway,cutFrame,siteReader} from './geometry.js'
import {headReach} from './skin.js'
const {abs,atan2,cos,hypot,max,min,PI}=Math

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'window-picture',where:'openWindow',what:'The window is a picture. The skin round it, the roots in it and the locs over it behave as if nothing had been cut, and the hairs that are hidden still carry their part of every pull.',
  why:'The model of the skin has no edge inside the scalp.',effect:'A real opening of 2 cm would gape, and a loc that lost half of its roots would hang on the other half.',evidence:'assumption'},
 {id:'window-size',where:'windowSize',what:'The window is between 4 and 40 mm wide and reaches 0.8 of its width to the front.',
  why:'Under 4 mm not one whole root fits in. Over 40 mm the head curves away from the flat map of the cut by more than 1 %.',effect:'Other sizes are moved to the nearest of these.',evidence:'derived'},
 {id:'window-edge',where:'fitWindow, reachesSection',what:'A window that would reach past the edge of the known scalp (1.34 rad to each side, 1.12 rad to the front, 2.2 rad to the back) is turned by up to 90 degrees or moved when it lies under a loc, whichever changes less: 15 degrees count as much as 1 mm. Any other window is only moved. A place on the face or the neck becomes the nearest place on the scalp.',
  why:'Nothing is known about the skin beyond that edge, so there is nothing to draw.',effect:'Of the 134 locs of the usual head only the window under L06.04, L06.05, R06.04 and R06.05 changes, all behind the ears.',evidence:'derived'},
 {id:'window-light',where:'lightThrough',what:'Even light from the room reaches a place in the window only through its opening, which is taken as a flat four-sided hole. Light that comes back from the walls is added by the material, by its own colour.',
  why:'Otherwise the corners of the window are as bright as its rim and it does not look deep.',effect:'Roots do not shade the wall behind them.',evidence:'derived'},
 {id:'window-side',where:'freeSide',what:'A window under a loc opens to the side that the loc does not hang to. When the loc leans less than 2 mm over its first 30 mm, it opens to where the viewer looks from.',
  why:'Otherwise the loc hangs in front of its own roots.',effect:'None for the loc itself. What becomes of the others stands in `window-locs`.',evidence:'assumption'},
 {id:'window-locs',where:'hangsOver',what:'Locs that hang in front of the window are drawn only up to where they leave the view on it free, for eyes between 15 and 60 degrees off the way out of the skin and up to 25 degrees to the side. At least 2 mm of each stay, and of the loc over the window 30 mm. A loc whose own skin was taken out is not drawn at all.',
  why:'At the sides and the nape up to 21 locs hang in front of a window.',effect:'The locs are cut short only in the picture. They keep their length, their weight and their pull, and from other sides one of them can still hide a part of the window.',evidence:'assumption'}
]

/** Brings a wished width of the window into the range that can be drawn.
 * @param {number} side - wished width [mm]
 * @returns {{halfWidth: number, reach: number}} half the width, and the length in front of the cut face [mm]
 * @equation width = min(40, max(4, side)), reach = 0.8 width
 * @source a display choice
 * @limits window-size
 */
export function windowSize(side){
 const wide=min(40,max(4,side>0?side:20))
 return {halfWidth:wide/2,reach:.8*wide}
}

/** The side of a loc that it does not hang to, as a direction along the skin.
 * @param {ArrayLike<number>} line - middle line of the loc from its root on, three numbers for each joint [mm]
 * @param {number[]} normal - outward direction of the skin at its root, length 1 [none]
 * @param {number} [along=30] - how far along the loc its lean is measured [mm]
 * @returns {(number[]|null)} direction of length 1, or null when the loc stands nearly straight up [none]
 * @equation -(d - (d . n) n), made 1 long, d = way from the root to the point at `along`
 * @source geometry
 * @limits window-side
 */
export function freeSide(line,normal,along=30){
 let walked=0,i=3
 for(;i+3<line.length&&walked<along;i+=3)walked+=hypot(line[i]-line[i-3],line[i+1]-line[i-2],line[i+2]-line[i-1])
 const d=[line[i-3]-line[0],line[i-2]-line[1],line[i-1]-line[2]],up=d[0]*normal[0]+d[1]*normal[1]+d[2]*normal[2]
 const flat=d.map((x,k)=>x-up*normal[k]),size=hypot(...flat)
 return size<2?null:flat.map(x=>-x/size)
}

/** From where a window can be seen: the space over it that has to stay free.
 * @type {{back: number, front: number, side: number, stub: number, own: number}} steepest and flattest way of looking, measured from the way out of the skin; how far from the side; how much of a loc stays at least, and of the loc over the window [rad, mm]
 * @equation none
 * @source a display choice: the cut face is best seen from 45 degrees, and this leaves room to turn the view
 * @limits window-locs
 */
export const funnel={back:15*PI/180,front:60*PI/180,side:25*PI/180,stub:2,own:30}

/** How much of a loc can be drawn before it hangs in front of a window.
 * @param {ArrayLike<number>} line - middle line of the loc from its root on, three numbers for each joint [mm]
 * @param {number} radius - half of its width [mm]
 * @param {object} view - the window [see below]
 * @param {number[]} view.point - middle of the cut face on the skin [mm]
 * @param {number[]} view.normal - way out of the skin there, length 1 [none]
 * @param {number[]} view.toward - side that the window opens to, length 1 [none]
 * @param {number} view.halfWidth - half of the width of the window [mm]
 * @param {number} view.reach - how far it reaches from the cut face [mm]
 * @param {boolean} [own=false] - true for the loc over the window, whose roots stand in the cut face [none]
 * @returns {number} way from the root along the loc; 0 when the skin under the loc was taken out, Infinity when it hangs nowhere in front [mm]
 * @equation first place behind the first `stub` mm (`own` for the loc over the window) with h > 0, t > h tan(back), t < reach + h tan(front) + r / cos(front) and |a| < halfWidth + h tan(side) + r / cos(side); h, t and a = way from `point` out of the skin, to the open side and along the cut face
 * @source geometry: four planes through the sides of the opening, each turned outwards; the last two are moved by the radius of the loc
 * @limits window-locs; the head under the window is taken as flat
 */
export function hangsOver(line,radius,{point,normal,toward,halfWidth,reach},own=false){
 const stub=own?funnel.own:funnel.stub
 const along=[normal[1]*toward[2]-normal[2]*toward[1],normal[2]*toward[0]-normal[0]*toward[2],normal[0]*toward[1]-normal[1]*toward[0]]
 const {tan}=Math,wide=radius/cos(funnel.side),long=radius/cos(funnel.front)
/** How far a place lies from the middle of the cut face, along one direction.
 * @param {number} x - the place [mm]
 * @param {number} y - the place [mm]
 * @param {number} z - the place [mm]
 * @param {number[]} d - the direction, length 1 [none]
 * @returns {number} way along it [mm]
 * @equation (place - point) . d
 * @source geometry
 * @limits none
 */
 const part=(x,y,z,d)=>(x-point[0])*d[0]+(y-point[1])*d[1]+(z-point[2])*d[2]
/** How far a joint lies behind each wall of the space that has to stay free.
 * @param {number} i - number of the first coordinate of the joint [none]
 * @returns {number[]} way to the skin, to the wall over the cut face, to the one over the far side and to the two at the ends, below 0 inside [mm]
 * @equation the differences in `hangsOver`, each with its sign turned round
 * @source geometry
 * @limits none
 */
 const walls=i=>{
  const h=part(line[i],line[i+1],line[i+2],normal),t=part(line[i],line[i+1],line[i+2],toward),a=part(line[i],line[i+1],line[i+2],along),ends=halfWidth+h*tan(funnel.side)+wide
  return [-h,h*tan(funnel.back)-t,t-reach-h*tan(funnel.front)-long,a-ends,-a-ends]
 }
 const t=part(line[0],line[1],line[2],toward),a=abs(part(line[0],line[1],line[2],along)),h=abs(part(line[0],line[1],line[2],normal))
 if(!own&&t>0&&t<reach&&a<halfWidth&&h<halfWidth)return 0
 for(let i=0,walked=0;i+5<line.length;i+=3){
  const step=hypot(line[i+3]-line[i],line[i+4]-line[i+1],line[i+5]-line[i+2])
  if(walked+step>stub){
   // Along one step every wall is passed at most once, so what lies inside of all of them is one stretch.
   const a=walls(i),b=walls(i+3)
   let first=max(0,(stub-walked)/step),last=1 // not a limit: a step that begins behind the stub is looked at from its beginning
   a.forEach((from,k)=>{const f=from/(from-b[k]);if(from>=0&&b[k]>=0)last=-1;else if(from>=0)first=max(first,f);else if(b[k]>0)last=min(last,f)}) // not a limit: the stretch ends at the nearest wall
   if(first<last)return walked+first*step
  }
  walked+=step
 }
 return Infinity
}

/** Direction of the cut on the scalp, so that the window opens towards a given side.
 * @param {function} read - reader from siteReader [none]
 * @param {number[]} center - middle of the cut face, u and v [rad]
 * @param {number[]} toward - direction to open to, in the frame of the head, any length above 0 [none]
 * @returns {number} angle of the cut from the u direction, as `cutFrame` takes it; 0 when the direction points straight out of the skin [rad]
 * @equation atan2(t . along, -t . across), along and across = directions of a cut with angle 0
 * @source geometry of cutFrame: the window lies on the side where `across` is negative
 * @limits none
 */
export function cutAngle(read,center,toward){
 const {along,across}=cutFrame(read,center,0),a=toward[0]*along[0]+toward[1]*along[1]+toward[2]*along[2],b=toward[0]*across[0]+toward[1]*across[1]+toward[2]*across[2]
 return hypot(a,b)>1e-3*hypot(...toward)?atan2(a,-b):0 // not a limit: a direction straight out of the skin has no side
}

/** Turns and moves a wished window by as little as needed, so that all of it lies on the known part of the scalp.
 * @param {function} read - reader from siteReader [none]
 * @param {number[]} center - wished middle of the cut face, u and v; may lie on the face or the neck [rad]
 * @param {number[]} toward - side that the window should open to, in the frame of the head [none]
 * @param {{halfWidth: number, reach: number}} size - width and length of the window, see `windowSize` [mm]
 * @param {number} size.halfWidth - half the width [mm]
 * @param {number} size.reach - how far it reaches to the front [mm]
 * @param {boolean} [under=true] - whether a loc stands at `center`, so that the window rather turns than moves [none]
 * @param {{u: number[], v: number[]}} [edges=headReach] - first and last place of the known scalp, from side to side and from front to back [rad]
 * @returns {{center: number[], angle: number}} the window that fits, with its direction as `cutFrame` takes it; the wished one when it fits as it is [rad]
 * @equation least of moved [mm] + turned / 15 degrees, over turns of 0, 5 ... 90 degrees to both sides, or without a turn; for each of them the corners of the window and its rim of 1 mm are brought inside along u and along v
 * @source geometry: the edges are straight lines in u and v, and so are the sides of the window
 * @limits window-edge
 */
export function fitWindow(read,center,toward,{halfWidth,reach},under=true,edges=headReach){
 const wide=halfWidth+1,corners=[[-wide,1],[wide,1],[wide,-reach-1],[-wide,-reach-1]],ends=[edges.u,edges.v]
 const start=center.map((x,i)=>min(ends[i][1],max(ends[i][0],x))),from=read(...start).point,angle=cutAngle(read,start,toward)
 let best=null,least=Infinity
 for(let k=0;k<(under?37:1);k++){
  const turn=(k%2?-1:1)*((k+1)>>1)*PI/36
  let at=start
  // How many millimetres one radian has depends on the place, so it is looked at again after each move.
  for(let look=0;look<4;look++){
   const {toUV}=cutFrame(read,at,angle+turn),places=corners.map(([a,b])=>toUV(a,b))
   at=at.map((x,i)=>{const line=places.map(p=>p[i]);return x+max(0,ends[i][0]-min(...line))-max(0,max(...line)-ends[i][1])}) // not a limit: a corner that is inside needs no move
  }
  const {point}=read(...at),cost=hypot(point[0]-from[0],point[1]-from[1],point[2]-from[2])+12*abs(turn)/PI
  if(cost<least){least=cost;best={center:at,angle:angle+turn}}
  if(!least)break
 }
 return best
}

/** Cuts a window into the scalp of the head and collects everything that the picture needs.
 * @param {object} options - what to open [see below]
 * @param {function} options.surface - (u, v, out) writes the skin point of this head [rad, mm]
 * @param {function} options.tissueAt - (u, v, settings) gives the thickness of every layer [mm]
 * @param {object} [options.settings={}] - scalp settings [units in settings.js]
 * @param {number[]} options.center - wished middle of the cut face, u and v [rad]
 * @param {number[]} options.toward - side that the window should open to, in the frame of the head [none]
 * @param {number} [options.sideMm=20] - width of the window [mm]
 * @param {boolean} [options.under=true] - whether it lies under a loc, see `fitWindow` [none]
 * @param {{id: string, records: object, seed: number}[]} [options.sets=[]] - root records of the sections near the window, with the name of each loc and the seed of its glands from `glandSeed` [mm, rad]
 * @param {function} [options.path=null] - folliclePath of follicle.js; null draws no roots [mm]
 * @param {number} [options.roots=160] - most roots that stand in the cut face [count]
 * @param {number} [options.seed=1] - seed of the glands of sections that have none of their own [none]
 * @returns {object} {tissue, roots, labels, opening, skipped, gone, view}: arrays of the cut faces and of the roots as `cutaway` makes them, each with `light`, the share of the light of the room for every point; the names of the layers, the numbers for `setOpening`, how many roots were left out, for every section the numbers of the hairs whose skin was taken out, and the place to look at {point, normal, toward, halfWidth, reach} [mm]
 * @equation see cutaway
 * @source see cutaway
 * @limits window-picture, window-size, window-edge
 */
export function openWindow({surface,tissueAt,settings={},center,toward,sideMm=20,under=true,sets=[],path=null,roots=160,seed=1}){
 const {halfWidth,reach}=windowSize(sideMm),read=siteReader(surface,tissueAt,settings),near=sets.filter(s=>s.records?.count)
 const fit=fitWindow(read,center,toward,{halfWidth,reach},under)
 const cut=cutaway({surface,tissueAt,settings,records:path&&near.length?near.map(s=>s.records):null,path,center:fit.center,axis:fit.angle,halfWidth,depth:reach,roots,seed,seeds:near.map((s,k)=>s.seed??seed+k),step:min(.6,halfWidth/12),steps:false})
/** Collects the hairs of one section whose skin was taken out.
 * @param {object} section - one section [see below]
 * @param {string} section.id - name of its loc [none]
 * @param {object} section.records - its root records [mm, rad]
 * @returns {object[]} one entry {id, serials}, or none when the window takes no hair of this section [none]
 * @equation see `removes` in cutaway
 * @source see cutaway
 * @limits none
 */
 const goneOf=({id,records})=>{
  const list=[]
  for(let k=0;k<records.count;k++)if(cut.removes(records.u[k],records.v[k]))list.push(k)
  return list.length?[{id,serials:Uint32Array.from(list)}]:[]
 }
 const gone=near.flatMap(goneOf)
 const {point,normal,across,toUV}=cut.frame
 // The opening lies a hair's breadth over the skin, so that the rim itself sees half of the room.
 const rim=[[-halfWidth,0],[halfWidth,0],[halfWidth,-reach],[-halfWidth,-reach]].map(([a,b])=>{const at=read(...toUV(a,b));return at.point.map((x,k)=>x+.05*at.normal[k])})
 cut.tissue.light=lightInside(cut.tissue,rim)
 if(cut.roots)cut.roots.light=lightInside(cut.roots,rim)
 return {tissue:cut.tissue,roots:cut.roots,labels:cut.labels,opening:cut.opening,skipped:cut.roots?.skipped??0,gone,view:{point:[...point],normal:[...normal],toward:across.map(x=>-x),halfWidth,reach}} // not a limit: without records there are no roots to leave out
}

/** Share of the even light of the room that reaches a place through the opening of the window.
 * @param {number[]} p - the place [mm]
 * @param {number[]} n - direction that the surface looks there, length 1 [none]
 * @param {number[][]} rim - corners of the opening, in order around it [mm]
 * @returns {number} 0 none, 1 as much as on open skin [share]
 * @equation |sum over the sides of angle(a, b) (n . (a x b) / |a x b|)| / (2 pi), a and b = ways from p to the ends of a side, after the part of the opening behind the surface was cut off
 * @source Lambert 1760, Photometria; the form in Baum, Rushmeier and Winget 1989, SIGGRAPH, equation for the form factor of a polygon
 * @limits window-light
 */
export function lightThrough(p,n,rim){
 let seen=[]
 const ways=rim.map(c=>[c[0]-p[0],c[1]-p[1],c[2]-p[2]]),front=ways.map(w=>w[0]*n[0]+w[1]*n[1]+w[2]*n[2])
 for(let i=0;i<ways.length;i++){
  const k=(i+1)%ways.length,a=ways[i],b=ways[k]
  if(front[i]>0)seen.push(a)
  if(front[i]>0!==front[k]>0){const t=front[i]/(front[i]-front[k]);seen.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])])}
 }
 let sum=0
 for(let i=0;i<seen.length;i++){
  const a=seen[i],b=seen[(i+1)%seen.length],c=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],size=hypot(...c)
  if(size>1e-12)sum+=atan2(size,a[0]*b[0]+a[1]*b[1]+a[2]*b[2])*(n[0]*c[0]+n[1]*c[1]+n[2]*c[2])/size // not a limit: a side that points straight at the place covers no angle
 }
 return abs(sum)/(2*PI)
}

/** The same share for every point of a shape in the window.
 * @param {object} shape - arrays of the shape [see below]
 * @param {ArrayLike<number>} shape.position - points, three numbers each [mm]
 * @param {ArrayLike<number>} shape.normal - direction that the surface looks at each point, three numbers, length 1 [none]
 * @param {number[][]} rim - corners of the opening [mm]
 * @returns {Float32Array} one share for each point [share]
 * @equation see lightThrough
 * @source see lightThrough
 * @limits window-light
 */
export function lightInside({position,normal},rim){
 const out=new Float32Array(position.length/3)
 for(let k=0;k<out.length;k++)out[k]=lightThrough([position[3*k],position[3*k+1],position[3*k+2]],[normal[3*k],normal[3*k+1],normal[3*k+2]],rim)
 return out
}

/** Tells whether a section can have hairs in or next to a window.
 * @param {number[]} box - middle and size of the section: u, v, width, height [rad]
 * @param {number[]} center - wished middle of the cut face, u and v [rad]
 * @param {number} sideMm - width of the window [mm]
 * @returns {boolean} false when every hair of it is further away than the window reaches [none]
 * @equation |u - u0| < w/2 + (reach + 4 mm)/80 mm, and the same for v with the distance multiplied by cos u. Near the edge of the scalp, where `fitWindow` can move the window by up to its own size, the reach counts twice
 * @source geometry; 80 mm is less than the smallest distance from the middle of the head to the scalp, so the test never misses a section
 * @limits window-edge
 */
export function reachesSection(box,center,sideMm){
 const {halfWidth,reach}=windowSize(sideMm),{u,v}=headReach,x=min(u[1],max(u[0],center[0])),y=min(v[1],max(v[0],center[1]))
 const once=(hypot(halfWidth,reach)+4)/80,high=once/max(.2,cos(abs(x)+once)) // not a limit: a smaller factor only asks for more sections than needed
 const far=min(x-u[0],u[1]-x)>once&&min(y-v[0],v[1]-y)>high?once:2*once
 // Near the ears the circles of equal u get small, so more of them lie within reach.
 return abs(box[0]-x)<abs(box[2])/2+far&&(abs(box[1]-y)-abs(box[3])/2)*max(.2,cos(abs(x)+far))<far // not a limit: a smaller factor only asks for more sections than needed
}
