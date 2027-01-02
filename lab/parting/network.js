// Optional quasi-static experiment on explicitly chosen grips. Coordinates
// and lengths use mm. The dimensionless spring stiffness K acts on offset
// error divided by 1 mm. All force scales are illustrative. There is no
// scalp collision, friction law, shaft support, or inference of a knot.
//
// Each current hair is the reference for an energy sum L*(1 - u·t),
// where u and t are its old and new unit tangents. A grip adds
// K/2 * |B - A - delta|² and the driver contributes negative tip work.
// delta is the saved vector from A to B at formation. On a later day the
// caller supplies the new paths and material marks, retaining that vector.
// A reaction r acts at A and -r at B. Given these loads, each edge sees
// the downstream resultant f and minimizes its energy at t=(u+f)/|u+f|.
// We solve r/K - (B - A - delta) = 0 on all surviving grips at once.
// We test slip at the supplied state, without reconstructing the load path.
// A slipped grip is removed permanently from this solve. Its final force
// is zero, but its final offset error remains measurable.
const K=.1, tolerance=1e-12
const {sqrt,hypot,abs,max}=Math
const vector=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
const validId=id=>typeof id==='string'&&id.length>0
const unitInterval=x=>Number.isFinite(x)&&x>=0&&x<=1
const distance=(p,q)=>hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
const mark=(p,e,t)=>p[e].map((v,k)=>v+t*(p[e+1][k]-v))
const gap=(a,b,delta)=>b.map((v,k)=>v-a[k]-delta[k])
const dot=(a,b)=>{
 let r=0
 for(let i=0;i<a.length;i++)r+=a[i]*b[i]
 return r
}
const norm=(a,j)=>hypot(a[j],a[j+1],a[j+2])
function strand({id,points}){
 if(!validId(id)||!Array.isArray(points)||points.length<2||!points.every(vector))
   throw Error('A hair needs an ID and at least two finite 3D samples.')
 const rest=new Float64Array(4*(points.length-1))
 for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],L=distance(b,a),j=4*(i-1)
   if(!Number.isFinite(L)||L===0)throw Error('A hair segment has invalid length.')
   for(let k=0;k<3;k++)rest[j+k]=(b[k]-a[k])/L
   rest[j+3]=L
 }
 return {id,points,rest,nodes:new Map()}
}
// Split a force at an interior mark over its two vertices. Every edge
// between consecutive touched vertices sees the same total load. Cache
// one 3x3 tangent compliance per such interval for the linear solves.
function attach(h,e,t,j,sign){
 if(!h||!Number.isInteger(e)||e<0||e+1>=h.points.length||!unitInterval(t))
   throw Error('A grip has an invalid hair or material mark.')
 function add(vertex,weight){
   if(!vertex||!weight)return
   if(!h.nodes.has(vertex))h.nodes.set(vertex,[])
   h.nodes.get(vertex).push({j,w:sign*weight})
 }
 add(e,1-t);add(e+1,t)
 return mark(h.points,e,t)
}
function intervals(h){
 let begin=0
 h.blocks=[...h.nodes.keys()].sort((a,b)=>a-b).map(end=>{
   const block={begin,end,terms:h.nodes.get(end)}
   begin=end
   return block
 })
 if(begin<h.points.length-1)h.blocks.push({begin,end:h.points.length-1,terms:[]})
}
function forces(h,r,linear){
 let x=linear?0:h.tip[0],y=linear?0:h.tip[1],z=linear?0:h.tip[2]
 for(let m=h.blocks.length-1;m>=0;m--){
   const block=h.blocks[m]
   for(const {j,w} of block.terms){
     x+=w*r[j];y+=w*r[j+1];z+=w*r[j+2]
   }
   block.x=x;block.y=y;block.z=z
 }
}
// The derivative of the normalized tangent is (I - t tᵀ)/|u+f|.
// Prefix sums recover every marked displacement. The transposed force
// map gathers displacements with the same interpolation and signs.
function response(h,r,out,linear,points){
 forces(h,r,linear)
 let dx=0,dy=0,dz=0
 const rest=h.rest
 for(const b of h.blocks){
   const {x,y,z}=b
   if(linear){
     dx+=b.xx*x+b.xy*y+b.xz*z
     dy+=b.xy*x+b.yy*y+b.yz*z
     dz+=b.xz*x+b.yz*y+b.zz*z
   }else{
     let xx=0,yy=0,zz=0,xy=0,xz=0,yz=0
     for(let i=b.begin;i<b.end;i++){
       const j=4*i,u=rest[j],v=rest[j+1],w=rest[j+2],L=rest[j+3]
       const a=u+x,c=v+y,d=w+z,m=sqrt(a*a+c*c+d*d)
       if(!(m>1e-12&&Number.isFinite(m)))return false
       const X=a/m,Y=c/m,Z=d/m,q=L/m
       if(x||y||z){
         dx+=L*(X-u);dy+=L*(Y-v);dz+=L*(Z-w)
       }
       if(points){
         const p=h.points[i+1]
         points.push([p[0]+dx,p[1]+dy,p[2]+dz])
       }else{
         xx+=q*(1-X*X);yy+=q*(1-Y*Y);zz+=q*(1-Z*Z)
         xy-=q*X*Y;xz-=q*X*Z;yz-=q*Y*Z
       }
     }
     Object.assign(b,{xx,yy,zz,xy,xz,yz})
   }
   if(out)for(const {j,w} of b.terms){
     out[j]+=w*dx;out[j+1]+=w*dy;out[j+2]+=w*dz
   }
 }
 return true
}

