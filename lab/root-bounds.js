// Visibility of the complete root ribbons. A history length is a contour
// budget, and can exceed the actual diameter of the root cloud many times.
import {Vector3} from 'three'
const {min,max,abs,sqrt,hypot}=Math
const bounds=new WeakMap()

function stamp(g,b){
 const {position:p,labIndex:i,flow:f}=g.attributes
 b.p=p.id;b.pv=p.version;b.i=i.id;b.iv=i.version;b.f=f.id;b.fv=f.version
 return b
}

// One slot per guide interval. Slot zero is the pin index (no rotation).
// In either storage layout both ribbon sides share a centre and joint.
// Only IDs and versions are cached, never references to the large arrays.
export function rootBounds(g,joints){
 const {position,labIndex,flow}=g.attributes
 const old=bounds.get(g)
 if(old&&old.codes.length===joints&&old.p===position.id&&old.pv===position.version&&old.i===labIndex.id&&
   old.iv===labIndex.version&&old.f===flow.id&&old.fv===flow.version)return old
 const {packed,hairs,N}=g.userData,step=packed?1:2
 const p=position.array,index=labIndex.array,f=flow.array
 const cells=[],edges=new Set()
 let v=0
 for(let h=0;h<hairs;h++){
   let prev=-1
   for(let k=0;k<=N;k++,v+=step){
     const t=index[2*v],i=t===0?0:1+Math.floor(t)
     if(!(t>=0&&i<joints))return null
     const x=p[v*3],y=p[v*3+1],z=p[v*3+2]
     let b=cells[i]
     if(!b)b=cells[i]={i,x,y,z,X:x,Y:y,Z:z,width:0,weight:0}
     b.x=min(b.x,x);b.y=min(b.y,y);b.z=min(b.z,z)
     b.X=max(b.X,x);b.Y=max(b.Y,y);b.Z=max(b.Z,z)
     b.width=max(b.width,abs(f[4*v+3]))
     b.weight=max(b.weight,t)
     // A connecting strip can cross the screen with both ends offscreen.
     if(prev!==i&&prev>=0)edges.add(min(i,prev)*joints+max(i,prev))
     prev=i
   }
 }
 const out=stamp(g,{cells:cells.filter(Boolean),edges:[...edges],codes:new Uint8Array(joints)})
 bounds.set(g,out)
 return out
}
// Only for lossless ribbon duplication / compaction immediately after a
// measurement. Other changes (including transported positions) rescan.
export function sameCentres(g,b){if(b)stamp(g,b)}

// Clip planes in object coordinates, including the region from which a
// directional light can cast onto the viewport. Expand by a raster pixel,
// PCF kernel, shadow bias and numerical tolerance. Unsupported setups draw.
export function rootPlanes(camera,view,content,px){
 if(!camera.isOrthographicCamera||!(px>0))return null
 let world=content
 while(world.parent)world=world.parent
 const lamps=world.children.filter(l=>l.isLight&&l.castShadow)
 if(lamps.length>1||lamps.length&&!lamps[0].isDirectionalLight)return null
 let dx=0,dy=0,pad=1/px
 if(lamps.length){
   const light=lamps[0],s=light.shadow,c=s.camera
   const dir=light.getWorldPosition(new Vector3()).sub(light.target.getWorldPosition(new Vector3()))
   dir.transformDirection(camera.matrixWorldInverse)
   dx=dir.x;dy=dir.y
   pad+=abs(s.normalBias)+abs(s.bias)*(c.far-c.near)+
     (s.radius+2)*hypot((c.right-c.left)/s.mapSize.x,(c.top-c.bottom)/s.mapSize.y)/c.zoom
 }
 const m=view.elements,q=camera.projectionMatrix.elements
 const w=1/q[0],h=1/q[5],cx=-q[12]*w,cy=-q[13]*h
 const planes=[]
 function add(x,y){
   const a=x*m[0]+y*m[1],b=x*m[4]+y*m[5],c=x*m[8]+y*m[9]
   const limit=w*abs(x)+h*abs(y)+x*(cx-m[12])+y*(cy-m[13])+pad
   planes.push({a,b,c,limit,n:hypot(a,b,c)})
 }
 // A receiver anywhere in the frame can have a caster farther toward
 // the lamp, incl. a caster whose camera projection is offscreen.
 if(dx<=0)add(1,0)
 if(dx>=0)add(-1,0)
 if(dy<=0)add(0,1)
 if(dy>=0)add(0,-1)
 const d=hypot(dx,dy)
 if(d>0){add(-dy/d,dx/d);add(dy/d,-dx/d)}
 return planes
}

