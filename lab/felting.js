// Material-space closure for contact between coiled four-pore families.
// The contact radius, slip law and retention efficiencies are experimental.
// Nothing here infers that an observed crossing is a knot.
import {appearanceDraws,shadeDraws,family,fibreSeed,pore} from './tuft-seed.js'
import {uniform} from './cycles.js'
import {production,footprint} from './follicles.js'
import {adjacent,surface} from './grid.js'
const {min,max,sqrt,sin,cos,hypot,abs,exp,expm1,PI}=Math
const smooth=x=>(x=min(1,max(0,x)),x*x*(3-2*x))
const cache=new Map()
export const feltEnabled=s=>!!(s.naturalLocking&&s.arealRoots&&s.coherentRoots&&s.cohesion>0)
// Sample a loaded helix against the other families at the same station.
// Count transverse encounters and relative sliding, not projected crossings.
// The packet centres are calculated from the four actual seeded pores.
export function field(h,s){
 // The groom varies finish and curl by section before consuming its
 // random stream. Use the same values to reconstruct the actual pores.
 s={...s,curl:h.traits?.curl??s.curl,finish:h.traits?.finish??s.finish,
    diameter:h.local?.diameter??h.history?.driverDiameter??h.driverDiameter??s.diameter}
 const key=[h.seed,...h.box,s.width,s.depth,s.fibreDensity,s.curl,s.finish,s.texture,s.diameter,s.mixMm].join('/')
 if(cache.has(key))return cache.get(key)
 const {width,height,clumps}=footprint(h,s)
 const R=fibreSeed(h),wave=R()*6.28,hand=R()<.5?-1:1,rows=[]
 const steps=32,dz=.4,span=dz*steps
 for(let i=0;i<clumps;i++){
   const f=family(R,i,.471,wave,hand)
   let u=0,v=0,dia=0
   for(let k=0;k<4;k++){
     const {fu,fv}=pore(R,f.u,f.v,.61+.66*f.spread+.26*(1-s.finish),width,height)
     u+=fu*.25;v+=fv*.25
     for(let l=0;l<appearanceDraws+shadeDraws;l++){
       const draw=R()
       if(l===9)dia+=(.052+.046*draw)*.25
     }
   }
   // Compression of four crimped fibres gives an envelope broader than
   // four bare radii. The extra clearance represents unresolved loops.
   const pitch=5.51+1.44*f.group*.5+.72-1.24*s.curl
   const radius=(.44+.46*f.spread+.29*s.curl)*(1.12-.25*s.finish)
   const packet={u,v,dia,i,pitch,radius,phase:f.phase,hand,turn:f.turn,spread:f.spread,
     contact:0,events:0,reach:dia*2+.11*radius,path:new Float32Array(2*(steps+1))}
   for(let j=0;j<=steps;j++){
     const t=j/steps,z=j*dz,turn=f.turn*(.48+.15*f.group)*t
     const a=f.phase+hand*2*PI*z/(.64*pitch),r=radius*smooth(z/1.8)
     const scale=1-(1-min(.74,s.diameter*.55/min(width,height)))*smooth(t)
     const x=width*u,y=height*v
     packet.path[2*j]=(x*cos(turn)-y*sin(turn))*scale+r*cos(a)
     packet.path[2*j+1]=(y*cos(turn)+x*sin(turn))*scale+r*(.78+.13*f.group)*sin(a)
   }
   rows.push(packet)
 }
 for(let i=0;i<rows.length;i++){
   const a=rows[i],p=a.path
   for(let k=0;k<i;k++){
     const b=rows[k],q=b.path,reach=a.reach+b.reach
     let was=false,slip=0,events=0
     for(let j=2;j<p.length;j+=2){
       const x=p[j]-q[j],y=p[j+1]-q[j+1],d=x*x+y*y
       if(d>reach*reach){was=false;continue}
       if(!was)events++
       was=true
       const dx=x-p[j-2]+q[j-2],dy=y-p[j-1]+q[j-1]
       const transverse=abs(x*dy-y*dx)/max(.05,sqrt(d))
       slip+=(1-d/(reach*reach))*(.18*dz+transverse)
     }
     if(events){
       a.events+=events;b.events+=events
       a.contact+=slip/span;b.contact+=slip/span
     }
   }
 }
 for(const a of rows){
   delete a.path
   // Encounter length per path length, scaled by the chance of resisting
   // slip over one curl. A family with no encounters has zero capture.
   const crimp=.68+.66*s.curl+.16*uniform(h.seed,0,0xfa7bda)
   a.k=(1-exp(-1.85*a.contact))*(.39+.13*s.curl)*crimp/a.pitch
 }
 if(cache.size>310)cache.delete(cache.keys().next().value)
 cache.set(key,rows)
 return rows
}
// Integrate the free contour F along newly fed material m. dF/dm = 1-kF
// has an analytic solution for one contact field. Apply care between the
// two integrals, leaving material already captured out of the retwist.
export function fate(mm,before,k,capture){
 const flow=x=>k>0?-expm1(-k*x)/k:x
 const t=capture?min(mm,max(0,before||0)):0,after=mm-t
 const open=flow(t),service=capture*open
 const loose=(open-service)*exp(-k*after)+flow(after)
 return {natural:max(0,mm-loose-service),service,loose}
}
export function incorporation(h,s,base,g,count,record){
 const packets=field(h,s)
 const active={held:new Float32Array(count),manual:new Float32Array(count)}
 const c=g.serviceDay<0?0:s.capture
 const owner={seed:h.seed,history:{rate:g.rate}}
 let total=0,shed=0,live=0,renewals=0,maxLive=0,retained=0,natural=0,care=0,keptByCare=0
 const gone=[]
 for(let i=0;i<count;i++){
   gone.length=0
   const p=production(s,owner,i,gone)
   const mm=p.activeMm??p.produced
   const packet=packets[i>>2]
   const k=packet.k*s.cohesion*(.72+.56*uniform(h.seed,i,0x42e9c0))
   const now=fate(mm,p.serviceMm??p.rate*max(g.serviceDay,0),k,c)
   total+=p.produced;live+=mm;shed+=p.shedMm||0;renewals+=p.generation||0
   maxLive=max(maxLive,mm)
   active.held[i]=now.natural
   active.manual[i]=now.service
   natural+=now.natural;care+=now.service
   // A shed generation loses its pin. Retain its already caught contour in
   // the bulk shaft only. Never give this length to a replacement hair.
   for(const old of gone){
     const prev=fate(old.mm,old.serviceMm,k,c)
     retained+=prev.natural+prev.service
     natural+=prev.natural;care+=prev.service;keptByCare+=prev.service
   }
 }
 if(record)record.active=active
 const project=s.projection/count
 const added=(live+retained)*project,bound=(base-3)*c+care*project,locked=natural*project
 const loose=max(3,base+added-bound-locked)
 return {...g,produced:total/count,attached:live/count,shed:shed/count,renewals,maxLive,retained:retained/count,
   natural:locked,driverDiameter:h.local?.diameter??h.history?.driverDiameter??h.driverDiameter??s.diameter,manualRetained:keptByCare*project,added,bound,loose,
   encounters:packets.reduce((n,p)=>n+p.events,0)/2}
}

