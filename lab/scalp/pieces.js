// Hair that no longer belongs to the head: a hair that came out or snapped, the part
// of a hair or of a loc beyond a cut. A hand can hold it. Otherwise it falls.
//
// A piece is a chain of points at fixed distances. Weight and air act on every point,
// the chain keeps its lengths, it wants its own shape back, and the head is in the way.
//
// Points are in head axes [mm], speeds in room axes [mm/s], time in s.
const {abs,ceil,cos,exp,hypot,max,min,sin,sqrt}=Math
// Working space.
const spot=[0,0,0]

/** Numbers of this file that are choices or small calculations.
 * @returns {object} {substeps: steps within one step of the engine [none]; passes: rounds in which the lengths are restored [none]; turns: how often lengths and head take turns within such a step at most [none]; dip: depth in the skin at which they stop [mm]; leave: way by which a point that starts inside the head is moved out per substep [mm]; hairDrag, locDrag: slowing by the air [1/s]; hairShape, locShape: part of the way back to its own shape per second [1/s]; low: height at which a falling piece is forgotten [mm]; longest: time after which it is forgotten [s]; grip: speed limit of a held point [mm/s]; most: number of pieces that are kept [none]}
 * @equation hairDrag = g / U, U = (w / (4 pi mu)) ln(7.4 / Re): a 65 um hair lying across its fall sinks at 0.33 m/s
 * @source slender body at low speed, Lamb 1911; hair weight from evidence.js, air 1.8e-5 Pa s
 * @limits piece-air, piece-shape, piece-alone, piece-gone
 */
export const choices={substeps:4,passes:14,turns:12,dip:.02,leave:.5,hairDrag:30,locDrag:.3,hairShape:60,locShape:6,low:-420,longest:30,grip:2250,most:64}

/** Everything this module cuts, freezes, fills in or assumes.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'piece-air',where:'stepPieces',what:'The air slows every piece in proportion to its speed, the same in all directions. A loose hair sinks at about 0.33 m/s.',why:'That is the speed of one straight hair that falls sideways. A curl or a hair that falls lengthways is up to twice as fast.',effect:'All loose hairs fall equally fast.',evidence:'derived'},
 {id:'piece-shape',where:'stepPieces',what:'A piece is pulled back to the shape that it had when it came off, at a fixed rate.',why:'It replaces the bending law of the hair, which is not needed for something that falls.',effect:'A long cut loc bends a little too evenly.',evidence:'assumption'},
 {id:'piece-touch',where:'stepPieces, choices.turns, choices.dip',what:'Lengths and the head take turns, up to twelve times per substep, until no point is deeper in the skin than 0.02 mm.',why:'Both can only be met at the same time after many turns.',effect:'A hair that lies on the head can dip into the skin by a few hundredths of a millimetre.',evidence:'derived'},
 {id:'piece-leave',where:'stepPieces, choices.leave',what:'A point that starts inside the head, such as the root of a hair that has just come out, leaves it at 0.5 mm per substep and gains no speed from that.',why:'It has slid out of its pore, which no longer exists for a loose piece.',effect:'For two pictures the root of a fallen hair can still lie in the skin.',evidence:'assumption'},
 {id:'piece-alone',where:'stepPieces',what:'Pieces touch the head, but not the locs, the shoulders or each other.',why:'Speed. Nothing later depends on where a piece lands.',effect:'A falling piece passes through other locs.',evidence:'assumption'},
 {id:'piece-fit',where:'fit',what:'The turn of a piece is found in up to four rounds per substep, starting from the turn of the substep before.',why:'Between two substeps a piece turns by a few degrees at most.',effect:'A piece that is spun faster than that lags behind by a fraction of a degree.',evidence:'derived'},
 {id:'piece-gone',where:'stepPieces, addPiece',what:'A piece is forgotten 420 mm below the middle of the head, 30 s after it came off, or when 64 newer ones need the room.',why:'It is out of the picture.',effect:'Hair on the floor is not kept. The diary still knows every lost hair.',evidence:'assumption'}
]

/** Turns a point from head axes into room axes.
 * @param {number[]} p - x, y, z in head axes [mm]
 * @param {object} head - {position, quaternion} of the head [mm, none]
 * @param {Float64Array} R - turn of the head, nine numbers by rows [none]
 * @param {number[]} out - receives the point [mm]
 * @returns {number[]} out [mm]
 * @equation R (p - c) + c + position, c = (0, 8, 53)
 * @source `advance` in lab/probes.js
 * @limits none
 */
