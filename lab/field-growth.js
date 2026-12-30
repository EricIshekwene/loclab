// Kinematics of the exposed portion, in mm. These draws are illustrative.
// Use a separate counter for each property so the groom's random stream,
// identity, production, and section guide are independent of this switch.
import {wearState} from './wear.js'
function draw(seed,index,salt){
 let a=seed^Math.imul(index+1,0x9e3779b1)^salt
 a=Math.imul(a^(a>>>16),0x7feb352d)
 a=Math.imul(a^(a>>>15),0x846ca68b)
 return ((a^(a>>>16))>>>0)/4294967296
}
function coil(h,tuft,serial){
 return .76*draw(h.seed,tuft,0x43054119)+.24*draw(h.seed,serial,0xc17cea09)
}
// Capture only material that was already present on the day of service.
// The 3 mm residual on the guide comes from the starting loose length.
export function capturedNew(h,s,body){
 if(body.felt)return body.felt.manual
 const service=h.history?.serviceDay??s.serviceDay
 if(!(service>0&&service<=s.ageDays))return 0
 const available=body.serviceMm??(body.rate??body.produced/s.ageDays)*service
 return Math.min(body.produced,available*s.capture)
}
export function attachmentAdvance(h,s,body){
 if(body.felt)return (body.felt.held+body.felt.manual)*s.projection
 if(!s.fieldGrowth||!s.coherentRoots||!s.wearDays)return Math.min(h.history.bound,body.produced*s.projection)
 return capturedNew(h,s,body)*s.projection
}
export function fieldOutgrowth(h,s,body,tuft,serial){
 const projection=s.projection??.60
 if(body.felt){
   const {held,manual}=body.felt
   const base=body.generation?0:h.history.baseLoose
   const start=h.history.serviceDay>=0?base-s.capture*Math.max(0,base-3):base
   const local=s.fieldGrowth?Math.max(.05,Math.min(1,projection+(1-2*coil(h,tuft,serial))*.19)):projection
   return start+Math.max(0,body.produced-held-manual)*local
 }
 const base=s.growth+(body.produced-(h.history?.attached??h.history?.produced??0))*projection
 if(!s.fieldGrowth||!s.coherentRoots||!s.wearDays)return Math.max(0,base)
 // Per-fibre extension varies only on exposed new contour. Any captured
 // amount remains carried on the shaft, with its original material budget.
 const open=Math.max(0,body.produced-capturedNew(h,s,body)-(body.felt?.held||0))
 const initial=body.generation?0:h.history?.baseLoose
 const groomed=h.history?.serviceDay>=0&&h.history.serviceDay<=s.ageDays
 const fromStart=initial==null?base-open*projection:initial-(groomed?Math.max(0,initial-3)*s.capture:0)
 const local=Math.max(.05,Math.min(1,projection+(1-2*coil(h,tuft,serial))*.19))
 return groomed||body.generation?Math.max(0,fromStart+open*local):Math.max(0,base+(local-projection)*open)
}

// A group retains a common tendency as its individual hairs vary. Neither
// the tendency nor the growth direction is redrawn when advancing the day.
export function fieldLay(h,s,body,{tuft,serial},reg){
 const k=coil(h,tuft,serial)
 const speed=.77*draw(h.seed,tuft,0x461924b3)+.23*draw(h.seed,serial,0x11c775ed)
 const half=s.wearDays*2**(1.8*(speed-.5))
 const retained=.08+.58*draw(h.seed,tuft,0x1451aa05)**3
 // Partial retwisting can miss some groups while others lie close to the
 // shaft. A symmetric smooth threshold on a uniform draw preserves the
 // nominal mean response across draws. Capture 0 and 1 remain exact.
 // This varies only the shape response, never the amount bound on the guide.
 const c=s.capture
 let response=c
 if(c>0&&c<1&&s.serviceDay>=0&&s.serviceDay<=s.ageDays){
  const width=.64*Math.min(c,1-c)
  const t=Math.max(0,Math.min(1,.5+(c-draw(h.seed,tuft,0x6057fc91))/(2*width)))
  response=.25*c+.75*t*t*(3-2*t)
 }
 const {wear,spread,reach}=wearState(s,half,retained,response)
 const tight=reg.tight*(c>0?Math.min(1,response/c):1)
 const exposed=Math.max(0,body.produced-capturedNew(h,s,body)-(body.felt?.held||0))
 const open=Math.min(1,exposed*s.projection/(9.4+2.3*s.finish))
 // The second, slower effect recruits additional edge tufts only if new
 // material is available and there is sideways freedom. A paused hair can
 // still move within its starting budget as the initial set relaxes.
 const fraction=Math.min(1,exposed/36)
 const recruit=fraction*fraction*(3-2*fraction)*spread
 const loose=1-(1-wear)*(1-.72*open*open*(3-2*open))
 return {...reg,tight,loose,travel:spread,wear,reachMm:reach,recruit,coil:k}
}
