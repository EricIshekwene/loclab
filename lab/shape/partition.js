// The hair sections of a head: today's sections, laid on another head and between other lines.
import {partition as todayPartition} from '../grid.js'
import {sideLimit,todayBack,todayFront} from './lines.js'
const {abs,min}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'part-steps',where:'partition',what:'Each column of sections begins and ends at the line in its middle, as today.',why:'Sections are boxes in the angles.',effect:'The edge steps from column to column. With strongly receded temples a step can reach 10 mm.',evidence:'derived'},
 {id:'part-same-number',where:'partition',what:'A larger scalp gets larger sections, not more of them.',why:'The number is a setting.',effect:'None, it is a choice.',evidence:'derived'}
]

/** Hair sections on a head.
 * @param {object} settings - {count, pattern} as in lab/grid.js [none]
 * @param {object} head - result of `headShape`; without it, or for today's head, today's function is used [none]
 * @returns {object[]} {id, p, n, box, seed, grid}: name, middle [mm], outward direction, [u, v, width, height] [rad], seed, 7 x 7 points [mm]
 * @equation v' = front' + (v - front)(back' - front') / (back - front) in every column
 * @source `partition` in lab/grid.js
 * @limits see limits
 */
export function partition(settings,head){
 const slots=todayPartition(settings)
 if(!head||head.usual)return slots
 const {surface,normal,lines}=head,columns=new Map()
 for(const s of slots){const k=s.box[0].toFixed(6),[,v,,h]=s.box,c=columns.get(k)??columns.set(k,{low:Infinity,high:-Infinity}).get(k);c.low=Math.min(c.low,v-h/2);c.high=Math.max(c.high,v+h/2)}
 return slots.map(s=>{
  const [u,v,w,h]=s.box,{low,high}=columns.get(u.toFixed(6)),at=min(abs(u),sideLimit),from=low+lines.front(at)-todayFront(at),to=high+lines.back(at)-todayBack(at),scale=(to-from)/(high-low)
  const box=scale===1&&from===low?s.box:[u,from+(v-low)*scale,w,h*scale],grid=[]
  for(let y=0;y<7;y++)for(let i=0;i<7;i++)grid.push(surface(box[0]+(i/6-.5)*box[2],box[1]+(y/6-.5)*box[3]))
  return {id:s.id,p:surface(box[0],box[1]),n:normal(box[0],box[1]),box:[...box],seed:s.seed,grid}
 })
}