function toRoom(p,head,R,out){
 const x=p[0],y=p[1]-8,z=p[2]-53,{position:t}=head
 out[0]=R[0]*x+R[1]*y+R[2]*z+t[0];out[1]=R[3]*x+R[4]*y+R[5]*z+t[1]+8;out[2]=R[6]*x+R[7]*y+R[8]*z+t[2]+53
 return out
}
/** Turns a point from room axes into head axes.
 * @param {number[]} p - x, y, z in room axes [mm]
 * @param {object} head - {position, quaternion} of the head [mm, none]
 * @param {Float64Array} R - turn of the head, nine numbers by rows [none]
 * @param {number[]} out - receives the point [mm]
 * @returns {number[]} out [mm]
 * @equation inverse of `toRoom`
 * @source geometry
 * @limits none
 */
function toHead(p,head,R,out){
 const {position:t}=head,x=p[0]-t[0],y=p[1]-t[1]-8,z=p[2]-t[2]-53
 out[0]=R[0]*x+R[3]*y+R[6]*z;out[1]=R[1]*x+R[4]*y+R[7]*z+8;out[2]=R[2]*x+R[5]*y+R[8]*z+53
 return out
}
/** Rotation matrix of the head.
 * @param {number[]} q - unit quaternion x, y, z, w [none]
 * @returns {Float64Array} nine numbers by rows [none]
 * @equation standard
 * @source geometry
 * @limits none
 */
function matrixOf([x,y,z,w]){
 return Float64Array.of(1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y))
}

/** Makes a loose piece.
 * @param {object} options - what came off [see below]
 * @param {string} options.id - name of the piece [none]
 * @param {string} options.kind - 'hair' or 'loc' [none]
 * @param {string} options.owner - loc that it came from [none]
 * @param {(number|null)} options.serial - number of the hair in the loc, null for a piece of a loc [none]
 * @param {number[][]} options.line - its points in head axes [mm]
 * @param {number} options.radius - half its thickness [mm]
 * @param {boolean} options.bulb - true when the root came out with it, at the first point [none]
 * @param {number} options.from - where it starts along the hair or loc that it was part of [mm]
 * @param {(number[][]|null)} options.speed - speed of every point in room axes, null for rest [mm/s]
 * @returns {object} piece: the options, and shape, lengths, velocity, turn, age
 * @equation lengths = distances of neighbouring points
 * @source this file
 * @limits a piece needs two points at different places
 */
export function makePiece({id,kind,owner,serial=null,line,radius,bulb=false,from=0,speed=null}){
 const points=line.map(p=>p.slice()),lengths=points.slice(1).map((p,i)=>hypot(p[0]-points[i][0],p[1]-points[i][1],p[2]-points[i][2]))
 if(points.length<2||lengths.some(x=>!(x>1e-7)))throw RangeError('A loose piece needs two points at different places')
 const middle=[0,1,2].map(k=>points.reduce((sum,p)=>sum+p[k],0)/points.length)
 return {id,kind,owner,serial,radius,bulb,from,line:points,shape:points.map(p=>p.map((x,k)=>x-middle[k])),lengths,velocity:speed?speed.map(v=>v.slice()):points.map(()=>[0,0,0]),turn:[0,0,0,1],age:0}
}

/** Adds a piece to those that are kept.
 * @param {object[]} pieces - loose pieces, oldest first; changed in place [none]
 * @param {object} piece - result of `makePiece` [none]
 * @returns {object} piece
 * @equation none, bookkeeping
 * @source this file
 * @limits piece-gone
 */
export function addPiece(pieces,piece){
 pieces.push(piece)
 while(pieces.length>choices.most)pieces.shift()
 return piece
}

/** Restores the lengths of a chain.
 * @param {number[][]} p - points; changed in place [mm]
 * @param {number[]} lengths - distances of neighbours [mm]
 * @param {number} fixed - number of a point that a hand holds, -1 for none [none]
 * @param {number} passes - number of rounds [none]
 * @returns {undefined} nothing
 * @equation every pair of neighbours moves along its line until the distance is right, both by half, or one of them alone when the other is held
 * @source position based dynamics, Müller et al. 2007
 * @limits after the rounds the chain is walked once, see `walk`, so its lengths are exact
 */