export function solveBundle(hairs,links,{driver=null,axis=null,load=0,limit=.05}={}){
 if(!Array.isArray(hairs)||!Array.isArray(links))
   throw Error('Supply arrays of hair paths and grips.')
 if(![load,limit].every(x=>Number.isFinite(x)&&x>=0&&x<=.2))
   throw Error('Use a load and grip limit between 0 and 0.2.')
 const paths=hairs.map(strand),byId=new Map(paths.map(h=>[h.id,h]))
 if(byId.size!==paths.length)throw Error('Hair IDs must be unique.')
 if(driver!=null&&!byId.has(driver))throw Error('Unknown driver hair.')
 if(load&&(!byId.has(driver)||!vector(axis)||abs(hypot(...axis)-1)>1e-6))
   throw Error('A tip load requires a driver and unit pull direction.')
 for(const h of paths)h.tip=load&&h.id===driver?axis.map(a=>a*load):[0,0,0]
 const ids=new Set(),n=3*links.length,initial=new Float64Array(n)
 for(const [i,link] of links.entries()){
   const {id,a,b,edgeA,edgeB,alpha,beta,delta}=link
   if(!validId(id)||ids.has(id)||a===b||!vector(delta))throw Error('Invalid grip ID, hair pair or initial offset.')
   ids.add(id)
   const A=attach(byId.get(a),edgeA,alpha,3*i,1)
   const B=attach(byId.get(b),edgeB,beta,3*i,-1)
   initial.set(gap(A,B,delta),3*i)
 }
 paths.forEach(intervals)
 const off=new Uint8Array(links.length),slipped=[]
 const array=()=>new Float64Array(n)
 const r=array(),g=array(),trial=array(),step=array(),error=array(),p=array(),Hp=array()
 let iterations=0,residual=0
 function apply(x,out,linear){
   out.fill(0)
   for(const h of paths)if(!response(h,x,out,linear))return Infinity
   let peak=0
   for(let i=0;i<links.length;i++){
     const j=3*i
     if(off[i]){out.fill(0,j,j+3);continue}
     for(let k=j;k<j+3;k++)out[k]=x[k]+K*(out[k]-(linear?0:initial[k]))
     peak=max(peak,norm(out,j))
   }
   return peak
 }
 // Newton steps use conjugate gradients on I + K Mᵀ C M. C is positive
 // semidefinite. Neither a dense contact matrix nor a list of contact
 // pairs on the same hair is formed. Storage is linear in samples + links.
 function balance(){
   residual=apply(r,g,false)
   for(let it=0;it<40&&residual>tolerance;it++){
     if(!Number.isFinite(residual))break
     iterations++
     step.fill(0)
     for(let j=0;j<n;j++)p[j]=error[j]=-g[j]
     let square=dot(g,g),target=square*1e-12
     for(let count=0;count<Math.min(2*n,400)&&square>target;count++){
       apply(p,Hp,true)
       const curvature=dot(p,Hp)
       if(!(curvature>0))break
       const scale=square/curvature
       for(let j=0;j<n;j++){step[j]+=scale*p[j];error[j]-=scale*Hp[j]}
       const next=dot(error,error)
       for(let j=0;j<n;j++)p[j]=error[j]+next/square*p[j]
       square=next
     }
     const old=dot(g,g)
     let accepted=false
     for(let factor=1;factor>=1e-8;factor*=.5){
       for(let j=0;j<n;j++)trial[j]=r[j]+factor*step[j]
       const peak=apply(trial,g,false)
       if(peak<=tolerance||Number.isFinite(peak)&&dot(g,g)<old){
         r.set(trial);residual=peak;accepted=true;break
       }
     }
     if(!accepted)break
   }
   if(!(residual<=tolerance))throw Error('Grip equilibrium did not converge. Force residual '+residual+'.')
 }
 // Remove every over-limit grip in the same equilibrium together, then
 // redistribute. Each pass either finishes or removes at least one grip.
 // A grip that holds up to 0 is none, also where nothing pulls at it.
 for(;;){
   balance()
   const count=slipped.length
   for(let i=0;i<links.length;i++)if(!off[i]&&(norm(r,3*i)>limit||!limit)){
     off[i]=1;slipped.push(links[i].id);r.fill(0,3*i,3*i+3)
   }
   if(slipped.length===count)break
 }
 let maxEdgeErrorMm=0,maxPinDriftMm=0
 const solved=paths.map(h=>{
   const points=[h.points[0].slice()]
   if(!response(h,r,null,false,points))throw Error('Indeterminate hair tangent.')
   for(let i=1;i<points.length;i++)maxEdgeErrorMm=max(maxEdgeErrorMm,
     abs(distance(points[i],points[i-1])-h.rest[4*(i-1)+3]))
   maxPinDriftMm=max(maxPinDriftMm,distance(points[0],h.points[0]))
   return {id:h.id,points,tipMotionMm:distance(points.at(-1),h.points.at(-1))}
 })
 const final=new Map(solved.map(h=>[h.id,h.points]))
 const reactions=links.map(({id,a,b,edgeA,edgeB,alpha,beta,delta},i)=>{
   const A=mark(final.get(a),edgeA,alpha),B=mark(final.get(b),edgeB,beta)
   const e=gap(A,B,delta)
   if(!off[i])residual=max(residual,hypot(...e.map((v,k)=>K*v-r[3*i+k])))
   return {id,reactionMagnitude:norm(r,3*i),gapErrorMm:hypot(...e)}
 })
 if(!(residual<=2*tolerance&&Number.isFinite(maxEdgeErrorMm)))throw Error('Inconsistent final grip equilibrium.')
 return {hairs:solved,slipped,links:reactions,maxEdgeErrorMm,maxPinDriftMm,residual,iterations,status:'unresolved'}
}
