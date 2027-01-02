// Parts that somebody has made by hand.
//
// The grids of lab/grid.js are drawn with a ruler. A hand with a comb misses the line: one part lies a little too far forward, the next
// one too close to it. So every border between two sections can stray from its place, by chance, and its two sections share the
// difference. The front, the back and the sides of the hair stay where they are, and so does the part in the middle of the head.
import {draw,purposes as P} from './random.js'
const {abs,min,sign}=Math

/** How far a border can stray at most when `hair.partStray` is 1, as a share of the narrower one of its two sections.
 * @source assumption. Nobody has measured how clean parts are; a border that misses its place by half a section would be another grid */
const farthest=.3
/** How far the parts of this head stray [0 to 1]. Only heads of real hairs have it: the older locs stay the ones that were saved. @param {object} s - settings of a case */
export const strayOf=s=>s['hair.on']&&s['hair.partStray']>0?s['hair.partStray']:0
/** A number for a column, always the same for this head. */
const place=(side,column)=>(side<0?0:512)+column

/** Moves the borders of a grid. Names and order stay.
 * @param {{id:string,box:number[],seed:number}[]} cells - sections of both halves of the head, each a box [u, v, width, height] whose width is negative on the left @param {number} far - see `strayOf` @param {number} seed - of the head
 * @param {(id:string,box:number[],seed:number)=>object} section - makes one section
 * @returns {object[]} sections that fill the same piece of scalp without gaps. They carry `even`: their borders move with the head
 */
export function strayed(cells,far,seed,section){
 const columns=new Map(),out=new Map();for(const c of cells){const key=sign(c.box[2])+' '+c.box[0].toFixed(9);columns.has(key)?columns.get(key).push(c):columns.set(key,[c])}
 /** Places of the borders between sections that lie one behind the other. The first and the last one stay. */
 const moved=(from,sizes,column,row)=>{const out=[from];let at=from;sizes.forEach((size,j)=>{at+=size;out.push(j===sizes.length-1?at:at+farthest*far*(2*draw(seed,P.parts,column(j+1),row(j+1))-1)*min(size,sizes[j+1]))});return out}
 for(const side of [-1,1]){
  const own=[...columns.values()].filter(l=>sign(l[0].box[2])===side).sort((a,b)=>abs(a[0].box[0])-abs(b[0].box[0])),sides=moved(0,own.map(l=>abs(l[0].box[2])),c=>place(side,c),()=>0)
  own.forEach((list,c)=>{
   const rows=[...list].sort((a,b)=>a.box[1]-b.box[1]),ends=moved(rows[0].box[1]-rows[0].box[3]/2,rows.map(r=>r.box[3]),()=>place(side,c),j=>j),[a,b]=[sides[c],sides[c+1]]
   rows.forEach((r,j)=>out.set(r.id,{...section(r.id,[side*(a+b)/2,(ends[j]+ends[j+1])/2,side*(b-a),ends[j+1]-ends[j]],r.seed),even:true}))
  })
 }
 return cells.map(c=>out.get(c.id))
}
