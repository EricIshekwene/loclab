// Measures a finished head mesh the way the US Army survey ANSUR II measured people.
// Definitions: Measurer's handbook NATICK/TR-11/017 and report NATICK/TR-15/007; the headboard
// distances and the ear-to-ear breadth: 1988 report NATICK/TR-89/044. Head upright, see template.js.
//
//  length         brow point (glabella) to the furthest point of the back on the middle line, straight
//  breadth        largest breadth above the ears, level
//  earToTop       height of the top above the right ear notch (tragion)
//  circumference  tape just above the brow ridges and round the back, above the ears: the largest one. The tape bridges hollows
//  earToBack      level distance from the right ear notch to a board behind the head
//  earBreadth     ear notch to ear notch, straight
//  neck           tape at the throat, square to the neck
//  faceBreadth    largest breadth across the cheek arches
//  backBulge      height of the back of the head over a straight line, see `bulge`
import {nearest,neckAxis,spots} from './template.js'
const {abs,hypot,max,sqrt}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'measure-corners',where:'measure',what:'Lengths are taken between corners of the mesh, which lie 3 to 5 mm apart.',why:'Corners are where the mesh is exact.',effect:'Up to 0.05 mm too short.',evidence:'derived'},
 {id:'measure-near',where:'prepare',what:'Only corners and triangles near each measuring place are looked at.',why:'Speed.',effect:'None on heads inside the accepted ranges: a test compares with a search over the whole mesh.',evidence:'derived'},
 {id:'measure-bulge',where:'bulge',what:'The lower end of the line for the bulge is the rear edge of the opening in the skull base. It lies deep under the neck muscles. Its place was put 38.6 mm behind and 27.8 mm below the ear notch and scales with ear-to-back and ear-to-top. 7 mm of skin and flesh are taken off.',
  why:'The bulge was measured on dry skulls only (09-E01).',effect:'Heads can be compared with each other; the zero is uncertain by about 4 mm.',evidence:'assumption'},
 {id:'measure-throat',where:'spots.adam',what:'The throat point is placed by eye. The mesh shows no throat cartilage.',why:'It was carved without one.',effect:'The neck tape may sit 10 mm too high or too low: about 4 mm in circumference.',evidence:'assumption'},
 {id:'measure-tape',where:'girth',what:'The tape is a tight thread: the shortest line round the cut. It does not press into skin or hair.',why:'No force was given.',effect:'Real tapes read slightly less on soft skin.',evidence:'assumption'}
]

/** Names of the measures that the smooth field has to meet.
 * @type {string[]} names [none]
 * @equation none
 * @source 09-heads, table "Which measurements set the hair-bearing part"; faceBreadth keeps the face in proportion
 * @limits none
 */
export const shapeNames=Object.freeze(['length','breadth','earToTop','circumference','earToBack','earBreadth','backBulge','neck','faceBreadth'])

/** Finds once which corners and triangles each measure needs.
 * @param {object} template - {positions, index} of today's head [mm]
 * @param {boolean} everything - look at all of the mesh, for tests [none]
 * @returns {object} lists of corner numbers and triangles, and `used`, all corners in them [none]
 * @equation none, boxes on today's head
 * @source none
 * @limits see limits: measure-near
 */
export function prepare({positions:P,index:I},everything=false){
 const pick=test=>{const out=[];for(let i=0;i<P.length;i+=3)if(test(P[i],P[i+1],P[i+2]))out.push(i/3);return out}
 const triangles=test=>{const out=[];for(let t=0;t<I.length;t+=3){let some=false;for(let k=0;k<3;k++){const i=3*I[t+k];some||=test(P[i],P[i+1],P[i+2])}if(some)out.push(I[t],I[t+1],I[t+2])}return out}
 const spot={};for(const name in spots)spot[name]=nearest(P,spots[name])
 const adam=spots.adam,above=(x,y,z)=>(y-adam[1])*neckAxis[1]+(z-adam[2])*neckAxis[2],wide=everything
 const kit={spot,
  top:pick((x,y,z)=>z>(wide?60:128)),
  back:pick((x,y,z)=>abs(x)<4.5&&y>(wide?20:50)&&z>8),
  board:pick((x,y,z)=>y>(wide?20:60)&&z>16),
  sides:pick((x,y,z)=>abs(x)>(wide?30:62)&&z>46),
  cheeks:pick((x,y,z)=>abs(x)>(wide?40:50)&&y<-6&&y>-70&&z>2&&z<36),
  curve:pick((x,y,z)=>abs(x)<4.5&&y>60&&z>12&&z<(wide?100:80)),
  band:triangles((x,y,z)=>z>(wide?-60:20)&&z<(wide?200:92)),
  throat:triangles((x,y,z)=>z<(wide?20:-12)&&abs(above(x,y,z))<(wide?90:48))}
 // The highest corner of each ear: the tape has to pass above it.
 kit.ear=pick((x,y,z)=>abs(x)>71&&y>0&&y<36&&z>25&&z<42.5)
 kit.used=Int32Array.from(new Set([...Object.values(spot),...Object.values(kit).filter(Array.isArray).flat()]))
 for(const name of ['band','throat'])kit[name]=Int32Array.from(kit[name])
 return kit
}