// A cubic Hermite guide is contained in the convex hull of its four
// Bezier controls. Its difference from the live guide has the same basis.
function axis(table,base,k,p,q,dst){
 const a=table[base],b=table[base+4]
 const c=a+(p?(b-table[base-4])/6:(b-a)/3)
 const d=b-(q?(table[base+8]-a)/6:(b-a)/3)
 const A=table[base+k],B=table[base+k+4]
 const C=A+(p?(B-table[base+k-4])/6:(B-A)/3)
 const D=B-(q?(table[base+k+8]-A)/6:(B-A)/3)
 dst[0]=min(a,b,c,d);dst[1]=max(a,b,c,d)
 dst[2]=min(A,B,C,D);dst[3]=max(A,B,C,D)
 dst[4]=min(A-a,B-b,C-c,D-d);dst[5]=max(A-a,B-b,C-c,D-d)
}
const X=new Float64Array(6),Y=new Float64Array(6),Z=new Float64Array(6)
function outside(cell,planes,table,base,k){
 let {x,y,z,X:u,Y:v,Z:w,width,i}=cell
 let scale=max(abs(x),abs(y),abs(z),abs(u),abs(v),abs(w))
 if(table){
   if(!i){
     const a=table[base+k]-table[base],b=table[base+k+1]-table[base+1],c=table[base+k+2]-table[base+2]
     x+=a;u+=a;y+=b;v+=b;z+=c;w+=c
   }else{
     const pos=base+4*(i-1),p=table[pos+3]>0,q=table[pos+3]<.999
     axis(table,pos,k,p,q,X);axis(table,pos+1,k,p,q,Y);axis(table,pos+2,k,p,q,Z)
     const r=hypot(max(abs(x-X[1]),abs(u-X[0])),max(abs(y-Y[1]),abs(v-Y[0])),max(abs(z-Z[1]),abs(w-Z[0])))
     // All offsets remain within r of the live guide under arbitrary
     // rotation. Also bound displacement about the measured box when the
     // bone barely moves. For normalized linear quaternion interpolation
     // the squared denominator is at least (min(norm²)+min(dot,norm²))/2.
     const j=pos+2*k
     let a=0,b=0,dot=0
     for(let l=j;l<j+3;l++){
       const A=table[l],B=table[l+4]
       a+=A*A;b+=B*B;dot+=A*B
     }
     const A=table[j+3],B=table[j+7],n=min(a+A*A,b+B*B)
     const den=.5*(n+min(n,dot+A*B))
     const t=min(1,cell.weight/1.75)
     const turn=2*r*t*t*(3-2*t)*(den>0?min(1,sqrt(max(a,b)/den)):1)
     x=max(X[2]-r,x+X[4]-turn);u=min(X[3]+r,u+X[5]+turn)
     y=max(Y[2]-r,y+Y[4]-turn);v=min(Y[3]+r,v+Y[5]+turn)
     z=max(Z[2]-r,z+Z[4]-turn);w=min(Z[3]+r,w+Z[5]+turn)
     scale+=r
   }
 }
 width+=.002+.00002*(scale+max(abs(x),abs(y),abs(z),abs(u),abs(v),abs(w)))
 let mask=0
 for(let j=0;j<planes.length;j++){
   const {a,b,c,limit,n}=planes[j]
   if(a*(a<0?u:x)+b*(b<0?v:y)+c*(c<0?w:z)>limit+width*n)mask|=1<<j
 }
 return mask
}

export function rootVisible(bounds,planes,table,row,joints){
 if(!bounds||!planes)return true
 const {codes,cells,edges}=bounds
 for(const cell of cells){
   const bits=outside(cell,planes,table,row*12*joints,4*joints)
   if(!bits)return true
   codes[cell.i]=bits
 }
 // Discard a strip only if BOTH endpoint cells lie outside a common
 // plane. This includes far apart indices and nonmonotonic attachments.
 for(const edge of edges)if(!(codes[Math.floor(edge/joints)]&codes[edge%joints]))return true
 return false
}
