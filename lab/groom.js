import * as T from 'three'
import {footprint,production} from './follicles.js'
import {regime,scratch,regrow,excursion} from './regrowth.js'
import {surface} from './grid.js'
const V=T.Vector3,{sin,cos,PI,min,max,round}=Math
const smooth=t=>(t=min(1,max(0,t)),t*t*(3-2*t))
// One swept, tapered ribbon per hair, with world-space width in mm. Distribution
// and curl draws are linked to the section, independent of zoom and view.
export function fibreSeed(h){
 let x=h.seed^0x6fd8ab
 return ()=>{x=x+0x6D2B79F5|0;let t=Math.imul(x^x>>>15,x|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}
}
export function rootedFibres(h,s,curve,R=fibreSeed(h),measureOnly=false){
 const start=h._start
 const reg=regime(h,s)
 // Contact can bend the entire section when only its neighbours grow.
 // Refit the stored contour budget even if this section produced nothing.
 const ageing=s.arealRoots&&start&&h.history&&(h.history.added>0||h.history.bound>0||
   h.line.length!==start.line.length||h.line.some((p,i)=>p.some((x,j)=>x!==start.line[i][j])))
 const budget=ageing?rootedFibres(start,{...s,...start.traits,ageDays:0,serviceDay:-1,separationDay:-1},new T.CatmullRomCurve3(start.line.map(p=>new V(...p))),fibreSeed(start),true):null
 const [u0,v0,w,b]=h.box,axis=new V(...h.n),base=new V(...h.p)
 const coord=(u,v)=>{
   let p=surface(u0+w*u,v0+b*v)
   p.x*=s.width;p.y=8+(p.y-8)*s.depth
   return p
 }
 const side=coord(.4,0).sub(coord(-.4,0)).normalize()
 const along=axis.clone().cross(side).normalize()
 const {width,height,area,clumps,hairs}=footprint(h,s)
 // Nominal synthetic visual density. No biology is estimated from a photo.
 // Head and crop share a material discretization. Resolution must not
 // depend on visibility, selected pair, viewport size, zoom or motion.
 // The 39-step path only reconstructs old files for compatibility.
 const N=Math.ceil(((s.patch||s.arealRoots&&!s.legacyHeadRecord)?104:39)*Math.max(1,s.growth/17))
 const n=measureOnly?0:hairs*(N+1)*2, p=new Float32Array(n*3),flow=new Float32Array(n*4),color=new Uint8Array(n*3)
 const index=new (n>65535?Uint32Array:Uint16Array)(measureOnly?0:6*N*hairs),joint=new Float32Array(n*2)
 const uv=new Float32Array(n*2)
 const g=new T.BufferGeometry()
 const follicles=new Float32Array(3*hairs),diameters=new Float32Array(hairs)
 const edge=s.arealRoots?.471:.47-.050*s.part
 const lengths=new Float64Array(hairs),excursions=[],Q=scratch(N)
 let maxMismatch=0,freeEnds=0
 const ft=[],idx=[]
 // Shared scratch space for local frames. Keep the carrier smooth, without
 // feeding the fibre's own fast oscillations back into its normal.
 const spine=Array.from({length:N+1},()=>new V())
 const direction=new V(),normal=new V(),binormal=new V(),delta=new V()
 const span=max(1,round(.05*N))
 const exposed=max(0,s.growth-(h.history?.baseLoose??s.growth))
 const loosen=smooth(exposed/11)
 const resolution=max(1,s.growth/17)
 let ip=0,jp=0
 const limit=t=>max(-.487,min(.487,t)),wave=R()*6.28,hand=R()<.5?-1:1
 for(let tuft=0;tuft<clumps;tuft++){
   // Related neighbours with small independent offsets, slightly softened corners.
   const a=2*((tuft*.618033989+.067*R())%1)-1,c=2*((tuft*.414213562+.062*R())%1)-1,spread=R()
   const u=a*edge*(1-.066*c*c)+.011*sin(9*c+wave)
   const v=c*edge*(1-.065*a*a)+.013*cos(8*a-wave)
   const phase=R()*2*PI,turn=(.82+R()*1.48)*hand,high=.7+R()*1.8,group=R()*2-1
   const center=coord(u,v).sub(base)
   const phi=Math.atan2(center.dot(along),center.dot(side))
   const rise=1.06+group*(.19+.16*s.texture)-s.finish*.15
   const tint=R()**2
   // Illustrative shared lay for neighbouring follicles. Reuse the original
   // tuft draws so adding winding never moves a follicle or recolours a hair.
   const turns=min(5.25*resolution,(s.growth+5.7)/(4.1+.72*group-.48*s.curl))
   const coilRadius=(.27+.23*spread+.15*s.texture+.17*s.curl+.16*loosen)*(1.18-.38*s.finish)
   const tuftFoot=center.clone().add(base).addScaledVector(axis,-.16)
   for(let k=0;k<4;k++){
     const variation=(.61+.66*spread+.26*(1-s.finish))
     let fu=limit(u+(R()+R()-1)*variation/max(4,width)),fv=limit(v+(R()+R()-1)*variation/max(4,height))
     const serial=tuft*4+k
     const at=coord(fu,fv),du=coord(fu+.0002,fv).sub(coord(fu-.0002,fv)),dv=coord(fu,fv+.0002).sub(coord(fu,fv-.0002))
     const rootNormal=du.cross(dv).normalize().multiplyScalar(Math.sign(w))
     rootNormal.toArray(follicles,3*serial)
     let foot=at.clone().addScaledVector(rootNormal,s.arealRoots?0:-.16)
     const body=production(s,h,serial)
     const localExtra=body.produced-(h.history?.produced||0)
     const outgrowth=Math.max(0,s.growth+localExtra*(s.projection??.60))
     const baby=R()<.047+.05*s.frizz
     const reach=max(.01,min(.79,(outgrowth+(ageing&&!baby?Math.min(h.history.bound,body.produced*s.projection):0)+(baby?-2*R():2.7+R()*4.1))/h.L))
     const twist=turn+hand*(R()-.5)*.86,th=phi+.56*(R()-.5),wavePhase=phase+R()*1.38
     const curl=R()*15+12,amp=(.08+.33*R()+.23*s.frizz)*(1.3-.76*s.finish)*(baby?1.8:1)
     const gain=h.history?min(1,h.history.added/14):0
     const slack=gain*(1-s.projection)*(baby?.9:.65)
     const rad=h.r*(.62+.56*R()),lift=(high+R()*.4)*(1.32-.54*s.finish)
     const radius=.026+R()*.023,ink=2.8+5.4*tint+R()**3*4.8
     diameters[serial]=2*radius
     const endAngle=th+twist
     const end=curve.getPoint(reach)
     const tangent=curve.getTangent(reach)
     let U=side.clone().addScaledVector(tangent,-side.dot(tangent)).normalize()
     let B=tangent.clone().cross(U).normalize()
     const ring=U.clone().multiplyScalar(cos(endAngle)).addScaledVector(B,sin(endAngle))
     const finish=end.clone().addScaledVector(ring,rad*.62)
     for(let i=0;i<=N;i++){
       const t=i/N,z=baby?t*(.17+.36*spread):t
       const q=smooth(z**rise),theta=th+twist*z,sw=sin(PI*z),crimp=wavePhase+(curl+slack*16)*z+.47*sin(z*8+phase)
       const pt=foot.clone().lerp(finish,q)
       // Carry the gathered root along the centreline as the exposed
       // length grows, instead of cutting a chord through the scalp.
       if(gain>0&&sw>0){
         const mid=curve.getPoint(q*reach)
         pt.addScaledVector(mid.sub(base.clone().lerp(end,q)),gain)
       }
       // A raised, twisted gathering path, bending into the shaft tangent.
       let bend=rad*sw*(.17+.21*s.texture)
       pt.addScaledVector(side,cos(theta)*bend)
       pt.addScaledVector(along,sin(theta)*bend)
       pt.addScaledVector(axis,sw*lift+(baby?.75*t:0))
       pt.addScaledVector(tangent,-sw*z*z*1.24)
       spine[i].copy(pt)
       pt.addScaledVector(side,(amp+slack)*sin(crimp)*sw)
       pt.addScaledVector(along,(amp+slack)*cos(crimp)*sw)
       pt.addScaledVector(axis,sw*.3*amp*cos(crimp+1.2))
       ft[i]=pt;idx[i]=q*reach*(h.line.length-1)
     }
     // Parallel transport about the local gathering path. Four neighbours
     // travel together, with small differences in pitch and eccentricity.
     // The new term tapers away at both the foot and the shaft junction.
     const toTuft=tuftFoot.clone().sub(foot)
     const margin=.487-max(Math.abs(fu),Math.abs(fv))
     const pitch=max(.6,turns+localExtra*.11)*2*PI*(1+(curl-19.5)*(.004+.003*loosen))
     const lean=.66+.26*tint
     normal.copy(side)
     for(let i=1;i<=N;i++){
       const t=i/N,z=baby?t*(.17+.36*spread):t
       if(z>=.92)break
       direction.subVectors(spine[min(i+span,N)],spine[max(i-span,0)]).normalize()
       normal.addScaledVector(direction,-normal.dot(direction))
       if(normal.lengthSq()<1e-8)normal.crossVectors(direction,along)
       normal.normalize()
       binormal.crossVectors(direction,normal)
       const lifted=delta.subVectors(spine[i],foot).dot(axis)
       const release=smooth(z/.14)*smooth((.92-z)/.25)*smooth(lifted/1.1)
       const room=.16+.84*smooth(margin*7+z*1.8)
       const angle=phase+.52*(wavePhase-phase)+hand*(pitch*z+.48*sin(9*z+wavePhase)+.21*sin(15*z+th))
       const radius=coilRadius*release*room*(1+.17*cos(18*z+phase)+.12*sin(11*z+wavePhase))
       ft[i].addScaledVector(toTuft,release*(1-smooth(z**rise))*(.46+.2*s.texture))
         .addScaledVector(normal,radius*cos(angle))
         .addScaledVector(binormal,radius*lean*sin(angle))
     }
     // Round rare folds where crimp and the carrier bend in opposite
     // directions. Preserve both endpoints and every animation weight.
     for(let pass=0;pass<10;pass++){
       let rounded=false
       for(let i=1;i<N;i++){
         const a=direction.subVectors(ft[i],ft[i-1]),b=delta.subVectors(ft[i+1],ft[i])
         const dot=a.dot(b)
         if(dot>0&&dot*dot>=.14*a.lengthSq()*b.lengthSq())continue
         if(pass<3)ft[i].lerp(normal.lerpVectors(ft[i-1],ft[i+1],.5),dot>0?.46:.83)
         else{
           // A nearly closed curl needs a wider neighbourhood than one
           // segment. Blend over a short arc while keeping its ends fixed.
           const reach=pass<6?2:3,from=max(0,i-reach),to=min(N,i+reach)
           for(let j=from+1;j<to;j++)
             ft[j].lerp(normal.lerpVectors(ft[from],ft[to],(j-from)/(to-from)),.72)
         }
         rounded=true
       }
       if(!rounded)break
     }
     if(s.arealRoots){
       // Immediate emergence along a local surface normal before convergence.
       // Avoid a hard buried offset at the foot of every hair.
       for(let i=1;i<N;i++){
         const t=i/N,dist=delta.subVectors(ft[i],at).dot(rootNormal)
         const lift=smooth(t/.07)*(1-smooth((t-.12)/.24))
         if(lift>0&&dist<.18)ft[i].addScaledVector(rootNormal,lift*(.18-dist))
       }
     }
     let target=null
     if(s.arealRoots){

         // Part grooming changes the lay of the root, never the pore positions.
         for(let i=1;i<N;i++){
           const t=i/N,d=delta.subVectors(ft[i],at).dot(rootNormal)
           if(d<.03)ft[i].addScaledVector(rootNormal,.03-d)
           const inward=smooth(t/.18)*(1-smooth((t-.18)/.34))*(.035+.185*s.part)
           ft[i].addScaledVector(center,-inward)
         }
       if(ageing){
         const f=regrow(Q,h,s,ft,idx,rootNormal,side,along,body,budget[serial],
           {phase,twist,wave:wavePhase,fu,fv,th,serial,baby,group,spread,tuft,reach},reg)
         target=f.length
         if(f.escape>.6&&!baby)freeEnds++
       }
       if(baby)freeEnds++
       let length=0
       for(let i=1;i<=N;i++)length+=ft[i].distanceTo(ft[i-1])
       lengths[serial]=length
       if(target!==null)maxMismatch=max(maxMismatch,Math.abs(length-target))
       if(!measureOnly){
         const crossing=excursion(ft,h,s)
         if(crossing)excursions.push({serial,...crossing})
       }
     }
     const shades=Array.from({length:27},()=>R())
     if(measureOnly)continue
     for(let i=0;i<=N;i++){
       const t=i/N,dir=ft[min(i+1,N)].clone().sub(ft[max(0,i-1)]).normalize()
       const rad=radius*(.54+.46*smooth(t*15))*(1-(baby?.98:.79)*t**6)
       let level=ink*(.79+.23*sin(phase+t*16)+shades[round(t*26)]*.25)
       for(let lr of [-1,1]){
         ft[i].toArray(p,3*ip);dir.toArray(flow,4*ip);flow[4*ip+3]=lr*rad
         color[3*ip]=round(level*1.04);color[3*ip+1]=round(level*.84);color[3*ip+2]=round(level*.73)
         joint[ip*2]=idx[i];joint[ip*2+1]=s.row
         uv[ip*2]=(lr+1)/2;uv[ip*2+1]=t
         ip++
       }
       if(i>0){
        index[jp++]=ip-4;index[jp++]=ip-3;index[jp++]=ip-2
        index[jp++]=ip-2;index[jp++]=ip-3;index[jp++]=ip-1
       }
     }
   }
 }
 if(measureOnly)return lengths
 g.setIndex(new T.BufferAttribute(index,1))
 g.setAttribute('position',new T.BufferAttribute(p,3))
 g.setAttribute('uv',new T.BufferAttribute(uv,2))
 g.setAttribute('labIndex',new T.BufferAttribute(joint,2))
 g.setAttribute('flow',new T.BufferAttribute(flow,4))
 g.setAttribute('color',new T.BufferAttribute(color,3,true))
 g.userData={hairs,sections:1,segments:N*hairs,area,N,follicles,diameters,excursions,lengths,freeEnds,maxMismatch}
 return g
}