// Cross-part wear. Sample an outward and return excursion of each edge
// family on the curved scalp, in millimetres along the proximal trajectory.
// Retain the contributing tuft IDs for skinning and experimental probes.
function boundary(h,b,s){
 const [x,y,w,d]=h.box,[u,v,r,l]=b.box
 const side=abs(abs(x-u)-(abs(w)+abs(r))*.5)<1e-6
 const sign=side?Math.sign(u-x):Math.sign(v-y)
 const dir=side?sign*Math.sign(w):sign
 const units=side?abs(w):d
 const packets=[]
 for(const p of field(h,s)){
   if((abs(p.u)>abs(p.v))!==side||Math.sign(side?p.u:p.v)!==dir)continue
   const gap=(.5-dir*(side?p.u:p.v))*units*88
   if(gap>s.mixMm+1.8)continue
   const a=x+w*p.u,c=y+d*p.v
   // Free ends do not all sweep across the nearest border. Use the same
   // local lobe and release draw as the fibre groom.
   const X=96*(side?x+.5*w*dir:a),Y=96*(side?c:y+.5*d*dir)
   const lobe=.49+.29*sin(.39*Y+.21*X)+.16*cos(.58*X-.19*Y)+.08*sin(.74*Y-.37*X)
   const v0=sin(h.seed*.373+p.i*10.716+1)*43758.5453
   const mobility=smooth((.60+.32*smooth((lobe+.15)/.98)-(v0-Math.floor(v0)))/.49)
   if(!mobility)continue
   const reach=mobility*s.mixMm*(.5+.56*p.spread)*smooth((s.mixMm+1.8-gap)/max(1,s.mixMm))
   // Only a living member that can reach the encounter can sustain a
   // passage. Count the original loose length for generation zero only.
   const contour=Array.from({length:4},(_,k)=>{
     const body=production(s,h,4*p.i+k)
     return (body.activeMm??body.produced)+(body.generation?0:h.history.baseLoose)
   })
   const longest=max(...contour)
   const path=new Float32Array(3*45),arc=new Float32Array(45)
   // Each section samples its own helix. Inward return and direction of
   // lay differ, so merely sharing a cell boundary never creates a link.
   for(let j=0;j<=44;j++){
     const height=j*.32,turn=p.phase+p.hand*2*PI*height/(.66*p.pitch)
     const rise=smooth(height/2.4),loop=p.radius*rise
     const drift=sign*reach*smooth(height/6)*(1-smooth((height-8)/6))
     const dx=loop*cos(turn)+(side?drift:0)
     const dy=loop*sin(turn)+(side?0:drift)
     const A=max(-1.339,min(1.339,a+dx/88)),C=max(-1.119,min(2.199,c+dy/(90*cos(a))))
     const m=surface(A,C,true)
     path[3*j]=m.x*s.width+height*sin(A)
     path[3*j+1]=8+(m.y-8)*s.depth+height*sin(C)*cos(A)
     path[3*j+2]=53+(m.z-53)+height*cos(C)*cos(A)
     const i=3*j
     if(j)arc[j]=arc[j-1]+hypot(path[i]-path[i-3],path[i+1]-path[i-2],path[i+2]-path[i-1])
   }
   packets.push({i:p.i,path,arc,longest,reach:p.reach,pitch:p.pitch,geometricReach:reach})
 }
 return packets
}
function across(a,b,s){
 const A=boundary(a,b,s),B=boundary(b,a,s)
 let score=0,events=0
 const left=new Set(),right=new Set(),matches=[]
 for(const f of A)for(const g of B){
   const p=f.path,q=g.path
   if(hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])>f.geometricReach+g.geometricReach+4)continue
   let was=false,touches=0,slip=0,first=-1
   const r=f.reach+g.reach
   for(let i=3;i<p.length;i+=3){
     const x=p[i]-q[i],y=p[i+1]-q[i+1],z=p[i+2]-q[i+2]
     const d=x*x+y*y+z*z
     if(d>r*r){was=false;continue}
     // A helix retains its shape when a neighbour sheds. Re-evaluate
     // whether either family has any material there at this date.
     const j=i/3
     const available=smooth((f.longest-f.arc[j])/f.pitch)*smooth((g.longest-g.arc[j])/g.pitch)
     if(!available){was=false;continue}
     if(first<0)first=j
     if(!was)touches++
     was=true
     const dx=x-p[i-3]+q[i-3],dy=y-p[i-2]+q[i-2],dz=z-p[i-1]+q[i-1]
     slip+=available*sqrt(max(0,dx*dx+dy*dy+dz*dz-(x*dx+y*dy+z*dz)**2/max(d,.000001)))*(1-d/(r*r))
   }
   if(!touches||!slip)continue
   events+=touches
   score+=slip*(touches>1?1.4:1)
   left.add(f.i);right.add(g.i);matches.push({f,g,slip,first})
 }
 return {score,events,left:[...left],right:[...right],matches}
}
export function bridges(inv,s){
 if(!(feltEnabled(s)&&s.joinRoots&&s.mixMm>0&&s.ageDays))return
 const separated=s.separationDay>=0&&s.separationDay<=s.ageDays?s.separationDay:0
 const service=s.serviceDay>=0&&s.serviceDay<=s.ageDays?s.serviceDay:0
 for(let m=0;m<inv.length;m++){
   const a=inv[m]
   if(!a.history?.natural)continue
   for(let n=0;n<m;n++){
     const b=inv[n]
     if(!b.history?.natural||!adjacent(a,b))continue
     const {score,events,left,right,matches}=across(a,b,s)
     // A single encounter can still appear in the parting trial. Require
     // distinct participating families on both sides for a mechanical bond.
     if(min(left.length,right.length)<2||events<3)continue
     const depth=min(a.history.natural,b.history.natural)
     const turns=depth/(a.r+b.r)
     const resistance=-expm1(-s.cohesion*score*turns/280)
     const recovery=days=>-expm1(-max(0,days)*Math.LN2/s.wearDays)
     const loosen=recovery(s.ageDays)
     // A retwist only gathers mobile material. Previously bound
     // interfaces survive. A distinct separation can release them.
     const spread=1-s.capture*(1-resistance)*(1-recovery(s.ageDays-service))*recovery(service)
     // Separating can release shallow webs. An established bond retains
     // some resistance. The 'keep roots separate' arm prevents bridging
     // from the outset and is deliberately different from one attempt.
     const release=separated?1-(1-recovery(s.ageDays-separated))*(1-.52*resistance**2):1
     // Carry the same families through a shared passage as the two
     // bundles gather. This survives a direct date jump. It is separate
     // from the stronger threshold for transmitting guide loads.
     const engagement=loosen*release*spread
     function mark(h,peer,f,g,slip,first){
       if(!h._mat)return
       const list=h._mat.weave??=[]
       const weight=engagement*(.57+.43*(-expm1(-slip*3)))
       if(!list[f.i]||list[f.i].weight<weight)
         list[f.i]={id:peer.id,other:g.i,path:f.path,peer:g.path,weight,firstMm:f.arc[first]}
     }
     for(const {f,g,slip,first} of matches){
       mark(a,b,f,g,slip,first);mark(b,a,g,f,slip,first)
     }
     const strength=smooth((resistance-.12)/.72)*engagement
     if(!(strength>.0001))continue
     const span=min(.68*a.L,.68*b.L,depth*(.27+.33*strength)+min(a.history.loose,b.history.loose)*.73)
     const add=(h,other,tufts,partnerTufts)=>{
       ;(h.links??=[]).push({id:other.id,strength,span,events,score,tufts,partnerTufts})
     }
     add(a,b,left,right);add(b,a,right,left)
   }
 }
}