function straighten(p,lengths,fixed,passes){
 const last=lengths.length
 for(let round=0;round<passes;round++)for(let n=0;n<last;n++){
  const i=round&1?last-1-n:n,a=p[i],b=p[i+1],x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],d=hypot(x,y,z)||1e-9,f=(d-lengths[i])/d,wa=i===fixed?0:i+1===fixed?1:.5,wb=i+1===fixed?0:i===fixed?1:.5 // not a limit: guards 0/0
  a[0]+=wa*f*x;a[1]+=wa*f*y;a[2]+=wa*f*z;b[0]-=wb*f*x;b[1]-=wb*f*y;b[2]-=wb*f*z
 }
 walk(p,lengths,fixed)
}

/** Gives every piece of a chain exactly its length, once along the chain.
 * @param {number[][]} p - points; changed in place [mm]
 * @param {number[]} lengths - distances of neighbours [mm]
 * @param {number} fixed - number of a point that a hand holds, -1 for none [none]
 * @returns {undefined} moves all points but the one from which it starts
 * @equation from the held point outwards, or from the first one: next = this + length x direction to the old next
 * @source geometry
 * @limits none
 */
function walk(p,lengths,fixed){
 const last=lengths.length,start=max(0,fixed) // not a limit: without a hand the chain is walked from its first point
 for(const way of [1,-1])for(let i=start+way;i>=0&&i<=last;i+=way){
  const a=p[i-way],b=p[i],x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],d=hypot(x,y,z)||1e-9,f=lengths[way>0?i-1:i]/d // not a limit: guards 0/0
  b[0]=a[0]+f*x;b[1]=a[1]+f*y;b[2]=a[2]+f*z
 }
}

/** Turns the stored shape of a piece so that it lies best over its points.
 * @param {object} piece - loose piece; its turn is updated [none]
 * @param {number[][]} p - points now, in the axes of the turn [mm]
 * @returns {object} {middle, M}: middle of the points [mm], matrix of the turn by columns [none]
 * @equation w = sum(M_k x A_k) / (|sum(M_k . A_k)| + small), turn <- exp(w) turn, A = sum p shape^T
 * @source Müller, Bender, Chentanez and Macklin 2016, a robust method to extract the rotational part of deformations
 * @limits piece-fit
 */
function fit(piece,p){
 const {shape}=piece,middle=[0,0,0],A=new Float64Array(9)
 for(const q of p)for(let k=0;k<3;k++)middle[k]+=q[k]/p.length
 for(let i=0;i<p.length;i++)for(let a=0;a<3;a++)for(let b=0;b<3;b++)A[3*b+a]+=(p[i][a]-middle[a])*shape[i][b]
 let M
 for(let round=0;round<4;round++){
  const R=matrixOf(piece.turn);M=[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]]
  let x=0,y=0,z=0,down=1e-9
  for(let c=0;c<9;c+=3){
   x+=M[c+1]*A[c+2]-M[c+2]*A[c+1];y+=M[c+2]*A[c]-M[c]*A[c+2];z+=M[c]*A[c+1]-M[c+1]*A[c]
   down+=M[c]*A[c]+M[c+1]*A[c+1]+M[c+2]*A[c+2]
  }
  x/=abs(down);y/=abs(down);z/=abs(down)
  const angle=hypot(x,y,z)
  if(angle<1e-9)break
  const s=sin(angle/2)/angle,[a,b,c,d]=[x*s,y*s,z*s,cos(angle/2)],[e,f,g,h]=piece.turn,q=[d*e+a*h+b*g-c*f,d*f-a*g+b*h+c*e,d*g+a*f-b*e+c*h,d*h-a*e-b*f-c*g],size=hypot(...q)
  piece.turn=q.map(v=>v/size)
 }
 return {middle,M}
}