/** Length of a tight thread round the cut of a plane with the mesh.
 * @param {ArrayLike<number>} P - corners [mm]
 * @param {Int32Array} triangles - three corner numbers per triangle [none]
 * @param {number[]} point - a point of the plane [mm]
 * @param {number[]} normal - unit vector square to the plane, without a sideways part [none]
 * @param {Function} keep - optional test for points in the plane (x, along) [none]
 * @returns {object} {round, hull}: length, and its corners in the plane as [x, along] [mm]
 * @equation perimeter of the convex hull of all crossings of edges with the plane
 * @source Andrew's monotone chain
 * @limits see limits: measure-tape
 */
export function girth(P,triangles,point,normal,keep=null){
 const [,ny,nz]=normal,[,py,pz]=point,cut=[],side=i=>(P[i+1]-py)*ny+(P[i+2]-pz)*nz
 for(let t=0;t<triangles.length;t+=3){
  const i=3*triangles[t],j=3*triangles[t+1],k=3*triangles[t+2],a=side(i),b=side(j),c=side(k)
  if(a<0===b<0&&b<0===c<0)continue
  for(const [p,q,d,e] of [[i,j,a,b],[j,k,b,c],[k,i,c,a]])if(d<0!==e<0){
   const w=d/(d-e),x=P[p]+w*(P[q]-P[p]),y=P[p+1]+w*(P[q+1]-P[p+1])-py,z=P[p+2]+w*(P[q+2]-P[p+2])-pz,s=y*nz-z*ny
   if(!keep||keep(x,s))cut.push([x,s])
  }
 }
 cut.sort((p,q)=>p[0]-q[0]||p[1]-q[1])
 const half=list=>{const h=[];for(const c of list){while(h.length>1){const a=h[h.length-2],b=h[h.length-1];if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<=0)h.pop();else break}h.push(c)}h.pop();return h}
 const hull=[...half(cut),...half(cut.reverse())]
 let round=0;for(let i=0;i<hull.length;i++){const a=hull[i],b=hull[(i+1)%hull.length];round+=hypot(a[0]-b[0],a[1]-b[1])}
 return {round,hull}
}

/** Head circumference: the largest tape that lies just above the brows and above the ears.
 * @param {ArrayLike<number>} P - corners [mm]
 * @param {object} kit - result of `prepare` [none]
 * @param {number} fixed - optional height of the tape at the back; then nothing is searched [mm]
 * @returns {object} {round, height}: length and the height at the back that gave it [mm]
 * @equation golden section over the height at the back, from "1 mm above the ears" up to 30 mm above the brow line
 * @source TR-11/017: largest circumference, just above the brow ridges and the attachment of the ears
 * @limits see limits: measure-tape
 */
export function headRound(P,kit,fixed){
 const f=3*kit.spot.tape,b=3*kit.spot.back,fy=P[f+1],fz=P[f+2],by=P[b+1]
 const at=height=>{const y=by-fy,z=height-fz,l=hypot(y,z);return girth(P,kit.band,[0,fy,fz],[0,-z/l,y/l]).round}
 if(fixed!==undefined)return {round:at(fixed),height:fixed}
 let low=-Infinity;for(const i of kit.ear)low=max(low,fz+(P[3*i+2]+1-fz)*(by-fy)/(P[3*i+1]-fy))
 let high=max(fz+30,low+1);const g=(sqrt(5)-1)/2
 let a=high-g*(high-low),c=low+g*(high-low),p=at(a),q=at(c)
 while(high-low>.5){if(p>q){high=c;c=a;q=p;a=high-g*(high-low);p=at(a)}else{low=a;a=c;p=q;c=low+g*(high-low);q=at(c)}}
 return p>q?{round:p,height:a}:{round:q,height:c}
}

