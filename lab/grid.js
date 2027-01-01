import {shell,slots as standard} from './head-data.js'
import {surfaceGuard} from './skin-correction.js'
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
export function partition(settings){
 if(settings.count===134&&settings.pattern===0)return standard
 const {count,pattern}=settings,slots=[],cols=round(6*Math.sqrt(count/134))
 const digits=n=>String(n).padStart(2,'0')
 for(let sign of [-1,1]){
   const sum=sign===1?Math.ceil(count/2):floor(count/2)
   let bounds=Array.from({length:cols+1},(_,k)=>1.32*(.84*k/cols+.16*(k/cols)**3))
   let weights=bounds.slice(1).map((v,i)=>cos((v+bounds[i])/2)),total=weights.reduce((a,b)=>a+b)
   let rows=weights.map(w=>max(3,round(sum*w/total)))
   for(let d=sum-rows.reduce((a,b)=>a+b);d;d-=Math.sign(d)){
     let e=rows.map((v,i)=>d<0&&v<=3?-1e6:Math.sign(d)*(sum*weights[i]/total-v))
     rows[e.indexOf(max(...e))]+=Math.sign(d)
   }
   rows.forEach((n,c)=>{
    let x=sign*(bounds[c+1]+bounds[c])/2,w=sign*(bounds[c+1]-bounds[c])
    let front=-1.032-.017*abs(x),end=2.15-.23*(abs(x)/1.32)**3
    const cut=j=>front+(end-front)*(j+((j&&j<n)?(pattern===1&&c%2?.37:pattern===2?.16*sin(2.7*j+c*2):0):0))/n
    let crown=0;while(crown<n-1&&cut(crown+1)<.14233)crown++
    for(let j=0;j<n;j++){
      let y=(cut(j)+cut(j+1))/2,h=cut(j+1)-cut(j)
      let row=(c===0?(j===crown?6:j===5?crown+1:j+1):j+1)
      slots.push(sectionAt((sign<0?'L':'R')+digits(c+1)+'.'+digits(row),[x,y,w,h],2026+slots.length*394))
    }
   })
 }
 return slots
}