/** Lets time pass for all loose pieces.
 * @param {object[]} pieces - loose pieces; changed in place, gone ones are taken out [none]
 * @param {object} before - {position, quaternion} of the head at the start of the step [mm, none]
 * @param {object} head - the same at its end [mm, none]
 * @param {number} gravity - weight per mass [m/s2]
 * @param {number} dt - length of the step [s]
 * @param {(object|null)} hand - {id, index, target}: piece in a hand, its held point, place of the hand in head axes [none, none, mm]
 * @param {(Function|null)} touch - touch(p, r) moves a point of radius r out of the head [mm]
 * @returns {boolean} true when there are any pieces
 * @equation what starts inside the head is moved out first; then v' = (v + g dt) / (1 + k dt), x' = x + v' dt, then shape, and lengths and head in turns; v = change of place / dt
 * @source position based dynamics, Müller et al. 2007; no speed from what overlapped before: Macklin et al. 2014, Unified particle physics, section 4.4
 * @limits piece-air, piece-shape, piece-touch, piece-leave, piece-alone, piece-gone
 */
export function stepPieces(pieces,before,head,gravity,dt,hand=null,touch=null){
 if(!pieces.length)return false
 const R0=matrixOf(before.quaternion),R1=matrixOf(head.quaternion),h=dt/choices.substeps,q=[0,0,0]
 /** Moves the points of a chain out of the head.
  * @param {number[][]} p - points in room axes; changed in place [mm]
  * @param {number} radius - half thickness of the chain [mm]
  * @param {number} held - number of the point that a hand holds, -1 for none [none]
  * @param {number} most - longest way of a point [mm]
  * @returns {number} how deep the deepest point was [mm]
  * @equation see `touch`; a point goes at most `most` along its way out
  * @source this file
  * @limits piece-leave
  */
 const out=(p,radius,held,most)=>{
  let deep=0
  for(let i=0;i<p.length;i++)if(i!==held){
   toHead(p[i],head,R1,q)
   if(!(touch(q,radius)>0))continue
   toRoom(q,head,R1,spot)
   const a=p[i],x=spot[0]-a[0],y=spot[1]-a[1],z=spot[2]-a[2],far=hypot(x,y,z),part=far>most?most/far:1
   deep=max(deep,far)
   a[0]+=part*x;a[1]+=part*y;a[2]+=part*z
  }
  return deep
 }
 for(const piece of pieces){
  const {lengths,velocity,kind,radius}=piece,held=hand?.id===piece.id?min(piece.line.length-1,max(0,hand.index)):-1,drag=kind==='hair'?choices.hairDrag:choices.locDrag // not a limit: a hand holds a point that exists
  const back=1-exp(-(kind==='hair'?choices.hairShape:choices.locShape)*h),p=piece.line.map(x=>toRoom(x,before,R0,[0,0,0])),old=p.map(x=>x.slice()),goal=held>=0?toRoom(hand.target,head,R1,[0,0,0]):null
  for(let n=0;n<choices.substeps;n++){
   if(touch)out(p,radius,held,choices.leave)
   for(let i=0;i<p.length;i++){
    const v=velocity[i]
    v[2]-=1000*gravity*h
    for(let k=0;k<3;k++){v[k]/=1+drag*h;old[i][k]=p[i][k];p[i][k]+=v[k]*h}
   }
   if(goal){
    // The hand moves its point, at a bounded speed.
    const a=old[held],way=goal.map((x,k)=>x-a[k]),far=hypot(...way),part=far>0?min(1,choices.grip*h/far):0
    for(let k=0;k<3;k++)p[held][k]=a[k]+part*way[k]
   }
   const {middle,M}=fit(piece,p)
   for(let i=0;i<p.length;i++)if(i!==held)for(let k=0;k<3;k++)p[i][k]+=back*(middle[k]+M[k]*piece.shape[i][0]+M[3+k]*piece.shape[i][1]+M[6+k]*piece.shape[i][2]-p[i][k])
   straighten(p,lengths,held,choices.passes)
   for(let turn=0;touch&&turn<choices.turns&&out(p,radius,held,Infinity)>choices.dip;turn++)straighten(p,lengths,held,choices.passes)
   for(let i=0;i<p.length;i++)for(let k=0;k<3;k++)velocity[i][k]=(p[i][k]-old[i][k])/h
  }
  for(let i=0;i<p.length;i++)toHead(p[i],head,R1,piece.line[i])
  piece.age+=dt
  piece.gone=held<0&&(piece.age>choices.longest||p.every(x=>x[2]<choices.low))
 }
 for(let i=pieces.length-1;i>=0;i--)if(pieces[i].gone)pieces.splice(i,1)
 return true
}

