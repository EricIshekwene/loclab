// The parting in which every loc gets the same number of hair holes.
//
// The regular grids of lab/grid.js cut the scalp into pieces of about one size. Hair stands closer at the crown than at the temples,
// so their locs come out of different size. Somebody who wants locs of one size takes more scalp where the hair is thin. Here the
// borders are laid so that it comes out even: first the columns, then the rows in each column. A loc can have a share of its own
// (`shares` of the settings: 1.2 = a fifth more hair than the others), then the borders of the others move with it.
import {groupsOf} from '../scalp/follicle.js'
import {headOf} from './holes.js'
const {cos,floor,max,min,round}=Math

/** Outermost place of the grid from side to side [rad], as in lab/grid.js. */
const side=1.32
/** A border lies in the middle between the two groups on both sides of it. `sum` = running number of holes, in the order of `at`. */
function cutAt(at,sum,goal,low,high){let a=0,b=at.length;while(a<b){const m=(a+b)>>1;if(sum[m]<goal)a=m+1;else b=m}return a<=0?low:a>=at.length?high:(at[a-1]+at[a])/2}
const running=(list,of)=>{const sum=new Float64Array(list.length);let n=0;for(let i=0;i<list.length;i++){n+=of(list[i]);sum[i]=n}return sum}

/** Borders of one half of the head.
 * @param {object} s - settings of the case @param {number} sign - -1 for the L locs, 1 for the R locs @param {number} count - locs on this half @param {number} columns - how many columns they stand in
 * @param {(x:number)=>[number,number]} ends - front and back edge of the hair at a place from side to side [rad]
 * @param {(rows:number[],crown:number)=>string[][]} names - of the locs, by column and row, when `crown` is the row of the first column that lies on top of the head @param {number} top - front to back, where the top of the head is [rad]
 * @returns {{bounds:number[],rows:number[],cuts:number[][],ids:string[][]}} borders of the columns, rows in each of them, borders of the rows of each column [rad]
 */
export function evenHalf(s,sign,count,columns,ends,names,top){
 const {u,v,holes}=groupsOf(headOf(s)),all=[];for(let i=0;i<u.length;i++){const x=sign*u[i];if(x<0||x>=side)continue;const [front,end]=ends(x);if(v[i]>=front&&v[i]<end)all.push(i)}
 all.sort((a,b)=>sign*(u[a]-u[b]));const at=Float64Array.from(all,i=>sign*u[i]),sum=running(all,i=>holes[i]),total=sum.at(-1)
 const first=x=>{let a=0,b=at.length;while(a<b){const m=(a+b)>>1;if(at[m]<x)a=m+1;else b=m}return a}
 // Groups of a column between its front and back edge, from front to back. The edges are those at its middle, because a section is a rectangle on the map.
 const columnOf=(from,to)=>{const [front,end]=ends((from+to)/2),list=[];for(let k=0;k<u.length;k++){const x=sign*u[k];if(x>=from&&x<to&&v[k]>=front&&v[k]<end)list.push(k)}return list.sort((a,b)=>v[a]-v[b])}
 const lay=weights=>{
  const wanted=weights.map(w=>w.reduce((a,b)=>a+b,0)),whole=wanted.reduce((a,b)=>a+b,0);let parts=wanted.map(w=>w/whole),bounds,lists
  for(let round=0;round<4;round++){let n=0;bounds=[0,...parts.slice(0,-1).map(p=>cutAt(at,sum,(n+=p)*total,0,side)),side];lists=wanted.map((_,c)=>columnOf(bounds[c],bounds[c+1]));const has=lists.map(l=>l.reduce((a,i)=>a+holes[i],0)),all=has.reduce((a,b)=>a+b,0);parts=parts.map((p,c)=>p*wanted[c]/whole*all/max(1,has[c]));const q=parts.reduce((a,b)=>a+b,0);parts=parts.map(p=>p/q)}
  const cuts=lists.map((list,c)=>{const [front,end]=ends((bounds[c]+bounds[c+1])/2),run=running(list,i=>holes[i]),places=Float64Array.from(list,i=>v[i]),most=run.at(-1)??0;let n=0;return [front,...weights[c].slice(0,-1).map(w=>cutAt(places,run,(n+=w)/wanted[c]*most,front,end)),end]})
  return {bounds,cuts}
 }
 // As many rows in a column as make its sections about square: its share of the hairs when the columns are cut as in the regular grid.
 const regular=Array.from({length:columns+1},(_,k)=>side*(.84*k/columns+.16*(k/columns)**3)),held=regular.slice(1).map((to,c)=>{const a=first(regular[c]),b=c===columns-1?at.length:first(to);return (b?sum[b-1]:0)-(a?sum[a-1]:0)})
 const rows=held.map(h=>max(3,round(count*h/total)));for(let d=count-rows.reduce((a,b)=>a+b);d;d-=Math.sign(d)){const e=rows.map((n,i)=>d<0&&n<=3?-1e6:Math.sign(d)*(count*held[i]/total-n));rows[e.indexOf(max(...e))]+=Math.sign(d)}
 const plain=lay(rows.map(n=>Array(n).fill(1)));let crown=0;while(crown<rows[0]-1&&plain.cuts[0][crown+1]<top)crown++
 const ids=names(rows,crown),own=s.shares??{};return {rows,ids,...(ids.flat().some(id=>own[id]>0&&own[id]!==1)?lay(ids.map(l=>l.map(id=>own[id]>0?own[id]:1))):plain)}
}
