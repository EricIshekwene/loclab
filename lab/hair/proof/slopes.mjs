// How the results of a head follow from the values of its person: width, length, loose hair at the root, frizz and the days of the stages.
//
//   node lab/hair/proof/slopes.mjs          240 random people, four locs of each, four years; about a quarter of an hour; writes lab/hair/slopes.js
//   node lab/hair/proof/slopes.mjs quick    32 people, two years, printed only
//
// Everything is drawn at once, as people are. Then a straight line is laid through the results for every value. So a slope is the mean
// effect over people, not the effect on one head. The search for a head with a wanted result (search.js) takes them as its first guess of where to
// go. What it finds is always grown and counted, so a wrong slope costs it a round more and never makes a wrong head.
import {writeFileSync} from 'node:fs'
import {footprint} from '../../follicles.js'
import {evenly} from '../../grid.js'
import {frizzOfShape} from '../frizz.js'
import {grownTo} from '../grown.js'
import {insideFor} from '../inside.js'
import {leverOf,levers,choices,placesOf,straight} from '../levers.js'
import {draw} from '../random.js'
import {valuesOf} from '../settings.js'
import {rootOf,stageOf} from '../stages.js'
import {apart,locsOf,mean,middle,personCase,spread,table} from './tools.mjs'
const {abs,exp,log,max,min,round,sqrt}=Math,quick=process.argv.includes('quick'),first=5001
const ages=quick?[183,365,730]:[120,240,365,730,1096,1461],last=ages.at(-1),frizzAt=quick?[365]:[240,730,1461]

/** Settings of one person. The number of locs is drawn too, even in its logarithm, because it decides most of all how wide a loc gets. */
const caseOf=seed=>personCase(seed,{count:2*round(30*(4**draw(seed,1,77))),pattern:evenly})
/** Four locs of a person, read on the days that count; the stages are looked at every ten days for 200 days, then once a month. */
async function follow(seed){
 const s=caseOf(seed),all=locsOf({...s,ageDays:last}),block=await insideFor(valuesOf(s)),out=[],looks=[];for(let d=10;d<=last;d+=d<200?10:30)looks.push(d)
 for(const [place,{h}] of placesOf(all,4).entries()){
  const count=footprint(h,s).hairs,row={first:[0,null,null,null,null],at:{}}
  for(const day of [...new Set([...looks,...ages])].sort((a,b)=>a-b)){
   const a={...s,ageDays:day};if(!ages.includes(day)&&row.first[4]!==null)continue
   const {loc,shape}=grownTo(h,a,count),c=loc.counts(),body=loc.body(),r=stageOf(loc,body,c.standing);for(let q=1;q<=r.stage;q++)row.first[q]??=day
   if(ages.includes(day)){const twist=loc.past.retwists.at(-1),{half,locked,firm,coil,closed}=r;row.at[day]={width:c.width,length:shape.length,grams:c.grams,hairs:c.hairs,root:rootOf(body).loose,since:twist===undefined?null:day-twist,all:c.locked,half,locked,firm,coil,closed,stage:r.stage,frizz:frizzAt.includes(day)&&place<2?frizzOfShape(shape,block).frizz:null}}
  }
  out.push(row)
 }
 return {seed,settings:Object.fromEntries([...levers,...choices].map(l=>[l.key,s[l.key]])),rows:out}
}
if(process.argv[2]==='do'){const out=[];for(let seed=Number(process.argv[3]);seed<=Number(process.argv[4]);seed++)out.push(await follow(seed));console.log(JSON.stringify(out));process.exit(0)}

const people=quick?32:240,per=quick?2:4,got=(await apart(import.meta.url,Array.from({length:people/per},(_,i)=>['do',String(first+i*per),String(first-1+(i+1)*per),...(quick?['quick']:[])]),{keep:true})).flat()
/** What is explained: one number per person, the mean over its locs, in the scale of `straight`. A stage that was not reached counts as reached at 1.5 times the last day. */
const results={},kinds=['width','length','root','half','locked','firm','coil'],all=p=>p.rows.map(r=>r.at)
for(const key of kinds)for(const day of ages)results[`${key} ${day}`]=p=>mean(all(p).map(r=>straight[key](r[day][key])))
for(const day of frizzAt)results[`frizz ${day}`]=p=>{const f=all(p).map(r=>r[day].frizz).filter(x=>x>0);return f.length?mean(f.map(straight.frizz)):null}
;['Budding','Teen','Mature','Rooted'].forEach((name,i)=>{results[`days ${name}`]=p=>mean(p.rows.map(r=>log(r.first[i+1]??1.5*last)))})
/** How much the locs of one head differ, the mean spread over people, in the same scale. */
const apartBy=Object.fromEntries(kinds.map(key=>[key,ages.map(day=>sqrt(mean(got.map(p=>spread(all(p).map(r=>straight[key](r[day][key])))**2))))])),closedOf=ages.map(day=>mean(got.map(p=>mean(all(p).map(r=>r[day].closed?1:0)))))

