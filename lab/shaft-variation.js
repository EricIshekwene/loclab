// Variation of outer fibre paths only. All distances are millimetres in the
// material frame supplied by makeHair, so growth never reseeds existing turns.
// Scale ranges describe an artistic groom, not fitted fibre measurements.
const {floor,imul,abs}=Math
function hash(x){
 x=imul(x^(x>>>16),0x7feb352d)
 x=imul(x^(x>>>15),0x846ca68b)
 return ((x^(x>>>16))>>>0)/4294967296
}
// A smooth, bounded field in [-1, 1]. The cache is local to a single field.
// Accessing negative coordinates or a different sampling grid is deterministic.
function field(seed,span){
 const phase=hash(seed^0x16265a)
 let cell=NaN,left,right
 return x=>{
  const p=x/span+phase,i=floor(p),t=p-i
  if(i!==cell){
   left=hash(seed+i)*2-1
   right=hash(seed+i+1)*2-1
   cell=i
  }
  return left+(right-left)*t*t*(3-2*t)
 }
}
// `places` are the material coordinates of the rings. The fields that several
// hairs share are evaluated once per ring, the individual ones per hair.
export function shaftVariation(h,s,places){
 const seed=h.seed^0x1673c64b
 // Irregular changes in packing over a section of a shaft. Coherence is
 // weaker in established locs than in freshly wound starter coils.
 const starter=s.stage===0
 const texture=Math.max(0,Math.min(1,s.texture??.72))
 const strength=(starter?.62:1)*(.65+.5*texture)
 const pitch=(starter?1.18:.51)*(.72+.54*hash(seed))
 const each=f=>Float64Array.from(places,f)
 const broad=each(field(seed^0x2fa42d,14+9*hash(seed^171)))
 const density=each(field(seed^0xdb753,7+6*hash(seed^21)))
 const naturalTone=.89+.22*hash(seed^574)
 const families=[]
 return (index,winding,offset)=>{
  const group=floor(index/6)
  const groupSeed=imul(group+1,0x3a26154b)^seed
  const {lay,packing}=families[group]??={
   lay:each(field(groupSeed,5.2+4.6*hash(groupSeed))),
   packing:each(field(groupSeed^0x6edca,3+3*hash(groupSeed^850)))
  }
  const key=imul(index+1,0x78b2d06d)^seed
  const curve=field(key,1.8+2.5*hash(key))
  const kink=field(key^0x57d26,.65+.6*hash(key^84))
  const light=field(key^0x6330,.95+1.4*hash(key^3))
  const sign=hash(key^135)<(starter?.1:.28)?-1:1
  const speed=sign*abs(winding)*pitch
  // Vary displacement, never multiply distance by a changing local pitch.
  // This keeps local turns bounded for long shafts.
  return {
   angle:f=>offset+places[f]*speed+strength*(1.42*broad[f]+1.65*lay[f]+.54*curve(places[f])+.12*kink(places[f])),
   tone:f=>naturalTone*(1+.115*density[f]+.185*packing[f]+.27*light(places[f]))
  }
 }
}
