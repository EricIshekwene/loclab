// The path of the exposed portion of one material fibre, in millimetres.
// This is a constrained geometric scenario. It does not infer adhesion,
// knots, breakage or which two real locs would marry from elapsed time.
import {Vector3 as V} from 'three'
import {wearState} from './wear.js'
import {fieldLay} from './field-growth.js'
import {tuftPath} from './tufts.js'
const {min,max,sin,cos,PI,hypot}=Math
const ease=x=>(x=min(1,max(0,x)),x*x*(3-2*x))
const noise=x=>{let z=sin(x)*43758.5453;return z-Math.floor(z)}
export function regime(h,s){
 const day=s.ageDays||0,p=h.history,rate=p?.rate??s.rate
 const separated=s.separationDay>=0&&s.separationDay<=day?s.separationDay:0
 const gathered=p?.bound||0
 const open=max(0,(p?.added||0)-gathered)
 const loose=ease(open/(9.4+2.3*s.finish))
 const travel=ease(min(open,rate*(day-separated)*s.projection)/10.7)
 // A recorded gathering redistributes the visible contour toward the
 // existing shaft. New production below that neck gradually loosens it.
 const tight=ease(gathered/5)*(1-ease(max(0,day-(p?.serviceDay??day))*rate/15))
 const lay=new V(...h.line[Math.min(3,h.line.length-1)]).sub(new V(...h.p))
 lay.projectOnPlane(new V(...h.n).normalize()).normalize()
 if(s.coherentRoots&&s.wearDays){
  const {wear,spread,reach}=wearState(s)
  const take=1-(1-wear)*(1-loose*.72)
  return {loose:take,travel:spread,gathered,tight,lay,wear,reachMm:reach}
 }
 return {loose,travel,gathered,tight,lay}
}
export function scratch(n){
 return {original:Array.from({length:n+1},()=>new V()),broad:Array.from({length:n+1},()=>new V()),curl:Array.from({length:n+1},()=>new V()),
  probe:new V(),coarse:new Float64Array(3*n),fine:new Float64Array(3*n)}
}
// Arc of a chain with fixed endpoints is convex as offset amplitude varies.
// Start below the requested length and bracket its upper crossing. The answer
// is the middle of the interval that 25 halvings would end in. Newton steps
// find that interval in a few passes. When the crossing lies close to an end
// of it, or the steps did not settle, both ends are checked.
const halvings=25,cells=2**halvings
let slope=0
function span(a,b,n,f){
 let sum=0
 for(let i=0;i<n;i+=3){
  const x=a[i]+b[i]*f,y=a[i+1]+b[i+1]*f,z=a[i+2]+b[i+2]*f
  sum+=Math.sqrt(x*x+y*y+z*z)
 }
 return sum
}
// The same sum, with its change per unit of `f` in `slope`.
function sloped(a,b,n,f){
 let sum=0,rise=0
 for(let i=0;i<n;i+=3){
  const u=b[i],v=b[i+1],w=b[i+2],x=a[i]+u*f,y=a[i+1]+v*f,z=a[i+2]+w*f,length=Math.sqrt(x*x+y*y+z*z)
  sum+=length
  if(length>0)rise+=(x*u+y*v+z*w)/length
 }
 slope=rise
 return sum
}
function fit(base,detail,target,Q){
 const a=Q.coarse,b=Q.fine
 let n=0,p=base[0],u=detail[0],px=p.x,py=p.y,pz=p.z,ux=u.x,uy=u.y,uz=u.z
 for(let i=1;i<base.length;i++,n+=3){
  p=base[i];u=detail[i]
  const x=p.x,y=p.y,z=p.z,r=u.x,s=u.y,t=u.z
  a[n]=x-px;a[n+1]=y-py;a[n+2]=z-pz
  b[n]=r-ux;b[n+1]=s-uy;b[n+2]=t-uz
  px=x;py=y;pz=z;ux=r;uy=s;uz=t
 }
 let hi=1,most=span(a,b,n,hi)
 while(most<target&&hi<128)most=span(a,b,n,hi*=2)
 const least=most>=target?span(a,b,n,0):Infinity
 if(least<target){
  // A chain whose steps all bend alike is as long as the third side of a
  // right-angled triangle. That is a good first guess for the others.
  const cell=hi/cells
  let f=hi*Math.sqrt((target*target-least*least)/(most*most-least*least)),sure=false
  for(let k=0;k<12;k++){
   const at=sloped(a,b,n,f)
   if(!(slope>0))break
   const move=(at-target)/slope
   f=min(hi,max(0,f-move))
   if(Math.abs(move)<cell*.25){sure=slope*cell>1e-9*target;break}
  }
  let k=min(cells-1,max(0,Math.floor(f/cell)))
  const inside=f/cell-k
  if(sure&&inside>.01&&inside<.99)return ((k+1)*cell+k*cell)*.5
  for(let tries=0;tries<4;tries++){
   if(k&&!(span(a,b,n,k*cell)<target))k--
   else if(k<cells-1&&span(a,b,n,(k+1)*cell)<target)k++
   else return ((k+1)*cell+k*cell)*.5
  }
 }
 let lo=0
 for(let k=0;k<halvings;k++){
  const m=(lo+hi)*.5
  if(span(a,b,n,m)<target)lo=m;else hi=m
 }
 return (hi+lo)*.5
}
export function regrow(q,h,s,ft,idx,normal,side,along,body,budget,style,reg){
 if(s.fieldGrowth&&s.coherentRoots&&s.wearDays&&s.ageDays>0)
   reg=fieldLay(h,s,body,style,reg)
 if(s.coherentRoots)return tuftPath(q,h,s,ft,idx,normal,side,along,body,budget,style,reg,fit)
 const N=ft.length-1,start=ft[0],end=ft[N]
 const transition=ease(((h.history?.added||0)+reg.gathered)/9)
 for(let i=0;i<=N;i++)q.original[i].copy(ft[i])
 const radial=new V(...h.p)
 const {phase,twist,wave,fu,fv,th,serial,baby,group,spread,tuft,reach}=style
 const {loose,travel}=reg
 const tuftSeed=h.seed*.373+tuft*10.716
 const a=noise(tuftSeed+1),b=noise(tuftSeed+13),c=noise(tuftSeed+9),d=noise(h.seed+serial*6.11)
 // Regularity decays in patches. Nearby edge tufts share a field in
 // unwrapped scalp coordinates across both sides of a part.
 const x=(h.box[0]+fu*h.box[2])*96,y=(h.box[1]+fv*h.box[3])*96
 // Boundary field shared by neighbouring fields, evaluated at the
 // nearest cell edge. This lets neighbouring tufts meet in patches.
 const horizontal=Math.abs(fv)>Math.abs(fu)
 const X=horizontal?x:96*(h.box[0]+.5*Math.sign(fu)*h.box[2])
 const Y=horizontal?96*(h.box[1]+.5*Math.sign(fv)*h.box[3]):y
 const lobe=.49+.29*sin(.39*Y+.21*X)+.16*cos(.58*X-.19*Y)+.08*sin(.74*Y-.37*X)
 const edge=ease((max(Math.abs(fu),Math.abs(fv))-.12)/.26)
 const field=travel*edge*(.035+.88*ease((lobe-.31)/.51))
 const freed=loose*ease((.14+.25*edge+.09*group+.07*d-a)/.14)
 const length=budget+body.produced
 const scale=min(1.4,body.produced/20)
 const flow=th+1.45*(.5-b)+.28*(d-.5)
 const outward=side.clone().multiplyScalar(cos(flow)).addScaledVector(along,sin(flow))
 // A tuft travels toward its closest border as a group, with a small
 // lateral drift shared by follicles on either side of that border.
 const boundary=(horizontal?along:side).clone().multiplyScalar(horizontal?Math.sign(fv*h.box[2]):Math.sign(fu))
 // Avoid adding a large lateral arc on the side already swept out
 // by the guide. Preserve variation where adjacent sweeps meet.
 const aligned=ease((reg.lay.dot(boundary)-.14)/.79)
 const feather=field*(1-.61*aligned)
 outward.lerp(boundary,.80*feather).normalize()
 const cross=normal.clone().cross(outward).normalize()
 // Some edge hairs are no longer gathered all the way into the shaft.
 // Physical reach is bounded even when a paused hair falls short.
 const escape=freed*(.35+.65*scale)
 const tuftTip=start.clone().addScaledVector(outward,(.25+3.3*feather)*(.58+.65*c))
   .addScaledVector(cross,3*(b-.5)).addScaledVector(normal,2.1+scale*(1.9+5.2*b))
 if(baby)end.lerp(tuftTip,loose*.87)
 else end.lerp(tuftTip,min(.98,escape))
 const probe=q.probe,height=probe.subVectors(end,start).dot(normal)
 if(height<.35)end.addScaledVector(normal,.35-height)
 const maxChord=length*(.976-.061*loose)
 const targetDist=start.distanceTo(end)
 if(targetDist>maxChord)end.lerp(start,1-maxChord/targetDist)
 const chord=start.distanceTo(end)
 const {broad,curl}=q
 const binding=baby?0:reg.tight*min(1,maxChord/(targetDist||1))
 const neckT=min(.70,max(.25,(s.growth*.88+start.distanceTo(radial)*.74)/length))
 const neckS=min(.76,s.growth*.93/(reach*h.L))
 const helix=new V(),centre=new V(),next=new V()
 // Rotation accumulated as neighbouring roots are swept into the neck.
 // The pore, neck, shaft carrier and arc budget are left fixed. Directions
 // share the section winding sense, with local differences by tuft.
 const radialFoot=start.clone().sub(radial)
 const sweep=normal.clone().cross(radialFoot)
 const arcSign=twist<0?-1:1
 const bendAngle=arcSign*(.76+.68*b+.30*group)
 const waveCount=1.55+1.15*c
 const waveSize=.09+.19*spread+.06*d

 const arch=(.16+loose*(.24+.35*c))*scale
 const reachGain=(baby?0:1-escape)*min(1,maxChord/(targetDist||1))
 const spin=(twist<0?-1:1)*(1.4+length/(4.55+1.65*b))*(.97+.12*d)*min(1.32,1+aligned*loose*.24+binding*.14)
 const puff=arch*(.36+.59*a)+feather*scale*(2.15+2.65*b)
 const heady=.95+arch*(2.6+1.7*c)
 const liftScale=1+loose*(b-.5)
 const sway=.38+loose*(.6+1.4*c),bend=side.clone().multiplyScalar(cos(phase)).addScaledVector(along,sin(phase))
 const footEnd=probe.subVectors(end,start).dot(normal)
 for(let i=0;i<=N;i++){
   const t=i/N,sw=sin(PI*t),fall=1-ease((t-.24)/.66)
   const u=t*(.73+.27*t)*(1-.45*feather*fall),loc=2*PI*t,angle=wave+spin*loc+.8*sin(1.7*loc+phase)+.28*cos(4.2*loc+th)
   const point=broad[i].lerpVectors(start,end,u)
   // Low arcs return toward the lock at different heights. Preserve the
   // material inside the shaft when a service event moves the neck down.
   point.addScaledVector(outward,sw*(puff*fall*1.34+(.53+.48*a)*cos(th+twist*t)))
        .addScaledVector(cross,sw*(sway*sin(loc*(1+.7*b)+phase)+1.5*(d-.5)*loose))
        .addScaledVector(normal,sw*(heady*fall*liftScale+.37*cos(phase+1.4*loc)))
   const k=sw*(.55+.44*fall)*(.94+.20*sin(3*loc+phase))
   curl[i].copy(outward).multiplyScalar(cos(angle)*k)
        .addScaledVector(cross,k*(.86*sin(angle)+.14*cos(1.57*angle+d*2)))
        .addScaledVector(normal,k*(.60*sin(angle+.56)+.22*cos(angle*1.39+phase)))
        .addScaledVector(bend,k*(.43*sin(.43*angle+th)+.36*sin(.27*angle+wave)))
   // Carrier for animated skinning of the distal attachment.
   idx[i]+=(u*reach*(h.line.length-1)*reachGain-idx[i])*transition
   if(!baby){
    const rad=probe.subVectors(start,radial)
    rad.addScaledVector(normal,-rad.dot(normal))
    point.addScaledVector(rad,-sw*fall*(.15+(.13+.19*loose)*(1-feather))*(1-.5*escape))
   }
   if(binding>0&&i>0&&i<N){
     const neck=min(1,t/neckT),shaft=max(0,(t-neckT)/(1-neckT))
     const alongGuide=neckS*neck+(1-neckS)*shaft
     const m=alongGuide*reach*(h.line.length-1),j=Math.floor(m)
     centre.fromArray(h.line[j]).lerp(next.fromArray(h.line[j+1]),m-j)
     const theta=th+(twist<0?-1:1)*(1.55*neck+4.9*shaft)
     const wrap=(.19+.26*spread)*h.r*ease(neck)
     helix.copy(centre).addScaledVector(outward,wrap*cos(theta)).addScaledVector(cross,wrap*sin(theta))
     // A swept fan enters a smaller neck, then winds inside the cylinder.
     const rootArc=sin(PI*neck),wind=bendAngle*neck,fade=1-ease(neck)
     const phase0=2*PI*waveCount*neck+phase+.32*sin(11*neck+wave)
     helix.addScaledVector(radialFoot,fade*cos(wind)).addScaledVector(sweep,fade*sin(wind))
     helix.addScaledVector(normal,rootArc*(.98+.43*(a-.5)+.19*sin(phase0)))
          .addScaledVector(cross,rootArc*waveSize*cos(phase0))
          .addScaledVector(outward,rootArc*waveSize*.75*sin(phase0))

     const z=probe.subVectors(helix,start).dot(normal)
     if(z<.1)helix.addScaledVector(normal,.1-z)
     const tBind=binding*(1-ease((shaft-.64)/.36))
     point.lerp(helix,tBind)
     idx[i]+=(m-idx[i])*tBind
     curl[i].multiplyScalar(1-tBind*(.69-.60*ease((neck-.67)/.33)))
   }
 }
 const room=length-chord
 const broadLength=broad.reduce((s,p,i)=>i?s+p.distanceTo(broad[i-1]):0,0)
 if(broadLength>chord+room*.46){
   for(let i=0;i<=N;i++){
     const t=i/N
     ft[i].lerpVectors(start,end,t*(.73+.27*t))
     broad[i].sub(ft[i])
   }
   const k=fit(ft,broad,chord+room*.46,q)
   for(let i=0;i<=N;i++)broad[i].multiplyScalar(k).add(ft[i])
 }
 const k=fit(broad,curl,length,q)
 let clipped=false
 for(let i=1;i<N;i++){
   ft[i].copy(broad[i]).addScaledVector(curl[i],k)
   const z=probe.subVectors(ft[i],start).dot(normal),floor=min(.08,i/N*footEnd)
   // Reflection preserves more of a low coil than hard clamping.
   if(z<floor){ft[i].addScaledVector(normal,(floor-z)*1.65);clipped=true}
 }
 // As length first appears the old groom relaxes continuously. Refit
 // contour in the tangent directions, preserving both end constraints.
 if(transition<1){
   for(let i=1;i<N;i++)ft[i].lerp(q.original[i],1-transition)
   clipped=true
 }
 if(clipped){
   for(let i=0;i<=N;i++){
     broad[i].lerpVectors(start,end,i/N)
     curl[i].copy(ft[i]).sub(broad[i])
   }
   // Add only tangent displacement when restoring arc after contact.
   for(let i=1;i<N;i++){
     const z=curl[i].dot(normal)
     broad[i].addScaledVector(normal,z);curl[i].addScaledVector(normal,-z)
   }
   // Avoid a normal component longer than the material after blending.
   let zsum=0
   for(let i=1;i<=N;i++)zsum+=broad[i].distanceTo(broad[i-1])
   if(zsum>length){
     for(let i=1;i<N;i++){
       broad[i].lerpVectors(start,end,i/N)
       curl[i].copy(ft[i]).sub(broad[i])
     }
   }
   const gain=fit(broad,curl,length,q)
   for(let i=1;i<N;i++)ft[i].copy(broad[i]).addScaledVector(curl[i],gain)
 }
 return {length,escape}
}
// Trace excursions by angular projection, restricted to the first 10 mm
// of material. A projected crossing is never classified as an actual knot.
export function excursion(points,h,s){
 const [u,v,w,d]=h.box
 let reach=0
 for(let i=1;i<points.length;i++){
   const p=points[i]
   reach+=p.distanceTo(points[i-1])
   if(reach>10)break
   const x=p.x/s.width,y=(p.y-8)/s.depth,z=p.z-53
   const a=Math.atan2(x,Math.sqrt(y*y+z*z)),b=Math.atan2(y,z)
   if(Math.abs(a-u)>.5*Math.abs(w)+.001||Math.abs(b-v)>.5*d+.001)
     return {u:a,v:b,mm:reach}
 }
}