/** Bulge of the back of the head over a straight line, comparable with the bulge of a dry skull.
 * @param {ArrayLike<number>} P - corners [mm]
 * @param {object} kit - result of `prepare` [none]
 * @param {number[]} ear - right ear notch [mm]
 * @param {number} toBack - ear to back [mm]
 * @param {number} toTop - ear to top [mm]
 * @returns {number} bulge [mm]
 * @equation largest distance of the middle line, from lambda down to the bony point at the back (z = 12 on today's head), from the line lambda - opisthion, less 7 mm of soft tissue; opisthion = ear notch + (0.392 toBack, -0.216 toTop)
 * @source 09-E01: occipital subtense, Howells; soft tissue 5 to 7 mm: heads-data/howells_vault.py
 * @limits see limits: measure-bulge
 */
function bulge(P,kit,ear,toBack,toTop){
 const l=3*kit.spot.lambda,oy=ear[1]+.392*toBack,oz=ear[2]-.216*toTop,dy=P[l+1]-oy,dz=P[l+2]-oz,length=hypot(dy,dz)
 let most=-Infinity;for(const i of kit.curve)most=max(most,((P[3*i+1]-oy)*dz-(P[3*i+2]-oz)*dy)/length)
 return most-7
}

/** All measures that follow from the shape of a mesh.
 * @param {ArrayLike<number>} P - corners in the order of head.bin [mm]
 * @param {object} kit - result of `prepare` for today's mesh [none]
 * @param {number} tapeHeight - optional: keep the tape at this height at the back [mm]
 * @returns {object} one number per name in `shapeNames`, and `tapeHeight` [mm]
 * @equation see the list at the top of this file
 * @source NATICK/TR-11/017, TR-15/007, TR-89/044
 * @limits see limits
 */
export function measure(P,kit,tapeHeight){
 const at=i=>[P[3*i],P[3*i+1],P[3*i+2]],{spot}=kit,right=at(spot.tragionRight),left=at(spot.tragionLeft),brow=at(spot.glabella)
 let length=0,top=-Infinity,board=-Infinity,wide=[-Infinity,-Infinity],face=[-Infinity,-Infinity]
 for(const i of kit.back)length=max(length,hypot(P[3*i+1]-brow[1],P[3*i+2]-brow[2]))
 for(const i of kit.top)top=max(top,P[3*i+2])
 for(const i of kit.board)board=max(board,P[3*i+1])
 for(const i of kit.sides){const x=P[3*i];if(x>0)wide[0]=max(wide[0],x);else wide[1]=max(wide[1],-x)}
 for(const i of kit.cheeks){const x=P[3*i];if(x>0)face[0]=max(face[0],x);else face[1]=max(face[1],-x)}
 const tape=headRound(P,kit,tapeHeight),earToTop=top-right[2],earToBack=board-right[1]
 return {length,breadth:wide[0]+wide[1],earToTop,circumference:tape.round,earToBack,earBreadth:hypot(left[0]-right[0],left[1]-right[1],left[2]-right[2]),
  backBulge:bulge(P,kit,right,earToBack,earToTop),neck:girth(P,kit.throat,at(spot.adam),neckAxis,(x,s)=>s>-1).round,faceBreadth:face[0]+face[1],tapeHeight:tape.height}
}

/** Tape over the head from ear notch to ear notch.
 * @param {ArrayLike<number>} P - corners [mm]
 * @param {ArrayLike<number>} index - all triangles [none]
 * @param {number[]} right - right ear notch [mm]
 * @param {number[]} left - left ear notch [mm]
 * @param {number[]} over - point over which the tape runs, above or in front [mm]
 * @returns {number} length of the tight thread between the notches [mm]
 * @equation perimeter of the hull of the cut above both notches, less the straight line between them
 * @source TR-89/044: bitragion coronal arc (over the top), bitragion crinion arc (over the hairline)
 * @limits see limits: measure-tape. The plane holds the middle between the notches, not each notch: up to 1 mm on this mesh
 */
export function arcOver(P,index,right,left,over){
 const y=(right[1]+left[1])/2,z=(right[2]+left[2])/2,l=hypot(over[1]-y,over[2]-z),dy=(over[1]-y)/l,dz=(over[2]-z)/l
 // In the plane: x to the side, s towards the point `over`.
 const {hull}=girth(P,index,[0,y,z],[0,-dz,dy])
 const up=hull.filter(([,s])=>s>=0),ends=[[right[0],0],[left[0],0]],list=[...up,...ends].sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const chain=[];for(const c of list){while(chain.length>1){const a=chain[chain.length-2],b=chain[chain.length-1];if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>=0)chain.pop();else break}chain.push(c)}
 let sum=0;for(let i=1;i<chain.length;i++)sum+=hypot(chain[i][0]-chain[i-1][0],chain[i][1]-chain[i-1][1])
 return sum
}