// Competing boundaries draw on the same compliant bundle. Its resistance
// is distributed among those interfaces with extra weight on the interfaces already carrying load.
export function distribute(inv){
 const load=new Map()
 for(const h of inv)load.set(h.id,(h.links||[]).reduce((n,l)=>n+l.score**4,0))
 for(const h of inv){
   if(!h.links)continue
   for(const l of h.links){
     const share=l.score**4/max(load.get(h.id),load.get(l.id))
     l.strength*=share
     l.span*=.44+.56*sqrt(share)
   }
   // Vanishing forces are below the numerical solver tolerance. Omitted
   // constraints do not imply that the underlying crossing was resolved.
   h.links=h.links.filter(l=>l.strength>.01)
   if(!h.links.length)delete h.links
 }
}
export function neighbours(inv,stats=[]){
 const joints=new Map(stats.flatMap(e=>[[e.a+e.b,e],[e.b+e.a,e]]))
 const lookup=new Map(inv.map(h=>[h.id,h]))
 for(const h of inv){
   if(!h._mat||!h.links)continue
   h._mat.interfaces=h.links.map(link=>{
     const other=lookup.get(link.id),measured=joints.get(h.id+link.id)
     if(measured){
       const {stations,closestMm,effective,extentMm}=measured
       link.loading={stations,closestMm,effective,extentMm}
     }
     return {link,line:other.rest,L:other.L,r:other.r}
   })
 }
}

// Different JS engines may disagree in the last digits of the trig
// reductions. Keep section IDs, tuft membership, encounter counts and
// station counts exact. Only continuous fields admit numerical roundoff.
const measured=new Set(['strength','span','score','closestMm','effective','extentMm'])
export function sameLinks(a,b,key=''){
 if(a===b)return true
 if(measured.has(key)&&Number.isFinite(a)&&Number.isFinite(b))return Math.abs(a-b)<1e-6
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
 const keys=Object.keys(a).filter(k=>a[k]!==undefined)
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameLinks(a[k],b[k],k))
}
