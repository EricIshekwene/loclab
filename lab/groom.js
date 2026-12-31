import {resolution} from './capacity.js'
import {install,decode} from './transport.js'
import * as T from 'three'
import {footprint,production} from './follicles.js'
import {regime,scratch,regrow,excursion} from './regrowth.js'
import {attachmentAdvance,fieldOutgrowth} from './field-growth.js'
import {surface} from './grid.js'
const V=T.Vector3,{sin,cos,PI,min,max,round}=Math
const smooth=t=>(t=min(1,max(0,t)),t*t*(3-2*t))
// One swept, tapered ribbon per hair, with world-space width in mm. Distribution
// and curl draws are linked to the section, independent of zoom and view.
import {appearanceDraws,family,fibreSeed,pore,shadeDraws} from './tuft-seed.js'
export {fibreSeed} from './tuft-seed.js'
// A worker can process the same section at several ages. Cache only the
// measured, pre-regrowth contour, never a length from the rendered ribbon.
// Include the settled guide (which can move when another section is edited)
// and the complete measurement settings. Preserve signed zero in coordinates.
const contours=new Map()
function measuredContours(start,s,light){
 const zero={...s,...start.traits,ageDays:0,serviceDay:-1,separationDay:-1}
 const key=JSON.stringify([start.id,start.seed,start.box,start.p,start.n,start.line,
   start.L,start.r,start.history,zero,light.every,light.finest],(_,v)=>Object.is(v,-0)?'-0':v)
 let lengths=contours.get(key)
 if(lengths)contours.delete(key)
 else{
   const curve=new T.CatmullRomCurve3(start.line.map(p=>new V(...p)))
   lengths=rootedFibres(start,zero,curve,fibreSeed(start),true,light)
   if(contours.size>=160)contours.delete(contours.keys().next().value)
 }
 contours.set(key,lengths)
 return lengths
}
// `light` asks for a quick preview: only every so many tufts, with at most
// `finest` steps per hair and fewer smoothing passes. The hairs that are built
// keep their number and pore.
const exact={every:1,finest:Infinity},drawsPerTuft=8+4*(4+appearanceDraws+shadeDraws)
export function rootedFibres(h,s,curve,R=fibreSeed(h),measureOnly=false,light=exact){
 if(s.patch&&h.patchBoxes)s={...s,patchBoxes:h.patchBoxes}
 const start=h._start
 // The pore persists across cycles. A replacement starts with no
 // inherited distal contour. The old generation remains in the ledger.
 const reg=regime(h,s)
 // Contact can bend the entire section when only its neighbours grow.
 // Refit the stored contour budget even if this section produced nothing.
 const ageing=s.arealRoots&&start&&h.history&&(h.history.added>0||h.history.bound>0||h.history.renewals>0||
   h.line.length!==start.line.length||h.line.some((p,i)=>p.some((x,j)=>x!==start.line[i][j])))
 const budget=ageing?measuredContours(start,s,light):null
 const [u0,v0,w,b]=h.box,axis=new V(...h.n),base=new V(...h.p)
 const coord=(u,v)=>{
   let p=surface(u0+w*u,v0+b*v,s.coherentRoots&&s.wearDays>0)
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
 // Gathering fibers into a retwist never removes the lengths that must
 // be sampled. Retain the untreated material resolution after care.
 const N=min(resolution(h,s),light.finest)
 if(hairs*(N+1)>60000000)throw RangeError('Root geometry exceeds the single-section array budget. Use cycles or a shorter duration.')
 const n=measureOnly?0:hairs*(N+1)*2, p=new Float32Array(n*3),flow=new Float32Array(n*4),color=new Uint8Array(n*3)
 const index=new (n>65535?Uint32Array:Uint16Array)(measureOnly?0:6*N*hairs),joint=new Float32Array(n*2)
 const uv=new Float32Array(n*2)
 const g=new T.BufferGeometry()
 const freeMask=new Uint8Array(hairs)
 const follicles=new Float32Array(3*hairs),diameters=new Float32Array(hairs)
 const edge=s.arealRoots?.471:.47-.050*s.part
 const lengths=new Float64Array(hairs),excursions=[],Q=scratch(N)
 Q.passes=light.passes
 let maxMismatch=0,freeEnds=0
 const ft=Array.from({length:N+1},()=>new V()),idx=new Float64Array(N+1)
 // Shared scratch space for local frames. Keep the carrier smooth, without
 // feeding the fibre's own fast oscillations back into its normal.
 const spine=Array.from({length:N+1},()=>new V())
 const direction=new V(),normal=new V(),binormal=new V(),delta=new V(),midpoint=new V()
 // The material sampling and taper are identical for all hairs here.
 const taper=new Float64Array(N+1),tip=new Float64Array(N+1),babyTip=new Float64Array(N+1)
 const shades=new Float64Array(shadeDraws),matureProgress=new Float64Array(N+1),babyProgress=new Float64Array(N+1)
 const liftProfile=new Float64Array(N+1),inwardProfile=new Float64Array(N+1),sine=new Float64Array(N+1)
 for(let i=0;i<=N;i++){
   const t=i/N
   sine[i]=sin(PI*t)
   liftProfile[i]=smooth(t/.07)*(1-smooth((t-.12)/.24))
   inwardProfile[i]=smooth(t/.18)*(1-smooth((t-.18)/.34))*(.035+.185*s.part)
   if(measureOnly)continue
   taper[i]=.54+.46*smooth(t*15)
   tip[i]=1-.79*t**6;babyTip[i]=1-.98*t**6
 }
 const span=max(1,round(.05*N))
 const exposed=max(0,s.growth-(h.history?.baseLoose??s.growth))
 const loosen=smooth(exposed/11)
 const densityScale=max(1,s.growth/17)
 let ip=0,jp=0
 const wave=R()*6.28,hand=R()<.5?-1:1
 for(let tuft=0;tuft<clumps;tuft++){
   if(tuft%light.every){
     for(let i=0;i<drawsPerTuft;i++)R()
     ip+=8*(N+1)
     continue
   }
   // Related neighbours with small independent offsets, slightly softened corners.
   const {u,v,phase,turn,high,group,spread,tint}=family(R,tuft,edge,wave,hand)
   const center=coord(u,v).sub(base)
   const phi=Math.atan2(center.dot(along),center.dot(side))
   const rise=1.06+group*(.19+.16*s.texture)-s.finish*.15
   // Illustrative shared lay for neighbouring follicles. Reuse the original
   // tuft draws so adding winding never moves a follicle or recolours a hair.
   const turns=min(5.25*densityScale,(s.growth+5.7)/(4.1+.72*group-.48*s.curl))
   const coilRadius=(.27+.23*spread+.15*s.texture+.17*s.curl+.16*loosen)*(1.18-.38*s.finish)
   const tuftFoot=center.clone().add(base).addScaledVector(axis,-.16)
   // Mature hairs in the same tuft share the exponent of the gathering path.
   let haveProgress=false
   for(let k=0;k<4;k++){
     const variation=(.61+.66*spread+.26*(1-s.finish))
     const {fu,fv}=pore(R,u,v,variation,width,height)
     const serial=tuft*4+k
     const at=coord(fu,fv),du=coord(fu+.0002,fv).sub(coord(fu-.0002,fv)),dv=coord(fu,fv+.0002).sub(coord(fu,fv-.0002))
     const rootNormal=du.cross(dv).normalize().multiplyScalar(Math.sign(w))
     rootNormal.toArray(follicles,3*serial)
     let foot=at.clone().addScaledVector(rootNormal,s.arealRoots?0:-.16)
     const body=production(s,h,serial)
     if(s.cycling)body.produced=body.activeMm
     if(h._mat&&!measureOnly){
       const held=h._mat.held[serial],manual=h._mat.manual[serial]
       const hold=1-Math.exp(-(held+manual)/10)
       const seam=h._mat.interfaces?.find(e=>e.link.tufts.includes(tuft))
       body.felt={held,manual,hold,seam,weave:h._mat.weave?.[tuft]}
     }
     const localExtra=body.produced-(h.history?.attached??h.history?.produced??0)
     const outgrowth=fieldOutgrowth(h,s,body,tuft,serial)
     const wispy=R()<.047+.05*s.frizz
     const newborn=!!(body.generation&&!(body.serviceMm*s.capture>0))
     const baby=wispy||newborn
     const freeFraction=baby?1-(body.felt?.hold??0):0
     // A replacement begins with a free tip. Its path blends continuously
     // into the carrier using its own contact history, even without care.
     const reach=max(min(.01,3/h.L),min(.79,(outgrowth+(ageing&&(!baby||body.felt)?attachmentAdvance(h,s,body):0)+(baby?-2*R():2.7+R()*4.1))/h.L))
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
     // Given a measured budget, tuftPath replaces every interior point and
     // guide weight of a mature hair. Keep both endpoint computations exact
     // (including sin(PI)), and keep the full path for baby-hair weights.
     const endpointsOnly=s.coherentRoots&&!baby&&budget?.[serial]!=null
     const step=endpointsOnly?N:1
     const progress=baby?babyProgress:matureProgress
     const reuse=!baby&&haveProgress
     for(let i=0;i<=N;i+=step){
       const t=i/N,z=baby?t*(.17+.36*spread):t
       const q=reuse?progress[i]:smooth(z**rise),theta=th+twist*z,sw=baby?sin(PI*z):sine[i]
       const crimp=wavePhase+(curl+slack*16)*z+.47*sin(z*8+phase)
       const pt=ft[i].copy(foot).lerp(finish,q)
       // Carry the gathered root along the centreline as the exposed
       // length grows, instead of cutting a chord through the scalp.
       if(gain>0&&sw>0){
         const mid=curve.getPoint(q*reach,midpoint)
         pt.addScaledVector(mid.sub(delta.copy(base).lerp(end,q)),gain)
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
       progress[i]=q;idx[i]=q*reach*(h.line.length-1)
     }
     if(!endpointsOnly){
       if(!baby)haveProgress=true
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
         ft[i].addScaledVector(toTuft,release*(1-progress[i])*(.46+.2*s.texture))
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
           const dist=delta.subVectors(ft[i],at).dot(rootNormal)
           const lift=liftProfile[i]
           if(lift>0&&dist<.18)ft[i].addScaledVector(rootNormal,lift*(.18-dist))
         }
         // Part grooming changes the lay of the root, never the pore positions.
         for(let i=1;i<N;i++){
           const d=delta.subVectors(ft[i],at).dot(rootNormal)
           if(d<.03)ft[i].addScaledVector(rootNormal,.03-d)
           ft[i].addScaledVector(center,-inwardProfile[i])
         }
       }
     }
     let target=null
     if(s.arealRoots){
       if(ageing||s.coherentRoots&&!measureOnly){
         if(s.coherentRoots&&s.wearDays&&reg.tight&&baby)ft[N].lerp(finish,reg.tight)
         const f=body.generation&&body.activeMm<1.2?
           firstGrowth(ft,idx,foot,rootNormal,side,along,body.activeMm,phase,hand):
           regrow(Q,h,s,ft,idx,rootNormal,side,along,body,body.generation?0:budget?.[serial],
           {phase,twist,wave:wavePhase,fu,fv,th,serial,baby,group,spread,tuft,reach},reg)
         if(body.generation&&baby&&body.activeMm>=1.2&&body.activeMm<3.6){
           // Blend emerging and free-tip tangents continuously without
           // borrowing length from the day-zero generation.
           const t=smooth((body.activeMm-1.2)/2.4),ds=body.activeMm/N
           const root=Q.original
           firstGrowth(root,idx,foot,rootNormal,side,along,body.activeMm,phase,hand)
           const last=foot.clone(),d=new V(),e=new V()
           for(let j=1;j<=N;j++){
             d.subVectors(root[j],root[j-1]).normalize()
             e.subVectors(ft[j],last).normalize()
             last.copy(ft[j])
             ft[j].copy(ft[j-1]).addScaledVector(d.lerp(e,t).normalize(),ds)
           }
         }
         target=f.length
         if(f.escape>.6&&!baby){freeEnds++;freeMask[serial]=1}
       }
       if(freeFraction>.6){freeEnds++;freeMask[serial]=1}
       let length=0
       for(let i=1;i<=N;i++)length+=ft[i].distanceTo(ft[i-1])
       lengths[serial]=length
       if(target!==null)maxMismatch=max(maxMismatch,Math.abs(length-target))
       if(!measureOnly){
         const crossing=excursion(ft,h,s)
         if(crossing)excursions.push({serial,...crossing})
       }
     }
     for(let i=0;i<shadeDraws;i++)shades[i]=R()
     if(measureOnly)continue
     for(let i=0;i<=N;i++){
       const t=i/N,dir=direction.subVectors(ft[min(i+1,N)],ft[max(0,i-1)]).normalize()
       const rad=body.generation&&!body.activeMm?0:radius*taper[i]*(freeFraction===1?babyTip[i]:tip[i]+(babyTip[i]-tip[i])*freeFraction)
       const level=ink*(.79+.23*sin(phase+t*16)+shades[round(t*26)]*.25)
       // A ribbon pair shares every attribute except UV and signed width.
       const pos=ip*3,f=ip*4,j=ip*2,pt=ft[i]
       p[pos]=p[pos+3]=pt.x;p[pos+1]=p[pos+4]=pt.y;p[pos+2]=p[pos+5]=pt.z
       flow[f]=flow[f+4]=dir.x;flow[f+1]=flow[f+5]=dir.y;flow[f+2]=flow[f+6]=dir.z
       flow[f+3]=-rad;flow[f+7]=rad
       color[pos]=color[pos+3]=round(level*1.04)
       color[pos+1]=color[pos+4]=round(level*.84)
       color[pos+2]=color[pos+5]=round(level*.73)
       joint[j]=joint[j+2]=idx[i];joint[j+1]=joint[j+3]=s.row
       uv[j+2]=1;uv[j+1]=uv[j+3]=t
       ip+=2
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
 g.userData={hairs,freeMask,sections:1,segments:N*hairs,area,N,follicles,diameters,excursions,lengths,freeEnds,maxMismatch}
 if(h.feed&&h.rest&&h.line.every((p,i)=>p.every((v,k)=>v===h.rest[i][k])))
   install(g,h,s,decode(h.feed.xyz,hairs*(N+1)))
 return g
}

// Unattached emergence, integrating one unit tangent per equal arc step.
// A newly empty pore has zero contour and zero width until production starts.
function firstGrowth(ft,idx,foot,n,u,v,length,phase,sign){
 const count=ft.length-1,ds=length/count
 u=u.clone().projectOnPlane(n).normalize();v=n.clone().cross(u).normalize()
 ft[0].copy(foot);idx[0]=0
 for(let i=1;i<=count;i++){
   const x=(i-.5)*ds,tilt=.65*x,phi=phase+sign*1.7*(x-length)
   ft[i].copy(ft[i-1]).addScaledVector(n,cos(tilt)*ds)
     .addScaledVector(u,sin(tilt)*cos(phi)*ds).addScaledVector(v,sin(tilt)*sin(phi)*ds)
   idx[i]=0
 }
 return {length,escape:1}
}
