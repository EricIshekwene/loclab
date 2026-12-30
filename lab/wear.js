// The speed and span of part loosening are adjustable hypotheses. There is
// no clinical or population estimate of these two values in the cited work.
// The starting rate comes from the VI–VIII subgroup in Loussouarn et al.
// (2016). It is an example rate, not a rate inferred for the owner.
export const rootDefaults={rate:.339,wearDays:7,mixMm:6}
export const wearBounds={wearDays:[1,60,1],mixMm:[0,12,.1]}
// The default is the nominal curve shown in the Studio. A local half-time
// and incomplete separation can be supplied for a specific tuft.
export function wearState(s,half=s.wearDays,retained=0,capture=s.capture){
 const day=s.ageDays||0
 if(!s.coherentRoots||!s.wearDays||day<=0)return {wear:0,spread:0,reach:0}
 const relaxed=d=>1-Math.pow(2,-Math.max(0,d)/half)
 const service=s.serviceDay>=0&&s.serviceDay<=day?s.serviceDay:0
 const separation=s.separationDay>=0&&s.separationDay<=day?s.separationDay:0
 // Retwisting takes up a fraction of previously relaxed lay. Separating
 // addresses lateral migration only and leaves production unchanged.
 const wear=relaxed(day)-relaxed(service)*capture*(1-relaxed(day-service))
 const postService=Math.max(0,service-separation)
 const reset=relaxed(day-separation)-relaxed(postService)*capture*(1-relaxed(day-service))
 // Both histories include the same retwist, including when it came before
 // separation. A partial separation interpolates only their lateral spread.
 const spread=retained?reset+retained*(wear-reset):reset
 return {wear,spread,reach:s.mixMm*spread}
}
