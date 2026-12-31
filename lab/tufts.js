// Deterministic, constrained shape hypothesis for a group of four neighbours.
// Internal units are mm. The production ledger and the pin never come from a
// style control. A length-constrained swept path is not a growth observation.
import {lockPath} from './lock-path.js'
import {surface} from './grid.js'
import {surfaceGuard} from './skin-correction.js'
import {Vector3 as V} from 'three'
const {sin,cos,PI,min,max,abs}=Math
const smooth=x=>(x=min(1,max(0,x)),x*x*(3-2*x))
const noise=x=>{const a=sin(x)*43758.5453;return a-Math.floor(a)}
// Shared with the material transport pass. The same family gets the
// same nominal curl pitch in the display worker and on a forward step.
export const pitchMm=(h,s,tuft)=>5.51+1.44*noise(h.seed*.373+tuft*10.716+13)-1.24*(h.traits?.curl??s.curl)
export const curlWindow=(N,pitch,length)=>pitch?max(1,Math.round(N*pitch*.36/max(.001,length))):0
const arc=line=>{
 let l=0
 for(let i=1;i<line.length;i++)l+=line[i-1].distanceTo(line[i])
 return l
}
// Support in the scalp parameterization. A root on a cut-out can hang
// freely past the rim or below the underside of the 2.5 mm patch.
export function deficit(p,s){
 const x=p.x/s.width,y=(p.y-8)/s.depth,z=p.z-53
 const yz=Math.sqrt(y*y+z*z),u=Math.atan2(x,yz),v=Math.atan2(y,z)
 if(u< -1.34||u>=1.34||v< -1.12||v>=2.20)return -Infinity
 const boxes=s.patchBoxes
 if(boxes?.length){
   let inside=false
   for(const b of boxes)if(abs(u-b[0])<=abs(b[2])*.5+1e-8&&abs(v-b[1])<=abs(b[3])*.5+1e-8){inside=true;break}
   if(!inside)return -Infinity
 }
 const r=surface(u,v)
 const d=Math.sqrt(r.x*r.x+(r.y-8)**2+(r.z-53)**2)-Math.sqrt(x*x+yz*yz)+surfaceGuard(u,v)
 return boxes?.length&&d>2.5?-Infinity:d
}
// Corrections are localized along arc length and use a smooth lift, so
// a curved scalp does not introduce a hard corner at the contact node.
function clearSurface(q,line,idx,n,s,length,fit){
 const N=line.length-1,start=line[0],end=line[N]
 const lifts=q.lifts??=new Float64Array(N+1)
 for(let pass=0;pass<4;pass++){
  lifts.fill(0)
  let any=false
  for(let i=1;i<N;i++){
   const d=deficit(line[i],s)+(s.cycling?.049*smooth(i*length/(N*.32))*smooth((N-i)*length/(N*.32)):0)
   if(d<.006)continue
   any=true
   const radius=max(2,Math.ceil((1.1+2.5*d)*N/length))
   for(let j=max(1,i-radius);j<=min(N-1,i+radius);j++){
    const value=(d+.05)*1.23*smooth(1-abs(i-j)/radius)*min(1,j/i,(N-j)/(N-i))
    lifts[j]=max(lifts[j],value)
   }
  }
  if(!any)return
  for(let j=1;j<N;j++)line[j].addScaledVector(n,lifts[j])
  resample(q,line,idx,N)
  soften(line,start,end,n,q,length,fit,idx)
 }
}
function resample(q,ft,idx,N){
 const {original}=q
 const arcLen=q.arcLen??=new Float64Array(N+1)
 const weights=q.weights??=new Float64Array(N+1)
 for(let i=0;i<=N;i++){
  original[i].copy(ft[i]);weights[i]=idx[i]
  if(i)arcLen[i]=arcLen[i-1]+original[i].distanceTo(original[i-1])
 }
 for(let i=1,j=1;i<N;i++){
  const d=arcLen[N]*i/N
  while(j<N&&arcLen[j]<d)j++
  const t=(d-arcLen[j-1])/max(1e-12,arcLen[j]-arcLen[j-1])
  ft[i].lerpVectors(original[j-1],original[j],t)
  idx[i]=weights[j-1]+(weights[j]-weights[j-1])*t
 }
}
function soften(line,start,end,n,q,target,fit,idx){
 const N=line.length-1,{probe,broad,curl}=q,a=new V(),b=new V()
 // Restore lost contour on the scale of a curl. Scaling the distance
 // from the pin-to-tip chord also scales the bend of the entire loc
 // after every smoothing pass and can pull a bound hair off its support.
 const window=curlWindow(N,q.pitch,target)
 // A quick preview asks for fewer passes.
 for(let pass=0,most=q.passes??75;pass<most;pass++){
  let changed=false
  for(let i=1;i<N;i++){
   a.subVectors(line[i],line[i-1]);b.subVectors(line[i+1],line[i])
   const d=a.dot(b)
   const sideSq=a.lengthSq()*b.lengthSq()
   // A 0.07 mm radius is a geometric guard for these 0.052–0.098 mm
   // diameter ribbons, not a measured constitutive bending threshold.
   if(d>0&&d*d>.65*sideSq&&line[i-1].distanceToSquared(line[i+1])*sideSq>.0196*(sideSq-d*d))continue
   const width=pass<7?1:pass<18?2:min(9,3+Math.floor((pass-18)/6)),lo=max(0,i-width),hi=min(N,i+width)
   for(let j=lo+1;j<hi;j++)
    line[j].lerp(probe.lerpVectors(line[lo],line[hi],(j-lo)/(hi-lo)),.59)
   changed=true
  }
  if(!changed&&pass>0)break
  if(pass%6===5)resample(q,line,idx,N)
  if(window){
   // Positive local averaging preserves the end constraints. Its
   // support shrinks to zero at the follicle and at the free tip.
   for(let i=0;i<=N;i++){
     const j=min(window,i,N-i)
     broad[i].lerpVectors(line[i-j],line[i+j],.5)
     curl[i].copy(line[i]).sub(broad[i])
   }
  }else for(let i=0;i<=N;i++){
   broad[i].lerpVectors(start,end,i/N)
   curl[i].copy(line[i]).sub(broad[i])
   const z=curl[i].dot(n)
   broad[i].addScaledVector(n,z);curl[i].addScaledVector(n,-z)
  }
  if(arc(broad)>target){
   for(let i=0;i<=N;i++){
    broad[i].lerpVectors(start,end,i/N)
    curl[i].copy(line[i]).sub(broad[i])
   }
  }
  const k=fit(broad,curl,target,q)
  for(let i=1;i<N;i++)line[i].copy(broad[i]).addScaledVector(curl[i],k)
 }
}
export function tuftPath(q,h,s,ft,idx,n,side,along,body,budget,style,reg,fit){
 const N=ft.length-1,start=ft[0],end=ft[N]
 const {phase,twist,wave,fu,fv,th,serial,baby,group,spread,tuft,reach}=style
 const {loose,travel,tight,lay,recruit=0,coil}=reg
 const {broad,curl,probe,original}=q
 const key=h.seed*.373+tuft*10.716
 const a=noise(key+1),b=noise(key+13),c=noise(key+9),d=noise(h.seed+serial*6.11)
 const length=budget==null?arc(ft):budget+body.produced
 const root=new V(...h.p)
 const radial=start.clone().sub(root).projectOnPlane(n)
 const sweep=n.clone().cross(radial)
 const sign=twist<0?-1:1
 const edge=smooth((max(abs(fu),abs(fv))-.15)/.28)
 const vEdge=abs(fv)>abs(fu)
 const border=(vEdge?along:side).clone().multiplyScalar(Math.sign(vEdge?fv*h.box[2]:fu))
 const across=n.clone().cross(border).normalize()
 // Both sides of a boundary evaluate the same field, in scalp coordinates.
 const X=96*(h.box[0]+(vEdge?fu:.5*Math.sign(fu))*h.box[2])
 const Y=96*(h.box[1]+(vEdge?.5*Math.sign(fv):fv)*h.box[3])
 const lobe=.49+.29*sin(.39*Y+.21*X)+.16*cos(.58*X-.19*Y)+.08*sin(.74*Y-.37*X)
 const hasWear=s.wearDays>0
 const feather=hasWear?0:travel*edge*smooth((lobe-.25)/.58)*(1-.56*smooth(lay.dot(border)))
 // Neighbouring tufts share a drifting region across the same edge. The
 // follicle remains fixed even when its free length lies in another cell.
 const lane=smooth((lobe+.15)/.98)
 const edgeZone=smooth((max(abs(fu),abs(fv))-.18+.096*recruit)/.235)
 const reachMm=reg.reachMm||0
 const relaxation=hasWear?smooth(travel*1.38)*smooth(s.mixMm/3):0
 const candidate=edgeZone*smooth((.49+.32*lane+.13*group+.09*d+.12*recruit-a)/.46)
 const releaseGate=smooth((relaxation*(.72+.28*lane)-.52*d)/(coil==null?.47:.64))
 const migrate=candidate*releaseGate
 const drift=reachMm*edgeZone*(.32+.76*lane)*(.78+.37*b)
 const depth=Math.min(1.65,body.produced/22)
 // Loose material deflects around other hairs and is less free to escape
 // out of a clump than the isolated strand comparison. The same pore
 // keeps its tendency and angular phase when the date changes.
 const flight=body.felt?.weave?.weight??0
 const cohesion=body.felt?(1-.52*smooth(s.cohesion/1.4))*(1-.66*flight):1
 const free=loose*smooth((.07+.095*edge+.060*group+.04*d-a)/.112)*min(1,.28+body.produced/23)
 const escape=cohesion*(1-(1-free)*(1-migrate))
 const stray=baby?max(loose*cohesion,escape):escape
 if(stray>0){
  const tip=start.clone().addScaledVector(border,.32+feather*(2.9+1.6*b))
     .addScaledVector(lay,2.6+4.3*c).addScaledVector(across,3.9*(b-.5))
     .addScaledVector(n,1.2+2.5*b+body.produced*(.07+.115*c))
  if(hasWear){
   const displaced=start.clone()
     .addScaledVector(border,min(length*.57,drift*(.88+.52*c)+edgeZone*relaxation*1.22))
     .addScaledVector(across,(c-.5)*(5.8+3.7*depth))
     .addScaledVector(n,min(length*.72,1.5+(2.2+4.3*b)*(.48+depth)))
   tip.lerp(displaced,max(migrate,smooth(drift/5)*.76))
   if(s.cycling){
    // Once an escape has sufficient contour, its own hanging tail can
    // follow the bent guide with an independent lateral offset. A long
    // fibre is not wound repeatedly onto a fixed point at the scalp.
    const advance=body.produced*s.projection
    const t=smooth((advance-7)/28),m=min(advance*(.56+.45*c),h.L*.98)*(h.line.length-1)/h.L
    const at=Math.floor(m),sag=new V(...h.line[at]).lerp(new V(...h.line[at+1]),m-at)
    sag.sub(root).multiplyScalar(.86).add(start)
       .addScaledVector(border,min(length*.42,drift+1.5*b)).addScaledVector(across,4*(d-.5))
    tip.lerp(sag,t)
   }
  }
  end.lerp(tip,stray)
 }
 let height=probe.subVectors(end,start).dot(n)
 const hanging=s.cycling||body.felt?smooth((body.produced*s.projection-12)/22):0
 if(height<.1)end.addScaledVector(n,(.1-height)*(1-hanging))
 const desired=start.distanceTo(end),cap=length*(.992-.046*loose)
 if(desired>cap)end.lerp(start,1-cap/desired)
 if(hasWear){
  for(let j=0;j<4;j++){
   const d=deficit(end,s)
   if(d<=0)break
   end.addScaledVector(n,1.3*(d+.04))
   const h=start.distanceTo(end)
   if(h>cap)end.lerp(start,1-cap/h)
  }
 }
 height=probe.subVectors(end,start).dot(n)
 let chord=start.distanceTo(end),room=max(0,length-chord)
 const tension=(1-.48*loose)*(.68+.32*s.finish)
 const breeze=(baby?.52:1)*(1-.75*escape)
 const shoulder=(.132+.145*a+.062*s.texture+.12*s.part)*tension*breeze*(1-.6*relaxation*edgeZone)
 const drive=sign*(.125+.08*b+.062*group+.12*tight)*breeze
 const lift=.63+.58*c+loose*(.72+1.05*b)
 const reachEnd=(h.line.length-1)*reach*(1-stray)*min(1,cap/max(.01,desired))
 const binding=hasWear?tight*(1-stray):0
 const follow=s.cycling||body.felt?smooth((body.produced*s.projection-10)/28):0
 const neckT=max(.18,min(.72,(s.growth*.8+radial.length()*.59)/length))
 const neckJ=min(reachEnd*.75,max(.05,s.growth*.83*(h.line.length-1)/h.L))
 const helix=new V(),joint=new V(),finishOffset=new V()
 function guide(out,m){
  const k=min(h.line.length-2,Math.floor(m))
  return out.fromArray(h.line[k]).lerp(joint.fromArray(h.line[k+1]),m-k)
 }
 if(binding>0)finishOffset.subVectors(end,guide(helix,reachEnd))
 const endTangent=new V(...h.line[min(h.line.length-1,Math.ceil(reach*(h.line.length-1)))])
   .sub(new V(...h.line[max(0,Math.ceil(reach*(h.line.length-1))-1)])).normalize()
 for(let i=0;i<=N;i++){
  const t=i/N,u=t*(.84+.16*t),sw=4*t*(1-t),early=1-smooth((t-.15)/.64)
  const dist=sw*early*feather
  // A low excursion, followed by gathering or escape. It is limited by
  // the contour budget below, including for hairs that produced nothing.
  // The scalp neighbourhood is a physical distance from the pore.
  // Defining the whole zone as a fraction of the total path previously
  // pulled the lateral excursion away from the part on long hairs.
  const arclength=t*length
  const prox=s.cycling?smooth(arclength/(6+4*b))*(1-smooth((arclength-13)/22))*smooth((length-arclength)/9):0
  const localDrift=sw*early+(1-sw*early)*prox*smooth((length-18)/42)
  const lobeShift=cohesion*drift*(1-.47*stray)*localDrift*(1.62+.49*group)
  const bow=sw*early*(reg.wear||0)*(1+depth)*(.55+1.16*b)
  const z=height*t*(1-t)*(.69*tension+.12)+sw*.19*height*(1-t)
  const point=broad[i].lerpVectors(start,end,u)
  point.addScaledVector(radial,-shoulder*sw*early)
       .addScaledVector(sweep,drive*sw*(.48+.52*early))
       .addScaledVector(n,sw*lift*early-z)
       .addScaledVector(border,dist*(2.2+1.5*a)+lobeShift)
       .addScaledVector(across,bow*sin(phase+3.2*t))
       .addScaledVector(n,bow*(.35+.52*d))
       .addScaledVector(across,dist*(c-.5)*1.9)
       .addScaledVector(endTangent,-sw*t*t*min(2.7,height*.24)*breeze)
       .addScaledVector(lay,sw*(.40+.43*b+loose*.49))
  // Escaping tips follow a loose, irregular axis. The long-wave
  // curvature is distinct from a strand's much tighter natural coils.
  const w=phase+2*PI*t
  point.addScaledVector(across,sw*(.20+1.68*stray+.29*loose)*sin(1.37*w+wave))
       .addScaledVector(n,sw*(.22+1.26*stray+.19*loose)*cos(1.15*w+th))
       .addScaledVector(border,sw*stray*.97*cos(1.42*w+phase))
  idx[i]=(baby&&loose===0?idx[i]:reachEnd*u)
  if(follow){
   // Transport the path along the bent guide. Subtract the corresponding
   // chord so neither endpoint changes. The coefficient at each material
   // point stays continuous while hair is fed at the root.
   const m=(h.line.length-1)*reach*min(1,cap/max(.01,desired))
   const t0=guide(helix,m*u),t1=guide(finishOffset,m)
   t0.sub(root).addScaledVector(t1.sub(root),-u)
   point.addScaledVector(t0,follow*(1-.45*stray))
   if(binding>0)finishOffset.subVectors(end,guide(helix,reachEnd))
  }
  if(binding>0){
   // Put the gathered length along the shaft. Both the angular offset
   // and the radial distance vanish at the start of the carried part.
   const neck=min(1,t/neckT),shaft=max(0,(t-neckT)/(1-neckT))
   const j=neckJ*neck+(reachEnd-neckJ)*shaft
   const turn=sign*(.5+.44*b)*neck,fade=1-smooth(neck)
   const winding=th+sign*(1.6*neck+5.2*shaft),r=h.r*(.18+.16*b)*smooth(neck)*(1-smooth(shaft))
   guide(helix,j).addScaledVector(radial,fade*cos(turn)).addScaledVector(sweep,fade*sin(turn))
     .addScaledVector(n,sin(PI*neck)*(.75+.7*a)).addScaledVector(side,r*cos(winding))
     .addScaledVector(along,r*sin(winding)).addScaledVector(finishOffset,smooth(shaft))
   point.lerp(helix,binding)
   idx[i]+=(j-idx[i])*binding
  }
  const rise=probe.subVectors(point,start).dot(n)
  const floor=.18*smooth(t/.12)*smooth((1-t)/.14)
  if(rise<floor)point.addScaledVector(n,(floor-rise)*(1-hanging*smooth((t*length-3)/4)))
  original[i].lerpVectors(start,end,t)
 }
 broad[0].copy(start);broad[N].copy(end)
 const anchored=body.felt?lockPath(ft,q,h,s,idx,body,length,style,reg):0
 if(anchored){chord=start.distanceTo(end);room=max(0,length-chord)}
 // Reserve contour for actual fibre turns. Never create extra material to
 // accommodate a displaced neck or a more distant tip.
 const allowance=chord+room*max(.49+.14*tension+.16*relaxation*edgeZone,.84*anchored)
 if(arc(broad)>allowance){
  for(let i=0;i<=N;i++)broad[i].sub(original[i])
  const k=fit(original,broad,allowance,q)
  for(let i=0;i<=N;i++)broad[i].multiplyScalar(k).add(original[i])
 }
 // Transport the elliptical cross section along the local tangent. Phase,
 // lay, and pitch are mostly shared within a tuft. Hair-specific deviations
 // grow smoothly with new length. The floor limits the first low turns.
 const A=new V().copy(side),B=new V(),T=new V()
 const pitch=pitchMm(h,s,tuft)
 q.pitch=body.felt?.hold?pitch:0
 const profile=.95+.11*spread+.04*d
 let turns=min(N/8,(.7+length/pitch)*(profile+.12*tight)),feed=0
 if(coil!=null){
  // Give new contour a variable pitch tied to its axial projection. Feed
  // turns from the pore, keeping the distal phase of the original coil.
  // The sample limit avoids packing too many turns into short polylines.
  const existing=(.7+(length-body.produced)/pitch)*profile
  turns=min(N/8,existing+body.produced/pitch*(.94+.38*coil+.12*tight))
  feed=2*PI*(turns-existing)
 }
 const span=max(2,Math.round(N*min(.036,2/max(1,length))))
 for(let i=0;i<=N;i++){
  const t=i/N,phi=2*PI*t
  T.subVectors(broad[min(N,i+span)],broad[max(0,i-span)]).normalize()
  A.projectOnPlane(T)
  if(A.lengthSq()<1e-8)A.crossVectors(T,along)
  if(A.lengthSq()<1e-8)A.crossVectors(T,n)
  A.normalize()
  B.crossVectors(T,A).normalize()
  // The signed material coordinate stays fixed on a surviving turn
  // as contour is inserted at the pore. Keep day-zero and new pitch
  // separate so a new section cannot stretch every older turn.
  let winding=turns*phi-feed
  if(s.cycling&&coil!=null&&body.produced>0){
   const x=t*length-body.produced,prior=length-body.produced
   const oldDensity=prior>1e-6?(.7/prior+1/pitch)*profile:0
   winding=2*PI*(max(0,x)*oldDensity+min(0,x)*(.94+.38*coil+.12*tight)/pitch)
  }
  const twistAngle=phase+.43*(wave-phase)+sign*(winding+.65*sin(1.57*phi+phase)+.42*sin(3.27*phi+th)+.45*stray*cos(2.3*phi+wave))
  const lift=probe.subVectors(broad[i],start).dot(n)
  const z=lift+(2-lift)*hanging*smooth((t*length-3)/4)
  const release=smooth(t/.124)*smooth((1-t)/.127)*(.27+.73*smooth(z/(.82+.32*loose)))
  const radius=release*(.89+.205*cos(2.28*phi+phase)+.17*sin(3*phi+wave)+.094*cos(4.72*phi+th))*(1-.32*tight*smooth(t/.45))
  curl[i].copy(A).multiplyScalar(radius*cos(twistAngle))
   .addScaledVector(B,radius*(.66+.24*b)*sin(twistAngle))
 }
 const k=fit(broad,curl,length,q)
 let contact=false
 for(let i=1;i<N;i++){
  const p=ft[i].copy(broad[i]).addScaledVector(curl[i],k)
  const z=probe.subVectors(p,start).dot(n)
  if(z<.28){
   const floor=.03+.25*Math.exp((z-.28)/.25)
   p.addScaledVector(n,(floor-z)*(1-hanging*smooth((i*length/N-3)/4)));contact=true
  }
 }
 if(contact){
  // Contract displacement towards a straight chord to shorten, or add
  // only tangent displacement to lengthen, without lowering the floor.
  const longer=arc(ft)>length
  for(let i=0;i<=N;i++){
   broad[i].copy(original[i]);curl[i].copy(ft[i]).sub(original[i])
   if(!longer){
    const z=curl[i].dot(n)
    broad[i].addScaledVector(n,z);curl[i].addScaledVector(n,-z)
   }
  }
  const k=fit(broad,curl,length,q)
  for(let i=1;i<N;i++)ft[i].copy(broad[i]).addScaledVector(curl[i],k)
 }
 // Sample the coil uniformly in material coordinates and transport the
 // existing guide weights with it. Refitting restores sub-sample arc loss.
 resample(q,ft,idx,N)
 // Relax curvature reversals in physical units. On a short replacement
 // fibre the same turn can cover many more samples than on its neighbours.
 // Use a small tangent stencil on each scale, then restore contour.
 if(body.felt&&length>1.2){
  for(const width of [.47,.32,.19]){
   const w=max(1,min(Math.floor(N/7),Math.round(width*N/length)))
   for(let i=0;i<=N;i++)original[i].copy(ft[i])
   for(let i=1;i<N;i++){
    const j=min(w,i,N-i)
    const a=original[i-j],b=original[i+j],p=original[i]
    const bend=1-curl[i].subVectors(p,a).normalize().dot(probe.subVectors(b,p).normalize())
    if(bend>.13)ft[i].lerp(probe.lerpVectors(a,b,.5),.45*smooth((bend-.13)/.97))
   }
  }
 }
 soften(ft,start,end,n,q,length,fit,idx)
 if(hasWear)clearSurface(q,ft,idx,n,s,length,fit)
 return {length,escape:escape*(1-anchored)}
}
