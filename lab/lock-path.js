// Carry actual material through the irregular root fan into an established
// bundle. The anchor, total contour and generation still belong to the pore.
// A contributing family can wrap the contact seam of a pair of guides.
import {Vector3 as V} from 'three'
const {sin,cos,max,min,abs,sqrt,PI}=Math
const smooth=t=>(t=max(0,min(1,t)),t*t*(3-2*t))
function sample(line,j,out){
 const i=min(line.length-2,Math.floor(j)),p=line[i],q=line[i+1],t=j-i
 return out.set(p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),p[2]+t*(q[2]-p[2]))
}
export function lockPath(ft,q,h,s,idx,body,length,style,reg){
 const {held,manual,hold,seam,weave}=body.felt
 if(!length||!hold&&!weave)return 0
 const N=ft.length-1,{broad,original}=q,start=ft[0],end=ft[N]
 const {th,phase,twist,spread,group,fu,fv}=style,sign=twist<0?-1:1
 const r=h.r,radial=start.clone().sub(new V(...h.p))
 const tangent=new V(),a=new V(),b=new V(),target=new V(),point=new V(),mate=new V(),dir=new V()
 const U=new V(0,1,0),W=new V()
 const ratio=(h.line.length-1)/h.L
 const open=max(0,body.produced-held-manual)
 const launch=body.generation?0:h.history.baseLoose-(h.history.serviceDay>=0?(h.history.baseLoose-3)*s.capture:0)
 const carried=(held+manual)*s.projection
 const merge=max(3,launch+open*s.projection)
 const endD=min(length*.93,h.L*.985,merge+carried+(body.generation?0:2.6+3*spread))
 const swath=.38+.44*spread+.13*group
 const bed=seam?.link
 const placement=smooth(hold)
 // A mobile tuft can be caught in a neighbouring curl while its support
 // guides are still separate. Keep the encounter in scalp coordinates,
 // blend in and out over a physical distance, and preserve the pin.
 const woven=(weave?.weight||0)*smooth((length-max(5,weave?.firstMm||0))/13)
 const entrance=new V(),near=new V(),partner=new V(),offset=new V()
 const tau=.57+.08*group
 const exit=max(4,min(24,length*.75))
 if(woven)offset.copy(start).sub(entrance.fromArray(weave.path))
 const edge=smooth((max(abs(fu),abs(fv))-.14)/.31)
 const fanRoom=smooth((merge-1.2)/9)
 const freeDirection=radial.clone().normalize()
 const normal=new V(...h.n).normalize()
 const home=new V(...h.p)
 const across=normal.clone().cross(freeDirection).normalize()
 const openRatio=smooth(open/23)*fanRoom
 // A loose bundle first expands above the emitting pores, then
 // converges. Members of a family share a turn but vary in amplitude.
 const swell=openRatio*(reg.wear||0)*(1-.72*(reg.tight||0))
 const crown=(.72+.29*group+.38*spread)*swell
 const sweepPhase=phase+.34*th
 const stepAway=.43+.26*group+.27*spread
 const lateral=new V(),along=new V()
 const width=(reg.reachMm||0)*edge*(.41+.55*spread)
 const drift=smooth(body.produced/12)*width
 const freePhase=phase+twist
 const rate=.071+.06*spread
 for(let i=1;i<=N;i++){
   const t=i/N,x=length*t,dist=t*endD,m=dist*ratio
   sample(h.line,m,point)
   tangent.subVectors(sample(h.line,min(h.line.length-1,m+.5),a),sample(h.line,max(0,m-.5),b)).normalize()
   if(i===1&&abs(tangent.y)>.9)U.set(1,0,0)
   U.projectOnPlane(tangent).normalize()
   W.crossVectors(tangent,U).normalize()
   const turn=freePhase+sign*(.44*sin(.15*(x-body.produced)+phase)+rate*(x-body.produced))
   const blend=smooth(dist/(merge*(.82+.31*spread+.17*swell*group)))
   const fan=1-blend,fade=smooth(dist/4)
   const radius=blend*swath*r*(1+.09*sin(.63*(x-length)+th)+.14*sin(.2*(x-length)+phase))
   target.copy(point).addScaledVector(radial,fan)
     .addScaledVector(U,radius*cos(turn)).addScaledVector(W,radius*sin(turn))
   if(bed&&dist<bed.span&&bed.strength>0){
     sample(seam.line,dist*(seam.line.length-1)/seam.L,mate)
     dir.subVectors(mate,point)
     const d=dir.length()
     if(d>1e-6){
       dir.multiplyScalar(1/d)
       // Families wind through the facing side of each loc. Bound the
       // excursion across the seam by the available slack and local gap.
       const reach=min(d*.58,r+1.4)
       const angle=turn*1.42+.7*sin(phase+.29*dist)
       a.crossVectors(tangent,dir).normalize()
       b.copy(point).addScaledVector(dir,(.79+.21*cos(angle))*reach)
         .addScaledVector(a,r*(.74*sin(angle)+.16*group))
       const support=smooth((r+seam.r+s.mixMm-d)/max(1,s.mixMm))
       const strength=sqrt(bed.strength)*support*fade*smooth((bed.span-dist)/max(5,r*2))
       target.lerp(b,strength)
     }
   }
   // Give edge tufts an untwisted root excursion, even with a strongly
   // integrated distal section. Its size is in mm, not a fraction of age.
   const sweep=sin(PI*min(1,x/(15+15*spread)))
   target.addScaledVector(freeDirection,drift*fanRoom*sweep)
   // Shoulder fibres emerge in the local normal direction before
   // converging. Leading edge hairs can still double back to the part.
   const rise=fan*fade*edge*fanRoom*(.44+.39*spread)*(1-.85*swell)
   target.addScaledVector(dir.copy(normal).sub(tangent),dist*rise)
   if(fan*swell>0){
     // Guide shear should act first on captured material. Applying its
     // full translation from the pin opens a bare radial corridor.
     lateral.subVectors(point,home).projectOnPlane(normal)
     const shoulder=fan*smooth(dist/2.4)
     const ring=phase+sign*(.82+.53*spread)*smooth(dist/(.75*merge))
     const wave=sin(.38*x+sweepPhase)
     const volume=crown*shoulder
     target.addScaledVector(lateral,-min(1,stepAway+.32)*shoulder*swell)
       .addScaledVector(across,volume*(1.65*wave+1.95*cos(ring)))
       .addScaledVector(freeDirection,volume*(.97+.68*cos(.43*x+th)))
     // Stay above the local pore plane in the first turns. Corrections
     // against the sampled mesh and contour constraints follow below.
     const up=along.subVectors(target,start).dot(normal)
     target.addScaledVector(normal,max(0,dist*.61-up)*swell*shoulder)
   }
   target.addScaledVector(U,fan*fade*1.25*sin(phase+.34*x))
     .addScaledVector(W,fan*fade*1.51*cos(th+.3*x))
   const w=placement*(.80+.2*blend)+(.20*placement*fan*smooth(length/60))
   broad[i].lerp(target,w)
   idx[i]+=(m-idx[i])*w
   if(woven&&x<exit){
     const g=min(43.999,x*tau/.32),j=Math.floor(g),t=g-j
     entrance.fromArray(weave.path,3*j).lerp(near.fromArray(weave.path,3*j+3),t)
     partner.fromArray(weave.peer,3*j).lerp(near.fromArray(weave.peer,3*j+3),t)
     // Move only on approach. Preserve individual porous bundles and
     // different helical phases when the other family moves away.
     const pressure=smooth((2.8-entrance.distanceTo(partner))/2.7)
     entrance.lerp(partner,.37*pressure).addScaledVector(offset,1-.76*smooth(x/6))
     const weight=woven*(1-smooth((x/exit-.59)/.41))
     broad[i].lerp(entrance,weight)
     idx[i]*=1-weight
   }
 }
 end.copy(broad[N])
 const dist=end.distanceTo(start),cap=length*.985
 if(dist>cap)end.lerp(start,1-cap/dist)
 broad[N].copy(end)
 for(let i=1;i<=N;i++)original[i].lerpVectors(start,end,i/N)
 return placement
}
