// Independent check on the final, unmoved root ribbons. No guide weights
// are inferred from this report. Contacts and repeated contacts stay open.
'use strict'
const fs=require('node:fs')
const {validate}=require('./gather-export.cjs')
const {makePairInventory}=require('./design.js')
const {geometryFor}=require('./individual.js')
const {production}=require('./follicles.js')
const {scanMaterial}=require('./parting/material.js')
const {frame,advance,install}=require('./transport.js')
const {timeBounds}=require('./growth.js')

function audit(config,days,carry=false){
 validate(config)
 if(!config.independentPair||!config.settings.naturalLocking)
   throw Error('Use a saved standalone Two locs case with natural locking enabled.')
 const {pair,edits,settings}=config
 const rows=[]
 let previous=new Set(),markers,source
 for(const ageDays of days){
   if(!Number.isInteger(ageDays)||ageDays<0||ageDays>timeBounds.ageDays[1]||
      rows.length&&rows.at(-1).ageDays>=ageDays)
     throw Error('Give increasing whole days in the supported range.')
   const s={...settings,ageDays,gravity:config.generatedAt}
   const arms=makePairInventory(global.LabEngine,s,edits,pair)
   const [a,b]=arms,link=a.links?.find(l=>l.id===b.id)
   const roots=arms.map(h=>geometryFor(h,s,true))
   const generations=roots.map((g,i)=>Array.from({length:g.userData.hairs},
      (_,k)=>production(s,arms[i],k).generation||0))
   let continuation
   if(carry){
     const next=roots.map((g,i)=>frame(arms[i],s,g,true))
     if(source){
       const {stats,positions}=advance(source,next)
       for(const [i,g] of roots.entries()){
         install(g,arms[i],s,positions[i])
         next[i].xyz=positions[i]
       }
       const {from,carried,renewed,previouslyEmpty,sweeps,stop,before,remaining,sampleScalpResidualMm}=stats
       if(carried+renewed+previouslyEmpty!==next[0].hairs+next[1].hairs)throw Error('Missing pore')
       continuation={from,carried,renewed,previouslyEmpty,sweeps,stop,before,remaining,sampleScalpResidualMm}
     }
     source=next
   }
   const {scan,material}=scanMaterial({s,pair:arms,geometry:roots},markers)
   const prior={touching:0,apart:0,outside:0,shed:0}
   const sameSite=[]
   for(let i=0;i<(markers?.sites.length||0);i++){
     const old=markers.sites[i],now=material.sites[i]
     if(old.id!==now.id)throw Error('Witness identity mismatch')
     if(old.current.state!=='touching')continue
     prior[now.current.state]++
     if(now.current.state==='touching'&&sameSite.length<5){
       const {id,a,b,day,A,B,current}=now
       sameSite.push({id,a,b,firstSeen:day,generations:[A.generation,B.generation],
         firstArcsMm:[A.arcMm,B.arcMm],nowArcsMm:[current.A.arcMm,current.B.arcMm],gapMm:current.gapMm})
     }
   }
   if(continuation&&continuation.remaining.pairs!==scan.pairs.length)
     throw Error('Final geometry disagrees with transport')
   markers=material
   const identities=new Set(),matches=new Set(),groups=new Set()
   let heldContacts=0,repeated=0
   for(const {serialA:i,serialB:j} of scan.pairs){
     const id=i+'@'+generations[0][i]+'/'+j+'@'+generations[1][j]
     identities.add(id)
     if(previous.has(id))repeated++
     const left=i>>2,right=j>>2
     groups.add(left+'/'+right)
     const u=a._mat?.weave?.[left],v=b._mat?.weave?.[right]
     if((u?.id===b.id&&u.other===right)||(v?.id===a.id&&v.other===left))matches.add(left+'/'+right)
     if(a._mat?.held[i]>0&&b._mat?.held[j]>0)heldContacts++
   }
   const metrics=global.LabEngine.metrics(arms)
   rows.push({ageDays,pores:generations[0].length+generations[1].length,
     maxContourErrorMm:Math.max(...roots.map(g=>g.userData.maxMismatch)),
     rootDriftMm:metrics.maxDrift,guideSkinIntrusionMm:metrics.maxSkinIntrusion,
     candidate:link?.strength||0,stations:link?.loading?.stations||0,
     coupling:link?.loading?.effective||0,proxyEncounters:link?.events||0,
     distinctContacts:identities.size,samePoreAndGenerationPairsAsPrevious:repeated,
     heldContacts,distinctTuftPairsTouching:groups.size,proxyTuftPairsAlsoTouching:matches.size,
     continuation,previouslyTouchingMaterialSites:prior,examplesStillTouching:sameSite,
     deepestSampledOverlapMm:scan.pairs.at(-1)?.overlapMm||0,status:scan.status})
   previous=identities
   for(const g of roots)g.dispose()
   if(require.main===module)console.error('Scanned day',ageDays)
 }
 return {seed:settings.seed,pair,serviceDay:settings.serviceDay,separationDay:settings.separationDay,
   method:(carry?'Forward material steps only at the listed dates. ':'Independent resting poses. ')+
     'Excludes any saved pulls, releases, animation or prior continuation. Pairs refer to hair identities. Sites follow both contours from mark to mark across consecutive checkpoints. Multiple sites can describe one contact. Overlaps and repeats do not prove a knot, permanence or a resolved part.',
   rows}
}
if(require.main===module){
 const config=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
 const args=process.argv.slice(3).filter(v=>v!=='--continue')
 const days=args.length?args.map(Number):[0,25,52,90,180,270,365,548,730]
 console.log(JSON.stringify(audit(config,days,process.argv.includes('--continue')),null,2))
}
module.exports={audit}
