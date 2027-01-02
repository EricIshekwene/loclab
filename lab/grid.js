import {shell,slots as standard} from './head-data.js'
import {surfaceGuard} from './skin-correction.js'
import {evenHalf} from './hair/even.js'
import {freely} from './hair/freely.js'
import {countedBy} from './hair/holes.js'
import {strayed,strayOf} from './hair/stray.js'
import {Vector3 as V} from 'three'
const {sin,cos,floor,round,min,max,abs}=Math
export function surface(x,a,refine=false){
 let X=(x+1.34)*50,Y=(a+1.12)*50,i=floor(X),j=floor(Y),r=X-i,t=Y-j,k=j*135+i,d=shell
 let z=(1-t)*((1-r)*d[k]+r*d[k+1])+t*((1-r)*d[k+135]+r*d[k+136])
 if(refine)z+=surfaceGuard(x,a)
 return new V(z*sin(x),8+z*sin(a)*cos(x),53+z*cos(a)*cos(x))
}
export function grid(box,n=7,refine=false){
 let [x,a,w,h]=box,arr=[]
 for(let y=0;y<n;y++)for(let i=0;i<n;i++)arr.push(surface(x+(i/(n-1)-.5)*w,a+(y/(n-1)-.5)*h,refine).toArray())
 return arr
}
export function adjacent(a,b){
 let [x,y,w,h]=a.box,[p,q,r,s]=b.box
 let U=(abs(w)+abs(r))/2-abs(x-p),V=(h+s)/2-abs(y-q)
 return a.id!==b.id&&((abs(U)<1e-6&&V>.02)||(abs(V)<1e-6&&U>.02))
}
/** Two sections cover a common piece of scalp. */
export const overlap=({box:a},{box:b})=>min(a[0]+abs(a[2])/2,b[0]+abs(b[2])/2)-max(a[0]-abs(a[2])/2,b[0]-abs(b[2])/2)>1e-6&&min(a[1]+a[3]/2,b[1]+b[3]/2)-max(a[1]-a[3]/2,b[1]-b[3]/2)>1e-6
/** A section: its piece of scalp, the point in its middle and the direction out of the skin there. */
export function sectionAt(id,box,seed){
 const [x,y]=box,normal=surface(x+.005,y).sub(surface(x-.005,y)).cross(surface(x,y+.005).sub(surface(x,y-.005))).normalize()
 return {id,p:surface(x,y).toArray(),n:normal.toArray(),box,seed,grid:grid(box)}
}
/** Front and back edge of the hair at a place from side to side, and where the top of the head begins, from front to back [rad]. */
const ends=x=>[-1.032-.017*abs(x),2.15-.23*(abs(x)/1.32)**3],top=.14233
const digits=n=>String(n).padStart(2,'0')
/** Name of a loc from its column and row. The one on top of the head in the first column is always the sixth, because most cases look at it. */
const nameOf=(sign,c,j,crown)=>(sign<0?'L':'R')+digits(c+1)+'.'+digits(c===0?(j===crown?6:j===5?crown+1:j+1):j+1)
/** Number of the even parting in `patterns` of settings.js: every loc gets the same number of hairs. */
export const evenly=3
/** Number of a head without parts in `patterns`: pieces of very different size, as chance wants it. */
export const unparted=4
/** Where no parts are, none can stray. */
const strays=s=>s.pattern===unparted?0:strayOf(s)
/** Two settings with the same text have the same grid. The even parting looks at the hair of the head. Where the parts of a hand lie, and where hair gathers without any, is the chance of the head. */
export const gridKey=s=>{const far=strays(s);return s.pattern===unparted?`${s.count} ${s.pattern} ${s.seed}`:s.pattern===evenly?JSON.stringify([s.count,s.pattern,s.seed,...countedBy(s),s.shares??null,...(far?[far]:[])]):s.count+' '+s.pattern+(far?` ${s.seed} ${far}`:'')}
/** Do the borders between the sections move when something else about the head changes? */
export const shifts=s=>s.pattern===evenly||s.pattern===unparted||strayOf(s)>0
/** Settings together with the share of hair that single locs shall have (`share` of their own values, see `fields` in design.js). Only the even parting takes it. */
export const withShares=(s,edits)=>{
 if(s.pattern!==evenly||!edits)return s
 const shares={};for(const [id,{share}] of Object.entries(edits))if(share>0&&share!==1)shares[id]=share
 return Object.keys(shares).length?{...s,shares}:s
}
/** Have both heads the same locs, so that what belongs to one of them still has a place? In the even parting the borders move with the hair of the head. As long as every column has as many locs as before, a name means the same loc. Without parts another seed is another head. */
export const sameLocs=(a,b)=>a.count===b.count&&a.pattern===b.pattern&&(a.pattern===evenly?gridKey(a)===gridKey(b)||namesOf(a)===namesOf(b):a.pattern!==unparted||gridKey(a)===gridKey(b))
const namesOf=s=>partition(s).map(c=>c.id).join()
const evens=new Map(),know=(key,slots)=>{while(evens.size>=8)evens.delete(evens.keys().next().value);evens.set(key,slots)}
/** The sections of a head: name, place, size and direction. @param {object} settings - count; pattern, see `patterns` in settings.js; how far the parts stray, see `strayOf`; for the even parting also what decides where the hair stands, and `shares`. Sections whose borders move with the head carry `even` */
export function partition(settings){
 const far=strays(settings)
 if(settings.pattern===unparted){const key=gridKey(settings);let slots=evens.get(key);if(!slots){slots=freely(settings.count,settings.seed,ends,top,sectionAt);know(key,slots)}return slots}
 if(far){const key=gridKey(settings);let slots=evens.get(key);if(!slots){slots=strayed(partition({...settings,'hair.partStray':0}),far,settings.seed,sectionAt);know(key,slots)}return slots}
 if(settings.count===134&&settings.pattern===0)return standard
 const {count,pattern}=settings,slots=[],cols=max(1,round(6*Math.sqrt(count/134))),even=pattern===evenly,key=even?gridKey(settings):''
 if(even&&evens.has(key))return evens.get(key)
 for(let sign of [-1,1]){
   const sum=sign===1?Math.ceil(count/2):floor(count/2)
   if(even){
    const {bounds,cuts,ids}=evenHalf(settings,sign,sum,cols,ends,(rows,crown)=>rows.map((n,c)=>Array.from({length:n},(_,j)=>nameOf(sign,c,j,crown))),top)
    ids.forEach((column,c)=>column.forEach((id,j)=>{const a=cuts[c][j],b=cuts[c][j+1];slots.push({...sectionAt(id,[sign*(bounds[c]+bounds[c+1])/2,(a+b)/2,sign*(bounds[c+1]-bounds[c]),b-a],2026+slots.length*394),even})}))
    continue
   }
   let bounds=Array.from({length:cols+1},(_,k)=>1.32*(.84*k/cols+.16*(k/cols)**3))
   let weights=bounds.slice(1).map((v,i)=>cos((v+bounds[i])/2)),total=weights.reduce((a,b)=>a+b)
   let rows=weights.map(w=>max(3,round(sum*w/total)))
   for(let d=sum-rows.reduce((a,b)=>a+b);d;d-=Math.sign(d)){
     let e=rows.map((v,i)=>d<0&&v<=3?-1e6:Math.sign(d)*(sum*weights[i]/total-v))
     rows[e.indexOf(max(...e))]+=Math.sign(d)
   }
   rows.forEach((n,c)=>{
    let x=sign*(bounds[c+1]+bounds[c])/2,w=sign*(bounds[c+1]-bounds[c]),[front,end]=ends(x)
    const cut=j=>front+(end-front)*(j+((j&&j<n)?(pattern===1&&c%2?.37:pattern===2?.16*sin(2.7*j+c*2):0):0))/n
    let crown=0;while(crown<n-1&&cut(crown+1)<top)crown++
    for(let j=0;j<n;j++){
      let y=(cut(j)+cut(j+1))/2,h=cut(j+1)-cut(j)
      slots.push(sectionAt(nameOf(sign,c,j,crown),[x,y,w,h],2026+slots.length*394))
    }
   })
 }
 if(even)know(key,slots)
 return slots
}