/** The part of a chain beyond a place along it.
 * @param {number[][]} line - points [mm]
 * @param {number} arc - length from the first point at which it is parted [mm]
 * @returns {object} {near, far}: points up to there and from there on; near or far is null when nothing is left on that side [mm]
 * @equation the parting point lies on the straight piece between two points
 * @source geometry
 * @limits ends shorter than 0.01 mm are dropped
 */
export function part(line,arc){
 let length=0
 if(!(arc>.01))return {near:null,far:line.map(p=>p.slice())}
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],d=hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
  if(length+d>arc){
   const t=(arc-length)/d,cut=a.map((x,k)=>x+t*(b[k]-x)),near=line.slice(0,i).map(p=>p.slice()),far=line.slice(i).map(p=>p.slice())
   if(t*d>.01)near.push(cut)
   if((1-t)*d>.01)far.unshift(cut.slice())
   return {near:near.length>1?near:null,far:far.length>1?far:null}
  }
  length+=d
 }
 return {near:line.map(p=>p.slice()),far:null}
}

/** Checks pieces that come from a file.
 * @param {*} pieces - what the file says [none]
 * @returns {boolean} true when every piece is complete and possible
 * @equation none, bookkeeping
 * @source `makePiece`; lengths may be off by 5 % and by three times the depth at which `stepPieces` stops
 * @limits places up to 5 m from the head are accepted
 */
export function validPieces(pieces){
 /** Is this a place that a piece can have?
  * @param {*} p - what the file says [mm]
  * @returns {boolean} true for three numbers, none further than 5 m from the middle [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits see `validPieces`
  */
 const place=p=>Array.isArray(p)&&p.length===3&&p.every(x=>Number.isFinite(x)&&abs(x)<5000)
 /** Is this a speed that a piece can have?
  * @param {*} v - what the file says [mm/s]
  * @returns {boolean} true for three numbers, none above 100 m/s [none]
  * @equation none, bookkeeping
  * @source this file
  * @limits see `validPieces`
  */
 const fast=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&abs(x)<1e5)
 /** Is this a whole piece, as `makePiece` makes them?
  * @param {*} t - what the file says [none]
  * @returns {boolean} true when every part of it is there and fits the others [none]
  * @equation lengths as measured on the line, within 5 % and 0.06 mm
  * @source `makePiece`
  * @limits see `validPieces`
  */
 const whole=t=>t&&typeof t.id==='string'&&(t.kind==='hair'||t.kind==='loc')&&typeof t.owner==='string'&&
  (t.serial===null||Number.isSafeInteger(t.serial)&&t.serial>=0)&&t.radius>0&&t.radius<20&&typeof t.bulb==='boolean'&&t.from>=0&&t.age>=0&&Array.isArray(t.line)&&t.line.length>1&&t.line.length<=8192&&t.line.every(place)&&
  Array.isArray(t.shape)&&t.shape.length===t.line.length&&t.shape.every(place)&&Array.isArray(t.velocity)&&t.velocity.length===t.line.length&&t.velocity.every(fast)&&
  Array.isArray(t.turn)&&t.turn.length===4&&abs(sqrt(t.turn.reduce((sum,x)=>sum+x*x,0))-1)<1e-6&&
  Array.isArray(t.lengths)&&t.lengths.length===t.line.length-1&&t.lengths.every((x,i)=>x>0&&abs(hypot(...t.line[i+1].map((v,k)=>v-t.line[i][k]))-x)<.05*x+3*choices.dip)
 return Array.isArray(pieces)&&pieces.length<=choices.most&&pieces.every(whole)
}

/** Number of points that a piece of a loc needs so that it bends like the loc did.
 * @param {number} length - length of the piece [mm]
 * @param {number} step - distance of the points of the loc [mm]
 * @returns {number} number of points, at least 3 [none]
 * @equation ceil(length / step) + 1
 * @source this file
 * @limits none
 */
export const pointsFor=(length,step)=>max(3,ceil(length/step-1e-9)+1) // not a limit: a chain of fewer than three points can't bend
