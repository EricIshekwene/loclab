// A head without parts.
//
// Nobody has drawn a line with a comb: the hair is left alone, or twisted up by feel, and gathers where chance wants it. So the
// pieces of scalp from which one loc each grows are of very different size. They stand in no rows, and no border runs on from one
// to the next. The head is cut by chance into pieces that fill it without gaps: first into two, then each of these again, until
// there are as many as it has locs.
import {draw,bellAt,purposes as P} from './random.js'
import {angle,cos,exp,sin} from './mathx.js'
const {abs,max,min,round,sign,sqrt}=Math,asin=x=>angle(sqrt(1-x*x),x)

/** How far the pieces differ in size (standard deviation of ln, for two that lie beside each other), and how unequally a piece is shared out at a cut: between this share of its locs and the rest.
 * @source assumption. Makers of locs only say that nobody can promise the same size or shape (unice.com, blavity.com), and nobody has measured it. With .45 a tenth of them has less than half of the mean piece of scalp and a tenth more than 1.6 times as much */
const differ=.45,share=.3
/** A piece that is narrower than this share of its length would be a strip, and no loc grows from a strip. @source assumption */
const slim=.4
/** Outermost place from side to side [rad], as in lab/grid.js. */
const side=1.32

/** Sections of a head without parts.
 * @param {number} count - locs on the head @param {number} seed - of the head
 * @param {(u:number)=>number[]} ends - front and back edge of the hair at a place from side to side [rad] @param {number} top - front to back, where the top of the head is [rad]
 * @param {(id:string,box:number[],seed:number)=>object} section - makes one section
 * @returns {object[]} sections in the order of their names. L01.06 and R01.06 stand side by side on top of the head, as in every grid
 * @equation a piece with n locs is cut across its longer side into two with m and n - m of them, whose areas are as m e^(s z/sqrt m) to (n - m) e^(s z'/sqrt(n - m)); area on the head = cos u du dv
 */
export function freely(count,seed,ends,top,section){
 const pieces=[],front=-2,back=3;let number=0
 /** Front and back edge of a piece. Towards the sides the hair ends earlier at the back, so a cut from side to side stays inside the hair all the way. */
 const reach=([a,b,c,d])=>{const far=max(abs(a),abs(b));return [c===front?ends(far)[0]:c,d===back?ends(far)[1]:d]}
 const long=box=>{const [a,b]=box,[from,to]=reach(box),w=b-a,h=cos((a+b)/2)*(to-from);return max(w/h,h/w)}
 const halves=([a,b,c,d],across,part)=>{const [from,to]=reach([a,b,c,d]);if(across){const u=asin(sin(a)+part*(sin(b)-sin(a)));return [[a,u,c,d],[u,b,c,d]]}const v=from+part*(to-from);return [[a,b,c,v],[a,b,v,d]]}
 const cut=(box,n)=>{
  if(n===1){pieces.push(box);return}
  const k=number++,chance=which=>draw(seed,P.parts,1024+k,which),m=max(1,min(n-1,round(n*(share+(1-2*share)*chance(0))))),weigh=(x,which)=>x*exp(differ*bellAt(chance(which))/sqrt(x)),x=weigh(m,1),part=x/(x+weigh(n-m,2))
  const [a,b]=box,[from,to]=reach(box),wide=b-a>cos((a+b)/2)*(to-from);let best=null
  // Across the longer side and at the place that chance gives; where that leaves a strip, nearer to the middle or the other way round.
  for(const across of [wide,!wide])for(let q=0;q<=4;q++){const two=halves(box,across,part+(.5-part)*q/4),worst=max(long(two[0]),long(two[1]));if(!best||worst<best.worst&&best.worst>1/slim)best={two,worst}}
  cut(best.two[0],m);cut(best.two[1],n-m)
 }
 cut([-side,side,front,back],count)
 const boxes=pieces.map(([a,b,c,d])=>{const u=(a+b)/2,[f,e]=ends(u),low=c===front?f:c,high=d===back?e:d;return [u,(low+high)/2,(u<0?-1:1)*(b-a),high-low]})
 // Names: in columns from the middle to the side and from front to back, as in the grids with parts.
 const touch=(p,q)=>{const over=(x,w,y,z)=>min(x+abs(w)/2,y+abs(z)/2)-max(x-abs(w)/2,y-abs(z)/2),u=over(p[0],p[2],q[0],q[2]),v=over(p[1],p[3],q[1],q[3]);return abs(u)<1e-9?v:0}
 const holds=([u,v,w,h])=>abs(u)<=abs(w)/2&&abs(v-top)<=h/2,first=boxes.findIndex(holds),of=i=>sign(boxes[i][2]),beside=boxes.map((b,i)=>i===first||of(i)===of(first)?0:touch(boxes[first],b)),second=beside.indexOf(max(...beside))
 const names=new Map(),two=n=>String(n).padStart(2,'0')
 for(const s of [-1,1]){
  const own=boxes.map((_,i)=>i).filter(i=>of(i)===s).sort((i,j)=>abs(boxes[i][0])-abs(boxes[j][0])),crown=of(first)===s?first:second,columns=max(1,round(6*sqrt(count/134))),rows=Math.ceil(own.length/columns)
  // The one on top goes into the first column, whatever its distance from the middle.
  own.splice(own.indexOf(crown),1);own.unshift(crown)
  for(let c=0;c*rows<own.length;c++){const list=own.slice(c*rows,(c+1)*rows).sort((i,j)=>boxes[i][1]-boxes[j][1]);if(!c){list.splice(list.indexOf(crown),1);list.splice(5,0,crown)}list.forEach((i,j)=>names.set(i,(s<0?'L':'R')+two(c+1)+'.'+two(!c&&i===crown?6:j+1)))}
 }
 return [...names].sort(([,a],[,b])=>a<b?-1:1).map(([i,id],k)=>section(id,boxes[i],2026+k*394))
}