// Columns: every lever in its own scale, less its mean, over its spread; then every option of every choice but the first.
const scale=Object.fromEntries(levers.map(l=>{const x=got.map(p=>leverOf(l,p.settings[l.key]));return [l.key,[mean(x),max(1e-9,spread(x))]]})),columns=[...levers.map(l=>({name:l.key,of:p=>(leverOf(l,p.settings[l.key])-scale[l.key][0])/scale[l.key][1]})),...choices.flatMap(c=>Array.from({length:c.options-1},(_,q)=>({name:`${c.key}=${q+1}`,of:p=>p.settings[c.key]===q+1?1:0})))]
const X=got.map(p=>columns.map(c=>c.of(p))),middleOf=columns.map((_,j)=>mean(X.map(r=>r[j])))
/** Straight line by least squares with a little pull towards nought (ridge), which is as strong as makes the people that were left out come out best. */
function fit(y,rows){
 const n=rows.length,p=columns.length,m=mean(y),A=rows.map(r=>r.map((x,j)=>x-middleOf[j])),G=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>A.reduce((s,r)=>s+r[i]*r[j],0))),g=Array.from({length:p},(_,i)=>A.reduce((s,r,k)=>s+r[i]*(y[k]-m),0));let best=null
 for(const lambda of [.5,2,6,15,40,100]){
  const M=G.map((r,i)=>r.map((x,j)=>x+(i===j?lambda:0))),L=factor(M),b=solve(L,g);let wrong=0
  // Left out one at a time: the error grows by 1 / (1 - leverage).
  A.forEach((r,k)=>{const z=solve(L,r),h=1/n+r.reduce((s,x,j)=>s+x*z[j],0),e=y[k]-m-r.reduce((s,x,j)=>s+x*b[j],0);wrong+=(e/(1-h))**2})
  if(!best||wrong<best.wrong)best={wrong,lambda,b}
 }
 const all=y.reduce((s,x)=>s+(x-m)**2,0);return {mean:m,b:best.b,lambda:best.lambda,left:sqrt(best.wrong/n),spread:sqrt(all/n),share:1-best.wrong/all}
}
function factor(M){const n=M.length,L=M.map(r=>[...r]);for(let j=0;j<n;j++){for(let k=0;k<j;k++)for(let i=j;i<n;i++)L[i][j]-=L[i][k]*L[j][k];const d=sqrt(L[j][j]);for(let i=j;i<n;i++)L[i][j]/=d}return L}
function solve(L,g){const n=L.length,x=[...g];for(let i=0;i<n;i++){for(let k=0;k<i;k++)x[i]-=L[i][k]*x[k];x[i]/=L[i][i]}for(let i=n-1;i>=0;i--){for(let k=i+1;k<n;k++)x[i]-=L[k][i]*x[k];x[i]/=L[i][i]}return x}
const lines={};for(const [key,f] of Object.entries(results)){const y=got.map(f),ok=y.map((v,i)=>v!==null&&Number.isFinite(v)?i:-1).filter(i=>i>=0);lines[key]=fit(ok.map(i=>y[i]),ok.map(i=>X[i]))}
table(['result','mean','spread','left unexplained','explained','strongest, change for one spread'],Object.entries(lines).map(([key,l])=>[key,l.mean.toFixed(2),l.spread.toFixed(3),l.left.toFixed(3),`${(100*l.share).toFixed(0)} %`,columns.map((c,j)=>[c.name.replace('hair.','').replace('scalp.',''),l.b[j]]).sort((a,b)=>abs(b[1])-abs(a[1])).slice(0,9).map(([k,x])=>`${k} ${x>0?'+':''}${x.toFixed(2)}`).join(', ')]))
console.log('days of the stages over all locs (10, 50, 90 %):',['Budding','Teen','Mature','Rooted'].map((n,i)=>`${n} ${[.1,.5,.9].map(q=>middle(got.flatMap(p=>p.rows.map(r=>r.first[i+1]??1.5*last)),q).toFixed(0)).join('/')}`).join('; '))
table(['how much the locs of one head differ',...ages.map(d=>`day ${d}`)],kinds.map(k=>[k,...apartBy[k].map(x=>x.toFixed(3))]));console.log('share of the locs whose end is closed:',closedOf.map(x=>x.toFixed(2)).join(' / '))
if(!quick){
 const round3=x=>Number(x.toPrecision(3)),text=Object.entries(lines).map(([key,l])=>` ${JSON.stringify(key)}:[${round3(l.mean)},${round3(l.left)},[${l.b.map(x=>abs(x)<5e-4?0:round3(x)).join(',')}]],`).join('\n')
 writeFileSync(new URL('../slopes.js',import.meta.url),`// Written by proof/slopes.mjs, do not change by hand. How the results of ${people} random people follow from their values: the first guess of search.js.\n/** Ages at which the results were counted [days]. */\nexport const ages=[${ages}],frizzAges=[${frizzAt}]\n/** How much the locs of one head differ at these ages, as a standard deviation in the scale of \`straight\` in levers.js. */\nexport const apart={\n${Object.entries(apartBy).map(([k,l])=>` ${k}:[${l.map(round3)}],`).join('\n')}\n}\n/** Mean and spread of every lever, in its own scale (\`leverOf\` in levers.js). */\nexport const scales={${Object.entries(scale).map(([k,[m,d]])=>`${JSON.stringify(k)}:[${round3(m)},${round3(d)}]`).join(',')}}\n/** Mean of every column. */\nexport const middles=[${middleOf.map(round3)}]\n/** Of every result: its mean, what the line leaves unexplained, and the change for one spread of each lever, then for each option of each choice. Width, length, frizz and days as natural logarithms, loose hair at the root in mm. */\nexport const lines={\n${text}\n}\n`)
}
