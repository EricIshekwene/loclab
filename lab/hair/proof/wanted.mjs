// A hundred different heads, each with 120 mature locs of 8 mm: every loc is Mature or Rooted and between 7.5 and 8.5 mm wide, counted
// from its hairs. Everything else is free: the person, the care, the kind of start, the age.
//
//   node lab/hair/proof/wanted.mjs          100 heads; some hours. Every head is kept as soon as it is found, so the program can be stopped and started again
//   node lab/hair/proof/wanted.mjs 8        the first 8 of them
//   node lab/hair/proof/wanted.mjs again    takes what was found before, saves every tenth case, opens it in a new process and grows and counts it once more
import {readFileSync,writeFileSync} from 'node:fs'
import {sectionsOf} from '../../design.js'
import {base,hairBase,scalpBase} from '../../settings.js'
import {prefix} from '../settings.js'
import {findHead,growHere,judge} from '../search.js'
import {stageNames} from '../stages.js'
import {variable} from '../variables.js'
import {apart,finish,mark,mean,middle,spread,table} from './tools.mjs'
const first=7001,locs=120,wants={width:{value:8,within:.5,every:true},stage:{value:3,every:true}},settings={...base,...scalpBase,...hairBase,'hair.on':true,count:locs}
const [,,how='100',...rest]=process.argv

if(how==='one'){
 const seed=Number(rest[0]),t=performance.now(),h=await findHead({settings,locks:new Set(['count']),wants,seed,grow:growHere,onRound:r=>process.stderr.write(`${seed} ${r.step} ${r.round}: day ${r.day}, ${r.good} of ${r.of}, ${r.spans.width.map(x=>x.toFixed(2)).join(' ')}\n`)})
 const {rows,...head}=h;console.log(JSON.stringify({...head,seconds:(performance.now()-t)/1000,width:rows.map(r=>r.width),length:mean(rows.map(r=>r.length)),root:mean(rows.map(r=>r.root)),stages:[0,1,2,3,4].map(q=>rows.filter(r=>r.stage===q).length)}));process.exit(0)
}
if(how==='check'){ // a case from a file, in a process that knows nothing of the search
 const a=JSON.parse(readFileSync(rest[0],'utf8')),list=await growHere(a,[a.settings.ageDays]),j=judge([{key:'width',value:8,within:.5,every:true},{key:'stage',value:3,within:0,every:true}],list.map(l=>l.rows[0]));console.log(JSON.stringify({good:j.good,of:j.of,width:j.spans.width,sections:sectionsOf(a.settings,a.edits,a.events).length}));process.exit(0)
}
const n=Number(how)||100,cores=Number(process.env.CORES??4),heads=await apart(import.meta.url,Array.from({length:n},(_,i)=>['one',String(first+i)]),{cores,keep:true}),right=heads.filter(h=>h.fits)
const value=(h,key)=>h.settings[key],rowsOf=[['age of the locs, years',h=>h.day/365.25,1],['hairs per cm²',h=>value(h,'hair.density'),0],['hair, long side, µm',h=>value(h,'scalp.hairWide'),0],['hair, short side, µm',h=>value(h,'scalp.hairThin'),0],['hair in one turn, mm',h=>value(h,'hair.turnMm'),1],['growth, µm a day',h=>value(h,'hair.growthSpeed'),0],['weeks between retwists',h=>value(h,'hair.retwistEvery'),1],['length, mm',h=>h.length,0],['loose at the root, mm',h=>h.root,0],['width, mm',h=>mean(h.width),2],['narrowest loc, mm',h=>Math.min(...h.width),2],['widest loc, mm',h=>Math.max(...h.width),2],['moved, standard deviations',h=>h.size,2],['rounds of the whole head',h=>h.rounds.head,1],['seconds on one core',h=>h.seconds,0]]
table(['over the heads','least','middle','most'],rowsOf.map(([name,f,d])=>{const x=heads.map(f);return [name,Math.min(...x).toFixed(d),middle(x).toFixed(d),Math.max(...x).toFixed(d)]}))
const starts=variable.start.options;console.log('\nstarted as:',starts.map((s,i)=>[s,heads.filter(h=>value(h,prefix+'start')===i).length]).filter(([,k])=>k).map(([s,k])=>`${s} ${k}`).join(', '))
const all=heads.flatMap(h=>h.width),stages=stageNames.map((s,q)=>[s,heads.reduce((a,h)=>a+h.stages[q],0)]).filter(([,k])=>k);console.log(`${all.length} locs: ${mean(all).toFixed(2)} mm wide, spread ${spread(all).toFixed(2)}, from ${Math.min(...all).toFixed(2)} to ${Math.max(...all).toFixed(2)}; ${stages.map(([s,k])=>`${s} ${k}`).join(', ')}\n`)
for(const h of heads.filter(h=>!h.fits))console.log(`head ${h.seed}: ${h.good} of ${h.of} locs, ${Math.min(...h.width).toFixed(2)} to ${Math.max(...h.width).toFixed(2)} mm, ${stageNames.map((s,q)=>h.stages[q]?`${h.stages[q]} ${s}`:'').filter(Boolean).join(', ')}, day ${h.day}`)
mark(right.length===n,`${right.length} of ${n} heads have ${locs} locs that are all mature and 7.5 to 8.5 mm wide`)
const seen=new Set(heads.map(h=>JSON.stringify([value(h,'hair.density'),value(h,'hair.turnMm'),h.day])));mark(seen.size===n,`all ${n} are different people`)
const sure=heads.filter((_,i)=>i%10===0),files=sure.map(h=>{const f=`/tmp/wanted-${h.seed}.json`;writeFileSync(f,JSON.stringify({settings:h.settings,edits:h.edits,events:h.events}));return f})
const twice=await apart(import.meta.url,files.map(f=>['check',f]),{cores,keep:how!=='again'});mark(twice.every((c,i)=>c.good===sure[i].good&&c.of===locs&&Math.abs(c.width[1]-mean(sure[i].width))<1e-9),`${sure.length} of them, saved and opened in a new process, are the same head again, loc by loc as wide`)
finish()
